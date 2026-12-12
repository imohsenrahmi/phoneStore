/**
 * Wholesale environment business logic (inside the Store module).
 *
 * Critical rules enforced here (server-side):
 *  - Wholesale prices are NEVER exposed to guests or unapproved customers,
 *    including through direct API calls: price fields are stripped server-side.
 *  - Submitting a wholesale order does NOT reserve stock. Stock is reserved
 *    only when an authorized manager approves, inside one transaction that
 *    also records the reservation rows.
 *  - Credit purchasing is disabled: an order can only be delivered when the
 *    recorded payments cover the total.
 *  - Retail and wholesale share one store inventory (stock - reserved = available).
 */
import { randomBytes } from 'node:crypto';
import { normalizeIranianPhone } from '../server/domain/rules.js';
import { coreDb, newCoreId, platformAudit } from './core.js';
import { notify, recordLedgerEntry } from './services.js';

export type WholesalePartner = {
  accountId: string;
  customerId: string;
  name: string;
  businessName: string | null;
};

export type WholesaleStaff = { id: string; name: string; role: string };

export function isApprovedPartner(wholesaleStatus: string | null | undefined): boolean {
  return wholesaleStatus === 'APPROVED';
}

const ORDER_TRANSITIONS: Record<string, readonly string[]> = {
  DRAFT: ['PENDING_REVIEW', 'CANCELLED'],
  PENDING_REVIEW: ['APPROVED', 'REJECTED', 'CANCELLED'],
  APPROVED: ['AWAITING_PAYMENT', 'CANCELLED'],
  REJECTED: [],
  AWAITING_PAYMENT: ['PARTIALLY_PAID', 'PAID', 'CANCELLED'],
  PARTIALLY_PAID: ['PAID', 'CANCELLED'],
  PAID: ['READY_FOR_DELIVERY', 'DELIVERED', 'CANCELLED'],
  READY_FOR_DELIVERY: ['DELIVERED', 'CANCELLED'],
  DELIVERED: ['COMPLETED'],
  COMPLETED: [],
  CANCELLED: [],
};

export function assertOrderTransition(current: string, next: string): void {
  if (current === next) return;
  if (!ORDER_TRANSITIONS[current]?.includes(next)) {
    throw new Error(`تغییر وضعیت سفارش عمده از ${current} به ${next} مجاز نیست.`);
  }
}

export type WholesaleProductRow = {
  id: string; name: string; slug: string; sku: string; brand: string | null; image: string | null;
  stock: number; reservedStock: number; available: number; wholesaleMinOrder: number;
  wholesalePrice: number | null;
};

/** Public wholesale catalogue. Wholesale prices are attached only when the
 * caller is an approved partner — never for guests, regardless of params. */
export function listWholesaleProducts(viewerIsApprovedPartner: boolean, search?: string): WholesaleProductRow[] {
  const term = search ? `%${search.trim()}%` : '%';
  const rows = coreDb.prepare(`SELECT p.id, p.name, p.slug, p.sku, p.brand, p.image, p.stock, p.reserved_stock AS reservedStock,
      p.wholesale_price AS wholesalePrice, p.wholesale_min_order AS wholesaleMinOrder
    FROM products p
    WHERE p.active=1 AND p.wholesale_price IS NOT NULL AND (p.name LIKE ? OR p.brand LIKE ? OR p.sku LIKE ?)
    ORDER BY p.name LIMIT 120`).all(term, term, term) as Array<Record<string, unknown>>;
  return rows.map((row) => {
    const stock = Number(row.stock);
    const reservedStock = Number(row.reservedStock);
    const base: WholesaleProductRow = {
      id: String(row.id), name: String(row.name), slug: String(row.slug), sku: String(row.sku),
      brand: row.brand as string | null, image: row.image as string | null,
      stock, reservedStock, available: Math.max(0, stock - reservedStock),
      wholesaleMinOrder: Number(row.wholesaleMinOrder) || 1,
      wholesalePrice: viewerIsApprovedPartner ? (row.wholesalePrice as number | null) : null,
    };
    return base;
  });
}

