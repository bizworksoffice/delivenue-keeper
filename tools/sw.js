/* /tools/ だけのオフライン用。配達アプリのキャッシュ名や範囲は触らない。 */
const CACHE = 'sole-tools-v2';
const ASSETS = [
  './index.html',
  './common.css',
  './manifest.webmanifest',
  './icons/favicon-32.png',
  './icons/apple-touch-icon.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './shohizei/index.html',
  './shohizei/calc.js',
  './shohizei/manifest.webmanifest',
  './meijisho/index.html',
  './meijisho/dates.js',
  './meijisho/doc.js',
  './meijisho/manifest.webmanifest',
  './kotei/index.html',
  './kotei/money.js',
  './kotei/manifest.webmanifest'
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => key.indexOf('sole-tools-') === 0 && key !== CACHE).map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'claim') self.clients.claim();
});

function inScope(url) {
  return url.origin === self.location.origin && url.pathname.indexOf(new URL(self.registration.scope).pathname) === 0;
}

async function cached(req) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(req);
  if (hit) return hit;
  const url = new URL(req.url);
  if (url.pathname.endsWith('/')) return cache.match(url.origin + url.pathname + 'index.html');
  return null;
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (!inScope(url)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const fresh = await fetch(req);
      if (fresh && fresh.ok) cache.put(req, fresh.clone());
      return fresh;
    } catch (err) {
      const hit = await cached(req);
      if (hit) return hit;
      if (req.mode === 'navigate') {
        const fallback = await cache.match('./index.html');
        if (fallback) return fallback;
      }
      throw err;
    }
  })());
});
