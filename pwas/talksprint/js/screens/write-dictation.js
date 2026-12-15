// Dictation (#/write/dictation): hear a syllable/word, write it block by block (free write, no guide).
// Strokes are segmented per block by the expected decomposition and every jamo is verified by the engine.
// Unsure -> pick from 3–4 candidates. Always offers "Type it instead". © 2026 Superdooperman
import { h, btn, topbar, swap, put, shuffle, normalize, debugMode, tl, langName } from '../ui.js';
import * as audio from '../audio.js';
import * as store from '../store.js';
import * as writing from '../writing.js';
import { blocksOf, writable, slotsFor, decompose, compose } from '../strokes/hangul-blocks.js';
import { checkGlyph, recognize, fromRect, slotTolerance } from '../strokes/stroke-engine.js';
import { StrokeCanvas } from '../strokes/stroke-canvas.js';
import { canvasSlots } from './write-blocks.js';

let current = null; // debug hook: the prompted item
export function currentItem() { return current; }

export function pool(mod) {
  if (!mod.script) return [];
  const G = writing.glyphs(mod), B = writing.blocksDef(mod);
  return [...mod.scriptItemById.values()].filter((it) => ['syllable', 'batchim', 'word'].includes(it.kind) && it.audio && it.glyph
    && blocksOf(it.glyph).length === [...it.glyph].length && blocksOf(it.glyph).length <= 4 && blocksOf(it.glyph).every((b) => writable(b, G, B)));
}

/** Verify a drawing: blockStrokes[b] = array of strokes (canvas fractions). Returns {correct, blocks:[{ok, jamo:[{ok, jamo, alt}]}]} */
export function verify(mod, text, blockStrokes) {
  const G = writing.glyphs(mod), B = writing.blocksDef(mod);
  const sets = {
    initial: Object.fromEntries((B ? B.initials : []).filter((c) => G[c]).map((c) => [c, G[c]])),
    medial: Object.fromEntries((B ? B.medials : []).filter((c) => G[c]).map((c) => [c, G[c]])),
    final: Object.fromEntries(((B && B.writableFinals) || []).filter((c) => G[c]).map((c) => [c, G[c]])),
  };
  const blocks = blocksOf(text).map((syl, b) => {
    const slots = canvasSlots(mod, syl);
    const strokes = blockStrokes[b] || [];
    const counts = slots.map((s) => s.glyph.strokes.length);
    const total = counts.reduce((a, c) => a + c, 0);
    if (strokes.length !== total) return { ok: false, syl, countMismatch: true, drawn: strokes.length, expected: total, jamo: [] };
    let at = 0;
    const jamo = slots.map((s, i) => {
      const seg = strokes.slice(at, at + counts[i]).map((st) => fromRect(st, s.rect, 100));
      at += counts[i];
      const tol = slotTolerance(s.rect) * 1.35;
      const chk = checkGlyph(seg, s.glyph, { tolerance: tol });
      const shapeOk = chk.results.every((r) => r.ok || r.reason === 'direction' || r.reason === 'order');
      const ranked = recognize(seg, sets[s.pos] || {}, {});
      const top = ranked[0];
      const ok = shapeOk || (top && top.glyph === s.jamo && top.score > 0.6);
      const alt = ranked.filter((r) => r.glyph !== s.jamo).slice(0, 2).map((r) => r.glyph);
      return { ok, jamo: s.jamo, pos: s.pos, alt, score: top ? top.score : 0 };
    });
    return { ok: jamo.every((j) => j.ok), syl, jamo };
  });
  return { correct: blocks.length > 0 && blocks.every((b) => b.ok), blocks };
}

