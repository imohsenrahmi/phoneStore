import { db } from '../db.js';
import { DomainError, assertTicketTransition, normalizeIranianPhone, type TicketStatus } from '../domain/rules.js';
import { audit, newId, newTicketNumber } from '../utils.js';
import { dispatchNotification } from './notifications.js';
import { platformAudit } from '../../shared/core.js';
import { notify, storeAccountIdForRepairCustomer } from '../../shared/services.js';

type Actor = { id: string; role: 'OWNER' | 'TECHNICIAN' | 'CASHIER' };

export function listTickets(actor: Actor, filters: { search?: string; status?: string; limit?: number; offset?: number }) {
  const where: string[] = [];
  const params: Array<string | number> = [];
  if (actor.role === 'TECHNICIAN') { where.push('t.assigned_to = ?'); params.push(actor.id); }
  if (filters.status && filters.status !== 'ALL') { where.push('t.status = ?'); params.push(filters.status); }
  if (filters.search) {
    where.push('(t.ticket_no LIKE ? OR c.name LIKE ? OR c.phone LIKE ? OR d.model LIKE ? OR t.fault LIKE ?)');
    const term = `%${filters.search.trim()}%`;
    params.push(term, term, term, term, term);
  }
  const limit = Math.max(1, Math.min(filters.limit ?? 40, 100));
  const offset = Math.max(0, filters.offset ?? 0);
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const rows = db.prepare(`SELECT t.id, t.ticket_no AS ticketNo, t.status, t.priority, t.fault, t.received_at AS receivedAt,
      t.updated_at AS updatedAt, c.name AS customerName, c.phone AS customerPhone,
      d.type AS deviceType, d.brand, d.model, u.name AS technicianName
    FROM tickets t JOIN customers c ON c.id=t.customer_id JOIN devices d ON d.id=t.device_id
    LEFT JOIN users u ON u.id=t.assigned_to ${whereSql}
    ORDER BY CASE t.priority WHEN 'URGENT' THEN 0 WHEN 'HIGH' THEN 1 WHEN 'NORMAL' THEN 2 ELSE 3 END, t.updated_at DESC
    LIMIT ? OFFSET ?`).all(...params, limit, offset);
  const count = db.prepare(`SELECT COUNT(*) AS total FROM tickets t JOIN customers c ON c.id=t.customer_id JOIN devices d ON d.id=t.device_id ${whereSql}`).get(...params) as { total: number };
  return { items: rows, total: count.total, limit, offset };
}

export function getTicket(actor: Actor, ticketId: string) {
  const ticket = db.prepare(`SELECT t.*, t.ticket_no AS ticketNo, t.created_at AS createdAt, t.updated_at AS updatedAt,
      t.received_at AS receivedAt, t.delivered_at AS deliveredAt, c.name AS customerName,
      c.phone AS customerPhone, c.email AS customerEmail, c.address AS customerAddress,
      d.type AS deviceType, d.brand, d.model, d.imei, d.serial_number AS serialNumber,
      u.name AS technicianName
    FROM tickets t JOIN customers c ON c.id=t.customer_id JOIN devices d ON d.id=t.device_id
    LEFT JOIN users u ON u.id=t.assigned_to WHERE t.id = ?`).get(ticketId) as Record<string, unknown> | undefined;
  if (!ticket) throw new DomainError('تعمیر موردنظر پیدا نشد.', 404, 'TICKET_NOT_FOUND');
  if (actor.role === 'TECHNICIAN' && ticket.assigned_to !== actor.id) throw new DomainError('به این تعمیر دسترسی ندارید.', 403, 'FORBIDDEN');
  const parts = db.prepare(`SELECT tp.id, tp.quantity, tp.unit_price AS unitPrice, tp.total, p.sku, p.name
    FROM ticket_parts tp JOIN parts p ON p.id=tp.part_id WHERE tp.ticket_id=? ORDER BY tp.created_at`).all(ticketId) as Array<{ id: string; quantity: number; unitPrice: number; total: number; sku: string; name: string }>;
  const photos = db.prepare(`SELECT id, file_name AS fileName, mime_type AS mimeType, size_bytes AS sizeBytes, created_at AS createdAt
    FROM ticket_photos WHERE ticket_id=? ORDER BY created_at DESC`).all(ticketId);
  const invoice = db.prepare('SELECT id, invoice_no AS invoiceNo, total, paid_amount AS paidAmount, status FROM invoices WHERE ticket_id=?').get(ticketId);
  const warranty = db.prepare('SELECT id, starts_at AS startsAt, expires_at AS expiresAt, duration_months AS durationMonths FROM warranties WHERE ticket_id=?').get(ticketId);
  const safeParts = actor.role === 'TECHNICIAN'
    ? parts.map(({ id, quantity, sku, name }) => ({ id, quantity, sku, name }))
    : parts;
  return {
    ...ticket,
    labor_amount: actor.role === 'TECHNICIAN' ? 0 : ticket.labor_amount,
    parts: safeParts,
    photos,
    invoice: actor.role === 'TECHNICIAN' ? null : (invoice ?? null),
    warranty: warranty ?? null,
    quote: {
      status: (ticket.quote_status as string | undefined) ?? 'NONE',
      quotedAmount: (ticket.quoted_amount as number | null | undefined) ?? null,
      quoteNote: (ticket.quote_note as string | null | undefined) ?? null,
      quoteSentAt: (ticket.quote_sent_at as string | null | undefined) ?? null,
      approvedAmount: (ticket.approved_amount as number | null | undefined) ?? null,
      approvedAt: (ticket.approved_at as string | null | undefined) ?? null,
      approvedMethod: (ticket.approved_method as string | null | undefined) ?? null,
      approvalNote: (ticket.approval_note as string | null | undefined) ?? null,
    },
  };
}

