// In-app history: every screen navigation is a real history entry (so browser back, the iOS edge
// swipe and Android back step back one screen), and in-app back buttons know whether the previous
// entry belongs to the app. Hash routes; each entry carries {tsd: depth} in history.state.
// © 2026 Superdooperman

const SKEY = 'talksprint.navstack';
let depth = 0;          // index of the current entry among this tab's in-app entries (0 = entry point)
let stack = [];         // stack[d] = hash of the in-app entry at depth d (best effort, for goToward)
let lastHash = null;
let onRoute = () => {};
let guard = async () => true;

const hashOf = (route) => '#/' + String(route).replace(/^#?\/?/, '');
function persist() { try { sessionStorage.setItem(SKEY, JSON.stringify(stack.slice(0, depth + 1))); } catch (e) { /* private mode */ } }

/** Logical parent of a route (used when there is no in-app entry to go back to). */
export function parentOf(name, args) {
  const a = args || [];
  switch (name) {
    case 'review': case 'learn': case 'shadowing': case 'lang': return 'today';
    case 'hangul': return a.length ? 'hangul' : 'practice';
    case 'pairs': return a.length ? 'pairs' : 'practice';
    case 'listening': return a.length ? 'listening' : 'practice';
    case 'roleplay': return 'roleplays';
    case 'roleplays': case 'grammar': case 'soundchanges': return 'practice';
    case 'speaker': case 'creator': return 'speakers';
    case 'write':
      if (!a.length) return 'practice';
      if (a[0] === 'blocks' && a.length > 1) return 'write/blocks';
      return 'write';
    default: return 'today';
  }
}

export function init(renderFn) {
  onRoute = renderFn;
  try { stack = JSON.parse(sessionStorage.getItem(SKEY) || '[]'); } catch (e) { stack = []; }
  if (!Array.isArray(stack)) stack = [];
  const st = history.state;
  if (st && typeof st.tsd === 'number') depth = st.tsd;
  else { depth = 0; history.replaceState({ tsd: 0 }, '', location.href); }
  stack[depth] = location.hash; stack.length = depth + 1; persist();
  lastHash = location.hash;
  window.addEventListener('popstate', () => sync(true));
  window.addEventListener('hashchange', () => sync(false));
}

/** Browser-driven navigation (back/forward, typed hash, plain <a href="#/..."> links). */
function sync(fromPop) {
  if (!fromPop && location.hash === lastHash) return; // popstate already handled this one
  const st = history.state;
  if (st && typeof st.tsd === 'number') depth = st.tsd;
  else { depth += 1; history.replaceState({ tsd: depth }, '', location.href); stack.length = depth; }
  stack[depth] = location.hash; persist();
  lastHash = location.hash;
  onRoute();
}

export function go(route, opts) {
  const target = hashOf(route);
  if (opts && opts.replace) {
    history.replaceState({ tsd: depth }, '', target);
  } else if (location.hash === target) {
    lastHash = target; onRoute(); return;
  } else {
    depth += 1;
    history.pushState({ tsd: depth }, '', target);
    stack.length = depth;
  }
  stack[depth] = target; persist();
  lastHash = target;
  onRoute();
}

export function canGoBack() { return depth > 0; }

/** Return to `route`: pop if it is the previous entry, else replace (no history pile-up). */
export function goToward(route) {
  if (depth > 0 && stack[depth - 1] === hashOf(route)) history.back();
  else go(route, { replace: true });
}

/** Screens can veto/confirm leaving (mid-activity). fn() -> Promise<boolean>. */
export function setGuard(fn) { guard = fn; }

/** In-app back/close: previous in-app entry if there is one, else the logical parent (replace). */
export async function back(parent) {
  if (!(await guard())) return;
  if (depth > 0) history.back();
  else go(parent || 'today', { replace: true });
}

export function depthNow() { return depth; }
