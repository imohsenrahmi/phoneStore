import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { db } from './db.js';
import { newId } from './utils.js';

const name = process.env.OWNER_NAME?.trim() || 'مدیر تعمیرات';
const email = process.env.OWNER_EMAIL?.trim().toLowerCase();
const password = process.env.OWNER_PASSWORD;

if (!email || !password || password.length < 12) {
  console.error('Set OWNER_EMAIL and OWNER_PASSWORD (at least 12 characters) in .env before running npm run owner:create.');
  process.exitCode = 1;
} else {
  const exists = db.prepare('SELECT COUNT(*) AS count FROM users').get() as { count: number };
  if (exists.count > 0) {
    console.error('A user already exists. Create additional staff accounts from Settings → Users.');
    process.exitCode = 1;
  } else {
    const hash = await bcrypt.hash(password, 12);
    db.prepare('INSERT INTO users (id, name, email, password_hash, role) VALUES (?, ?, ?, ?, ?)')
      .run(newId(), name, email, hash, 'OWNER');
    console.info(`Owner account created for ${email}. Password was read from OWNER_PASSWORD in .env and stored as a bcrypt hash.`);
  }
}
db.close();
