// Convert generated 1024px PNGs to optimized 800px WEBP + build one contact sheet for review.
import sharp from '/home/z/my-project/node_modules/sharp/lib/index.js';
import fs from 'node:fs';
import path from 'node:path';

const RAW = '/tmp/prodgen';
const OUT = '/home/z/my-project/workspace/afshar-next/public/images/products';
const names = ['phone-samsung-a55','phone-iphone-15-pro','phone-redmi-note13','acc-airpods','acc-powerbank-20k','acc-silicone-case','acc-charger-65w','acc-smartwatch-fit'];

const tiles = [];
for (const n of names) {
  const src = path.join(RAW, `${n}.png`);
  const dst = path.join(OUT, `${n}.webp`);
  const buf = await sharp(src).resize(800, 800, { fit: 'cover' }).webp({ quality: 82 }).toBuffer();
  fs.writeFileSync(dst, buf);
  tiles.push(await sharp(src).resize(320, 320, { fit: 'cover' }).toBuffer());
  console.log(n, (buf.length / 1024).toFixed(0) + 'KB');
}

// contact sheet 4x2
const sheet = sharp({ create: { width: 1280, height: 640, channels: 3, background: '#ffffff' } });
await sheet.composite(tiles.map((t, i) => ({ input: t, left: (i % 4) * 320, top: Math.floor(i / 4) * 320 })))
  .jpeg({ quality: 80 }).toFile('/tmp/render/products-sheet.jpg');
console.log('sheet done');
