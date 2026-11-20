// Level 1: higher/lower card duel vs Dr. Monologue. Pure.
// The white cat's tail twitches UP if the next card is higher, DOWN if lower.
// The cat is honest most of the time (always, with Q's Assist). Best of 7: first to 4.
import { randInt } from './rng.js';

export const FACE = { 11: 'J', 12: 'Q', 13: 'K', 14: 'A' };
export const rankLabel = r => FACE[r] || String(r);
export const SUITS = ['♥', '★', '◆', '♣'];

export function newDuel(rng, { assist = false } = {}) {
  const s = {
    cur: randInt(rng, 4, 12), next: 0, suit: 0, nextSuit: 0,
    you: 0, him: 0, target: 4, round: 1,
    tell: 'up', honesty: assist ? 1 : 0.85, tilt: assist ? 0.8 : 0.7,
    over: false, winner: null, last: null, history: [],
  };
  dealNext(s, rng);
  return s;
}

export function dealNext(s, rng) {
  const cur = s.cur;
  const obviousUp = cur <= 8;
  let next = cur;
  while (next === cur) {
    if (rng() < s.tilt) next = obviousUp ? randInt(rng, Math.min(cur + 1, 14), 14) : randInt(rng, 2, Math.max(cur - 1, 2));
    else next = randInt(rng, 2, 14);
  }
  s.next = next;
  s.nextSuit = randInt(rng, 0, 3);
  const truth = next > cur ? 'up' : 'down';
  s.tell = rng() < s.honesty ? truth : truth === 'up' ? 'down' : 'up';
  return s;
}

export function guess(s, dir, rng) {
  if (s.over || (dir !== 'up' && dir !== 'down')) return null;
  const truth = s.next > s.cur ? 'up' : 'down';
  const correct = dir === truth;
  if (correct) s.you++; else s.him++;
  const res = { dir, truth, correct, from: s.cur, to: s.next, tell: s.tell, round: s.round };
  s.history.push(res);
  s.last = res;
  s.cur = s.next;
  s.suit = s.nextSuit;
  s.round++;
  if (s.you >= s.target) { s.over = true; s.winner = 'you'; }
  else if (s.him >= s.target) { s.over = true; s.winner = 'him'; }
  else dealNext(s, rng);
  return res;
}
