/* EdgeTable service worker. © 2026 Superdooperman
 * Precaches the offline app shell. All URLs are relative to this file, so the app works from any
 * subfolder (e.g. /pwas/edgetable/) and on localhost. Navigation is network-first with the cached
 * index.html as offline fallback; other shell files are cache-first, refreshed in the background. */
const VERSION = 'et-v1.4.0';
const SHELL_CACHE = 'edgetable-shell-' + VERSION;

const SHELL = [
  './', 'index.html', 'manifest.webmanifest', 'config.js', 'css/app.css',
  'js/app.js', 'js/views.js', 'js/ui.js', 'js/dice.js', 'js/rules.js', 'js/protocol.js', 'js/transport.js',
  'js/store.js', 'js/packs.js', 'js/backup.js', 'js/summary.js',
  'js/map.js', 'js/mapview.js', 'js/mapui.js', 'js/mapimage.js', 'js/tokens.js', 'js/tutorial.js', 'js/wizard.js', 'js/fieldguide.js',
  'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png',
  'icons/apple-touch-icon-180.png', 'icons/favicon-32.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(SHELL_CACHE);
    await cache.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' })));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith('edgetable-shell-') && k !== SHELL_CACHE).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // relay WebSockets and anything cross-origin pass through

  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const r = await fetch(req);
        if (r.ok) { const c = await caches.open(SHELL_CACHE); c.put('index.html', r.clone()); }
        return r;
      } catch (e) {
        const c = await caches.open(SHELL_CACHE);
        return (await c.match('index.html')) || (await c.match('./')) || new Response('Offline', { status: 503 });
      }
    })());
    return;
  }

  event.respondWith((async () => {
    const cache = await caches.open(SHELL_CACHE);
    const hit = await cache.match(req, { ignoreSearch: true });
    const refresh = fetch(req).then((r) => { if (r.ok && r.type === 'basic') cache.put(req, r.clone()); return r; }).catch(() => null);
    if (hit) { event.waitUntil(refresh); return hit; }
    const r = await refresh;
    return r || new Response('', { status: 504, statusText: 'Offline' });
  })());
});
