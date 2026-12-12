/// <reference path="./types.d.ts" />
import type { RequestHandler } from 'express';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { db } from './db.js';
import { can, type Permission } from '../../shared/rbac.js';

export type Role = 'ADMIN' | 'MANAGER' | 'WAREHOUSE' | 'SIM_MANAGER' | 'WHOLESALE_MANAGER' | 'ACCOUNTANT' | 'SUPPORT';

export const csrfToken: RequestHandler = (req, res) => {
    req.session.csrfToken ??= randomBytes(32).toString('hex');
    res.json({ csrfToken: req.session.csrfToken });
};
export const csrfGuard: RequestHandler = (req, res, next) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method))
        return next();
    const a = Buffer.from(req.get('x-csrf-token') ?? '');
    const b = Buffer.from(req.session.csrfToken ?? '');
    if (!a.length || a.length !== b.length || !timingSafeEqual(a, b)) {
        res.status(403).json({ error: { code: 'CSRF_INVALID', message: 'درخواست معتبر نیست؛ صفحه را تازه‌سازی کنید.' } });
        return;
    }
    next();
};
export const requireAdmin: RequestHandler = (req, res, next) => {
    const id = req.session.userId;
    if (!id) {
        res.status(401).json({ error: { code: 'UNAUTHENTICATED', message: 'برای ادامه وارد پنل شوید.' } });
        return;
    }
    const row = db.prepare('SELECT id,name,email,role,active FROM staff_users WHERE id=?').get(id) as {
        id: string;
        name: string;
        email: string;
        role: Role;
        active: number;
    } | undefined;
    if (!row || row.active !== 1) {
        req.session.destroy(() => undefined);
        res.status(401).json({ error: { code: 'SESSION_EXPIRED', message: 'نشست کاربری معتبر نیست.' } });
        return;
    }
    req.adminUser = { id: row.id, name: row.name, email: row.email, role: row.role };
    next();
};
export type PublicCustomer = {
    id: string;
    customerId: string;
    name: string;
    email: string;
    phone: string;
    wholesaleStatus: 'NONE' | 'PENDING' | 'APPROVED' | 'REJECTED';
};
export const requireCustomer: RequestHandler = (req, res, next) => {
    const id = req.session.customerId;
    if (!id) {
        res.status(401).json({ error: { code: 'CUSTOMER_UNAUTHENTICATED', message: 'برای مشاهده حساب مشتری وارد شوید.' } });
        return;
    }
    const row = db.prepare(`SELECT ca.id,ca.customer_id AS customerId,ca.email,ca.active,c.name,c.phone,COALESCE(c.wholesale_status,'NONE') AS wholesaleStatus FROM customer_accounts ca JOIN customers c ON c.id=ca.customer_id WHERE ca.id=?`).get(id) as (PublicCustomer & {
        active: number;
    }) | undefined;
    if (!row || row.active !== 1) {
        req.session.destroy(() => undefined);
        res.status(401).json({ error: { code: 'CUSTOMER_SESSION_EXPIRED', message: 'نشست مشتری معتبر نیست.' } });
        return;
    }
    req.customer = {
        id: row.id, customerId: row.customerId, name: row.name, email: row.email, phone: row.phone,
        wholesaleStatus: row.wholesaleStatus,
    };
    next();
};
/** Populates req.customer when a customer session exists; never rejects. */
export const optionalCustomer: RequestHandler = (req, _res, next) => {
    const id = req.session.customerId;
    if (!id) { next(); return; }
    const row = db.prepare(`SELECT ca.id,ca.customer_id AS customerId,ca.email,ca.active,c.name,c.phone,COALESCE(c.wholesale_status,'NONE') AS wholesaleStatus FROM customer_accounts ca JOIN customers c ON c.id=ca.customer_id WHERE ca.id=?`).get(id) as (PublicCustomer & {
        active: number;
    }) | undefined;
    if (row && row.active === 1) {
        req.customer = {
            id: row.id, customerId: row.customerId, name: row.name, email: row.email, phone: row.phone,
            wholesaleStatus: row.wholesaleStatus,
        };
    }
    next();
};
export function authorize(...roles: Role[]): RequestHandler {
    return (req, res, next) => {
        if (!req.adminUser) {
            res.status(401).json({ error: { code: 'UNAUTHENTICATED', message: 'ابتدا وارد پنل شوید.' } });
            return;
        }
        if (!roles.includes(req.adminUser.role)) {
            res.status(403).json({ error: { code: 'FORBIDDEN', message: 'برای این عملیات دسترسی ندارید.' } });
            return;
        }
        next();
    };
}
/** Permission-based authorization built on the central RBAC model. */
export function requirePermission(permission: Permission): RequestHandler {
    return (req, res, next) => {
        if (!req.adminUser) {
            res.status(401).json({ error: { code: 'UNAUTHENTICATED', message: 'ابتدا وارد پنل شوید.' } });
            return;
        }
        if (!can(req.adminUser.role, permission)) {
            res.status(403).json({ error: { code: 'FORBIDDEN', message: 'برای این عملیات دسترسی ندارید.' } });
            return;
        }
        next();
    };
}
