// Box-art splash overlay (markup + once-per-session check live in index.html so it paints before any JS module).
// Stays at least ~1.2 s, until the language module has loaded, and never longer than 2.5 s; tap / key skips.
// ?splash=hold keeps it up until tapped (screenshots / tests). © 2026 Superdooperman
const MIN_MS = 1200, MAX_MS = 2500;
let el = null, ready = false, done = false, hold = false;

function dismiss() {
  if (done || !el) return;
  done = true;
  el.classList.add('out'); // pointer-events: none immediately, then fade
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  setTimeout(() => { if (el) el.remove(); el = null; }, reduce ? 0 : 480);
}

function check() {
  if (done || hold) return;
  const t = performance.now();
  if (t >= MAX_MS || (ready && t >= MIN_MS)) dismiss();
}

export function init() {
  el = document.getElementById('splash');
  if (!el) { done = true; return; }
  hold = new URLSearchParams(location.search).get('splash') === 'hold';
  el.addEventListener('click', dismiss);
  el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape') { e.preventDefault(); dismiss(); } });
  if (!hold) {
    setTimeout(check, Math.max(0, MIN_MS - performance.now()) + 10);
    setTimeout(check, Math.max(0, MAX_MS - performance.now()));
  }
}

/** The app (and its language module) finished loading. */
export function loaded() { ready = true; check(); }
