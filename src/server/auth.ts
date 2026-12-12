/// <reference path="./types.d.ts" />
import type { RequestHandler } from 'express';
import bcrypt from 'bcryptjs';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { db } from './db.js';
import { newId } from './utils.js';
import { authenticateUnifiedCustomer, findStoreAccountById, ensureIdentityLink } from '../shared/services.js';
import { coreDb } from '../shared/core.js';
import { normalizeIranianPhone } from './domain/rules.js';

export type UserRole = 'OWNER' | 'TECHNICIAN' | 'CASHIER';
export type PublicUser = { id: string; name: string; email: string; role: UserRole; active: boolean };
export type PublicCustomerAccount = { id: string; customerId: string; name: string; email: string; phone: string; unified?: boolean };

type UserRow = Omit<PublicUser, 'active'> & { password_hash: string; active: number };

export const ensureCsrfToken: RequestHandler = async (req, res, next) => {
  try {
    res.setHeader('Cache-Control', 'no-store, max-age=0');
    res.setHeader('Pragma', 'no-cache');
    req.session.csrfToken ??= randomBytes(32).toString('hex');
    await new Promise<void>((resolve, reject) => req.session.save((error) => error ? reject(error) : resolve()));
    res.json({ csrfToken: req.session.csrfToken });
  } catch (error) { next(error); }
};

export const csrfGuard: RequestHandler = (req, res, next) => {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const supplied = req.get('x-csrf-token') ?? '';
  const expected = req.session.csrfToken ?? '';
  const a = Buffer.from(supplied);
  const b = Buffer.from(expected);
  if (!a.length || a.length !== b.length || !timingSafeEqual(a, b)) {
    res.status(403).json({ error: { code: 'CSRF_INVALID', message: 'درخواست معتبر نیست؛ صفحه را تازه‌سازی کنید.' } });
    return;
  }
  next();
};

export const requireAuth: RequestHandler = (req, res, next) => {
  const id = req.session.userId;
  if (!id) { res.status(401).json({ error: { code: 'UNAUTHENTICATED', message: 'برای ادامه وارد حساب کاربری شوید.' } }); return; }
  const row = db.prepare('SELECT id, name, email, role, active FROM users WHERE id = ?').get(id) as (Omit<PublicUser, 'active'> & { active: number }) | undefined;
  if (!row || !row.active) {
    req.session.destroy(() => undefined);
    res.status(401).json({ error: { code: 'SESSION_EXPIRED', message: 'نشست کاربری معتبر نیست.' } });
    return;
  }
  req.user = { ...row, active: row.active === 1 };
  next();
};

export const requireCustomerAuth: RequestHandler = (req, res, next) => {
  const id = req.session.customerId;
  if (!id) { res.status(401).json({ error: { code: 'CUSTOMER_UNAUTHENTICATED', message: 'برای مشاهده حساب مشتری وارد شوید.' } }); return; }
  // Unified identity path: the session holds the platform (store) account id and
  // the repair-side customer record is resolved through the identity link.
  const unified = findStoreAccountById(id);
  if (unified) {
    const identity = resolveRepairCustomerForUnified(unified);
    req.customerAccount = {
      id: unified.accountId,
      customerId: identity.repairCustomerId,
      name: unified.name,
      email: unified.email,
      phone: unified.phone,
      unified: true,
    };
    next();
    return;
  }
  const row = db.prepare(`SELECT ca.id, ca.customer_id AS customerId, ca.email, ca.active, c.name, c.phone
    FROM customer_accounts ca JOIN customers c ON c.id=ca.customer_id WHERE ca.id=?`).get(id) as Omit<PublicCustomerAccount, 'id'> & { id: string; active: number } | undefined;
  if (!row || row.active !== 1) {
    req.session.destroy(() => undefined);
    res.status(401).json({ error: { code: 'CUSTOMER_SESSION_EXPIRED', message: 'نشست حساب مشتری معتبر نیست.' } });
    return;
  }
  req.customerAccount = { id: row.id, customerId: row.customerId, name: row.name, email: row.email, phone: row.phone };
  next();
};

