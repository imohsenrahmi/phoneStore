/**
 * Unified platform core.
 *
 * Single source of truth for cross-module infrastructure that must be shared by
 * the Store (retail + wholesale), SIM Card and Repair modules:
 *   - platform audit log (no FK constraints so every module can write)
 *   - in-app notification center + honest outbound message outbox (SMS/WhatsApp)
 *   - unified customer identity links
 *   - wholesale applications / orders / transactional stock reservations
 *   - SIM card inventory, reservations and ownership-transfer workflow
 *   - central financial ledger (immutable entries + explicit reversals)
 *   - loyalty program (auditable, duplicate-award protected)
 *   - promotional banners and central shipments
 *
 * The tables live in the platform database (the store SQLite file) so that all
 * modules mounted in one process share exactly one connection and one ledger.
 */
import { db as platformDb, newId as platformNewId } from '../storeApp/server/db.js';
import { db as repairDb } from '../server/db.js';

export const coreDb = platformDb;
export const newCoreId = platformNewId;

function addColumnIfMissing(database: typeof platformDb, table: string, column: string, definition: string): void {
  const columns = database.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
  if (!columns.some((entry) => entry.name === column)) {
    database.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

function initSchema(): void {
  coreDb.exec(`
  CREATE TABLE IF NOT EXISTS platform_audit_logs (
    id TEXT PRIMARY KEY,
    actor_id TEXT,
    actor_type TEXT NOT NULL DEFAULT 'STAFF' CHECK(actor_type IN ('STAFF','CUSTOMER','SYSTEM')),
    actor_name TEXT,
    module TEXT NOT NULL DEFAULT 'PLATFORM' CHECK(module IN ('STORE','WHOLESALE','SIM','REPAIR','FINANCE','LOYALTY','PLATFORM')),
    action TEXT NOT NULL,
    entity_type TEXT NOT NULL,
    entity_id TEXT,
    metadata_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS idx_platform_audit_date ON platform_audit_logs(created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_platform_audit_entity ON platform_audit_logs(entity_type, entity_id, created_at DESC);

  CREATE TABLE IF NOT EXISTS app_notifications (
    id TEXT PRIMARY KEY,
    audience TEXT NOT NULL DEFAULT 'CUSTOMER' CHECK(audience IN ('CUSTOMER','STAFF')),
    customer_account_id TEXT,
    module TEXT NOT NULL DEFAULT 'STORE' CHECK(module IN ('STORE','WHOLESALE','SIM','REPAIR','FINANCE','ACCOUNT','PLATFORM')),
    category TEXT NOT NULL DEFAULT 'GENERAL',
    priority TEXT NOT NULL DEFAULT 'NORMAL' CHECK(priority IN ('CRITICAL','IMPORTANT','NORMAL')),
    title TEXT NOT NULL,
    body TEXT NOT NULL DEFAULT '',
    link TEXT,
    read_at TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS idx_app_notifications_customer ON app_notifications(audience, customer_account_id, created_at DESC);

  CREATE TABLE IF NOT EXISTS message_outbox (
    id TEXT PRIMARY KEY,
    channel TEXT NOT NULL DEFAULT 'SMS' CHECK(channel IN ('SMS','WHATSAPP')),
    recipient TEXT NOT NULL,
    template TEXT NOT NULL,
    body TEXT NOT NULL,
    module TEXT NOT NULL DEFAULT 'STORE',
    status TEXT NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING','SENT','FAILED','SKIPPED')),
    provider TEXT,
    error_message TEXT,
    related_notification_id TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    sent_at TEXT
  );
  CREATE INDEX IF NOT EXISTS idx_message_outbox_status ON message_outbox(status, created_at DESC);

  CREATE TABLE IF NOT EXISTS identity_links (
    id TEXT PRIMARY KEY,
    store_customer_id TEXT NOT NULL,
    repair_customer_id TEXT,
    normalized_phone TEXT NOT NULL,
    email TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE UNIQUE INDEX IF NOT EXISTS idx_identity_links_store ON identity_links(store_customer_id);
  CREATE UNIQUE INDEX IF NOT EXISTS idx_identity_links_repair ON identity_links(repair_customer_id) WHERE repair_customer_id IS NOT NULL;
  CREATE INDEX IF NOT EXISTS idx_identity_links_phone ON identity_links(normalized_phone);

  CREATE TABLE IF NOT EXISTS wholesale_applications (
    id TEXT PRIMARY KEY,
    customer_account_id TEXT NOT NULL,
    store_customer_id TEXT NOT NULL,
    business_name TEXT NOT NULL,
    business_type TEXT NOT NULL DEFAULT 'RETAIL',
    contact_name TEXT NOT NULL,
    phone TEXT NOT NULL,
    city TEXT,
    address TEXT,
    document_note TEXT,
    status TEXT NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING','UNDER_REVIEW','APPROVED','REJECTED','CANCELLED')),
    review_note TEXT,
    reviewed_by TEXT,
    reviewed_by_name TEXT,
    reviewed_at TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS idx_wholesale_applications_status ON wholesale_applications(status, created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_wholesale_applications_customer ON wholesale_applications(customer_account_id);

  CREATE TABLE IF NOT EXISTS wholesale_orders (
    id TEXT PRIMARY KEY,
    order_no TEXT NOT NULL UNIQUE,
    customer_account_id TEXT NOT NULL,
    store_customer_id TEXT NOT NULL,
    business_name TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'PENDING_REVIEW' CHECK(status IN (
      'DRAFT','PENDING_REVIEW','APPROVED','REJECTED','AWAITING_PAYMENT','PARTIALLY_PAID','PAID',
      'READY_FOR_DELIVERY','DELIVERED','COMPLETED','CANCELLED')),
    status_note TEXT,
    subtotal INTEGER NOT NULL DEFAULT 0 CHECK(subtotal >= 0),
    discount INTEGER NOT NULL DEFAULT 0 CHECK(discount >= 0),
    total INTEGER NOT NULL DEFAULT 0 CHECK(total >= 0),
    paid_amount INTEGER NOT NULL DEFAULT 0 CHECK(paid_amount >= 0),
    delivery_method TEXT NOT NULL DEFAULT 'PICKUP' CHECK(delivery_method IN ('PICKUP','SHIPPING')),
    shipping_address TEXT,
    customer_note TEXT,
    admin_note TEXT,
    reserved_at TEXT,
    completed_at TEXT,
    cancelled_at TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS idx_wholesale_orders_status ON wholesale_orders(status, created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_wholesale_orders_customer ON wholesale_orders(customer_account_id, created_at DESC);

  CREATE TABLE IF NOT EXISTS wholesale_order_items (
    id TEXT PRIMARY KEY,
    order_id TEXT NOT NULL REFERENCES wholesale_orders(id) ON DELETE CASCADE,
    product_id TEXT NOT NULL,
    product_name TEXT NOT NULL,
    sku TEXT NOT NULL,
    quantity INTEGER NOT NULL CHECK(quantity > 0),
    unit_price INTEGER NOT NULL CHECK(unit_price >= 0),
    line_total INTEGER NOT NULL CHECK(line_total >= 0)
  );
  CREATE INDEX IF NOT EXISTS idx_wholesale_order_items_order ON wholesale_order_items(order_id);

  CREATE TABLE IF NOT EXISTS wholesale_payments (
    id TEXT PRIMARY KEY,
    order_id TEXT NOT NULL REFERENCES wholesale_orders(id) ON DELETE RESTRICT,
    amount INTEGER NOT NULL CHECK(amount > 0),
    method TEXT NOT NULL CHECK(method IN ('ONLINE','IN_PERSON','BANK_TRANSFER')),
    reference TEXT,
    note TEXT,
    recorded_by TEXT,
    recorded_by_name TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS idx_wholesale_payments_order ON wholesale_payments(order_id);

  CREATE TABLE IF NOT EXISTS stock_reservations (
    id TEXT PRIMARY KEY,
    product_id TEXT NOT NULL,
    quantity INTEGER NOT NULL CHECK(quantity > 0),
    source_type TEXT NOT NULL DEFAULT 'WHOLESALE_ORDER',
    source_id TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK(status IN ('ACTIVE','RELEASED','CONSUMED')),
    reserved_by TEXT,
    reserved_by_name TEXT,
    reserved_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    released_at TEXT,
    released_by TEXT,
    released_by_name TEXT,
    note TEXT
  );
  CREATE UNIQUE INDEX IF NOT EXISTS idx_stock_reservations_active ON stock_reservations(source_type, source_id, product_id) WHERE status='ACTIVE';
  CREATE INDEX IF NOT EXISTS idx_stock_reservations_product ON stock_reservations(product_id, status);

  CREATE TABLE IF NOT EXISTS sim_cards (
    id TEXT PRIMARY KEY,
    number TEXT NOT NULL UNIQUE,
    operator TEXT NOT NULL CHECK(operator IN ('MCI','IRANCELL','RIGHTTEL','OTHER')),
    category TEXT NOT NULL DEFAULT 'NORMAL' CHECK(category IN ('NORMAL','GOLDEN','SPECIAL','PREMIUM','CHEAP')),
    price INTEGER NOT NULL CHECK(price >= 0),
    status TEXT NOT NULL DEFAULT 'AVAILABLE' CHECK(status IN ('AVAILABLE','RESERVED','SOLD','INACTIVE','UNAVAILABLE')),
    note TEXT,
    active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS idx_sim_cards_status ON sim_cards(active, status, price);
  CREATE TABLE IF NOT EXISTS sim_reservations (
    id TEXT PRIMARY KEY,
    card_id TEXT NOT NULL REFERENCES sim_cards(id) ON DELETE RESTRICT,
    customer_account_id TEXT NOT NULL,
    store_customer_id TEXT NOT NULL,
    customer_name TEXT NOT NULL,
    customer_phone TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK(status IN ('ACTIVE','EXPIRED','CANCELLED','CONVERTED')),
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE UNIQUE INDEX IF NOT EXISTS idx_sim_reservations_active_card ON sim_reservations(card_id) WHERE status='ACTIVE';
  CREATE INDEX IF NOT EXISTS idx_sim_reservations_customer ON sim_reservations(customer_account_id, created_at DESC);
  CREATE TABLE IF NOT EXISTS sim_transfer_requests (
    id TEXT PRIMARY KEY,
    reference_no TEXT NOT NULL UNIQUE,
    card_id TEXT REFERENCES sim_cards(id) ON DELETE SET NULL,
    customer_account_id TEXT,
    requester_name TEXT NOT NULL,
    requester_phone TEXT NOT NULL,
    request_type TEXT NOT NULL DEFAULT 'PURCHASE' CHECK(request_type IN ('PURCHASE','TRANSFER')),
    receiver_name TEXT,
    receiver_national_id TEXT,
    status TEXT NOT NULL DEFAULT 'SUBMITTED' CHECK(status IN (
      'SUBMITTED','UNDER_REVIEW','AWAITING_OFFICE_VISIT','DOCUMENTS_REQUIRED','READY_FOR_IN_PERSON',
      'COMPLETED_IN_OFFICE','REJECTED','CANCELLED')),
    note TEXT,
    admin_note TEXT,
    reservation_id TEXT,
    finalized_by TEXT,
    finalized_by_name TEXT,
    finalized_at TEXT,
    finalized_evidence TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS idx_sim_transfers_status ON sim_transfer_requests(status, created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_sim_transfers_phone ON sim_transfer_requests(requester_phone);

  CREATE TABLE IF NOT EXISTS finance_accounts (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    kind TEXT NOT NULL DEFAULT 'CASH_BOX' CHECK(kind IN ('CASH_BOX','BANK','ONLINE_GATEWAY')),
    currency TEXT NOT NULL DEFAULT 'IRT',
    active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS finance_transactions (
    id TEXT PRIMARY KEY,
    account_id TEXT REFERENCES finance_accounts(id) ON DELETE SET NULL,
    direction TEXT NOT NULL CHECK(direction IN ('INCOME','EXPENSE','REVERSAL')),
    business_unit TEXT NOT NULL CHECK(business_unit IN ('STORE','WHOLESALE','SIM','REPAIR','GENERAL')),
    amount INTEGER NOT NULL CHECK(amount > 0),
    method TEXT NOT NULL DEFAULT 'CASH' CHECK(method IN ('CASH','CARD','TRANSFER','ONLINE','OTHER')),
    source_type TEXT NOT NULL,
    source_id TEXT,
    reference TEXT,
    idempotency_key TEXT UNIQUE,
    description TEXT NOT NULL DEFAULT '',
    actor_id TEXT,
    actor_name TEXT,
    related_transaction_id TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS idx_finance_tx_unit ON finance_transactions(business_unit, created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_finance_tx_source ON finance_transactions(source_type, source_id);

  CREATE TABLE IF NOT EXISTS loyalty_accounts (
    customer_account_id TEXT PRIMARY KEY,
    store_customer_id TEXT NOT NULL,
    points INTEGER NOT NULL DEFAULT 0 CHECK(points >= 0),
    lifetime_earned INTEGER NOT NULL DEFAULT 0 CHECK(lifetime_earned >= 0),
    tier TEXT NOT NULL DEFAULT 'BRONZE' CHECK(tier IN ('BRONZE','SILVER','GOLD')),
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS loyalty_transactions (
    id TEXT PRIMARY KEY,
    customer_account_id TEXT NOT NULL,
    kind TEXT NOT NULL CHECK(kind IN ('EARN','REDEEM','ADJUST')),
    points INTEGER NOT NULL CHECK(points > 0),
    direction INTEGER NOT NULL CHECK(direction IN (1,-1)),
    balance_after INTEGER NOT NULL CHECK(balance_after >= 0),
    source_type TEXT,
    source_id TEXT,
    description TEXT NOT NULL DEFAULT '',
    actor_id TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE UNIQUE INDEX IF NOT EXISTS idx_loyalty_unique_source ON loyalty_transactions(source_type, source_id) WHERE kind='EARN' AND source_type IS NOT NULL;
  CREATE INDEX IF NOT EXISTS idx_loyalty_tx_customer ON loyalty_transactions(customer_account_id, created_at DESC);

  CREATE TABLE IF NOT EXISTS banners (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    description TEXT,
    image TEXT,
    cta_label TEXT,
    cta_link TEXT,
    sort_order INTEGER NOT NULL DEFAULT 0,
    starts_at TEXT,
    ends_at TEXT,
    active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS shipments (
    id TEXT PRIMARY KEY,
    tracking_code TEXT NOT NULL UNIQUE,
    source_type TEXT NOT NULL CHECK(source_type IN ('RETAIL_ORDER','WHOLESALE_ORDER','REPAIR_DELIVERY')),
    source_id TEXT NOT NULL,
    method TEXT NOT NULL DEFAULT 'COURIER' CHECK(method IN ('COURIER','POST','PICKUP','OWN_FLEET')),
    status TEXT NOT NULL DEFAULT 'PREPARING' CHECK(status IN ('PREPARING','DISPATCHED','IN_TRANSIT','DELIVERED','FAILED','RETURNED','CANCELLED')),
    recipient_name TEXT NOT NULL,
    recipient_phone TEXT NOT NULL,
    address TEXT,
    note TEXT,
    dispatched_at TEXT,
    delivered_at TEXT,
    created_by TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS idx_shipments_source ON shipments(source_type, source_id);
  CREATE INDEX IF NOT EXISTS idx_shipments_status ON shipments(status, updated_at DESC);
  `);

  // Wholesale pricing columns on the shared store product catalogue.
  addColumnIfMissing(coreDb, 'products', 'wholesale_price', 'INTEGER');
  addColumnIfMissing(coreDb, 'products', 'wholesale_min_order', 'INTEGER NOT NULL DEFAULT 1');
  addColumnIfMissing(coreDb, 'products', 'reserved_stock', 'INTEGER NOT NULL DEFAULT 0');

  // Commercial partner privilege lives on the unified customer record.
  addColumnIfMissing(coreDb, 'customers', 'wholesale_status', "TEXT NOT NULL DEFAULT 'NONE' CHECK(wholesale_status IN ('NONE','PENDING','APPROVED','REJECTED'))");
  addColumnIfMissing(coreDb, 'customers', 'wholesale_business_name', 'TEXT');

  // Repair quotation approval trail (repair database tickets table).
  const repairColumns = repairDb.prepare('PRAGMA table_info(tickets)').all() as Array<{ name: string }>;
  if (repairColumns.length > 0) {
    for (const [column, definition] of [
      ['quote_status', "TEXT NOT NULL DEFAULT 'NONE'"],
      ['quoted_amount', 'INTEGER'],
      ['quote_note', 'TEXT'],
      ['quote_sent_at', 'TEXT'],
      ['approved_amount', 'INTEGER'],
      ['approved_at', 'TEXT'],
      ['approved_method', 'TEXT'],
      ['approval_note', 'TEXT'],
    ] as const) {
      if (!repairColumns.some((entry) => entry.name === column)) {
        repairDb.exec(`ALTER TABLE tickets ADD COLUMN ${column} ${definition}`);
      }
    }
  }

  // Extend staff role model so each business module can have dedicated managers.
  ensureExtendedStaffRoles();

  // Default finance accounts so the ledger is usable from the first run.
  const accountsCount = (coreDb.prepare('SELECT COUNT(*) AS c FROM finance_accounts').get() as { c: number }).c;
  if (accountsCount === 0) {
    const insert = coreDb.prepare('INSERT INTO finance_accounts (id, name, kind) VALUES (?, ?, ?)');
    const tx = coreDb.transaction(() => {
      insert.run(platformNewId(), 'صندوق فروشگاه', 'CASH_BOX');
      insert.run(platformNewId(), 'حساب بانکی اصلی', 'BANK');
      insert.run(platformNewId(), 'درگاه پرداخت آنلاین', 'ONLINE_GATEWAY');
    });
    tx();
  }

  // Loyalty rule defaults (documented and editable through admin settings API).
  const insertSetting = coreDb.prepare('INSERT OR IGNORE INTO store_settings (key,value_json) VALUES (?,?)');
  insertSetting.run('loyalty', JSON.stringify({
    earnStep: 100000,
    redeemPointValue: 20000,
    minimumRedeemPoints: 1,
    enabled: true,
  }));
}

/** Extend the staff role CHECK constraint on databases created before the
 * SIM/wholesale managers existed. Fresh databases already get the full set. */
function ensureExtendedStaffRoles(): void {
  const master = coreDb.prepare(`SELECT sql FROM sqlite_master WHERE type='table' AND name='staff_users'`).get() as { sql: string } | undefined;
  if (!master) return;
  if (master.sql.includes('SIM_MANAGER')) return;
  const rebuild = coreDb.transaction(() => {
    coreDb.exec(`
      PRAGMA foreign_keys=OFF;
      CREATE TABLE staff_users_migrated (
        id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE COLLATE NOCASE,
        password_hash TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN ('ADMIN','MANAGER','WAREHOUSE','SIM_MANAGER','WHOLESALE_MANAGER','ACCOUNTANT','SUPPORT')),
        active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)), created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
      INSERT INTO staff_users_migrated (id,name,email,password_hash,role,active,created_at,updated_at)
        SELECT id,name,email,password_hash,role,active,created_at,updated_at FROM staff_users;
      DROP TABLE staff_users;
      ALTER TABLE staff_users_migrated RENAME TO staff_users;
      PRAGMA foreign_keys=ON;
    `);
  });
  rebuild();
}

export function platformAudit(
  actorId: string | null,
  action: string,
  entityType: string,
  entityId: string | null,
  metadata: unknown = {},
  options: { module?: string; actorType?: 'STAFF' | 'CUSTOMER' | 'SYSTEM'; actorName?: string } = {},
): void {
  coreDb.prepare(`INSERT INTO platform_audit_logs (id, actor_id, actor_type, actor_name, module, action, entity_type, entity_id, metadata_json)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .run(platformNewId(), actorId, options.actorType ?? 'STAFF', options.actorName ?? null,
      options.module ?? 'PLATFORM', action, entityType, entityId, JSON.stringify(metadata ?? {}));
}

initSchema();
