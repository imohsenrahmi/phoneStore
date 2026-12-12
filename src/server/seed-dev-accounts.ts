import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { db } from './db.js';
import { newId } from './utils.js';

/**
 * Development seed: creates/refreshes the repair-portal test staff accounts
 * (OWNER / TECHNICIAN / CASHIER) so every dashboard can be tested locally.
 *
 * - Refuses to run in production.
 * - Idempotent: existing accounts are refreshed (password, role, active flag).
 * - Passwords come from .env (TEST_*_EMAIL / TEST_*_PASSWORD) and are stored
 *   only as bcrypt hashes — never in frontend code.
 *
 * Optional demo content (SEED_DEMO_CONTENT=1): a few customers, devices,
 * delivered tickets and published reviews so the public landing page has
 * realistic data to render in local development.
 */

type AccountSeed = { email: string; password: string; name: string; role: 'OWNER' | 'TECHNICIAN' | 'CASHIER' };

function accounts(): AccountSeed[] {
  const seeds: AccountSeed[] = [];
  const push = (role: AccountSeed['role'], emailEnv: string, passwordEnv: string, name: string, fallbackEmail: string, fallbackPassword: string) => {
    const email = (process.env[emailEnv] || fallbackEmail).trim().toLowerCase();
    const password = process.env[passwordEnv] || fallbackPassword;
    if (password.length < 12) throw new Error(`Password for ${email} (${passwordEnv}) must be at least 12 characters.`);
    seeds.push({ email, password, name, role });
  };
  push('OWNER', 'TEST_OWNER_EMAIL', 'TEST_OWNER_PASSWORD', 'مدیر تعمیرات', 'owner@afshar.test', 'Owner#Afshar2026');
  push('TECHNICIAN', 'TEST_TECHNICIAN_EMAIL', 'TEST_TECHNICIAN_PASSWORD', 'تکنسین آزمایشی', 'tech@afshar.test', 'Tech#Afshar2026');
  push('CASHIER', 'TEST_CASHIER_EMAIL', 'TEST_CASHIER_PASSWORD', 'صندوق‌دار آزمایشی', 'cashier@afshar.test', 'Cashier#Afshar2026');
  return seeds;
}

function seedAccounts(): void {
  for (const seed of accounts()) {
    const hash = bcrypt.hashSync(seed.password, 12);
    const existing = db.prepare('SELECT id FROM users WHERE email = ? COLLATE NOCASE').get(seed.email) as { id: string } | undefined;
    if (existing) {
      db.prepare('UPDATE users SET name = ?, password_hash = ?, role = ?, active = 1, updated_at = CURRENT_TIMESTAMP WHERE id = ?')
        .run(seed.name, hash, seed.role, existing.id);
      console.info(`[seed] refreshed ${seed.role}: ${seed.email}`);
    } else {
      db.prepare('INSERT INTO users (id, name, email, password_hash, role) VALUES (?, ?, ?, ?, ?)')
        .run(newId(), seed.name, seed.email, hash, seed.role);
      console.info(`[seed] created ${seed.role}: ${seed.email}`);
    }
  }
}

function seedDemoContent(): void {
  const now = new Date();
  const daysAgo = (days: number) => new Date(now.getTime() - days * 86_400_000).toISOString();
  const demoCustomers = [
    { name: 'سارا محمدی', phone: '09120000001', review: 'خدمات عالی و برخورد حرفه‌ای؛ گوشی من همان روز تحویل شد.', rating: 5 },
    { name: 'امیر رضایی', phone: '09120000002', review: 'تجربه خرید بسیار خوب بود. پیشنهاد می‌کنم.', rating: 5 },
    { name: 'نگار کریمی', phone: '09120000003', review: 'قیمت مناسبی بود و مشتری‌پسند برخورد شد. سپاس از همراهی شما', rating: 5 },
  ];
  const ownerId = (db.prepare('SELECT id FROM users WHERE role = ? ORDER BY created_at LIMIT 1').get('OWNER') as { id: string } | undefined)?.id;
  if (!ownerId) throw new Error('Create the OWNER account before seeding demo content.');

  const insertCustomer = db.prepare('INSERT INTO customers (id, name, phone, normalized_phone, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)');
  const insertDevice = db.prepare('INSERT INTO devices (id, customer_id, type, brand, model, created_at) VALUES (?, ?, ?, ?, ?, ?)');
  const insertTicket = db.prepare(`INSERT INTO tickets (id, ticket_no, customer_id, device_id, created_by, status, priority, fault, description, delivery_method, received_at, delivered_at, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, 'DELIVERED', 'NORMAL', ?, ?, 'COUNTER', ?, ?, ?, ?)`);
  const insertReview = db.prepare(`INSERT INTO ticket_reviews (id, ticket_id, customer_id, rating, comment, status, moderated_by, moderated_at, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, 'PUBLISHED', ?, ?, ?, ?)`);

  demoCustomers.forEach((demo, index) => {
    const existingCustomer = db.prepare('SELECT id FROM customers WHERE normalized_phone = ?').get(demo.phone) as { id: string } | undefined;
    if (existingCustomer) {
      console.info(`[seed] demo customer ${demo.phone} already exists; skipping.`);
      return;
    }
    const customerId = newId();
    const deviceId = newId();
    const ticketId = newId();
    insertCustomer.run(customerId, demo.name, demo.phone, demo.phone, daysAgo(30 - index), daysAgo(30 - index));
    insertDevice.run(deviceId, customerId, 'MOBILE', ['Samsung', 'Xiaomi', 'Apple'][index % 3], ['Galaxy A54', 'Redmi Note 12', 'iPhone 13'][index % 3], daysAgo(28 - index));
    insertTicket.run(ticketId, `DEMO-${1000 + index}`, customerId, deviceId, ownerId, 'تعویض ال سی دی', 'دستگاه برای بررسی و تعمیر پذیرش شد.', daysAgo(20 - index), daysAgo(18 - index), daysAgo(20 - index), daysAgo(18 - index));
    insertReview.run(newId(), ticketId, customerId, demo.rating, demo.review, ownerId, daysAgo(17 - index), daysAgo(18 - index), daysAgo(17 - index));
    console.info(`[seed] demo ticket + review created for ${demo.name}.`);
  });
}

if (process.env.NODE_ENV === 'production') {
  console.error('[seed] Refusing to seed test accounts in production. Set NODE_ENV=development.');
  process.exitCode = 1;
} else {
  const withDemo = process.env.SEED_DEMO_CONTENT === '1' || process.argv.includes('--with-demo');
  seedAccounts();
  if (withDemo) seedDemoContent();
  console.info('[seed] repair-portal seed done.');
}
db.close();
