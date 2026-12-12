import Database from 'better-sqlite3';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
export const databasePath = path.resolve(process.env.STORE_DATABASE_PATH ?? './data/afshar-store.sqlite');
mkdirSync(path.dirname(databasePath), { recursive: true });
export const db = new Database(databasePath);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');
db.pragma('busy_timeout = 5000');
db.exec(`
CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY, applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS sessions (sid TEXT PRIMARY KEY, sess TEXT NOT NULL, expires_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS idx_sessions_expiry ON sessions(expires_at);
CREATE TABLE IF NOT EXISTS staff_users (
 id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE COLLATE NOCASE,
 password_hash TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN ('ADMIN','MANAGER','WAREHOUSE','SIM_MANAGER','WHOLESALE_MANAGER','ACCOUNTANT','SUPPORT')),
 active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)), created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS customers (
 id TEXT PRIMARY KEY, name TEXT NOT NULL, phone TEXT NOT NULL, normalized_phone TEXT NOT NULL UNIQUE,
 email TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_store_customers_name ON customers(name COLLATE NOCASE);
CREATE TABLE IF NOT EXISTS customer_accounts (id TEXT PRIMARY KEY, customer_id TEXT NOT NULL UNIQUE REFERENCES customers(id) ON DELETE CASCADE, email TEXT NOT NULL UNIQUE COLLATE NOCASE, password_hash TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)), created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS categories (
 id TEXT PRIMARY KEY, name TEXT NOT NULL, slug TEXT NOT NULL UNIQUE, description TEXT,
 image TEXT, sort_order INTEGER NOT NULL DEFAULT 0, active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS products (
 id TEXT PRIMARY KEY, name TEXT NOT NULL, slug TEXT NOT NULL UNIQUE, sku TEXT NOT NULL UNIQUE COLLATE NOCASE,
 category_id TEXT REFERENCES categories(id) ON DELETE SET NULL, brand TEXT, product_type TEXT NOT NULL CHECK(product_type IN ('PHONE','ACCESSORY')),
 short_description TEXT, description TEXT, specifications_json TEXT NOT NULL DEFAULT '{}',
 price INTEGER NOT NULL CHECK(price >= 0), compare_price INTEGER CHECK(compare_price IS NULL OR compare_price >= 0),
 purchase_price INTEGER NOT NULL DEFAULT 0 CHECK(purchase_price >= 0), stock INTEGER NOT NULL DEFAULT 0 CHECK(stock >= 0),
 min_stock INTEGER NOT NULL DEFAULT 2 CHECK(min_stock >= 0), image TEXT, gallery_json TEXT NOT NULL DEFAULT '[]',
 featured INTEGER NOT NULL DEFAULT 0 CHECK(featured IN (0,1)), active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_store_products_active ON products(active, featured, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_store_products_category ON products(category_id, active);
CREATE TABLE IF NOT EXISTS coupons (
 id TEXT PRIMARY KEY, code TEXT NOT NULL UNIQUE COLLATE NOCASE,
 discount_type TEXT NOT NULL CHECK(discount_type IN ('PERCENT','AMOUNT')), discount_value INTEGER NOT NULL CHECK(discount_value > 0),
 min_order INTEGER NOT NULL DEFAULT 0 CHECK(min_order >= 0), max_discount INTEGER,
 usage_limit INTEGER, used_count INTEGER NOT NULL DEFAULT 0 CHECK(used_count >= 0),
 starts_at TEXT, expires_at TEXT, active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS orders (
 id TEXT PRIMARY KEY, order_no TEXT NOT NULL UNIQUE,
 customer_id TEXT REFERENCES customers(id) ON DELETE SET NULL,
 customer_name TEXT NOT NULL, customer_phone TEXT NOT NULL, customer_email TEXT,
 status TEXT NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING','CONFIRMED','PROCESSING','SHIPPED','DELIVERED','CANCELED','RETURNED')),
 payment_method TEXT NOT NULL CHECK(payment_method IN ('COD','BANK_TRANSFER')),
 payment_status TEXT NOT NULL DEFAULT 'UNPAID' CHECK(payment_status IN ('UNPAID','PAID','REFUNDED','FAILED')),
 subtotal INTEGER NOT NULL CHECK(subtotal >= 0), discount INTEGER NOT NULL DEFAULT 0 CHECK(discount >= 0),
 shipping_fee INTEGER NOT NULL DEFAULT 0 CHECK(shipping_fee >= 0), tax_amount INTEGER NOT NULL DEFAULT 0 CHECK(tax_amount >= 0),
 total INTEGER NOT NULL CHECK(total >= 0), coupon_code TEXT,
 province TEXT NOT NULL, city TEXT NOT NULL, address TEXT NOT NULL, postal_code TEXT NOT NULL,
 tracking_code TEXT, customer_note TEXT, admin_note TEXT,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_store_orders_status ON orders(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_store_orders_phone ON orders(customer_phone, order_no);
CREATE TABLE IF NOT EXISTS order_items (
 id TEXT PRIMARY KEY, order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
 product_id TEXT REFERENCES products(id) ON DELETE SET NULL,
 product_name TEXT NOT NULL, sku TEXT NOT NULL, image TEXT, quantity INTEGER NOT NULL CHECK(quantity > 0),
 unit_price INTEGER NOT NULL CHECK(unit_price >= 0), line_total INTEGER NOT NULL CHECK(line_total >= 0)
);
CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items(order_id);
CREATE TABLE IF NOT EXISTS inventory_movements (
 id TEXT PRIMARY KEY, product_id TEXT NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
 movement_type TEXT NOT NULL CHECK(movement_type IN ('INITIAL','SALE','RESTOCK','ADJUSTMENT','RETURN')),
 quantity INTEGER NOT NULL, balance_after INTEGER NOT NULL CHECK(balance_after >= 0), note TEXT,
 actor_id TEXT REFERENCES staff_users(id) ON DELETE SET NULL, order_id TEXT REFERENCES orders(id) ON DELETE SET NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_store_inventory_product ON inventory_movements(product_id, created_at DESC);
CREATE TABLE IF NOT EXISTS store_settings (key TEXT PRIMARY KEY, value_json TEXT NOT NULL, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS audit_logs (
 id TEXT PRIMARY KEY, actor_id TEXT REFERENCES staff_users(id) ON DELETE SET NULL,
 action TEXT NOT NULL, entity_type TEXT NOT NULL, entity_id TEXT, metadata_json TEXT NOT NULL DEFAULT '{}',
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_store_audit_date ON audit_logs(created_at DESC);
`);
// Catalogue categories and products are created by the business owner; no demo records are seeded.
db.prepare("DELETE FROM categories WHERE id IN ('seed-phones','seed-audio','seed-protection','seed-charging')").run();
// Product records are intentionally not seeded. The catalog must be populated
// with verified business inventory and prices by an authorized administrator.
const defaults: Record<string, unknown> = {
    profile: { name: process.env.STORE_NAME || '', logoUrl: '', phone: process.env.STORE_PHONE || '', address: process.env.STORE_ADDRESS || '', currency: process.env.STORE_CURRENCY || 'IRT', description: '', aboutTitle: '', aboutText: '', serviceYears: '', workingHours: '', instagramUrl: '', telegramUrl: '', whatsappUrl: '', websiteUrl: '' },
    shipping: { fee: Number(process.env.SHIPPING_FEE || 0), freeThreshold: Number(process.env.FREE_SHIPPING_THRESHOLD || 0), eta: '' },
    policies: { returns: '', warranty: '', privacy: '', terms: '', faqs: [], bankAccount: '', bankOwner: '' },
};
const insertSetting = db.prepare('INSERT OR IGNORE INTO store_settings (key,value_json) VALUES (?,?)');
for (const [key, value] of Object.entries(defaults))
    insertSetting.run(key, JSON.stringify(value));
