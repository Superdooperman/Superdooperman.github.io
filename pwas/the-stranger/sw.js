// Offline play. Network first so a fresh copy always wins; whatever was fetched once is kept for when there is no signal.
const CACHE = 'drifter-western-v1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('drifter-western-') && k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('message', (e) => {
  const urls = e.data?.keep;
  if (!Array.isArray(urls)) return;
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    await Promise.all(urls.map(async (u) => { if (new URL(u).origin === location.origin && !(await c.match(u))) await c.add(u).catch(() => {}); }));
    e.source?.postMessage({ kept: urls.length });
  })());
});
self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    try {
      const r = await fetch(request);
      if (r.status === 200) e.waitUntil(c.put(request, r.clone()).catch(() => {}));
      return r;
    } catch (err) {
      const hit = await c.match(request, { ignoreSearch: true });
      if (hit) return hit;
      throw err;
    }
  })());
});
