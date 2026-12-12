import { Router } from 'express';
import type { Request } from 'express';
import bcrypt from 'bcryptjs';
import multer from 'multer';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { randomBytes } from 'node:crypto';
import { db, newId, audit, getSetting } from './db.js';
import { authorize, requireAdmin, requireCustomer } from './auth.js';
import { normalizeIranianPhone, calculateCouponDiscount, calculateShippingFee, calculateOrderTotal } from './domain/commerce.js';
import { platformRouter } from './routes-platform.js';
import { notify, recordLedgerEntry, redeemLoyaltyPoints, awardLoyaltyPoints, loyaltyRules } from '../../shared/services.js';
export const router = Router();
// Platform-wide routes: SIM cards, wholesale, unified account, finance, loyalty,
// notifications, banners and shipments.
router.use(platformRouter);
const staffRoles = ['ADMIN', 'MANAGER', 'WAREHOUSE', 'SIM_MANAGER', 'WHOLESALE_MANAGER', 'ACCOUNTANT', 'SUPPORT'] as const;
const uploadDir = path.resolve('./public/uploads/products');
const brandingUploadDir = path.resolve('./public/uploads/branding');
mkdirSync(uploadDir, { recursive: true });
mkdirSync(brandingUploadDir, { recursive: true });
const acceptedImageTypes = ['image/jpeg', 'image/png', 'image/webp'];
const imageExtension = (mime: string) => mime === 'image/png' ? '.png' : mime === 'image/webp' ? '.webp' : '.jpg';
const productUpload = multer({ storage: multer.diskStorage({ destination: uploadDir, filename: (_req, file, cb) => cb(null, `${newId()}${imageExtension(file.mimetype)}`) }), limits: { fileSize: 5 * 1024 * 1024, files: 1 }, fileFilter: (_req, file, cb) => {
        if (acceptedImageTypes.includes(file.mimetype)) cb(null, true);
        else cb(new Error('File type not allowed'));
    } });
const brandingUpload = multer({ storage: multer.diskStorage({ destination: brandingUploadDir, filename: (_req, file, cb) => cb(null, `${newId()}${imageExtension(file.mimetype)}`) }), limits: { fileSize: 5 * 1024 * 1024, files: 1 }, fileFilter: (_req, file, cb) => {
        if (acceptedImageTypes.includes(file.mimetype)) cb(null, true);
        else cb(new Error('File type not allowed'));
    } });
const productInput = z.object({
    name: z.string().trim().min(2).max(140), slug: z.string().trim().min(2).max(160).regex(/^[a-z0-9-]+$/),
    sku: z.string().trim().min(2).max(60), categoryId: z.string().nullable().optional(), brand: z.string().trim().max(80).optional(),
    productType: z.enum(['PHONE', 'ACCESSORY']), shortDescription: z.string().trim().max(240).optional(), description: z.string().trim().max(5000).optional(),
    specifications: z.record(z.string(), z.string()).optional(), price: z.number().int().min(0), comparePrice: z.number().int().min(0).nullable().optional(),
    purchasePrice: z.number().int().min(0).optional(), stock: z.number().int().min(0), minStock: z.number().int().min(0).optional(),
    image: z.string().trim().max(500).optional(), featured: z.boolean().optional(), active: z.boolean().optional(),
    wholesalePrice: z.number().int().min(0).nullable().optional(), wholesaleMinOrder: z.number().int().min(1).max(10000).optional(),
});
const couponInput = z.object({ code: z.string().trim().min(3).max(30).regex(/^[A-Za-z0-9_-]+$/), discountType: z.enum(['PERCENT', 'AMOUNT']), discountValue: z.number().int().positive(), minOrder: z.number().int().min(0).default(0), maxDiscount: z.number().int().positive().nullable().optional(), usageLimit: z.number().int().positive().nullable().optional(), startsAt: z.string().nullable().optional(), expiresAt: z.string().nullable().optional(), active: z.boolean().default(true) });
const orderInput = z.object({
    customer: z.object({ name: z.string().trim().min(2).max(100), phone: z.string().trim().min(10).max(20), email: z.string().email().optional().or(z.literal('')) }),
    address: z.object({ province: z.string().trim().min(2).max(80), city: z.string().trim().min(2).max(80), detail: z.string().trim().min(10).max(1000), postalCode: z.string().trim().min(5).max(20) }),
    items: z.array(z.object({ productId: z.string().min(1), quantity: z.number().int().min(1).max(10) })).min(1).max(50),
    couponCode: z.string().trim().max(30).optional(), paymentMethod: z.enum(['COD', 'BANK_TRANSFER']), customerNote: z.string().trim().max(1000).optional(),
    redeemPoints: z.number().int().min(0).optional(),
});
const idParam = (req: Request) => String(req.params.id ?? '');
const digits = normalizeIranianPhone;
async function saveSession(req: Request): Promise<void> {
    await new Promise<void>((resolve, reject) => req.session.save((error) => error ? reject(error) : resolve()));
}
async function regenerateSession(req: Request): Promise<void> {
    await new Promise<void>((resolve, reject) => req.session.regenerate((error) => error ? reject(error) : resolve()));
}
const asBool = (value: unknown) => value === true || value === 1;
const camelProduct = (row: Record<string, unknown>) => ({
    id: row.id, name: row.name, slug: row.slug, sku: row.sku, categoryId: row.categoryId, categoryName: row.categoryName,
    brand: row.brand, productType: row.productType, shortDescription: row.shortDescription, description: row.description,
    specifications: (() => {
        try {
            return JSON.parse(String(row.specificationsJson || '{}'));
        }
        catch {
            return {};
        }
    })(),
    price: row.price, comparePrice: row.comparePrice, purchasePrice: row.purchasePrice, stock: row.stock, minStock: row.minStock,
    available: Math.max(0, Number(row.stock ?? 0) - Number(row.reservedStock ?? 0)),
    image: row.image, featured: asBool(row.featured), active: asBool(row.active), createdAt: row.createdAt, updatedAt: row.updatedAt,
});
const productSelect = `SELECT p.id,p.name,p.slug,p.sku,p.category_id AS categoryId,c.name AS categoryName,p.brand,p.product_type AS productType,
 p.short_description AS shortDescription,p.description,p.specifications_json AS specificationsJson,p.price,p.compare_price AS comparePrice,
 p.purchase_price AS purchasePrice,p.stock,p.min_stock AS minStock,p.image,p.featured,p.active,p.created_at AS createdAt,p.updated_at AS updatedAt
 FROM products p LEFT JOIN categories c ON c.id=p.category_id`;
// Admin variant includes wholesale pricing (never exposed through public routes).
const adminProductSelect = `SELECT p.id,p.name,p.slug,p.sku,p.category_id AS categoryId,c.name AS categoryName,p.brand,p.product_type AS productType,
 p.short_description AS shortDescription,p.description,p.specifications_json AS specificationsJson,p.price,p.compare_price AS comparePrice,
 p.purchase_price AS purchasePrice,p.stock,p.reserved_stock AS reservedStock,p.min_stock AS minStock,p.image,p.featured,p.active,
 p.wholesale_price AS wholesalePrice,p.wholesale_min_order AS wholesaleMinOrder,p.created_at AS createdAt,p.updated_at AS updatedAt
 FROM products p LEFT JOIN categories c ON c.id=p.category_id`;
