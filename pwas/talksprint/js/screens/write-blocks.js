// Syllable block writing (#/write/blocks[/<syllable>]): jamo by jamo into initial / medial / final slots.
// © 2026 Superdooperman
import { h, btn, topbar, swap, put, shuffle, tl, langName } from '../ui.js';
import * as audio from '../audio.js';
import * as writing from '../writing.js';
import { slotsFor, writable, isSyllable } from '../strokes/hangul-blocks.js';
import { StrokeCanvas } from '../strokes/stroke-canvas.js';
import { createWriter } from '../strokes/writer.js';

export const EXTRA = ['가', '나', '한', '국', '사', '람', '밥', '꽃', '요', '위', '과', '원'];
export const BLOCK_FRAME = [0.05, 0.05, 0.95, 0.95];
const POS_LABEL = { initial: 'initial', medial: 'medial', final: 'final' };

const inFrame = (r, F = BLOCK_FRAME) => [F[0] + r[0] * (F[2] - F[0]), F[1] + r[1] * (F[3] - F[1]), F[0] + r[2] * (F[2] - F[0]), F[1] + r[3] * (F[3] - F[1])];

/** Canvas slots for a syllable: [{rect (canvas fractions), glyph, label, pos, jamo}] or null. */
export function canvasSlots(mod, syl) {
  const G = writing.glyphs(mod);
  const lay = slotsFor(syl, writing.blocksDef(mod));
  if (!lay || !writable(syl, G, writing.blocksDef(mod))) return null;
  return lay.slots.map((s, i) => ({ rect: inFrame(s.rect), glyph: Object.assign({ char: s.jamo }, G[s.jamo]), pos: s.pos, jamo: s.jamo, label: (i + 1) + ' ' + POS_LABEL[s.pos] + ' ' + s.jamo, labelAlign: s.pos === 'medial' ? 'right' : 'left' }));
}

/** Writable single-syllable items: script syllable/batchim items + common extras. */
export function blockPool(mod) {
  const G = writing.glyphs(mod);
  const B = writing.blocksDef(mod);
  const out = [];
  const seen = new Set();
  const add = (glyph, it) => {
    if (!glyph || [...glyph].length !== 1 || !isSyllable(glyph) || seen.has(glyph) || !writable(glyph, G, B)) return;
    seen.add(glyph);
    out.push({ glyph, rr: it ? it.rr : '', audio: it ? it.audio : null });
  };
  if (mod.script) for (const it of mod.scriptItemById.values()) if (it.kind === 'syllable' || it.kind === 'batchim') add(it.glyph, it);
  const byGlyph = new Map(mod.script ? [...mod.scriptItemById.values()].map((it) => [it.glyph, it]) : []);
  EXTRA.forEach((g) => add(g, byGlyph.get(g)));
  return out;
}

function learnedAll(mod, syl) {
  const lay = slotsFor(syl, writing.blocksDef(mod));
  return lay && lay.slots.every((s) => writing.practiced(s.jamo));
}

export function render(app, route) {
  const mod = app.mod;
  const syl = route.args[1];
  if (syl) {
    const pool = blockPool(mod);
    const runner = blockRunner(app, syl, {
      onDone: () => { const cands = pool.filter((p) => p.glyph !== syl); const nx = cands[Math.floor(Math.random() * cands.length)]; if (nx) app.go('write/blocks/' + encodeURIComponent(nx.glyph)); },
      doneLabel: 'Next block →',
    });
    if (!runner) return h('div.screen', null, topbar('Syllable blocks', { parent: 'write/blocks' }), h('div.card.empty', null, h('p', null, 'That block can\'t be written with the available stroke data.')));
    const root = h('div.screen.write-block', null, topbar('Write ' + syl, { parent: 'write/blocks' }), runner.el);
    return { el: root, destroy: () => runner.destroy() };
  }
  const pool = blockPool(mod);
  const ready = pool.filter((p) => learnedAll(mod, p.glyph));
  const rest = pool.filter((p) => !learnedAll(mod, p.glyph));
  const stats = writing.W().blocks;
  const tile = (p) => h('button.gg' + (stats[p.glyph] && stats[p.glyph].ok ? '.done' : ''), { type: 'button', lang: tl(), 'data-test': 'block-' + p.glyph, onclick: () => app.go('write/blocks/' + encodeURIComponent(p.glyph)) },
    h('span.gg-g', null, p.glyph), h('small', null, p.rr || ''));
  return h('div.screen.write-blocks', null,
    topbar('Syllable blocks', { parent: 'write' }),
    h('p.note', null, 'Every block is built from slots: initial consonant, vowel, and an optional final consonant. Write each letter into its slot.'),
    h('div.row', null, btn('🎲 Random block', () => { const src = ready.length ? ready : pool; const p = src[Math.floor(Math.random() * src.length)]; if (p) app.go('write/blocks/' + encodeURIComponent(p.glyph)); }, 'primary', { 'data-test': 'block-random' })),
    ready.length ? h('h2.section', null, 'From letters you\'ve written') : null,
    ready.length ? h('div.card', null, h('div.glyph-grid', null, ready.map(tile))) : null,
    h('h2.section', null, ready.length ? 'More blocks' : 'Blocks'),
    h('div.card', null, h('div.glyph-grid', null, rest.map(tile))),
    h('footer.foot', null, '© 2026 Superdooperman'));
}

