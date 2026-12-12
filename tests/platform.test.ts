/**
 * Platform integration tests for the non-negotiable business rules:
 * unified identity, wholesale price protection, manager-approved stock
 * reservation, SIM reservation conflicts and in-person transfer, the repair
 * quotation approval gate, repair parts inventory separation, the central
 * financial ledger, loyalty award idempotency and central RBAC.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import { randomUUID } from 'node:crypto';
import { rm } from 'node:fs/promises';
import path from 'node:path';

const databasePath = path.resolve('./data/afshar-platform.sqlite');
const storeDatabasePath = path.resolve('./data/afshar-platform-store.sqlite');

let app!: (typeof import('../src/server/app.js'))['app'];
let repairDb!: (typeof import('../src/server/db.js'))['db'];
let storeDb!: (typeof import('../src/storeApp/server/db.js'))['db'];
let closeRepairDatabase!: () => void;

async function csrf(client: request.Agent, base = '/api/store-api'): Promise<string> {
  const response = await client.get(`${base}/auth/csrf`).expect(200);
  return response.body.csrfToken as string;
}

async function createStaff(role: string, email: string): Promise<void> {
  const hash = await bcrypt.hash('Staff-Test-Password-26', 4);
  storeDb.prepare(`INSERT INTO staff_users (id,name,email,password_hash,role,active) VALUES (?,?,?,?,?,1)`)
    .run(randomUUID(), `مدیر ${role}`, email, hash, role);
}

beforeAll(async () => {
  process.env.NODE_ENV = 'test';
  process.env.DATABASE_PATH = databasePath;
  process.env.STORE_DATABASE_PATH = storeDatabasePath;
  process.env.APP_ORIGIN = '';
  const server = await import('../src/server/app.js');
  app = server.app;
  adminClient = request.agent(app);
  simManagerClient = request.agent(app);
  warehouseClient = request.agent(app);
  accountantClient = request.agent(app);
  customerA = request.agent(app);
  customerB = request.agent(app);
  guest = request.agent(app);
  const repair = await import('../src/server/db.js');
  repairDb = repair.db;
  closeRepairDatabase = repair.closeDatabase;
  storeDb = (await import('../src/storeApp/server/db.js')).db;

  await createStaff('ADMIN', 'platform-admin@test.local');
  await createStaff('SIM_MANAGER', 'sim-manager@test.local');
  await createStaff('WAREHOUSE', 'warehouse@test.local');
  await createStaff('ACCOUNTANT', 'accountant@test.local');

  // Wholesale-enabled product with a fixed wholesale price.
  storeDb.prepare(`INSERT INTO products (id,name,slug,sku,price,stock,min_stock,product_type,wholesale_price,wholesale_min_order,active)
    VALUES (?,?,?,?,?,?,?,?,?,?,1)`)
    .run(randomUUID(), 'هدفون عمده', 'bulk-headphones', 'WS-TEST-1', 1000000, 10, 1, 'ACCESSORY', 700000, 2);
  storeDb.prepare(`INSERT INTO products (id,name,slug,sku,price,stock,min_stock,product_type,wholesale_price,wholesale_min_order,active)
    VALUES (?,?,?,?,?,?,?,?,?,?,1)`)
    .run(randomUUID(), 'قاب عمده', 'bulk-case', 'WS-TEST-2', 300000, 5, 1, 'ACCESSORY', 200000, 3);

  // SIM inventory seed.
  const insertSim = storeDb.prepare(`INSERT INTO sim_cards (id, number, operator, category, price) VALUES (?, ?, 'MCI', ?, ?)`);
  insertSim.run(randomUUID(), '09121112233', 'NORMAL', 800000);
  insertSim.run(randomUUID(), '09129998877', 'GOLDEN', 6500000);
  const rows = storeDb.prepare(`SELECT id, number FROM sim_cards ORDER BY price`).all() as Array<{ id: string; number: string }>;
  simCheap = rows[0]!;
  simGolden = rows[rows.length - 1]!;
});

let simCheap!: { id: string; number: string };
let simGolden!: { id: string; number: string };

afterAll(async () => {
  closeRepairDatabase?.();
  await Promise.all([
    rm(databasePath, { force: true }), rm(`${databasePath}-wal`, { force: true }), rm(`${databasePath}-shm`, { force: true }),
    rm(storeDatabasePath, { force: true }), rm(`${storeDatabasePath}-wal`, { force: true }), rm(`${storeDatabasePath}-shm`, { force: true }),
  ]);
});

// Shared clients (created after the app import in beforeAll) ------------------
let adminClient!: request.Agent;
let simManagerClient!: request.Agent;
let warehouseClient!: request.Agent;
let accountantClient!: request.Agent;
let customerA!: request.Agent;
let customerB!: request.Agent;
let guest!: request.Agent;

let adminCsrf = '';
let simCsrf = '';
let warehouseCsrf = '';
let accountantCsrf = '';
let customerACsrf = '';
let customerBCsrf = '';
let guestCsrf = '';

const EMAIL_A = 'customer-a@test.local';
const EMAIL_B = 'customer-b@test.local';
const PASSWORD = 'A-Strong-Test-Password-26';

beforeAll(async () => {
  adminCsrf = await csrf(adminClient);
  await adminClient.post('/api/store-api/auth/login').set('x-csrf-token', adminCsrf)
    .send({ email: 'platform-admin@test.local', password: 'Staff-Test-Password-26' }).expect(200);
  adminCsrf = await csrf(adminClient);

  simCsrf = await csrf(simManagerClient);
  await simManagerClient.post('/api/store-api/auth/login').set('x-csrf-token', simCsrf)
    .send({ email: 'sim-manager@test.local', password: 'Staff-Test-Password-26' }).expect(200);
  simCsrf = await csrf(simManagerClient);

  warehouseCsrf = await csrf(warehouseClient);
  await warehouseClient.post('/api/store-api/auth/login').set('x-csrf-token', warehouseCsrf)
    .send({ email: 'warehouse@test.local', password: 'Staff-Test-Password-26' }).expect(200);
  warehouseCsrf = await csrf(warehouseClient);

  accountantCsrf = await csrf(accountantClient);
  await accountantClient.post('/api/store-api/auth/login').set('x-csrf-token', accountantCsrf)
    .send({ email: 'accountant@test.local', password: 'Staff-Test-Password-26' }).expect(200);
  accountantCsrf = await csrf(accountantClient);

  guestCsrf = await csrf(guest);

  const regACsrf = await csrf(customerA);
  const regA = await customerA.post('/api/store-api/customer-auth/register').set('x-csrf-token', regACsrf)
    .send({ name: 'مشتری الف', phone: '09121000001', email: EMAIL_A, password: PASSWORD }).expect(201);
  customerACsrf = regA.body.csrfToken as string;

  const regBCsrf = await csrf(customerB);
  const regB = await customerB.post('/api/store-api/customer-auth/register').set('x-csrf-token', regBCsrf)
    .send({ name: 'مشتری ب', phone: '09121000002', email: EMAIL_B, password: PASSWORD }).expect(201);
  customerBCsrf = regB.body.csrfToken as string;
});

// ---------------------------------------------------------------------------
describe('unified customer identity', () => {
  it('lets the same account log into the repair module without re-registering', async () => {
    const repairClient = request.agent(app);
    const token = await csrf(repairClient, '/api');
    const login = await repairClient.post('/api/customer-auth/login').set('x-csrf-token', token)
      .send({ email: EMAIL_A, password: PASSWORD }).expect(200);
    expect(login.body.customer.email).toBe(EMAIL_A);
    const me = await repairClient.get('/api/customer-auth/me').expect(200);
    expect(me.body.customer.name).toBe('مشتری الف');
  });

  it('rejects a wrong password on both modules', async () => {
    const repairClient = request.agent(app);
    const token = await csrf(repairClient, '/api');
    await repairClient.post('/api/customer-auth/login').set('x-csrf-token', token)
      .send({ email: EMAIL_A, password: 'wrong-password' }).expect(401);
  });
});

// ---------------------------------------------------------------------------
describe('live storefront catalogue', () => {
  it('publishes an active product created by an administrator to both public catalogue APIs', async () => {
    const sku = `LIVE-${randomUUID().slice(0, 8).toUpperCase()}`;
    const slug = `live-product-${randomUUID().slice(0, 8)}`;
    const token = await csrf(adminClient);
    const created = await adminClient.post('/api/store-api/admin/products')
      .set('x-csrf-token', token)
      .send({
        name: 'محصول آزمایش انتشار', slug, sku, productType: 'ACCESSORY',
        price: 245000, stock: 7, minStock: 1, active: true, featured: false,
      })
      .expect(201);

    const listed = await request(app).get('/api/store-api/store/products?q=محصول آزمایش انتشار').expect(200);
    expect(listed.body.items.some((item: { id: string }) => item.id === created.body.id)).toBe(true);

    const bootstrap = await request(app).get('/api/store-api/store/bootstrap').expect(200);
    expect(bootstrap.body.featured.some((item: { id: string }) => item.id === created.body.id)).toBe(true);
  });
});

// ---------------------------------------------------------------------------
describe('wholesale price protection', () => {
  it('hides wholesale prices from guests (direct API access included)', async () => {
    const response = await guest.get('/api/store-api/wholesale/products').expect(200);
    expect(response.body.pricingVisible).toBe(false);
    for (const item of response.body.items as Array<Record<string, unknown>>) {
      expect(item.wholesalePrice ?? null).toBeNull();
      expect(JSON.stringify(item)).not.toContain('700000');
    }
  });

  it('hides wholesale prices from registered but unapproved customers', async () => {
    const response = await customerA.get('/api/store-api/wholesale/products').expect(200);
    expect(response.body.partnerStatus).toBe('NONE');
    for (const item of response.body.items as Array<Record<string, unknown>>) {
      expect(item.wholesalePrice ?? null).toBeNull();
    }
  });

  it('exposes wholesale prices only to approved partners', async () => {
    const application = await customerA.post('/api/store-api/wholesale/application').set('x-csrf-token', customerACsrf)
      .send({ businessName: 'فروشگاه الف', businessType: 'RETAIL', contactName: 'مشتری الف', phone: '09121000001', city: 'خرم‌آباد' })
      .expect(201);
    const applicationId = application.body.id as string;
    await adminClient.post(`/api/store-api/admin/wholesale/applications/${applicationId}/review`)
      .set('x-csrf-token', adminCsrf).send({ decision: 'APPROVED', note: 'مدارک کامل است' }).expect(200);

    const response = await customerA.get('/api/store-api/wholesale/products').expect(200);
    expect(response.body.pricingVisible).toBe(true);
    const priced = response.body.items as Array<{ wholesalePrice: number | null; sku: string }>;
    expect(priced.find((item) => item.sku === 'WS-TEST-1')?.wholesalePrice).toBe(700000);
  });

  it('blocks wholesale ordering for unapproved customers', async () => {
    const productId = (storeDb.prepare('SELECT id FROM products WHERE sku=?').get('WS-TEST-1') as { id: string }).id;
    await customerB.post('/api/store-api/wholesale/orders').set('x-csrf-token', customerBCsrf)
      .send({ items: [{ productId, quantity: 3 }], deliveryMethod: 'PICKUP' }).expect(403);
  });

  it('reserves stock only after manager approval and releases it on cancellation', async () => {
    const productId = (storeDb.prepare('SELECT id FROM products WHERE sku=?').get('WS-TEST-1') as { id: string }).id;
    const order = await customerA.post('/api/store-api/wholesale/orders').set('x-csrf-token', customerACsrf)
      .send({ items: [{ productId, quantity: 4 }], deliveryMethod: 'PICKUP' }).expect(201);
    const orderId = order.body.id as string;

    // No reservation before approval.
    let product = storeDb.prepare('SELECT stock, reserved_stock AS reserved FROM products WHERE id=?').get(productId) as { stock: number; reserved: number };
    expect(product.reserved).toBe(0);

    // Approval reserves stock atomically.
    await adminClient.post(`/api/store-api/admin/wholesale/orders/${orderId}/approve`)
      .set('x-csrf-token', adminCsrf).send({}).expect(200);
    product = storeDb.prepare('SELECT stock, reserved_stock AS reserved FROM products WHERE id=?').get(productId) as { stock: number; reserved: number };
    expect(product.stock).toBe(10);
    expect(product.reserved).toBe(4);

    // Retail orders cannot oversell the stock reserved for the approved wholesale order.
    await guest.post('/api/store-api/store/orders').set('x-csrf-token', guestCsrf).send({
      customer: { name: 'خریدار عادی', phone: '09122000000' },
      address: { province: 'لرستان', city: 'خرم‌آباد', detail: 'خیابان آزمایشی، پلاک ۱۲', postalCode: '6815113456' },
      items: [{ productId, quantity: 9 }],
      paymentMethod: 'COD',
    }).expect(400);
    const reservations = storeDb.prepare(`SELECT COUNT(*) AS c FROM stock_reservations WHERE source_id=? AND status='ACTIVE'`).get(orderId) as { c: number };
    expect(reservations.c).toBe(1);

    // Credit purchasing disabled: delivery before full payment fails.
    await adminClient.post(`/api/store-api/admin/wholesale/orders/${orderId}/status`)
      .set('x-csrf-token', adminCsrf).send({ status: 'READY_FOR_DELIVERY' }).expect(409);

    // Partial payment then full payment.
    await adminClient.post(`/api/store-api/admin/wholesale/orders/${orderId}/payments`)
      .set('x-csrf-token', adminCsrf).send({ amount: 1400000, method: 'IN_PERSON' }).expect(201);
    let status = (storeDb.prepare('SELECT status FROM wholesale_orders WHERE id=?').get(orderId) as { status: string }).status;
    expect(status).toBe('PARTIALLY_PAID');
    await adminClient.post(`/api/store-api/admin/wholesale/orders/${orderId}/payments`)
      .set('x-csrf-token', adminCsrf).send({ amount: 1400000, method: 'BANK_TRANSFER', reference: 'TR-1' }).expect(201);
    status = (storeDb.prepare('SELECT status FROM wholesale_orders WHERE id=?').get(orderId) as { status: string }).status;
    expect(status).toBe('PAID');

    // Delivery consumes reservations and deducts stock.
    await adminClient.post(`/api/store-api/admin/wholesale/orders/${orderId}/status`)
      .set('x-csrf-token', adminCsrf).send({ status: 'READY_FOR_DELIVERY' }).expect(200);
    await adminClient.post(`/api/store-api/admin/wholesale/orders/${orderId}/status`)
      .set('x-csrf-token', adminCsrf).send({ status: 'DELIVERED' }).expect(200);
    product = storeDb.prepare('SELECT stock, reserved_stock AS reserved FROM products WHERE id=?').get(productId) as { stock: number; reserved: number };
    expect(product.stock).toBe(6);
    expect(product.reserved).toBe(0);

    // Central ledger has the wholesale income entries.
    const ledgerRows = storeDb.prepare(`SELECT id, direction, amount, idempotency_key FROM finance_transactions WHERE business_unit='WHOLESALE' AND source_id=?`).all(orderId) as Array<Record<string, unknown>>;
    if (ledgerRows.length < 2) console.error('LEDGER-DEBUG', JSON.stringify(ledgerRows), storeDb.prepare(`SELECT id, idempotency_key FROM finance_transactions WHERE business_unit='WHOLESALE'`).all());
    expect(ledgerRows.length).toBeGreaterThanOrEqual(2);

    // Fixed wholesale prices are managed by authorized staff only.
    const productId2 = (storeDb.prepare('SELECT id FROM products WHERE sku=?').get('WS-TEST-2') as { id: string }).id;
    await adminClient.patch(`/api/store-api/admin/products/${productId2}/wholesale`)
      .set('x-csrf-token', adminCsrf).send({ wholesalePrice: 190000 }).expect(200);
  });

  it('enforces minimum order quantities', async () => {
    const productId = (storeDb.prepare('SELECT id FROM products WHERE sku=?').get('WS-TEST-2') as { id: string }).id;
    const response = await customerA.post('/api/store-api/wholesale/orders').set('x-csrf-token', customerACsrf)
      .send({ items: [{ productId, quantity: 2 }], deliveryMethod: 'PICKUP' }).expect(400);
    expect(response.body.error.code).toBe('WHOLESALE_ORDER_REJECTED');
  });
});

// ---------------------------------------------------------------------------
describe('SIM card module', () => {
  it('shows only available numbers in the public catalog without owner data', async () => {
    const response = await guest.get('/api/store-api/sim/catalog').expect(200);
    const items = response.body.items as Array<Record<string, unknown>>;
    expect(items.length).toBeGreaterThanOrEqual(2);
    for (const item of items) {
      expect(item.status).toBe('AVAILABLE');
      expect(JSON.stringify(item)).not.toContain('customerName');
    }
  });

  it('prevents double reservation of the same number and enforces one active reservation per customer', async () => {
    const reserveA = await customerA.post(`/api/store-api/sim/catalog/${simCheap.id}/reserve`)
      .set('x-csrf-token', customerACsrf).send({}).expect(201);
    expect(reserveA.body.cardNumber).toBe(simCheap.number);

    // Same card for customer B → conflict.
    await customerB.post(`/api/store-api/sim/catalog/${simCheap.id}/reserve`)
      .set('x-csrf-token', customerBCsrf).send({}).expect(409);

    // Customer A already has an active reservation.
    await customerA.post(`/api/store-api/sim/catalog/${simGolden.id}/reserve`)
      .set('x-csrf-token', customerACsrf).send({}).expect(409);

    const card = storeDb.prepare('SELECT status FROM sim_cards WHERE id=?').get(simCheap.id) as { status: string };
    expect(card.status).toBe('RESERVED');
  });

  it('cancels a reservation and releases the number', async () => {
    const reservations = await customerA.get('/api/store-api/sim/reservations').set('x-csrf-token', customerACsrf).expect(200);
    const reservationId = (reservations.body.items as Array<{ id: string }>)[0]!.id;
    await customerA.post(`/api/store-api/sim/reservations/${reservationId}/cancel`)
      .set('x-csrf-token', customerACsrf).send({}).expect(200);
    const card = storeDb.prepare('SELECT status FROM sim_cards WHERE id=?').get(simCheap.id) as { status: string };
    expect(card.status).toBe('AVAILABLE');
  });

  it('records SIM purchases as in-person payments only (no online payment path)', async () => {
    // The platform has no online SIM payment endpoint at all.
    await guest.post('/api/store-api/sim/pay').set('x-csrf-token', guestCsrf)
      .send({ cardId: simCheap.id }).expect(404);
    await guest.post('/api/store-api/sim/checkout').set('x-csrf-token', guestCsrf)
      .send({ cardId: simCheap.id }).expect(404);

    const before = storeDb.prepare(`SELECT COUNT(*) AS c FROM finance_transactions WHERE business_unit='SIM'`).get() as { c: number };
    const sale = await simManagerClient.post(`/api/store-api/admin/sim/cards/${simGolden.id}/sell`)
      .set('x-csrf-token', simCsrf)
      .send({ customerName: 'خریدار حضوری', customerPhone: '09123000000', method: 'CASH' }).expect(201);
    expect(sale.body.transactionId).toBeTruthy();
    const after = storeDb.prepare(`SELECT COUNT(*) AS c FROM finance_transactions WHERE business_unit='SIM'`).get() as { c: number };
    expect(after.c).toBe(before.c + 1);
    // Duplicate sale of the same number is rejected.
    await simManagerClient.post(`/api/store-api/admin/sim/cards/${simGolden.id}/sell`)
      .set('x-csrf-token', simCsrf)
      .send({ customerName: 'خریدار دیگر', customerPhone: '09123000001', method: 'CASH' }).expect(409);
  });

  it('never finalizes ownership transfer online; only authorized staff can close it in person', async () => {
    const requestResult = await guest.post('/api/store-api/sim/requests').set('x-csrf-token', guestCsrf)
      .send({ requestType: 'TRANSFER', requesterName: 'مالک قبلی', requesterPhone: '09124000000', receiverName: 'مالک جدید' })
      .expect(201);
    const requestId = requestResult.body.id as string;
    const referenceNo = requestResult.body.referenceNo as string;

    // Public tracking works, but there is no public completion endpoint.
    await guest.post('/api/store-api/sim/track').set('x-csrf-token', guestCsrf)
      .send({ referenceNo, phone: '09124000000' }).expect(200);
    await guest.post(`/api/store-api/sim/transfers/${requestId}/finalize`).set('x-csrf-token', guestCsrf)
      .send({ evidence: 'تلاش برای نهایی‌سازی آنلاین' }).expect(404);

    // A manager without the finalize permission is rejected (RBAC enforced server-side).
    await warehouseClient.post(`/api/store-api/admin/sim/transfers/${requestId}/finalize`)
      .set('x-csrf-token', warehouseCsrf).send({ evidence: 'بدون مجوز' }).expect(403);

    // Evidence is mandatory even for the SIM manager.
    await simManagerClient.post(`/api/store-api/admin/sim/transfers/${requestId}/finalize`)
      .set('x-csrf-token', simCsrf).send({ evidence: '' }).expect(400);

    // The request moves through review until it is ready for the office visit.
    await simManagerClient.patch(`/api/store-api/admin/sim/transfers/${requestId}/status`)
      .set('x-csrf-token', simCsrf).send({ status: 'UNDER_REVIEW' }).expect(200);
    await simManagerClient.patch(`/api/store-api/admin/sim/transfers/${requestId}/status`)
      .set('x-csrf-token', simCsrf).send({ status: 'AWAITING_OFFICE_VISIT' }).expect(200);
    await simManagerClient.patch(`/api/store-api/admin/sim/transfers/${requestId}/status`)
      .set('x-csrf-token', simCsrf).send({ status: 'READY_FOR_IN_PERSON' }).expect(200);

    const result = await simManagerClient.post(`/api/store-api/admin/sim/transfers/${requestId}/finalize`)
      .set('x-csrf-token', simCsrf)
      .send({ evidence: 'احراز هویت حضوری و امضای فرم انتقال انجام شد' }).expect(200);
    expect(result.body.status).toBe('COMPLETED_IN_OFFICE');
    const row = storeDb.prepare(`SELECT status, finalized_by_name AS by FROM sim_transfer_requests WHERE id=?`).get(requestId) as { status: string; by: string };
    expect(row.status).toBe('COMPLETED_IN_OFFICE');
    expect(row.by).toContain('مدیر');
  });
});

// ---------------------------------------------------------------------------
let ticketId = '';
let ticketNo = '';

describe('repair quotation approval gate', () => {
  const phone = '09125000000';

  it('blocks IN_REPAIR until the customer approves the quotation (server-side)', async () => {
    const token = await csrf(adminClient, '/api');
    await adminClient.post('/api/auth/login').set('x-csrf-token', token)
      .send({ email: 'platform-admin@test.local', password: 'Staff-Test-Password-26' }).expect(401); // store staff cannot log into repair panel
    // create repair owner directly
    const hash = await bcrypt.hash('Repair-Owner-Password-26', 4);
    repairDb.prepare(`INSERT INTO users (id,name,email,password_hash,role,active) VALUES (?,?,?,?, 'OWNER',1)`)
      .run(randomUUID(), 'مدیر تعمیرگاه', 'repair-owner@test.local', hash);
    const ownerClient = request.agent(app);
    const ownerToken = await csrf(ownerClient, '/api');
    await ownerClient.post('/api/auth/login').set('x-csrf-token', ownerToken)
      .send({ email: 'repair-owner@test.local', password: 'Repair-Owner-Password-26' }).expect(200);
    const ownerCsrf = await csrf(ownerClient, '/api');

    const ticket = await ownerClient.post('/api/tickets').set('x-csrf-token', ownerCsrf)
      .send({ customerName: 'مشتری تعمیر', customerPhone: phone, deviceType: 'MOBILE', brand: 'Samsung', model: 'A55', fault: 'مشکل شارژ', deliveryMethod: 'COUNTER', priority: 'NORMAL' })
      .expect(201);
    ticketId = ticket.body.ticketId as string;
    ticketNo = ticket.body.ticketNo as string;

    await ownerClient.patch(`/api/tickets/${ticketId}/status`).set('x-csrf-token', ownerCsrf)
      .send({ status: 'DIAGNOSING' }).expect(200);
    const blocked = await ownerClient.patch(`/api/tickets/${ticketId}/status`).set('x-csrf-token', ownerCsrf)
      .send({ status: 'IN_REPAIR' }).expect(409);
    expect(blocked.body.error.code).toBe('CUSTOMER_APPROVAL_REQUIRED');

    await ownerClient.post(`/api/tickets/${ticketId}/quote`).set('x-csrf-token', ownerCsrf)
      .send({ quotedAmount: 850000, note: 'تعویض فلک شارژ' }).expect(201);

    // Guest approval with ticket number + phone (repair-scope CSRF session).
    const guestRepairCsrf = await csrf(guest, '/api');
    await guest.post('/api/public/quote-decision').set('x-csrf-token', guestRepairCsrf)
      .send({ ticketNo, phone, decision: 'APPROVED' }).expect(200);

    await ownerClient.patch(`/api/tickets/${ticketId}/status`).set('x-csrf-token', ownerCsrf)
      .send({ status: 'IN_REPAIR' }).expect(200);
    const stored = repairDb.prepare('SELECT quote_status AS q, approved_amount AS a, approved_method AS m FROM tickets WHERE id=?').get(ticketId) as { q: string; a: number; m: string };
    expect(stored.q).toBe('APPROVED');
    expect(stored.a).toBe(850000);
    expect(stored.m).toBe('ONLINE_TRACK');
  });
});

// ---------------------------------------------------------------------------
describe('repair parts inventory separation', () => {
  it('consumes repair parts without touching store product stock and rejects cross-module transfers', async () => {
    repairDb.prepare(`INSERT INTO parts (id, sku, name, stock, min_stock, cost_price, sell_price) VALUES (?, 'RP-TEST', 'فلک شارژ آزمایشی', 5, 1, 100000, 300000)`)
      .run(randomUUID());
    const productBefore = storeDb.prepare('SELECT stock FROM products WHERE sku=?').get('WS-TEST-1') as { stock: number };

    const ownerClient = request.agent(app);
    const ownerToken = await csrf(ownerClient, '/api');
    await ownerClient.post('/api/auth/login').set('x-csrf-token', ownerToken)
      .send({ email: 'repair-owner@test.local', password: 'Repair-Owner-Password-26' }).expect(200);
    const ownerCsrf = await csrf(ownerClient, '/api');
    await ownerClient.post(`/api/tickets/${ticketId}/parts`).set('x-csrf-token', ownerCsrf)
      .send({ partId: (repairDb.prepare(`SELECT id FROM parts WHERE sku='RP-TEST'`).get() as { id: string }).id, quantity: 2 })
      .expect(201);
    const part = repairDb.prepare(`SELECT stock FROM parts WHERE sku='RP-TEST'`).get() as { stock: number };
    expect(part.stock).toBe(3);
    const productAfter = storeDb.prepare('SELECT stock FROM products WHERE sku=?').get('WS-TEST-1') as { stock: number };
    expect(productAfter.stock).toBe(productBefore.stock);

    // There is no Store→Repair inventory transfer endpoint.
    await adminClient.post('/api/store-api/admin/inventory/transfer-to-repair')
      .set('x-csrf-token', adminCsrf).send({ productId: 'x', quantity: 1 }).expect(404);
  });
});

// ---------------------------------------------------------------------------
describe('central finance, loyalty and RBAC', () => {
  it('reports per-unit financial summaries and prevents editing history directly', async () => {
    const summary = await accountantClient.get('/api/store-api/admin/finance/summary')
      .set('x-csrf-token', accountantCsrf).expect(200);
    const units = summary.body.byUnit as Array<{ businessUnit: string; income: number }>;
    expect(units.find((unit) => unit.businessUnit === 'SIM')?.income).toBeGreaterThan(0);
    expect(units.find((unit) => unit.businessUnit === 'WHOLESALE')?.income).toBeGreaterThan(0);
    // Warehouse staff have no finance permission.
    await warehouseClient.get('/api/store-api/admin/finance/summary')
      .set('x-csrf-token', warehouseCsrf).expect(403);
    // Ledger history has no update/delete endpoints.
    await adminClient.patch('/api/store-api/admin/finance/transactions/whatever')
      .set('x-csrf-token', adminCsrf).send({ amount: 1 }).expect(404);
  });

  it('awards loyalty points once per paid retail order and supports redemption at checkout', async () => {
    const retailProduct = storeDb.prepare('SELECT id, price, stock FROM products WHERE sku=?').get('WS-TEST-2') as { id: string; price: number; stock: number };
    const order = await customerB.post('/api/store-api/store/orders').set('x-csrf-token', customerBCsrf).send({
      customer: { name: 'مشتری ب', phone: '09121000002' },
      address: { province: 'لرستان', city: 'خرم‌آباد', detail: 'خیابان آزمایشی، پلاک ۲۲', postalCode: '6815113457' },
      items: [{ productId: retailProduct.id, quantity: 1 }],
      paymentMethod: 'COD',
    }).expect(201);
    const orderId = order.body.order.orderId as string;
    const total = order.body.order.total as number;

    await adminClient.patch(`/api/store-api/admin/orders/${orderId}`).set('x-csrf-token', adminCsrf)
      .send({ paymentStatus: 'PAID' }).expect(200);
    await adminClient.patch(`/api/store-api/admin/orders/${orderId}`).set('x-csrf-token', adminCsrf)
      .send({ paymentStatus: 'PAID' }).expect(200); // duplicate confirmation must not double-award

    const loyalty = storeDb.prepare(`SELECT points FROM loyalty_accounts WHERE customer_account_id=(SELECT id FROM customer_accounts WHERE email=? COLLATE NOCASE)`).get(EMAIL_B) as { points: number };
    const expectedPoints = Math.floor(total / 100000);
    expect(loyalty.points).toBe(expectedPoints);

    const ledgerCount = storeDb.prepare(`SELECT COUNT(*) AS c FROM finance_transactions WHERE source_type='RETAIL_ORDER' AND source_id=?`).get(orderId) as { c: number };
    expect(ledgerCount.c).toBe(1);

    // Redemption: customer B now redeems points on a new order.
    const redemption = await customerB.post('/api/store-api/store/orders').set('x-csrf-token', customerBCsrf).send({
      customer: { name: 'مشتری ب', phone: '09121000002' },
      address: { province: 'لرستان', city: 'خرم‌آباد', detail: 'خیابان آزمایشی، پلاک ۲۳', postalCode: '6815113458' },
      items: [{ productId: retailProduct.id, quantity: 1 }],
      paymentMethod: 'COD',
      redeemPoints: Math.min(expectedPoints, 5),
    }).expect(201);
    const expectedDiscount = Math.min(expectedPoints, 5) * 20000;
    expect((redemption.body.order.total as number)).toBe(retailProduct.price + 120000 - expectedDiscount);
  });

  it('records platform audit entries for sensitive actions', async () => {
    const auditResponse = await adminClient.get('/api/store-api/admin/audit').set('x-csrf-token', adminCsrf).expect(200);
    const actions = (auditResponse.body.items as Array<{ action: string }>).map((item) => item.action);
    expect(actions).toContain('WHOLESALE_STOCK_RESERVED');
    expect(actions).toContain('SIM_TRANSFER_FINALIZED_IN_PERSON');
    expect(actions).toContain('WHOLESALE_PRICE_UPDATED');
  });

  it('protects admin SIM management behind the central RBAC', async () => {
    // SIM manager can manage SIM cards but cannot approve wholesale orders.
    await simManagerClient.post('/api/store-api/admin/wholesale/orders/none/approve')
      .set('x-csrf-token', simCsrf).send({}).expect(403);
    // Warehouse can adjust inventory but cannot touch SIM.
    await warehouseClient.get('/api/store-api/admin/sim/cards').set('x-csrf-token', warehouseCsrf).expect(403);
    // Support role has neither SIM edit nor finance record permissions.
    const hash = await bcrypt.hash('Staff-Test-Password-26', 4);
    storeDb.prepare(`INSERT INTO staff_users (id,name,email,password_hash,role,active) VALUES (?,?,?,?, 'SUPPORT',1)`)
      .run(randomUUID(), 'پشتیبان', 'support@test.local', hash);
    const supportClient = request.agent(app);
    const supportCsrf = await csrf(supportClient);
    await supportClient.post('/api/store-api/auth/login').set('x-csrf-token', supportCsrf)
      .send({ email: 'support@test.local', password: 'Staff-Test-Password-26' }).expect(200);
    await supportClient.post('/api/store-api/admin/sim/cards').set('x-csrf-token', supportCsrf)
      .send({ cards: [{ number: '09125556677', operator: 'MCI', category: 'NORMAL', price: 500000 }] }).expect(403);
    await supportClient.post('/api/store-api/admin/finance/transactions').set('x-csrf-token', supportCsrf)
      .send({ direction: 'EXPENSE', businessUnit: 'GENERAL', amount: 1000, description: 'تست' }).expect(403);
  });
});
