// Writing track state: per-jamo accuracy, writing FSRS cards (separate namespace — never mixed into
// sentence review counts), block/dictation/speed-reading results, debug flags. © 2026 Superdooperman
import * as store from './store.js';
import * as srs from './srs.js';
import { debugMode } from './ui.js';

export const GROUPS = [
  { id: 'basic', title: 'Basic consonants', glyphs: ['ㄱ', 'ㄴ', 'ㄷ', 'ㄹ', 'ㅁ', 'ㅂ', 'ㅅ', 'ㅇ', 'ㅈ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'] },
  { id: 'double', title: 'Double consonants', glyphs: ['ㄲ', 'ㄸ', 'ㅃ', 'ㅆ', 'ㅉ'] },
  { id: 'simple', title: 'Simple vowels', glyphs: ['ㅏ', 'ㅑ', 'ㅓ', 'ㅕ', 'ㅗ', 'ㅛ', 'ㅜ', 'ㅠ', 'ㅡ', 'ㅣ'] },
  { id: 'compound', title: 'Compound vowels', glyphs: ['ㅐ', 'ㅒ', 'ㅔ', 'ㅖ', 'ㅘ', 'ㅙ', 'ㅚ', 'ㅝ', 'ㅞ', 'ㅟ', 'ㅢ'] },
];
export const PASS_ACCURACY = 0.7;

// ---------- debug flags (only honoured with ?debug=1) ----------
const DBG_KEY = 'talksprint.writedebug';
const dbgState = (() => { try { return JSON.parse(localStorage.getItem(DBG_KEY) || '{}') || {}; } catch (e) { return {}; } })();
export const debugFlags = {
  get skipCheck() { return debugMode() && !!dbgState.skipCheck; },
  set skipCheck(v) { dbgState.skipCheck = !!v; saveDbg(); },
  get overlay() { return debugMode() && !!dbgState.overlay; },
  set overlay(v) { dbgState.overlay = !!v; saveDbg(); },
};
function saveDbg() { try { localStorage.setItem(DBG_KEY, JSON.stringify(dbgState)); } catch (e) { /* ignore */ } }

// ---------- data ----------
export function available(mod) { return !!(mod && mod.strokes && mod.strokes.glyphs && Object.keys(mod.strokes.glyphs).length); }
export function glyphs(mod) { return available(mod) ? mod.strokes.glyphs : {}; }
export function blocksDef(mod) { return available(mod) ? mod.strokes.blocks || null : null; }
/** Glyph groups for the hub: strokes.json "groups" (e.g. ja kana) or the Hangul groups. */
export function groups(mod) { return (available(mod) && Array.isArray(mod.strokes.groups) && mod.strokes.groups.length) ? mod.strokes.groups : GROUPS; }
/** Hub / step title, e.g. 'Write Hangul', 'Write kana'. */
export function title(mod) { return 'Write ' + ((available(mod) && mod.strokes.title) || 'Hangul'); }
export function allJamo(mod) {
  const g = glyphs(mod);
  const listed = groups(mod).flatMap((x) => x.glyphs).filter((c) => g[c]);
  return listed.concat(Object.keys(g).filter((c) => !listed.includes(c)));
}
export function byId(mod, id) {
  const g = glyphs(mod);
  for (const [ch, gl] of Object.entries(g)) if (gl.id === id || ch === id) return Object.assign({ char: ch }, gl);
  return null;
}
export function glyph(mod, ch) { const g = glyphs(mod)[ch]; return g ? Object.assign({ char: ch }, g) : null; }
/** Script item with the same glyph (name, rr, audio). */
export function scriptItem(mod, ch) {
  if (!mod || !mod.script) return null;
  for (const it of mod.scriptItemById.values()) if (it.glyph === ch && (it.kind === 'consonant' || it.kind === 'vowel')) return it;
  return null;
}
/** Jamo in the order the script trainer teaches them, then the rest. */
export function teachOrder(mod) {
  const out = [];
  if (mod && mod.script) for (const l of mod.script.lessons) for (const id of l.items || []) {
    const it = mod.scriptItemById.get(id);
    if (it && (it.kind === 'consonant' || it.kind === 'vowel') && glyphs(mod)[it.glyph] && !out.includes(it.glyph)) out.push(it.glyph);
  }
  for (const c of allJamo(mod)) if (!out.includes(c)) out.push(c);
  return out;
}

// ---------- state ----------
export function emptyWriting() {
  return { jamo: {}, cards: {}, log: [], blocks: {}, dictation: { n: 0, correct: 0, log: [] }, speed: [] };
}
export function W(p) {
  p = p || store.progress();
  if (!p.writing || typeof p.writing !== 'object') p.writing = emptyWriting();
  const w = p.writing;
  const d = emptyWriting();
  for (const k of Object.keys(d)) if (w[k] == null || typeof w[k] !== typeof d[k] || Array.isArray(w[k]) !== Array.isArray(d[k])) w[k] = d[k];
  return w;
}

