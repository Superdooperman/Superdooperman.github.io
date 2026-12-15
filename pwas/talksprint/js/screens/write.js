// Writing track: hub (#/write), jamo practice (#/write/<jamo-id>: watch -> trace x2 -> free write),
// today's writing step (#/write/session). Blocks, dictation and speed reading live in sibling modules.
// © 2026 Superdooperman
import { h, btn, topbar, ring, toast, swap, put, tl, langName } from '../ui.js';
import * as store from '../store.js';
import * as audio from '../audio.js';
import * as writing from '../writing.js';
import * as srs from '../srs.js';
import { StrokeCanvas } from '../strokes/stroke-canvas.js';
import { createWriter } from '../strokes/writer.js';

export const GLYPH_RECT = [0.05, 0.05, 0.95, 0.95];
const RATING_LABEL = { 1: 'Again — we\'ll bring it back soon', 2: 'Hard — a little more practice', 3: 'Good', 4: 'Easy' };

export async function render(app, route) {
  const mod = app.mod;
  const sub = route.args[0];
  if (sub === 'speed') return (await import('./speed-reading.js')).render(app, route); // needs no stroke data
  if (!writing.available(mod)) {
    return h('div.screen', null, topbar('Writing'), h('div.card.empty', { 'data-test': 'write-unavailable' }, h('h2', null, '✍️ Writing practice'), h('p.muted', null, 'Stroke data for this language is not available yet. It will appear here automatically.')));
  }
  if (!sub) return renderHub(app);
  if ((sub === 'blocks' || sub === 'dictation') && !writing.blocksDef(mod)) return renderHub(app); // Hangul-only tools
  if (sub === 'blocks') return (await import('./write-blocks.js')).render(app, route);
  if (sub === 'dictation') return (await import('./write-dictation.js')).render(app, route);
  if (sub === 'session') return renderSession(app);
  const g = writing.byId(mod, sub);
  if (!g) return renderHub(app);
  return renderJamo(app, g);
}

// ---------------- hub ----------------
function renderHub(app) {
  const mod = app.mod;
  const due = writing.dueGlyphs().length;
  const done = writing.passedCount(mod), total = writing.allJamo(mod).length;
  const G = writing.glyphs(mod);
  const entry = (icon, title, sub, route, test) => h('button.tile', { type: 'button', 'data-test': test, onclick: () => app.go(route) },
    h('span.tile-icon', { 'aria-hidden': 'true' }, icon), h('b', null, title), h('small', null, sub));
  const w = writing.W();
  const lastSpeed = w.speed[w.speed.length - 1];
  return h('div.screen.write-hub', null,
    topbar(writing.title(mod)),
    h('section.card.write-intro', null,
      h('div.row.spread', null,
        h('div', null, h('b', null, done + ' / ' + total + ' letters written'), h('p.muted.small', null, 'Stroke order makes letters faster to write and easier to read. Each letter gets its own spaced review.')),
        ring(total ? done / total : 0, 52, 5, Math.round(total ? done / total * 100 : 0) + '%')),
      h('div.row', null,
        btn(due ? `✍️ Review ${due} due` : '✍️ Today\'s writing', () => app.go('write/session'), 'primary', { 'data-test': 'write-today' }))),
    h('div.tiles.three', null,
      writing.blocksDef(mod) ? entry('가', 'Syllable blocks', 'Write whole blocks', 'write/blocks', 'write-blocks') : null,
      writing.blocksDef(mod) ? entry('🎧', 'Dictation', w.dictation.n ? `${w.dictation.correct}/${w.dictation.n} correct` : 'Hear it, write it', 'write/dictation', 'write-dictation') : null,
      entry('⚡', 'Speed reading', lastSpeed ? `last ${lastSpeed.wpm} wpm` : 'Flash-read words', 'write/speed', 'write-speed')),
    writing.groups(mod).map((grp) => {
      const list = grp.glyphs.filter((c) => G[c]);
      if (!list.length) return null;
      return h('section.jamo-group', null,
        h('h2.section', null, grp.title),
        h('div.jamo-grid', null, list.map((c) => {
          const acc = writing.accuracy(c);
          const pass = writing.passed(c);
          const card = w.cards[c];
          const isDue = card && srs.isDue(card);
          return h('button.wj' + (pass ? '.pass' : '') + (isDue ? '.due' : ''), { type: 'button', lang: tl(), 'data-test': 'wj-' + G[c].id, 'aria-label': `${c} — ${acc == null ? 'not practiced' : Math.round(acc * 100) + '% accuracy'}`, onclick: () => app.go('write/' + G[c].id) },
            ring(acc || 0, 54, 4),
            h('span.wj-g', null, c),
            h('small', null, acc == null ? '—' : Math.round(acc * 100) + '%'));
        })));
    }),
    h('footer.foot', null, '© 2026 Superdooperman'));
}

