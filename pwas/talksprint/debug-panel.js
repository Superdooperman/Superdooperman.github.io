/* TalkSprint debug / tuning panel. © 2026 Superdooperman
 * Adapted from the shared self-contained debug panel pattern. Loaded ONLY via dynamic import when the
 * URL has ?debug=1 (normal users never download it). Toggle: 🛠 button, backquote or F2.
 * Sections: FSRS params (retention, max interval, fuzz, w weights), clock fast-forward, jump to unit,
 * complete Hangul, reset / seed demo progress, due counts, copy values. */
/* eslint-disable no-var */
import * as writing from './js/writing.js';
import { flags as strokeFlags, redrawAll } from './js/strokes/stroke-canvas.js';

function createPanel(o) {
  if (typeof window === 'undefined' || !/[?&]debug=1(&|#|$)/.test(window.location.search)) return null;
var CSS = '#dbgp-btn{position:fixed;z-index:99998;width:34px;height:34px;border-radius:17px;border:1.5px solid rgba(255,255,255,.55);background:rgba(20,20,30,.72);color:#fff;font:700 15px/1 system-ui,sans-serif;padding:0;opacity:.75;touch-action:manipulation}' +
    '#dbgp{position:fixed;z-index:99999;width:min(300px,86vw);max-height:46vh;display:flex;flex-direction:column;background:rgba(14,14,24,.88);color:#eee;font:12px/1.3 system-ui,sans-serif;border:1px solid rgba(255,255,255,.3);border-radius:10px;box-shadow:0 6px 24px rgba(0,0,0,.5);touch-action:manipulation;-webkit-user-select:none;user-select:none}' +
    '#dbgp.hidden,#dbgp-btn.hidden{display:none}' +
    '#dbgp .h{display:flex;align-items:center;gap:6px;padding:6px 8px;border-bottom:1px solid rgba(255,255,255,.2)}#dbgp .h b{flex:1;font-size:12px}#dbgp .fps{opacity:.7;font-variant-numeric:tabular-nums}' +
    '#dbgp .h button{min-width:30px;height:28px;border-radius:6px;border:1px solid rgba(255,255,255,.35);background:rgba(255,255,255,.1);color:#fff;font-size:14px;padding:0}' +
    '#dbgp .body{overflow-y:auto;-webkit-overflow-scrolling:touch;padding:6px 8px 8px}#dbgp.collapsed .body{display:none}' +
    '#dbgp h4{margin:8px 0 3px;font:700 10px system-ui,sans-serif;letter-spacing:.08em;text-transform:uppercase;opacity:.6}' +
    '#dbgp .row{display:grid;grid-template-columns:1fr 64px;gap:2px 6px;align-items:center;margin:4px 0}#dbgp .row label{grid-column:1/3}' +
    '#dbgp .row.chg label{color:#ffd35a}#dbgp input[type=range]{width:100%;min-width:0;height:26px;margin:0}' +
    '#dbgp input[type=number]{width:100%;box-sizing:border-box;height:26px;border-radius:5px;border:1px solid rgba(255,255,255,.35);background:rgba(0,0,0,.4);color:#fff;font-size:12px;padding:0 4px;-webkit-user-select:text;user-select:text}' +
    '#dbgp .btns{display:flex;flex-wrap:wrap;gap:5px;margin:4px 0}#dbgp .btns button{min-height:32px;padding:0 9px;border-radius:7px;border:1px solid rgba(255,255,255,.35);background:rgba(255,255,255,.12);color:#fff;font-size:12px}#dbgp .btns button.on{background:#ffd35a;color:#111}' +
    '#dbgp .foot{display:flex;gap:6px;margin-top:10px}#dbgp .foot button{flex:1;min-height:34px;border-radius:7px;border:1px solid rgba(255,255,255,.4);background:#2b6ef2;color:#fff;font-weight:700;font-size:12px}#dbgp .foot button.alt{background:#555}' +
    '#dbgp textarea{width:100%;box-sizing:border-box;height:70px;margin-top:6px;font:11px monospace;background:#000;color:#9f9;border:1px solid #444;border-radius:5px;-webkit-user-select:text;user-select:text}';

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function fmt(v, step) { var d = step >= 1 ? 0 : Math.min(4, Math.ceil(-Math.log(step) / Math.LN10 - 1e-9)); return String(+(+v).toFixed(d)); }

  function create(o) {
    if (window.__debugPanelOwner) return window.__debugPanelOwner;
    var T = o.tunables || [], TG = o.toggles || [], A = o.actions || [];
    var store = {}, defaults = {}, rows = {}, tgBtns = {};
    try { store = JSON.parse(localStorage.getItem(o.storageKey) || '{}') || {}; } catch (e) { store = {}; }
    function persist() { try { localStorage.setItem(o.storageKey, JSON.stringify(store)); } catch (e) {} }
    function clamp(t, v) { return Math.max(t.min, Math.min(t.max, v)); }

    // remember shipped defaults first, then apply any saved debug values
    T.forEach(function (t) { defaults[t.key] = t.get(); });
    T.forEach(function (t) {
      if (t.transient || !(t.key in store)) return;
      var v = +store[t.key]; if (isFinite(v)) t.set(clamp(t, v));
    });
    if (o.onChange) o.onChange();

    var style = el('style'); style.textContent = CSS; document.head.appendChild(style);
    var corner = o.corner || 'tl', dock = o.dock || 'top';
    var btn = el('button', null, '🛠'); btn.id = 'dbgp-btn'; btn.type = 'button'; btn.setAttribute('aria-label', 'Debug panel');
    btn.style[corner[0] === 't' ? 'top' : 'bottom'] = (o.btnOffset != null ? o.btnOffset : 6) + 'px';
    btn.style[corner[1] === 'l' ? 'left' : 'right'] = '6px';
    var panel = el('div'); panel.id = 'dbgp'; panel.classList.add('hidden');
    panel.style[dock === 'top' ? 'top' : 'bottom'] = (o.panelOffset != null ? o.panelOffset : 46) + 'px';
    panel.style[corner[1] === 'l' ? 'left' : 'right'] = '6px';

    var head = el('div', 'h'), title = el('b', null, o.title || 'Debug'), fps = el('span', 'fps', '-- fps');
    var bCol = el('button', null, '–'), bClose = el('button', null, '×');
    bCol.type = bClose.type = 'button'; bCol.setAttribute('aria-label', 'Collapse'); bClose.setAttribute('aria-label', 'Close');
    head.appendChild(title); head.appendChild(fps); head.appendChild(bCol); head.appendChild(bClose);
    var body = el('div', 'body'); panel.appendChild(head); panel.appendChild(body);

    var lastGroup = null;
    function group(g) { if (g && g !== lastGroup) { body.appendChild(el('h4', null, g)); } lastGroup = g || lastGroup; }

    function changed(t) { return Math.abs(t.get() - defaults[t.key]) > 1e-9; }
    function paint(t) {
      var r = rows[t.key]; if (!r) return;
      var v = t.get();
      if (document.activeElement !== r.range) r.range.value = v;
      if (document.activeElement !== r.num) r.num.value = fmt(v, t.step);
      r.row.classList.toggle('chg', !t.transient && changed(t));
    }
    function apply(t, v) {
      if (!isFinite(v)) return;
      v = clamp(t, v); t.set(v);
      if (!t.transient) { if (Math.abs(v - defaults[t.key]) < 1e-9) delete store[t.key]; else store[t.key] = v; persist(); }
      if (o.onChange) o.onChange(t.key, v);
      paint(t);
    }
    T.forEach(function (t) {
      group(t.group);
      var row = el('div', 'row'), lab = el('label', null, t.label + (t.transient ? ' (live)' : ''));
      var range = el('input'); range.type = 'range'; range.min = t.min; range.max = t.max; range.step = t.step;
      var num = el('input'); num.type = 'number'; num.min = t.min; num.max = t.max; num.step = t.step; num.inputMode = 'decimal';
      range.addEventListener('input', function () { apply(t, +range.value); });
      num.addEventListener('change', function () { apply(t, +num.value); });
      row.appendChild(lab); row.appendChild(range); row.appendChild(num); body.appendChild(row);
      rows[t.key] = { row: row, range: range, num: num }; paint(t);
    });
    if (TG.length) { group('Toggles'); var tb = el('div', 'btns'); body.appendChild(tb);
      TG.forEach(function (g) {
        var b = el('button', g.get() ? 'on' : '', g.label); b.type = 'button';
        b.addEventListener('click', function () { g.set(!g.get()); if (o.onChange) o.onChange(); refresh(); });
        tgBtns[g.key] = { b: b, g: g }; tb.appendChild(b);
      }); lastGroup = 'Toggles'; }
    var ab = null, ag = null;
    A.forEach(function (a) {
      if (!ab || (a.group && a.group !== ag)) { ag = a.group || ag || 'Actions'; body.appendChild(el('h4', null, ag)); ab = el('div', 'btns'); body.appendChild(ab); }
      var b = el('button', null, a.label); b.type = 'button';
      b.addEventListener('click', function () { a.run(); if (o.onChange) o.onChange(); refresh(); });
      ab.appendChild(b);
    });

    if (o.extra) { o.extra.forEach(function (x) { body.appendChild(el('h4', null, x.title)); var box = el('div'); body.appendChild(box); x.build(box, refresh); }); }
    var foot = el('div', 'foot'), bCopy = el('button', null, 'Copy values'), bReset = el('button', 'alt', 'Reset to defaults');
    bCopy.type = bReset.type = 'button'; foot.appendChild(bCopy); foot.appendChild(bReset); body.appendChild(foot);
    var out = el('textarea'); out.readOnly = true; out.style.display = 'none'; body.appendChild(out);

    function values() {
      var all = {}, chg = {};
      T.forEach(function (t) { if (t.transient) return; var v = +fmt(t.get(), t.step); all[t.key] = v; if (changed(t)) chg[t.key] = v; });
      return { game: o.id, values: all, changed: chg };
    }
    bCopy.addEventListener('click', function () {
      var text = JSON.stringify(values(), null, 1);
      out.style.display = 'block'; out.value = text; out.focus(); out.select();
      var done = function () { bCopy.textContent = 'Copied!'; setTimeout(function () { bCopy.textContent = 'Copy values'; }, 1200); };
      try { if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(text).then(done, function () { try { document.execCommand('copy'); done(); } catch (e) {} }); return; } } catch (e) {}
      try { document.execCommand('copy'); done(); } catch (e) {}
    });
    bReset.addEventListener('click', function () {
      T.forEach(function (t) { if (!t.transient) t.set(defaults[t.key]); });
      store = {}; persist(); out.style.display = 'none';
      if (o.onChange) o.onChange(); refresh();
    });
    function refresh() { if (o.onRefresh) o.onRefresh(); T.forEach(paint); Object.keys(tgBtns).forEach(function (k) { tgBtns[k].b.classList.toggle('on', !!tgBtns[k].g.get()); }); }

    // keep the drawer from stealing keys / pointer from the app while you type or drag
    ['keydown', 'keyup', 'keypress'].forEach(function (ev) { panel.addEventListener(ev, function (e) { e.stopPropagation(); }); });
    var isOpen = false;
    function open(v) { isOpen = v; panel.classList.toggle('hidden', !v); btn.classList.toggle('hidden', v); if (v) { panel.classList.remove('collapsed'); refresh(); } }
    btn.addEventListener('click', function () { open(true); });
    bClose.addEventListener('click', function () { open(false); });
    bCol.addEventListener('click', function () { panel.classList.toggle('collapsed'); bCol.textContent = panel.classList.contains('collapsed') ? '+' : '–'; });
    window.addEventListener('keydown', function (e) {
      var typing = /^(INPUT|TEXTAREA|SELECT)$/.test((e.target && e.target.tagName) || '');
      if (e.key === 'F2' || ((e.code === 'Backquote' || e.key === '`') && !typing)) { e.preventDefault(); open(!isOpen); }
    }, true); // capture phase, so the drawer's own key-isolation never swallows the toggle
    document.body.appendChild(btn); document.body.appendChild(panel);

    // fps + live readouts while open
    var frames = 0, t0 = performance.now();
    (function tick(now) {
      frames++;
      if (now - t0 >= 500) { if (isOpen) { fps.textContent = Math.round(frames * 1000 / (now - t0)) + ' fps'; refresh(); } frames = 0; t0 = now; }
      requestAnimationFrame(tick);
    })(t0);

    var api = { open: function () { open(true); }, close: function () { open(false); }, toggle: function () { open(!isOpen); }, refresh: refresh, values: values, panel: panel, button: btn };
    window.__debugPanelOwner = api;
    return api;
  }
  return create(o);
}

export function install(app) {
  const { store, srs, session } = app;
  strokeFlags.overlay = writing.debugFlags.overlay;
  redrawAll();
  const S = () => store.getState();
  const rerender = () => { store.flush(); app.rerender(); };
  const mod = () => app.mod;

  const seed = () => {
    const m = mod(); if (!m) return;
    const p = store.progress();
    const F = window.FSRS;
    const f = srs.fsrsInstance();
    const t = store.now();
    const DAY = 86400000;
    // 12-day streak of activity
    for (let d = 0; d < 12; d++) {
      const k = store.dayKey(t - d * DAY);
      p.days[k] = Object.assign({ ms: 0, steps: {}, reviews: 0, newCount: 0 }, p.days[k] || {}, { ms: (14 + (d % 5) * 2) * 60000, reviews: 20 + d });
    }
    p.startDate = store.dayKey(t - 20 * DAY);
    p.minutesTotalMs = (p.minutesTotalMs || 0) + 12 * 17 * 60000;
    // script complete
    (m.script ? m.script.lessons : []).forEach((l) => { p.script[l.id] = { done: true, best: 0.9, ts: t - 15 * DAY }; });
    // 120 varied cards simulated through a review history
    m.sentencesOrdered.slice(0, 120).forEach((s, i) => {
      let card = F.createEmptyCard(new Date(t - 20 * DAY));
      let when = t - (20 - (i % 15)) * DAY;
      const reps = 1 + (i % 5);
      for (let r = 0; r < reps; r++) {
        const g = (i + r) % 7 === 0 ? F.Rating.Again : (i + r) % 5 === 0 ? F.Rating.Hard : (i + r) % 9 === 0 ? F.Rating.Easy : F.Rating.Good;
        const res = f.next(card, new Date(Math.min(when, t)), g);
        card = res.card;
        p.log.push({ id: s.id, rating: g, ts: Math.min(when, t), elapsed: 4000 + (i % 6) * 1000, state: res.log.state, due: card.due, seed: true });
        when = Math.max(new Date(card.due).getTime(), when + 3600000);
        if (when > t) break;
      }
      p.cards[s.id] = JSON.parse(JSON.stringify(card));
      p.introduced[s.id] = t - (20 - (i % 15)) * DAY;
    });
    // first few scenarios passed, some pair accuracy
    m.scenarios.slice(0, 3).forEach((sc) => { p.scenarios[sc.id] = { passed: true, mistakes: 1, ts: t - 2 * DAY, runs: 1 }; });
    m.phonology.minimalSets.forEach((ms, i) => { p.pairs[ms.contrast] = { n: 20, correct: 12 + (i % 7) }; });
    store.save(true);
  };

  const jumpToUnit = (unitId) => {
    const m = mod(); if (!m) return;
    const ui = m.unitIndex[unitId] ?? 0;
    const ids = m.sentencesOrdered.filter((s) => (m.unitIndex[s.unit] ?? 999) < ui).map((s) => s.id);
    session.introduce(ids);
  };

  const completeHangul = () => {
    const m = mod(); if (!m || !m.script) return;
    const p = store.progress();
    m.script.lessons.forEach((l) => { p.script[l.id] = Object.assign({ best: 1 }, p.script[l.id], { done: true, ts: store.now() }); });
    store.save(true);
  };

  let dueBox = null;
  const paintDue = () => {
    if (!dueBox || !app.mod) return;
    const st = srs.stats();
    const p = store.progress();
    const off = (S().timeOffsetMs || 0) / 86400000;
    const byState = [0, 0, 0, 0];
    Object.values(p.cards).forEach((c) => { byState[c.state] = (byState[c.state] || 0) + 1; });
    dueBox.textContent = `clock +${off.toFixed(1)}d · ${new Date(store.now()).toLocaleString()}\n` +
      `cards ${st.learned} (new ${byState[0]} / learning ${byState[1]} / review ${byState[2]} / relearn ${byState[3]})\n` +
      `due now ${st.due} · retention ${st.retention == null ? '—' : (st.retention * 100).toFixed(1) + '%'} · log ${p.log.length}`;
  };

  const panel = createPanel({
    id: 'talksprint',
    title: 'TalkSprint debug',
    storageKey: 'talksprint.debug',
    corner: 'tr',
    dock: 'top',
    tunables: [
      { key: 'request_retention', label: 'FSRS request_retention', min: 0.7, max: 0.99, step: 0.01, group: 'FSRS',
        get: () => S().settings.retention, set: (v) => { S().settings.retention = v; store.save(); } },
      { key: 'maximum_interval', label: 'FSRS maximum_interval (days)', min: 1, max: 36500, step: 1, group: 'FSRS',
        get: () => S().fsrs.maximum_interval, set: (v) => { S().fsrs.maximum_interval = Math.round(v); store.save(); } },
      { key: 'speech_rate', label: 'Speech rate', min: 0.5, max: 1.25, step: 0.05, group: 'Audio',
        get: () => S().settings.rate, set: (v) => { S().settings.rate = v; store.save(); } },
    ],
    toggles: [
      { key: 'enable_fuzz', label: 'FSRS enable_fuzz', get: () => !!S().fsrs.enable_fuzz, set: (v) => { S().fsrs.enable_fuzz = v; store.save(); } },
      { key: 'romanization', label: 'Romanization', get: () => !!S().settings.romanization, set: (v) => { S().settings.romanization = v; store.save(); } },
      { key: 'skipStrokeCheck', label: 'Skip stroke check (accept everything)', get: () => writing.debugFlags.skipCheck, set: (v) => { writing.debugFlags.skipCheck = v; } },
      { key: 'strokeOverlay', label: 'Show stroke data overlay', get: () => writing.debugFlags.overlay, set: (v) => { writing.debugFlags.overlay = v; strokeFlags.overlay = v; redrawAll(); } },
    ],
    actions: [
      { label: '+1 day', group: 'Clock', run: () => { store.ffDays(1); rerender(); } },
      { label: '+7 days', run: () => { store.ffDays(7); rerender(); } },
      { label: 'Reset clock', run: () => { S().timeOffsetMs = 0; rerender(); } },
      { label: 'Complete Hangul', group: 'Progress', run: () => { completeHangul(); rerender(); } },
      { label: 'Mark all jamo written', run: () => { if (mod()) writing.markAll(mod()); rerender(); } },
      { label: 'Seed demo progress', run: () => { seed(); rerender(); } },
      { label: 'Reset progress', run: () => { store.resetProgress(); rerender(); } },
    ],
    extra: [
      { title: 'Jump to unit', build: (box) => {
        const sel = document.createElement('select');
        sel.style.cssText = 'width:100%;height:30px;background:#000;color:#fff;border:1px solid #555;border-radius:5px';
        const fill = () => { sel.innerHTML = ''; (app.mod ? app.mod.units : []).forEach((u) => { const o = document.createElement('option'); o.value = u.id; o.textContent = u.id + ' · ' + u.title; sel.appendChild(o); }); };
        fill(); window.addEventListener('talksprint:module', fill);
        const b = document.createElement('button'); b.type = 'button'; b.textContent = 'Go (introduce earlier units)';
        b.style.cssText = 'margin-top:5px;min-height:30px;border-radius:7px;border:1px solid rgba(255,255,255,.35);background:rgba(255,255,255,.12);color:#fff;width:100%';
        b.addEventListener('click', () => { jumpToUnit(sel.value); rerender(); });
        box.appendChild(sel); box.appendChild(b);
      } },
      { title: 'FSRS w weights (empty = defaults)', build: (box) => {
        const ta = document.createElement('textarea');
        ta.style.cssText = 'width:100%;box-sizing:border-box;height:60px;font:11px monospace;background:#000;color:#9f9;border:1px solid #444;border-radius:5px';
        ta.value = (S().fsrs.w || srs.currentParams().w).join(', ');
        const b = document.createElement('button'); b.type = 'button'; b.textContent = 'Apply w';
        b.style.cssText = 'margin-top:5px;min-height:30px;border-radius:7px;border:1px solid rgba(255,255,255,.35);background:rgba(255,255,255,.12);color:#fff';
        b.addEventListener('click', () => {
          const txt = ta.value.trim();
          if (!txt) { S().fsrs.w = null; store.save(true); return; }
          const w = txt.split(/[\s,]+/).map(Number).filter((x) => isFinite(x));
          if (w.length < 17) { alert('Need at least 17 numbers (FSRS-6 uses 21).'); return; }
          S().fsrs.w = w; store.save(true);
        });
        box.appendChild(ta); box.appendChild(b);
      } },
      { title: 'Status', build: (box) => {
        dueBox = document.createElement('pre');
        dueBox.style.cssText = 'white-space:pre-wrap;margin:0;font:11px/1.35 monospace;color:#cfe';
        box.appendChild(dueBox); paintDue();
      } },
    ],
    onRefresh: paintDue,
  });
  return panel;
}