export function createApplication(input: {
  customer: { accountId: string; customerId: string; name: string; phone: string };
  businessName: string; businessType: string; contactName: string; phone: string;
  city?: string; address?: string; documentNote?: string;
}): { id: string } {
  const existingPending = coreDb.prepare(`SELECT id FROM wholesale_applications WHERE customer_account_id=? AND status IN ('PENDING','UNDER_REVIEW')`).get(input.customer.accountId);
  if (existingPending) throw new Error('شما یک درخواست در حال بررسی دارید.');
  const id = newCoreId();
  coreDb.transaction(() => {
    coreDb.prepare(`INSERT INTO wholesale_applications
      (id, customer_account_id, store_customer_id, business_name, business_type, contact_name, phone, city, address, document_note)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(id, input.customer.accountId, input.customer.customerId, input.businessName, input.businessType,
        input.contactName, normalizeIranianPhone(input.phone), input.city ?? null, input.address ?? null, input.documentNote ?? null);
    coreDb.prepare(`UPDATE customers SET wholesale_status='PENDING', wholesale_business_name=?, updated_at=CURRENT_TIMESTAMP WHERE id=?`)
      .run(input.businessName, input.customer.customerId);
    platformAudit(input.customer.accountId, 'WHOLESALE_APPLICATION_CREATED', 'wholesale_application', id,
      { businessName: input.businessName }, { actorType: 'CUSTOMER', actorName: input.customer.name, module: 'WHOLESALE' });
    notify({
      audience: 'STAFF', module: 'WHOLESALE', category: 'PARTNER', priority: 'IMPORTANT',
      title: 'درخواست همکاری عمده جدید', body: `${input.businessName} — ${input.contactName}`, link: '/admin/wholesale',
    });
  })();
  return { id };
}

export function reviewApplication(staff: WholesaleStaff, applicationId: string, decision: 'APPROVED' | 'REJECTED' | 'UNDER_REVIEW', note?: string): void {
  const run = coreDb.transaction(() => {
    const application = coreDb.prepare(`SELECT id, customer_account_id AS customerAccountId, store_customer_id AS storeCustomerId, business_name AS businessName, status
      FROM wholesale_applications WHERE id=?`).get(applicationId) as
      { id: string; customerAccountId: string; storeCustomerId: string; businessName: string; status: string } | undefined;
    if (!application) throw new Error('درخواست همکاری پیدا نشد.');
    if (!['PENDING', 'UNDER_REVIEW'].includes(application.status)) throw new Error('این درخواست قبلاً بررسی شده است.');
    const account = coreDb.prepare(`SELECT ca.id, c.phone FROM customer_accounts ca JOIN customers c ON c.id=ca.customer_id WHERE ca.id=?`)
      .get(application.customerAccountId) as { id: string; phone: string } | undefined;
    coreDb.prepare(`UPDATE wholesale_applications SET status=?, review_note=?, reviewed_by=?, reviewed_by_name=?, reviewed_at=CURRENT_TIMESTAMP, updated_at=CURRENT_TIMESTAMP WHERE id=?`)
      .run(decision, note ?? null, staff.id, staff.name, applicationId);
    if (decision === 'APPROVED') {
      coreDb.prepare(`UPDATE customers SET wholesale_status='APPROVED', wholesale_business_name=COALESCE(wholesale_business_name,?), updated_at=CURRENT_TIMESTAMP WHERE id=?`)
        .run(application.businessName, application.storeCustomerId);
    } else if (decision === 'REJECTED') {
      coreDb.prepare(`UPDATE customers SET wholesale_status='REJECTED', updated_at=CURRENT_TIMESTAMP WHERE id=?`).run(application.storeCustomerId);
    }
    platformAudit(staff.id, `WHOLESALE_APPLICATION_${decision}`, 'wholesale_application', applicationId,
      { note }, { actorName: staff.name, module: 'WHOLESALE' });
    notify({
      audience: 'CUSTOMER', customerAccountId: application.customerAccountId, module: 'WHOLESALE', category: 'PARTNER',
      priority: 'IMPORTANT',
      title: decision === 'APPROVED' ? 'تأیید همکاری عمده' : decision === 'REJECTED' ? 'عدم تأیید همکاری عمده' : 'درخواست همکاری در حال بررسی',
      body: decision === 'APPROVED'
        ? 'حساب شما به‌عنوان شریک عمده تأیید شد. از این پس قیمت‌های عمده برای شما قابل مشاهده است.'
        : decision === 'REJECTED' ? (note || 'درخواست همکاری شما تأیید نشد.') : 'درخواست همکاری شما در دست بررسی است.',
      link: '/shop/wholesale', smsTo: account?.phone ?? null,
    });
    return application;
  });
  run();
}

/** Create and submit a wholesale order request. Stock is NOT reserved here. */
export function createWholesaleOrder(partner: WholesalePartner, input: {
  items: Array<{ productId: string; quantity: number }>;
  deliveryMethod: 'PICKUP' | 'SHIPPING';
  shippingAddress?: string;
  customerNote?: string;
}): { id: string; orderNo: string; total: number } {
  if (!input.items.length) throw new Error('سبد سفارش عمده خالی است.');
  const id = newCoreId();
  const orderNo = `WS-${new Date().toISOString().slice(2, 10).replaceAll('-', '')}-${randomBytes(3).toString('hex').toUpperCase()}`;
  const run = coreDb.transaction(() => {
    let subtotal = 0;
    const lines: Array<{ productId: string; productName: string; sku: string; quantity: number; unitPrice: number; lineTotal: number }> = [];
    for (const item of input.items) {
      const product = coreDb.prepare('SELECT id, name, sku, wholesale_price AS wholesalePrice, wholesale_min_order AS wholesaleMinOrder, stock, reserved_stock AS reservedStock, active FROM products WHERE id=?')
        .get(item.productId) as { id: string; name: string; sku: string; wholesalePrice: number | null; wholesaleMinOrder: number | null; stock: number; reservedStock: number; active: number } | undefined;
      if (!product || product.active !== 1 || product.wholesalePrice === null) {
        throw new Error('یکی از کالاهای سفارش برای فروش عمده در دسترس نیست.');
      }
      const minOrder = product.wholesaleMinOrder ?? 1;
      if (item.quantity < minOrder) {
        throw new Error(`حداقل مقدار سفارش برای «${product.name}» ${minOrder} عدد است.`);
      }
      const available = product.stock - product.reservedStock;
      // Availability is checked at submission for a better UX, but the binding
      // reservation happens only on manager approval.
      if (item.quantity > available) {
        throw new Error(`موجودی قابل ارائه برای «${product.name}» کافی نیست (موجودی آزاد: ${available}).`);
      }
      const lineTotal = product.wholesalePrice * item.quantity;
      subtotal += lineTotal;
      lines.push({ productId: product.id, productName: product.name, sku: product.sku, quantity: item.quantity, unitPrice: product.wholesalePrice, lineTotal });
    }
    coreDb.prepare(`INSERT INTO wholesale_orders
      (id, order_no, customer_account_id, store_customer_id, business_name, status, subtotal, discount, total, delivery_method, shipping_address, customer_note)
      VALUES (?, ?, ?, ?, ?, 'PENDING_REVIEW', ?, 0, ?, ?, ?, ?)`)
      .run(id, orderNo, partner.accountId, partner.customerId, partner.businessName ?? partner.name,
        subtotal, subtotal, input.deliveryMethod, input.shippingAddress ?? null, input.customerNote ?? null);
    const insertItem = coreDb.prepare(`INSERT INTO wholesale_order_items (id, order_id, product_id, product_name, sku, quantity, unit_price, line_total)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)`);
    for (const line of lines) {
      insertItem.run(newCoreId(), id, line.productId, line.productName, line.sku, line.quantity, line.unitPrice, line.lineTotal);
    }
    platformAudit(partner.accountId, 'WHOLESALE_ORDER_SUBMITTED', 'wholesale_order', id,
      { orderNo, total: subtotal, items: lines.length }, { actorType: 'CUSTOMER', actorName: partner.name, module: 'WHOLESALE' });
    notify({
      audience: 'STAFF', module: 'WHOLESALE', category: 'ORDER', priority: 'IMPORTANT',
      title: 'سفارش عمده جدید در انتظار بررسی', body: `${partner.businessName ?? partner.name} — ${orderNo}`, link: '/admin/wholesale',
    });
    notify({
      audience: 'CUSTOMER', customerAccountId: partner.accountId, module: 'WHOLESALE', category: 'ORDER',
      title: 'سفارش عمده ثبت شد', body: `سفارش ${orderNo} برای بررسی مدیریت ارسال شد. پس از تأیید، موجودی برای شما رزرو می‌شود.`,
      link: '/shop/wholesale/account',
    });
    return { total: subtotal };
  });
  const { total } = run();
  return { id, orderNo, total };
}

/** Manager approval: transactional stock reservation happens HERE and only here. */
export function approveWholesaleOrder(staff: WholesaleStaff, orderId: string): void {
  const run = coreDb.transaction(() => {
    const order = coreDb.prepare(`SELECT id, order_no AS orderNo, status, customer_account_id AS customerAccountId, business_name AS businessName
      FROM wholesale_orders WHERE id=?`).get(orderId) as
      { id: string; orderNo: string; status: string; customerAccountId: string; businessName: string } | undefined;
    if (!order) throw new Error('سفارش عمده پیدا نشد.');
    assertOrderTransition(order.status, 'APPROVED');
    const items = coreDb.prepare('SELECT product_id AS productId, product_name AS productName, quantity FROM wholesale_order_items WHERE order_id=?').all(orderId) as
      Array<{ productId: string; productName: string; quantity: number }>;
    for (const item of items) {
      // Reserve atomically: stock stays in the warehouse but is unavailable to others.
      const reserved = coreDb.prepare(`UPDATE products SET reserved_stock=reserved_stock+?, updated_at=CURRENT_TIMESTAMP
        WHERE id=? AND stock - reserved_stock >= ?`).run(item.quantity, item.productId, item.quantity);
      if (!reserved.changes) {
        throw new Error(`موجودی آزاد برای «${item.productName}» در لحظه تأیید کافی نیست.`);
      }
      coreDb.prepare(`INSERT INTO stock_reservations (id, product_id, quantity, source_type, source_id, reserved_by, reserved_by_name, note)
        VALUES (?, ?, ?, 'WHOLESALE_ORDER', ?, ?, ?, ?)`)
        .run(newCoreId(), item.productId, item.quantity, order.id, staff.id, staff.name, `رزرو پس از تأیید سفارش عمده ${order.orderNo}`);
      platformAudit(staff.id, 'WHOLESALE_STOCK_RESERVED', 'product', item.productId,
        { orderId: order.id, orderNo: order.orderNo, quantity: item.quantity }, { actorName: staff.name, module: 'WHOLESALE' });
    }
    coreDb.prepare(`UPDATE wholesale_orders SET status='AWAITING_PAYMENT', status_note='پس از تأیید، موجودی رزرو شد', reserved_at=CURRENT_TIMESTAMP, updated_at=CURRENT_TIMESTAMP WHERE id=?`)
      .run(orderId);
    platformAudit(staff.id, 'WHOLESALE_ORDER_APPROVED', 'wholesale_order', orderId, { orderNo: order.orderNo }, { actorName: staff.name, module: 'WHOLESALE' });
    notify({
      audience: 'CUSTOMER', customerAccountId: order.customerAccountId, module: 'WHOLESALE', category: 'ORDER', priority: 'IMPORTANT',
      title: 'سفارش عمده تأیید شد', body: `سفارش ${order.orderNo} تأیید شد و موجودی برای شما رزرو گردید. برای تکمیل پرداخت با فروشگاه هماهنگ کنید.`,
      link: '/shop/wholesale/account',
    });
    return order;
  });
  run();
}

export function rejectWholesaleOrder(staff: WholesaleStaff, orderId: string, note?: string): void {
  const run = coreDb.transaction(() => {
    const order = coreDb.prepare('SELECT id, order_no AS orderNo, status, customer_account_id AS customerAccountId FROM wholesale_orders WHERE id=?').get(orderId) as
      { id: string; orderNo: string; status: string; customerAccountId: string } | undefined;
    if (!order) throw new Error('سفارش عمده پیدا نشد.');
    assertOrderTransition(order.status, 'REJECTED');
    if (['APPROVED', 'AWAITING_PAYMENT', 'PARTIALLY_PAID'].includes(order.status)) releaseOrderReservations(order.id, staff, 'رد سفارش');
    coreDb.prepare(`UPDATE wholesale_orders SET status='REJECTED', status_note=?, updated_at=CURRENT_TIMESTAMP WHERE id=?`).run(note ?? null, orderId);
    platformAudit(staff.id, 'WHOLESALE_ORDER_REJECTED', 'wholesale_order', orderId, { note }, { actorName: staff.name, module: 'WHOLESALE' });
    notify({
      audience: 'CUSTOMER', customerAccountId: order.customerAccountId, module: 'WHOLESALE', category: 'ORDER',
      title: 'سفارش عمده تأیید نشد', body: note || `سفارش ${order.orderNo} تأیید نشد.`, link: '/shop/wholesale/account',
    });
    return order;
  });
  run();
}

function releaseOrderReservations(orderId: string, staff: WholesaleStaff | null, reason: string): void {
  const reservations = coreDb.prepare(`SELECT id, product_id AS productId, quantity FROM stock_reservations
    WHERE source_type='WHOLESALE_ORDER' AND source_id=? AND status='ACTIVE'`).all(orderId) as
    Array<{ id: string; productId: string; quantity: number }>;
  for (const reservation of reservations) {
    coreDb.prepare('UPDATE products SET reserved_stock=MAX(0, reserved_stock-?), updated_at=CURRENT_TIMESTAMP WHERE id=?').run(reservation.quantity, reservation.productId);
    coreDb.prepare(`UPDATE stock_reservations SET status='RELEASED', released_at=CURRENT_TIMESTAMP, released_by=?, released_by_name=?, note=? WHERE id=?`)
      .run(staff?.id ?? null, staff?.name ?? null, reason, reservation.id);
    platformAudit(staff?.id ?? null, 'WHOLESALE_STOCK_RELEASED', 'product', reservation.productId,
      { orderId, quantity: reservation.quantity, reason }, { actorName: staff?.name, module: 'WHOLESALE' });
  }
}

export function cancelWholesaleOrder(actor: { id: string; name: string; role: string } | { accountId: string; name: string }, orderId: string, isCustomer: boolean): void {
  const run = coreDb.transaction(() => {
    const order = coreDb.prepare('SELECT id, order_no AS orderNo, status, customer_account_id AS customerAccountId FROM wholesale_orders WHERE id=?').get(orderId) as
      { id: string; orderNo: string; status: string; customerAccountId: string } | undefined;
    if (!order) throw new Error('سفارش عمده پیدا نشد.');
    if (isCustomer && order.customerAccountId !== (actor as { accountId: string }).accountId) {
      throw new Error('به این سفارش دسترسی ندارید.');
    }
    assertOrderTransition(order.status, 'CANCELLED');
    releaseOrderReservations(order.id, isCustomer ? null : (actor as WholesaleStaff), 'لغو سفارش');
    coreDb.prepare(`UPDATE wholesale_orders SET status='CANCELLED', cancelled_at=CURRENT_TIMESTAMP, updated_at=CURRENT_TIMESTAMP WHERE id=?`).run(orderId);
    platformAudit(isCustomer ? (actor as { accountId: string }).accountId : (actor as WholesaleStaff).id, 'WHOLESALE_ORDER_CANCELLED', 'wholesale_order', orderId,
      { orderNo: order.orderNo }, { actorType: isCustomer ? 'CUSTOMER' : 'STAFF', actorName: (actor as { name: string }).name, module: 'WHOLESALE' });
    return order;
  });
  run();
}

/** Record a wholesale payment (online confirmation, in-person or transfer).
 * Updates paid amount, order status and the central ledger atomically. */
export function recordWholesalePayment(staff: WholesaleStaff, orderId: string, input: {
  amount: number; method: 'ONLINE' | 'IN_PERSON' | 'BANK_TRANSFER'; reference?: string; note?: string;
}): { paidAmount: number; status: string; duplicate: boolean } {
  const run = coreDb.transaction(() => {
    const order = coreDb.prepare('SELECT id, order_no AS orderNo, status, total, paid_amount AS paidAmount, customer_account_id AS customerAccountId FROM wholesale_orders WHERE id=?')
      .get(orderId) as { id: string; orderNo: string; status: string; total: number; paidAmount: number; customerAccountId: string } | undefined;
    if (!order) throw new Error('سفارش عمده پیدا نشد.');
    if (['CANCELLED', 'REJECTED'].includes(order.status)) throw new Error('برای سفارش لغوشده یا ردشده پرداخت قابل ثبت نیست.');
    if (!Number.isInteger(input.amount) || input.amount <= 0) throw new Error('مبلغ پرداخت معتبر نیست.');
    const remaining = order.total - order.paidAmount;
    if (input.amount > remaining) throw new Error(`مبلغ پرداخت بیشتر از مانده سفارش است (مانده: ${remaining}).`);
    coreDb.prepare(`INSERT INTO wholesale_payments (id, order_id, amount, method, reference, note, recorded_by, recorded_by_name)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(newCoreId(), orderId, input.amount, input.method, input.reference ?? null, input.note ?? null, staff.id, staff.name);
    const paidAmount = order.paidAmount + input.amount;
    let nextStatus = order.status;
    if (paidAmount >= order.total) nextStatus = 'PAID';
    else if (paidAmount > 0 && !['PARTIALLY_PAID', 'PAID'].includes(order.status)) nextStatus = 'PARTIALLY_PAID';
    assertOrderTransition(order.status, nextStatus);
    coreDb.prepare('UPDATE wholesale_orders SET paid_amount=?, status=?, updated_at=CURRENT_TIMESTAMP WHERE id=?').run(paidAmount, nextStatus, orderId);
    const entry = recordLedgerEntry({
      direction: 'INCOME',
      businessUnit: 'WHOLESALE',
      amount: input.amount,
      method: input.method === 'BANK_TRANSFER' ? 'TRANSFER' : input.method === 'ONLINE' ? 'ONLINE' : 'CASH',
      sourceType: 'WHOLESALE_PAYMENT',
      sourceId: orderId,
      reference: input.reference ?? `${order.orderNo}-${Date.now()}`,
      idempotencyKey: `wholesale-payment:${orderId}:${paidAmount}:${input.amount}`,
      description: `پرداخت سفارش عمده ${order.orderNo}`,
      actorId: staff.id,
      actorName: staff.name,
    });
    platformAudit(staff.id, 'WHOLESALE_PAYMENT_RECORDED', 'wholesale_order', orderId,
      { amount: input.amount, method: input.method, paidAmount }, { actorName: staff.name, module: 'FINANCE' });
    notify({
      audience: 'CUSTOMER', customerAccountId: order.customerAccountId, module: 'WHOLESALE', category: 'FINANCE',
      title: 'پرداخت سفارش عمده ثبت شد', body: `${input.amount.toLocaleString('fa-IR')} تومان برای سفارش ${order.orderNo} ثبت شد.`,
      link: '/shop/wholesale/account',
    });
    return { paidAmount, status: nextStatus, duplicate: Boolean(entry?.duplicate) };
  });
  return run();
}

