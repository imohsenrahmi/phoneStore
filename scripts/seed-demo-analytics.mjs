/**
 * Demo analytics seed — fills the dashboards with realistic demo data.
 * Idempotent: writes a flag into store_settings and skips on re-run.
 * Dev-only helper (never run in production).
 */
import Database from 'better-sqlite3';
import { randomUUID, randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';

const STORE = new Database('./data/afshar-store.sqlite');
const REPAIR = new Database('./data/afshar.sqlite');
STORE.pragma('journal_mode = WAL');
REPAIR.pragma('journal_mode = WAL');

const flagged = STORE.prepare("SELECT value_json FROM store_settings WHERE key='demo-analytics-seeded'").get();
if (flagged) { console.log('[demo-analytics] already seeded — skip.'); process.exit(0); }

const now = new Date();
const iso = (dayOffset, hour = 10, minute = 30) => {
  const d = new Date(now);
  d.setDate(d.getDate() - dayOffset);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
};
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const rand = (min, max) => Math.floor(min + Math.random() * (max - min + 1));

/* ------------------------------- STORE: products ------------------------- */
const productRows = [
  ['گوشی سامسونگ Galaxy A55', 'phone-samsung-a55', 'SAMS-A55', 18900000, 24, 'PHONE', 'Samsung', '/images/products/phone-samsung-a55.webp'],
  ['گوشی آیفون ۱۵ پرومکس', 'phone-iphone-15-pro', 'APL-15PM', 68500000, 8, 'PHONE', 'Apple', '/images/products/phone-iphone-15-pro.webp'],
  ['گوشی شیائومی Redmi Note 13', 'phone-redmi-note13', 'XIA-RN13', 9800000, 30, 'PHONE', 'Xiaomi', '/images/products/phone-redmi-note13.webp'],
  ['هندزفری بلوتوث AirPods', 'acc-airpods', 'ACC-APD', 7400000, 18, 'ACCESSORY', 'Apple', '/images/products/acc-airpods.webp'],
  ['پاوربانک ۲۰۰۰۰ میلی‌آمپر', 'acc-powerbank-20k', 'ACC-PB20', 1650000, 35, 'ACCESSORY', 'Anker', '/images/products/acc-powerbank-20k.webp'],
  ['قاب محافظ سیلیکونی', 'acc-silicone-case', 'ACC-CASE', 390000, 60, 'ACCESSORY', 'Generic', '/images/products/acc-silicone-case.webp'],
  ['شارژر سریع ۶۵ وات', 'acc-fast-charger-65', 'ACC-CH65', 1250000, 42, 'ACCESSORY', 'Baseus', '/images/products/acc-charger-65w.webp'],
  ['ساعت هوشمند Watch Fit', 'acc-smartwatch-fit', 'ACC-SWFT', 4900000, 14, 'ACCESSORY', 'Huawei', '/images/products/acc-smartwatch-fit.webp'],
];
const cat = STORE.prepare('SELECT id FROM categories ORDER BY sort_order LIMIT 1').get();
const insertProduct = STORE.prepare(`INSERT INTO products (id,name,slug,sku,category_id,brand,product_type,short_description,description,specifications_json,price,compare_price,purchase_price,stock,min_stock,image,featured,active)
  VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,1)`);
const productIds = [];
for (const [name, slug, sku, price, stock, type, brand, image] of productRows) {
  const id = randomUUID();
  productIds.push({ id, name, price, stock, image });
  insertProduct.run(id, name, slug, sku, cat?.id ?? null, brand, type, name, 'کالای نمایشی برای پرکردن داشبورد؛ پیش از فروش واقعی ویرایش شود.', '{}', price, Math.round(price * 1.12), Math.round(price * .82), stock, 4, image, Math.random() > .5 ? 1 : 0);
  STORE.prepare(`INSERT INTO inventory_movements (id,product_id,movement_type,quantity,balance_after,note,actor_id,created_at) VALUES (?,?,?,?,?,?,?,?)`)
    .run(randomUUID(), id, 'INITIAL', stock, stock, 'موجودی اولیه داده نمایشی', null, iso(30));
}

/* ------------------------------- STORE: customers ------------------------ */
const customerRows = [
  ['علی رضایی', '09121110001'], ['مریم حسینی', '09121110002'], ['رضا کریمی', '09121110003'],
  ['سارا احمدی', '09121110004'], ['حسین موسوی', '09121110005'], ['نرگس شریفی', '09121110006'],
  ['امیر جعفری', '09121110007'], ['فاطمه نوری', '09121110008'], ['مهدی عباسی', '09121110009'],
  ['زهرا صادقی', '09121110010'], ['بهنام قاسمی', '09121110011'], ['شرکت پخش پارس (عمده)', '02188990012'],
];
const insertCustomer = STORE.prepare('INSERT INTO customers (id,name,phone,normalized_phone,created_at,updated_at,wholesale_status) VALUES (?,?,?,?,?,?,?)');
const customerIds = [];
customerRows.forEach(([name, phone], i) => {
  const id = randomUUID();
  const wholesale = name.includes('عمده') ? 'APPROVED' : 'NONE';
  insertCustomer.run(id, name, phone, phone, iso(29 - i, 9, i * 3), iso(29 - i, 9, i * 3), wholesale);
  customerIds.push({ id, name, phone, wholesale });
});

/* ------------------------------- STORE: orders --------------------------- */
const insertOrder = STORE.prepare(`INSERT INTO orders (id,order_no,customer_id,customer_name,customer_phone,status,payment_method,payment_status,subtotal,discount,shipping_fee,tax_amount,total,coupon_code,province,city,address,postal_code,created_at,updated_at)
  VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
const insertItem = STORE.prepare('INSERT INTO order_items (id,order_id,product_id,product_name,sku,image,quantity,unit_price,line_total) VALUES (?,?,?,?,?,?,?,?,?)');
const statuses = [
  ['DELIVERED', 'PAID', .55], ['DELIVERED', 'PAID', .15], ['SHIPPED', 'PAID', .10],
  ['PROCESSING', 'PAID', .07], ['PENDING', 'UNPAID', .08], ['CONFIRMED', 'UNPAID', .03], ['CANCELED', 'UNPAID', .02],
];
const pickStatus = () => { let r = Math.random(); for (const [s, p, w] of statuses) { if (r < w) return [s, p]; r -= w; } return ['DELIVERED', 'PAID']; };
let orderSeq = 1001;
let totalRevenue30 = 0;
for (let day = 29; day >= 0; day -= 1) {
  const perDay = rand(1, 3);
  for (let k = 0; k < perDay; k += 1) {
    const [status, payStatus] = day === 0 && k === 0 ? ['PENDING', 'UNPAID'] : pickStatus();
    const customer = pick(customerIds);
    const itemCount = rand(1, 3);
    const chosen = [];
    for (let n = 0; n < itemCount; n += 1) chosen.push(pick(productIds));
    const subtotal = chosen.reduce((sum, p) => sum + p.price, 0);
    const discount = Math.random() > .82 ? Math.round(subtotal * .05) : 0;
    const shipping = 120000;
    const total = subtotal - discount + shipping;
    const createdAt = iso(day, rand(9, 20), rand(0, 59));
    const id = randomUUID();
    const orderNo = `AF-${orderSeq++}`;
    insertOrder.run(id, orderNo, customer.id, customer.name, customer.phone, status, pick(['COD', 'BANK_TRANSFER']), payStatus,
      subtotal, discount, shipping, 0, total, null, 'تهران', 'تهران', 'خیابان آزادی، پلاک ۱۳۲', String(rand(1000000000, 9999999999)), createdAt, createdAt);
    const skuMap = Object.fromEntries(productRows.map(([, slug, sku]) => [slug, sku]));
    chosen.forEach((p) => {
      const sku = skuMap[p.id] ?? 'SKU';
      insertItem.run(randomUUID(), id, p.id, p.name, sku, p.image ?? '/images/products/power-charging.webp', 1, p.price, p.price);
    });
    if (payStatus === 'PAID' && status !== 'CANCELED') {
      STORE.prepare(`INSERT INTO finance_transactions (id,direction,business_unit,amount,method,source_type,source_id,reference,description,created_at)
        VALUES (?,?,?,?,?,?,?,?,?,?)`)
        .run(randomUUID(), 'INCOME', 'STORE', total, 'CARD', 'RETAIL_ORDER', id, orderNo, `فروش خرده‌فروشی سفارش ${orderNo}`, createdAt);
      totalRevenue30 += total;
    }
  }
}

/* ------------------------------- STORE: sim transfers -------------------- */
const simCards = STORE.prepare("SELECT id,number FROM sim_cards WHERE active=1 LIMIT 6").all();
const insertSimReq = STORE.prepare(`INSERT INTO sim_transfer_requests (id,reference_no,card_id,requester_name,requester_phone,request_type,receiver_name,receiver_national_id,status,note,created_at,updated_at)
  VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`);
const simStates = [
  ['COMPLETED_IN_OFFICE', 12], ['COMPLETED_IN_OFFICE', 9], ['READY_FOR_IN_PERSON', 4],
  ['AWAITING_OFFICE_VISIT', 2], ['UNDER_REVIEW', 1], ['SUBMITTED', 0],
];
simCards.forEach((card, i) => {
  const [status, day] = simStates[i] ?? ['SUBMITTED', 0];
  const name = pick(customerIds).name;
  insertSimReq.run(randomUUID(), `TR-${randomBytes(3).toString('hex').toUpperCase()}`, card.id, name, customerRows[0][1],
    i % 2 ? 'TRANSFER' : 'PURCHASE', name, `${rand(1000000000, 9999999999)}`, status, 'داده نمایشی داشبورد', iso(day, 11, i * 4), iso(day, 11, i * 4));
});

/* ------------------------------- STORE: wholesale ------------------------ */
const insertWholesale = STORE.prepare(`INSERT INTO wholesale_orders (id,order_no,customer_account_id,store_customer_id,business_name,status,status_note,subtotal,discount,total,paid_amount,delivery_method,created_at,updated_at)
  VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
const wsPartner = customerIds.find((c) => c.wholesale === 'APPROVED');
if (wsPartner) {
  const hash = bcrypt.hashSync('Demo!Pass123', 10);
  const accId = randomUUID();
  STORE.prepare('INSERT INTO customer_accounts (id,customer_id,email,password_hash,active,created_at,updated_at) VALUES (?,?,?,?,1,?,?)')
    .run(accId, wsPartner.id, 'wholesale-demo@afshar.test', hash, iso(10), iso(10));
  insertWholesale.run(randomUUID(), 'WS-1001', accId, wsPartner.id, 'شرکت پخش پارس', 'PENDING_REVIEW', 'در انتظار بررسی مدیر', 42000000, 0, 42000000, 0, 'SHIPPING', iso(2, 12), iso(2, 12));
  insertWholesale.run(randomUUID(), 'WS-1002', accId, wsPartner.id, 'فروشگاه رهنما موبایل', 'AWAITING_PAYMENT', 'در انتظار تسویه', 27500000, 500000, 27000000, 0, 'PICKUP', iso(5, 15), iso(5, 15));
}

/* ------------------------------- REPAIR: tickets + finance --------------- */
const repairUsers = REPAIR.prepare("SELECT id FROM users WHERE role IN ('OWNER','TECHNICIAN')").all();
const ownerId = repairUsers[0]?.id;
const techId = repairUsers[1]?.id ?? ownerId;
const repairCustomers = REPAIR.prepare('SELECT id,name,phone FROM customers').all();
const repairCustomerIds = repairCustomers.map((c) => c.id);
const insertRepairCustomer = REPAIR.prepare('INSERT INTO customers (id,name,phone,normalized_phone,created_at) VALUES (?,?,?,?,?)');
const insertDevice = REPAIR.prepare('INSERT INTO devices (id,customer_id,type,brand,model,created_at) VALUES (?,?,?,?,?,?)');
const insertTicket = REPAIR.prepare(`INSERT INTO tickets (id,ticket_no,status,priority,fault,description,labor_amount,created_by,assigned_to,customer_id,device_id,quote_status,quoted_amount,approved_amount,delivery_method,received_at,created_at,updated_at,delivered_at)
  VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
const insertInvoice = REPAIR.prepare(`INSERT INTO invoices (id,invoice_no,ticket_id,customer_id,subtotal,discount,tax_rate,tax_amount,total,paid_amount,status,created_by,created_at,updated_at)
  VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
const insertPayment = REPAIR.prepare('INSERT INTO payments (id,invoice_id,amount,method,reference,note,received_by,paid_at) VALUES (?,?,?,?,?,?,?,?)');
const faults = ['شکستن صفحه‌نمایش', 'خرابی باتری', 'مشکل شارژ', 'ضربه‌خوردگی و روشن‌نشدن', 'خرابی دوربین', 'نفوذ آب'];
const brands = ['Samsung', 'Apple', 'Xiaomi', 'Huawei'];
let ticketSeq = 1002;
let invoiceSeq = 5001;
for (let day = 13; day >= 0; day -= 1) {
  const count = rand(1, 2);
  for (let k = 0; k < count; k += 1) {
    let customerId = pick(repairCustomerIds);
    let customerRow = repairCustomers.find((c) => c.id === customerId);
    if (!customerRow || Math.random() > .5) {
      customerId = randomUUID();
      const name = pick(['پویا صالحی', 'مینا رستمی', 'کاوه دهداری', 'شیوا افشار', 'یاسر کاظمی']);
      const phone = `0912${rand(1000000, 9999999)}`;
      insertRepairCustomer.run(customerId, name, phone, phone, iso(day, 9));
      customerRow = { id: customerId, name, phone: '' };
    }
    const deviceId = randomUUID();
    insertDevice.run(deviceId, customerId, 'MOBILE', pick(brands), pick(['Galaxy S22', 'iPhone 13', 'Redmi Note 12', 'Nova 9']), iso(day, 9, 5));
    const statusPool = day > 6 ? ['DELIVERED', 'DELIVERED', 'DELIVERED', 'CANCELED'] : ['RECEIVED', 'DIAGNOSING', 'AWAITING_PARTS', 'IN_REPAIR', 'READY', 'DELIVERED'];
    const status = pick(statusPool);
    const labor = rand(4, 35) * 100000;
    const createdAt = iso(day, rand(10, 18), rand(0, 59));
    const id = randomUUID();
    const ticketNo = `DEMO-${ticketSeq++}`;
    const deliveredAt = status === 'DELIVERED' ? iso(Math.max(0, day - 1), 17) : null;
    insertTicket.run(id, ticketNo, status, pick(['NORMAL', 'HIGH']), pick(faults), 'داده نمایشی برای داشبورد', labor, ownerId, Math.random() > .4 ? techId : null,
      customerId, deviceId, status === 'RECEIVED' ? 'PENDING' : 'APPROVED', labor, status === 'RECEIVED' ? null : labor, 'COUNTER', createdAt, createdAt, deliveredAt ?? createdAt, deliveredAt);
    if (status === 'DELIVERED' || status === 'READY') {
      const invoiceId = randomUUID();
      const invoiceNo = `INV-${invoiceSeq++}`;
      const total = labor;
      const paid = status === 'DELIVERED' ? total : 0;
      insertInvoice.run(invoiceId, invoiceNo, id, customerId, total, 0, 0, 0, total, paid, status === 'DELIVERED' ? 'PAID' : 'UNPAID', ownerId, createdAt, deliveredAt ?? createdAt);
      if (status === 'DELIVERED') {
        insertPayment.run(randomUUID(), invoiceId, total, pick(['CASH', 'CARD']), invoiceNo, 'دریافت داده نمایشی', ownerId, deliveredAt ?? iso(day, 17, 20));
        STORE.prepare(`INSERT INTO finance_transactions (id,direction,business_unit,amount,method,source_type,source_id,reference,description,created_at)
          VALUES (?,?,?,?,?,?,?,?,?,?)`)
          .run(randomUUID(), 'INCOME', 'REPAIR', total, 'CASH', 'REPAIR_INVOICE', invoiceId, invoiceNo, `تسویه فاکتور ${invoiceNo}`, deliveredAt ?? createdAt);
      }
    }
  }
}

/* repair customer count also feeds store platform "customers" — fine. */

STORE.prepare("INSERT INTO store_settings (key,value_json) VALUES ('demo-analytics-seeded','{\"at\":\"" + new Date().toISOString() + "\"}')").run();
console.log('[demo-analytics] products: 8, customers: 12, orders: ~60, sim transfers: 6, wholesale: 2, repair tickets: +14, invoices/payments added.');