/** Resolve (and if necessary provision) the repair-module customer record that
 * belongs to a unified platform customer. */
function resolveRepairCustomerForUnified(unified: { accountId: string; customerId: string; name: string; email: string; phone: string }): { repairCustomerId: string } {
  const link = coreDb.prepare('SELECT repair_customer_id AS repairCustomerId FROM identity_links WHERE store_customer_id=?').get(unified.customerId) as
    { repairCustomerId: string | null } | undefined;
  if (link?.repairCustomerId) return { repairCustomerId: link.repairCustomerId };
  const phone = normalizeIranianPhone(unified.phone);
  const existing = db.prepare('SELECT id FROM customers WHERE normalized_phone=?').get(phone) as { id: string } | undefined;
  let repairCustomerId: string;
  if (existing) {
    repairCustomerId = existing.id;
    db.prepare('UPDATE customers SET archived=0, updated_at=CURRENT_TIMESTAMP WHERE id=?').run(repairCustomerId);
  } else {
    repairCustomerId = newId();
    db.prepare('INSERT INTO customers (id, name, phone, normalized_phone, email) VALUES (?, ?, ?, ?, ?)')
      .run(repairCustomerId, unified.name, phone, phone, unified.email);
  }
  ensureIdentityLink(unified.customerId, phone, unified.email, repairCustomerId);
  return { repairCustomerId };
}

/** Resolve the repair-side customer record for the current customer session
 * (works with both legacy repair sessions and unified platform sessions). */
export function repairCustomerForSession(req: { session?: { customerId?: string } }): { customerId: string; name: string; phone: string } | null {
  const id = req.session?.customerId;
  if (!id) return null;
  const unified = findStoreAccountById(id);
  if (unified) {
    const identity = resolveRepairCustomerForUnified(unified);
    return { customerId: identity.repairCustomerId, name: unified.name, phone: unified.phone };
  }
  const row = db.prepare(`SELECT ca.id, ca.customer_id AS customerId, c.name, c.phone
    FROM customer_accounts ca JOIN customers c ON c.id=ca.customer_id WHERE ca.id=? AND ca.active=1`).get(id) as
    { id: string; customerId: string; name: string; phone: string } | undefined;
  if (!row) return null;
  return { customerId: row.customerId, name: row.name, phone: row.phone };
}

export function authorize(...roles: UserRole[]): RequestHandler {
  return (req, res, next) => {
    if (!req.user) { res.status(401).json({ error: { code: 'UNAUTHENTICATED', message: 'ابتدا وارد شوید.' } }); return; }
    if (!roles.includes(req.user.role)) { res.status(403).json({ error: { code: 'FORBIDDEN', message: 'برای این عملیات دسترسی ندارید.' } }); return; }
    next();
  };
}

export async function authenticateUser(email: string, password: string): Promise<PublicUser | null> {
  const row = db.prepare('SELECT id, name, email, password_hash, role, active FROM users WHERE email = ? COLLATE NOCASE').get(email) as UserRow | undefined;
  if (!row || row.active !== 1) return null;
  const valid = await bcrypt.compare(password, row.password_hash);
  if (!valid) return null;
  return { id: row.id, name: row.name, email: row.email, role: row.role, active: row.active === 1 };
}

/** Customer login uses the unified platform identity. The returned `id` is the
 * platform account id (stored in the session); the repair customer record is
 * resolved in `requireCustomerAuth` through the identity link. */
export async function authenticateCustomer(email: string, password: string): Promise<PublicCustomerAccount | null> {
  const unified = await authenticateUnifiedCustomer(email, password);
  if (!unified) return null;
  const link = coreDb.prepare('SELECT repair_customer_id AS repairCustomerId FROM identity_links WHERE store_customer_id=?').get(unified.customerId) as
    { repairCustomerId: string | null } | undefined;
  return {
    id: unified.accountId,
    customerId: link?.repairCustomerId ?? unified.customerId,
    name: unified.name,
    email: unified.email,
    phone: unified.phone,
    unified: true,
  };
}
