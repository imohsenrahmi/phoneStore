/**
 * Platform-wide API routes mounted under /api/store-api.
 *
 * Covers the SIM Card module, the Wholesale environment, the unified customer
 * account (notifications, loyalty, repairs), the central finance ledger,
 * banners and shipments. All authorization checks run server-side through the
 * central RBAC module.
 */
import { Router } from 'express';
import { z } from 'zod';
import { randomBytes } from 'node:crypto';
import { db as repairDb } from '../../server/db.js';
import { normalizeIranianPhone } from '../../server/domain/rules.js';
import { decideQuotation } from '../../server/services/tickets.js';
import { db, newId, audit, getSetting } from './db.js';
import { requireAdmin, requireCustomer, requirePermission, optionalCustomer } from './auth.js';
import {
  listPublicSims, reserveSim, cancelReservation, customerReservations, createSimTransferRequest,
  trackTransferRequest, finalizeTransferInPerson, recordInPersonSimSale, listStaffSims,
  SIM_TRANSFER_TRANSITIONS, assertSimStatusTransition, transferStatusLabel,
} from '../../shared/sim.js';
import {
  listWholesaleProducts, createApplication, reviewApplication, createWholesaleOrder,
  approveWholesaleOrder, rejectWholesaleOrder, cancelWholesaleOrder, recordWholesalePayment,
  changeWholesaleOrderStatus, wholesaleStatusLabel,
} from '../../shared/wholesale.js';
import {
  notify, financeSummary, recordLedgerEntry, loyaltyRules, awardLoyaltyPoints,
  redeemLoyaltyPoints, adjustLoyaltyPoints, processMessageOutbox,
} from '../../shared/services.js';
import { platformAudit } from '../../shared/core.js';
import { coreDb } from '../../shared/core.js';

const digits = normalizeIranianPhone;
const sendError = (res: import('express').Response, status: number, code: string, message: string) =>
  res.status(status).json({ error: { code, message } });

export const platformRouter = Router();

// ============================================================================
// SIM CARDS — public catalog, reservations, transfer requests
// ============================================================================

const SIM_OPERATORS = ['MCI', 'IRANCELL', 'RIGHTTEL', 'OTHER'] as const;

platformRouter.get('/sim/config', (_req, res) => {
  const profile = getSetting('profile', { name: '', address: '' });
  const office = [profile.name, profile.address].filter(Boolean).join(' — ');
  res.json({
    operators: SIM_OPERATORS,
    reservationHours: Number(process.env.SIM_RESERVATION_HOURS ?? 48),
    officeNotice: `تکمیل خرید، احراز هویت، امضای مدارک و انتقال مالکیت سیم‌کارت فقط به‌صورت حضوری${office ? ` در ${office}` : ' در دفتر ثبت‌شده فروشگاه'} انجام می‌شود. پرداخت آنلاین برای سیم‌کارت وجود ندارد.`,
  });
});

platformRouter.get('/sim/catalog', (req, res) => {
  try {
    const items = listPublicSims({
      operator: typeof req.query.operator === 'string' ? req.query.operator : undefined,
      category: typeof req.query.category === 'string' ? req.query.category : undefined,
      minPrice: typeof req.query.minPrice === 'string' && req.query.minPrice !== '' ? Number(req.query.minPrice) : undefined,
      maxPrice: typeof req.query.maxPrice === 'string' && req.query.maxPrice !== '' ? Number(req.query.maxPrice) : undefined,
      pattern: typeof req.query.q === 'string' ? req.query.q : undefined,
      sort: typeof req.query.sort === 'string' ? req.query.sort : undefined,
    });
    res.json({ items });
  } catch (error) {
    sendError(res, 400, 'SIM_CATALOG_FAILED', error instanceof Error ? error.message : 'دریافت فهرست سیم‌کارت ناموفق بود.');
  }
});

platformRouter.post('/sim/catalog/:id/reserve', requireCustomer, (req, res) => {
  try {
    const result = reserveSim({
      accountId: req.customer!.id,
      customerId: req.customer!.customerId,
      name: req.customer!.name,
      phone: req.customer!.phone,
    }, String(req.params.id));
    res.status(201).json(result);
  } catch (error) {
    const status = typeof (error as { statusCode?: number }).statusCode === 'number' ? (error as { statusCode: number }).statusCode : 400;
    sendError(res, status, 'SIM_RESERVATION_FAILED', error instanceof Error ? error.message : 'رزرو شماره انجام نشد.');
  }
});

platformRouter.get('/sim/reservations', requireCustomer, (req, res) => {
  res.json({ items: customerReservations(req.customer!.id) });
});

platformRouter.post('/sim/reservations/:id/cancel', requireCustomer, (req, res) => {
  try {
    cancelReservation({
      accountId: req.customer!.id,
      customerId: req.customer!.customerId,
      name: req.customer!.name,
      phone: req.customer!.phone,
    }, String(req.params.id));
    res.json({ ok: true });
  } catch (error) {
    const status = typeof (error as { statusCode?: number }).statusCode === 'number' ? (error as { statusCode: number }).statusCode : 400;
    sendError(res, status, 'SIM_CANCEL_FAILED', error instanceof Error ? error.message : 'لغو رزرو انجام نشد.');
  }
});

const simRequestInput = z.object({
  cardId: z.string().min(1).optional(),
  requestType: z.enum(['PURCHASE', 'TRANSFER']),
  requesterName: z.string().trim().min(2).max(100),
  requesterPhone: z.string().trim().min(10).max(20),
  receiverName: z.string().trim().max(100).optional(),
  receiverNationalId: z.string().trim().max(20).optional(),
  note: z.string().trim().max(1000).optional(),
  reservationId: z.string().optional(),
});

platformRouter.post('/sim/requests', optionalCustomer, (req, res) => {
  const input = simRequestInput.parse(req.body);
  try {
    // Guests may submit requests; logged-in customers get them linked to the account.
    const unified = req.customer ?? null;
    const result = createSimTransferRequest({
      cardId: input.cardId,
      customer: unified ? { accountId: unified.id, customerId: unified.customerId, name: unified.name, phone: unified.phone } : undefined,
      requesterName: input.requesterName,
      requesterPhone: input.requesterPhone,
      requestType: input.requestType,
      receiverName: input.receiverName,
      receiverNationalId: input.receiverNationalId,
      note: input.note,
      reservationId: input.reservationId,
    });
    res.status(201).json({ ...result, officeNotice: 'بررسی مدارک و انتقال مالکیت فقط به‌صورت حضوری در محل ارائه خدمت انجام می‌شود.' });
  } catch (error) {
    const status = typeof (error as { statusCode?: number }).statusCode === 'number' ? (error as { statusCode: number }).statusCode : 400;
    sendError(res, status, 'SIM_REQUEST_FAILED', error instanceof Error ? error.message : 'ثبت درخواست انجام نشد.');
  }
});

platformRouter.post('/sim/track', (req, res) => {
  const input = z.object({ referenceNo: z.string().trim().min(4).max(40), phone: z.string().trim().min(10).max(20) }).parse(req.body);
  try {
    const request = trackTransferRequest(input.referenceNo, input.phone);
    res.json({ request: { ...request, statusLabel: transferStatusLabel(String(request.status)) } });
  } catch (error) {
    const status = typeof (error as { statusCode?: number }).statusCode === 'number' ? (error as { statusCode: number }).statusCode : 400;
    sendError(res, status, 'SIM_TRACK_FAILED', error instanceof Error ? error.message : 'پیگیری درخواست ناموفق بود.');
  }
});

platformRouter.get('/my-sim-requests', requireCustomer, (req, res) => {
  const phone = digits(req.customer!.phone);
  const items = coreDb.prepare(`SELECT reference_no AS referenceNo, status, request_type AS requestType, created_at AS createdAt, updated_at AS updatedAt
    FROM sim_transfer_requests WHERE customer_account_id=? OR requester_phone=? ORDER BY created_at DESC LIMIT 50`)
    .all(req.customer!.id, phone);
  res.json({ items });
});

