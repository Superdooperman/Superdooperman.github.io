// M4 the run (BUILD-PLAN M4): one night = floors 1-3 (4 rooms each, the 4th a perch), the vault,
// then the hand-made escape. What she holds, feathers, catches, intel (motes), time, the rank, the
// Returned item she is taking back tonight, the Stash, and the next night's seed. Pure: no DOM.
import { HEALTH, SHARDS } from './config.js';
import { hashSeed } from './gen/rng.js';
import { parseTemplate } from './gen/template.js';
import { movesFor } from './gen/moves.js';
import { validateRoom } from './gen/validator.js';
import { smokeGain, stashable, byId } from './powerups.js';
import { upgradeOpts, sanitizeShards } from './upgrades.js';
import { towerClues } from './moonrise.js';
import { shaftRoom } from './levels/vertical.js';
import { big2x2Room } from './levels/big-2x2.js';
import { wideShaftRoom } from './levels/wide-shaft.js';
import { lanternRow } from './levels/lantern-row.js';
import { placeNight, placeLevel } from './story-place.js';

/** The Returned shelf: what the Harbormaster took, one item back per cleared night.
 *  Items 3-5 are invented placeholders (copy review). */
export const RETURNED = Object.freeze([
  { id: 'music-box', name: "MRS. PELL'S MUSIC BOX", owner: 'MRS. PELL', line: 'IT PLAYS AGAIN. BLESS YOU, BATGUY.' },
  { id: 'ear-horn', name: "FARMER PECK'S EAR HORN", owner: 'FARMER PECK', line: 'FORECAST: GRATEFUL.' },
  { id: 'bell-clapper', name: "THE HARBOR BELL'S CLAPPER", owner: 'THE HARBOR', line: 'THE BELL RINGS AT DAWN AGAIN.' },
  { id: 'logbook', name: "THE FERRY CAPTAIN'S LOGBOOK", owner: 'CAPTAIN ODELL', line: 'EVERY CROSSING ACCOUNTED FOR.' },
  { id: 'kite', name: "LITTLE ADA'S KITE", owner: 'ADA', line: 'IT STILL FLIES! BLESS YOU, BATGUY.' },
]);

/** Tonight's item: the first not yet returned; once the shelf is full, one picked by the seed. */
export function targetFor(save, seed) {
  const left = RETURNED.filter((r) => !save.returned.includes(r.id));
  return left.length ? left[0] : RETURNED[hashSeed(seed, 'target') % RETURNED.length];
}

/** S: no catches and every mote; A: no catches; B: caught once; C: more. */
export function rankFor(catches, motes, totalMotes) {
  if (catches === 0) return totalMotes > 0 && motes >= totalMotes ? 'S' : 'A';
  return catches === 1 ? 'B' : 'C';
}

/** The next night's seed (AGAIN): deterministic from this one, 1..999999. */
export const nextSeed = (seed) => (hashSeed(seed, 'again') % 999999) + 1;

/** The escape: after the vault, down and out. Top-left to bottom-right, no watchers. */
export const ESCAPE_TEMPLATE = Object.freeze({
  id: 'x01', kind: 'escape', name: 'Escape', exitAnywhere: true,
  rows: [
    '..............................',
    '..............................',
    '.P............................',
    '#####.........................',
    '#####.....a...................',
    '................a.............',
    '........======.......$........',
    '..............................',
    '.....................a........',
    '..............................',
    '...............========.......',
    '..............................',
    '..$.......................E...',
    '##############################',
    '##############################',
    '##############################',
  ],
});

let escapeCache = null;
/** The escape room definition, with a validator path like a generated room (gen.path). */
export function escapeRoom() {
  if (!escapeCache) {
    const pt = parseTemplate(ESCAPE_TEMPLATE);
    const rows = pt.src.map((r) => r.replace(/\$/g, 'm'));
    const def = { name: 'ESCAPE', rows, guards: [], searchlights: [], autoExit: true, prompts: [], checkpoints: [] };
    const v = validateRoom(def, movesFor(pt));
    if (!v.ok) throw new Error(`escape room does not validate: ${v.reason}`);
    def.gen = { kind: 'escape', template: pt.id, path: v.path, pathSlots: v.slots, entrySide: 'L', exitSide: 'R' };
    escapeCache = def;
  }
  return structuredClone(escapeCache);
}

/** Every room of the night in order: 12 floor rooms, the vault, the escape. */
export function nightRooms(tower) {
  return [...tower.floors.flatMap((f) => f.rooms), escapeRoom()];
}
const countMotes = (def) => def.rows.reduce((n, r) => n + (r.match(/m/g) || []).length, 0);

/** Every room of a night as played (follow-up Nov 7 2026): THE HARBOR SHAFT first (one
 *  continuous vertical room, js/levels/vertical.js; the same room every night, so the tower's
 *  seeded rooms are unchanged), then the two big rooms (v2-main, Superdooperman, Nov 9 2026): THE WIDE
 *  HALL (levels/big-2x2.js) and THE WIDE SHAFT (levels/wide-shaft.js), fixed rooms like the
 *  shaft, then nightRooms(tower). opts.shaft false: without the shaft; opts.big false: without
 *  the big rooms (they follow the shaft, so they default to opts.shaft). opts.hub: LANTERN ROW first
 *  (levels/lantern-row.js; game.js asks for it), 'gated' with its gate shut until its tower wakes. */
