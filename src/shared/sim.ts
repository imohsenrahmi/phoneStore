/**
 * SIM Card module business logic.
 *
 * Critical rules enforced here (server-side):
 *  - A SIM card can be reserved by only one customer at a time (unique active
 *    reservation per card + conditional UPDATE inside one transaction).
 *  - Reservations expire automatically; expiry releases the card safely.
 *  - Online operations never complete an ownership transfer: identity checks,
 *    documents, signatures and the final transfer happen in person at the
 *    Afshar office, and only authorized staff can mark a request COMPLETED_IN_OFFICE.
 *  - SIM purchases are paid in person at the office; recording the in-person
 *    payment writes to the central financial ledger (business unit SIM).
 */
import { randomBytes } from 'node:crypto';
import { normalizeIranianPhone, DomainError } from '../server/domain/rules.js';
import { coreDb, newCoreId, platformAudit } from './core.js';
import { notify, recordLedgerEntry } from './services.js';

export type SimOperator = 'MCI' | 'IRANCELL' | 'RIGHTTEL' | 'OTHER';
export type SimCategory = 'NORMAL' | 'GOLDEN' | 'SPECIAL' | 'PREMIUM' | 'CHEAP';

export type SimCustomer = {
  accountId: string;
  customerId: string;
  name: string;
  phone: string;
};

export type SimStaff = { id: string; name: string; role: string };

const RESERVATION_HOURS = Number(process.env.SIM_RESERVATION_HOURS ?? 48);
const SIM_TRANSITIONS: Record<string, readonly string[]> = {
  AVAILABLE: ['RESERVED', 'INACTIVE', 'UNAVAILABLE', 'SOLD'],
  RESERVED: ['AVAILABLE', 'SOLD', 'INACTIVE', 'UNAVAILABLE'],
  SOLD: [],
  INACTIVE: ['AVAILABLE', 'UNAVAILABLE'],
  UNAVAILABLE: ['AVAILABLE', 'INACTIVE'],
};

export function assertSimStatusTransition(current: string, next: string): void {
  if (current === next) return;
  if (!SIM_TRANSITIONS[current]?.includes(next)) {
    throw new DomainError(`تغییر وضعیت سیم‌کارت از ${current} به ${next} مجاز نیست.`, 409, 'SIM_STATUS_TRANSITION_INVALID');
  }
}

/** Release expired reservations. Called lazily before any catalog or
 * reservation operation so no background scheduler is required. */
export function processExpiredSimReservations(): number {
  const expired = coreDb.transaction(() => {
    const rows = coreDb.prepare(`SELECT r.id, r.card_id AS cardId, r.customer_account_id AS customerAccountId
      FROM sim_reservations r WHERE r.status='ACTIVE' AND r.expires_at <= datetime('now')`).all() as
      Array<{ id: string; cardId: string; customerAccountId: string }>;
    for (const row of rows) {
      coreDb.prepare(`UPDATE sim_reservations SET status='EXPIRED', updated_at=CURRENT_TIMESTAMP WHERE id=? AND status='ACTIVE'`).run(row.id);
      coreDb.prepare(`UPDATE sim_cards SET status='AVAILABLE', updated_at=CURRENT_TIMESTAMP WHERE id=? AND status='RESERVED'`).run(row.cardId);
      notify({
        audience: 'CUSTOMER', customerAccountId: row.customerAccountId, module: 'SIM', category: 'RESERVATION',
        priority: 'IMPORTANT', title: 'انقضای رزرو سیم‌کارت',
        body: 'مهلت رزرو شماره شما به پایان رسید و شماره دوباره برای سایر مشتریان آزاد شد.',
        link: '/shop/account?tab=sim',
      });
      platformAudit(null, 'SIM_RESERVATION_EXPIRED', 'sim_reservation', row.id, { cardId: row.cardId }, { actorType: 'SYSTEM', module: 'SIM' });
    }
    return rows.length;
  });
  return expired();
}

export type SimPublicRow = {
  id: string; number: string; operator: SimOperator; category: SimCategory; price: number; status: string;
};

