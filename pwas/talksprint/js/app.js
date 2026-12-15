// TalkSprint — app shell: boot, hash router, sprint flow, activity clock. © 2026 Superdooperman
import * as store from './store.js';
import * as srs from './srs.js';
import * as session from './session.js';
import * as audio from './audio.js';
import { loadIndex, loadModule } from './module-loader.js';
import { h, toast, debugMode } from './ui.js';

const SCREENS = {
  onboarding: () => import('./screens/onboarding.js'),
  today: () => import('./screens/today.js'),
  path: () => import('./screens/path.js'),
  practice: () => import('./screens/practice.js'),
  speakers: () => import('./screens/speakers.js'),
  speaker: () => import('./screens/speakers.js'),
  creator: () => import('./screens/creator.js'),
  settings: () => import('./screens/settings.js'),
  review: () => import('./screens/review.js'),
  learn: () => import('./screens/review.js'),
  hangul: () => import('./screens/hangul.js'),
  pairs: () => import('./screens/minimal-pairs.js'),
  soundchanges: () => import('./screens/minimal-pairs.js'),
  listening: () => import('./screens/listening.js'),
  shadowing: () => import('./screens/shadowing.js'),
  roleplays: () => import('./screens/roleplay.js'),
  roleplay: () => import('./screens/roleplay.js'),
  grammar: () => import('./screens/grammar.js'),
};
const TABS = { today: 'today', path: 'path', practice: 'practice', speakers: 'speakers', speaker: 'speakers', creator: 'speakers', settings: 'settings' };

const view = document.getElementById('view');
const tabbar = document.getElementById('tabbar');

export const app = {
  index: [],
  mod: null,
  route: null,
  sprint: false,
  store, srs, session, audio,
  go(route, opts) {
    const target = '#/' + route.replace(/^#?\/?/, '');
    if (opts && opts.replace) { history.replaceState(null, '', target); render(); }
    else if (location.hash === target) render();
    else location.hash = target;
  },
  rerender() { render(); },
  /** A screen finished a planned step. In sprint mode continue to the next step. */
  finish(stepId) {
    if (stepId) store.markStep(stepId);
    store.flush();
    if (app.sprint) {
      const next = session.plan(app.mod).find((s) => !s.done);
      if (next) { toast('Nice! Next: ' + next.title); app.go(next.route); return; }
      app.sprint = false;
      toast('Sprint complete — great work! 🎉', 3000);
    }
    app.go('today');
  },
  startSprint() {
    const next = session.plan(app.mod).find((s) => !s.done);
    if (!next) { toast('Everything for today is done ✓'); return; }
    app.sprint = true;
    app.go(next.route);
  },
  async switchLanguage(code) {
    const entry = app.index.find((l) => l.code === code && l.status === 'ready');
    if (!entry) return false;
    store.setSetting('lang', code);
    store.progress(code);
    app.mod = await loadModule(entry);
    audio.setModule(app.mod);
    window.dispatchEvent(new CustomEvent('talksprint:module', { detail: app.mod }));
    return true;
  },
};

let current = null; // {destroy?}
let renderSeq = 0;

function parseHash() {
  const raw = (location.hash || '').replace(/^#\/?/, '');
  const [pathPart, query] = raw.split('?');
  const parts = pathPart.split('/').filter(Boolean).map(decodeURIComponent);
  const params = new URLSearchParams(query || '');
  return { name: parts[0] || 'today', args: parts.slice(1), params, raw };
}

async function render() {
  const seq = ++renderSeq;
  const r = parseHash();
  let name = r.name;
  if (!store.settings().onboarded || !app.mod) name = 'onboarding';
  if (!SCREENS[name]) name = 'today';
  if (current && current.destroy) { try { current.destroy(); } catch (e) { console.warn(e); } }
  current = null;
  audio.stop();
  // leaving the activity flow for a main tab ends sprint mode
  if (TABS[name] === name) app.sprint = false;
  let modu;
  try { modu = await SCREENS[name](); } catch (e) { console.error('screen load failed', e); return; }
  if (seq !== renderSeq) return;
  app.route = Object.assign({}, r, { name });
  const tab = TABS[name];
  tabbar.hidden = !tab || name === 'onboarding';
  document.body.classList.toggle('no-tabs', tabbar.hidden);
  for (const a of tabbar.querySelectorAll('a')) a.classList.toggle('active', a.dataset.tab === tab);
  let out;
  try { out = await modu.render(app, app.route); } catch (e) {
    console.error(e);
    out = h('div.screen', null, h('div.card.empty', null, h('h2', null, 'Something went wrong'), h('p', null, String(e && e.message || e)), h('a.btn.primary', { href: '#/today' }, 'Back to Today')));
  }
  if (seq !== renderSeq) { if (out && out.destroy) out.destroy(); return; }
  const el = out instanceof Node ? out : out && out.el;
  current = out instanceof Node ? null : out;
  view.replaceChildren(el);
  view.dataset.screen = name;
  document.body.dataset.screen = name;
  if (!(r.params && r.params.get('keepScroll'))) window.scrollTo(0, 0);
}

// ---------- activity clock (minutes today/total) ----------
let lastInteraction = Date.now();
['pointerdown', 'keydown', 'touchstart'].forEach((ev) => window.addEventListener(ev, () => { lastInteraction = Date.now(); }, { passive: true }));
setInterval(() => {
  if (document.visibilityState === 'visible' && Date.now() - lastInteraction < 90000 && store.settings().onboarded) store.addActiveMs(15000);
}, 15000);

// ---------- test/debug hooks ----------
function installHooks() {
  const ro = {
    getState: () => JSON.parse(JSON.stringify(store.getState())),
    now: () => store.now(),
    counts: () => (app.mod ? app.mod.counts : null),
    plan: () => (app.mod ? session.plan(app.mod) : []),
    module: () => app.mod,
    version: '1',
  };
  if (debugMode()) {
    Object.assign(ro, {
      ffDays: (n) => { store.ffDays(n); render(); return store.now(); },
      srs, store, session, app,
    });
  }
  window.__ts = ro;
}

async function boot() {
  installHooks();
  app.index = await loadIndex();
  const s = store.settings();
  if (s.lang) {
    const ok = await app.switchLanguage(s.lang);
    if (!ok) { store.setSetting('onboarded', false); }
  }
  window.addEventListener('hashchange', render);
  await render();
  document.documentElement.classList.add('ready');
  if (debugMode()) {
    import('../debug-panel.js').then((m) => m.install(app)).catch((e) => console.warn('debug panel failed', e));
  }
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('./sw.js').catch((e) => console.warn('SW registration failed', e));
  }
}

window.addEventListener('beforeunload', () => store.flush());
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') store.flush(); });

boot();
