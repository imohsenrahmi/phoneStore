/* Afshar unified commerce + repair PWA shell. API responses are never cached. */
const CACHE_VERSION = 'afshar-pwa-v21-unified-forms-images';
const APP_SHELL = [
  '/', '/index.html', '/offline.html', '/offline.css', '/manifest.webmanifest',
  '/icons/icon.svg', '/icons/icon-maskable.svg', '/icons/afshar-mark.svg', '/icons/icon-192.png',
  '/icons/icon-512.png', '/icons/icon-maskable-512.png', '/icons/apple-touch-icon.png',
    '/images/lux/lux-hero-welcome.webp', '/images/lux/lux-hero-store.webp',
  '/images/lux/lux-hero-sim.webp', '/images/lux/lux-hero-repair.webp',
  '/images/lux/lux-card-store.webp', '/images/lux/lux-card-sim.webp',
  '/images/lux/lux-card-repair.webp', '/images/lux/lux-showroom.webp',
  '/images/lux/lux-workbench.webp',
  '/images/products/phones-tablets.webp', '/images/products/audio-wearables.webp',
  '/images/products/cases-protection.webp', '/images/products/power-charging.webp',
  '/images/repair-workbench.webp',
  '/fonts/AfsharArabic-400.woff2', '/fonts/AfsharArabic-500.woff2',
  '/fonts/AfsharArabic-600.woff2', '/fonts/AfsharArabic-700.woff2',
  '/fonts/AfsharArabic-800.woff2', '/fonts/AfsharArabic-900.woff2',
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_VERSION);
    await Promise.all(APP_SHELL.map(async (path) => {
      try {
        const response = await fetch(path, { cache: 'reload' });
        if (response.ok) await cache.put(path, response);
      } catch { /* keep install resilient when an optional asset is unavailable */ }
    }));
    try {
      const response = await fetch('/index.html', { cache: 'reload' });
      if (response.ok) {
        await cache.put('/index.html', response.clone());
        const html = await response.text();
        const assets = [...html.matchAll(/(?:src|href)="(\/assets\/[^\"]+)"/g)].map((match) => match[1]);
        await Promise.all(assets.map(async (asset) => {
          try {
            const assetResponse = await fetch(asset, { cache: 'reload' });
            if (assetResponse.ok) await cache.put(asset, assetResponse);
          } catch { /* a failed optional chunk must not block installation */ }
        }));
      }
    } catch { /* a previously cached shell may still be used */ }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => key.startsWith('afshar-') && key !== CACHE_VERSION).map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') void self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;

  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const response = await fetch(request);
        if (response.ok) {
          const cache = await caches.open(CACHE_VERSION);
          await cache.put('/index.html', response.clone());
        }
        return response;
      } catch {
        return (await caches.match('/offline.html')) || (await caches.match('/index.html')) || Response.error();
      }
    })());
    return;
  }

  const isAppAsset = url.pathname.startsWith('/assets/') || url.pathname.startsWith('/images/') ||
    url.pathname.startsWith('/fonts/') || url.pathname.startsWith('/icons/') ||
    APP_SHELL.includes(url.pathname);
  if (!isAppAsset) return;

  event.respondWith((async () => {
    const cached = await caches.match(request);
    if (cached) {
      event.waitUntil((async () => {
        try {
          const fresh = await fetch(request);
          if (fresh.ok) {
            const cache = await caches.open(CACHE_VERSION);
            await cache.put(request, fresh.clone());
          }
        } catch { /* cached version remains available offline */ }
      })());
      return cached;
    }
    try {
      const response = await fetch(request);
      if (response.ok) {
        const cache = await caches.open(CACHE_VERSION);
        await cache.put(request, response.clone());
      }
      return response;
    } catch { return Response.error(); }
  })());
});
