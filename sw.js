/* Delivenue Keeperのオフライン用。アプリのファイルと、レシート読み取りで使うCDNだけを保存する。 */
const CACHE = 'avenis-techou-v40';
const TILE_CACHE = 'delivenue-tiles-v1';
const TILE_CAP = 160;
const ASSETS = [
  './',
  './index.html',
  './privacy.html',
  './manifest.webmanifest',
  './icon-192.png',
  './icon-512.png',
  './apple-touch-icon.png',
  './favicon-32.png',
  './favicon-16.png',
  './icons/delivenue-192.png',
  './icons/delivenue-512.png',
  './icons/delivenue-maskable-512.png',
  './icons/delivenue-light-192.png',
  './icons/delivenue-light-512.png',
  './icons/delivenue-light-180.png',
  './icons/delivenue-light-32.png',
  './sns_scooters.json',
  './icons/orange.svg', './icons/orange-192.png', './icons/orange-512.png',
  './icons/mint.svg', './icons/mint-192.png', './icons/mint-512.png',
  './icons/badge.svg', './icons/badge-192.png', './icons/badge-512.png',
  './icons/mono.svg', './icons/mono-192.png', './icons/mono-512.png',
  './icons/bicycle.svg', './icons/bicycle-192.png', './icons/bicycle-512.png',
  './icons/kei.svg', './icons/kei-192.png', './icons/kei-512.png',
  './icons/avenis-box-32.png', './icons/avenis-box-180.png', './icons/avenis-box-192.png', './icons/avenis-box-512.png',
  './icons/avenis-plain-32.png', './icons/avenis-plain-180.png', './icons/avenis-plain-192.png', './icons/avenis-plain-512.png',
  './icons/avenis-standard-32.png', './icons/avenis-standard-180.png', './icons/avenis-standard-192.png', './icons/avenis-standard-512.png',
  './icons/avenis-large-32.png', './icons/avenis-large-180.png', './icons/avenis-large-192.png', './icons/avenis-large-512.png',
  './icons/avenis-band-32.png', './icons/avenis-band-180.png', './icons/avenis-band-192.png', './icons/avenis-band-512.png',
  './icons/logo-sport.png', './icons/logo-step.png', './icons/logo-bicycle.png', './icons/logo-kei.png',
  './icons/logo-sport-ink.png', './icons/logo-step-ink.png', './icons/logo-bicycle-ink.png', './icons/logo-kei-ink.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((key) => {
        if (key === CACHE || key === TILE_CACHE) return false;
        if (key.indexOf('avenis-techou-full') === 0 || key.indexOf('delivenue-full-tiles') === 0) return false;
        return key.indexOf('avenis-techou-v') === 0 || key.indexOf('delivenue-tiles-') === 0;
      }).map((key) => caches.delete(key)));
      await self.clients.claim();
    })()
  );
});

function ocrUpstream(url) {
  const path = url.pathname;
  const coreAt = path.indexOf('/ocr-proxy/core/');
  if (coreAt >= 0) {
    return 'https://cdn.jsdelivr.net/npm/tesseract.js-core@v5.1.1/' + path.slice(coreAt + '/ocr-proxy/core/'.length) + url.search;
  }
  if (path.endsWith('/ocr-proxy/worker.min.js')) {
    return 'https://cdn.jsdelivr.net/npm/tesseract.js@v5.1.1/dist/worker.min.js';
  }
  if (path.endsWith('/ocr-proxy/tessdata/jpn.traineddata.gz')) {
    return 'https://cdn.jsdelivr.net/npm/@tesseract.js-data/jpn/4.0.0_best_int/jpn.traineddata.gz';
  }
  if (path.endsWith('/ocr-proxy/tessdata/eng.traineddata.gz')) {
    return 'https://cdn.jsdelivr.net/npm/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz';
  }
  return '';
}

async function sameOriginBody(response) {
  const headers = new Headers(response.headers);
  return new Response(await response.arrayBuffer(), { status: response.status, statusText: response.statusText, headers });
}
async function networkFirst(req, upstream) {
  const cache = await caches.open(CACHE);
  try {
    const fetched = await fetch(upstream || req);
    const fresh = upstream ? await sameOriginBody(fetched) : fetched;
    if (fresh && fresh.ok) cache.put(req, fresh.clone());
    return fresh;
  } catch (err) {
    const cached = await caches.match(req);
    if (cached) return cached;
    throw err;
  }
}

let timerArm = null;
self.addEventListener('message', (event) => {
  const data = event.data || {};
  if (data.type === 'timer-clear') {
    if (timerArm) clearTimeout(timerArm);
    timerArm = null;
    return;
  }
  if (data.type !== 'timer-arm') return;
  if (timerArm) clearTimeout(timerArm);
  const at = Number(data.at);
  if (!Number.isFinite(at)) return;
  const wait = Math.min(Math.max(0, at - Date.now()), 2147483647);
  timerArm = setTimeout(() => {
    timerArm = null;
    self.registration.showNotification(data.title || '稼働時間', {
      body: data.body || '',
      tag: data.tag || 'keeper-timer',
      renotify: true,
      lang: 'ja',
      icon: './icon-192.png'
    }).catch(() => {});
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      list.forEach((client) => client.postMessage({ type: 'timer-fired', tag: data.tag || '' }));
    });
  }, wait);
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === self.location.origin && url.pathname.indexOf('/full/') >= 0) return;
  if (url.origin === self.location.origin && url.pathname.indexOf('/dev/') >= 0) return;
  if (url.hostname === 'tile.openstreetmap.org') {
    event.respondWith((async () => {
      const cache = await caches.open(TILE_CACHE);
      const hit = await cache.match(req);
      if (hit) return hit;
      const fresh = await fetch(req);
      if (fresh && fresh.ok) {
        await cache.put(req, fresh.clone());
        const keys = await cache.keys();
        if (keys.length > TILE_CAP) await cache.delete(keys[0]);
      }
      return fresh;
    })());
    return;
  }
  if (url.hostname === 'cdn.jsdelivr.net' || url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com' || url.hostname === 'www.jma.go.jp' || url.hostname === 'mreversegeocoder.gsi.go.jp' || url.hostname === 'unpkg.com') {
    event.respondWith(networkFirst(req));
    return;
  }
  const upstream = ocrUpstream(url);
  if (upstream) {
    event.respondWith(networkFirst(req, upstream));
    return;
  }
  if (url.origin === self.location.origin && url.pathname.endsWith('/announcements.json')) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE);
      try {
        const fresh = await fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' });
        if (fresh && fresh.ok) await cache.put(req, fresh.clone());
        return fresh;
      } catch (err) {
        const cached = await cache.match(req);
        if (cached) return cached;
        throw err;
      }
    })());
    return;
  }
  if (url.origin !== self.location.origin) return;
  event.respondWith((async () => {
    try {
      const fresh = await fetch(req);
      if (fresh && fresh.ok) {
        const cache = await caches.open(CACHE);
        cache.put(req, fresh.clone());
      }
      return fresh;
    } catch (err) {
      const cached = await caches.match(req);
      if (cached) return cached;
      if (req.mode === 'navigate') {
        return (await caches.match('./index.html')) || (await caches.match('./'));
      }
      throw err;
    }
  })());
});