export function listPublicSims(filters: {
  operator?: string; category?: string; minPrice?: number; maxPrice?: number; pattern?: string; sort?: string;
}): SimPublicRow[] {
  processExpiredSimReservations();
  const where: string[] = ['active=1', "status='AVAILABLE'"];
  const params: Array<string | number> = [];
  if (filters.operator && ['MCI', 'IRANCELL', 'RIGHTTEL', 'OTHER'].includes(filters.operator)) {
    where.push('operator=?');
    params.push(filters.operator);
  }
  if (filters.category && ['NORMAL', 'GOLDEN', 'SPECIAL', 'PREMIUM', 'CHEAP'].includes(filters.category)) {
    where.push('category=?');
    params.push(filters.category);
  }
  if (Number.isFinite(filters.minPrice)) { where.push('price>=?'); params.push(Number(filters.minPrice)); }
  if (Number.isFinite(filters.maxPrice)) { where.push('price<=?'); params.push(Number(filters.maxPrice)); }
  if (filters.pattern) {
    // Tolerant pattern search: digits typed by the user must appear in order.
    const digits = normalizeIranianPhone(filters.pattern).replace(/\D/g, '');
    if (digits.length >= 3) {
      where.push(`number LIKE '${'%' + digits.split('').join('%') + '%'}' ESCAPE '\\'`);
    }
  }
  const sort = filters.sort === 'price-desc' ? 'price DESC' : filters.sort === 'price-asc' ? 'price ASC' : filters.sort === 'number' ? 'number ASC' : 'category DESC, price DESC';
  const rows = coreDb.prepare(`SELECT id, number, operator, category, price, status FROM sim_cards WHERE ${where.join(' AND ')} ORDER BY ${sort} LIMIT 120`).all(...params) as SimPublicRow[];
  return rows;
}

export function listStaffSims(filters: { status?: string; search?: string }): Array<Record<string, unknown>> {
  processExpiredSimReservations();
  const where: string[] = ['1=1'];
  const params: Array<string | number> = [];
  if (filters.status && ['AVAILABLE', 'RESERVED', 'SOLD', 'INACTIVE', 'UNAVAILABLE'].includes(filters.status)) {
    where.push('status=?');
    params.push(filters.status);
  }
  if (filters.search) {
    where.push('(number LIKE ? OR note LIKE ?)');
    params.push(`%${filters.search}%`, `%${filters.search}%`);
  }
  const rows = coreDb.prepare(`SELECT s.id, s.number, s.operator, s.category, s.price, s.status, s.note, s.active, s.updated_at AS updatedAt,
      (SELECT r.id FROM sim_reservations r WHERE r.card_id=s.id AND r.status='ACTIVE' LIMIT 1) AS activeReservationId,
      (SELECT r.expires_at FROM sim_reservations r WHERE r.card_id=s.id AND r.status='ACTIVE' LIMIT 1) AS reservationExpiresAt,
      (SELECT r.customer_name FROM sim_reservations r WHERE r.card_id=s.id AND r.status='ACTIVE' LIMIT 1) AS reservationCustomer
    FROM sim_cards s WHERE ${where.join(' AND ')} ORDER BY s.updated_at DESC LIMIT 200`).all(...params) as Array<Record<string, unknown>>;
  return rows;
}

