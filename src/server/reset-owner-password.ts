import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { databasePath, db } from './db.js';

const email = process.env.OWNER_EMAIL?.trim().toLowerCase();
const password = process.env.OWNER_PASSWORD;

async function main(): Promise<void> {
  if (!email || !password || password.length < 12) {
    throw new Error('Set OWNER_EMAIL and OWNER_PASSWORD (at least 12 characters) in .env.');
  }

  const owner = db.prepare(`
    SELECT id, email, active
    FROM users
    WHERE email = ? COLLATE NOCASE AND role = 'OWNER'
  `).get(email) as { id: string; email: string; active: number } | undefined;

  if (!owner) {
    throw new Error(`No OWNER account with email ${email} exists in database: ${databasePath}`);
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const result = db.prepare(`
    UPDATE users
    SET password_hash = ?, active = 1, updated_at = CURRENT_TIMESTAMP
    WHERE id = ? AND role = 'OWNER'
  `).run(passwordHash, owner.id);

  if (result.changes !== 1) {
    throw new Error('The owner password could not be updated. No account was created.');
  }

  const saved = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(owner.id) as { password_hash: string };
  const verified = await bcrypt.compare(password, saved.password_hash);
  if (!verified) throw new Error('Password hash verification failed after update.');

  console.info(`Password reset successfully for ${owner.email}.`);
  console.info(`Owner account is active: ${owner.active === 1 ? 'yes' : 'reactivated'}.`);
  console.info(`Database file: ${databasePath}`);
  console.info('Use the exact OWNER_EMAIL and OWNER_PASSWORD values from .env to sign in.');
}

try {
  await main();
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Owner password reset failed.');
  process.exitCode = 1;
} finally {
  db.close();
}
