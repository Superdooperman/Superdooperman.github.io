// Settings: goal, romanization, speed, voice, retention, export/import, offline audio, reset, credits.
// © 2026 Superdooperman
import { h, btn, toast, confirmDialog, tl, langName } from '../ui.js';
import * as store from '../store.js';
import * as audio from '../audio.js';
import { allAudioPaths } from '../module-loader.js';
import { openLanguagePicker } from '../lang-picker.js';

export const AUDIO_CACHE = 'talksprint-audio-v1';

const romSystems = (mod) => (mod.meta.romanization && mod.meta.romanization.systems) || [];
const hasRom = (mod) => !mod.meta.romanization || romSystems(mod).length > 0;
const romLabel = (mod) => (romSystems(mod)[0] === 'pinyin' ? 'Pinyin' : 'Latin spelling');

export function render(app) {
  const mod = app.mod;
  const s = store.settings();
  const seg = (key, values, fmt, test) => h('div.seg', { role: 'group' }, values.map((v) => h('button' + (s[key] === v ? '.sel' : ''), { type: 'button', 'data-test': test + '-' + v, onclick: (e) => {
    store.setSetting(key, v); [...e.currentTarget.parentNode.children].forEach((b) => b.classList.toggle('sel', b === e.currentTarget));
    if (key === 'rate') audio.play(mod.sentences[0] ? mod.sentences[0].audio : null, { text: mod.sentences[0] ? mod.sentences[0].text : '안녕하세요' });
  } }, fmt ? fmt(v) : String(v))));
  const voices = mod.tts.voices || [];
  const retVal = h('b', null, Math.round(s.retention * 100) + '%');

  const dlStatus = h('div.dl-status', { 'data-test': 'dl-status' });
  const dlBar = h('div.progress-bar', { hidden: true }, h('span'));
  const downloadAll = async () => {
    if (!('caches' in window)) { toast('Offline storage is not available in this browser'); return; }
    const urls = allAudioPaths(mod);
    if (!urls.length) { dlStatus.textContent = 'No audio files listed yet.'; return; }
    dlBar.hidden = false;
    const cache = await caches.open(AUDIO_CACHE);
    let done = 0, failed = 0, i = 0;
    const worker = async () => {
      while (i < urls.length) {
        const u = new URL(urls[i++], location.href).href;
        try {
          if (!(await cache.match(u))) { const r = await fetch(u); if (r.ok) await cache.put(u, r); else failed++; }
        } catch (e) { failed++; }
        done++;
        dlBar.firstChild.style.width = Math.round(done / urls.length * 100) + '%';
        dlStatus.textContent = `${done} / ${urls.length} files` + (failed ? ` · ${failed} unavailable` : '');
      }
    };
    await Promise.all([worker(), worker(), worker(), worker()]);
    dlStatus.textContent = `✓ ${urls.length - failed} audio files saved for offline` + (failed ? ` · ${failed} unavailable` : '');
  };

  const fileIn = h('input', { type: 'file', accept: 'application/json,.json', hidden: true, 'data-test': 'import-file', onchange: async (e) => {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    try {
      const text = await f.text();
      store.importJSON(text);
      toast('Progress imported ✓');
      const lang = store.settings().lang;
      if (lang) await app.switchLanguage(lang);
      app.go('today');
    } catch (err) { toast(err.message || 'Import failed'); }
    e.target.value = '';
  } });

  const row = (label, control, sub) => h('div.set-item', null, h('div', null, h('b', null, label), sub ? h('small.muted', null, sub) : null), control);

  return h('div.screen.settings', null,
    h('header.page-head', null, h('div', null, h('p.eyebrow', null, (mod.entry.flag || '') + ' ' + (mod.meta.lang && mod.meta.lang.name || mod.entry.name)), h('h1', null, 'Settings'))),
    h('section.card', null,
      row('Daily goal', seg('goal', [10, 15, 20, 30], (v) => v + 'm', 'goal')),
      // romanization only for languages that have one (none for Latin-script tl / ilo / es; pinyin for zh)
      hasRom(mod) ? row('Romanization', h('label.switch', null, h('input', { type: 'checkbox', checked: !!s.romanization, 'data-test': 'rom-toggle', onchange: (e) => store.setSetting('romanization', e.target.checked) }), h('span')), (romLabel(mod)) + ' under ' + langName() + ' text') : null,
      row('Speech speed', seg('rate', [0.75, 0.9, 1], (v) => v + '×', 'rate')),
      row('Review voice', h('select.text', { 'data-test': 'voice-select', onchange: (e) => store.setSetting('voice', e.target.value) },
        h('option', { value: 'auto', selected: s.voice === 'auto' }, 'Auto (alternate)'),
        voices.map((v) => h('option', { value: v.key, selected: s.voice === v.key }, v.label)))),
      row('Desired retention', h('div.ret', null, h('input', { type: 'range', min: 0.8, max: 0.95, step: 0.01, value: s.retention, 'data-test': 'retention', oninput: (e) => { store.setSetting('retention', +e.target.value); retVal.textContent = Math.round(e.target.value * 100) + '%'; } }), retVal),
        'Higher = more reviews, fewer lapses. 90% is a good default.')),
    h('section.card', null,
      h('h3', null, 'Your data'),
      h('p.muted.small', null, 'Everything is stored on this device only. Export regularly if you switch phones.'),
      h('div.row.wrap', null,
        btn('⬇ Export progress', () => store.downloadText('talksprint-progress-' + store.dayKey() + '.json', store.exportJSON()), 'ghost', { 'data-test': 'export' }),
        btn('⬆ Import progress', () => fileIn.click(), 'ghost', { 'data-test': 'import' }), fileIn),
      h('h3', null, 'Offline audio'),
      h('p.muted.small', null, 'Audio is cached as you play it. Download everything now to practice fully offline.'),
      btn('Download all audio for offline', downloadAll, 'ghost block', { 'data-test': 'download-audio' }), dlBar, dlStatus),
    h('section.card', null,
      h('button.set-row.lang-set', { type: 'button', 'data-test': 'settings-languages', 'aria-haspopup': 'dialog', onclick: () => openLanguagePicker(app) },
        h('span.set-icon', { 'aria-hidden': 'true' }, mod.entry.flag || '🌐'),
        h('span', null, h('b', null, 'Languages'), h('small.muted', null, (mod.meta.lang && mod.meta.lang.name || mod.entry.name) + ' · ' + app.index.length + ' available or coming')),
        h('span.chev', { 'aria-hidden': 'true' }, '›'))),
    h('section.card', null,
      h('h3', null, 'Reset'),
      h('div.row.wrap', null,
        btn('Reset progress', async () => {
          if (!(await confirmDialog('Reset all progress for ' + (mod.entry.name) + '? This cannot be undone (export first!).', 'Reset'))) return;
          store.resetProgress(mod.code); toast('Progress reset'); app.go('today');
        }, 'ghost danger', { 'data-test': 'reset-progress' }),
        btn('Reset everything', async () => {
          if (!(await confirmDialog('Erase all data, settings and custom speakers?', 'Erase'))) return;
          store.resetAll(); location.reload();
        }, 'ghost danger', { 'data-test': 'reset-all' }))),
    h('section.card.credits', null,
      h('h3', null, 'Credits'),
      h('p', null, '© 2026 Superdooperman'),
      h('p.small.muted', null, langName() + ' audio: ' + ((mod.tts && mod.tts.engine) || 'text-to-speech') + (mod.code === 'ilo' ? ' (CC BY-NC 4.0, non-commercial use only).' : ', personal use.')),
      mod.strokes && mod.strokes.credit ? h('p.small.muted', { 'data-test': 'stroke-credit' }, mod.strokes.credit) : null,
      h('p.small.muted', null, 'Scheduling: ts-fsrs (MIT).'),
      h('p.small.muted', null, 'Speaker portraits: generated for this app.'),
      h('p.small.muted', null, 'Method: timed recall + FSRS spacing, shadowing, high-variability minimal pairs, scripted role-plays.')),
    h('footer.foot', null, 'TalkSprint · © 2026 Superdooperman'));
}
