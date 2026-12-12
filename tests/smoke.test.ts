import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { rm } from 'node:fs/promises';
import path from 'node:path';

const databasePath = path.resolve('./data/afshar-smoke.sqlite');
const storeDatabasePath = path.resolve('./data/afshar-smoke-store.sqlite');
let app!: (typeof import('../src/server/app.js'))['app'];
let closeDatabase!: () => void;
let database!: (typeof import('../src/server/db.js'))['db'];

beforeAll(async () => {
  process.env.NODE_ENV = 'test';
  process.env.DATABASE_PATH = databasePath;
  process.env.STORE_DATABASE_PATH = storeDatabasePath;
  process.env.APP_ORIGIN = '';
  const server = await import('../src/server/app.js');
  app = server.app;
  ({ closeDatabase, db: database } = await import('../src/server/db.js'));
});

afterAll(async () => {
  closeDatabase?.();
  await Promise.all([
    rm(databasePath, { force: true }),
    rm(`${databasePath}-wal`, { force: true }),
    rm(`${databasePath}-shm`, { force: true }),
    rm(storeDatabasePath, { force: true }),
    rm(`${storeDatabasePath}-wal`, { force: true }),
    rm(`${storeDatabasePath}-shm`, { force: true }),
  ]);
});

describe('public intake smoke flow', () => {
  it('creates a repair request and lets the customer track it with the same phone', async () => {
    const client = request.agent(app);
    const csrfResponse = await client.get('/api/auth/csrf').expect(200);
    const csrfToken = csrfResponse.body.csrfToken as string;

    const booking = await client.post('/api/public/booking')
      .set('x-csrf-token', csrfToken)
      .send({
        name: 'مشتری آزمایشی',
        phone: '09123456789',
        deviceType: 'MOBILE',
        brand: 'Apple',
        model: 'iPhone 13',
        fault: 'شکستگی نمایشگر',
        deliveryMethod: 'COUNTER',
        consent: true,
      })
      .expect(201);

    expect(booking.body.referenceNo).toMatch(/^REQ-[A-F0-9]{16}$/);
    expect(booking.body.status).toBe('PENDING');
    const consent = database.prepare('SELECT privacy_consent, consented_at FROM intake_requests WHERE reference_no=?').get(booking.body.referenceNo) as { privacy_consent: number; consented_at: string | null };
    expect(consent.privacy_consent).toBe(1);
    expect(consent.consented_at).toBeTruthy();

    const tracked = await client.post('/api/public/track')
      .set('x-csrf-token', csrfToken)
      .send({ ticketNo: booking.body.referenceNo, phone: '۰۹۱۲۳۴۵۶۷۸۹' })
      .expect(200);

    expect(tracked.body.ticket.ticketNo).toBe(booking.body.referenceNo);
    expect(tracked.body.ticket.status).toBe('PENDING');
  });
});