/** 3–4 options: the answer + recognition-based variants + similar items. */
export function candidates(mod, item, ver, all) {
  const out = [item.glyph];
  const add = (g) => { if (g && !out.includes(g) && out.length < 4) out.push(g); };
  const B = writing.blocksDef(mod);
  const syls = blocksOf(item.glyph);
  // variants: swap one jamo for a close recognition alternative
  ver.blocks.forEach((b, i) => {
    (b.jamo || []).forEach((j) => {
      for (const a of j.alt || []) {
        const d = decompose(b.syl, B);
        const parts = { initial: d.initial, medial: d.medial, final: d.final };
        parts[j.pos] = a;
        const syl = compose(parts.initial, parts.medial, parts.final, B);
        if (syl) add(syls.map((s, k) => (k === i ? syl : s)).join(''));
      }
    });
  });
  // similar items: same number of blocks, sharing jamo
  const jam = (t) => blocksOf(t).flatMap((s) => { const d = decompose(s, B); return d ? [d.initial, d.medial, d.final].filter(Boolean) : []; });
  const mine = new Set(jam(item.glyph));
  const sim = shuffle(all.filter((x) => x.glyph !== item.glyph && blocksOf(x.glyph).length === syls.length))
    .map((x) => ({ g: x.glyph, s: jam(x.glyph).filter((c) => mine.has(c)).length })).sort((a, b) => b.s - a.s);
  sim.forEach((x) => add(x.g));
  // last resort: simple vowel swaps
  const VOW = { 'ㅏ': 'ㅓ', 'ㅓ': 'ㅏ', 'ㅗ': 'ㅜ', 'ㅜ': 'ㅗ', 'ㅡ': 'ㅣ', 'ㅣ': 'ㅡ' };
  syls.forEach((s, i) => { const d = decompose(s, B); if (d && VOW[d.medial]) add(syls.map((x, k) => (k === i ? compose(d.initial, VOW[d.medial], d.final, B) : x)).join('')); });
  return shuffle(out);
}