// Remove only the previous bundled demo identity; preserve owner-entered settings.
const storedProfile = db.prepare("SELECT value_json FROM store_settings WHERE key='profile'").get() as { value_json: string } | undefined;
if (storedProfile) {
    try {
        const parsed = JSON.parse(storedProfile.value_json) as Record<string, unknown>;
        const legacyNames = ['فروشگاه موبایل افشار', 'لرستان موبایل افشار', 'تعمیرات موبایل افشار'];
        const oldAboutTitle = String(parsed.aboutTitle ?? '');
        const oldAboutText = String(parsed.aboutText ?? '');
        const hasBundledIdentity = legacyNames.includes(String(parsed.name ?? '').trim());
        const hasBundledStory = /۳۰\s*سال همراهی|30\s*سال همراهی|فروشگاه افشار موبایل/.test(`${oldAboutTitle} ${oldAboutText}`);
        if (hasBundledIdentity || hasBundledStory) {
            // Old demo profile values are not real business data. Clear the entire
            // sample identity/story so the owner must enter verified information.
            parsed.name = '';
            parsed.description = '';
            parsed.aboutTitle = '';
            parsed.aboutText = '';
            parsed.serviceYears = '';
            db.prepare("UPDATE store_settings SET value_json=?,updated_at=CURRENT_TIMESTAMP WHERE key='profile'").run(JSON.stringify(parsed));
        }
    } catch { /* malformed legacy settings are handled by the settings editor */ }
}

export const newId = () => randomUUID();
export function audit(actorId: string | null, action: string, entityType: string, entityId: string | null, metadata: unknown = {}): void {
    db.prepare('INSERT INTO audit_logs (id,actor_id,action,entity_type,entity_id,metadata_json) VALUES (?,?,?,?,?,?)')
        .run(newId(), actorId, action, entityType, entityId, JSON.stringify(metadata));
}
export function getSetting<T>(key: string, fallback: T): T {
    const row = db.prepare('SELECT value_json FROM store_settings WHERE key=?').get(key) as {
        value_json: string;
    } | undefined;
    if (!row)
        return fallback;
    try {
        return JSON.parse(row.value_json) as T;
    }
    catch {
        return fallback;
    }
}

