/**
 * Central platform services shared by the Store, SIM Card and Repair modules:
 * notifications (in-app + honest SMS outbox), the immutable financial ledger,
 * the loyalty program and unified customer identity.
 */
import bcrypt from 'bcryptjs';
import { normalizeIranianPhone } from '../server/domain/rules.js';
import { coreDb, newCoreId, platformAudit } from './core.js';

// ---------------------------------------------------------------- notifications

export type NotifyInput = {
  audience: 'CUSTOMER' | 'STAFF';
  customerAccountId?: string | null;
  module: 'STORE' | 'WHOLESALE' | 'SIM' | 'REPAIR' | 'FINANCE' | 'ACCOUNT' | 'PLATFORM';
  category?: string;
  priority?: 'CRITICAL' | 'IMPORTANT' | 'NORMAL';
  title: string;
  body?: string;
  link?: string;
  /** When a phone number is supplied, an SMS outbox entry is created as well.
   * Delivery is recorded honestly: without a configured provider it stays SKIPPED. */
  smsTo?: string | null;
  smsBody?: string;
};

const smsConfigured = (): boolean => Boolean(process.env.SMS_WEBHOOK_URL);

export function notify(input: NotifyInput): { notificationId: string; smsId?: string } {
  const notificationId = newCoreId();
  coreDb.prepare(`INSERT INTO app_notifications (id, audience, customer_account_id, module, category, priority, title, body, link)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .run(notificationId, input.audience, input.customerAccountId ?? null, input.module,
      input.category ?? 'GENERAL', input.priority ?? 'NORMAL', input.title, input.body ?? '', input.link ?? null);
  let smsId: string | undefined;
  if (input.smsTo) {
    smsId = newCoreId();
    const configured = smsConfigured();
    coreDb.prepare(`INSERT INTO message_outbox (id, channel, recipient, template, body, module, status, provider, related_notification_id)
      VALUES (?, 'SMS', ?, ?, ?, ?, ?, ?, ?)`)
      .run(smsId, normalizeIranianPhone(input.smsTo), input.title.slice(0, 60), input.smsBody ?? input.body ?? input.title,
        input.module, configured ? 'PENDING' : 'SKIPPED', configured ? 'SMS_WEBHOOK' : null, notificationId);
    // Without real provider credentials nothing is claimed as delivered.
    if (!configured) {
      coreDb.prepare(`UPDATE message_outbox SET status='SKIPPED', error_message='ارائه‌دهنده پیامک پیکربندی نشده است؛ پیام فقط در صف ثبت شد.' WHERE id=?`).run(smsId);
    }
  }
  return { notificationId, smsId };
}

/** Attempt delivery of queued SMS entries through the configured webhook.
 * Returns the number of messages actually confirmed by the provider. */
export async function processMessageOutbox(limit = 25): Promise<{ attempted: number; sent: number }> {
  const providerUrl = process.env.SMS_WEBHOOK_URL;
  if (!providerUrl) return { attempted: 0, sent: 0 };
  const pending = coreDb.prepare(`SELECT id, recipient, body FROM message_outbox WHERE status='PENDING' AND channel='SMS' ORDER BY created_at LIMIT ?`).all(limit) as
    Array<{ id: string; recipient: string; body: string }>;
  let sent = 0;
  for (const message of pending) {
    try {
      const response = await fetch(providerUrl, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          ...(process.env.SMS_WEBHOOK_TOKEN ? { authorization: `Bearer ${process.env.SMS_WEBHOOK_TOKEN}` } : {}),
        },
        body: JSON.stringify({ to: message.recipient, text: message.body }),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      coreDb.prepare(`UPDATE message_outbox SET status='SENT', provider='SMS_WEBHOOK', sent_at=CURRENT_TIMESTAMP WHERE id=?`).run(message.id);
      sent += 1;
    } catch (error) {
      coreDb.prepare(`UPDATE message_outbox SET status='FAILED', error_message=? WHERE id=?`).run(error instanceof Error ? error.message : 'delivery failed', message.id);
    }
  }
  return { attempted: pending.length, sent };
}

// ---------------------------------------------------------------- central ledger

export type LedgerEntry = {
  direction: 'INCOME' | 'EXPENSE' | 'REVERSAL';
  businessUnit: 'STORE' | 'WHOLESALE' | 'SIM' | 'REPAIR' | 'GENERAL';
  amount: number;
  method?: 'CASH' | 'CARD' | 'TRANSFER' | 'ONLINE' | 'OTHER';
  sourceType: string;
  sourceId?: string | null;
  reference?: string | null;
  idempotencyKey?: string | null;
  description?: string;
  accountId?: string | null;
  actorId?: string | null;
  actorName?: string | null;
  relatedTransactionId?: string | null;
};

/** Record an immutable ledger entry. Returns null when the idempotency key was
 * already recorded (duplicate submission), preventing double entries. */
export function recordLedgerEntry(entry: LedgerEntry): { id: string; duplicate: boolean } | null {
  if (!Number.isInteger(entry.amount) || entry.amount <= 0) {
    throw new Error('مبلغ تراکنش مالی باید عدد صحیح مثبت باشد.');
  }
  if (entry.idempotencyKey) {
    const existing = coreDb.prepare('SELECT id FROM finance_transactions WHERE idempotency_key=?').get(entry.idempotencyKey) as { id: string } | undefined;
    if (existing) return { id: existing.id, duplicate: true };
  }
  const id = newCoreId();
  coreDb.prepare(`INSERT INTO finance_transactions
    (id, account_id, direction, business_unit, amount, method, source_type, source_id, reference, idempotency_key, description, actor_id, actor_name, related_transaction_id)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .run(id, entry.accountId ?? null, entry.direction, entry.businessUnit, entry.amount, entry.method ?? 'CASH',
      entry.sourceType, entry.sourceId ?? null, entry.reference ?? null, entry.idempotencyKey ?? null,
      entry.description ?? '', entry.actorId ?? null, entry.actorName ?? null, entry.relatedTransactionId ?? null);
  platformAudit(entry.actorId ?? null, `FINANCE_${entry.direction}`, 'finance_transaction', id,
    { businessUnit: entry.businessUnit, amount: entry.amount, sourceType: entry.sourceType, sourceId: entry.sourceId },
    { module: 'FINANCE', actorName: entry.actorName ?? undefined });
  return { id, duplicate: false };
}

export function financeSummary(from?: string, to?: string): Record<string, unknown> {
  const range = from && to ? 'WHERE date(created_at) BETWEEN date(?) AND date(?)' : '';
  const args = from && to ? [from, to] : [];
  const byUnit = coreDb.prepare(`SELECT business_unit AS businessUnit,
      COALESCE(SUM(CASE WHEN direction='INCOME' THEN amount ELSE 0 END),0) AS income,
      COALESCE(SUM(CASE WHEN direction='EXPENSE' THEN amount ELSE 0 END),0) AS expense,
      COALESCE(SUM(CASE WHEN direction='REVERSAL' THEN amount ELSE 0 END),0) AS reversal
    FROM finance_transactions ${range} GROUP BY business_unit`).all(...args);
  const byMethod = coreDb.prepare(`SELECT method, COUNT(*) AS count, COALESCE(SUM(amount),0) AS amount
    FROM finance_transactions ${range} GROUP BY method`).all(...args);
  const totals = coreDb.prepare(`SELECT
      COALESCE(SUM(CASE WHEN direction='INCOME' THEN amount ELSE 0 END),0) AS income,
      COALESCE(SUM(CASE WHEN direction='EXPENSE' THEN amount ELSE 0 END),0) AS expense,
      COALESCE(SUM(CASE WHEN direction='REVERSAL' THEN amount ELSE 0 END),0) AS reversal
    FROM finance_transactions ${range}`).get(...args) as { income: number; expense: number; reversal: number };
  const accounts = coreDb.prepare(`SELECT a.id, a.name, a.kind, a.active,
      COALESCE((SELECT SUM(CASE WHEN t.direction='INCOME' THEN t.amount ELSE -t.amount END) FROM finance_transactions t WHERE t.account_id=a.id),0) AS balance
    FROM finance_accounts a ORDER BY a.active DESC, a.name`).all();
  return { byUnit, byMethod, totals, accounts };
}

// ---------------------------------------------------------------- loyalty

export type LoyaltyRules = { earnStep: number; redeemPointValue: number; minimumRedeemPoints: number; enabled: boolean };

export function loyaltyRules(): LoyaltyRules {
  const row = coreDb.prepare(`SELECT value_json FROM store_settings WHERE key='loyalty'`).get() as { value_json: string } | undefined;
  const fallback: LoyaltyRules = { earnStep: 100000, redeemPointValue: 20000, minimumRedeemPoints: 1, enabled: true };
  if (!row) return fallback;
  try {
    return { ...fallback, ...(JSON.parse(row.value_json) as Partial<LoyaltyRules>) };
  } catch {
    return fallback;
  }
}

function loyaltyBalance(customerAccountId: string): number {
  const account = coreDb.prepare('SELECT points FROM loyalty_accounts WHERE customer_account_id=?').get(customerAccountId) as { points: number } | undefined;
  return account?.points ?? 0;
}

function upsertLoyaltyAccount(customerAccountId: string, storeCustomerId: string): void {
  coreDb.prepare(`INSERT INTO loyalty_accounts (customer_account_id, store_customer_id) VALUES (?, ?)
    ON CONFLICT(customer_account_id) DO NOTHING`).run(customerAccountId, storeCustomerId);
}

/** Award points for a completed, paid source transaction. Duplicate source
 * transactions are rejected by a unique partial index — an award is never
 * granted twice for the same order/invoice. */
export function awardLoyaltyPoints(input: {
  customerAccountId: string;
  storeCustomerId: string;
  paidAmount: number;
  sourceType: 'RETAIL_ORDER' | 'WHOLESALE_ORDER' | 'REPAIR_INVOICE' | 'SIM_SALE';
  sourceId: string;
  description?: string;
}): { awarded: number; balance: number } | null {
  const rules = loyaltyRules();
  if (!rules.enabled || rules.earnStep <= 0 || input.paidAmount <= 0) return null;
  const awarded = Math.floor(input.paidAmount / rules.earnStep);
  if (awarded <= 0) return null;
  upsertLoyaltyAccount(input.customerAccountId, input.storeCustomerId);
  const apply = coreDb.transaction(() => {
    const duplicate = coreDb.prepare(`SELECT 1 FROM loyalty_transactions WHERE source_type=? AND source_id=? AND kind='EARN'`).get(input.sourceType, input.sourceId);
    if (duplicate) return null;
    const balance = loyaltyBalance(input.customerAccountId);
    const next = balance + awarded;
    coreDb.prepare(`UPDATE loyalty_accounts SET points=?, lifetime_earned=lifetime_earned+?, tier=CASE
        WHEN lifetime_earned+? >= 500 THEN 'GOLD' WHEN lifetime_earned+? >= 150 THEN 'SILVER' ELSE 'BRONZE' END,
        updated_at=CURRENT_TIMESTAMP WHERE customer_account_id=?`)
      .run(next, awarded, awarded, awarded, input.customerAccountId);
    coreDb.prepare(`INSERT INTO loyalty_transactions (id, customer_account_id, kind, points, direction, balance_after, source_type, source_id, description)
      VALUES (?, ?, 'EARN', ?, 1, ?, ?, ?, ?)`)
      .run(newCoreId(), input.customerAccountId, awarded, next, input.sourceType, input.sourceId, input.description ?? 'امتیاز خرید');
    return { awarded, balance: next };
  });
  return apply();
}

export function redeemLoyaltyPoints(input: {
  customerAccountId: string;
  storeCustomerId: string;
  points: number;
  sourceType: string;
  sourceId: string;
  description?: string;
}): { redeemed: number; balance: number } {
  const rules = loyaltyRules();
  if (!rules.enabled) throw new Error('برنامه امتیازدهی در حال حاضر فعال نیست.');
  if (!Number.isInteger(input.points) || input.points <= 0) throw new Error('تعداد امتیاز برای خرج کردن معتبر نیست.');
  if (input.points < rules.minimumRedeemPoints) throw new Error(`حداقل ${rules.minimumRedeemPoints} امتیاز برای استفاده لازم است.`);
  upsertLoyaltyAccount(input.customerAccountId, input.storeCustomerId);
  const apply = coreDb.transaction(() => {
    const duplicate = coreDb.prepare(`SELECT 1 FROM loyalty_transactions WHERE source_type=? AND source_id=? AND kind='REDEEM'`).get(input.sourceType, input.sourceId);
    if (duplicate) throw new Error('امتیاز این سفارش قبلاً مصرف شده است.');
    const balance = loyaltyBalance(input.customerAccountId);
    if (balance < input.points) throw new Error('موجودی امتیاز شما برای این تخفیف کافی نیست.');
    const next = balance - input.points;
    coreDb.prepare('UPDATE loyalty_accounts SET points=?, updated_at=CURRENT_TIMESTAMP WHERE customer_account_id=?').run(next, input.customerAccountId);
    coreDb.prepare(`INSERT INTO loyalty_transactions (id, customer_account_id, kind, points, direction, balance_after, source_type, source_id, description)
      VALUES (?, ?, 'REDEEM', ?, -1, ?, ?, ?, ?)`)
      .run(newCoreId(), input.customerAccountId, input.points, next, input.sourceType, input.sourceId, input.description ?? 'استفاده از امتیاز در خرید');
    return { redeemed: input.points, balance: next };
  });
  return apply();
}

export function adjustLoyaltyPoints(input: {
  customerAccountId: string;
  points: number;
  direction: 1 | -1;
  actorId?: string | null;
  description: string;
}): { balance: number } {
  if (!Number.isInteger(input.points) || input.points <= 0) throw new Error('تعداد امتیاز باید عدد صحیح مثبت باشد.');
  const account = coreDb.prepare('SELECT store_customer_id FROM loyalty_accounts WHERE customer_account_id=?').get(input.customerAccountId) as { store_customer_id: string } | undefined;
  if (!account) throw new Error('حساب امتیازی این مشتری پیدا نشد.');
  const apply = coreDb.transaction(() => {
    const balance = loyaltyBalance(input.customerAccountId);
    const next = balance + input.points * input.direction;
    if (next < 0) throw new Error('موجودی امتیاز نمی‌تواند منفی شود.');
    coreDb.prepare('UPDATE loyalty_accounts SET points=?, updated_at=CURRENT_TIMESTAMP WHERE customer_account_id=?').run(next, input.customerAccountId);
    coreDb.prepare(`INSERT INTO loyalty_transactions (id, customer_account_id, kind, points, direction, balance_after, source_type, source_id, description, actor_id)
      VALUES (?, ?, 'ADJUST', ?, ?, ?, 'MANUAL', NULL, ?, ?)`)
      .run(newCoreId(), input.customerAccountId, input.points, input.direction, next, input.description, input.actorId ?? null);
    return { balance: next };
  });
  return apply();
}

// ---------------------------------------------------------------- unified identity

export type UnifiedCustomer = {
  accountId: string;
  customerId: string;
  name: string;
  email: string;
  phone: string;
  wholesaleStatus: 'NONE' | 'PENDING' | 'APPROVED' | 'REJECTED';
};

export function findStoreAccountByEmail(email: string): (UnifiedCustomer & { passwordHash: string; active: number }) | null {
  const row = coreDb.prepare(`SELECT ca.id AS accountId, ca.customer_id AS customerId, ca.email, ca.password_hash AS passwordHash,
      ca.active, c.name, c.phone, COALESCE(c.wholesale_status,'NONE') AS wholesaleStatus
    FROM customer_accounts ca JOIN customers c ON c.id=ca.customer_id WHERE ca.email=? COLLATE NOCASE`).get(email) as
    { accountId: string; customerId: string; email: string; passwordHash: string; active: number; name: string; phone: string; wholesaleStatus: UnifiedCustomer['wholesaleStatus'] } | undefined;
  if (!row) return null;
  return {
    accountId: row.accountId, customerId: row.customerId, name: row.name, email: row.email,
    phone: row.phone, wholesaleStatus: row.wholesaleStatus, passwordHash: row.passwordHash, active: row.active,
  };
}

export function findStoreAccountById(accountId: string): UnifiedCustomer | null {
  const row = coreDb.prepare(`SELECT ca.id AS accountId, ca.customer_id AS customerId, ca.email, c.name, c.phone,
      COALESCE(c.wholesale_status,'NONE') AS wholesaleStatus
    FROM customer_accounts ca JOIN customers c ON c.id=ca.customer_id WHERE ca.id=? AND ca.active=1`).get(accountId) as
    { accountId: string; customerId: string; email: string; name: string; phone: string; wholesaleStatus: UnifiedCustomer['wholesaleStatus'] } | undefined;
  if (!row) return null;
  return { accountId: row.accountId, customerId: row.customerId, name: row.name, email: row.email, phone: row.phone, wholesaleStatus: row.wholesaleStatus };
}

/** Provision (or reuse) the platform-side customer record for a unified identity. */
export function ensureStoreCustomer(input: { name: string; phone: string; email: string | null }): { customerId: string; accountId: string | null } {
  const phone = normalizeIranianPhone(input.phone);
  const existing = coreDb.prepare('SELECT id FROM customers WHERE normalized_phone=?').get(phone) as { id: string } | undefined;
  const customerId = existing?.id ?? newCoreId();
  if (!existing) {
    coreDb.prepare('INSERT INTO customers (id, name, phone, normalized_phone, email) VALUES (?, ?, ?, ?, ?)')
      .run(customerId, input.name.trim(), phone, phone, input.email);
  }
  return { customerId, accountId: null };
}

/** Create the platform login account (store customer account) for a customer. */
export async function createStoreCustomerAccount(input: {
  name: string; phone: string; email: string; password: string;
}): Promise<{ accountId: string; customerId: string }> {
  const email = input.email.trim().toLowerCase();
  const phone = normalizeIranianPhone(input.phone);
  const existingAccount = coreDb.prepare('SELECT id FROM customer_accounts WHERE email=? COLLATE NOCASE').get(email) as { id: string } | undefined;
  if (existingAccount) throw new Error('CUSTOMER_EMAIL_EXISTS');
  const phoneAccount = coreDb.prepare(`SELECT ca.id FROM customer_accounts ca JOIN customers c ON c.id=ca.customer_id WHERE c.normalized_phone=? LIMIT 1`).get(phone) as { id: string } | undefined;
  if (phoneAccount) throw new Error('CUSTOMER_PHONE_EXISTS');
  const passwordHash = await bcrypt.hash(input.password, 12);
  const { customerId } = ensureStoreCustomer({ name: input.name, phone, email });
  const accountId = newCoreId();
  coreDb.prepare('INSERT INTO customer_accounts (id, customer_id, email, password_hash, active) VALUES (?, ?, ?, ?, 1)')
    .run(accountId, customerId, email, passwordHash);
  ensureIdentityLink(customerId, phone, email);
  platformAudit(null, 'CUSTOMER_ACCOUNT_CREATED', 'customer_account', accountId, { email }, { actorType: 'SYSTEM', module: 'PLATFORM' });
  return { accountId, customerId };
}

/** One login for every module. The store customer account is the canonical
 * identity; the repair module resolves its own customer record by phone. */
export async function authenticateUnifiedCustomer(email: string, password: string): Promise<UnifiedCustomer | null> {
  const account = findStoreAccountByEmail(email.trim().toLowerCase());
  if (!account || account.active !== 1) return null;
  const valid = await bcrypt.compare(password, account.passwordHash);
  if (!valid) return null;
  return {
    accountId: account.accountId, customerId: account.customerId, name: account.name,
    email: account.email, phone: account.phone, wholesaleStatus: account.wholesaleStatus,
  };
}

export function ensureIdentityLink(storeCustomerId: string, phone: string, email: string | null, repairCustomerId?: string | null): void {
  const normalized = normalizeIranianPhone(phone);
  const existing = coreDb.prepare('SELECT id, repair_customer_id AS repairCustomerId FROM identity_links WHERE store_customer_id=?').get(storeCustomerId) as
    { id: string; repairCustomerId: string | null } | undefined;
  if (!existing) {
    coreDb.prepare(`INSERT INTO identity_links (id, store_customer_id, repair_customer_id, normalized_phone, email) VALUES (?, ?, ?, ?, ?)`)
      .run(newCoreId(), storeCustomerId, repairCustomerId ?? null, normalized, email);
    platformAudit(null, 'IDENTITY_LINK_CREATED', 'identity_link', storeCustomerId, { phone: normalized, repairCustomerId }, { actorType: 'SYSTEM', module: 'PLATFORM' });
    return;
  }
  if (repairCustomerId && existing.repairCustomerId !== repairCustomerId) {
    coreDb.prepare('UPDATE identity_links SET repair_customer_id=?, updated_at=CURRENT_TIMESTAMP WHERE id=?').run(repairCustomerId, existing.id);
    platformAudit(null, 'IDENTITY_LINK_UPDATED', 'identity_link', storeCustomerId, { repairCustomerId }, { actorType: 'SYSTEM', module: 'PLATFORM' });
  }
}

export function repairCustomerIdForStoreCustomer(storeCustomerId: string): string | null {
  const row = coreDb.prepare('SELECT repair_customer_id AS repairCustomerId FROM identity_links WHERE store_customer_id=?').get(storeCustomerId) as
    { repairCustomerId: string | null } | undefined;
  return row?.repairCustomerId ?? null;
}

export function storeAccountIdForRepairCustomer(repairCustomerId: string): string | null {
  const row = coreDb.prepare('SELECT store_customer_id AS storeCustomerId FROM identity_links WHERE repair_customer_id=?').get(repairCustomerId) as
    { storeCustomerId: string | null } | undefined;
  return row?.storeCustomerId ?? null;
}
