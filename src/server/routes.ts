/// <reference path="./types.d.ts" />
import { Router, type Request } from 'express';
import rateLimit from 'express-rate-limit';
import multer from 'multer';
import bcrypt from 'bcryptjs';
import { randomBytes, randomUUID } from 'node:crypto';
import { mkdirSync, unlinkSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { db } from './db.js';
import { z } from 'zod';
import { authenticateCustomer, authenticateUser, authorize, ensureCsrfToken, requireAuth, requireCustomerAuth, repairCustomerForSession } from './auth.js';
import { DomainError, normalizeIranianPhone } from './domain/rules.js';
import {
  customerSchema, deliverSchema, loginSchema, partSchema, paymentSchema, publicTrackSchema, organizationRequestSchema, organizationRequestStatusSchema,
  settingsSchema, statusSchema, stockReceiptSchema, supplierSchema, ticketPartSchema, ticketSchema,
  ticketUpdateSchema, userSchema, publicBookingSchema, customerRegisterSchema, reviewSchema, reviewModerationSchema, customerAccountApprovalSchema,
} from './validation.js';
import { addPartToTicket, createPart, createSupplier, listParts, listStockMovements, listSuppliers, receiveStock, updatePart } from './services/inventory.js';
import { dispatchNotification } from './services/notifications.js';
import { addPayment, deliverTicket, getInvoice, listInvoices, listWarranties } from './services/billing.js';
import { changeTicketStatus, createTicket, decideQuotation, getPublicTicket, getTicket, listTickets, sendQuotation, updateTicket } from './services/tickets.js';
import { audit, newId, parseSetting } from './utils.js';
import { createStoreCustomerAccount, ensureIdentityLink } from '../shared/services.js';
import { coreDb } from '../shared/core.js';
import { getSetting as getStoreSetting } from '../storeApp/server/db.js';

function routeId(req: Request): string {
  const value = req.params.id;
  return Array.isArray(value) ? (value[0] ?? '') : value;
}

function routeParam(req: Request, key: string): string {
  const value = req.params[key];
  return Array.isArray(value) ? (value[0] ?? '') : (value ?? '');
}

async function startCustomerSession(req: Request, customerAccountId: string): Promise<string> {
  await new Promise<void>((resolve, reject) => req.session.regenerate((error) => error ? reject(error) : resolve()));
  req.session.customerId = customerAccountId;
  const csrfToken = randomBytes(32).toString('hex');
  req.session.csrfToken = csrfToken;
  await new Promise<void>((resolve, reject) => req.session.save((error) => error ? reject(error) : resolve()));
  return csrfToken;
}

export const router = Router();
const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 12, standardHeaders: 'draft-8', legacyHeaders: false, message: { error: { code: 'RATE_LIMIT', message: 'تعداد تلاش‌ها زیاد است؛ کمی بعد دوباره تلاش کنید.' } } });
const trackLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 20, standardHeaders: 'draft-8', legacyHeaders: false, message: { error: { code: 'RATE_LIMIT', message: 'تعداد درخواست‌های پیگیری زیاد است؛ کمی بعد دوباره تلاش کنید.' } } });
const bookingLimiter = rateLimit({ windowMs: 60 * 60 * 1000, limit: 8, standardHeaders: 'draft-8', legacyHeaders: false, message: { error: { code: 'RATE_LIMIT', message: 'درخواست‌های ثبت تعمیر زیاد است؛ کمی بعد دوباره تلاش کنید.' } } });
const customerRegisterLimiter = rateLimit({ windowMs: 60 * 60 * 1000, limit: 5, standardHeaders: 'draft-8', legacyHeaders: false, message: { error: { code: 'RATE_LIMIT', message: 'تعداد تلاش‌های ثبت‌نام زیاد است؛ کمی بعد دوباره تلاش کنید.' } } });
const customerReviewLimiter = rateLimit({ windowMs: 60 * 60 * 1000, limit: 5, standardHeaders: 'draft-8', legacyHeaders: false, message: { error: { code: 'RATE_LIMIT', message: 'تعداد ارسال نظر زیاد است؛ کمی بعد دوباره تلاش کنید.' } } });

router.get('/health', (_req, res) => res.json({ ok: true, service: 'afshar-repairs', timestamp: new Date().toISOString() }));
router.get('/auth/csrf', ensureCsrfToken);

router.get('/public/shop-profile', (_req, res) => {
  const profile = getStoreSetting('profile', { name: '', phone: '', address: '', workingHours: '' });
  res.json({ shopName: profile.name ?? '', phone: profile.phone ?? '', address: profile.address ?? '', workingHours: profile.workingHours ?? '' });
});

router.get('/public/reviews', (_req, res) => {
  const items = db.prepare(`SELECT r.id, r.rating, r.comment, r.created_at AS createdAt, d.brand, d.model,
      CASE WHEN instr(c.name, ' ') > 0 THEN substr(c.name, 1, instr(c.name, ' ') - 1) ELSE c.name END AS customerName
    FROM ticket_reviews r JOIN customers c ON c.id=r.customer_id
    JOIN tickets t ON t.id=r.ticket_id JOIN devices d ON d.id=t.device_id
    WHERE r.status='PUBLISHED' ORDER BY r.created_at DESC LIMIT 12`).all();
  const summary = db.prepare(`SELECT COUNT(*) AS count, ROUND(AVG(rating), 1) AS average FROM ticket_reviews WHERE status='PUBLISHED'`).get() as { count: number; average: number | null };
  res.json({ items, count: summary.count, average: summary.average ?? 0 });
});