/** Guided block writing. opts: {onDone(result), doneLabel, onSkip, compact}. Returns {el, destroy} or null. */
export function blockRunner(app, syl, opts = {}) {
  const mod = app.mod;
  const slots = canvasSlots(mod, syl);
  if (!slots) return null;
  const item = blockPool(mod).find((p) => p.glyph === syl) || { glyph: syl };
  const el = h('div.card.write-card.block-card', { 'data-test': 'block-card', 'data-syllable': syl });
  const fb = h('p.write-fb', { 'data-test': 'write-feedback', 'aria-live': 'polite' }, '');
  const controls = h('div.write-controls');
  const sc = new StrokeCanvas({ slots, guide: 'current', frame: 'block', showSlots: true, label: 'Block writing area for ' + syl });
  let guideOn = true;
  const play = () => audio.play(item.audio, { text: syl });
  const setFb = (text, cls, reason) => { fb.textContent = text; fb.className = 'write-fb' + (cls ? ' ' + cls : ''); fb.dataset.reason = reason || ''; };
  const slotHint = (i) => `Slot ${i + 1}: write ${slots[i].jamo} (${slots[i].pos})`;
  const result = h('div.block-result');
  put(el,
    h('div.write-head', null,
      h('div.write-glyph', { lang: tl() }, syl),
      h('div.write-meta', null, h('b', null, slots.map((s) => s.jamo).join(' + ')), h('small', null, item.rr || '')),
      h('button.icon-btn', { type: 'button', 'aria-label': 'Hear ' + syl, onclick: play }, '🔊')),
    sc.el, fb, result, controls);

  const writer = createWriter({
    sc, slots, skipCheck: () => writing.debugFlags.skipCheck,
    feedback: (text, res, k) => setFb(res.ok ? text : text, res.ok ? 'ok' : 'bad', res.reason),
    onSlot: (i) => setFb('✓ ' + slots[i - 1].jamo + ' — now ' + slotHint(i).toLowerCase(), 'ok', 'slot'),
    onDone: (stats) => done(stats),
  });
  setFb(slotHint(0), '', 'start');
  const toggle = btn('Guide: on', () => { guideOn = !guideOn; sc.setGuide(guideOn ? 'current' : false); toggle.textContent = 'Guide: ' + (guideOn ? 'on' : 'off'); }, 'ghost small', { 'data-test': 'guide-toggle' });
  swap(controls,
    toggle,
    btn('Show me', () => { writer.useHint(); sc.animate(writer.si); }, 'ghost small', { 'data-test': 'show-me' }),
    btn('Start over', () => { writer.reset(); setFb(slotHint(0), '', 'start'); }, 'ghost small', { 'data-test': 'block-reset' }),
    opts.onSkip ? btn('Skip', () => opts.onSkip(), 'ghost small', { 'data-test': 'write-skip' }) : null);

  function done(stats) {
    const ok = stats.firstTry === stats.strokes;
    writing.recordBlock(syl, ok);
    el.dataset.done = 'true';
    setFb(ok ? 'Perfect block!' : 'Block complete!', 'ok', 'block-done');
    play();
    swap(result, h('div.block-done', { 'data-test': 'block-done' },
      h('span.block-composed', { lang: tl() }, syl),
      h('small', null, Math.round(stats.firstTry / stats.strokes * 100) + '% strokes right first try')));
    const res = { syllable: syl, accuracy: stats.firstTry / stats.strokes };
    if (opts.compact && opts.onDone) { setTimeout(() => opts.onDone(res), 900); return; }
    swap(controls,
      btn('Write it again', () => { writer.reset(); swap(result); delete el.dataset.done; setFb(slotHint(0), '', 'start'); }, 'ghost', { 'data-test': 'block-again' }),
      opts.onDone ? btn(opts.doneLabel || 'Next →', () => opts.onDone(res), 'primary', { 'data-test': 'block-next' }) : null);
  }
  return { el, sc, writer, destroy() { sc.destroy(); } };
}

/** A few writable blocks for a lesson's syllable/batchim items. */
export function lessonBlocks(mod, items, n = 3) {
  const G = writing.glyphs(mod);
  const B = writing.blocksDef(mod);
  return shuffle(items.map((it) => it.glyph).filter((g) => g && [...g].length === 1 && writable(g, G, B))).slice(0, n);
}