export function createTicket(actor: Actor, input: {
  customerName: string; customerPhone: string; customerId?: string; deviceType: string; brand: string; model: string; imei?: string; serialNumber?: string;
  fault: string; description?: string; intakeCondition?: string; accessories?: string; deliveryMethod: string; deliveryAddress?: string;
  priority: string; assignedTo?: string;
}) {
  const phone = normalizeIranianPhone(input.customerPhone);
  const ticketId = newId();
  const deviceId = newId();
  const ticketNo = newTicketNumber();
  const create = db.transaction(() => {
    let customer = input.customerId
      ? db.prepare('SELECT id FROM customers WHERE id=? AND normalized_phone=?').get(input.customerId, phone) as { id: string } | undefined
      : db.prepare('SELECT id FROM customers WHERE normalized_phone=?').get(phone) as { id: string } | undefined;
    if (input.customerId && !customer) throw new DomainError('حساب مشتری با شماره ثبت‌شده درخواست هماهنگ نیست.', 409, 'CUSTOMER_LINK_MISMATCH');
    if (!customer) {
      const customerId = newId();
      db.prepare(`INSERT INTO customers (id, name, phone, normalized_phone) VALUES (?, ?, ?, ?)`).run(customerId, input.customerName.trim(), phone, phone);
      customer = { id: customerId };
    } else {
      db.prepare('UPDATE customers SET name=?, phone=?, archived=0, updated_at=CURRENT_TIMESTAMP WHERE id=?')
        .run(input.customerName.trim(), phone, customer.id);
    }

    if (input.assignedTo) {
      const technician = db.prepare("SELECT id FROM users WHERE id=? AND role='TECHNICIAN' AND active=1").get(input.assignedTo);
      if (!technician) throw new DomainError('تعمیرکار انتخاب‌شده معتبر نیست.', 400, 'INVALID_TECHNICIAN');
    }

    db.prepare(`INSERT INTO devices (id, customer_id, type, brand, model, imei, serial_number)
      VALUES (?, ?, ?, ?, ?, ?, ?)`).run(deviceId, customer.id, input.deviceType, input.brand.trim(), input.model.trim(), input.imei?.trim() || null, input.serialNumber?.trim() || null);
    db.prepare(`INSERT INTO tickets (id, ticket_no, customer_id, device_id, created_by, assigned_to, status, priority,
      fault, description, intake_condition, accessories, delivery_method, delivery_address)
      VALUES (?, ?, ?, ?, ?, ?, 'RECEIVED', ?, ?, ?, ?, ?, ?, ?)`)
      .run(ticketId, ticketNo, customer.id, deviceId, actor.id, input.assignedTo || null, input.priority, input.fault.trim(), input.description?.trim() || null,
        input.intakeCondition?.trim() || null, input.accessories?.trim() || null, input.deliveryMethod, input.deliveryAddress?.trim() || null);
    audit(actor.id, 'TICKET_CREATED', 'ticket', ticketId, { ticketNo, status: 'RECEIVED' });
    return { ticketId, ticketNo, customerId: customer.id };
  });
  const result = create();
  void dispatchNotification('ticket.created', phone, { ticketNo, customerName: input.customerName, device: `${input.brand} ${input.model}` });
  return result;
}