export function reserveSim(customer: SimCustomer, cardId: string): { reservationId: string; expiresAt: string; cardNumber: string } {
  processExpiredSimReservations();
  const expiresAt = new Date(Date.now() + RESERVATION_HOURS * 3600000).toISOString();
  const run = coreDb.transaction(() => {
    const card = coreDb.prepare(`SELECT id, number, status, active FROM sim_cards WHERE id=?`).get(cardId) as
      { id: string; number: string; status: string; active: number } | undefined;
    if (!card || card.active !== 1) throw new DomainError('این شماره پیدا نشد یا قابل رزرو نیست.', 404, 'SIM_NOT_FOUND');
    if (card.status !== 'AVAILABLE') throw new DomainError('این شماره در حال حاضر آزاد نیست.', 409, 'SIM_NOT_AVAILABLE');
    const duplicate = coreDb.prepare(`SELECT 1 FROM sim_reservations WHERE customer_account_id=? AND status='ACTIVE'`).get(customer.accountId);
    if (duplicate) throw new DomainError('شما یک رزرو فعال دارید؛ ابتدا آن را لغو کنید یا تا زمان انقضا منتظر بمانید.', 409, 'SIM_RESERVATION_LIMIT');
    // Conditional update: the first concurrent caller wins; everyone else fails.
    const claimed = coreDb.prepare(`UPDATE sim_cards SET status='RESERVED', updated_at=CURRENT_TIMESTAMP WHERE id=? AND status='AVAILABLE'`).run(cardId);
    if (!claimed.changes) throw new DomainError('این شماره هم‌زمان توسط مشتری دیگری رزرو شد.', 409, 'SIM_CONCURRENT_RESERVATION');
    const reservationId = newCoreId();
    coreDb.prepare(`INSERT INTO sim_reservations (id, card_id, customer_account_id, store_customer_id, customer_name, customer_phone, expires_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)`)
      .run(reservationId, cardId, customer.accountId, customer.customerId, customer.name, normalizeIranianPhone(customer.phone), expiresAt);
    platformAudit(customer.accountId, 'SIM_RESERVED', 'sim_card', cardId,
      { reservationId, expiresAt }, { actorType: 'CUSTOMER', actorName: customer.name, module: 'SIM' });
    return { reservationId, cardNumber: card.number };
  });
  const result = run();
  notify({
    audience: 'CUSTOMER', customerAccountId: customer.accountId, module: 'SIM', category: 'RESERVATION',
    priority: 'IMPORTANT', title: 'رزرو سیم‌کارت ثبت شد',
    body: `شماره ${result.cardNumber} تا زمان مشخص‌شده برای شما رزرو شد. برای تکمیل خرید و انتقال مالیت به دفتر ثبت‌شده مراجعه کنید.`,
    link: '/shop/account?tab=sim', smsTo: customer.phone,
    smsBody: `رزرو شماره ${result.cardNumber} ثبت شد. تکمیل خرید فقط به‌صورت حضوری در دفتر ثبت‌شده انجام می‌شود.`,
  });
  return { ...result, expiresAt };
}

export function cancelReservation(customer: SimCustomer, reservationId: string): void {
  const run = coreDb.transaction(() => {
    const reservation = coreDb.prepare(`SELECT id, card_id AS cardId, status FROM sim_reservations WHERE id=? AND customer_account_id=?`)
      .get(reservationId, customer.accountId) as { id: string; cardId: string; status: string } | undefined;
    if (!reservation) throw new DomainError('رزرو موردنظر پیدا نشد.', 404, 'RESERVATION_NOT_FOUND');
    if (reservation.status !== 'ACTIVE') throw new DomainError('این رزرو قبلاً بسته شده است.', 409, 'RESERVATION_NOT_ACTIVE');
    coreDb.prepare(`UPDATE sim_reservations SET status='CANCELLED', updated_at=CURRENT_TIMESTAMP WHERE id=?`).run(reservation.id);
    coreDb.prepare(`UPDATE sim_cards SET status='AVAILABLE', updated_at=CURRENT_TIMESTAMP WHERE id=? AND status='RESERVED'`).run(reservation.cardId);
    platformAudit(customer.accountId, 'SIM_RESERVATION_CANCELLED', 'sim_reservation', reservation.id, {}, { actorType: 'CUSTOMER', actorName: customer.name, module: 'SIM' });
    return reservation.cardId;
  });
  run();
}

export function customerReservations(customerAccountId: string): Array<Record<string, unknown>> {
  processExpiredSimReservations();
  return coreDb.prepare(`SELECT r.id, r.status, r.expires_at AS expiresAt, r.created_at AS createdAt,
      s.number, s.operator, s.price, s.id AS cardId
    FROM sim_reservations r JOIN sim_cards s ON s.id=r.card_id
    WHERE r.customer_account_id=? ORDER BY r.created_at DESC LIMIT 50`).all(customerAccountId) as Array<Record<string, unknown>>;
}

