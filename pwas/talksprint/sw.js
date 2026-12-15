/* TalkSprint service worker. © 2026 Superdooperman
 * - Precaches the app shell + every ready module's JSON (small) + the default module's speaker portraits.
 * - Other modules' portraits are cached when the app first opens that language ('cache-lang' message).
 * - Audio: runtime cache-first (cached on first play; Settings can download everything).
 * - Navigation: network first, fall back to cached index.html.
 * All URLs are relative to this file, so the app works from any subfolder. */
const VERSION = 'ts-v1.5.0';
const SHELL_CACHE = 'talksprint-shell-' + VERSION;
const AUDIO_CACHE = 'talksprint-audio-v1'; // kept across versions (large, content-addressed by path)

const SHELL = [
  './', 'index.html', 'css/app.css', 'config.js', 'manifest.webmanifest', 'vendor/ts-fsrs.umd.js',
  'js/app.js', 'js/store.js', 'js/srs.js', 'js/session.js', 'js/audio.js', 'js/ui.js', 'js/recorder.js',
  'js/module-loader.js', 'js/conversation-provider.js', 'js/nav.js', 'js/lang-picker.js', 'js/screens/lang-preview.js',
  'js/screens/onboarding.js', 'js/screens/today.js', 'js/screens/path.js', 'js/screens/practice.js',
  'js/screens/speakers.js', 'js/screens/creator.js', 'js/screens/settings.js', 'js/screens/review.js',
  'js/screens/hangul.js', 'js/screens/minimal-pairs.js', 'js/screens/listening.js', 'js/screens/shadowing.js',
  'js/screens/roleplay.js', 'js/screens/grammar.js',
  'js/writing.js', 'js/screens/write.js', 'js/screens/write-blocks.js', 'js/screens/write-dictation.js', 'js/screens/speed-reading.js',
  'js/strokes/stroke-engine.js', 'js/strokes/hangul-blocks.js', 'js/strokes/stroke-canvas.js', 'js/strokes/writer.js',
  'js/strokes/hooks.js', 'js/splash.js', 'js/ui/color-picker.js',
  'img/boxart-splash.webp', 'img/boxart-hero.webp', 'img/og-image.jpg',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/apple-touch-icon-180.png', 'icons/favicon-32.png',
  'languages/index.json', 'docs/AI-PARTNER.md', 'docs/MCP-TOOLS.md',
];
const DEFAULT_FILES = ['script.json', 'sentences.json', 'phonology.json', 'grammar.json', 'register.json', 'scenarios.json', 'listening.json', 'speakers.json', 'strokes.json'];

async function fetchJSON(url) { try { const r = await fetch(url, { cache: 'no-cache' }); return r.ok ? await r.json() : null; } catch (e) { return null; } }

async function putIfOk(cache, url) {
  try { const r = await fetch(url, { cache: 'no-cache' }); if (r.ok) { await cache.put(url, r); return true; } } catch (e) { /* missing content is fine */ }
  return false;
}

/** Module JSON + speaker images listed by each ready module (content may be partial). */
async function contentUrls(imagesFor) {
  const urls = [];
  const idx = await fetchJSON('languages/index.json');
  const ready = ((idx && idx.languages) || []).filter((l) => l.status === 'ready');
  if (!imagesFor) imagesFor = ready.length ? [ready[0].code] : [];
  for (const l of ready) {
    const base = l.path || ('languages/' + l.code + '/');
    urls.push(base + 'module.json');
    const meta = await fetchJSON(base + 'module.json');
    const files = meta && meta.files ? Object.values(meta.files) : DEFAULT_FILES;
    files.forEach((f) => urls.push(base + f));
    urls.push(base + ((meta && meta.files && meta.files.strokes) || 'strokes.json')); // optional writing data
    const sp = await fetchJSON(base + ((meta && meta.files && meta.files.speakers) || 'speakers.json'));
    if (!imagesFor.includes(l.code)) continue;
    for (const s of (sp && sp.speakers) || []) {
      for (const set of Object.values(s.images || {})) for (const size of ['192', '512']) if (set && set[size]) urls.push(base + set[size]);
    }
    if (sp && sp.creator && sp.creator.manifest) urls.push(base + sp.creator.manifest);
  }
  return [...new Set(urls)];
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(SHELL_CACHE);
    await cache.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' })));
    const urls = await contentUrls();
    let i = 0;
    const worker = async () => { while (i < urls.length) await putIfOk(cache, urls[i++]); };
    await Promise.all([worker(), worker(), worker(), worker(), worker(), worker()]);
    await self.skipWaiting();
  })());
});

// The app opened a language: cache its portraits too (JSON is already precached). Idempotent.
self.addEventListener('message', (event) => {
  const d = event.data || {};
  if (d.type !== 'cache-lang' || !d.code) return;
  event.waitUntil((async () => {
    const cache = await caches.open(SHELL_CACHE);
    const urls = await contentUrls([d.code]);
    for (const u of urls) if (!(await cache.match(u))) await putIfOk(cache, u);
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith('talksprint-shell-') && k !== SHELL_CACHE).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

const isAudio = (url) => /\.(mp3|m4a|ogg|opus|wav|webm)$/i.test(url.pathname);

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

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

  if (isAudio(url)) {
    event.respondWith((async () => {
      const key = url.origin + url.pathname;
      const cache = await caches.open(AUDIO_CACHE);
      const hit = await cache.match(key);
      if (hit) return hit;
      try {
        const r = await fetch(key); // full (non-range) request so the response is cacheable
        if (r.ok && r.status === 200) cache.put(key, r.clone());
        return r;
      } catch (e) {
        return new Response('', { status: 504 });
      }
    })());
    return;
  }

  // language list: network first (a language flipping to "ready" shows up immediately), cache when offline
  if (/\/languages\/index\.json$/.test(url.pathname)) {
    event.respondWith((async () => {
      const cache = await caches.open(SHELL_CACHE);
      try {
        const r = await fetch(req, { cache: 'no-cache' });
        if (r.ok && r.status === 200) { cache.put(req, r.clone()); return r; }
        return (await cache.match(req, { ignoreSearch: true })) || r;
      } catch (e) {
        return (await cache.match(req, { ignoreSearch: true })) || new Response('', { status: 504, statusText: 'offline' });
      }
    })());
    return;
  }

  // shell + content: stale-while-revalidate (instant offline, picks up new content next load)
  event.respondWith((async () => {
    const cache = await caches.open(SHELL_CACHE);
    const hit = await cache.match(req, { ignoreSearch: true });
    const net = fetch(req).then((r) => { if (r.ok && r.status === 200) cache.put(req, r.clone()); return r; }).catch(() => null);
    if (hit) { event.waitUntil(net); return hit; }
    const r = await net;
    return r || new Response('', { status: 504, statusText: 'offline' });
  })());
});

self.addEventListener('message', (event) => {
  if (event.data === 'skipWaiting') self.skipWaiting();
});
