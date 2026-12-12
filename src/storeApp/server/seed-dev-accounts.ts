import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { db, newId } from './db.js';

/**
 * Development seed: creates/refreshes the store/platform test staff accounts
 * (ADMIN / MANAGER / WAREHOUSE / SIM_MANAGER / WHOLESALE_MANAGER / ACCOUNTANT /
 * SUPPORT) so every admin dashboard and permission level can be tested locally.
 *
 * - Refuses to run in production.
 * - Idempotent: existing accounts are refreshed (password, role, active flag).
 * - Passwords come from .env (TEST_*_EMAIL / TEST_*_PASSWORD), stored as bcrypt.
 *
 * Optional demo content (SEED_DEMO_CONTENT=1): a small SIM-card catalog so the
 * public /sim pages can be exercised end-to-end. The product catalog stays
 * empty on purpose (business rule) and must be filled from the admin panel.
 */

type StaffSeed = { email: string; password: string; name: string; role: string };

function accounts(): StaffSeed[] {
  const seeds: StaffSeed[] = [];
  const push = (role: string, emailEnv: string, passwordEnv: string, name: string, fallbackEmail: string, fallbackPassword: string) => {
    const email = (process.env[emailEnv] || fallbackEmail).trim().toLowerCase();
    const password = process.env[passwordEnv] || fallbackPassword;
    if (password.length < 12) throw new Error(`Password for ${email} (${passwordEnv}) must be at least 12 characters.`);
    seeds.push({ email, password, name, role });
  };
  push('ADMIN', 'TEST_ADMIN_EMAIL', 'TEST_ADMIN_PASSWORD', 'مدیر فروشگاه', 'admin@afshar.test', 'Admin#Afshar2026');
  push('MANAGER', 'TEST_MANAGER_EMAIL', 'TEST_MANAGER_PASSWORD', 'مدیر شعبه', 'manager@afshar.test', 'Manager#Afshar2026');
  push('WAREHOUSE', 'TEST_WAREHOUSE_EMAIL', 'TEST_WAREHOUSE_PASSWORD', 'مسئول انبار', 'warehouse@afshar.test', 'Warehouse#Afshar2026');
  push('SIM_MANAGER', 'TEST_SIM_MANAGER_EMAIL', 'TEST_SIM_MANAGER_PASSWORD', 'کارشناس سیم‌کارت', 'sim@afshar.test', 'SimManager#Afshar2026');
  push('WHOLESALE_MANAGER', 'TEST_WHOLESALE_MANAGER_EMAIL', 'TEST_WHOLESALE_MANAGER_PASSWORD', 'مدیر عمده', 'wholesale@afshar.test', 'Wholesale#Afshar2026');
  push('ACCOUNTANT', 'TEST_ACCOUNTANT_EMAIL', 'TEST_ACCOUNTANT_PASSWORD', 'حسابدار', 'accountant@afshar.test', 'Accountant#Afshar2026');
  push('SUPPORT', 'TEST_SUPPORT_EMAIL', 'TEST_SUPPORT_PASSWORD', 'پشتیبان مشتریان', 'support@afshar.test', 'Support#Afshar2026');
  return seeds;
}

function seedAccounts(): void {
  for (const seed of accounts()) {
    const hash = bcrypt.hashSync(seed.password, 12);
    const existing = db.prepare('SELECT id FROM staff_users WHERE email = ? COLLATE NOCASE').get(seed.email) as { id: string } | undefined;
    if (existing) {
      db.prepare('UPDATE staff_users SET name = ?, password_hash = ?, role = ?, active = 1, updated_at = CURRENT_TIMESTAMP WHERE id = ?')
        .run(seed.name, hash, seed.role, existing.id);
      console.info(`[seed] refreshed ${seed.role}: ${seed.email}`);
    } else {
      db.prepare('INSERT INTO staff_users (id, name, email, password_hash, role) VALUES (?, ?, ?, ?, ?)')
        .run(newId(), seed.name, seed.email, hash, seed.role);
      console.info(`[seed] created ${seed.role}: ${seed.email}`);
    }
  }
}

function seedDemoSimCards(): void {
  const demo = [
    { number: '09121234501', operator: 'MCI', category: 'GOLDEN', price: 45_000_000 },
    { number: '09121234502', operator: 'MCI', category: 'NORMAL', price: 3_500_000 },
    { number: '09357770001', operator: 'IRANCELL', category: 'SPECIAL', price: 18_000_000 },
    { number: '09357770002', operator: 'IRANCELL', category: 'CHEAP', price: 900_000 },
    { number: '09210000001', operator: 'RIGHTTEL', category: 'NORMAL', price: 1_200_000 },
    { number: '09900000001', operator: 'OTHER', category: 'PREMIUM', price: 85_000_000 },
  ];
  for (const card of demo) {
    const exists = db.prepare('SELECT id FROM sim_cards WHERE number = ?').get(card.number);
    if (exists) continue;
    db.prepare('INSERT INTO sim_cards (id, number, operator, category, price, status, active) VALUES (?, ?, ?, ?, ?, ?, 1)')
      .run(newId(), card.number, card.operator, card.category, card.price, 'AVAILABLE');
    console.info(`[seed] demo SIM card ${card.number} created.`);
  }
}

if (process.env.NODE_ENV === 'production') {
  console.error('[seed] Refusing to seed test accounts in production. Set NODE_ENV=development.');
  process.exitCode = 1;
} else {
  const withDemo = process.env.SEED_DEMO_CONTENT === '1' || process.argv.includes('--with-demo');
  seedAccounts();
  if (withDemo) seedDemoSimCards();
  console.info('[seed] store/platform seed done.');
}
db.close();
