/* 開発者版（/dev/）用。レシート・売上画面・オファー画面の読み取りで使う ocr-proxy だけを CDN から取り次ぐ。ほかの通信はそのまま通す。 */
const CACHE = 'avenis-techou-dev-ocr-v2';

self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((key) => key.indexOf('avenis-techou-dev-ocr-') === 0 && key !== CACHE).map((key) => caches.delete(key)));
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

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const upstream = ocrUpstream(new URL(req.url));
  if (!upstream) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const fetched = await fetch(upstream);
      if (fetched && fetched.ok) {
        const headers = new Headers(fetched.headers);
        const body = await fetched.arrayBuffer();
        const fresh = new Response(body, { status: fetched.status, statusText: fetched.statusText, headers });
        cache.put(req, fresh.clone());
        return fresh;
      }
    } catch (err) { /* fall back to cache */ }
    const cached = await cache.match(req);
    if (cached) return cached;
    return new Response('', { status: 504 });
  })());
});