// ============================================================================
// WHOLESALE — public catalog with protected pricing, partner flows
// ============================================================================

platformRouter.get('/wholesale/products', optionalCustomer, (req, res) => {
  const approved = req.customer?.wholesaleStatus === 'APPROVED';
  const search = typeof req.query.q === 'string' ? req.query.q : undefined;
  res.json({
    items: listWholesaleProducts(approved, search),
    pricingVisible: approved,
    partnerStatus: req.customer?.wholesaleStatus ?? 'GUEST',
  });
});

platformRouter.get('/wholesale/application', requireCustomer, (req, res) => {
  const application = coreDb.prepare(`SELECT id, status, business_name AS businessName, review_note AS reviewNote, created_at AS createdAt, updated_at AS updatedAt
    FROM wholesale_applications WHERE customer_account_id=? ORDER BY created_at DESC LIMIT 1`).get(req.customer!.id) as Record<string, unknown> | undefined;
  res.json({ application: application ?? null, partnerStatus: req.customer!.wholesaleStatus });
});

platformRouter.post('/wholesale/application', requireCustomer, (req, res) => {
  const input = z.object({
    businessName: z.string().trim().min(2).max(120),
    businessType: z.enum(['RETAIL', 'ONLINE', 'CORPORATE', 'OTHER']).default('RETAIL'),
    contactName: z.string().trim().min(2).max(100),
    phone: z.string().trim().min(10).max(20),
    city: z.string().trim().max(80).optional(),
    address: z.string().trim().max(500).optional(),
    documentNote: z.string().trim().max(500).optional(),
  }).parse(req.body);
  try {
    const result = createApplication({
      customer: { accountId: req.customer!.id, customerId: req.customer!.customerId, name: req.customer!.name, phone: req.customer!.phone },
      businessName: input.businessName,
      businessType: input.businessType,
      contactName: input.contactName,
      phone: input.phone,
      city: input.city,
      address: input.address,
      documentNote: input.documentNote,
    });
    res.status(201).json(result);
  } catch (error) {
    sendError(res, 409, 'WHOLESALE_APPLICATION_FAILED', error instanceof Error ? error.message : 'ثبت درخواست همکاری انجام نشد.');
  }
});

platformRouter.post('/wholesale/orders', requireCustomer, (req, res) => {
  if (req.customer!.wholesaleStatus !== 'APPROVED') {
    sendError(res, 403, 'WHOLESALE_PARTNER_REQUIRED', 'ثبت سفارش عمده فقط برای شرکای تأییدشده فعال است.');
    return;
  }
  const input = z.object({
    items: z.array(z.object({ productId: z.string().min(1), quantity: z.number().int().min(1).max(1000) })).min(1).max(60),
    deliveryMethod: z.enum(['PICKUP', 'SHIPPING']).default('PICKUP'),
    shippingAddress: z.string().trim().max(600).optional(),
    customerNote: z.string().trim().max(1000).optional(),
  }).parse(req.body);
  try {
    const result = createWholesaleOrder({
      accountId: req.customer!.id,
      customerId: req.customer!.customerId,
      name: req.customer!.name,
      businessName: req.customer!.wholesaleStatus === 'APPROVED' ? (coreDb.prepare('SELECT wholesale_business_name AS b FROM customers WHERE id=?').get(req.customer!.customerId) as { b: string | null })?.b ?? req.customer!.name : req.customer!.name,
    }, input);
    res.status(201).json(result);
  } catch (error) {
    sendError(res, 400, 'WHOLESALE_ORDER_REJECTED', error instanceof Error ? error.message : 'ثبت سفارش عمده انجام نشد.');
  }
});

platformRouter.get('/wholesale/orders', requireCustomer, (req, res) => {
  const items = coreDb.prepare(`SELECT id, order_no AS orderNo, status, total, paid_amount AS paidAmount, delivery_method AS deliveryMethod,
      created_at AS createdAt, updated_at AS updatedAt
    FROM wholesale_orders WHERE customer_account_id=? ORDER BY created_at DESC LIMIT 100`).all(req.customer!.id);
  res.json({ items });
});

platformRouter.get('/wholesale/orders/:id', requireCustomer, (req, res) => {
  const order = coreDb.prepare(`SELECT * FROM wholesale_orders WHERE id=? AND customer_account_id=?`).get(String(req.params.id), req.customer!.id) as Record<string, unknown> | undefined;
  if (!order) { sendError(res, 404, 'WHOLESALE_ORDER_NOT_FOUND', 'سفارش عمده پیدا نشد.'); return; }
  const items = coreDb.prepare('SELECT product_name AS productName, sku, quantity, unit_price AS unitPrice, line_total AS lineTotal FROM wholesale_order_items WHERE order_id=?').all(String(order.id));
  const payments = coreDb.prepare('SELECT amount, method, reference, created_at AS createdAt FROM wholesale_payments WHERE order_id=? ORDER BY created_at').all(String(order.id));
  res.json({ order, items, payments });
});

platformRouter.post('/wholesale/orders/:id/cancel', requireCustomer, (req, res) => {
  try {
    cancelWholesaleOrder({ accountId: req.customer!.id, name: req.customer!.name }, String(req.params.id), true);
    res.json({ ok: true });
  } catch (error) {
    sendError(res, 409, 'WHOLESALE_CANCEL_FAILED', error instanceof Error ? error.message : 'لغو سفارش انجام نشد.');
  }
});

// ============================================================================
// WHOLESALE — administrative workflows
// ============================================================================

platformRouter.use('/admin', requireAdmin);

platformRouter.get('/admin/wholesale/applications', requirePermission('wholesale.partner-review'), (req, res) => {
  const status = typeof req.query.status === 'string' ? req.query.status : null;
  const items = coreDb.prepare(`SELECT a.id, a.status, a.business_name AS businessName, a.business_type AS businessType,
      a.contact_name AS contactName, a.phone, a.city, a.review_note AS reviewNote, a.created_at AS createdAt,
      c.name AS customerName, c.email, c.wholesale_status AS partnerStatus
    FROM wholesale_applications a JOIN customers c ON c.id=a.store_customer_id
    WHERE (? IS NULL OR a.status=?) ORDER BY CASE a.status WHEN 'PENDING' THEN 0 WHEN 'UNDER_REVIEW' THEN 1 ELSE 2 END, a.created_at DESC LIMIT 200`)
    .all(status, status);
  res.json({ items });
});

platformRouter.post('/admin/wholesale/applications/:id/review', requirePermission('wholesale.partner-review'), (req, res) => {
  const input = z.object({ decision: z.enum(['APPROVED', 'REJECTED', 'UNDER_REVIEW']), note: z.string().trim().max(500).optional() }).parse(req.body);
  try {
    reviewApplication({ id: req.adminUser!.id, name: req.adminUser!.name, role: req.adminUser!.role }, String(req.params.id), input.decision, input.note);
    res.json({ ok: true, decision: input.decision });
  } catch (error) {
    sendError(res, 409, 'WHOLESALE_REVIEW_FAILED', error instanceof Error ? error.message : 'بررسی درخواست انجام نشد.');
  }
});

platformRouter.get('/admin/wholesale/orders', requirePermission('wholesale.view'), (req, res) => {
  const status = typeof req.query.status === 'string' ? req.query.status : null;
  const items = coreDb.prepare(`SELECT o.id, o.order_no AS orderNo, o.status, o.total, o.paid_amount AS paidAmount, o.business_name AS businessName,
      o.delivery_method AS deliveryMethod, o.created_at AS createdAt, o.reserved_at AS reservedAt,
      c.phone AS customerPhone
    FROM wholesale_orders o JOIN customers c ON c.id=o.store_customer_id
    WHERE (? IS NULL OR o.status=?) ORDER BY CASE o.status WHEN 'PENDING_REVIEW' THEN 0 WHEN 'AWAITING_PAYMENT' THEN 1 ELSE 2 END, o.created_at DESC LIMIT 200`)
    .all(status, status);
  res.json({ items });
});