// ---------------- jamo practice runner ----------------
/**
 * Runs stages for one jamo inside a card. opts:
 *  stages: ['watch','trace','free'] (subset), traceRounds: 2, compact, onDone(result), onSkip, skipLabel
 * Returns {el, destroy}.
 */
export function jamoRunner(app, g, opts = {}) {
  const mod = app.mod;
  const stages = opts.stages || ['watch', 'trace', 'free'];
  const traceRounds = opts.traceRounds || 2;
  const item = writing.scriptItem(mod, g.char);
  const n = g.strokes.length;
  const el = h('div.card.write-card', { 'data-test': 'write-card', 'data-glyph': g.char });
  const pills = h('div.stage-pills', null, stages.map((s) => h('span.pill', { 'data-stage': s }, { watch: '1 Watch', trace: '2 Trace', free: '3 Write' }[s])));
  const fb = h('p.write-fb', { 'data-test': 'write-feedback', 'aria-live': 'polite' }, '');
  const controls = h('div.write-controls');
  const sc = new StrokeCanvas({ slots: [{ rect: GLYPH_RECT, glyph: g }], guide: true, frame: 'cross', label: 'Writing area for ' + g.char });
  sc.el.dataset.glyph = g.char;
  const snd = item ? item.audio : g.audio; // ja kana carry their own clip in strokes.json
  const play = () => snd && audio.play(snd, { text: (item && item.name) || g.char });
  put(el,
    h('div.write-head', null,
      h('div.write-glyph', { lang: tl() }, g.char),
      h('div.write-meta', null,
        h('b', { lang: tl() }, g.name || (item && item.name) || ''),
        h('small', null, [(item && item.rr) || g.rr, g.meaning, n + ' stroke' + (n === 1 ? '' : 's')].filter(Boolean).join(' · ')),
        g.note ? h('small.muted', null, g.note) : null),
      snd ? h('button.icon-btn', { type: 'button', 'aria-label': 'Hear ' + g.char, 'data-test': 'hear', onclick: play }, '🔊') : null),
    pills, sc.el, fb, controls);

  let stageIdx = -1, round = 0, cleanRounds = 0;
  let writer = null;
  let freeResult = null;
  const totals = { strokes: 0, firstTry: 0, hints: 0 };
  const setFb = (text, cls, reason) => { fb.textContent = text; fb.className = 'write-fb' + (cls ? ' ' + cls : ''); fb.dataset.reason = reason || ''; };
  const setStage = (s) => { el.dataset.stage = s; for (const p of pills.children) p.classList.toggle('on', p.dataset.stage === s); };
  const skipBtn = () => (opts.onSkip ? btn(opts.skipLabel || 'Skip', () => opts.onSkip(), 'ghost small', { 'data-test': 'write-skip' }) : null);

  const nextStage = () => {
    stageIdx++;
    const s = stages[stageIdx];
    if (!s) return finish();
    setStage(s);
    if (s === 'watch') watch();
    else if (s === 'trace') { round = 0; cleanRounds = 0; trace(); }
    else free();
  };

  function watch() {
    sc.setGuide(true);
    sc.opts.onStroke = (pts) => sc.reject(pts);
    sc.writer = null;
    setFb('Watch the stroke order — ' + n + ' stroke' + (n === 1 ? '' : 's') + '.', '', 'watch');
    swap(controls,
      btn('↻ Replay', () => sc.animate(), 'ghost', { 'data-test': 'replay' }),
      btn('Start tracing →', () => { sc.stopAnim(); nextStage(); }, 'primary', { 'data-test': 'start-trace' }), skipBtn());
    setTimeout(() => sc.animate(), 250);
    play();
  }

  function attachWriter(free) {
    writer = createWriter({
      sc, slots: sc.slots, loose: free ? 1.25 : 1, free,
      skipCheck: () => writing.debugFlags.skipCheck,
      feedback: (text, res) => setFb(text, res.ok ? 'ok' : 'bad', res.reason),
      onDone: (stats) => (free ? freeDone(stats) : traceDone(stats)),
    });
  }

  function trace() {
    round++;
    sc.setGuide(true);
    attachWriter(false);
    setFb(round === 1 ? 'Trace stroke 1 over the faint guide.' : 'Great — trace it once more.', '', 'trace');
    swap(controls,
      btn('Show me', () => { writer.useHint(); sc.animate(); }, 'ghost', { 'data-test': 'show-me' }),
      h('span.round', null, 'Round ' + Math.min(round, traceRounds) + ' / ' + traceRounds), skipBtn());
  }
  function traceDone(stats) {
    totals.strokes += stats.strokes; totals.firstTry += stats.firstTry; totals.hints += stats.hints;
    writing.recordRound(g.char, { strokes: stats.strokes, firstTry: stats.firstTry, hints: stats.hints, stage: 'trace' });
    const clean = stats.firstTry === stats.strokes;
    if (clean) cleanRounds++;
    setFb(clean ? 'Perfect trace!' : 'Done — nice work.', 'ok', 'round');
    setTimeout(() => { if (!el.isConnected) return; if (cleanRounds >= traceRounds || round >= traceRounds + 2) nextStage(); else trace(); }, 650);
  }

  function free() {
    sc.setGuide(false);
    attachWriter(true);
    setFb(stages.includes('trace') ? 'Now from memory — no guide.' : 'Write it from memory.', '', 'free');
    swap(controls,
      btn('Show me', () => { writer.useHint(); sc.setGuide(true); sc.animate().then(() => sc.setGuide(false)); }, 'ghost', { 'data-test': 'show-me' }), skipBtn());
  }
  function freeDone(stats) {
    totals.strokes += stats.strokes; totals.firstTry += stats.firstTry; totals.hints += stats.hints;
    writing.recordRound(g.char, { strokes: stats.strokes, firstTry: stats.firstTry, hints: stats.hints, stage: 'free' });
    freeResult = { strokes: stats.strokes, firstTry: stats.firstTry, hints: stats.hints, failed: stats.maxMisses >= 3 };
    setFb('Written from memory ✓', 'ok', 'free-done');
    setTimeout(() => { if (el.isConnected) nextStage(); }, 500);
  }

  function finish() {
    // rate from the free-write round (or the last trace when no free stage was run)
    const basis = freeResult || { strokes: totals.strokes, firstTry: totals.firstTry, hints: totals.hints, failed: false };
    const { rating, card } = writing.rateCard(g.char, basis);
    const acc = totals.strokes ? totals.firstTry / totals.strokes : 1;
    const result = { glyph: g.char, accuracy: acc, rating, due: card.due, firstTry: totals.firstTry, strokes: totals.strokes, hints: totals.hints };
    setStage('done');
    el.dataset.result = 'done';
    if (opts.onDone && opts.compact) { opts.onDone(result); return; }
    sc.setGuide(true);
    sc.opts.readOnly = true;
    setFb('', '', 'summary');
    swap(controls, h('div.write-summary', { 'data-test': 'write-summary' },
      h('p.score', null, Math.round(acc * 100) + '%'),
      h('p.muted', null, 'strokes right first try · ' + RATING_LABEL[rating] + ' · next review ' + srs.fmtInterval(srs.dueAt(card) - store.now())),
      h('div.actions', null,
        btn('Practice again', () => opts.onAgain ? opts.onAgain() : app.rerender(), 'ghost', { 'data-test': 'write-again' }),
        opts.onDone ? btn(opts.doneLabel || 'Next →', () => opts.onDone(result), 'primary', { 'data-test': 'write-next' }) : null)));
  }

  nextStage();
  return { el, sc, destroy() { sc.destroy(); }, get writer() { return writer; } };
}