/** Move a fully paid order forward; consumption of reservations + stock
 * deduction happen on DELIVERED (single transaction, audited). */
export function changeWholesaleOrderStatus(staff: WholesaleStaff, orderId: string, next: string, note?: string): { status: string } {
  const run = coreDb.transaction(() => {
    const order = coreDb.prepare('SELECT id, order_no AS orderNo, status, total, paid_amount AS paidAmount, customer_account_id AS customerAccountId, delivery_method AS deliveryMethod FROM wholesale_orders WHERE id=?')
      .get(orderId) as { id: string; orderNo: string; status: string; total: number; paidAmount: number; customerAccountId: string; deliveryMethod: string } | undefined;
    if (!order) throw new Error('سفارش عمده پیدا نشد.');
    assertOrderTransition(order.status, next);
    // Credit purchasing is disabled: delivery requires full payment.
    if (['DELIVERED', 'READY_FOR_DELIVERY'].includes(next) && order.paidAmount < order.total) {
      throw new Error('تحویل یا آماده‌سازی ارسال فقط پس از تسویه کامل سفارش امکان‌پذیر است.');
    }
    if (next === 'DELIVERED' || next === 'COMPLETED') {
      const items = coreDb.prepare('SELECT product_id AS productId, quantity FROM wholesale_order_items WHERE order_id=?').all(orderId) as
        Array<{ productId: string; quantity: number }>;
      for (const item of items) {
        const consumed = coreDb.prepare(`UPDATE products SET stock=stock-?, reserved_stock=MAX(0, reserved_stock-?), updated_at=CURRENT_TIMESTAMP WHERE id=?`)
          .run(item.quantity, item.quantity, item.productId);
        if (!consumed.changes) throw new Error('کاهش موجودی در لحظه تحویل ناموفق بود.');
        const balance = coreDb.prepare('SELECT stock FROM products WHERE id=?').get(item.productId) as { stock: number };
        coreDb.prepare(`INSERT INTO inventory_movements (id, product_id, movement_type, quantity, balance_after, note, actor_id)
          VALUES (?, ?, 'SALE', ?, ?, ?, ?)`)
          .run(newCoreId(), item.productId, -item.quantity, balance.stock, `فروش عمده ${order.orderNo}`, staff.id);
        coreDb.prepare(`UPDATE stock_reservations SET status='CONSUMED', released_at=CURRENT_TIMESTAMP, released_by=?, released_by_name=? WHERE source_type='WHOLESALE_ORDER' AND source_id=? AND product_id=? AND status='ACTIVE'`)
          .run(staff.id, staff.name, order.id, item.productId);
      }
    }
    if (next === 'CANCELLED') releaseOrderReservations(order.id, staff, 'لغو سفارش');
    coreDb.prepare(`UPDATE wholesale_orders SET status=?, status_note=COALESCE(?, status_note), completed_at=CASE WHEN ?='COMPLETED' THEN CURRENT_TIMESTAMP ELSE completed_at END, updated_at=CURRENT_TIMESTAMP WHERE id=?`)
      .run(next, note ?? null, next, orderId);
    platformAudit(staff.id, 'WHOLESALE_ORDER_STATUS_CHANGED', 'wholesale_order', orderId,
      { from: order.status, to: next, note }, { actorName: staff.name, module: 'WHOLESALE' });
    notify({
      audience: 'CUSTOMER', customerAccountId: order.customerAccountId, module: 'WHOLESALE', category: 'ORDER',
      title: 'وضعیت سفارش عمده تغییر کرد', body: `سفارش ${order.orderNo} اکنون در وضعیت «${wholesaleStatusLabel(next)}» است.`, link: '/shop/wholesale/account',
    });
    return { status: next };
  });
  return run();
}

export function wholesaleStatusLabel(status: string): string {
  const labels: Record<string, string> = {
    DRAFT: 'پیش‌نویس', PENDING_REVIEW: 'در انتظار بررسی', APPROVED: 'تأییدشده', REJECTED: 'ردشده',
    AWAITING_PAYMENT: 'در انتظار پرداخت', PARTIALLY_PAID: 'پرداخت جزئی', PAID: 'پرداخت کامل',
    READY_FOR_DELIVERY: 'آماده ارسال', DELIVERED: 'تحویل‌شده', COMPLETED: 'تکمیل‌شده', CANCELLED: 'لغوشده',
  };
  return labels[status] ?? status;
}
