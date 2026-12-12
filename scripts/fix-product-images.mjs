// One-off: map demo products to their new dedicated images in the live dev DB.
import Database from 'better-sqlite3';
const STORE = new Database('./data/afshar-store.sqlite');
STORE.pragma('journal_mode = WAL');
const map = {
  'phone-samsung-a55': '/images/products/phone-samsung-a55.webp',
  'phone-iphone-15-pro': '/images/products/phone-iphone-15-pro.webp',
  'phone-redmi-note13': '/images/products/phone-redmi-note13.webp',
  'acc-airpods': '/images/products/acc-airpods.webp',
  'acc-powerbank-20k': '/images/products/acc-powerbank-20k.webp',
  'acc-silicone-case': '/images/products/acc-silicone-case.webp',
  'acc-fast-charger-65': '/images/products/acc-charger-65w.webp',
  'acc-smartwatch-fit': '/images/products/acc-smartwatch-fit.webp',
};
const tx = STORE.transaction(() => {
  for (const [slug, img] of Object.entries(map)) {
    const r = STORE.prepare('UPDATE products SET image=?, updated_at=CURRENT_TIMESTAMP WHERE slug=?').run(img, slug);
    console.log(slug, '→', img, `(rows: ${r.changes})`);
  }
  // sample order items keep a coherent look too
  const o = STORE.prepare("UPDATE order_items SET image='/images/products/acc-powerbank-20k.webp' WHERE image='/images/products/power-charging.webp'").run();
  console.log('order_items updated:', o.changes);
});
tx();
console.log('done');