platformRouter.get('/admin/wholesale/orders/:id', requirePermission('wholesale.view'), (req, res) => {
  const order = coreDb.prepare('SELECT * FROM wholesale_orders WHERE id=?').get(String(req.params.id)) as Record<string, unknown> | undefined;
  if (!order) { sendError(res, 404, 'WHOLESALE_ORDER_NOT_FOUND', 'سفارش عمده پیدا نشد.'); return; }
  const items = coreDb.prepare('SELECT product_id AS productId, product_name AS productName, sku, quantity, unit_price AS unitPrice, line_total AS lineTotal FROM wholesale_order_items WHERE order_id=?').all(String(req.params.id));
  const payments = coreDb.prepare('SELECT id, amount, method, reference, note, recorded_by_name AS recordedBy, created_at AS createdAt FROM wholesale_payments WHERE order_id=? ORDER BY created_at').all(String(req.params.id));
  const reservations = coreDb.prepare(`SELECT r.id, r.product_id AS productId, r.quantity, r.status, p.name AS productName
    FROM stock_reservations r LEFT JOIN products p ON p.id=r.product_id WHERE r.source_id=? AND r.source_type='WHOLESALE_ORDER'`).all(String(req.params.id));
  res.json({ order, items, payments, reservations });
});

platformRouter.post('/admin/wholesale/orders/:id/approve', requirePermission('wholesale.approve'), (req, res) => {
  try {
    approveWholesaleOrder({ id: req.adminUser!.id, name: req.adminUser!.name, role: req.adminUser!.role }, String(req.params.id));
    res.json({ ok: true, status: 'AWAITING_PAYMENT' });
  } catch (error) {
    sendError(res, 409, 'WHOLESALE_APPROVAL_FAILED', error instanceof Error ? error.message : 'تأیید سفارش انجام نشد.');
  }
});

platformRouter.post('/admin/wholesale/orders/:id/reject', requirePermission('wholesale.approve'), (req, res) => {
  const input = z.object({ note: z.string().trim().max(500).optional() }).parse(req.body ?? {});
  try {
    rejectWholesaleOrder({ id: req.adminUser!.id, name: req.adminUser!.name, role: req.adminUser!.role }, String(req.params.id), input.note);
    res.json({ ok: true, status: 'REJECTED' });
  } catch (error) {
    sendError(res, 409, 'WHOLESALE_REJECT_FAILED', error instanceof Error ? error.message : 'رد سفارش انجام نشد.');
  }
});

platformRouter.post('/admin/wholesale/orders/:id/status', requirePermission('wholesale.approve'), (req, res) => {
  const input = z.object({ status: z.enum(['PAID', 'READY_FOR_DELIVERY', 'DELIVERED', 'COMPLETED', 'CANCELLED']), note: z.string().trim().max(500).optional() }).parse(req.body);
  try {
    const result = changeWholesaleOrderStatus({ id: req.adminUser!.id, name: req.adminUser!.name, role: req.adminUser!.role }, String(req.params.id), input.status, input.note);
    res.json({ ok: true, ...result });
  } catch (error) {
    sendError(res, 409, 'WHOLESALE_STATUS_FAILED', error instanceof Error ? error.message : 'تغییر وضعیت سفارش انجام نشد.');
  }
});

platformRouter.post('/admin/wholesale/orders/:id/payments', requirePermission('wholesale.approve'), (req, res) => {
  const input = z.object({ amount: z.number().int().positive(), method: z.enum(['ONLINE', 'IN_PERSON', 'BANK_TRANSFER']), reference: z.string().trim().max(80).optional(), note: z.string().trim().max(300).optional() }).parse(req.body);
  try {
    const result = recordWholesalePayment({ id: req.adminUser!.id, name: req.adminUser!.name, role: req.adminUser!.role }, String(req.params.id), input);
    res.status(201).json(result);
  } catch (error) {
    sendError(res, 400, 'WHOLESALE_PAYMENT_FAILED', error instanceof Error ? error.message : 'ثبت پرداخت انجام نشد.');
  }
});

// Wholesale pricing management (fixed prices per product; manager only).
platformRouter.patch('/admin/products/:id/wholesale', requirePermission('wholesale.price'), (req, res) => {
  const input = z.object({
    wholesalePrice: z.number().int().min(0).nullable(),
    wholesaleMinOrder: z.number().int().min(1).max(10000).optional(),
  }).parse(req.body);
  const id = String(req.params.id);
  const product = db.prepare('SELECT id FROM products WHERE id=?').get(id);
  if (!product) { sendError(res, 404, 'PRODUCT_NOT_FOUND', 'محصول پیدا نشد.'); return; }
  db.prepare('UPDATE products SET wholesale_price=?, wholesale_min_order=COALESCE(?, wholesale_min_order), updated_at=CURRENT_TIMESTAMP WHERE id=?')
    .run(input.wholesalePrice, input.wholesaleMinOrder ?? null, id);
  audit(req.adminUser!.id, 'WHOLESALE_PRICE_UPDATED', 'product', id, { wholesalePrice: input.wholesalePrice, wholesaleMinOrder: input.wholesaleMinOrder ?? null });
  platformAudit(req.adminUser!.id, 'WHOLESALE_PRICE_UPDATED', 'product', id, { wholesalePrice: input.wholesalePrice }, { actorName: req.adminUser!.name, module: 'WHOLESALE' });
  res.json({ ok: true });
});

// ============================================================================
// SIM — administrative management
// ============================================================================

platformRouter.get('/admin/sim/cards', requirePermission('sim.view'), (req, res) => {
  res.json({ items: listStaffSims({ status: typeof req.query.status === 'string' ? req.query.status : undefined, search: typeof req.query.q === 'string' ? req.query.q : undefined }) });
});

platformRouter.post('/admin/sim/cards', requirePermission('sim.edit'), (req, res) => {
  const input = z.object({
    cards: z.array(z.object({
      number: z.string().trim().regex(/^0?9\d{9}$|^\d{4,15}$/),
      operator: z.enum(SIM_OPERATORS),
      category: z.enum(['NORMAL', 'GOLDEN', 'SPECIAL', 'PREMIUM', 'CHEAP']).default('NORMAL'),
      price: z.number().int().min(0),
      note: z.string().trim().max(300).optional(),
    })).min(1).max(200),
  }).parse(req.body);
  const insert = coreDb.prepare(`INSERT INTO sim_cards (id, number, operator, category, price, note) VALUES (?, ?, ?, ?, ?, ?)`);
  let inserted = 0;
  try {
    const run = coreDb.transaction(() => {
      for (const card of input.cards) {
        insert.run(newId(), card.number, card.operator, card.category, card.price, card.note ?? null);
        inserted += 1;
      }
    });
    run();
  } catch (error) {
    sendError(res, 409, 'SIM_IMPORT_FAILED', error instanceof Error ? `ثبت ناموفق بود (احتمالاً شماره تکراری). ${inserted} شماره ثبت شد.` : 'ثبت شماره‌ها انجام نشد.');
    return;
  }
  audit(req.adminUser!.id, 'SIM_CARDS_IMPORTED', 'sim_card', null, { count: inserted });
  platformAudit(req.adminUser!.id, 'SIM_CARDS_IMPORTED', 'sim_card', null, { count: inserted }, { actorName: req.adminUser!.name, module: 'SIM' });
  res.status(201).json({ inserted });
});

