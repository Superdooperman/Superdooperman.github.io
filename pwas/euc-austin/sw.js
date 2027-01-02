// Offline shell for Tiltback: Ride the Beeps. VERSION, SONGS and FILES are filled in at build time.
// Only the app, the map index and tracks.json are stored on install. Map tiles are kept as they are ridden through, songs when first played.
const VERSION = 'euc-austin-4846f6d0be93';
const SONGS = 'euc-austin-songs-8413d16f5274'; // survives app updates; changes only when the music does
const TILES = 'euc-austin-tiles', MAX_TILES = 1600; // names carry a content hash, so a stored tile is never stale; the limit only clears out old maps
const FILES = ["./","./assets/chunks/index.json","./assets/chunks/overview.json","./assets/graffiti-rider.webp","./assets/index-C8WIf8bu.css","./assets/index-DDr2QoHl.js","./assets/music/tracks.json","./assets/patches/cutoff-king.webp","./assets/patches/mosfet-murderer.webp","./assets/patches/scorpion-survivor.webp","./assets/three-DMaei2vy.js","./icons/apple-touch-icon.png","./icons/icon-192.png","./icons/icon-512.png","./icons/icon-maskable-512.png","./icons/icon.svg","./index.html","./manifest.webmanifest"];
// Past the browser's own cache: right after an update that may still hold the old page, which asks for files that are gone.
self.addEventListener('install', (e) => e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((n) => n.startsWith('euc-austin-') && n !== VERSION && n !== SONGS && n !== TILES).map((n) => caches.delete(n)))).then(() => self.clients.claim())));

/** Store a tile as the newest, and forget the oldest once there are plenty. */
async function keepTile(url, res) {
  const cache = await caches.open(TILES);
  await cache.put(url, res);
  const keys = await cache.keys();
  for (const k of keys.slice(0, Math.max(0, keys.length - MAX_TILES))) await cache.delete(k);
}
async function tile(e) {
  const hit = await caches.match(e.request.url, { cacheName: TILES });
  if (hit) return hit;
  const res = await fetch(e.request);
  if (res.ok) e.waitUntil(keepTile(e.request.url, res.clone()).catch(() => { /* storage full: just stream it */ }));
  return res;
}
// The page sends the tiles it loaded before this worker was in charge, so that even a first visit can be replayed offline.
self.addEventListener('message', (e) => e.waitUntil((async () => {
  for (const url of e.data?.tiles ?? []) { const res = (await caches.match(url, { cacheName: TILES })) ?? (await fetch(url)); if (res.ok) await keepTile(url, res); }
})().catch(() => { /* offline or full */ })));

/** Media elements ask for byte ranges, and Safari insists on a 206 in reply, so cut one from the stored file. */
async function slice(res, range) {
  const m = /^bytes=(\d*)-(\d*)$/.exec(range || '');
  if (!m || (!m[1] && !m[2])) return res;
  const b = await res.blob(), from = m[1] ? +m[1] : Math.max(0, b.size - +m[2]), to = m[1] && m[2] ? Math.min(+m[2], b.size - 1) : b.size - 1;
  if (from > to) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${b.size}` } });
  return new Response(b.slice(from, to + 1), { status: 206, headers: { 'Content-Type': res.headers.get('Content-Type') || 'audio/mpeg', 'Content-Length': String(to - from + 1), 'Content-Range': `bytes ${from}-${to}/${b.size}`, 'Accept-Ranges': 'bytes' } });
}
async function song(e) {
  const range = e.request.headers.get('range'), cache = await caches.open(SONGS), hit = await cache.match(e.request.url);
  if (hit) return slice(hit, range);
  if (range && range !== 'bytes=0-') return fetch(e.request); // a seek into a song that is not stored yet
  // One download feeds both the player and the cache. Playback starts at once and never waits for the cache.
  const res = await fetch(e.request.url), size = res.headers.get('Content-Length');
  if (res.status !== 200 || !res.body) return res;
  e.waitUntil(cache.put(e.request.url, res.clone()).catch(() => { /* storage full or song skipped: just stream it */ }));
  if (!range || !size || res.headers.get('Content-Encoding')) return res;
  return new Response(res.body, { status: 206, headers: { 'Content-Type': res.headers.get('Content-Type') || 'audio/mpeg', 'Content-Length': size, 'Content-Range': `bytes 0-${size - 1}/${size}`, 'Accept-Ranges': 'bytes' } });
}

self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  if (/\.(mp3|ogg|wav|m4a)$/i.test(u.pathname)) { e.respondWith(song(e)); return; }
  if (e.request.headers.has('range')) return;
  if (/\/chunks\/t[^/]*\.json$/.test(u.pathname)) { e.respondWith(tile(e)); return; }
  // Pages, the track list and the map index prefer the network, so an updated page never gets an index from before the update.
  const fresh = e.request.mode === 'navigate' || /\/(tracks|chunks\/index|chunks\/overview)\.json$/.test(u.pathname);
  const stored = () => caches.match(e.request, { ignoreSearch: true, ignoreVary: true }).then((r) => r || (e.request.mode === 'navigate' ? caches.match('./') : Response.error()));
  e.respondWith(fresh ? (e.request.mode === 'navigate' ? fetch(e.request.url, { cache: 'no-cache' }) : fetch(e.request)).catch(stored) : caches.match(e.request, { ignoreVary: true }).then((r) => r || fetch(e.request)));
});