export const BIG_ROOMS = Object.freeze([big2x2Room, wideShaftRoom]);
export function playRooms(tower, { shaft = true, big = shaft, hub = false } = {}) {
  return [...(hub ? [lanternRow({ gated: hub === 'gated' })] : []), ...(shaft ? [shaftRoom()] : []), ...(big ? BIG_ROOMS.map((make) => make()) : []), ...nightRooms(tower)];
}
export const isBig = (def) => def?.gen?.kind === 'big';

/** opts.rooms with opts.level: a docks level (zones.js buildLevel) instead of a night. opts.story false: no live lines. */
export function createRun(seed, save, tower, opts = {}) {
  const stash = save.stash && stashable(save.stash) ? save.stash : null;
  const level = opts.level || null; const rooms = opts.rooms || playRooms(tower, opts);
  if (opts.story !== false) { if (level) placeLevel(rooms, level, { seed }); else placeNight(rooms, { seed, gated: opts.hub === 'gated', docks: save.clears >= 1, unmasked: !!save.revealSeen }); }
  const upgrades = { ...(save.upgrades || {}) }; const ups = upgradeOpts(upgrades);
  return {
    seed, stash, rooms, index: 0,
    held: stash ? [stash] : [],
    smokeLeft: stash ? smokeGain([], stash) : 0,
    feathers: ups.feathers ?? HEALTH.startFeathers,
    // round 3: the upgrades she walks in with, tonight's moon shards, and where the unlit towers are
    upgrades, maxFeathers: ups.feathers ?? HEALTH.startFeathers, shards: 0, downs: 0, finishers: 0, moonrises: 0, clues: towerClues(rooms),
    catches: 0, alerts: 0, motes: 0, time: 0, snuffed: 0, ties: 0,
    totalMotes: rooms.reduce((n, r) => n + countMotes(r), 0),
    level, target: level ? null : targetFor(save, seed), // a docks level brings nothing back but the docks
    stolen: false, cleared: false, over: false,
  };
}

export const currentRoom = (run) => run.rooms[run.index];
export const isPerch = (def) => def?.gen?.kind === 'perch';
export const isVault = (def) => def?.gen?.kind === 'vault';
export const isEscape = (def) => def?.gen?.kind === 'escape';
export const isHub = (def) => !!def?.hub;
export const isShaft = (def) => def?.gen?.kind === 'shaft';
/** Floor number for the HUD (vault = 4, escape = 4 too). */
export const floorOf = (def) => def?.gen?.floor ?? 4;

/** Fold a finished (or failed) room's world into the run. */
export function absorbWorld(run, w) {
  run.catches += w.catches;
  run.alerts += w.alerts;
  run.motes += w.motes.size;
  run.time += w.time;
  run.feathers = w.feathers;
  if (w.smoke !== undefined && run.held.includes('smoke')) run.smokeLeft = w.smoke;
  run.ties += w.ties || 0;
  run.downs += w.downs || 0; run.finishers += w.stats?.finishers || 0; run.moonrises += w.stats?.moonrises || 0;
  run.shards += (w.shards || 0) + (w.phase === 'through' && !w.alerts && !w.catches ? SHARDS.quietRoom : 0); // a room with no alarm pays too
  run.snuffed += w.snuffed ? w.snuffed.size : 0;
}

/** Take a power-up at a perch. */
export function takePowerup(run, id) {
  if (!byId(id) || run.held.includes(id)) return false;
  run.smokeLeft += smokeGain(run.held, id);
  run.held.push(id);
  return true;
}

/** What the Stash can become after a cleared night: a held common or rare, or the current one. */
export function stashChoices(run) {
  const out = [];
  if (run.stash) out.push(run.stash);
  for (const id of run.held) if (stashable(id) && !out.includes(id)) out.push(id);
  return out;
}

/** Shards for the night as a whole (on top of what the rooms paid): a clear, and an S rank. */
export function nightShards(run) {
  if (!run.cleared) return run.shards;
  return run.shards + SHARDS.cleared + (rankFor(run.catches, run.motes, run.totalMotes) === 'S' ? SHARDS.rankS : 0);
}

/** Write the night into the save. cleared: the escape was finished. A failed night keeps the
 *  current Stash and the shelf as they were. */
export function finishNight(save, run, stashPick) {
  const out = structuredClone(save);
  out.nights += 1;
  out.shards = sanitizeShards((out.shards || 0) + nightShards(run)); // kept win or lose
  if (!run.cleared) return out;
  const rank = rankFor(run.catches, run.motes, run.totalMotes);
  const order = ['S', 'A', 'B', 'C'];
  const stashNow = () => { const choices = stashChoices(run); if (stashPick !== undefined && (stashPick === null || choices.includes(stashPick))) out.stash = stashPick; };
  if (run.level) { // the docks: the level's best rank, and nothing of the tower's
    out.levels = { ...(out.levels || {}) }; const had = out.levels[run.level];
    if (!had || order.indexOf(rank) < order.indexOf(had)) out.levels[run.level] = rank;
    stashNow(); return out;
  }
  out.clears += 1;
  const k = String(run.seed);
  if (!out.bestRankBySeed[k] || order.indexOf(rank) < order.indexOf(out.bestRankBySeed[k])) out.bestRankBySeed[k] = rank;
  if (!out.returned.includes(run.target.id)) out.returned.push(run.target.id);
  stashNow();
  out.revealSeen = true;
  return out;
}

/** "1:23" style time. */
export function fmtTime(s) {
  const m = Math.floor(s / 60);
  const ss = Math.floor(s % 60);
  return `${m}:${String(ss).padStart(2, '0')}`;
}
