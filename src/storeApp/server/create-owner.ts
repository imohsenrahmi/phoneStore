import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { db, newId } from './db.js';
const email = process.env.OWNER_EMAIL?.trim().toLowerCase();
const password = process.env.OWNER_PASSWORD;
const name = process.env.OWNER_NAME?.trim() || 'مدیر اصلی';
if (!email || !password || password.length < 12) {
    console.error('در فایل .env مقدار OWNER_EMAIL و OWNER_PASSWORD با حداقل ۱۲ نویسه تنظیم شود.');
    process.exitCode = 1;
}
else {
    const exists = db.prepare('SELECT id FROM staff_users WHERE email=? COLLATE NOCASE').get(email);
    if (exists) {
        console.error('این مدیر از قبل وجود دارد.');
        process.exitCode = 1;
    }
    else {
        const hash = await bcrypt.hash(password, 12);
        db.prepare('INSERT INTO staff_users (id,name,email,password_hash,role) VALUES (?,?,?,?,?)').run(newId(), name, email, hash, 'ADMIN');
        console.info(`حساب مدیر فروشگاه برای ${email} ساخته شد.`);
    }
}
db.close();