export function createSimTransferRequest(input: {
  cardId?: string; customer?: SimCustomer; requesterName: string; requesterPhone: string;
  requestType: 'PURCHASE' | 'TRANSFER'; receiverName?: string; receiverNationalId?: string; note?: string; reservationId?: string;
}): { referenceNo: string; id: string } {
  const phone = normalizeIranianPhone(input.requesterPhone);
  if (input.cardId) {
    const card = coreDb.prepare('SELECT id, number, status FROM sim_cards WHERE id=?').get(input.cardId) as { id: string; number: string; status: string } | undefined;
    if (!card) throw new DomainError('شماره انتخاب‌شده پیدا نشد.', 404, 'SIM_NOT_FOUND');
  }
  if (input.requestType === 'TRANSFER' && !input.receiverName) {
    throw new DomainError('برای انتقال مالیت، نام مالک جدید لازم است.', 400, 'RECEIVER_REQUIRED');
  }
  const id = newCoreId();
  const referenceNo = `SIM-${randomBytes(4).toString('hex').toUpperCase()}`;
  coreDb.prepare(`INSERT INTO sim_transfer_requests
    (id, reference_no, card_id, customer_account_id, requester_name, requester_phone, request_type, receiver_name, receiver_national_id, note, reservation_id, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'SUBMITTED')`)
    .run(id, referenceNo, input.cardId ?? null, input.customer?.accountId ?? null, input.requesterName, phone,
      input.requestType, input.receiverName ?? null, input.receiverNationalId ?? null, input.note ?? null, input.reservationId ?? null);
  platformAudit(input.customer?.accountId ?? null, 'SIM_TRANSFER_REQUESTED', 'sim_transfer_request', id,
    { referenceNo, requestType: input.requestType }, { actorType: input.customer ? 'CUSTOMER' : 'SYSTEM', actorName: input.customer?.name, module: 'SIM' });
  notify({
    audience: 'CUSTOMER', customerAccountId: input.customer?.accountId ?? null, module: 'SIM', category: 'TRANSFER',
    title: 'درخواست سیم‌کارت ثبت شد', body: `شناسه پیگیری: ${referenceNo}. بررسی مدارک و تکمیل انتقال مالیت فقط به‌صورت حضوری در دفتر ثبت‌شده انجام می‌شود.`,
    link: '/sim/transfers', smsTo: phone, smsBody: `درخواست شما با شناسه ${referenceNo} ثبت شد. تکمیل انتقال مالیت فقط حضوری در دفتر ثبت‌شده انجام می‌شود.`,
  });
  notify({
    audience: 'STAFF', module: 'SIM', category: 'TRANSFER', priority: 'IMPORTANT',
    title: 'درخواست جدید سیم‌کارت', body: `${input.requesterName} — ${referenceNo}`, link: '/admin/sim',
  });
  return { referenceNo, id };
}

export function trackTransferRequest(referenceNo: string, phone: string): Record<string, unknown> {
  const normalized = normalizeIranianPhone(phone);
  const row = coreDb.prepare(`SELECT reference_no AS referenceNo, status, request_type AS requestType, requester_name AS requesterName,
      created_at AS createdAt, updated_at AS updatedAt, admin_note AS adminNote, finalized_at AS finalizedAt
    FROM sim_transfer_requests WHERE reference_no=? AND requester_phone=?`).get(referenceNo.toUpperCase(), normalized) as Record<string, unknown> | undefined;
  if (!row) throw new DomainError('درخواستی با این شناسه و شماره تماس پیدا نشد.', 404, 'SIM_TRACK_NOT_FOUND');
  return row;
}

