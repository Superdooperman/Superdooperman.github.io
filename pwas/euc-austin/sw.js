// Offline shell for EUC Austin. VERSION, SONGS and FILES are filled in at build time.
// The app, every map tile and tracks.json are stored on install. Songs are stored one at a time, when first played.
const VERSION = 'euc-austin-b67ae04305f3';
const SONGS = 'euc-austin-songs-8413d16f5274'; // survives app updates; changes only when the music does
const FILES = ["./","./assets/chunks/index.json","./assets/chunks/t-1_-1.c497a382.json","./assets/chunks/t-1_-2.eef0a5a5.json","./assets/chunks/t-1_-3.3521aebe.json","./assets/chunks/t-1_0.c7445abb.json","./assets/chunks/t-1_1.7a7bd96e.json","./assets/chunks/t-1_2.924e3990.json","./assets/chunks/t-2_-1.997e0564.json","./assets/chunks/t-2_-2.0af79ce3.json","./assets/chunks/t-2_-3.a7d51a42.json","./assets/chunks/t-2_0.58dad3ed.json","./assets/chunks/t-2_1.57cd6d18.json","./assets/chunks/t-2_2.6534f236.json","./assets/chunks/t-3_-1.e9b5cdee.json","./assets/chunks/t-3_-2.951ac49a.json","./assets/chunks/t-3_-3.fc23e16b.json","./assets/chunks/t-3_0.243ad0ff.json","./assets/chunks/t-3_1.b3231ac3.json","./assets/chunks/t-3_2.ae61ea63.json","./assets/chunks/t-4_-1.5cc99953.json","./assets/chunks/t-4_-2.33ef6148.json","./assets/chunks/t-4_-3.b75f572f.json","./assets/chunks/t-4_0.5f95bded.json","./assets/chunks/t-4_1.19f3673e.json","./assets/chunks/t-4_2.58036dee.json","./assets/chunks/t-5_-1.389fe374.json","./assets/chunks/t-5_-2.ac8483f7.json","./assets/chunks/t-5_-3.998104d5.json","./assets/chunks/t-5_0.1fe3aada.json","./assets/chunks/t-5_1.2f6afa83.json","./assets/chunks/t-5_2.a8fa74f9.json","./assets/chunks/t-6_-1.95b666f5.json","./assets/chunks/t-6_-2.7f13bb4c.json","./assets/chunks/t-6_-3.5126b95a.json","./assets/chunks/t-6_0.a30fe0ba.json","./assets/chunks/t-6_1.0247d8ae.json","./assets/chunks/t-6_2.9936d270.json","./assets/chunks/t0_-1.4d6a8095.json","./assets/chunks/t0_-2.cfe242a7.json","./assets/chunks/t0_-3.1750da11.json","./assets/chunks/t0_0.fbefff0a.json","./assets/chunks/t0_1.043fe3f5.json","./assets/chunks/t0_2.a699a2db.json","./assets/chunks/t1_-1.55cedfeb.json","./assets/chunks/t1_-2.c8b7a540.json","./assets/chunks/t1_-3.bc73d00c.json","./assets/chunks/t1_0.8bdedb16.json","./assets/chunks/t1_1.276e753c.json","./assets/chunks/t1_2.2187f398.json","./assets/chunks/t2_-1.e4e5f464.json","./assets/chunks/t2_-2.48519f87.json","./assets/chunks/t2_-3.d44421d7.json","./assets/chunks/t2_0.c37a53d0.json","./assets/chunks/t2_1.bd1f42e0.json","./assets/chunks/t2_2.3e3dfc70.json","./assets/chunks/t3_-1.aeac2f55.json","./assets/chunks/t3_-2.aff870f9.json","./assets/chunks/t3_-3.aceee5e6.json","./assets/chunks/t3_0.b4496931.json","./assets/chunks/t3_1.992a7176.json","./assets/chunks/t3_2.7a0ca794.json","./assets/chunks/t4_-1.4daf8624.json","./assets/chunks/t4_-2.531c8e42.json","./assets/chunks/t4_-3.6aa7ca1b.json","./assets/chunks/t4_0.4bd79c6e.json","./assets/chunks/t4_1.52a7a4ab.json","./assets/chunks/t4_2.a9630994.json","./assets/chunks/t5_-1.8e9f772a.json","./assets/chunks/t5_-2.09d26ef1.json","./assets/chunks/t5_-3.c505330d.json","./assets/chunks/t5_0.3d989ecd.json","./assets/chunks/t5_1.a8d31f1f.json","./assets/chunks/t5_2.ddc165f1.json","./assets/index-BExuMtLg.css","./assets/index-f1niKwgT.js","./assets/music/tracks.json","./assets/three-CkFTlb6q.js","./icons/icon-192.png","./icons/icon-512.png","./icons/icon-maskable-512.png","./icons/icon.svg","./index.html","./manifest.webmanifest"];
self.addEventListener('install', (e) => e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((n) => n.startsWith('euc-austin-') && n !== VERSION && n !== SONGS).map((n) => caches.delete(n)))).then(() => self.clients.claim())));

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
  // Pages and the track list prefer the network so updates show up; everything else belongs to this version.
  const fresh = e.request.mode === 'navigate' || u.pathname.endsWith('/tracks.json');
  e.respondWith(fresh ? fetch(e.request).catch(() => caches.match(e.request, { ignoreSearch: true, ignoreVary: true }).then((r) => r || caches.match('./'))) : caches.match(e.request, { ignoreVary: true }).then((r) => r || fetch(e.request)));
});
