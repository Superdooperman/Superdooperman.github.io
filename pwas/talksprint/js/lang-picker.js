// Language picker (bottom sheet) shared by the Today chip and Settings > Languages.
// The list is read from languages/index.json at runtime, so a language whose status flips to
// "ready" (and whose folder is added) becomes switchable without an app update. © 2026 Superdooperman
import { h, sheet, toast } from './ui.js';
import { loadIndex } from './module-loader.js';

let open = null;

export async function openLanguagePicker(app) {
  if (open) return open;
  const fresh = await loadIndex();
  if (fresh.length) app.index = fresh;
  const active = app.mod ? app.mod.code : null;
  const pick = async (l) => {
    s.close();
    if (l.code === active) return;
    if (l.status === 'ready') {
      const ok = await app.switchLanguage(l.code);
      if (!ok) { toast('Could not load ' + l.name); return; }
      toast((l.flag ? l.flag + ' ' : '') + l.name + ' — your ' + l.name + ' progress is kept separately');
      if (app.route && app.route.name === 'today') app.rerender();
      else app.go('today');
    } else {
      app.go('lang/' + encodeURIComponent(l.code));
    }
  };
  const rows = app.index.map((l) => {
    const sel = l.code === active;
    const ready = l.status === 'ready';
    return h('button.lang-row' + (sel ? '.sel' : ''), { type: 'button', role: 'menuitemradio', 'aria-checked': sel ? 'true' : 'false', 'data-test': 'pick-' + l.code, 'data-status': l.status || '', onclick: () => pick(l) },
      h('span.flag', { 'aria-hidden': 'true' }, l.flag || '🌐'),
      h('span.lr-text', null, h('b', null, l.name, l.beta ? h('span.badge.beta', { 'data-test': 'beta-' + l.code }, 'Beta') : null), h('small', null, l.endonym || '')),
      sel ? h('span.lr-check', { 'aria-label': 'active' }, '✓') : ready ? h('span.chev', { 'aria-hidden': 'true' }, '›') : h('span.badge.soon', null, 'Coming soon'));
  });
  const s = sheet({ title: 'Languages', test: 'lang-picker', onClose: () => { open = null; } },
    h('p.muted.small', null, 'Each language keeps its own progress.'),
    h('div.lang-rows', { role: 'menu' }, rows.length ? rows : h('p.muted', null, 'Could not load the language list.')));
  open = s;
  return s;
}
