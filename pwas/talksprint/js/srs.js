// FSRS wrapper around the vendored ts-fsrs (window.FSRS). © 2026 Superdooperman
// One sentence = one card. Cards are stored as plain JSON (dates as ISO strings).
import * as store from './store.js';

const F = window.FSRS;
export const Rating = F ? F.Rating : { Again: 1, Hard: 2, Good: 3, Easy: 4 };
export const State = F ? F.State : { New: 0, Learning: 1, Review: 2, Relearning: 3 };
export const GRADES = [Rating.Again, Rating.Hard, Rating.Good, Rating.Easy];
export const GRADE_LABEL = { 1: 'Again', 2: 'Hard', 3: 'Good', 4: 'Easy' };

let scheduler = null;
let sig = '';

export function defaultParams() { return F.generatorParameters(); }

function params() {
  const s = store.getState();
  const p = { request_retention: +s.settings.retention || 0.9, maximum_interval: +s.fsrs.maximum_interval || 36500, enable_fuzz: !!s.fsrs.enable_fuzz };
  if (Array.isArray(s.fsrs.w) && s.fsrs.w.length >= 17) p.w = s.fsrs.w.map(Number);
  return p;
}

export function fsrsInstance() {
  const p = params();
  const k = JSON.stringify(p);
  if (!scheduler || k !== sig) {
    try { scheduler = F.fsrs(F.generatorParameters(p)); }
    catch (e) { console.warn('Bad FSRS params, using defaults', e); scheduler = F.fsrs(F.generatorParameters({ request_retention: p.request_retention })); }
    sig = k;
  }
  return scheduler;
}

export function currentParams() { return fsrsInstance().parameters; }

function toJSON(card) { return JSON.parse(JSON.stringify(card)); }

export function newCard() { return toJSON(F.createEmptyCard(store.nowDate())); }

/** Preview of all four outcomes: {1:{card,due},...} */
export function preview(card) {
  const r = fsrsInstance().repeat(card || newCard(), store.nowDate());
  const out = {};
  for (const g of GRADES) out[g] = { card: r[g].card, due: new Date(r[g].card.due).getTime() };
  return out;
}

/** Rate the card for sentence id; stores card + full review log. Returns new card JSON. */
export function rate(id, rating, elapsedMs) {
  const p = store.progress();
  const t = store.now();
  const prev = p.cards[id] || newCard();
  const res = fsrsInstance().next(prev, new Date(t), rating);
  const card = toJSON(res.card);
  p.cards[id] = card;
  if (!p.introduced[id]) p.introduced[id] = t;
  p.log.push({ id, rating, ts: t, elapsed: Math.round(elapsedMs || 0), state: prev.state, due: card.due, s: +(+card.stability).toFixed(3) });
  const d = store.today();
  d.reviews = (d.reviews || 0) + 1;
  store.save();
  return card;
}

/** Schedule an arbitrary card (e.g. writing cards kept in their own namespace). No logging, no counters. */
export function nextCard(prev, rating) {
  const res = fsrsInstance().next(prev || newCard(), store.nowDate(), rating);
  return toJSON(res.card);
}

export function dueAt(card) { return new Date(card.due).getTime(); }
export function isDue(card, at) { return dueAt(card) <= (at == null ? store.now() : at); }

export function retrievability(card) {
  if (!card || card.state === State.New) return 0;
  try { return +fsrsInstance().retrievability(card, store.nowDate()) || 0; } catch (e) { return 0; }
}

/** listen while weak (stability < 4 days) or recognize-only register; produce once stable. */
export function modeFor(card, sentence) {
  if (sentence && (sentence.register === 'banmal' || sentence.recognizeOnly)) return 'listen';
  if (!card || card.state === State.New || (+card.stability || 0) < 4) return 'listen';
  return 'produce';
}

export function dueIds(limit) {
  const p = store.progress();
  const t = store.now();
  const ids = Object.keys(p.cards).filter((id) => isDue(p.cards[id], t));
  ids.sort((a, b) => dueAt(p.cards[a]) - dueAt(p.cards[b]));
  return limit ? ids.slice(0, limit) : ids;
}

export function stats() {
  const p = store.progress();
  const ids = Object.keys(p.cards);
  let sum = 0, n = 0;
  for (const id of ids) { const c = p.cards[id]; if (c.state !== State.New) { sum += retrievability(c); n++; } }
  return { learned: ids.length, retention: n ? sum / n : null, due: dueIds().length };
}

export function fmtInterval(ms) {
  const m = ms / 60000;
  if (m < 1) return '<1m';
  if (m < 60) return Math.round(m) + 'm';
  const h = m / 60;
  if (h < 24) return Math.round(h) + 'h';
  const d = h / 24;
  if (d < 30) return Math.round(d) + 'd';
  const mo = d / 30.44;
  if (mo < 12) return (mo < 10 ? mo.toFixed(1).replace(/\.0$/, '') : Math.round(mo)) + 'mo';
  return (d / 365.25).toFixed(1).replace(/\.0$/, '') + 'y';
}