export function updateTicket(actor: Actor, ticketId: string, values: {
  diagnosis?: string; laborAmount?: number; priority?: string; estimatedReadyAt?: string | null; assignedTo?: string | null;
}) {
  const ticket = db.prepare('SELECT status, assigned_to FROM tickets WHERE id=?').get(ticketId) as { status: TicketStatus; assigned_to: string | null } | undefined;
  if (!ticket) throw new DomainError('تعمیر موردنظر پیدا نشد.', 404, 'TICKET_NOT_FOUND');
  if (actor.role === 'TECHNICIAN' && ticket.assigned_to !== actor.id) throw new DomainError('فقط تعمیرهای واگذارشده به شما قابل ویرایش هستند.', 403, 'FORBIDDEN');
  if (['DELIVERED', 'CANCELED'].includes(ticket.status)) throw new DomainError('تعمیر بسته‌شده قابل ویرایش نیست.', 409);
  if (actor.role === 'TECHNICIAN' && (values.laborAmount !== undefined || values.assignedTo !== undefined || values.priority !== undefined)) {
    throw new DomainError('برای تغییر هزینه، اولویت یا مسئول تعمیر دسترسی ندارید.', 403, 'FORBIDDEN');
  }
  if (values.assignedTo) {
    const valid = db.prepare("SELECT id FROM users WHERE id=? AND role='TECHNICIAN' AND active=1").get(values.assignedTo);
    if (!valid) throw new DomainError('تعمیرکار انتخاب‌شده معتبر نیست.');
  }
  const columns: string[] = [];
  const params: Array<string | number | null> = [];
  const map: Array<[keyof typeof values, string]> = [
    ['diagnosis', 'diagnosis'], ['laborAmount', 'labor_amount'], ['priority', 'priority'],
    ['estimatedReadyAt', 'estimated_ready_at'], ['assignedTo', 'assigned_to'],
  ];
  for (const [key, column] of map) {
    if (values[key] !== undefined) { columns.push(`${column}=?`); params.push(values[key] as string | number | null); }
  }
  if (!columns.length) return;
  columns.push('updated_at=CURRENT_TIMESTAMP');
  params.push(ticketId);
  db.prepare(`UPDATE tickets SET ${columns.join(', ')} WHERE id=?`).run(...params);
  audit(actor.id, 'TICKET_UPDATED', 'ticket', ticketId, values);
}