export function stat(ch) { return W().jamo[ch] || null; }
export function accuracy(ch) { const s = stat(ch); return s && s.attempts ? s.firstTryCorrect / s.attempts : null; }
export function practiced(ch) { const s = stat(ch); return !!(s && s.attempts); }
export function passed(ch) { const s = stat(ch); if (!s) return false; return (s.attempts && s.firstTryCorrect / s.attempts >= PASS_ACCURACY) || (s.freeDone || 0) >= 1; }

/**
 * Record one practice round of a jamo. strokes = expected stroke count; firstTry = strokes right first try.
 * stage: 'trace'|'free'|'review'. completed free-write rounds count toward the milestone.
 */
export function recordRound(ch, { strokes, firstTry, hints = 0, stage = 'trace', completed = true }) {
  const w = W();
  const s = w.jamo[ch] || (w.jamo[ch] = { attempts: 0, firstTryCorrect: 0, lastAt: 0, rounds: 0, freeDone: 0, hints: 0 });
  s.attempts += strokes;
  s.firstTryCorrect += firstTry;
  s.rounds = (s.rounds || 0) + 1;
  s.hints = (s.hints || 0) + hints;
  if ((stage === 'free' || stage === 'review') && completed) s.freeDone = (s.freeDone || 0) + 1;
  s.lastAt = store.now();
  store.save();
  return s;
}

/** Rating from accuracy: all first try = Good (Easy if already well known), hint = Hard, failed = Again. */
export function ratingFor({ strokes, firstTry, hints, failed }, card) {
  if (failed || (strokes && firstTry / strokes < 0.5)) return srs.Rating.Again;
  if (hints) return srs.Rating.Hard;
  if (firstTry < strokes) return srs.Rating.Hard;
  if (card && card.state === srs.State.Review && (+card.stability || 0) >= 3) return srs.Rating.Easy;
  return srs.Rating.Good;
}

/** Introduce (on first practice) and rate the jamo's writing card. */
export function rateCard(ch, result) {
  const w = W();
  const prev = w.cards[ch] || null;
  const rating = ratingFor(result, prev);
  const card = srs.nextCard(prev, rating);
  w.cards[ch] = card;
  w.log.push({ id: 'w:' + ch, rating, ts: store.now(), state: prev ? prev.state : 0, due: card.due });
  store.today().steps.writeActivity = true;
  store.save();
  return { card, rating };
}

export function dueGlyphs(at) {
  const w = W();
  const t = at == null ? store.now() : at;
  return Object.keys(w.cards).filter((ch) => srs.isDue(w.cards[ch], t)).sort((a, b) => srs.dueAt(w.cards[a]) - srs.dueAt(w.cards[b]));
}
export function nextNew(mod, n) {
  const w = W();
  return teachOrder(mod).filter((c) => !w.cards[c]).slice(0, n);
}
/** Today's writing set: due cards first, then next new jamo. */
export function todaysSet(mod, n = 3) {
  const due = dueGlyphs().slice(0, n);
  return due.concat(nextNew(mod, Math.max(0, n - due.length))).slice(0, n);
}

export function writingDone(mod) {
  if (!available(mod)) return true;
  return allJamo(mod).every((c) => passed(c));
}
export function passedCount(mod) { return allJamo(mod).filter((c) => passed(c)).length; }

export function markAll(mod) {
  for (const c of allJamo(mod)) {
    const n = (glyphs(mod)[c].strokes || []).length;
    recordRound(c, { strokes: n, firstTry: n, stage: 'free' });
    if (!W().cards[c]) rateCard(c, { strokes: n, firstTry: n, hints: 0 });
  }
  store.save(true);
}

export function recordBlock(syl, ok) {
  const w = W();
  const b = w.blocks[syl] || (w.blocks[syl] = { n: 0, ok: 0, lastAt: 0 });
  b.n++; if (ok) b.ok++; b.lastAt = store.now();
  store.save();
}
export function recordDictation(entry) {
  const d = W().dictation;
  d.n++; if (entry.correct) d.correct++;
  d.log.push(Object.assign({ ts: store.now() }, entry));
  if (d.log.length > 500) d.log.splice(0, d.log.length - 500);
  store.save();
}
export function recordSpeed(result) {
  const w = W();
  w.speed.push(Object.assign({ ts: store.now() }, result));
  if (w.speed.length > 200) w.speed.splice(0, w.speed.length - 200);
  store.save(true);
}