router.post('/customer-auth/register', customerRegisterLimiter, async (req, res) => {
  const input = customerRegisterSchema.parse(req.body);
  const email = input.email.trim().toLowerCase();
  const phone = normalizeIranianPhone(input.phone);
  // Unified identity: the platform (store) account is created first and the
  // repair-side record is linked to it. Legacy repair-only accounts continue
  // to work through the same unified login.
  let platformAccountId: string;
  try {
    const created = await createStoreCustomerAccount({ name: input.name, phone, email, password: input.password });
    platformAccountId = created.accountId;
  } catch (error) {
    if (error instanceof Error && error.message === 'CUSTOMER_EMAIL_EXISTS') {
      throw new DomainError('این ایمیل قبلاً برای یک حساب مشتری ثبت شده است؛ وارد حساب قبلی شوید.', 409, 'CUSTOMER_EMAIL_EXISTS');
    }
    if (error instanceof Error && error.message === 'CUSTOMER_PHONE_EXISTS') {
      throw new DomainError('برای این شماره موبایل حساب مشتری وجود دارد؛ با ایمیل و رمز قبلی وارد شوید.', 409, 'CUSTOMER_PHONE_EXISTS');
    }
    throw error;
  }
  const existingCustomer = db.prepare('SELECT id, name FROM customers WHERE normalized_phone=?').get(phone) as { id: string; name: string } | undefined;
  const repairCustomerId = existingCustomer?.id ?? newId();
  // A pre-existing repair record (created at the counter) requires staff identity
  // verification before the online account attaches to that repair history.
  const pendingApproval = Boolean(existingCustomer);
  const passwordHash = await bcrypt.hash(input.password, 12);
  db.transaction(() => {
    if (!existingCustomer) {
      db.prepare(`INSERT INTO customers (id, name, phone, normalized_phone, email) VALUES (?, ?, ?, ?, ?)`)
        .run(repairCustomerId, input.name.trim(), phone, phone, email);
    } else {
      // Link-request marker preserved for the repair-side approval workflow.
      db.prepare(`INSERT INTO customer_accounts (id, customer_id, email, password_hash, active) VALUES (?, ?, ?, ?, 0)`)
        .run(newId(), repairCustomerId, email, passwordHash);
    }
  })();
  const platformAccount = coreDb.prepare('SELECT customer_id AS customerId FROM customer_accounts WHERE id=?').get(platformAccountId) as { customerId: string } | undefined;
  ensureIdentityLink(platformAccount?.customerId ?? '', phone, email, pendingApproval ? null : repairCustomerId);
  audit(null, existingCustomer ? 'CUSTOMER_ACCOUNT_LINK_REQUESTED' : 'CUSTOMER_ACCOUNT_CREATED', 'customer_account', platformAccountId, { customerId: repairCustomerId, email });
  if (pendingApproval) {
    res.status(202).json({ pendingApproval: true, message: 'حساب شما ساخته شد؛ برای اتصال به سوابق قبلی تعمیرگاه، تأیید هویت توسط پذیرش لازم است.' });
    return;
  }
  const csrfToken = await startCustomerSession(req, platformAccountId);
  res.status(201).json({ pendingApproval: false, customer: { id: platformAccountId, customerId: repairCustomerId, name: input.name.trim(), email, phone }, csrfToken });
});

router.post('/customer-auth/login', loginLimiter, async (req, res) => {
  const input = loginSchema.parse(req.body);
  const normalizedEmail = input.email.trim().toLowerCase();
  const accountState = db.prepare('SELECT active FROM customer_accounts WHERE email=? COLLATE NOCASE').get(normalizedEmail) as { active: number } | undefined;
  if (accountState && accountState.active !== 1) { res.status(403).json({ error: { code: 'CUSTOMER_ACCOUNT_PENDING', message: 'درخواست اتصال حساب شما هنوز توسط فروشگاه تأیید نشده است.' } }); return; }
  const customer = await authenticateCustomer(normalizedEmail, input.password);
  if (!customer) { res.status(401).json({ error: { code: 'CUSTOMER_LOGIN_FAILED', message: 'ایمیل یا گذرواژه صحیح نیست.' } }); return; }
  const csrfToken = await startCustomerSession(req, customer.id);
  res.json({ customer, csrfToken });
});

