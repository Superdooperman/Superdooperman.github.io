// Service worker: versioned cache + precache list. Bump VERSION (and js/version.js) on every release.
const VERSION = 'v1.1.3';
const CACHE = 'shaken-not-cast-' + VERSION;
const PRECACHE = [
  './',
  'index.html',
  'style.css',
  'manifest.webmanifest',
  'icons/icon-32.png',
  'icons/icon-180.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'art/box-art.jpg',
  'art/box-art-og.jpg',
  'audio/core.js',
  'audio/music.js',
  'audio/sfx.js',
  'audio/music/bond-loop-casino.ogg',
  'audio/music/bond-loop-casino.mp3',
  'audio/music/bond-loop-chase.ogg',
  'audio/music/bond-loop-chase.mp3',
  'audio/music/bond-sting-complete.ogg',
  'audio/music/bond-sting-complete.mp3',
  'js/main.js',
  'js/version.js',
  'js/engine/palette.js',
  'js/engine/font.js',
  'js/engine/gfx.js',
  'js/engine/input.js',
  'js/engine/ui.js',
  'js/engine/game.js',
  'js/logic/rng.js',
  'js/logic/levels.js',
  'js/logic/save.js',
  'js/logic/eggs.js',
  'js/logic/endings.js',
  'js/logic/cards.js',
  'js/logic/ski.js',
  'js/logic/car.js',
  'js/logic/stealth.js',
  'js/logic/jetpack.js',
  'js/art/chars.js',
  'js/art/props.js',
  'js/art/sets.js',
  'js/data/script.js',
  'js/scenes/menus.js',
  'js/scenes/story.js',
  'js/scenes/title.js',
  'js/scenes/map.js',
  'js/scenes/level.js',
  'js/scenes/monte.js',
  'js/scenes/alps.js',
  'js/scenes/london.js',
  'js/scenes/lagoon.js',
  'js/scenes/volcano.js',
  'js/scenes/audition.js',
  'js/scenes/casting.js',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith('shaken-not-cast-') && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    caches.match(req, { ignoreSearch: true }).then(hit => hit || fetch(req).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match('index.html'))),
  );
});