platformRouter.patch('/admin/sim/cards/:id', requirePermission('sim.edit'), (req, res) => {
  const input = z.object({
    price: z.number().int().min(0).optional(),
    category: z.enum(['NORMAL', 'GOLDEN', 'SPECIAL', 'PREMIUM', 'CHEAP']).optional(),
    note: z.string().trim().max(300).nullable().optional(),
    status: z.enum(['AVAILABLE', 'RESERVED', 'SOLD', 'INACTIVE', 'UNAVAILABLE']).optional(),
    active: z.boolean().optional(),
  }).parse(req.body);
  const card = coreDb.prepare('SELECT id, status, price FROM sim_cards WHERE id=?').get(String(req.params.id)) as { id: string; status: string; price: number } | undefined;
  if (!card) { sendError(res, 404, 'SIM_NOT_FOUND', 'سیم‌کارت پیدا نشد.'); return; }
  try {
    const run = coreDb.transaction(() => {
      if (input.status && input.status !== card.status) assertSimStatusTransition(card.status, input.status);
      const sets: string[] = [];
      const values: Array<string | number | null> = [];
      if (input.price !== undefined) { sets.push('price=?'); values.push(input.price); }
      if (input.category) { sets.push('category=?'); values.push(input.category); }
      if (input.note !== undefined) { sets.push('note=?'); values.push(input.note); }
      if (input.status && input.status !== card.status) { sets.push('status=?'); values.push(input.status); }
      if (input.active !== undefined) { sets.push('active=?'); values.push(input.active ? 1 : 0); }
      if (!sets.length) return;
      sets.push('updated_at=CURRENT_TIMESTAMP');
      coreDb.prepare(`UPDATE sim_cards SET ${sets.join(',')} WHERE id=?`).run(...values, String(req.params.id));
    });
    run();
  } catch (error) {
    const status = typeof (error as { statusCode?: number }).statusCode === 'number' ? (error as { statusCode: number }).statusCode : 400;
    sendError(res, status, 'SIM_UPDATE_FAILED', error instanceof Error ? error.message : 'به‌روزرسانی سیم‌کارت انجام نشد.');
    return;
  }
  audit(req.adminUser!.id, 'SIM_CARD_UPDATED', 'sim_card', String(req.params.id), input);
  platformAudit(req.adminUser!.id, 'SIM_CARD_UPDATED', 'sim_card', String(req.params.id), input, { actorName: req.adminUser!.name, module: 'SIM' });
  res.json({ ok: true });
});

platformRouter.get('/admin/sim/reservations', requirePermission('sim.view'), (_req, res) => {
  const items = coreDb.prepare(`SELECT r.id, r.status, r.expires_at AS expiresAt, r.customer_name AS customerName, r.customer_phone AS customerPhone,
      s.number, s.id AS cardId, r.created_at AS createdAt
    FROM sim_reservations r JOIN sim_cards s ON s.id=r.card_id ORDER BY r.status='ACTIVE' DESC, r.created_at DESC LIMIT 200`).all();
  res.json({ items });
});

platformRouter.post('/admin/sim/reservations/:id/cancel', requirePermission('sim.edit'), (req, res) => {
  const run = coreDb.transaction(() => {
    const reservation = coreDb.prepare(`SELECT id, card_id AS cardId, status, customer_account_id AS accountId FROM sim_reservations WHERE id=?`).get(String(req.params.id)) as
      { id: string; cardId: string; status: string; accountId: string } | undefined;
    if (!reservation) { sendError(res, 404, 'RESERVATION_NOT_FOUND', 'رزرو پیدا نشد.'); return null; }
    if (reservation.status !== 'ACTIVE') { sendError(res, 409, 'RESERVATION_NOT_ACTIVE', 'این رزرو فعال نیست.'); return null; }
    coreDb.prepare(`UPDATE sim_reservations SET status='CANCELLED', updated_at=CURRENT_TIMESTAMP WHERE id=?`).run(reservation.id);
    coreDb.prepare(`UPDATE sim_cards SET status='AVAILABLE', updated_at=CURRENT_TIMESTAMP WHERE id=? AND status='RESERVED'`).run(reservation.cardId);
    notify({
      audience: 'CUSTOMER', customerAccountId: reservation.accountId, module: 'SIM', category: 'RESERVATION',
      title: 'رزرو سیم‌کارت لغو شد', body: 'رزرو شما توسط پشتیبانی لغو شد و شماره آزاد گشت.', link: '/shop/account?tab=sim',
    });
    return reservation;
  });
  const reservation = run();
  if (!reservation) return;
  audit(req.adminUser!.id, 'SIM_RESERVATION_CANCELLED_STAFF', 'sim_reservation', String(req.params.id), {});
  res.json({ ok: true });
});

platformRouter.get('/admin/sim/transfers', requirePermission('sim.view'), (req, res) => {
  const status = typeof req.query.status === 'string' ? req.query.status : null;
  const items = coreDb.prepare(`SELECT t.id, t.reference_no AS referenceNo, t.status, t.request_type AS requestType, t.requester_name AS requesterName,
      t.requester_phone AS requesterPhone, t.receiver_name AS receiverName, t.created_at AS createdAt, t.updated_at AS updatedAt,
      s.number, t.finalized_at AS finalizedAt
    FROM sim_transfer_requests t LEFT JOIN sim_cards s ON s.id=t.card_id
    WHERE (? IS NULL OR t.status=?) ORDER BY CASE t.status WHEN 'SUBMITTED' THEN 0 WHEN 'UNDER_REVIEW' THEN 1 WHEN 'AWAITING_OFFICE_VISIT' THEN 2 ELSE 3 END,
      t.created_at DESC LIMIT 200`).all(status, status);
  res.json({ items });
});

platformRouter.patch('/admin/sim/transfers/:id/status', requirePermission('sim.edit'), (req, res) => {
  const input = z.object({ status: z.enum(['SUBMITTED', 'UNDER_REVIEW', 'AWAITING_OFFICE_VISIT', 'DOCUMENTS_REQUIRED', 'READY_FOR_IN_PERSON', 'REJECTED', 'CANCELLED']), adminNote: z.string().trim().max(500).optional() }).parse(req.body);
  const request = coreDb.prepare('SELECT id, status, reference_no AS referenceNo, customer_account_id AS accountId FROM sim_transfer_requests WHERE id=?').get(String(req.params.id)) as
    { id: string; status: string; referenceNo: string; accountId: string | null } | undefined;
  if (!request) { sendError(res, 404, 'SIM_TRANSFER_NOT_FOUND', 'درخواست پیدا نشد.'); return; }
  if (!SIM_TRANSFER_TRANSITIONS[request.status]?.includes(input.status)) {
    sendError(res, 409, 'SIM_TRANSFER_TRANSITION_INVALID', 'این تغییر وضعیت با مسیر درخواست سازگار نیست.');
    return;
  }
  coreDb.prepare('UPDATE sim_transfer_requests SET status=?, admin_note=COALESCE(?, admin_note), updated_at=CURRENT_TIMESTAMP WHERE id=?')
    .run(input.status, input.adminNote ?? null, String(req.params.id));
  audit(req.adminUser!.id, 'SIM_TRANSFER_STATUS_CHANGED', 'sim_transfer_request', String(req.params.id), { from: request.status, to: input.status });
  platformAudit(req.adminUser!.id, 'SIM_TRANSFER_STATUS_CHANGED', 'sim_transfer_request', String(req.params.id), { from: request.status, to: input.status }, { actorName: req.adminUser!.name, module: 'SIM' });
  notify({
    audience: 'CUSTOMER', customerAccountId: request.accountId, module: 'SIM', category: 'TRANSFER', priority: 'IMPORTANT',
    title: 'وضعیت درخواست سیم‌کارت تغییر کرد',
    body: `درخواست ${request.referenceNo} اکنون در وضعیت «${transferStatusLabel(input.status)}» است.`,
    link: '/sim/transfers',
  });
  res.json({ ok: true });
});

// Finalize the ownership transfer IN PERSON only. Online completion is impossible by design.
platformRouter.post('/admin/sim/transfers/:id/finalize', requirePermission('sim.finalize-transfer'), (req, res) => {
  const input = z.object({ evidence: z.string().trim().min(5).max(500) }).parse(req.body);
  try {
    const result = finalizeTransferInPerson({ id: req.adminUser!.id, name: req.adminUser!.name, role: req.adminUser!.role }, String(req.params.id), input.evidence);
    res.json({ ok: true, ...result });
  } catch (error) {
    const status = typeof (error as { statusCode?: number }).statusCode === 'number' ? (error as { statusCode: number }).statusCode : 400;
    sendError(res, status, 'SIM_FINALIZE_FAILED', error instanceof Error ? error.message : 'نهایی‌سازی انتقال انجام نشد.');
  }
});