const camelAdminProduct = (row: Record<string, unknown>) => ({
    ...camelProduct(row),
    wholesalePrice: row.wholesalePrice,
    wholesaleMinOrder: row.wholesaleMinOrder,
    reservedStock: row.reservedStock,
});
function readCoupon(code: string, subtotal: number) {
    const coupon = db.prepare(`SELECT * FROM coupons WHERE code=? COLLATE NOCASE AND active=1`).get(code) as {
        id: string;
        code: string;
        discount_type: 'PERCENT' | 'AMOUNT';
        discount_value: number;
        min_order: number;
        max_discount: number | null;
        usage_limit: number | null;
        used_count: number;
        starts_at: string | null;
        expires_at: string | null;
    } | undefined;
    if (!coupon)
        throw new Error('کد تخفیف معتبر نیست.');
    const discount = calculateCouponDiscount({ discountType: coupon.discount_type, discountValue: coupon.discount_value, minOrder: coupon.min_order, maxDiscount: coupon.max_discount, usageLimit: coupon.usage_limit, usedCount: coupon.used_count, startsAt: coupon.starts_at, expiresAt: coupon.expires_at, active: true }, subtotal);
    return { coupon, discount };
}
function sendError(res: import('express').Response, status: number, code: string, message: string) {
    res.status(status).json({ error: { code, message } });
}
// Session-based staff authentication.
router.get('/auth/csrf', async (req, res, next) => { try { req.session.csrfToken ??= newId().replaceAll('-', ''); res.setHeader('Cache-Control', 'no-store, max-age=0'); await saveSession(req); res.json({ csrfToken: req.session.csrfToken }); } catch (error) { next(error); } });
router.get('/auth/me', requireAdmin, (req, res) => res.json({ user: req.adminUser }));
router.post('/auth/login', async (req, res) => {
    const input = z.object({ email: z.string().email(), password: z.string().min(1) }).parse(req.body);
    const row = db.prepare('SELECT id,name,email,password_hash AS passwordHash,role,active FROM staff_users WHERE email=? COLLATE NOCASE').get(input.email) as {
        id: string;
        name: string;
        email: string;
        passwordHash: string;
        role: typeof staffRoles[number];
        active: number;
    } | undefined;
    if (!row || row.active !== 1 || !(await bcrypt.compare(input.password, row.passwordHash))) {
        sendError(res, 401, 'LOGIN_FAILED', 'ایمیل یا رمز عبور درست نیست.');
        return;
    }
    await regenerateSession(req);
    req.session.userId = row.id;
    req.session.csrfToken = newId().replaceAll('-', '');
    await saveSession(req);
    audit(row.id, 'STAFF_LOGIN', 'session', req.sessionID);
    res.json({ user: { id: row.id, name: row.name, email: row.email, role: row.role }, csrfToken: req.session.csrfToken });
});
router.post('/auth/logout', requireAdmin, (req, res) => { req.session.destroy(() => res.status(204).end()); });
// Customer accounts. Guest checkout remains available, but registered customers can review their orders.
router.post('/customer-auth/register', async (req, res) => {
    const input = z.object({ name: z.string().trim().min(2).max(100), phone: z.string().trim().min(10).max(20), email: z.string().email(), password: z.string().min(12).max(100) }).parse(req.body);
    const phone = digits(input.phone);
    if (phone.length < 10) {
        sendError(res, 400, 'PHONE_INVALID', 'شماره تماس معتبر نیست.');
        return;
    }
    const passwordHash = await bcrypt.hash(input.password, 12);
    const customerId = newId();
    const accountId = newId();
    try {
        const customer = db.transaction(() => {
            const saved = db.prepare(`INSERT INTO customers (id,name,phone,normalized_phone,email) VALUES (?,?,?,?,?) ON CONFLICT(normalized_phone) DO UPDATE SET name=excluded.name,email=COALESCE(excluded.email,customers.email),updated_at=CURRENT_TIMESTAMP RETURNING id`).get(customerId, input.name, input.phone, phone, input.email) as {
                id: string;
            };
            db.prepare('INSERT INTO customer_accounts (id,customer_id,email,password_hash) VALUES (?,?,?,?)').run(accountId, saved.id, input.email.toLowerCase(), passwordHash);
            return saved;
        })();
        await regenerateSession(req);
        req.session.customerId = accountId;
        req.session.csrfToken = randomBytes(32).toString('hex');
        await saveSession(req);
        res.status(201).json({ customer: { id: accountId, customerId: customer.id, name: input.name, phone: input.phone, email: input.email }, csrfToken: req.session.csrfToken });
    }
    catch (e) {
        if (e instanceof Error && e.message.includes('UNIQUE'))
            sendError(res, 409, 'CUSTOMER_ACCOUNT_EXISTS', 'برای این ایمیل یا شماره تماس حسابی وجود دارد.');
        else
            throw e;
    }
});
router.post('/customer-auth/login', async (req, res) => {
    const input = z.object({ email: z.string().email(), password: z.string().min(1) }).parse(req.body);
    const row = db.prepare(`SELECT ca.id,ca.customer_id AS customerId,ca.email,ca.password_hash AS passwordHash,ca.active,c.name,c.phone FROM customer_accounts ca JOIN customers c ON c.id=ca.customer_id WHERE ca.email=? COLLATE NOCASE`).get(input.email) as {
        id: string;
        customerId: string;
        email: string;
        passwordHash: string;
        active: number;
        name: string;
        phone: string;
    } | undefined;
    if (!row || row.active !== 1 || !(await bcrypt.compare(input.password, row.passwordHash))) {
        sendError(res, 401, 'CUSTOMER_LOGIN_FAILED', 'ایمیل یا رمز عبور درست نیست.');
        return;
    }
    await regenerateSession(req);
    req.session.customerId = row.id;
    req.session.csrfToken = randomBytes(32).toString('hex');
    await saveSession(req);
    res.json({ customer: { id: row.id, customerId: row.customerId, name: row.name, email: row.email, phone: row.phone }, csrfToken: req.session.csrfToken });
});
router.get('/customer-auth/me', requireCustomer, (req, res) => res.json({ customer: req.customer }));
router.get('/customer-auth/orders', requireCustomer, (req, res) => {
    const items = db.prepare(`SELECT id,order_no AS orderNo,customer_name AS customerName,total,status,payment_status AS paymentStatus,created_at AS createdAt FROM orders WHERE customer_id=? ORDER BY created_at DESC LIMIT 100`).all(req.customer!.customerId);
    res.json({ items });
});
router.post('/customer-auth/logout', requireCustomer, (req, res) => { req.session.destroy(() => res.status(204).end()); });
// Public catalogue and store configuration.
router.get('/store/bootstrap', (_req, res) => {
    const profile = getSetting('profile', { name: '', logoUrl: '', phone: '', address: '', currency: 'IRT', description: '', aboutTitle: '', aboutText: '', serviceYears: '', workingHours: '', instagramUrl: '', telegramUrl: '', whatsappUrl: '', websiteUrl: '' });
    const categories = db.prepare('SELECT id,name,slug,description,image FROM categories WHERE active=1 ORDER BY sort_order,id').all();
    const shipping = getSetting('shipping', { fee: 0, freeThreshold: 0, eta: '' });
    const policies = getSetting('policies', { returns: '', warranty: '', privacy: '', terms: '', faqs: [], bankAccount: '', bankOwner: '' });
    // Surface real, available markdowns alongside admin-selected featured products on the shop home.
    // The home page uses this live catalogue feed; every active product entered in
    // the admin panel is visible without requiring a separate 'featured' flag.
    const featured = db.prepare(`${productSelect} WHERE p.active=1 ORDER BY p.featured DESC, CASE WHEN p.compare_price IS NOT NULL AND p.compare_price > p.price THEN (p.compare_price - p.price) * 1.0 / p.compare_price ELSE 0 END DESC, p.created_at DESC LIMIT 100`).all().map((r) => camelProduct(r as Record<string, unknown>));
    res.json({ profile: { ...profile, setupComplete: Boolean(String(profile.name ?? '').trim()) }, categories, featured, shipping, policies });
});
router.get('/store/categories', (_req, res) => res.json({ items: db.prepare('SELECT id,name,slug,description,image FROM categories WHERE active=1 ORDER BY sort_order,id').all() }));
router.get('/store/products', (req, res) => {
    const search = typeof req.query.q === 'string' ? `%${req.query.q.trim()}%` : '%';
    const category = typeof req.query.category === 'string' ? req.query.category : null;
    const type = req.query.type === 'PHONE' || req.query.type === 'ACCESSORY' ? req.query.type : null;
    const sort = req.query.sort === 'price-asc' ? 'p.price ASC' : req.query.sort === 'price-desc' ? 'p.price DESC' : req.query.sort === 'discount' ? 'CASE WHEN p.compare_price IS NOT NULL AND p.compare_price > p.price AND p.stock > p.reserved_stock THEN 0 ELSE 1 END, CASE WHEN p.compare_price IS NOT NULL AND p.compare_price > p.price AND p.stock > p.reserved_stock THEN (p.compare_price - p.price) * 1.0 / p.compare_price ELSE 0 END DESC, p.created_at DESC' : req.query.sort === 'popular' ? 'p.featured DESC,p.created_at DESC' : 'p.created_at DESC';
    const items = db.prepare(`${productSelect} WHERE p.active=1 AND (p.name LIKE ? OR p.brand LIKE ? OR p.sku LIKE ?) AND (? IS NULL OR (c.slug=? AND c.active=1)) AND (? IS NULL OR p.product_type=?) ORDER BY ${sort} LIMIT 100`)
        .all(search, search, search, category, category, type, type).map((r) => camelProduct(r as Record<string, unknown>));
    res.json({ items, total: items.length });
});
router.get('/store/products/:slug', (req, res) => {
    const row = db.prepare(`${productSelect} WHERE p.slug=? AND p.active=1`).get(String(req.params.slug)) as Record<string, unknown> | undefined;
    if (!row) {
        sendError(res, 404, 'PRODUCT_NOT_FOUND', 'این محصول پیدا نشد.');
        return;
    }
    res.json({ product: camelProduct(row) });
});
router.post('/store/coupons/validate', (req, res) => {
    const input = z.object({ code: z.string().trim().min(3), subtotal: z.number().int().nonnegative() }).parse(req.body);
    try {
        const result = readCoupon(input.code, input.subtotal);
        res.json({ valid: true, code: result.coupon.code, discount: result.discount });
    }
    catch (e) {
        sendError(res, 400, 'COUPON_INVALID', e instanceof Error ? e.message : 'کد تخفیف معتبر نیست.');
    }
});
// Guest checkout. Prices, stock, coupons and totals are calculated on the server.
router.post('/store/orders', (req, res) => {
    const input = orderInput.parse(req.body);
    const phone = digits(input.customer.phone);
    if (phone.length < 10) {
        sendError(res, 400, 'PHONE_INVALID', 'شماره تماس معتبر نیست.');
        return;
    }
    const shipping = getSetting('shipping', { fee: 0, freeThreshold: 0, eta: '' });
    //const policies = getSetting('policies', { returns: '', warranty: '', privacy: '', terms: '', faqs: [], bankAccount: '', bankOwner: '' });
    const orderId = newId();
    const orderNo = `AF-${new Date().toISOString().slice(2, 10).replaceAll('-', '')}-${randomBytes(3).toString('hex').toUpperCase()}`;
    const order = db.transaction(() => {
        let subtotal = 0;
        const lines: Array<{
            product: Record<string, unknown>;
            quantity: number;
            unitPrice: number;
            lineTotal: number;
        }> = [];
        for (const item of input.items) {
            const p = db.prepare('SELECT id,name,sku,price,stock,reserved_stock AS reservedStock,image,active FROM products WHERE id=?').get(item.productId) as {
                id: string;
                name: string;
                sku: string;
                price: number;
                stock: number;
                reservedStock: number;
                image: string | null;
                active: number;
            } | undefined;
            if (!p || p.active !== 1)
                throw new Error('یکی از کالاهای سبد خرید دیگر در دسترس نیست.');
            const available = p.stock - p.reservedStock;
            if (available < item.quantity)
                throw new Error(`موجودی «${p.name}» کافی نیست. موجودی آزاد فعلی: ${Math.max(0, available)} عدد.`);
            const lineTotal = p.price * item.quantity;
            subtotal += lineTotal;
            lines.push({ product: p as unknown as Record<string, unknown>, quantity: item.quantity, unitPrice: p.price, lineTotal });
        }
        let discount = 0;
        let couponCode: string | null = null;
        if (input.couponCode) {
            const applied = readCoupon(input.couponCode, subtotal);
            discount = applied.discount;
            couponCode = applied.coupon.code;
            db.prepare('UPDATE coupons SET used_count=used_count+1,updated_at=CURRENT_TIMESTAMP WHERE id=?').run(applied.coupon.id);
        }
        const shippingFee = calculateShippingFee(subtotal, shipping.fee, shipping.freeThreshold);
        // Loyalty redemption (logged-in customers only; computed server-side).
        let loyaltyDiscount = 0;
        const loggedInForLoyalty = req.session.customerId ? db.prepare(`SELECT ca.customer_id AS customerId FROM customer_accounts ca WHERE ca.id=? AND ca.active=1`).get(req.session.customerId) as { customerId: string } | undefined : undefined;
        if (input.redeemPoints && input.redeemPoints > 0) {
            if (!loggedInForLoyalty)
                throw new Error('استفاده از امتیاز وفاداری فقط برای کاربران وارد‌شده امکان‌پذیر است.');
            const rules = loyaltyRules();
            if (!rules.enabled)
                throw new Error('برنامه امتیازدهی در حال حاضر فعال نیست.');
            loyaltyDiscount = input.redeemPoints * rules.redeemPointValue;
            if (loyaltyDiscount > subtotal)
                loyaltyDiscount = subtotal;
        }
        const total = calculateOrderTotal(subtotal, discount, shippingFee, 0) - loyaltyDiscount;
        const finalTotal = Math.max(0, total);
        const loggedInCustomer = req.session.customerId ? db.prepare(`SELECT ca.customer_id AS customerId,c.phone FROM customer_accounts ca JOIN customers c ON c.id=ca.customer_id WHERE ca.id=? AND ca.active=1`).get(req.session.customerId) as {
            customerId: string;
            phone: string;
        } | undefined : undefined;
        if (loggedInCustomer && digits(loggedInCustomer.phone) !== phone)
            throw new Error('شماره تماس سفارش باید با شماره حساب کاربری شما یکسان باشد.');
        const customer = loggedInCustomer ? { id: loggedInCustomer.customerId } : db.prepare(`INSERT INTO customers (id,name,phone,normalized_phone,email) VALUES (?,?,?,?,?)
      ON CONFLICT(normalized_phone) DO UPDATE SET name=excluded.name,email=COALESCE(excluded.email,customers.email),updated_at=CURRENT_TIMESTAMP RETURNING id`)
            .get(newId(), input.customer.name, input.customer.phone, phone, input.customer.email || null) as {
            id: string;
        };
        db.prepare(`INSERT INTO orders (id,order_no,customer_id,customer_name,customer_phone,customer_email,status,payment_method,payment_status,subtotal,discount,shipping_fee,tax_amount,total,coupon_code,province,city,address,postal_code,customer_note)
      VALUES (?,?,?,?,?,?,'PENDING',?,'UNPAID',?,?,?,?,?,?,?,?,?,?,?)`)
            .run(orderId, orderNo, customer.id, input.customer.name, input.customer.phone, input.customer.email || null, input.paymentMethod, subtotal, discount + loyaltyDiscount, shippingFee, 0, finalTotal, couponCode, input.address.province, input.address.city, input.address.detail, input.address.postalCode, input.customerNote || null);
        const insertItem = db.prepare('INSERT INTO order_items (id,order_id,product_id,product_name,sku,image,quantity,unit_price,line_total) VALUES (?,?,?,?,?,?,?,?,?)');
        const decrease = db.prepare('UPDATE products SET stock=stock-?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND stock - reserved_stock >= ?');
        const movement = db.prepare(`INSERT INTO inventory_movements (id,product_id,movement_type,quantity,balance_after,note,order_id) VALUES (?,?,'SALE',?,?,?,?)`);
        for (const line of lines) {
            const p = line.product as {
                id: string;
                name: string;
                sku: string;
                image: string | null;
            };
            insertItem.run(newId(), orderId, p.id, p.name, p.sku, p.image, line.quantity, line.unitPrice, line.lineTotal);
            const changed = decrease.run(line.quantity, p.id, line.quantity);
            if (!changed.changes)
                throw new Error(`موجودی «${p.name}» در لحظه ثبت سفارش تغییر کرد. دوباره تلاش کنید.`);
            const balance = db.prepare('SELECT stock FROM products WHERE id=?').get(p.id) as {
                stock: number;
            };
            movement.run(newId(), p.id, line.quantity, balance.stock, `فروش در سفارش ${orderNo}`, orderId);
        }
        return { orderId, orderNo, subtotal, discount, shippingFee, total: finalTotal, paymentMethod: input.paymentMethod, items: lines.length, loyaltyDiscount, redeemPoints: input.redeemPoints ?? 0, customerId: customer.id };
    });
    try {
        const result = order();
        audit(null, 'ORDER_CREATED', 'order', orderId, { orderNo, total: result.total });
        // Consume loyalty points after the order is safely committed.
        if (result.redeemPoints > 0) {
            try {
                redeemLoyaltyPoints({
                    customerAccountId: req.session.customerId!,
                    storeCustomerId: result.customerId,
                    points: result.redeemPoints,
                    sourceType: 'REDEMPTION',
                    sourceId: orderId,
                    description: `استفاده از امتیاز در سفارش ${orderNo}`,
                });
            } catch (loyaltyError) {
                console.error('[loyalty] redemption failed after order creation', loyaltyError);
            }
        }
        const accountForNotify = req.session.customerId ? req.session.customerId : null;
        if (accountForNotify) {
            notify({
                audience: 'CUSTOMER', customerAccountId: accountForNotify, module: 'STORE', category: 'ORDER',
                title: 'سفارش شما ثبت شد', body: `سفارش ${orderNo} با موفقیت ثبت شد و در حالت پردازش است.`, link: '/shop/account',
            });
        }
        notify({
            audience: 'STAFF', module: 'STORE', category: 'ORDER', priority: 'IMPORTANT',
            title: 'سفارش فروشگاهی جدید', body: `${input.customer.name} — ${orderNo}`, link: '/admin/orders',
        });
        const policies = getSetting('policies', { bankAccount: '', bankOwner: '' });
        const paymentInstructions = input.paymentMethod === 'BANK_TRANSFER' ? { bankAccount: policies.bankAccount, bankOwner: policies.bankOwner } : null;
        res.status(201).json({ order: result, shippingEta: shipping.eta, paymentInstructions });
    }
    catch (e) {
        sendError(res, 400, 'ORDER_REJECTED', e instanceof Error ? e.message : 'ثبت سفارش انجام نشد.');
    }
});
router.get('/store/orders/lookup', (req, res) => {
    const orderNo = typeof req.query.orderNo === 'string' ? req.query.orderNo.trim().toUpperCase() : '';
    const phone = typeof req.query.phone === 'string' ? digits(req.query.phone) : '';
    if (!orderNo || !phone) {
        sendError(res, 400, 'LOOKUP_INPUT_REQUIRED', 'شماره سفارش و شماره تماس را وارد کنید.');
        return;
    }
    const order = db.prepare(`SELECT id,order_no AS orderNo,customer_name AS customerName,customer_phone AS customerPhone,status,payment_method AS paymentMethod,
    payment_status AS paymentStatus,total,tracking_code AS trackingCode,created_at AS createdAt,updated_at AS updatedAt
    FROM orders o JOIN customers c ON c.id=o.customer_id WHERE o.order_no=? AND c.normalized_phone LIKE ?`)
        .get(orderNo, `%${phone.slice(-10)}`) as Record<string, unknown> | undefined;
    if (!order) {
        sendError(res, 404, 'ORDER_NOT_FOUND', 'سفارشی با این مشخصات پیدا نشد.');
        return;
    }
    const items = db.prepare('SELECT product_name AS productName,sku,quantity,unit_price AS unitPrice,line_total AS lineTotal,image FROM order_items WHERE order_id=?').all(order.id);
    res.json({ order, items });
});
// Protected workspace endpoints.
router.use('/admin', requireAdmin);
router.post('/admin/uploads/logo', authorize('ADMIN'), brandingUpload.single('image'), (req, res) => {
    if (!req.file) { sendError(res, 400, 'IMAGE_REQUIRED', 'تصویر لوگو انتخاب نشده است.'); return; }
    res.status(201).json({ image: `/uploads/branding/${req.file.filename}` });
});
router.post('/admin/uploads', authorize('ADMIN', 'MANAGER'), productUpload.single('image'), (req, res) => {
    if (!req.file) {
        sendError(res, 400, 'IMAGE_REQUIRED', 'تصویر انتخاب نشده است.');
        return;
    }
    res.status(201).json({ image: `/uploads/products/${req.file.filename}` });
});
router.get('/admin/dashboard', authorize('ADMIN', 'MANAGER', 'WAREHOUSE'), (_req, res) => {
    const count = (sql: string) => (db.prepare(sql).get() as {
        value: number;
    }).value || 0;
    const today = count("SELECT COUNT(*) value FROM orders WHERE date(created_at)=date('now','localtime')");
    const monthRevenue = count("SELECT COALESCE(SUM(total),0) value FROM orders WHERE payment_status='PAID' AND strftime('%Y-%m',created_at)=strftime('%Y-%m','now','localtime')");
    const paidOrdersMonth = count("SELECT COUNT(*) value FROM orders WHERE payment_status='PAID' AND strftime('%Y-%m',created_at)=strftime('%Y-%m','now','localtime')");
    const data = {
        products: count('SELECT COUNT(*) value FROM products WHERE active=1'),
        ordersToday: today,
        pendingOrders: count("SELECT COUNT(*) value FROM orders WHERE status IN ('PENDING','CONFIRMED','PROCESSING')"),
        lowStock: count('SELECT COUNT(*) value FROM products WHERE active=1 AND stock<=min_stock'),
        monthRevenue,
        customers: count('SELECT COUNT(*) value FROM customers'),
        prevMonthRevenue: count("SELECT COALESCE(SUM(total),0) value FROM orders WHERE payment_status='PAID' AND strftime('%Y-%m',created_at)=strftime('%Y-%m','now','-1 month','localtime')"),
        avgOrderValue: paidOrdersMonth ? Math.round(monthRevenue / paidOrdersMonth) : 0,
        newCustomers30: count("SELECT COUNT(*) value FROM customers WHERE created_at>=datetime('now','-29 days','localtime')"),
        statusBreakdown: db.prepare("SELECT status, COUNT(*) value FROM orders GROUP BY status").all(),
        topProducts: db.prepare(`SELECT oi.product_name AS name, SUM(oi.quantity) AS quantity, SUM(oi.line_total) AS sales
            FROM order_items oi JOIN orders o ON o.id=oi.order_id
            WHERE o.status<>'CANCELED' AND o.created_at>=datetime('now','-29 days','localtime')
            GROUP BY oi.product_name ORDER BY quantity DESC LIMIT 6`).all(),
        salesSeries: db.prepare(`SELECT date(created_at) day, COUNT(*) orders, COALESCE(SUM(CASE WHEN status<>'CANCELED' THEN total ELSE 0 END),0) sales
            FROM orders WHERE created_at>=datetime('now','-29 days','localtime')
            GROUP BY date(created_at) ORDER BY day`).all(),
        recentOrders: db.prepare(`SELECT id,order_no AS orderNo,customer_name AS customerName,total,status,payment_status AS paymentStatus,created_at AS createdAt FROM orders ORDER BY created_at DESC LIMIT 8`).all(),
        lowStockProducts: db.prepare('SELECT id,name,sku,stock,min_stock AS minStock FROM products WHERE active=1 AND stock<=min_stock ORDER BY stock ASC LIMIT 6').all(),
        orderTrend: db.prepare(`SELECT date(created_at) day,COUNT(*) orders,COALESCE(SUM(total),0) sales FROM orders WHERE created_at>=datetime('now','-6 days') GROUP BY date(created_at) ORDER BY day`).all(),
    };
    res.json(data);
});
router.get('/admin/products', authorize('ADMIN', 'MANAGER', 'WAREHOUSE'), (req, res) => {
    const q = typeof req.query.q === 'string' ? `%${req.query.q}%` : '%';
    const items = db.prepare(`${adminProductSelect} WHERE (p.name LIKE ? OR p.sku LIKE ? OR p.brand LIKE ?) ORDER BY p.created_at DESC`).all(q, q, q).map((r) => camelAdminProduct(r as Record<string, unknown>));
    res.json({ items, total: items.length });
});
router.post('/admin/products', authorize('ADMIN', 'MANAGER'), (req, res) => {
    const input = productInput.parse(req.body);
    const id = newId();
    const category = input.categoryId ? db.prepare('SELECT id FROM categories WHERE id=?').get(input.categoryId) : null;
    if (input.categoryId && !category) {
        sendError(res, 400, 'CATEGORY_INVALID', 'دسته‌بندی انتخاب‌شده معتبر نیست.');
        return;
    }
    try {
        db.prepare(`INSERT INTO products (id,name,slug,sku,category_id,brand,product_type,short_description,description,specifications_json,price,compare_price,purchase_price,stock,min_stock,image,featured,active,wholesale_price,wholesale_min_order)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(id, input.name, input.slug, input.sku, input.categoryId || null, input.brand || null, input.productType, input.shortDescription || null, input.description || null, JSON.stringify(input.specifications || {}), input.price, input.comparePrice ?? null, input.purchasePrice || 0, input.stock, input.minStock ?? 2, input.image || null, input.featured ? 1 : 0, input.active === false ? 0 : 1, input.wholesalePrice ?? null, input.wholesaleMinOrder ?? 1);
        if (input.stock > 0)
            db.prepare(`INSERT INTO inventory_movements (id,product_id,movement_type,quantity,balance_after,note,actor_id) VALUES (?,?,'INITIAL',?,?,?,?)`).run(newId(), id, input.stock, input.stock, 'موجودی اولیه هنگام ساخت کالا', req.adminUser!.id);
        audit(req.adminUser!.id, 'PRODUCT_CREATED', 'product', id, { sku: input.sku });
        res.status(201).json({ id });
    }
    catch (e) {
        if (e instanceof Error && e.message.includes('UNIQUE'))
            sendError(res, 409, 'PRODUCT_DUPLICATE', 'شناسه کالا یا نشانی محصول تکراری است.');
        else
            throw e;
    }
});
router.patch('/admin/products/:id', authorize('ADMIN', 'MANAGER'), (req, res) => {
    const input = productInput.partial().parse(req.body);
    const id = idParam(req);
    const existing = db.prepare('SELECT id FROM products WHERE id=?').get(id);
    if (!existing) {
        sendError(res, 404, 'PRODUCT_NOT_FOUND', 'محصول پیدا نشد.');
        return;
    }
    const fields: Record<string, string> = { name: 'name', slug: 'slug', sku: 'sku', categoryId: 'category_id', brand: 'brand', productType: 'product_type', shortDescription: 'short_description', description: 'description', price: 'price', comparePrice: 'compare_price', purchasePrice: 'purchase_price', stock: 'stock', minStock: 'min_stock', image: 'image', featured: 'featured', active: 'active', wholesalePrice: 'wholesale_price', wholesaleMinOrder: 'wholesale_min_order' };
    const values: unknown[] = [];
    const sets: string[] = [];
    for (const [key, column] of Object.entries(fields))
        if (key in input) {
            sets.push(`${column}=?`);
            const value = (input as Record<string, unknown>)[key];
            values.push(key === 'featured' || key === 'active' ? (value ? 1 : 0) : key === 'categoryId' ? (value || null) : value ?? null);
        }
    if ('specifications' in input) {
        sets.push('specifications_json=?');
        values.push(JSON.stringify(input.specifications || {}));
    }
    if (!sets.length) {
        res.json({ ok: true });
        return;
    }
    sets.push('updated_at=CURRENT_TIMESTAMP');
    try {
        db.transaction(() => {
            const prior = db.prepare('SELECT stock FROM products WHERE id=?').get(id) as {
                stock: number;
            };
            db.prepare(`UPDATE products SET ${sets.join(',')} WHERE id=?`).run(...values, id);
            if (input.stock !== undefined && input.stock !== prior.stock) {
                const delta = input.stock - prior.stock;
                db.prepare(`INSERT INTO inventory_movements (id,product_id,movement_type,quantity,balance_after,note,actor_id) VALUES (?,?,'ADJUSTMENT',?,?,?,?)`).run(newId(), id, delta, input.stock, 'اصلاح موجودی از فرم ویرایش محصول', req.adminUser!.id);
            }
            audit(req.adminUser!.id, 'PRODUCT_UPDATED', 'product', id, Object.keys(input));
        })();
        res.json({ ok: true });
    }
    catch (e) {
        if (e instanceof Error && e.message.includes('UNIQUE'))
            sendError(res, 409, 'PRODUCT_DUPLICATE', 'شناسه یا نشانی محصول تکراری است.');
        else
            throw e;
    }
});
router.delete('/admin/products/:id', authorize('ADMIN'), (req, res) => {
    const id = idParam(req);
    const used = db.prepare('SELECT (SELECT COUNT(*) FROM order_items WHERE product_id=?)+(SELECT COUNT(*) FROM inventory_movements WHERE product_id=?) c').get(id, id) as {
        c: number;
    };
    if (used.c) {
        db.prepare('UPDATE products SET active=0,updated_at=CURRENT_TIMESTAMP WHERE id=?').run(id);
        res.json({ ok: true, archived: true });
        return;
    }
    db.prepare('DELETE FROM products WHERE id=?').run(id);
    audit(req.adminUser!.id, 'PRODUCT_DELETED', 'product', id);
    res.json({ ok: true, archived: false });
});
router.get('/admin/categories', authorize('ADMIN', 'MANAGER', 'WAREHOUSE'), (_req, res) => res.json({ items: db.prepare('SELECT id,name,slug,description,image,sort_order AS sortOrder,active FROM categories ORDER BY sort_order,id').all() }));
router.post('/admin/categories', authorize('ADMIN', 'MANAGER'), (req, res) => {
    const input = z.object({ name: z.string().trim().min(2).max(80), slug: z.string().trim().min(2).max(100).regex(/^[a-z0-9-]+$/), description: z.string().max(300).optional(), image: z.string().max(500).optional() }).parse(req.body);
    const id = newId();
    try {
        db.prepare('INSERT INTO categories (id,name,slug,description,image) VALUES (?,?,?,?,?)').run(id, input.name, input.slug, input.description || null, input.image || null);
        audit(req.adminUser!.id, 'CATEGORY_CREATED', 'category', id);
        res.status(201).json({ id });
    }
    catch (e) {
        if (e instanceof Error && e.message.includes('UNIQUE'))
            sendError(res, 409, 'CATEGORY_DUPLICATE', 'نامک دسته‌بندی تکراری است.');
        else
            throw e;
    }
});
router.patch('/admin/categories/:id/active', authorize('ADMIN', 'MANAGER'), (req, res) => {
    const active = z.object({ active: z.boolean() }).parse(req.body).active;
    const result = db.prepare('UPDATE categories SET active=?,updated_at=CURRENT_TIMESTAMP WHERE id=?').run(active ? 1 : 0, idParam(req));
    if (!result.changes) {
        sendError(res, 404, 'CATEGORY_NOT_FOUND', 'دسته‌بندی پیدا نشد.');
        return;
    }
    res.json({ ok: true });
});
router.get('/admin/orders', authorize('ADMIN', 'MANAGER', 'WAREHOUSE'), (req, res) => {
    const status = typeof req.query.status === 'string' ? req.query.status : null;
    const items = db.prepare(`SELECT id,order_no AS orderNo,customer_name AS customerName,customer_phone AS customerPhone,total,status,payment_method AS paymentMethod,payment_status AS paymentStatus,tracking_code AS trackingCode,created_at AS createdAt FROM orders WHERE (? IS NULL OR status=?) ORDER BY created_at DESC LIMIT 250`).all(status, status);
    res.json({ items });
});
router.get('/admin/orders/:id', authorize('ADMIN', 'MANAGER', 'WAREHOUSE'), (req, res) => {
    const order = db.prepare('SELECT * FROM orders WHERE id=?').get(idParam(req)) as Record<string, unknown> | undefined;
    if (!order) {
        sendError(res, 404, 'ORDER_NOT_FOUND', 'سفارش پیدا نشد.');
        return;
    }
    const items = db.prepare('SELECT product_name AS productName,sku,quantity,unit_price AS unitPrice,line_total AS lineTotal,image FROM order_items WHERE order_id=?').all(idParam(req));
    res.json({ order, items });
});
router.patch('/admin/orders/:id', authorize('ADMIN', 'MANAGER'), (req, res) => {
    const input = z.object({ status: z.enum(['PENDING', 'CONFIRMED', 'PROCESSING', 'SHIPPED', 'DELIVERED', 'CANCELED', 'RETURNED']).optional(), paymentStatus: z.enum(['UNPAID', 'PAID', 'REFUNDED', 'FAILED']).optional(), trackingCode: z.string().max(100).nullable().optional(), adminNote: z.string().max(1000).nullable().optional(), paymentMethodNote: z.string().max(30).optional() }).parse(req.body);
    const id = idParam(req);
    const current = db.prepare('SELECT id,status,customer_id AS customerId,payment_status AS paymentStatus,customer_name AS customerName,total,coupon_code AS couponCode FROM orders WHERE id=?').get(id) as {
        id: string;
        status: string;
        customerId: string | null;
        paymentStatus: string;
        customerName: string;
        total: number;
        couponCode: string | null;
    } | undefined;
    if (!current) {
        sendError(res, 404, 'ORDER_NOT_FOUND', 'سفارش پیدا نشد.');
        return;
    }
    // Central ledger: record confirmed retail payments and refunds immutably.
    if (input.paymentStatus === 'PAID' && current.paymentStatus !== 'PAID') {
        recordLedgerEntry({
            direction: 'INCOME',
            businessUnit: 'STORE',
            amount: current.total,
            method: input.paymentMethodNote === 'COD' ? 'CASH' : 'TRANSFER',
            sourceType: 'RETAIL_ORDER',
            sourceId: id,
            reference: `retail-order:${id}`,
            idempotencyKey: `retail-paid:${id}`,
            description: `دریافت وجه سفارش ${current.customerName}`,
            actorId: req.adminUser!.id,
            actorName: req.adminUser!.name,
        });
        if (current.customerId) {
            const account = db.prepare('SELECT id FROM customer_accounts WHERE customer_id=? LIMIT 1').get(current.customerId) as { id: string } | undefined;
            if (account) {
                awardLoyaltyPoints({
                    customerAccountId: account.id,
                    storeCustomerId: current.customerId,
                    paidAmount: current.total,
                    sourceType: 'RETAIL_ORDER',
                    sourceId: id,
                    description: 'امتیاز خرید فروشگاهی',
                });
                notify({
                    audience: 'CUSTOMER', customerAccountId: account.id, module: 'STORE', category: 'FINANCE',
                    title: 'پرداخت سفارش ثبت شد', body: 'پرداخت سفارش شما تأیید شد. در صورت شرایط، امتیاز وفاداری اعتبار گرفت.', link: '/shop/account',
                });
            }
        }
    }
    if (input.paymentStatus === 'REFUNDED' && current.paymentStatus !== 'REFUNDED') {
        recordLedgerEntry({
            direction: 'EXPENSE',
            businessUnit: 'STORE',
            amount: current.total,
            method: 'TRANSFER',
            sourceType: 'REFUND',
            sourceId: id,
            reference: `retail-refund:${id}`,
            idempotencyKey: `retail-refund:${id}`,
            description: `بازگشت وجه سفارش ${current.customerName}`,
            actorId: req.adminUser!.id,
            actorName: req.adminUser!.name,
        });
    }
    if (input.status && input.status !== current.status) {
        const transitions: Record<string, string[]> = {
            PENDING: ['CONFIRMED', 'CANCELED'],
            CONFIRMED: ['PROCESSING', 'CANCELED'],
            PROCESSING: ['SHIPPED', 'CANCELED'],
            SHIPPED: ['DELIVERED', 'CANCELED', 'RETURNED'],
            DELIVERED: ['RETURNED'],
            CANCELED: [],
            RETURNED: []
        };
        if (!transitions[current.status]?.includes(input.status)) {
            sendError(res, 409, 'ORDER_TRANSITION_INVALID', 'این تغییر وضعیت با مسیر فعلی سفارش سازگار نیست.');
            return;
        }
    }
    if (current.status === 'CANCELED' || current.status === 'RETURNED') {
        if (input.status && input.status !== current.status) {
            sendError(res, 409, 'ORDER_FINALIZED', 'وضعیت نهایی سفارش قابل تغییر نیست.');
            return;
        }
    }
    if (input.status === 'CANCELED' && current.status !== 'CANCELED') {
        if (current.status === 'DELIVERED') {
            sendError(res, 409, 'ORDER_ALREADY_DELIVERED', 'برای سفارش تحویل‌شده از روند مرجوعی استفاده کنید.');
            return;
        }
        db.transaction(() => {
            const lines = db.prepare('SELECT product_id AS productId,quantity FROM order_items WHERE order_id=? AND product_id IS NOT NULL').all(id) as Array<{
                productId: string;
                quantity: number;
            }>;
            for (const line of lines) {
                db.prepare('UPDATE products SET stock=stock+?,updated_at=CURRENT_TIMESTAMP WHERE id=?').run(line.quantity, line.productId);
                const bal = db.prepare('SELECT stock FROM products WHERE id=?').get(line.productId) as {
                    stock: number;
                };
                db.prepare(`INSERT INTO inventory_movements (id,product_id,movement_type,quantity,balance_after,note,actor_id,order_id) VALUES (?,?,'RETURN',?,?,?, ?,?)`).run(newId(), line.productId, line.quantity, bal.stock, 'بازگشت موجودی سفارش لغوشده', req.adminUser!.id, id);
            }
            db.prepare("UPDATE orders SET status='CANCELED',updated_at=CURRENT_TIMESTAMP WHERE id=?").run(id);
            if (current.couponCode)
                db.prepare('UPDATE coupons SET used_count=MAX(0,used_count-1),updated_at=CURRENT_TIMESTAMP WHERE code=? COLLATE NOCASE').run(current.couponCode);
        })();
    }
    if (input.status === 'RETURNED' && current.status !== 'RETURNED') {
        if (current.status !== 'DELIVERED' && current.status !== 'SHIPPED') {
            sendError(res, 409, 'ORDER_NOT_RETURNABLE', 'فقط سفارش ارسال‌شده یا تحویل‌شده قابل مرجوعی است.');
            return;
        }
        db.transaction(() => {
            const lines = db.prepare('SELECT product_id AS productId,quantity FROM order_items WHERE order_id=? AND product_id IS NOT NULL').all(id) as Array<{
                productId: string;
                quantity: number;
            }>;
            for (const line of lines) {
                db.prepare('UPDATE products SET stock=stock+?,updated_at=CURRENT_TIMESTAMP WHERE id=?').run(line.quantity, line.productId);
                const bal = db.prepare('SELECT stock FROM products WHERE id=?').get(line.productId) as {
                    stock: number;
                };
                db.prepare(`INSERT INTO inventory_movements (id,product_id,movement_type,quantity,balance_after,note,actor_id,order_id) VALUES (?,?,'RETURN',?,?,?, ?,?)`).run(newId(), line.productId, line.quantity, bal.stock, 'بازگشت موجودی کالای مرجوعی', req.adminUser!.id, id);
            }
            db.prepare("UPDATE orders SET status='RETURNED',updated_at=CURRENT_TIMESTAMP WHERE id=?").run(id);
            if (current.couponCode)
                db.prepare('UPDATE coupons SET used_count=MAX(0,used_count-1),updated_at=CURRENT_TIMESTAMP WHERE code=? COLLATE NOCASE').run(current.couponCode);
        });
    }
    const sets: string[] = [];
    const values: unknown[] = [];
    for (const [key, column] of [['status', 'status'], ['paymentStatus', 'payment_status'], ['trackingCode', 'tracking_code'], ['adminNote', 'admin_note']] as const) {
        if (key in input && !(key === 'status' && (input.status === 'CANCELED' || input.status === 'RETURNED'))) {
            sets.push(`${column}=?`);
            values.push(input[key] ?? null);
        }
    }
    if (sets.length) {
        sets.push('updated_at=CURRENT_TIMESTAMP');
        db.prepare(`UPDATE orders SET ${sets.join(',')} WHERE id=?`).run(...values, id);
    }
    audit(req.adminUser!.id, 'ORDER_UPDATED', 'order', id, input);
    res.json({ ok: true });
});
router.get('/admin/inventory', authorize('ADMIN', 'MANAGER', 'WAREHOUSE'), (_req, res) => {
    const products = db.prepare(`${productSelect} ORDER BY (p.stock<=p.min_stock) DESC,p.stock ASC,p.name`).all().map((r) => camelProduct(r as Record<string, unknown>));
    const movements = db.prepare(`SELECT m.id,m.movement_type AS movementType,m.quantity,m.balance_after AS balanceAfter,m.note,m.created_at AS createdAt,p.name AS productName,p.sku,u.name AS actorName,o.order_no AS orderNo FROM inventory_movements m JOIN products p ON p.id=m.product_id LEFT JOIN staff_users u ON u.id=m.actor_id LEFT JOIN orders o ON o.id=m.order_id ORDER BY m.created_at DESC LIMIT 60`).all();
    res.json({ products, movements });
});
router.post('/admin/inventory/adjust', authorize('ADMIN', 'MANAGER', 'WAREHOUSE'), (req, res) => {
    const input = z.object({ productId: z.string().min(1), quantity: z.number().int().min(-10000).max(10000).refine(v => v !== 0), note: z.string().trim().min(3).max(250) }).parse(req.body);
    const result = db.transaction(() => {
        const product = db.prepare('SELECT stock FROM products WHERE id=?').get(input.productId) as {
            stock: number;
        } | undefined;
        if (!product)
            throw new Error('محصول پیدا نشد.');
        const next = product.stock + input.quantity;
        if (next < 0)
            throw new Error('موجودی نمی‌تواند منفی شود.');
        db.prepare('UPDATE products SET stock=?,updated_at=CURRENT_TIMESTAMP WHERE id=?').run(next, input.productId);
        db.prepare(`INSERT INTO inventory_movements (id,product_id,movement_type,quantity,balance_after,note,actor_id) VALUES (?,?,'ADJUSTMENT',?,?,?,?)`).run(newId(), input.productId, input.quantity, next, input.note, req.adminUser!.id);
        return next;
    });
    try {
        const balance = result();
        audit(req.adminUser!.id, 'INVENTORY_ADJUSTED', 'product', input.productId, input);
        res.json({ balance });
    }
    catch (e) {
        sendError(res, 400, 'STOCK_ADJUSTMENT_FAILED', e instanceof Error ? e.message : 'اصلاح موجودی انجام نشد.');
    }
});
router.get('/admin/customers', authorize('ADMIN', 'MANAGER'), (_req, res) => {
    const items = db.prepare(`SELECT c.id,c.name,c.phone,c.email,c.created_at AS createdAt,COUNT(o.id) AS orderCount,COALESCE(SUM(CASE WHEN o.status<>'CANCELED' THEN o.total ELSE 0 END),0) AS totalSpend,MAX(o.created_at) AS lastOrderAt FROM customers c LEFT JOIN orders o ON o.customer_id=c.id GROUP BY c.id ORDER BY lastOrderAt DESC,c.created_at DESC LIMIT 500`).all();
    res.json({ items });
});
router.get('/admin/coupons', authorize('ADMIN', 'MANAGER'), (_req, res) => res.json({ items: db.prepare('SELECT id,code,discount_type AS discountType,discount_value AS discountValue,min_order AS minOrder,max_discount AS maxDiscount,usage_limit AS usageLimit,used_count AS usedCount,starts_at AS startsAt,expires_at AS expiresAt,active FROM coupons ORDER BY created_at DESC').all() }));
router.post('/admin/coupons', authorize('ADMIN', 'MANAGER'), (req, res) => {
    const input = couponInput.parse(req.body);
    const id = newId();
    try {
        db.prepare('INSERT INTO coupons (id,code,discount_type,discount_value,min_order,max_discount,usage_limit,starts_at,expires_at,active) VALUES (?,?,?,?,?,?,?,?,?,?)').run(id, input.code.toUpperCase(), input.discountType, input.discountValue, input.minOrder, input.maxDiscount ?? null, input.usageLimit ?? null, input.startsAt ?? null, input.expiresAt ?? null, input.active ? 1 : 0);
        audit(req.adminUser!.id, 'COUPON_CREATED', 'coupon', id);
        res.status(201).json({ id });
    }
    catch (e) {
        if (e instanceof Error && e.message.includes('UNIQUE'))
            sendError(res, 409, 'COUPON_DUPLICATE', 'این کد تخفیف قبلاً ثبت شده است.');
        else
            throw e;
    }
});
router.patch('/admin/coupons/:id/active', authorize('ADMIN', 'MANAGER'), (req, res) => {
    const active = z.object({ active: z.boolean() }).parse(req.body).active;
    const result = db.prepare('UPDATE coupons SET active=?,updated_at=CURRENT_TIMESTAMP WHERE id=?').run(active ? 1 : 0, idParam(req));
    if (!result.changes) {
        sendError(res, 404, 'COUPON_NOT_FOUND', 'کد تخفیف پیدا نشد.');
        return;
    }
    res.json({ ok: true });
});
router.get('/admin/reports', authorize('ADMIN', 'MANAGER'), (req, res) => {
    const from = typeof req.query.from === 'string' ? req.query.from : new Date(Date.now() - 29 * 86400000).toISOString().slice(0, 10);
    const to = typeof req.query.to === 'string' ? req.query.to : new Date().toISOString().slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to) || from > to) {
        sendError(res, 400, 'DATE_RANGE_INVALID', 'بازه تاریخ معتبر نیست.');
        return;
    }
    const summary = db.prepare(`SELECT COUNT(*) orderCount,COALESCE(SUM(total),0) grossSales,COALESCE(SUM(CASE WHEN payment_status='PAID' THEN total ELSE 0 END),0) received,COALESCE(SUM(discount),0) discounts FROM orders WHERE date(created_at) BETWEEN date(?) AND date(?) AND status<>'CANCELED'`).get(from, to);
    const byDay = db.prepare(`SELECT date(created_at) day,COUNT(*) orders,COALESCE(SUM(total),0) sales FROM orders WHERE date(created_at) BETWEEN date(?) AND date(?) AND status<>'CANCELED' GROUP BY date(created_at) ORDER BY day`).all(from, to);
    const bestSellers = db.prepare(`SELECT oi.product_name productName,SUM(oi.quantity) quantity,SUM(oi.line_total) sales FROM order_items oi JOIN orders o ON o.id=oi.order_id WHERE date(o.created_at) BETWEEN date(?) AND date(?) AND o.status<>'CANCELED' GROUP BY oi.product_name ORDER BY quantity DESC LIMIT 8`).all(from, to);
    res.json({ from, to, summary, byDay, bestSellers });
});
router.get('/admin/settings', authorize('ADMIN'), (_req, res) => res.json({ profile: getSetting('profile', {}), shipping: getSetting('shipping', {}), policies: getSetting('policies', {}) }));
router.put('/admin/settings', authorize('ADMIN'), (req, res) => {
    const input = z.object({ profile: z.object({ name: z.string().trim().min(2).max(100), logoUrl: z.string().trim().max(600).regex(/^$|^\/(?!\/)[^\s]+$|^https?:\/\/[^\s]+$/i).optional().default(''), phone: z.string().max(30), address: z.string().max(500), currency: z.literal('IRT'), description: z.string().max(500), aboutTitle: z.string().max(140).optional().default(''), aboutText: z.string().max(3000).optional().default(''), serviceYears: z.string().regex(/^$|^[0-9۰-۹]{1,3}$/).optional().default(''), workingHours: z.string().max(160).optional().default(''), instagramUrl: z.string().max(300).optional().default(''), telegramUrl: z.string().max(300).optional().default(''), whatsappUrl: z.string().max(300).optional().default(''), websiteUrl: z.string().max(300).optional().default('') }), shipping: z.object({ fee: z.number().int().min(0), freeThreshold: z.number().int().min(0), eta: z.string().max(80) }), policies: z.object({ returns: z.string().max(2000).optional().default(''), warranty: z.string().max(2000).optional().default(''), privacy: z.string().max(3000).optional().default(''), terms: z.string().max(3000).optional().default(''), faqs: z.array(z.object({ question: z.string().trim().min(3).max(180), answer: z.string().trim().min(3).max(1200) })).max(12).optional().default([]), bankAccount: z.string().max(60), bankOwner: z.string().max(100) }) }).parse(req.body);
    const save = db.prepare(`INSERT INTO store_settings (key,value_json,updated_at) VALUES (?,?,CURRENT_TIMESTAMP) ON CONFLICT(key) DO UPDATE SET value_json=excluded.value_json,updated_at=CURRENT_TIMESTAMP`);
    for (const [key, value] of Object.entries(input))
        save.run(key, JSON.stringify(value));
    audit(req.adminUser!.id, 'STORE_SETTINGS_UPDATED', 'settings', 'store');
    res.json({ ok: true });
});
router.get('/admin/staff', authorize('ADMIN'), (_req, res) => res.json({ items: db.prepare('SELECT id,name,email,role,active,created_at AS createdAt FROM staff_users ORDER BY created_at DESC').all() }));
router.post('/admin/staff', authorize('ADMIN'), async (req, res) => {
    const input = z.object({ name: z.string().trim().min(2).max(100), email: z.string().email(), password: z.string().min(12), role: z.enum(staffRoles) }).parse(req.body);
    if (db.prepare('SELECT id FROM staff_users WHERE email=? COLLATE NOCASE').get(input.email)) {
        sendError(res, 409, 'STAFF_EMAIL_EXISTS', 'این ایمیل قبلاً ثبت شده است.');
        return;
    }
    const hash = await bcrypt.hash(input.password, 12);
    const id = newId();
    db.prepare('INSERT INTO staff_users (id,name,email,password_hash,role) VALUES (?,?,?,?,?)').run(id, input.name, input.email.toLowerCase(), hash, input.role);
    audit(req.adminUser!.id, 'STAFF_CREATED', 'staff_user', id, { role: input.role });
    res.status(201).json({ id });
});
router.patch('/admin/staff/:id/active', authorize('ADMIN'), (req, res) => {
    const active = z.object({ active: z.boolean() }).parse(req.body).active;
    const id = idParam(req);
    if (id === req.adminUser!.id && !active) {
        sendError(res, 400, 'SELF_DISABLE', 'نمی‌توانید حساب خودتان را غیرفعال کنید.');
        return;
    }
    const result = db.prepare("UPDATE staff_users SET active=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND role<>'ADMIN'").run(active ? 1 : 0, id);
    if (!result.changes) {
        sendError(res, 404, 'STAFF_NOT_FOUND', 'کاربر پیدا نشد یا حساب مدیر اصلی است.');
        return;
    }
    res.json({ ok: true });
});
router.get('/admin/audit', authorize('ADMIN'), (_req, res) => res.json({ items: db.prepare('SELECT a.id,a.action,a.entity_type AS entityType,a.entity_id AS entityId,a.metadata_json AS metadata,a.created_at AS createdAt,u.name AS actorName FROM audit_logs a LEFT JOIN staff_users u ON u.id=a.actor_id ORDER BY a.created_at DESC LIMIT 150').all() }));

// Any unmatched path under /api/store-api must terminate here with a clean 404
// instead of falling through into the repair module's routers.
router.use((_req, res) => {
    res.status(404).json({ error: { code: 'NOT_FOUND', message: 'مسیر درخواست‌شده در این سرویس وجود ندارد.' } });
});