function renderJamo(app, g) {
  const mod = app.mod;
  const order = writing.allJamo(mod);
  const i = order.indexOf(g.char);
  const nextCh = order[(i + 1) % order.length];
  const nextG = writing.glyph(mod, nextCh);
  const runner = jamoRunner(app, g, {
    onDone: () => app.go('write/' + nextG.id), doneLabel: 'Next letter: ' + nextCh + ' →',
  });
  const root = h('div.screen.write-jamo', null, topbar('Write ' + g.char, { parent: 'write' }), runner.el);
  return { el: root, destroy() { runner.destroy(); } };
}

// ---------------- today's writing step / due reviews ----------------
function renderSession(app) {
  const mod = app.mod;
  const set = writing.todaysSet(mod, 3);
  const root = h('div.screen.write-session');
  const body = h('div');
  const bar = h('div.progress-bar.slim', null, h('span'));
  put(root, topbar(writing.title(mod), { close: true, parent: app.sprint ? 'today' : 'write' }), bar, body);
  let runner = null, i = 0;
  const results = [];
  if (!set.length) {
    put(body, h('div.card.empty', null, h('h2', null, 'All letters reviewed ✓'), h('p.muted', null, 'No writing reviews are due.'), btn('Writing hub', () => app.go('write'), 'primary')));
    return root;
  }
  const next = () => {
    if (runner) runner.destroy();
    bar.firstChild.style.width = Math.round(i / set.length * 100) + '%';
    if (i >= set.length) return done();
    const g = writing.glyph(mod, set[i]);
    const review = !!writing.W().cards[g.char];
    runner = jamoRunner(app, g, {
      stages: review ? ['free'] : ['watch', 'trace', 'free'], traceRounds: 1, compact: true,
      onDone: (r) => { results.push(r); i++; next(); },
      onSkip: () => { i++; next(); }, skipLabel: 'Skip',
    });
    swap(body, h('p.counter', null, (review ? 'Review ' : 'New letter ') + (i + 1) + ' / ' + set.length), runner.el);
  };
  const done = () => {
    i = set.length + 1;
    store.markStep('write');
    const acc = results.length ? results.reduce((a, r) => a + r.accuracy, 0) / results.length : 0;
    swap(body, h('div.card.end-card', { 'data-test': 'write-session-done' },
      h('div.big-emoji', { 'aria-hidden': 'true' }, '✍️'),
      h('h2', null, 'Writing done'),
      results.length ? h('p.score', null, Math.round(acc * 100) + '%') : null,
      h('p.muted', null, results.map((r) => r.glyph).join(' ') || 'Skipped for today'),
      h('div.actions.col', null,
        app.sprint ? btn('Continue sprint →', () => app.finish('write'), 'primary big', { 'data-test': 'finish' }) : btn('Back to Today', () => app.finish('write'), 'primary big', { 'data-test': 'finish' }),
        btn('Writing hub', () => app.go('write'), 'ghost'))));
    toast('Saved ✓');
  };
  next();
  return { el: root, inProgress: () => i > 0 && i < set.length, savePartial() { store.flush(); }, destroy() { if (runner) runner.destroy(); } };
}