// Record the in-person sale/payment of a SIM card (office payment → central ledger).
platformRouter.post('/admin/sim/cards/:id/sell', requirePermission('sim.sell'), (req, res) => {
  const input = z.object({
    customerName: z.string().trim().min(2).max(100),
    customerPhone: z.string().trim().min(10).max(20),
    customerAccountId: z.string().optional(),
    method: z.enum(['CASH', 'CARD', 'TRANSFER']),
    reference: z.string().trim().max(80).optional(),
    note: z.string().trim().max(300).optional(),
  }).parse(req.body);
  try {
    const result = recordInPersonSimSale({ id: req.adminUser!.id, name: req.adminUser!.name, role: req.adminUser!.role }, {
      cardId: String(req.params.id),
      customerAccountId: input.customerAccountId ?? null,
      storeCustomerId: input.customerAccountId ? (coreDb.prepare('SELECT customer_id AS c FROM customer_accounts WHERE id=?').get(input.customerAccountId) as { c: string } | undefined)?.c ?? null : null,
      customerName: input.customerName,
      customerPhone: input.customerPhone,
      method: input.method,
      reference: input.reference,
      note: input.note,
    });
    res.status(201).json(result);
  } catch (error) {
    const status = typeof (error as { statusCode?: number }).statusCode === 'number' ? (error as { statusCode: number }).statusCode : 400;
    sendError(res, status, 'SIM_SALE_FAILED', error instanceof Error ? error.message : 'ثبت فروش حضوری انجام نشد.');
  }
});

// ============================================================================
// UNIFIED CUSTOMER ACCOUNT
// ============================================================================

platformRouter.get('/account/overview', requireCustomer, (req, res) => {
  const accountId = req.customer!.id;
  const loyalty = coreDb.prepare('SELECT points, lifetime_earned AS lifetimeEarned, tier FROM loyalty_accounts WHERE customer_account_id=?').get(accountId) as
    { points: number; lifetimeEarned: number; tier: string } | undefined;
  const unread = (coreDb.prepare(`SELECT COUNT(*) AS c FROM app_notifications WHERE audience='CUSTOMER' AND customer_account_id=? AND read_at IS NULL`).get(accountId) as { c: number }).c;
  const ordersCount = (db.prepare('SELECT COUNT(*) AS c FROM orders WHERE customer_id=?').get(req.customer!.customerId) as { c: number }).c;
  const wholesaleCount = (coreDb.prepare('SELECT COUNT(*) AS c FROM wholesale_orders WHERE customer_account_id=?').get(accountId) as { c: number }).c;
  const simCount = (coreDb.prepare(`SELECT COUNT(*) AS c FROM sim_transfer_requests WHERE customer_account_id=?`).get(accountId) as { c: number }).c;
  const repairCount = (() => {
    const link = coreDb.prepare('SELECT repair_customer_id AS r FROM identity_links WHERE store_customer_id=?').get(req.customer!.customerId) as { r: string | null } | undefined;
    if (!link?.r) return 0;
    return (repairDb.prepare('SELECT COUNT(*) AS c FROM tickets WHERE customer_id=?').get(link.r) as { c: number }).c;
  })();
  res.json({
    customer: { name: req.customer!.name, email: req.customer!.email, phone: req.customer!.phone },
    wholesaleStatus: req.customer!.wholesaleStatus,
    loyalty: loyalty ?? { points: 0, lifetimeEarned: 0, tier: 'BRONZE' },
    unreadNotifications: unread,
    counts: { orders: ordersCount, wholesaleOrders: wholesaleCount, simRequests: simCount, repairs: repairCount },
    loyaltyRules: loyaltyRules(),
  });
});

platformRouter.get('/account/notifications', requireCustomer, (req, res) => {
  const onlyUnread = req.query.unread === '1';
  const items = coreDb.prepare(`SELECT id, module, category, priority, title, body, link, read_at AS readAt, created_at AS createdAt
    FROM app_notifications WHERE audience='CUSTOMER' AND customer_account_id=? ${onlyUnread ? 'AND read_at IS NULL' : ''}
    ORDER BY created_at DESC LIMIT 60`).all(req.customer!.id);
  const unread = (coreDb.prepare(`SELECT COUNT(*) AS c FROM app_notifications WHERE audience='CUSTOMER' AND customer_account_id=? AND read_at IS NULL`).get(req.customer!.id) as { c: number }).c;
  res.json({ items, unread });
});

platformRouter.post('/account/notifications/:id/read', requireCustomer, (req, res) => {
  coreDb.prepare(`UPDATE app_notifications SET read_at=CURRENT_TIMESTAMP WHERE id=? AND audience='CUSTOMER' AND customer_account_id=? AND read_at IS NULL`)
    .run(String(req.params.id), req.customer!.id);
  res.json({ ok: true });
});

platformRouter.post('/account/notifications/read-all', requireCustomer, (req, res) => {
  coreDb.prepare(`UPDATE app_notifications SET read_at=CURRENT_TIMESTAMP WHERE audience='CUSTOMER' AND customer_account_id=? AND read_at IS NULL`)
    .run(req.customer!.id);
  res.json({ ok: true });
});

platformRouter.get('/account/loyalty', requireCustomer, (req, res) => {
  const account = coreDb.prepare('SELECT points, lifetime_earned AS lifetimeEarned, tier FROM loyalty_accounts WHERE customer_account_id=?').get(req.customer!.id) as
    { points: number; lifetimeEarned: number; tier: string } | undefined;
  const transactions = coreDb.prepare(`SELECT id, kind, points, direction, balance_after AS balanceAfter, source_type AS sourceType, description, created_at AS createdAt
    FROM loyalty_transactions WHERE customer_account_id=? ORDER BY created_at DESC LIMIT 60`).all(req.customer!.id);
  res.json({ account: account ?? { points: 0, lifetimeEarned: 0, tier: 'BRONZE' }, transactions, rules: loyaltyRules() });
});

// Repairs of the unified customer, read from the repair module database.
platformRouter.get('/account/repairs', requireCustomer, (req, res) => {
  const link = coreDb.prepare('SELECT repair_customer_id AS repairCustomerId FROM identity_links WHERE store_customer_id=?').get(req.customer!.customerId) as
    { repairCustomerId: string | null } | undefined;
  if (!link?.repairCustomerId) { res.json({ items: [] }); return; }
  const items = repairDb.prepare(`SELECT t.id, t.ticket_no AS ticketNo, t.status, t.fault, t.received_at AS receivedAt, t.updated_at AS updatedAt,
      t.delivered_at AS deliveredAt, t.quote_status AS quoteStatus, t.quoted_amount AS quotedAmount, t.approved_amount AS approvedAmount,
      d.brand, d.model
    FROM tickets t JOIN devices d ON d.id=t.device_id WHERE t.customer_id=? ORDER BY t.created_at DESC LIMIT 50`).all(link.repairCustomerId);
  res.json({ items });
});

// Customer decision on a repair quotation from the unified account.
platformRouter.post('/account/repairs/:ticketId/quote-decision', requireCustomer, (req, res) => {
  const input = z.object({ decision: z.enum(['APPROVED', 'REJECTED']), note: z.string().trim().max(500).optional() }).parse(req.body);
  const link = coreDb.prepare('SELECT repair_customer_id AS repairCustomerId FROM identity_links WHERE store_customer_id=?').get(req.customer!.customerId) as
    { repairCustomerId: string | null } | undefined;
  if (!link?.repairCustomerId) { sendError(res, 404, 'REPAIR_NOT_FOUND', 'پرونده تعمیری برای حساب شما ثبت نشده است.'); return; }
  const ticket = repairDb.prepare('SELECT id FROM tickets WHERE id=? AND customer_id=?').get(String(req.params.ticketId), link.repairCustomerId) as { id: string } | undefined;
  if (!ticket) { sendError(res, 404, 'REPAIR_NOT_FOUND', 'پرونده تعمیر در حساب شما پیدا نشد.'); return; }
  const result = decideQuotation({
    ticketId: ticket.id,
    decision: input.decision,
    method: 'ONLINE_ACCOUNT',
    actorId: req.customer!.id,
    actorName: req.customer!.name,
    note: input.note,
  });
  res.json(result);
});