describe('customer account and verified repair reviews', () => {
  it('registers a customer, links a new request, and publishes a review only after owner approval', async () => {
    const customerClient = request.agent(app);
    const csrf = await customerClient.get('/api/auth/csrf').expect(200);
    const registration = await customerClient.post('/api/customer-auth/register')
      .set('x-csrf-token', csrf.body.csrfToken as string)
      .send({ name: 'مشتری حساب آزمایشی', phone: '09129999991', email: 'customer-smoke@afshar.local', password: 'A-Strong-Test-Password-26' })
      .expect(201);

    expect(registration.body.pendingApproval).toBe(false);
    expect(registration.body.customer.customerId).toBeTruthy();
    const customerId = registration.body.customer.customerId as string;
    const customerCsrf = registration.body.csrfToken as string;
    await customerClient.get('/api/customer-auth/me').expect(200);

    const booking = await customerClient.post('/api/public/booking')
      .set('x-csrf-token', customerCsrf)
      .send({ name: 'نام غیرقابل اعتماد', phone: '09120000000', deviceType: 'MOBILE', brand: 'Apple', model: 'iPhone 17', fault: 'مشکل باتری', deliveryMethod: 'COUNTER', consent: true })
      .expect(201);
    const intake = database.prepare('SELECT customer_id, customer_name, normalized_phone FROM intake_requests WHERE reference_no=?')
      .get(booking.body.referenceNo) as { customer_id: string; customer_name: string; normalized_phone: string };
    expect(intake.customer_id).toBe(customerId);
    expect(intake.customer_name).toBe('مشتری حساب آزمایشی');
    expect(intake.normalized_phone).toBe('09129999991');
    const customerTickets = await customerClient.get('/api/customer-auth/tickets').expect(200);
    expect(customerTickets.body.pending).toHaveLength(1);

    const ownerId = randomUUID();
    const deviceId = randomUUID();
    const ticketId = randomUUID();
    const bcrypt = await import('bcryptjs');
    const ownerPassword = 'Owner-Smoke-Test-Password-26';
    const passwordHash = await bcrypt.hash(ownerPassword, 4);
    database.prepare(`INSERT INTO users (id,name,email,password_hash,role,active) VALUES (?,?,?,?, 'OWNER',1)`)
      .run(ownerId, 'مدیر آزمایش', 'owner-smoke@afshar.local', passwordHash);
    database.prepare(`INSERT INTO devices (id,customer_id,type,brand,model) VALUES (?,?, 'MOBILE','Apple','iPhone 17')`).run(deviceId, customerId);
    database.prepare(`INSERT INTO tickets (id,ticket_no,customer_id,device_id,created_by,status,priority,fault,delivery_method,delivered_at)
      VALUES (?,?,?,?,?,'DELIVERED','NORMAL','مشکل باتری','COUNTER',CURRENT_TIMESTAMP)`).run(ticketId, 'AF-REVIEW-SMOKE', customerId, deviceId, ownerId);

    const review = await customerClient.post(`/api/customer-auth/tickets/${ticketId}/review`)
      .set('x-csrf-token', customerCsrf)
      .send({ rating: 5, comment: 'روند بررسی و هماهنگی تعمیر برای من روشن و مناسب بود.' })
      .expect(201);
    expect(review.body.status).toBe('PENDING');
    expect((await request(app).get('/api/public/reviews').expect(200)).body.count).toBe(0);

    const ownerClient = request.agent(app);
    const ownerCsrf = await ownerClient.get('/api/auth/csrf').expect(200);
    const ownerLogin = await ownerClient.post('/api/auth/login')
      .set('x-csrf-token', ownerCsrf.body.csrfToken as string)
      .send({ email: 'owner-smoke@afshar.local', password: ownerPassword })
      .expect(200);
    await ownerClient.patch(`/api/reviews/${review.body.id}/moderation`)
      .set('x-csrf-token', ownerLogin.body.csrfToken as string)
      .send({ status: 'PUBLISHED' })
      .expect(200);
    const publicReviews = await request(app).get('/api/public/reviews').expect(200);
    expect(publicReviews.body.count).toBe(1);
    expect(publicReviews.body.items[0].customerName).toBe('مشتری');
  });

  it('requires owner approval before linking an account to an existing customer record', async () => {
    const existingId = randomUUID();
    database.prepare(`INSERT INTO customers (id,name,phone,normalized_phone,email) VALUES (?,?,?,?,?)`)
      .run(existingId, 'مشتری قدیمی', '09129999992', '09129999992', null);
    const client = request.agent(app);
    const csrf = await client.get('/api/auth/csrf').expect(200);
    const result = await client.post('/api/customer-auth/register')
      .set('x-csrf-token', csrf.body.csrfToken as string)
      .send({ name: 'مشتری قدیمی', phone: '09129999992', email: 'existing-smoke@afshar.local', password: 'A-Strong-Test-Password-27' })
      .expect(202);
    expect(result.body.pendingApproval).toBe(true);
    expect((database.prepare('SELECT active FROM customer_accounts WHERE email=?').get('existing-smoke@afshar.local') as { active: number }).active).toBe(0);
  });
});