export const SIM_TRANSFER_TRANSITIONS: Record<string, readonly string[]> = {
  SUBMITTED: ['UNDER_REVIEW', 'AWAITING_OFFICE_VISIT', 'DOCUMENTS_REQUIRED', 'REJECTED', 'CANCELLED'],
  UNDER_REVIEW: ['AWAITING_OFFICE_VISIT', 'DOCUMENTS_REQUIRED', 'REJECTED', 'CANCELLED'],
  AWAITING_OFFICE_VISIT: ['DOCUMENTS_REQUIRED', 'READY_FOR_IN_PERSON', 'REJECTED', 'CANCELLED'],
  DOCUMENTS_REQUIRED: ['AWAITING_OFFICE_VISIT', 'READY_FOR_IN_PERSON', 'REJECTED', 'CANCELLED'],
  READY_FOR_IN_PERSON: ['COMPLETED_IN_OFFICE', 'REJECTED', 'CANCELLED'],
  COMPLETED_IN_OFFICE: [],
  REJECTED: [],
  CANCELLED: [],
};

/** Finalize the ownership transfer in person. Only staff with the
 * `sim.finalize-transfer` permission may call this; the platform never
 * completes a legal ownership transfer online. */
export function finalizeTransferInPerson(staff: SimStaff, requestId: string, evidence: string): Record<string, unknown> {
  if (!evidence || evidence.trim().length < 5) {
    throw new DomainError('ثبت مدارک/اقدام حضوری برای نهایی‌کردن انتقال الزامی است.', 400, 'EVIDENCE_REQUIRED');
  }
  const run = coreDb.transaction(() => {
    const request = coreDb.prepare(`SELECT id, status, reference_no AS referenceNo, card_id AS cardId, customer_account_id AS customerAccountId, requester_phone AS requesterPhone
      FROM sim_transfer_requests WHERE id=?`).get(requestId) as
      { id: string; status: string; referenceNo: string; cardId: string | null; customerAccountId: string | null; requesterPhone: string } | undefined;
    if (!request) throw new DomainError('درخواست انتقال پیدا نشد.', 404, 'SIM_TRANSFER_NOT_FOUND');
    if (!SIM_TRANSFER_TRANSITIONS[request.status]?.includes('COMPLETED_IN_OFFICE')) {
      throw new DomainError('این درخواست در وضعیت قابل نهایی‌سازی حضوری نیست.', 409, 'SIM_TRANSFER_FINALIZE_INVALID');
    }
    coreDb.prepare(`UPDATE sim_transfer_requests SET status='COMPLETED_IN_OFFICE', finalized_by=?, finalized_by_name=?, finalized_at=CURRENT_TIMESTAMP,
      finalized_evidence=?, updated_at=CURRENT_TIMESTAMP WHERE id=?`)
      .run(staff.id, staff.name, evidence.trim(), requestId);
    if (request.cardId) {
      coreDb.prepare(`UPDATE sim_cards SET status='SOLD', updated_at=CURRENT_TIMESTAMP WHERE id=? AND status IN ('AVAILABLE','RESERVED')`).run(request.cardId);
      const activeReservation = coreDb.prepare(`SELECT id FROM sim_reservations WHERE card_id=? AND status='ACTIVE'`).get(request.cardId) as { id: string } | undefined;
      if (activeReservation) {
        coreDb.prepare(`UPDATE sim_reservations SET status='CONVERTED', updated_at=CURRENT_TIMESTAMP WHERE id=?`).run(activeReservation.id);
      }
    }
    platformAudit(staff.id, 'SIM_TRANSFER_FINALIZED_IN_PERSON', 'sim_transfer_request', requestId,
      { referenceNo: request.referenceNo, evidence: evidence.slice(0, 200) }, { actorName: staff.name, module: 'SIM' });
    return request;
  });
  const request = run();
  notify({
    audience: 'CUSTOMER', customerAccountId: request.customerAccountId, module: 'SIM', category: 'TRANSFER',
    priority: 'IMPORTANT', title: 'انتقال مالیت در دفتر تکمیل شد',
    body: `درخواست ${request.referenceNo} پس از احراز هویت حضوری و تکمیل مدارک نهایی شد.`,
    link: '/shop/account?tab=sim', smsTo: request.requesterPhone,
    smsBody: `انتقال مالیت شماره شما (${request.referenceNo}) در دفتر ثبت‌شده تکمیل شد.`,
  });
  return { referenceNo: request.referenceNo, status: 'COMPLETED_IN_OFFICE' };
}