// ============================================================================
// BANNERS (admin-managed promotions)
// ============================================================================

platformRouter.get('/store/banners', (_req, res) => {
  const items = coreDb.prepare(`SELECT id, title, description, image, cta_label AS ctaLabel, cta_link AS ctaLink
    FROM banners WHERE active=1 AND (starts_at IS NULL OR starts_at <= datetime('now')) AND (ends_at IS NULL OR ends_at >= datetime('now'))
    ORDER BY sort_order, created_at DESC LIMIT 8`).all();
  res.json({ items });
});

platformRouter.get('/admin/banners', requirePermission('store.edit'), (_req, res) => {
  res.json({ items: coreDb.prepare(`SELECT id, title, description, image, cta_label AS ctaLabel, cta_link AS ctaLink, sort_order AS sortOrder,
      starts_at AS startsAt, ends_at AS endsAt, active FROM banners ORDER BY sort_order, created_at DESC`).all() });
});

platformRouter.post('/admin/banners', requirePermission('store.edit'), (req, res) => {
  const input = z.object({
    title: z.string().trim().min(2).max(120),
    description: z.string().trim().max(300).optional(),
    image: z.string().trim().max(400).optional(),
    ctaLabel: z.string().trim().max(40).optional(),
    ctaLink: z.string().trim().max(200).optional(),
    sortOrder: z.number().int().min(0).max(999).default(0),
    startsAt: z.string().max(30).nullable().optional(),
    endsAt: z.string().max(30).nullable().optional(),
    active: z.boolean().default(true),
  }).parse(req.body);
  const id = newId();
  coreDb.prepare(`INSERT INTO banners (id, title, description, image, cta_label, cta_link, sort_order, starts_at, ends_at, active)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .run(id, input.title, input.description ?? null, input.image ?? null, input.ctaLabel ?? null, input.ctaLink ?? null,
      input.sortOrder, input.startsAt ?? null, input.endsAt ?? null, input.active ? 1 : 0);
  audit(req.adminUser!.id, 'BANNER_CREATED', 'banner', id, {});
  res.status(201).json({ id });
});

platformRouter.patch('/admin/banners/:id', requirePermission('store.edit'), (req, res) => {
  const input = z.object({
    title: z.string().trim().min(2).max(120).optional(),
    description: z.string().trim().max(300).nullable().optional(),
    image: z.string().trim().max(400).nullable().optional(),
    ctaLabel: z.string().trim().max(40).nullable().optional(),
    ctaLink: z.string().trim().max(200).nullable().optional(),
    sortOrder: z.number().int().min(0).max(999).optional(),
    startsAt: z.string().max(30).nullable().optional(),
    endsAt: z.string().max(30).nullable().optional(),
    active: z.boolean().optional(),
  }).parse(req.body);
  const fields: Record<string, string> = { title: 'title', description: 'description', image: 'image', ctaLabel: 'cta_label', ctaLink: 'cta_link', sortOrder: 'sort_order', startsAt: 'starts_at', endsAt: 'ends_at', active: 'active' };
  const sets: string[] = [];
  const values: Array<string | number | null> = [];
  for (const [key, column] of Object.entries(fields)) {
    if (key in input) {
      sets.push(`${column}=?`);
      const value = (input as Record<string, unknown>)[key];
      values.push(key === 'active' ? (value ? 1 : 0) : value === undefined ? null : value as string | number | null);
    }
  }
  if (!sets.length) { res.json({ ok: true }); return; }
  sets.push('updated_at=CURRENT_TIMESTAMP');
  coreDb.prepare(`UPDATE banners SET ${sets.join(',')} WHERE id=?`).run(...values, String(req.params.id));
  audit(req.adminUser!.id, 'BANNER_UPDATED', 'banner', String(req.params.id), Object.keys(input));
  res.json({ ok: true });
});

platformRouter.delete('/admin/banners/:id', requirePermission('store.edit'), (req, res) => {
  coreDb.prepare('DELETE FROM banners WHERE id=?').run(String(req.params.id));
  audit(req.adminUser!.id, 'BANNER_DELETED', 'banner', String(req.params.id), {});
  res.status(204).end();
});

// ============================================================================
// CENTRAL FINANCE
// ============================================================================

platformRouter.get('/admin/finance/summary', requirePermission('finance.view'), (req, res) => {
  const from = typeof req.query.from === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.from) ? req.query.from : undefined;
  const to = typeof req.query.to === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.to) ? req.query.to : undefined;
  res.json(financeSummary(from, to));
});

platformRouter.get('/admin/finance/transactions', requirePermission('finance.view'), (req, res) => {
  const unit = typeof req.query.unit === 'string' && ['STORE', 'WHOLESALE', 'SIM', 'REPAIR', 'GENERAL'].includes(req.query.unit) ? req.query.unit : null;
  const limit = Math.max(1, Math.min(Number(req.query.limit) || 100, 300));
  const items = coreDb.prepare(`SELECT t.id, t.direction, t.business_unit AS businessUnit, t.amount, t.method, t.source_type AS sourceType,
      t.source_id AS sourceId, t.reference, t.description, t.actor_name AS actorName, t.created_at AS createdAt, a.name AS accountName
    FROM finance_transactions t LEFT JOIN finance_accounts a ON a.id=t.account_id
    WHERE (? IS NULL OR t.business_unit=?) ORDER BY t.created_at DESC LIMIT ?`).all(unit, unit, limit);
  res.json({ items });
});

platformRouter.post('/admin/finance/transactions', requirePermission('finance.record'), (req, res) => {
  const input = z.object({
    direction: z.enum(['INCOME', 'EXPENSE']),
    businessUnit: z.enum(['STORE', 'WHOLESALE', 'SIM', 'REPAIR', 'GENERAL']),
    amount: z.number().int().positive(),
    method: z.enum(['CASH', 'CARD', 'TRANSFER', 'ONLINE', 'OTHER']).default('CASH'),
    accountId: z.string().optional(),
    description: z.string().trim().min(3).max(300),
  }).parse(req.body);
  const entry = recordLedgerEntry({
    direction: input.direction,
    businessUnit: input.businessUnit,
    amount: input.amount,
    method: input.method,
    sourceType: 'MANUAL',
    description: input.description,
    accountId: input.accountId ?? null,
    actorId: req.adminUser!.id,
    actorName: req.adminUser!.name,
  });
  res.status(201).json({ id: entry?.id });
});

platformRouter.post('/admin/finance/transactions/:id/reversal', requirePermission('finance.record'), (req, res) => {
  const input = z.object({ description: z.string().trim().min(3).max(300) }).parse(req.body);
  const original = coreDb.prepare('SELECT id, direction, business_unit AS businessUnit, amount, method, source_type AS sourceType, source_id AS sourceId, account_id AS accountId FROM finance_transactions WHERE id=?')
    .get(String(req.params.id)) as Record<string, string | number | null> | undefined;
  if (!original) { sendError(res, 404, 'TRANSACTION_NOT_FOUND', 'تراکنش پیدا نشد.'); return; }
  if (original.direction === 'REVERSAL') { sendError(res, 409, 'REVERSAL_OF_REVERSAL', 'تراکنش اصلاحی قابل برگشت مجدد نیست.'); return; }
  const entry = recordLedgerEntry({
    direction: 'REVERSAL',
    businessUnit: String(original.businessUnit) as 'STORE' | 'WHOLESALE' | 'SIM' | 'REPAIR' | 'GENERAL',
    amount: Number(original.amount),
    method: String(original.method ?? 'CASH') as 'CASH' | 'CARD' | 'TRANSFER' | 'ONLINE' | 'OTHER',
    sourceType: 'REVERSAL',
    sourceId: String(original.sourceId ?? ''),
    description: input.description,
    accountId: original.accountId as string | null,
    relatedTransactionId: String(original.id),
    actorId: req.adminUser!.id,
    actorName: req.adminUser!.name,
    idempotencyKey: `reversal:${String(original.id)}`,
  });
  if (entry?.duplicate) { sendError(res, 409, 'ALREADY_REVERSED', 'این تراکنش قبلاً اصلاح شده است.'); return; }
  res.status(201).json({ id: entry?.id });
});

platformRouter.get('/admin/finance/accounts', requirePermission('finance.view'), (_req, res) => {
  res.json({ items: coreDb.prepare(`SELECT a.id, a.name, a.kind, a.active,
      COALESCE((SELECT SUM(CASE WHEN t.direction='INCOME' THEN t.amount ELSE -t.amount END) FROM finance_transactions t WHERE t.account_id=a.id),0) AS balance
    FROM finance_accounts a ORDER BY a.active DESC, a.name`).all() });
});

platformRouter.post('/admin/finance/accounts', requirePermission('finance.record'), (req, res) => {
  const input = z.object({ name: z.string().trim().min(2).max(80), kind: z.enum(['CASH_BOX', 'BANK', 'ONLINE_GATEWAY']) }).parse(req.body);
  const id = newId();
  coreDb.prepare('INSERT INTO finance_accounts (id, name, kind) VALUES (?, ?, ?)').run(id, input.name, input.kind);
  audit(req.adminUser!.id, 'FINANCE_ACCOUNT_CREATED', 'finance_account', id, input);
  res.status(201).json({ id });
});

// ============================================================================
// LOYALTY — administration
// ============================================================================

platformRouter.get('/admin/loyalty/accounts', requirePermission('loyalty.manage'), (req, res) => {
  const search = typeof req.query.q === 'string' ? `%${req.query.q.trim()}%` : '%';
  const items = coreDb.prepare(`SELECT l.customer_account_id AS accountId, l.points, l.lifetime_earned AS lifetimeEarned, l.tier,
      c.name AS customerName, c.phone, c.email
    FROM loyalty_accounts l JOIN customers c ON c.id=l.store_customer_id
    WHERE c.name LIKE ? OR c.phone LIKE ? OR c.email LIKE ? ORDER BY l.points DESC LIMIT 200`).all(search, search, search);
  res.json({ items, rules: loyaltyRules() });
});

platformRouter.post('/admin/loyalty/adjust', requirePermission('loyalty.manage'), (req, res) => {
  const input = z.object({
    customerAccountId: z.string().min(1),
    points: z.number().int().positive(),
    direction: z.enum(['EARN', 'REDEEM']),
    description: z.string().trim().min(3).max(200),
  }).parse(req.body);
  try {
    const result = adjustLoyaltyPoints({
      customerAccountId: input.customerAccountId,
      points: input.points,
      direction: input.direction === 'EARN' ? 1 : -1,
      actorId: req.adminUser!.id,
      description: input.description,
    });
    audit(req.adminUser!.id, 'LOYALTY_ADJUSTED', 'loyalty_account', input.customerAccountId, input);
    res.json({ ok: true, ...result });
  } catch (error) {
    sendError(res, 400, 'LOYALTY_ADJUST_FAILED', error instanceof Error ? error.message : 'اصلاح امتیاز انجام نشد.');
  }
});

platformRouter.get('/admin/loyalty/settings', requirePermission('loyalty.manage'), (_req, res) => {
  res.json({ rules: loyaltyRules() });
});

platformRouter.put('/admin/loyalty/settings', requirePermission('loyalty.manage'), (req, res) => {
  const input = z.object({
    earnStep: z.number().int().min(1000).max(100000000),
    redeemPointValue: z.number().int().min(100).max(10000000),
    minimumRedeemPoints: z.number().int().min(1).max(10000),
    enabled: z.boolean(),
  }).parse(req.body);
  db.prepare(`INSERT INTO store_settings (key,value_json,updated_at) VALUES ('loyalty',?,CURRENT_TIMESTAMP)
    ON CONFLICT(key) DO UPDATE SET value_json=excluded.value_json, updated_at=CURRENT_TIMESTAMP`).run(JSON.stringify(input));
  audit(req.adminUser!.id, 'LOYALTY_SETTINGS_UPDATED', 'settings', 'loyalty', input);
  res.json({ ok: true, rules: input });
});

// ============================================================================
// NOTIFICATIONS CENTER + OUTBOX (staff)
// ============================================================================

platformRouter.get('/admin/notifications', requirePermission('notifications.view'), (req, res) => {
  const module = typeof req.query.module === 'string' ? req.query.module : null;
  const unreadOnly = req.query.unread === '1';
  const items = coreDb.prepare(`SELECT id, audience, customer_account_id AS customerAccountId, module, category, priority, title, body, link,
      read_at AS readAt, created_at AS createdAt
    FROM app_notifications WHERE (? IS NULL OR module=?) ${unreadOnly ? 'AND read_at IS NULL' : ''} ORDER BY created_at DESC LIMIT 120`).all(module, module);
  const unread = (coreDb.prepare('SELECT COUNT(*) AS c FROM app_notifications WHERE read_at IS NULL').get() as { c: number }).c;
  res.json({ items, unread });
});

platformRouter.post('/admin/notifications/:id/read', requirePermission('notifications.view'), (req, res) => {
  coreDb.prepare('UPDATE app_notifications SET read_at=CURRENT_TIMESTAMP WHERE id=? AND read_at IS NULL').run(String(req.params.id));
  res.json({ ok: true });
});

platformRouter.get('/admin/messages', requirePermission('notifications.view'), (_req, res) => {
  const items = coreDb.prepare(`SELECT id, channel, recipient, template, module, status, provider, error_message AS errorMessage, created_at AS createdAt, sent_at AS sentAt
    FROM message_outbox ORDER BY created_at DESC LIMIT 100`).all();
  res.json({ items, providerConfigured: Boolean(process.env.SMS_WEBHOOK_URL) });
});

platformRouter.post('/admin/messages/process', requirePermission('notifications.view'), async (_req, res) => {
  const result = await processMessageOutbox();
  res.json({ ...result });
});

// ============================================================================
// PLATFORM AUDIT + DASHBOARD + SHIPMENTS
// ============================================================================

platformRouter.get('/admin/audit', requirePermission('audit.view'), (req, res) => {
  const limit = Math.max(1, Math.min(Number(req.query.limit) || 120, 300));
  const module = typeof req.query.module === 'string' ? req.query.module : null;
  const items = coreDb.prepare(`SELECT id, actor_id AS actorId, actor_type AS actorType, actor_name AS actorName, module, action,
      entity_type AS entityType, entity_id AS entityId, metadata_json AS metadata, created_at AS createdAt
    FROM platform_audit_logs WHERE (? IS NULL OR module=?) ORDER BY created_at DESC LIMIT ?`).all(module, module, limit);
  res.json({ items });
});

platformRouter.get('/admin/platform/dashboard', requirePermission('store.view'), (_req, res) => {
  const count = (database: typeof db | typeof coreDb | typeof repairDb, sql: string): number =>
    (database.prepare(sql).get() as { value: number }).value || 0;
  const data = {
    store: {
      ordersToday: count(db, "SELECT COUNT(*) value FROM orders WHERE date(created_at)=date('now','localtime')"),
      pendingOrders: count(db, "SELECT COUNT(*) value FROM orders WHERE status IN ('PENDING','CONFIRMED','PROCESSING')"),
      monthRevenue: count(db, "SELECT COALESCE(SUM(total),0) value FROM orders WHERE payment_status='PAID' AND strftime('%Y-%m',created_at)=strftime('%Y-%m','now','localtime')"),
      lowStock: count(db, 'SELECT COUNT(*) value FROM products WHERE active=1 AND stock<=min_stock'),
    },
    wholesale: {
      pendingOrders: count(coreDb, "SELECT COUNT(*) value FROM wholesale_orders WHERE status='PENDING_REVIEW'"),
      awaitingPayment: count(coreDb, "SELECT COUNT(*) value FROM wholesale_orders WHERE status IN ('AWAITING_PAYMENT','PARTIALLY_PAID')"),
      pendingApplications: count(coreDb, "SELECT COUNT(*) value FROM wholesale_applications WHERE status='PENDING'"),
      partners: count(coreDb, "SELECT COUNT(*) value FROM customers WHERE wholesale_status='APPROVED'"),
    },
    sim: {
      available: count(coreDb, "SELECT COUNT(*) value FROM sim_cards WHERE active=1 AND status='AVAILABLE'"),
      reserved: count(coreDb, "SELECT COUNT(*) value FROM sim_cards WHERE status='RESERVED'"),
      pendingTransfers: count(coreDb, "SELECT COUNT(*) value FROM sim_transfer_requests WHERE status IN ('SUBMITTED','UNDER_REVIEW','AWAITING_OFFICE_VISIT','DOCUMENTS_REQUIRED','READY_FOR_IN_PERSON')"),
      sold: count(coreDb, "SELECT COUNT(*) value FROM sim_cards WHERE status='SOLD'"),
    },
    repairs: {
      openTickets: count(repairDb, "SELECT COUNT(*) value FROM tickets WHERE status NOT IN ('DELIVERED','CANCELED')"),
      quotesPending: count(repairDb, "SELECT COUNT(*) value FROM tickets WHERE quote_status='SENT'"),
      deliveredMonth: count(repairDb, "SELECT COUNT(*) value FROM tickets WHERE status='DELIVERED' AND strftime('%Y-%m',created_at)=strftime('%Y-%m','now','localtime')"),
    },
    finance: (() => {
      const totals = coreDb.prepare(`SELECT COALESCE(SUM(CASE WHEN direction='INCOME' THEN amount ELSE 0 END),0) AS income,
          COALESCE(SUM(CASE WHEN direction='EXPENSE' THEN amount ELSE 0 END),0) AS expense
        FROM finance_transactions WHERE date(created_at)=date('now','localtime')`).get() as { income: number; expense: number };
      const month = coreDb.prepare(`SELECT COALESCE(SUM(CASE WHEN direction='INCOME' THEN amount ELSE 0 END),0) AS income,
          COALESCE(SUM(CASE WHEN direction='EXPENSE' THEN amount ELSE 0 END),0) AS expense
        FROM finance_transactions WHERE strftime('%Y-%m',created_at)=strftime('%Y-%m','now','localtime')`).get() as { income: number; expense: number };
      const trend = coreDb.prepare(`SELECT date(created_at) day,
          COALESCE(SUM(CASE WHEN direction='INCOME' THEN amount ELSE 0 END),0) income,
          COALESCE(SUM(CASE WHEN direction='EXPENSE' THEN amount ELSE 0 END),0) expense
        FROM finance_transactions WHERE created_at>=datetime('now','-13 days','localtime')
        GROUP BY date(created_at) ORDER BY day`).all();
      return { todayIncome: totals.income, todayExpense: totals.expense, monthIncome: month.income, monthExpense: month.expense, trend };
    })(),
    storeTrend: db.prepare(`SELECT date(created_at) day, COUNT(*) orders, COALESCE(SUM(CASE WHEN status<>'CANCELED' THEN total ELSE 0 END),0) sales
      FROM orders WHERE created_at>=datetime('now','-13 days','localtime') GROUP BY date(created_at) ORDER BY day`).all(),
    simStatuses: coreDb.prepare("SELECT status, COUNT(*) value FROM sim_cards WHERE active=1 GROUP BY status").all(),
    repairStages: repairDb.prepare("SELECT status, COUNT(*) value FROM tickets GROUP BY status").all(),
    customers: count(coreDb, 'SELECT COUNT(*) value FROM customers'),
    unreadNotifications: count(coreDb, 'SELECT COUNT(*) value FROM app_notifications WHERE read_at IS NULL AND audience=\'STAFF\''),
  };
  res.json(data);
});

platformRouter.get('/admin/shipments', requirePermission('store.view'), (_req, res) => {
  res.json({ items: coreDb.prepare(`SELECT id, tracking_code AS trackingCode, source_type AS sourceType, source_id AS sourceId, method, status,
      recipient_name AS recipientName, recipient_phone AS recipientPhone, dispatched_at AS dispatchedAt, delivered_at AS deliveredAt, created_at AS createdAt
    FROM shipments ORDER BY created_at DESC LIMIT 150`).all() });
});

platformRouter.post('/admin/shipments', requirePermission('store.orders'), (req, res) => {
  const input = z.object({
    sourceType: z.enum(['RETAIL_ORDER', 'WHOLESALE_ORDER', 'REPAIR_DELIVERY']),
    sourceId: z.string().min(1),
    method: z.enum(['COURIER', 'POST', 'PICKUP', 'OWN_FLEET']).default('COURIER'),
    recipientName: z.string().trim().min(2).max(100),
    recipientPhone: z.string().trim().min(10).max(20),
    address: z.string().trim().max(600).optional(),
    note: z.string().trim().max(300).optional(),
  }).parse(req.body);
  const trackingCode = `TRK-${randomBytes(5).toString('hex').toUpperCase()}`;
  const id = newId();
  coreDb.prepare(`INSERT INTO shipments (id, tracking_code, source_type, source_id, method, recipient_name, recipient_phone, address, note, created_by)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .run(id, trackingCode, input.sourceType, input.sourceId, input.method, input.recipientName, digits(input.recipientPhone), input.address ?? null, input.note ?? null, req.adminUser!.id);
  audit(req.adminUser!.id, 'SHIPMENT_CREATED', 'shipment', id, { trackingCode, sourceId: input.sourceId });
  res.status(201).json({ id, trackingCode });
});

platformRouter.patch('/admin/shipments/:id/status', requirePermission('store.orders'), (req, res) => {
  const input = z.object({ status: z.enum(['PREPARING', 'DISPATCHED', 'IN_TRANSIT', 'DELIVERED', 'FAILED', 'RETURNED', 'CANCELLED']) }).parse(req.body);
  const shipment = coreDb.prepare('SELECT id, status FROM shipments WHERE id=?').get(String(req.params.id)) as { id: string; status: string } | undefined;
  if (!shipment) { sendError(res, 404, 'SHIPMENT_NOT_FOUND', 'مرسوله پیدا نشد.'); return; }
  coreDb.prepare(`UPDATE shipments SET status=?, dispatched_at=CASE WHEN ? IN ('DISPATCHED','IN_TRANSIT') THEN COALESCE(dispatched_at, CURRENT_TIMESTAMP) ELSE dispatched_at END,
      delivered_at=CASE WHEN ?='DELIVERED' THEN CURRENT_TIMESTAMP ELSE delivered_at END, updated_at=CURRENT_TIMESTAMP WHERE id=?`)
    .run(input.status, input.status, input.status, String(req.params.id));
  audit(req.adminUser!.id, 'SHIPMENT_STATUS_CHANGED', 'shipment', String(req.params.id), { from: shipment.status, to: input.status });
  res.json({ ok: true });
});

platformRouter.post('/store/shipments/track', (req, res) => {
  const input = z.object({ trackingCode: z.string().trim().min(4).max(40) }).parse(req.body);
  const shipment = coreDb.prepare(`SELECT tracking_code AS trackingCode, source_type AS sourceType, method, status, recipient_name AS recipientName,
      dispatched_at AS dispatchedAt, delivered_at AS deliveredAt, updated_at AS updatedAt
    FROM shipments WHERE tracking_code=?`).get(input.trackingCode.toUpperCase()) as Record<string, unknown> | undefined;
  if (!shipment) { sendError(res, 404, 'SHIPMENT_NOT_FOUND', 'مرسوله‌ای با این کد رهگیری پیدا نشد.'); return; }
  res.json({ shipment });
});

// Export a shared helper for retail checkout loyalty redemption.
export const checkoutLoyaltyHelpers = { redeemLoyaltyPoints, awardLoyaltyPoints, loyaltyRules, notify, platformAudit, wholesaleStatusLabel };