export function changeTicketStatus(actor: Actor, ticketId: string, next: TicketStatus) {
  const change = db.transaction(() => {
    const row = db.prepare(`SELECT t.status, t.assigned_to, t.ticket_no AS ticketNo, t.customer_id AS customerId, t.quote_status AS quoteStatus, c.phone AS customerPhone
      FROM tickets t JOIN customers c ON c.id=t.customer_id WHERE t.id=?`).get(ticketId) as
      { status: TicketStatus; assigned_to: string | null; ticketNo: string; customerId: string; quoteStatus: string; customerPhone: string } | undefined;
    if (!row) throw new DomainError('تعمیر موردنظر پیدا نشد.', 404, 'TICKET_NOT_FOUND');
    if (actor.role === 'TECHNICIAN' && row.assigned_to !== actor.id) throw new DomainError('به این تعمیر دسترسی ندارید.', 403, 'FORBIDDEN');
    if (next === 'DELIVERED') throw new DomainError('برای تحویل نهایی باید از عملیات ثبت تحویل و صدور فاکتور استفاده کنید.', 409, 'USE_DELIVERY_OPERATION');
    assertTicketTransition(row.status, next);
    // BUSINESS RULE: repair work may only begin after the customer explicitly
    // approved the final quotation. Enforced here, not by hiding UI buttons.
    if (next === 'IN_REPAIR' && row.quoteStatus !== 'APPROVED') {
      throw new DomainError('شروع تعمیر نیازمند تأیید هزینه توسط مشتری است. ابتدا برآورد را ثبت و تأیید مشتری را دریافت کنید.', 409, 'CUSTOMER_APPROVAL_REQUIRED');
    }
    const updated = db.prepare(`UPDATE tickets SET status=?, canceled_at=CASE WHEN ?='CANCELED' THEN CURRENT_TIMESTAMP ELSE canceled_at END,
      updated_at=CURRENT_TIMESTAMP WHERE id=? AND status=?`).run(next, next, ticketId, row.status);
    if (!updated.changes) throw new DomainError('وضعیت تعمیر هم‌زمان تغییر کرده است؛ دوباره تلاش کنید.', 409, 'STATUS_CONFLICT');
    audit(actor.id, 'TICKET_STATUS_CHANGED', 'ticket', ticketId, { from: row.status, to: next });
    platformAudit(actor.id, 'TICKET_STATUS_CHANGED', 'ticket', ticketId, { from: row.status, to: next, ticketNo: row.ticketNo }, { module: 'REPAIR' });
    return { from: row.status, to: next, ticketNo: row.ticketNo, customerPhone: row.customerPhone, customerId: row.customerId };
  });
  const result = change();
  void dispatchNotification('ticket.status_changed', result.customerPhone, { ticketNo: result.ticketNo, status: next });
  const accountId = storeAccountIdForRepairCustomer(result.customerId);
  if (accountId) {
    notify({
      audience: 'CUSTOMER', customerAccountId: accountId, module: 'REPAIR', category: 'STATUS',
      title: 'وضعیت تعمیر تغییر کرد', body: `پرونده ${result.ticketNo} اکنون در وضعیت جدید است.`, link: '/shop/account?tab=repairs',
    });
  }
  return result;
}

export function getPublicTicket(ticketNo: string, phone: string) {
  const normalized = normalizeIranianPhone(phone);
  const row = db.prepare(`SELECT t.ticket_no AS ticketNo, t.status, t.received_at AS receivedAt, t.updated_at AS updatedAt,
      t.delivered_at AS deliveredAt, d.brand, d.model, t.fault
    FROM tickets t JOIN customers c ON c.id=t.customer_id JOIN devices d ON d.id=t.device_id
    WHERE t.ticket_no=? AND c.normalized_phone=?`).get(ticketNo, normalized);
  if (row) return row;
  const intake = db.prepare(`SELECT reference_no AS ticketNo, status, created_at AS receivedAt, customer_name AS customerName,
      brand, model, fault, ticket_id AS ticketId
    FROM intake_requests WHERE reference_no=? AND normalized_phone=?`).get(ticketNo, normalized) as
    { ticketNo: string; status: string; receivedAt: string; customerName: string; brand: string; model: string; fault: string; ticketId: string | null } | undefined;
  if (!intake) throw new DomainError('درخواستی با این شناسه و شماره تماس پیدا نشد.', 404, 'TRACK_NOT_FOUND');
  if (intake.ticketId) {
    const converted = db.prepare(`SELECT t.ticket_no AS ticketNo, t.status, t.received_at AS receivedAt, t.updated_at AS updatedAt,
        t.delivered_at AS deliveredAt, d.brand, d.model, t.fault
      FROM tickets t JOIN devices d ON d.id=t.device_id WHERE t.id=?`).get(intake.ticketId) as
      { ticketNo: string; status: TicketStatus; receivedAt: string; updatedAt: string; deliveredAt: string | null; brand: string; model: string; fault: string } | undefined;
    if (!converted) throw new DomainError('پرونده تعمیر مرتبط با درخواست پیدا نشد.', 404, 'TICKET_NOT_FOUND');
    return { ...converted, referenceNo: intake.ticketNo };
  }
  return { ticketNo: intake.ticketNo, status: intake.status, statusLabel: 'در انتظار پذیرش تعمیرگاه', receivedAt: intake.receivedAt,
    customerName: intake.customerName, brand: intake.brand, model: intake.model, fault: intake.fault };
}