export function render(app) {
  const mod = app.mod;
  const items = pool(mod);
  const root = h('div.screen.write-dictation');
  const body = h('div');
  put(root, topbar('Dictation', { parent: 'write' }), body);
  let inked = false; // strokes drawn on the current, unchecked item
  if (!items.length) { put(body, h('div.card.empty', null, h('p', null, 'No dictation items available yet.'))); return root; }
  let sc = null;
  let order = shuffle(items), oi = 0, score = 0, rounds = 0;
  const dbg = debugMode();

  const round = () => {
    if (sc) sc.destroy();
    if (oi >= order.length) { order = shuffle(items); oi = 0; }
    const item = order[oi++];
    const syls = blocksOf(item.glyph);
    current = { id: item.id, glyph: item.glyph, rr: item.rr, blocks: syls };
    let bi = 0;
    const strokes = syls.map(() => []);
    const play = () => audio.play(item.audio, { text: item.glyph });
    sc = new StrokeCanvas({ slots: canvasSlots(mod, syls[0]), guide: false, frame: 'block', showSlots: false, label: 'Write the block you hear' });
    inked = false;
    sc.opts.onStroke = (pts) => { inked = true; strokes[bi].push(pts); sc.accept(pts); paintCells(); };
    const cells = h('div.dict-cells', { 'data-test': 'dict-cells' });
    const paintCells = () => swap(cells, syls.map((_, i) => h('button.dict-cell' + (i === bi ? '.on' : '') + (strokes[i].length ? '.inked' : ''), { type: 'button', 'aria-label': 'Block ' + (i + 1), onclick: () => goBlock(i) },
      h('span', null, strokes[i].length ? '✎' : String(i + 1)))));
    const goBlock = (i) => {
      bi = i;
      sc.setSlots(canvasSlots(mod, syls[i]));
      sc.ink = [];
      strokes[i].forEach((p) => sc.ink.push({ points: p, slot: 0 }));
      sc.redraw();
      paintCells(); paintControls();
    };
    const controls = h('div.write-controls');
    const typeBox = h('div.dict-type');
    const fb = h('div.dict-fb', { 'aria-live': 'polite' });
    const paintControls = () => swap(controls,
      btn('Undo', () => { strokes[bi].pop(); sc.undo(); paintCells(); }, 'ghost small', { 'data-test': 'dict-undo' }),
      btn('Clear', () => { strokes[bi] = []; sc.clearInk(); paintCells(); }, 'ghost small', { 'data-test': 'dict-clear' }),
      bi < syls.length - 1 ? btn('Next block →', () => goBlock(bi + 1), 'primary', { 'data-test': 'dict-next-block' })
        : btn('Check ✓', check, 'primary', { 'data-test': 'dict-check' }));
    const finish = (correct, how) => {
      inked = false;
      rounds++;
      if (correct) score++;
      writing.recordDictation({ id: item.id, text: item.glyph, correct, how });
      sc.opts.readOnly = true;
      swap(controls, btn('Next →', round, 'primary big block', { 'data-test': 'dict-next' }));
      swap(typeBox);
      stat.textContent = score + ' / ' + rounds;
    };
    const showResult = (correct, msg) => {
      swap(fb, h('div.dict-result' + (correct ? '.ok' : '.bad'), { 'data-test': 'dict-result', 'data-correct': String(correct) },
        h('span.ko.big', { lang: tl() }, item.glyph), h('b', null, msg), h('small', null, [item.rr, item.meaning].filter(Boolean).join(' · '))));
      play();
    };
    function check() {
      const ver = writing.debugFlags.skipCheck ? { correct: true, blocks: [] } : verify(mod, item.glyph, strokes);
      if (ver.correct) { showResult(true, 'Correct! ✓'); finish(true, 'drawn'); return; }
      const opts = candidates(mod, item, ver, items);
      swap(fb, h('div.dict-cands', { 'data-test': 'dict-candidates' },
        h('p', null, ver.blocks.some((b) => b.countMismatch) ? 'Hmm — the number of strokes doesn\'t match. Which did you mean?' : 'Not sure I read that right. Which did you mean?'),
        h('div.opts.grid2', null, opts.map((o) => h('button.opt', { type: 'button', lang: tl(), 'data-test': 'dict-cand', 'data-ok': dbg ? String(o === item.glyph) : null, onclick: () => {
          if (o === item.glyph) { showResult(true, 'Yes — that\'s it. Your strokes were a bit unclear.'); finish(false, 'picked'); }
          else { showResult(false, 'Not quite — it was this:'); finish(false, 'picked-wrong'); }
        } }, o)))));
    }
    const typeIt = () => {
      const inp = h('input.text.type-in', { type: 'text', lang: tl(), inputmode: 'text', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', placeholder: '한글로 입력', 'aria-label': 'Type what you heard in Korean', 'data-test': 'dict-input' });
      const go = () => {
        const ok = normalize(inp.value) === normalize(item.glyph);
        showResult(ok, ok ? 'Correct! ✓ (typed)' : 'Not quite — it was this:');
        finish(ok, 'typed');
      };
      inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
      swap(typeBox, h('div.row', null, inp, btn('Check', go, 'primary', { 'data-test': 'dict-type-check' })));
      inp.focus();
    };
    swap(body,
      h('div.card.dict-card', { 'data-test': 'dict-card', 'data-blocks': String(syls.length) },
        h('div.row.spread', null,
          h('button.play-big', { type: 'button', 'aria-label': 'Play again', 'data-test': 'dict-play', onclick: play }, '▶'),
          h('div', null, h('b', null, 'Write what you hear'), h('small.muted', { style: { display: 'block' } }, syls.length + ' block' + (syls.length > 1 ? 's' : '') + ' · no guide')),
          stat),
        cells, sc.el, controls, fb,
        h('div.row.center', null, btn('⌨️ Type it instead', typeIt, 'ghost small', { 'data-test': 'dict-type' })), typeBox));
    paintCells(); paintControls();
    setTimeout(play, 200);
  };
  const stat = h('span.badge', { 'data-test': 'dict-score' }, '0 / 0');
  round();
  return { el: root, inProgress: () => inked, savePartial() { store.flush(); }, destroy() { if (sc) sc.destroy(); current = null; } };
}