router.get('/customer-auth/me', requireCustomerAuth, (req, res) => res.json({ customer: req.customerAccount }));
router.post('/customer-auth/logout', requireCustomerAuth, (req, res) => {
  req.session.destroy((error) => {
    if (error) { res.status(500).json({ error: { code: 'LOGOUT_FAILED', message: 'خروج از حساب انجام نشد.' } }); return; }
    res.clearCookie('afshar.sid', { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production' });
    res.status(204).end();
  });
});

router.get('/customer-auth/tickets', requireCustomerAuth, (req, res) => {
  const customerId = req.customerAccount!.customerId;
  const items = db.prepare(`SELECT t.id, t.ticket_no AS ticketNo, t.status, t.fault, t.received_at AS receivedAt,
      t.updated_at AS updatedAt, t.delivered_at AS deliveredAt,
      t.quote_status AS quoteStatus, t.quoted_amount AS quotedAmount, t.approved_amount AS approvedAmount,
      d.type AS deviceType, d.brand, d.model,
      r.status AS reviewStatus, r.rating AS reviewRating
    FROM tickets t JOIN devices d ON d.id=t.device_id LEFT JOIN ticket_reviews r ON r.ticket_id=t.id
    WHERE t.customer_id=? ORDER BY t.created_at DESC LIMIT 100`).all(customerId);
  const pending = db.prepare(`SELECT reference_no AS referenceNo, status, brand, model, fault, created_at AS createdAt
    FROM intake_requests WHERE customer_id=? AND status='PENDING' ORDER BY created_at DESC LIMIT 50`).all(customerId);
  res.json({ items, pending });
});

// Customer decision on the repair quotation (unified account). The repair can
// only start once this decision is APPROVED on the server.
router.post('/customer-auth/tickets/:ticketId/quote-decision', requireCustomerAuth, (req, res) => {
  const input = z.object({ decision: z.enum(['APPROVED', 'REJECTED']), note: z.string().trim().max(500).optional() }).parse(req.body);
  const ticketId = routeParam(req, 'ticketId');
  const customerId = req.customerAccount!.customerId;
  const ticket = db.prepare('SELECT id FROM tickets WHERE id=? AND customer_id=?').get(ticketId, customerId) as { id: string } | undefined;
  if (!ticket) throw new DomainError('پرونده‌ای با این مشخصات در حساب شما پیدا نشد.', 404, 'CUSTOMER_TICKET_NOT_FOUND');
  const result = decideQuotation({
    ticketId,
    decision: input.decision,
    method: 'ONLINE_ACCOUNT',
    actorId: req.customerAccount!.id,
    actorName: req.customerAccount!.name,
    note: input.note,
  });
  res.json(result);
});

// Guest customers (no account) approve their quotation with ticket number + phone.
router.post('/public/quote-decision', trackLimiter, (req, res) => {
  const input = z.object({
    ticketNo: z.string().trim().min(4).max(40),
    phone: z.string().trim().min(10).max(20),
    decision: z.enum(['APPROVED', 'REJECTED']),
    note: z.string().trim().max(500).optional(),
  }).parse(req.body);
  const normalized = normalizeIranianPhone(input.phone);
  const ticket = db.prepare(`SELECT t.id, t.customer_id AS customerId FROM tickets t JOIN customers c ON c.id=t.customer_id
    WHERE t.ticket_no=? AND c.normalized_phone=?`).get(input.ticketNo.trim().toUpperCase(), normalized) as { id: string; customerId: string } | undefined;
  if (!ticket) throw new DomainError('پرونده‌ای با این شناسه و شماره تماس پیدا نشد.', 404, 'TRACK_NOT_FOUND');
  const result = decideQuotation({ ticketId: ticket.id, decision: input.decision, method: 'ONLINE_TRACK', actorId: null, actorName: 'تأیید مهمان', note: input.note });
  res.json(result);
});

router.post('/customer-auth/tickets/:ticketId/review', requireCustomerAuth, customerReviewLimiter, (req, res) => {
  const input = reviewSchema.parse(req.body);
  const ticketId = routeParam(req, 'ticketId');
  const customerId = req.customerAccount!.customerId;
  const ticket = db.prepare(`SELECT status FROM tickets WHERE id=? AND customer_id=?`).get(ticketId, customerId) as { status: string } | undefined;
  if (!ticket) throw new DomainError('پرونده‌ای با این مشخصات در حساب شما پیدا نشد.', 404, 'CUSTOMER_TICKET_NOT_FOUND');
  if (ticket.status !== 'DELIVERED') throw new DomainError('پس از تحویل دستگاه می‌توانید تجربه خود را ثبت کنید.', 409, 'TICKET_NOT_DELIVERED');
  if (db.prepare('SELECT 1 FROM ticket_reviews WHERE ticket_id=?').get(ticketId)) throw new DomainError('برای این پرونده قبلاً نظر ثبت شده است.', 409, 'REVIEW_ALREADY_EXISTS');
  const reviewId = newId();
  db.prepare(`INSERT INTO ticket_reviews (id, ticket_id, customer_id, rating, comment) VALUES (?, ?, ?, ?, ?)`)
    .run(reviewId, ticketId, customerId, input.rating, input.comment.trim());
  audit(null, 'CUSTOMER_REVIEW_SUBMITTED', 'ticket_review', reviewId, { ticketId, customerId, rating: input.rating });
  res.status(201).json({ id: reviewId, status: 'PENDING', message: 'نظر شما برای بررسی به مدیریت ارسال شد.' });
});

router.post('/auth/login', loginLimiter, async (req, res) => {
  const input = loginSchema.parse(req.body);
  const user = await authenticateUser(input.email, input.password);
  if (!user) { res.status(401).json({ error: { code: 'LOGIN_FAILED', message: 'ایمیل یا گذرواژه صحیح نیست.' } }); return; }
  await new Promise<void>((resolve, reject) => req.session.regenerate((error) => error ? reject(error) : resolve()));
  req.session.userId = user.id;
  req.session.csrfToken = randomBytes(32).toString('hex');
  await new Promise<void>((resolve, reject) => req.session.save((error) => error ? reject(error) : resolve()));
  res.json({ user, csrfToken: req.session.csrfToken });
});

router.get('/auth/me', requireAuth, (req, res) => res.json({ user: req.user }));
router.post('/auth/logout', requireAuth, (req, res) => {
  req.session.destroy((error) => {
    if (error) { res.status(500).json({ error: { code: 'LOGOUT_FAILED', message: 'خروج از حساب انجام نشد.' } }); return; }
    res.clearCookie('afshar.sid', { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production' });
    res.status(204).end();
  });
});

router.post('/public/booking', bookingLimiter, (req, res) => {
  const input = publicBookingSchema.parse(req.body);
  const referenceNo = `REQ-${randomBytes(8).toString('hex').toUpperCase()}`;
  const sessionCustomer = repairCustomerForSession(req);
  const customerName = sessionCustomer?.name ?? input.name;
  const phone = sessionCustomer?.phone ? normalizeIranianPhone(sessionCustomer.phone) : normalizeIranianPhone(input.phone);
  const linkedCustomerId = sessionCustomer?.customerId ?? null;
  db.prepare(`INSERT INTO intake_requests (id, reference_no, customer_name, phone, normalized_phone, customer_id, device_type, brand, model,
    imei, serial_number, fault, description, delivery_method, delivery_address, privacy_consent, consented_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, CURRENT_TIMESTAMP)`)
    .run(newId(), referenceNo, customerName, phone, phone, linkedCustomerId, input.deviceType, input.brand, input.model,
      input.imei || null, input.serialNumber || null, input.fault, input.description || null,
      input.deliveryMethod, input.deliveryAddress || null);
  void dispatchNotification('intake.requested', phone, { referenceNo, name: customerName, device: `${input.brand} ${input.model}` });
  res.status(201).json({ referenceNo, status: 'PENDING' });
});

router.post('/public/track', trackLimiter, (req, res) => {
  const input = publicTrackSchema.parse(req.body);
  res.json({ ticket: getPublicTicket(input.ticketNo.toUpperCase(), normalizeIranianPhone(input.phone)) });
});

router.post('/public/organization-requests', bookingLimiter, (req, res) => {
  const input = organizationRequestSchema.parse(req.body);
  const phone = normalizeIranianPhone(input.phone);
  const id = newId();
  const referenceNo = `B2B-${randomBytes(4).toString('hex').toUpperCase()}`;
  db.prepare(`INSERT INTO organization_requests (id, reference_no, organization_name, contact_name, phone, normalized_phone, quantity_band, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).run(id, referenceNo, input.organizationName, input.contactName, phone, phone, input.quantityBand, input.notes || null);
  void dispatchNotification('organization.requested', phone, { referenceNo, organizationName: input.organizationName, quantityBand: input.quantityBand });
  res.status(201).json({ referenceNo, status: 'NEW' });
});

router.use(requireAuth);

router.get('/dashboard', (req, res) => {
  const technicianFilter = req.user?.role === 'TECHNICIAN' ? 'AND assigned_to = ?' : '';
  const ticketParams = req.user?.role === 'TECHNICIAN' ? [req.user.id] : [];
  const statusRows = db.prepare(`SELECT status, COUNT(*) AS count FROM tickets WHERE status NOT IN ('DELIVERED','CANCELED') ${technicianFilter} GROUP BY status`).all(...ticketParams) as Array<{ status: string; count: number }>;
  const statusCounts = Object.fromEntries(statusRows.map((row) => [row.status, row.count]));
  const openTickets = statusRows.reduce((total, row) => total + row.count, 0);
  const revenueToday = db.prepare("SELECT COALESCE(SUM(amount),0) AS total FROM payments WHERE date(paid_at)=date('now','localtime')").get() as { total: number };
  const outstanding = db.prepare("SELECT COALESCE(SUM(total-paid_amount),0) AS total FROM invoices WHERE status!='PAID'").get() as { total: number };
  const ready = db.prepare("SELECT COUNT(*) AS count FROM tickets WHERE status='READY' " + (req.user?.role === 'TECHNICIAN' ? 'AND assigned_to=?' : '')).get(...ticketParams) as { count: number };
  const lowStock = db.prepare('SELECT COUNT(*) AS count FROM parts WHERE active=1 AND stock<=min_stock').get() as { count: number };
  const recent = db.prepare(`SELECT t.id, t.ticket_no AS ticketNo, t.status, t.priority, t.fault, t.updated_at AS updatedAt,
      c.name AS customerName, c.phone AS customerPhone, d.brand, d.model
    FROM tickets t JOIN customers c ON c.id=t.customer_id JOIN devices d ON d.id=t.device_id
    ${req.user?.role === 'TECHNICIAN' ? 'WHERE t.assigned_to=?' : ''}
    ORDER BY t.updated_at DESC LIMIT 7`).all(...ticketParams);
  const techs = db.prepare(`SELECT u.id, u.name, COUNT(t.id) AS activeTickets FROM users u
    LEFT JOIN tickets t ON t.assigned_to=u.id AND t.status NOT IN ('DELIVERED','CANCELED')
    WHERE u.role='TECHNICIAN' AND u.active=1 GROUP BY u.id ORDER BY activeTickets DESC LIMIT 5`).all();
  const canViewMoney = req.user?.role === 'OWNER' || req.user?.role === 'CASHIER';
  const intake14 = db.prepare(`SELECT date(created_at) day, COUNT(*) count FROM tickets
    WHERE created_at>=datetime('now','-13 days','localtime') GROUP BY date(created_at) ORDER BY day`).all() as Array<{ day: string; count: number }>;
  const completedMonth = db.prepare(`SELECT COUNT(*) AS count FROM tickets WHERE status='DELIVERED' AND strftime('%Y-%m',created_at)=strftime('%Y-%m','now','localtime')`).get() as { count: number };
  const finance = canViewMoney ? (() => {
    const monthRevenue = db.prepare(`SELECT COALESCE(SUM(amount),0) AS total FROM payments
      WHERE date(paid_at) >= date('now','start of month','localtime') AND date(paid_at) <= date('now','localtime')`).get() as { total: number };
    const unpaidCount = db.prepare(`SELECT COUNT(*) AS count FROM invoices WHERE status!='PAID'`).get() as { count: number };
    const weeklyRevenue = db.prepare(`SELECT date(paid_at) AS day, SUM(amount) AS amount FROM payments
      WHERE date(paid_at) >= date('now','-6 days','localtime') AND date(paid_at) <= date('now','localtime')
      GROUP BY date(paid_at) ORDER BY day`).all() as Array<{ day: string; amount: number }>;
    const recentPayments = db.prepare(`SELECT p.id, p.amount, p.method, p.paid_at AS paidAt, i.invoice_no AS invoiceNo,
      c.name AS customerName, t.ticket_no AS ticketNo FROM payments p JOIN invoices i ON i.id=p.invoice_id
      JOIN customers c ON c.id=i.customer_id JOIN tickets t ON t.id=i.ticket_id
      ORDER BY p.paid_at DESC LIMIT 6`).all();
    return { monthRevenue: monthRevenue.total, unpaidInvoices: unpaidCount.count, weeklyRevenue, recentPayments };
  })() : null;
  res.json({ kpis: { openTickets, revenueToday: canViewMoney ? revenueToday.total : 0, outstanding: canViewMoney ? outstanding.total : 0, ready: ready.count, lowStock: lowStock.count }, statusCounts, recent, technicians: req.user?.role === 'OWNER' ? techs : [], finance, intake14, completedMonth: completedMonth.count });
});

// Customers
router.get('/customers', authorize('OWNER', 'CASHIER', 'TECHNICIAN'), (req, res) => {
  const search = String(req.query.search ?? '').trim();
  const term = `%${search}%`;
  const canViewFinance = req.user?.role === 'OWNER' || req.user?.role === 'CASHIER';
  const financialProjection = canViewFinance
    ? ', (SELECT COALESCE(SUM(i.total),0) FROM invoices i WHERE i.customer_id=c.id) AS invoicedTotal'
    : '';
  const rows = db.prepare(`SELECT c.id, c.name, c.phone, c.email, c.address, c.notes, c.created_at AS createdAt,
    (SELECT COUNT(*) FROM tickets t WHERE t.customer_id=c.id) AS ticketCount${financialProjection}
    FROM customers c
    WHERE c.archived=0 AND (?='' OR c.name LIKE ? OR c.phone LIKE ?)
      AND (? != 'TECHNICIAN' OR EXISTS (SELECT 1 FROM tickets assigned WHERE assigned.customer_id=c.id AND assigned.assigned_to=?))
    ORDER BY c.updated_at DESC LIMIT 200`).all(search, term, term, req.user?.role ?? '', req.user?.id ?? '');
  res.json({ items: rows });
});

router.get('/customers/:id', authorize('OWNER', 'CASHIER', 'TECHNICIAN'), (req, res) => {
  const customer = db.prepare(`SELECT id, name, phone, email, address, notes, created_at AS createdAt
    FROM customers WHERE id=? AND archived=0`).get(routeId(req)) as Record<string, unknown> | undefined;
  if (!customer) throw new DomainError('مشتری پیدا نشد.', 404, 'CUSTOMER_NOT_FOUND');
  if (req.user?.role === 'TECHNICIAN') {
    const assigned = db.prepare('SELECT 1 FROM tickets WHERE customer_id=? AND assigned_to=? LIMIT 1').get(routeId(req), req.user.id);
    if (!assigned) throw new DomainError('به اطلاعات این مشتری دسترسی ندارید.', 403, 'FORBIDDEN');
  }
  const filters = req.user?.role === 'TECHNICIAN' ? 'AND t.assigned_to=?' : '';
  const args = req.user?.role === 'TECHNICIAN' ? [routeId(req), req.user.id] : [routeId(req)];
  const tickets = db.prepare(`SELECT t.id, t.ticket_no AS ticketNo, t.status, t.fault, t.received_at AS receivedAt,
      d.brand, d.model ${req.user?.role === 'TECHNICIAN' ? '' : ', i.total AS invoiceTotal, i.paid_amount AS paidAmount'}
    FROM tickets t JOIN devices d ON d.id=t.device_id
    ${req.user?.role === 'TECHNICIAN' ? '' : 'LEFT JOIN invoices i ON i.ticket_id=t.id'}
    WHERE t.customer_id=? ${filters} ORDER BY t.received_at DESC LIMIT 100`).all(...args);
  res.json({ customer, tickets });
});

router.post('/customers', authorize('OWNER', 'CASHIER'), (req, res) => {
  const input = customerSchema.parse(req.body);
  const phone = normalizeIranianPhone(input.phone);
  const exists = db.prepare('SELECT id FROM customers WHERE normalized_phone=?').get(phone);
  if (exists) throw new DomainError('این شماره موبایل قبلاً به مشتری دیگری اختصاص یافته است.', 409, 'CUSTOMER_PHONE_EXISTS');
  const id = newId();
  db.prepare(`INSERT INTO customers (id, name, phone, normalized_phone, email, address, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?)`)
    .run(id, input.name, phone, phone, input.email || null, input.address || null, input.notes || null);
  audit(req.user!.id, 'CUSTOMER_CREATED', 'customer', id);
  res.status(201).json({ id });
});

router.patch('/customers/:id', authorize('OWNER', 'CASHIER'), (req, res) => {
  const input = customerSchema.partial().parse(req.body);
  if (!Object.keys(input).length) throw new DomainError('تغییری برای ذخیره وجود ندارد.');
  const fields: string[] = [];
  const values: Array<string | null> = [];
  if (input.name !== undefined) { fields.push('name=?'); values.push(input.name); }
  if (input.phone !== undefined) {
    const phone = normalizeIranianPhone(input.phone);
    const duplicate = db.prepare('SELECT id FROM customers WHERE normalized_phone=? AND id<>?').get(phone, routeId(req));
    if (duplicate) throw new DomainError('این شماره موبایل برای مشتری دیگری ثبت شده است.', 409, 'CUSTOMER_PHONE_EXISTS');
    fields.push('phone=?', 'normalized_phone=?'); values.push(phone, phone);
  }
  if (input.email !== undefined) { fields.push('email=?'); values.push(input.email || null); }
  if (input.address !== undefined) { fields.push('address=?'); values.push(input.address || null); }
  if (input.notes !== undefined) { fields.push('notes=?'); values.push(input.notes || null); }
  fields.push('updated_at=CURRENT_TIMESTAMP'); values.push(routeId(req));
  const result = db.prepare(`UPDATE customers SET ${fields.join(',')} WHERE id=? AND archived=0`).run(...values);
  if (!result.changes) throw new DomainError('مشتری پیدا نشد.', 404, 'CUSTOMER_NOT_FOUND');
  audit(req.user!.id, 'CUSTOMER_UPDATED', 'customer', routeId(req));
  res.json({ ok: true });
});

router.delete('/customers/:id', authorize('OWNER'), (req, res) => {
  const result = db.prepare('UPDATE customers SET archived=1, updated_at=CURRENT_TIMESTAMP WHERE id=? AND archived=0').run(routeId(req));
  if (!result.changes) throw new DomainError('مشتری پیدا نشد.', 404, 'CUSTOMER_NOT_FOUND');
  audit(req.user!.id, 'CUSTOMER_ARCHIVED', 'customer', routeId(req));
  res.status(204).end();
});

// Public requests awaiting counter acceptance
router.get('/intake-requests', authorize('OWNER', 'CASHIER'), (_req, res) => {
  const items = db.prepare(`SELECT id, reference_no AS referenceNo, customer_name AS customerName, phone,
    device_type AS deviceType, brand, model, fault, delivery_method AS deliveryMethod, status, created_at AS createdAt
    FROM intake_requests WHERE status='PENDING' ORDER BY created_at DESC LIMIT 100`).all();
  res.json({ items });
});

router.post('/intake-requests/:id/convert', authorize('OWNER', 'CASHIER'), (req, res) => {
  const result = db.transaction(() => {
    const intake = db.prepare("SELECT * FROM intake_requests WHERE id=? AND status='PENDING'").get(routeId(req)) as { customer_id: string | null; customer_name: string; phone: string; device_type: string; brand: string; model: string; imei: string | null; serial_number: string | null; fault: string; description: string | null; delivery_method: string; delivery_address: string | null } | undefined;
    if (!intake) throw new DomainError('درخواست جدید پیدا نشد یا قبلاً بررسی شده است.', 404, 'INTAKE_NOT_FOUND');
    const created = createTicket(req.user!, {
      customerId: intake.customer_id ?? undefined, customerName: intake.customer_name, customerPhone: intake.phone, deviceType: intake.device_type, brand: intake.brand,
      model: intake.model, imei: intake.imei ?? undefined, serialNumber: intake.serial_number ?? undefined, fault: intake.fault,
      description: intake.description ?? undefined, deliveryMethod: intake.delivery_method,
      deliveryAddress: intake.delivery_address ?? undefined, priority: 'NORMAL',
    });
    const updated = db.prepare("UPDATE intake_requests SET status='ACCEPTED', ticket_id=?, processed_at=CURRENT_TIMESTAMP WHERE id=? AND status='PENDING'")
      .run(created.ticketId, routeId(req));
    if (!updated.changes) throw new DomainError('این درخواست هم‌زمان توسط کاربر دیگری بررسی شده است.', 409, 'INTAKE_ALREADY_PROCESSED');
    audit(req.user!.id, 'PUBLIC_INTAKE_ACCEPTED', 'intake_request', routeId(req), { ticketNo: created.ticketNo });
    return created;
  })();
  res.status(201).json(result);
});

router.post('/intake-requests/:id/decline', authorize('OWNER', 'CASHIER'), (req, res) => {
  const result = db.prepare("UPDATE intake_requests SET status='DECLINED', processed_at=CURRENT_TIMESTAMP WHERE id=? AND status='PENDING'").run(routeId(req));
  if (!result.changes) throw new DomainError('درخواست پیدا نشد یا قبلاً بررسی شده است.', 409, 'INTAKE_ALREADY_PROCESSED');
  audit(req.user!.id, 'PUBLIC_INTAKE_DECLINED', 'intake_request', routeId(req));
  res.json({ ok: true });
});

// Tickets
router.get('/tickets', (req, res) => {
  const result = listTickets(req.user!, {
    search: typeof req.query.search === 'string' ? req.query.search : undefined,
    status: typeof req.query.status === 'string' ? req.query.status : undefined,
    limit: Number(req.query.limit) || 40, offset: Number(req.query.offset) || 0,
  });
  res.json(result);
});

router.post('/tickets', authorize('OWNER', 'CASHIER'), (req, res) => {
  const input = ticketSchema.parse(req.body);
  const result = createTicket(req.user!, input);
  res.status(201).json(result);
});

router.get('/tickets/:id', (req, res) => res.json({ ticket: getTicket(req.user!, routeId(req)) }));

router.patch('/tickets/:id', (req, res) => {
  const input = ticketUpdateSchema.parse(req.body);
  updateTicket(req.user!, routeId(req), input);
  res.json({ ok: true, ticket: getTicket(req.user!, routeId(req)) });
});

router.patch('/tickets/:id/status', (req, res) => {
  const input = statusSchema.parse(req.body);
  const result = changeTicketStatus(req.user!, routeId(req), input.status);
  res.json(result);
});

// Repair quotation workflow: record the final estimate and request approval.
router.post('/tickets/:id/quote', authorize('OWNER', 'CASHIER'), (req, res) => {
  const input = z.object({ quotedAmount: z.number().int().positive(), note: z.string().trim().max(500).optional() }).parse(req.body);
  const result = sendQuotation({ id: req.user!.id, name: req.user!.name, role: req.user!.role }, routeId(req), input);
  res.status(201).json(result);
});

router.get('/tickets/:id/quote', (req, res) => {
  const ticket = getTicket(req.user!, routeId(req));
  res.json({ quote: ticket.quote });
});

router.post('/tickets/:id/parts', authorize('OWNER', 'TECHNICIAN'), (req, res) => {
  const input = ticketPartSchema.parse(req.body);
  const result = addPartToTicket(req.user!, routeId(req), input);
  res.status(201).json(result);
});

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, callback) => {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype)) { callback(new Error('File type is not allowed')); return; }
    callback(null, true);
  },
});

function validImageMime(buffer: Buffer): 'image/jpeg' | 'image/png' | 'image/webp' | null {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'image/jpeg';
  if (buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return 'image/png';
  if (buffer.length >= 12 && buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  return null;
}

router.post('/tickets/:id/photos', authorize('OWNER', 'TECHNICIAN', 'CASHIER'), upload.single('photo'), (req, res) => {
  const ticket = db.prepare('SELECT id, assigned_to FROM tickets WHERE id=?').get(routeId(req)) as { id: string; assigned_to: string | null } | undefined;
  if (!ticket) throw new DomainError('تعمیر پیدا نشد.', 404, 'TICKET_NOT_FOUND');
  if (req.user?.role === 'TECHNICIAN' && ticket.assigned_to !== req.user.id) throw new DomainError('به این تعمیر دسترسی ندارید.', 403, 'FORBIDDEN');
  if (!req.file) throw new DomainError('فایل تصویر انتخاب نشده است.');
  const actualMime = validImageMime(req.file.buffer);
  if (!actualMime || actualMime !== req.file.mimetype) throw new DomainError('محتوای فایل با نوع تصویر اعلام‌شده یکسان نیست.', 415, 'INVALID_IMAGE');
  const extension = actualMime === 'image/jpeg' ? '.jpg' : actualMime === 'image/png' ? '.png' : '.webp';
  const storagePath = path.join(path.resolve(process.env.UPLOAD_DIR ?? './uploads'), `${randomUUID()}${extension}`);
  mkdirSync(path.dirname(storagePath), { recursive: true });
  writeFileSync(storagePath, req.file.buffer, { flag: 'wx', mode: 0o600 });
  const id = newId();
  try {
    db.prepare(`INSERT INTO ticket_photos (id, ticket_id, file_name, storage_path, mime_type, size_bytes, uploaded_by)
      VALUES (?, ?, ?, ?, ?, ?, ?)`).run(id, routeId(req), req.file.originalname.slice(0, 180), storagePath, actualMime, req.file.size, req.user!.id);
  } catch (error) {
    unlinkSync(storagePath);
    throw error;
  }
  audit(req.user!.id, 'TICKET_PHOTO_ADDED', 'ticket', routeId(req), { photoId: id });
  res.status(201).json({ id });
});

router.get('/tickets/:ticketId/photos/:photoId', (req, res) => {
  const ticket = db.prepare('SELECT assigned_to FROM tickets WHERE id=?').get(req.params.ticketId) as { assigned_to: string | null } | undefined;
  if (!ticket) throw new DomainError('تعمیر پیدا نشد.', 404, 'TICKET_NOT_FOUND');
  if (req.user?.role === 'TECHNICIAN' && ticket.assigned_to !== req.user.id) throw new DomainError('به این تعمیر دسترسی ندارید.', 403, 'FORBIDDEN');
  const photo = db.prepare('SELECT storage_path, mime_type FROM ticket_photos WHERE id=? AND ticket_id=?').get(req.params.photoId, req.params.ticketId) as { storage_path: string; mime_type: string } | undefined;
  if (!photo) throw new DomainError('تصویر پیدا نشد.', 404, 'PHOTO_NOT_FOUND');
  res.setHeader('Cache-Control', 'private, no-store');
  res.type(photo.mime_type).sendFile(photo.storage_path);
});

router.post('/tickets/:id/deliver', authorize('OWNER', 'CASHIER'), (req, res) => {
  const input = deliverSchema.parse(req.body ?? {});
  res.json(deliverTicket(req.user!, routeId(req), input));
});

// Parts, suppliers and stock
router.get('/parts', authorize('OWNER', 'TECHNICIAN', 'CASHIER'), (req, res) => {
  const items = listParts();
  res.json({ items: req.user?.role === 'TECHNICIAN'
    ? items.map(({ costPrice: _cost, sellPrice: _sell, ...part }) => part)
    : items });
});
router.post('/parts', authorize('OWNER', 'CASHIER'), (req, res) => {
  const input = partSchema.parse(req.body);
  res.status(201).json(createPart(req.user!, input));
});
router.patch('/parts/:id', authorize('OWNER', 'CASHIER'), (req, res) => {
  const input = partSchema.partial().parse(req.body);
  updatePart(req.user!, routeId(req), input);
  res.json({ ok: true });
});
router.post('/inventory/receipts', authorize('OWNER', 'CASHIER'), (req, res) => {
  const input = stockReceiptSchema.parse(req.body);
  res.status(201).json(receiveStock(req.user!, input));
});
router.get('/inventory/movements', authorize('OWNER', 'CASHIER'), (req, res) => res.json({ items: listStockMovements(Number(req.query.limit) || 60) }));
router.get('/suppliers', authorize('OWNER', 'CASHIER'), (_req, res) => res.json({ items: listSuppliers() }));
router.post('/suppliers', authorize('OWNER', 'CASHIER'), (req, res) => {
  const input = supplierSchema.parse(req.body);
  res.status(201).json(createSupplier(req.user!, input));
});

// Invoices, payments and warranties
router.get('/invoices', authorize('OWNER', 'CASHIER'), (req, res) => res.json({ items: listInvoices(Number(req.query.limit) || 80) }));
router.get('/invoices/:id', authorize('OWNER', 'CASHIER'), (req, res) => res.json({ invoice: getInvoice(routeId(req)) }));
router.post('/invoices/:id/payments', authorize('OWNER', 'CASHIER'), (req, res) => {
  const input = paymentSchema.parse(req.body);
  res.status(201).json(addPayment(req.user!, routeId(req), input));
});
router.get('/warranties', authorize('OWNER', 'CASHIER'), (_req, res) => res.json({ items: listWarranties() }));

// Users and administration

router.get('/organization-requests', authorize('OWNER', 'CASHIER'), (_req, res) => {
  const items = db.prepare(`SELECT id, reference_no AS referenceNo, organization_name AS organizationName,
    contact_name AS contactName, phone, quantity_band AS quantityBand, notes, status, created_at AS createdAt
    FROM organization_requests ORDER BY CASE status WHEN 'NEW' THEN 0 WHEN 'CONTACTED' THEN 1 ELSE 2 END, created_at DESC LIMIT 200`).all();
  res.json({ items });
});
router.patch('/organization-requests/:id/status', authorize('OWNER', 'CASHIER'), (req, res) => {
  const input = organizationRequestStatusSchema.parse(req.body);
  const result = db.prepare('UPDATE organization_requests SET status=?, updated_at=CURRENT_TIMESTAMP WHERE id=?').run(input.status, routeId(req));
  if (!result.changes) throw new DomainError('درخواست سازمانی پیدا نشد.', 404, 'ORGANIZATION_REQUEST_NOT_FOUND');
  audit(req.user!.id, 'ORGANIZATION_REQUEST_STATUS_CHANGED', 'organization_request', routeId(req), { status: input.status });
  res.json({ ok: true });
});

router.get('/technicians', authorize('OWNER', 'CASHIER'), (_req, res) => {
  const items = db.prepare("SELECT id, name FROM users WHERE role='TECHNICIAN' AND active=1 ORDER BY name COLLATE NOCASE").all();
  res.json({ items });
});

router.get('/users', authorize('OWNER'), (_req, res) => {
  const items = db.prepare('SELECT id, name, email, role, active, created_at AS createdAt FROM users ORDER BY created_at DESC').all();
  res.json({ items });
});
router.post('/users', authorize('OWNER'), async (req, res) => {
  const input = userSchema.parse(req.body);
  const existing = db.prepare('SELECT id FROM users WHERE email=? COLLATE NOCASE').get(input.email);
  if (existing) throw new DomainError('این ایمیل قبلاً ثبت شده است.', 409, 'EMAIL_EXISTS');
  const id = newId();
  const passwordHash = await bcrypt.hash(input.password, 12);
  db.prepare('INSERT INTO users (id, name, email, password_hash, role) VALUES (?, ?, ?, ?, ?)')
    .run(id, input.name, input.email.toLowerCase(), passwordHash, input.role);
  audit(req.user!.id, 'USER_CREATED', 'user', id, { role: input.role });
  res.status(201).json({ id });
});
router.patch('/users/:id/active', authorize('OWNER'), (req, res) => {
  const active = req.body?.active;
  if (typeof active !== 'boolean') throw new DomainError('وضعیت فعال‌بودن معتبر نیست.');
  if (routeId(req) === req.user!.id && !active) throw new DomainError('نمی‌توانید حساب خودتان را غیرفعال کنید.');
  const target = db.prepare('SELECT role FROM users WHERE id=?').get(routeId(req)) as { role: string } | undefined;
  if (!target) throw new DomainError('کاربر پیدا نشد.', 404, 'USER_NOT_FOUND');
  if (target.role === 'OWNER') throw new DomainError('حساب مدیر از این مسیر قابل غیرفعال‌سازی نیست.', 403, 'OWNER_ACCOUNT_PROTECTED');
  const result = db.prepare('UPDATE users SET active=?, updated_at=CURRENT_TIMESTAMP WHERE id=?').run(active ? 1 : 0, routeId(req));
  if (!result.changes) throw new DomainError('کاربر پیدا نشد.', 404, 'USER_NOT_FOUND');
  audit(req.user!.id, 'USER_ACTIVE_CHANGED', 'user', routeId(req), { active });
  res.json({ ok: true });
});

router.get('/customer-account-requests', authorize('OWNER'), (_req, res) => {
  const items = db.prepare(`SELECT ca.id, ca.email, ca.created_at AS requestedAt, c.id AS customerId, c.name AS customerName, c.phone
    FROM customer_accounts ca JOIN customers c ON c.id=ca.customer_id WHERE ca.active=0 ORDER BY ca.created_at ASC LIMIT 100`).all();
  res.json({ items });
});
router.patch('/customer-account-requests/:id/approval', authorize('OWNER'), (req, res) => {
  const input = customerAccountApprovalSchema.parse(req.body);
  const id = routeId(req);
  if (input.approved) {
    const target = db.prepare(`SELECT ca.id, ca.customer_id AS repairCustomerId, ca.email, c.normalized_phone AS phone
      FROM customer_accounts ca JOIN customers c ON c.id=ca.customer_id WHERE ca.id=? AND ca.active=0`).get(id) as
      { id: string; repairCustomerId: string; email: string; phone: string } | undefined;
    if (!target) throw new DomainError('درخواست اتصال حساب پیدا نشد یا قبلاً بررسی شده است.', 404, 'CUSTOMER_ACCOUNT_REQUEST_NOT_FOUND');
    db.prepare('UPDATE customer_accounts SET active=1, updated_at=CURRENT_TIMESTAMP WHERE id=? AND active=0').run(id);
    // Attach the approved repair history to the unified platform identity.
    const platformAccount = coreDb.prepare('SELECT customer_id AS storeCustomerId FROM customer_accounts WHERE email=? COLLATE NOCASE').get(target.email) as
      { storeCustomerId: string } | undefined;
    if (platformAccount) ensureIdentityLink(platformAccount.storeCustomerId, target.phone, target.email, target.repairCustomerId);
  } else {
    const result = db.prepare('DELETE FROM customer_accounts WHERE id=? AND active=0').run(id);
    if (!result.changes) throw new DomainError('درخواست اتصال حساب پیدا نشد یا قبلاً بررسی شده است.', 404, 'CUSTOMER_ACCOUNT_REQUEST_NOT_FOUND');
  }
  audit(req.user!.id, input.approved ? 'CUSTOMER_ACCOUNT_LINK_APPROVED' : 'CUSTOMER_ACCOUNT_LINK_REJECTED', 'customer_account', id);
  res.json({ ok: true, approved: input.approved });
});

router.get('/reviews', authorize('OWNER'), (req, res) => {
  const status = typeof req.query.status === 'string' && ['PENDING', 'PUBLISHED', 'HIDDEN'].includes(req.query.status) ? req.query.status : 'PENDING';
  const items = db.prepare(`SELECT r.id, r.rating, r.comment, r.status, r.created_at AS createdAt,
      c.name AS customerName, c.phone AS customerPhone, t.ticket_no AS ticketNo, d.brand, d.model
    FROM ticket_reviews r JOIN customers c ON c.id=r.customer_id JOIN tickets t ON t.id=r.ticket_id
    JOIN devices d ON d.id=t.device_id WHERE r.status=? ORDER BY r.created_at DESC LIMIT 100`).all(status);
  res.json({ items });
});
router.patch('/reviews/:id/moderation', authorize('OWNER'), (req, res) => {
  const input = reviewModerationSchema.parse(req.body);
  const id = routeId(req);
  const result = db.prepare(`UPDATE ticket_reviews SET status=?, moderated_by=?, moderated_at=CURRENT_TIMESTAMP, updated_at=CURRENT_TIMESTAMP WHERE id=?`)
    .run(input.status, req.user!.id, id);
  if (!result.changes) throw new DomainError('نظر موردنظر پیدا نشد.', 404, 'REVIEW_NOT_FOUND');
  audit(req.user!.id, 'CUSTOMER_REVIEW_MODERATED', 'ticket_review', id, { status: input.status });
  res.json({ ok: true, status: input.status });
});

router.get('/settings', authorize('OWNER'), (_req, res) => {
  const profile = parseSetting('profile', { shopName: '', phone: '', address: '', workingHours: '', currency: 'IRR', locale: 'fa-IR', direction: 'rtl', taxRate: 0, warrantyMonths: 0 });
  const preferences = parseSetting('preferences', { language: 'fa', theme: 'system' });
  res.json({ profile, preferences });
});
router.put('/settings', authorize('OWNER'), (req, res) => {
  const input = settingsSchema.parse(req.body);
  db.prepare(`INSERT INTO shop_settings (key, value_json, updated_by, updated_at) VALUES ('profile', ?, ?, CURRENT_TIMESTAMP)
    ON CONFLICT(key) DO UPDATE SET value_json=excluded.value_json, updated_by=excluded.updated_by, updated_at=CURRENT_TIMESTAMP`)
    .run(JSON.stringify(input), req.user!.id);
  audit(req.user!.id, 'SHOP_SETTINGS_UPDATED', 'settings', 'profile', input);
  res.json({ profile: input });
});

router.get('/audit', authorize('OWNER'), (req, res) => {
  const items = db.prepare(`SELECT a.id, a.action, a.entity_type AS entityType, a.entity_id AS entityId,
    a.metadata_json AS metadata, a.created_at AS createdAt, u.name AS actorName
    FROM audit_logs a LEFT JOIN users u ON u.id=a.actor_id ORDER BY a.created_at DESC LIMIT ?`).all(Math.max(1, Math.min(Number(req.query.limit) || 100, 250)));
  res.json({ items });
});
router.get('/notifications', authorize('OWNER'), (_req, res) => {
  const items = db.prepare(`SELECT id, event_name AS eventName, recipient, status, error_message AS errorMessage, created_at AS createdAt
    FROM notifications ORDER BY created_at DESC LIMIT 100`).all();
  res.json({ configured: Boolean(process.env.NOTIFICATION_WEBHOOK_URL), items });
});

router.get('/reports', authorize('OWNER'), (req, res) => {
  const start = typeof req.query.from === 'string' ? req.query.from : new Date(Date.now() - 29 * 86400000).toISOString().slice(0, 10);
  const end = typeof req.query.to === 'string' ? req.query.to : new Date().toISOString().slice(0, 10);
  const validDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`));
  if (!validDate(start) || !validDate(end) || start > end) throw new DomainError('بازه تاریخ گزارش معتبر نیست.');
  const revenueByDay = db.prepare(`SELECT date(paid_at) AS day, SUM(amount) AS revenue FROM payments
    WHERE date(paid_at) BETWEEN date(?) AND date(?) GROUP BY date(paid_at) ORDER BY day`).all(start, end);
  const topFaults = db.prepare(`SELECT fault, COUNT(*) AS count FROM tickets WHERE date(received_at) BETWEEN date(?) AND date(?)
    GROUP BY fault ORDER BY count DESC LIMIT 8`).all(start, end);
  const technicianPerformance = db.prepare(`SELECT u.id, u.name,
    COUNT(t.id) AS totalTickets,
    SUM(CASE WHEN t.status='DELIVERED' THEN 1 ELSE 0 END) AS deliveredTickets
    FROM users u LEFT JOIN tickets t ON t.assigned_to=u.id AND date(t.received_at) BETWEEN date(?) AND date(?)
    WHERE u.role='TECHNICIAN' AND u.active=1 GROUP BY u.id ORDER BY deliveredTickets DESC`).all(start, end);
  const paymentMethods = db.prepare(`SELECT method, SUM(amount) AS amount, COUNT(*) AS count FROM payments
    WHERE date(paid_at) BETWEEN date(?) AND date(?) GROUP BY method`).all(start, end);
  res.json({ from: start, to: end, revenueByDay, topFaults, technicianPerformance, paymentMethods });
});