export function ticketStatusLabel(status: TicketStatus): string {
  const labels: Record<TicketStatus, string> = {
    RECEIVED: 'دریافت‌شده', DIAGNOSING: 'در حال عیب‌یابی', AWAITING_PARTS: 'منتظر قطعه',
    IN_REPAIR: 'در حال تعمیر', READY: 'آماده تحویل', DELIVERED: 'تحویل‌شده', CANCELED: 'لغوشده',
  };
  return labels[status];
}

// ---------------------------------------------------------------- quotations

export type QuoteActor = { id: string; name: string; role: string };

/** Staff records the final quotation and sends it to the customer for approval. */
export function sendQuotation(actor: QuoteActor, ticketId: string, input: { quotedAmount: number; note?: string }): Record<string, unknown> {
  if (!Number.isInteger(input.quotedAmount) || input.quotedAmount <= 0) {
    throw new DomainError('مبلغ برآورد باید عدد صحیح مثبت باشد.', 400, 'QUOTE_AMOUNT_INVALID');
  }
  const run = db.transaction(() => {
    const ticket = db.prepare(`SELECT t.id, t.ticket_no AS ticketNo, t.status, t.quote_status AS quoteStatus, t.customer_id AS customerId,
      c.name AS customerName, c.phone AS customerPhone
      FROM tickets t JOIN customers c ON c.id=t.customer_id WHERE t.id=?`).get(ticketId) as
      { id: string; ticketNo: string; status: TicketStatus; quoteStatus: string; customerId: string; customerName: string; customerPhone: string } | undefined;
    if (!ticket) throw new DomainError('تعمیر موردنظر پیدا نشد.', 404, 'TICKET_NOT_FOUND');
    if (['DELIVERED', 'CANCELED'].includes(ticket.status)) throw new DomainError('برای تعمیر بسته‌شده نمی‌توان برآورد ثبت کرد.', 409, 'TICKET_CLOSED');
    if (ticket.status === 'READY') throw new DomainError('تعمیر آماده تحویل است و برآورد جدید لازم نیست.', 409, 'TICKET_READY');
    if (ticket.quoteStatus === 'APPROVED') {
      throw new DomainError('برآورد این تعمیر قبلاً توسط مشتری تأیید شده است. برای تغییر مبلغ از روند برآورد مجاز استفاده کنید.', 409, 'QUOTE_ALREADY_APPROVED');
    }
    db.prepare(`UPDATE tickets SET quote_status='SENT', quoted_amount=?, quote_note=?, quote_sent_at=CURRENT_TIMESTAMP, updated_at=CURRENT_TIMESTAMP WHERE id=?`)
      .run(input.quotedAmount, input.note ?? null, ticketId);
    audit(actor.id, 'TICKET_QUOTE_SENT', 'ticket', ticketId, { quotedAmount: input.quotedAmount, previousStatus: ticket.quoteStatus });
    platformAudit(actor.id, 'TICKET_QUOTE_SENT', 'ticket', ticketId, { ticketNo: ticket.ticketNo, quotedAmount: input.quotedAmount }, { actorName: actor.name, module: 'REPAIR' });
    return ticket;
  });
  const ticket = run();
  void dispatchNotification('ticket.quote_sent', ticket.customerPhone, { ticketNo: ticket.ticketNo, amount: input.quotedAmount });
  const accountId = storeAccountIdForRepairCustomer(ticket.customerId);
  notify({
    audience: 'CUSTOMER', customerAccountId: accountId, module: 'REPAIR', category: 'QUOTATION', priority: 'IMPORTANT',
    title: 'برآورد هزینه تعمیر آماده است', body: `پرونده ${ticket.ticketNo}: مبلغ پیشنهادی ${input.quotedAmount.toLocaleString('fa-IR')} تومان. لطفاً تأیید یا رد کنید.`,
    link: '/shop/account?tab=repairs', smsTo: ticket.customerPhone,
    smsBody: `برآورد تعمیر پرونده ${ticket.ticketNo}: ${input.quotedAmount.toLocaleString('fa-IR')} تومان. تأیید از طریق حساب کاربری یا تماس با فروشگاه.`,
  });
  notify({
    audience: 'STAFF', module: 'REPAIR', category: 'QUOTATION', priority: 'IMPORTANT',
    title: 'در انتظار تأیید مشتری', body: `برآورد پرونده ${ticket.ticketNo} ارسال شد.`, link: '/workspace',
  });
  return { ticketId, ticketNo: ticket.ticketNo, quoteStatus: 'SENT', quotedAmount: input.quotedAmount };
}

