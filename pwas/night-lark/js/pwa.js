// M5 PWA: the service worker is registered only by a built copy (tools/build-beta.mjs marks
// <html data-build="beta">, with --test data-build="test", with --main data-build="main": the
// main-site page at /pwas/night-lark/, v2-main Nov 9 2026), never by the dev page or a
// --local-art build, so dev reloads never serve stale files. ?nosw skips it. sw.js sits next to
// index.html, so its scope is the folder the build is served from.
//
// nl-lark r7: a returning tab could show the new HTML (network-first) while still running old
// cache-first JS from the previous worker; clients.claim() takes over fetches but cannot swap JS
// that is already parsed. So when a new worker takes control of a page that already had one
// (a deploy, not the very first install), reload once. A sessionStorage flag guards it: the page
// that a reload brought up clears the flag and does not reload again, so it can never loop.
export const SW_RELOAD_KEY = 'nightlark.swReloaded';

function flagStore(store) {
  try { return store ?? globalThis.sessionStorage ?? null; } catch { return null; } // private mode can throw
}

export function registerServiceWorker(doc = globalThis.document, nav = globalThis.navigator, loc = globalThis.location, store) {
  if (!doc || !nav || !('serviceWorker' in nav)) return false;
  if (!['beta', 'test', 'main'].includes(doc.documentElement.dataset.build)) return false;
  if (loc && new URLSearchParams(loc.search).has('nosw')) return false;
  watchControllerChange(nav, loc, flagStore(store));
  nav.serviceWorker.register('./sw.js', { scope: './' }).catch(() => { /* offline play just isn't cached */ });
  return true;
}

/** Reload once when a new worker takes over a page an older worker controlled. Returns whether a
 *  listener was installed (false: this page is the reload, or nothing could listen). */
export function watchControllerChange(nav, loc, store) {
  const sw = nav && nav.serviceWorker;
  if (!sw || typeof sw.addEventListener !== 'function') return false;
  let justReloaded = false;
  try { justReloaded = !!store && store.getItem(SW_RELOAD_KEY) === '1'; if (justReloaded) store.removeItem(SW_RELOAD_KEY); } catch { /* no storage */ }
  if (justReloaded) return false; // this page is the reload: never chain another one from it
  const hadController = !!sw.controller; // first install: the page came from the network, nothing stale
  let done = false;
  sw.addEventListener('controllerchange', () => {
    if (done || !hadController || !store) return; // no flag to guard with: never risk a loop
    done = true;
    try { store.setItem(SW_RELOAD_KEY, '1'); } catch { return; }
    if (loc && typeof loc.reload === 'function') loc.reload();
  });
  return true;
}
