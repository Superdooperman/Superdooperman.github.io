// Offline cache. The build replaces VERSION with a hash of the shipped files.
const VERSION = '43d94f6da77b';
const CACHE = `fleet-dice-${VERSION}`;
const FILES = [
  './', './index.html', './manifest.webmanifest', './src/style.css',
  './src/main.js', './src/ui.js', './src/help.js', './src/icons.js', './src/gamepad.js', './src/config.js',
  './src/engine.js', './src/rules.js', './src/table.js', './src/net.js',
  './icons/icon.svg', './icons/icon-180.png', './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png',
];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('fleet-dice-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  const key = e.request.mode === 'navigate' ? './index.html' : e.request;
  e.respondWith(caches.open(CACHE).then((c) => c.match(key, { ignoreSearch: true })).then((hit) => hit || fetch(e.request)));
});