/** Record the in-person sale of a SIM card and write the income to the
 * central ledger. Online payment for SIM purchases is intentionally absent. */
export function recordInPersonSimSale(staff: SimStaff, input: {
  cardId: string; customerAccountId?: string | null; storeCustomerId?: string | null;
  customerName: string; customerPhone: string; method: 'CASH' | 'CARD' | 'TRANSFER';
  reference?: string; note?: string;
}): { transactionId: string } {
  const phone = normalizeIranianPhone(input.customerPhone);
  const run = coreDb.transaction(() => {
    const card = coreDb.prepare('SELECT id, number, price, status FROM sim_cards WHERE id=?').get(input.cardId) as
      { id: string; number: string; price: number; status: string } | undefined;
    if (!card) throw new DomainError('سیم‌کارت پیدا نشد.', 404, 'SIM_NOT_FOUND');
    if (card.status === 'SOLD') throw new DomainError('این شماره قبلاً فروخته شده است.', 409, 'SIM_ALREADY_SOLD');
    if (card.status === 'RESERVED') {
      const reservation = coreDb.prepare(`SELECT id, customer_account_id AS accountId FROM sim_reservations WHERE card_id=? AND status='ACTIVE'`).get(card.id) as
        { id: string; accountId: string } | undefined;
      if (reservation) {
        if (input.customerAccountId && reservation.accountId !== input.customerAccountId) {
          throw new DomainError('این شماره به مشتری دیگری رزرو شده است.', 409, 'SIM_RESERVED_FOR_OTHER');
        }
        coreDb.prepare(`UPDATE sim_reservations SET status='CONVERTED', updated_at=CURRENT_TIMESTAMP WHERE id=?`).run(reservation.id);
      }
    }
    assertSimStatusTransition(card.status, 'SOLD');
    coreDb.prepare(`UPDATE sim_cards SET status='SOLD', note=COALESCE(note, '') || CASE WHEN note IS NULL OR note='' THEN '' ELSE ' | ' END || 'فروش حضوری به ' || ?, updated_at=CURRENT_TIMESTAMP WHERE id=?`)
      .run(`${input.customerName} (${phone})`, card.id);
    const entry = recordLedgerEntry({
      direction: 'INCOME',
      businessUnit: 'SIM',
      amount: card.price,
      method: input.method,
      sourceType: 'SIM_SALE',
      sourceId: card.id,
      reference: input.reference ?? `SIM-SALE-${card.number}`,
      idempotencyKey: `sim-sale:${card.id}`,
      description: `فروش حضوری سیم‌کارت ${card.number}`,
      actorId: staff.id,
      actorName: staff.name,
    });
    if (entry && !entry.duplicate) {
      platformAudit(staff.id, 'SIM_SALE_RECORDED', 'sim_card', card.id,
        { number: card.number, amount: card.price, method: input.method }, { actorName: staff.name, module: 'SIM' });
      notify({
        audience: 'CUSTOMER', customerAccountId: input.customerAccountId ?? null, module: 'SIM', category: 'FINANCE',
        title: 'خرید سیم‌کارت ثبت شد', body: `پرداخت حضوری برای شماره ${card.number} با موفقیت ثبت شد.`,
        link: '/shop/account?tab=sim',
      });
    }
    return { transactionId: entry?.id ?? '', number: card.number, amount: card.price };
  });
  return run();
}

export function transferStatusLabel(status: string): string {
  const labels: Record<string, string> = {
    SUBMITTED: 'ثبت‌شده', UNDER_REVIEW: 'در حال بررسی', AWAITING_OFFICE_VISIT: 'در انتظار مراجعه حضوری',
    DOCUMENTS_REQUIRED: 'نیازمند مدارک', READY_FOR_IN_PERSON: 'آماده انجام حضوری',
    COMPLETED_IN_OFFICE: 'در دفتر تکمیل شد', REJECTED: 'رد‌شده', CANCELLED: 'لغوشده',
  };
  return labels[status] ?? status;
}