export type QuoteDecision = 'APPROVED' | 'REJECTED';

/** Customer (or guest with ticket number + phone) approves/rejects the quotation.
 * The decision, time, method and amount are recorded immutably. */
export function decideQuotation(input: {
  ticketId: string; decision: QuoteDecision; method: 'ONLINE_ACCOUNT' | 'ONLINE_TRACK' | 'PHONE';
  actorId: string | null; actorName: string; note?: string;
}): Record<string, unknown> {
  const run = db.transaction(() => {
    const ticket = db.prepare(`SELECT t.id, t.ticket_no AS ticketNo, t.status, t.quote_status AS quoteStatus, t.quoted_amount AS quotedAmount,
      t.customer_id AS customerId, c.phone AS customerPhone
      FROM tickets t JOIN customers c ON c.id=t.customer_id WHERE t.id=?`).get(input.ticketId) as
      { id: string; ticketNo: string; status: TicketStatus; quoteStatus: string; quotedAmount: number | null; customerId: string; customerPhone: string } | undefined;
    if (!ticket) throw new DomainError('پرونده تعمیر پیدا نشد.', 404, 'TICKET_NOT_FOUND');
    if (ticket.quoteStatus !== 'SENT') {
      throw new DomainError('برآورد قابل تأیید نیست؛ ابتدا برآورد از سوی تعمیرگاه ثبت شده باشد.', 409, 'QUOTE_NOT_PENDING');
    }
    if (ticket.quotedAmount === null || ticket.quotedAmount <= 0) {
      throw new DomainError('مبلغ برآورد ثبت‌شده معتبر نیست.', 409, 'QUOTE_AMOUNT_MISSING');
    }
    if (input.decision === 'APPROVED') {
      db.prepare(`UPDATE tickets SET quote_status='APPROVED', approved_amount=?, approved_at=CURRENT_TIMESTAMP, approved_method=?, approval_note=?, updated_at=CURRENT_TIMESTAMP WHERE id=?`)
        .run(ticket.quotedAmount, input.method, input.note ?? null, input.ticketId);
    } else {
      db.prepare(`UPDATE tickets SET quote_status='REJECTED', approval_note=?, updated_at=CURRENT_TIMESTAMP WHERE id=?`)
        .run(input.note ?? null, input.ticketId);
    }
    audit(input.actorId, input.decision === 'APPROVED' ? 'TICKET_QUOTE_APPROVED' : 'TICKET_QUOTE_REJECTED', 'ticket', input.ticketId,
      { amount: ticket.quotedAmount, method: input.method, note: input.note ?? null });
    platformAudit(input.actorId, input.decision === 'APPROVED' ? 'TICKET_QUOTE_APPROVED' : 'TICKET_QUOTE_REJECTED', 'ticket', input.ticketId,
      { ticketNo: ticket.ticketNo, amount: ticket.quotedAmount, method: input.method },
      { actorType: input.actorId ? 'CUSTOMER' : 'SYSTEM', actorName: input.actorName, module: 'REPAIR' });
    notify({
      audience: 'STAFF', module: 'REPAIR', category: 'QUOTATION', priority: 'IMPORTANT',
      title: input.decision === 'APPROVED' ? 'مشتری برآورد را تأیید کرد' : 'مشتری برآورد را رد کرد',
      body: `پرونده ${ticket.ticketNo} — مبلغ ${ticket.quotedAmount.toLocaleString('fa-IR')} تومان`, link: '/workspace',
    });
    return ticket;
  });
  const ticket = run();
  void dispatchNotification(input.decision === 'APPROVED' ? 'ticket.quote_approved' : 'ticket.quote_rejected', ticket.customerPhone, { ticketNo: ticket.ticketNo });
  return { ticketNo: ticket.ticketNo, decision: input.decision, approvedAmount: input.decision === 'APPROVED' ? ticket.quotedAmount : null };
}
