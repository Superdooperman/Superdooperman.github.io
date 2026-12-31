// The room generator (BUILD-PLAN M3; BRIEF "Level generation").
//
// generateRoom(seed, floor, index, opts) -> a level definition the sim can run, or throws.
// generateTower(seed) -> 3 floors x 4 rooms (the 4th room of each floor is a perch) + the vault.
//
// For each room: pick a template of the right kind whose entry is on the side the last room's
// exit was on (flipping it if needed), then spend the floor's difficulty budget on its sockets
// (guard 3, sweeping searchlight 2, lamp 1), scatter optional rings, loot and shadow, and run the
// no-alert-path validator. A room it cannot prove is re-rolled (new socket fill), then another
// template is tried; the last resort is the template with nothing in it (required rings only),
// which the tests prove is always passable. Every random choice comes from mulberry32 streams
// seeded by (tower seed, floor, room, attempt), so the same seed always gives the same tower.
//
// Round 3 pass 2: two of the three rooms of every floor carry a hand-authored set-piece chunk (chunks.js:
// a pull-down ambush, a launch shaft, a moon tower approach or an enemy encounter), stamped into a
// template it is known to fit and then proved like any other fill.
import { TEMPLATES } from './templates.js';
import { parseTemplate } from './template.js';
import { movesFor } from './moves.js';
import { validateRoom, buildCoverage } from './validator.js';
import { parseLevel } from '../level.js';
import { createRng, hashSeed } from './rng.js';
import { LIGHT, MINI_TOWER, LATCH, ENEMY } from '../config.js';
import { droneSpan } from '../enemies.js';
import { skyHighway } from './sky.js';
import { chunkPlan, chunkById, fitsOf, stampChunk, parseStamped } from './chunks.js';
import { dressGenerated, placeMiniTowers, hideGlimmers } from '../kit/dress.js';
import { createWorld } from '../sim.js';
import { attachSetpieces } from '../setpiece.js';
import { LANE, roomLanes, worstFloor } from '../lanes.js';
import { replayRoom } from './path-player.js';

export const COST = Object.freeze({ guard: 3, sweep: 2, lamp: 1 });
/** Difficulty budget per room. Floor 1 low (the tutorial tower), the vault high. */
export const BUDGET = Object.freeze({ 1: 6, 2: 8, 3: 10, perch: 2, vault: 13 });
export const MAX_GUARDS_FLOOR1 = 2; // BRIEF: "Floor 1: two guards per room at most and lots of dark"
export const SEARCHLIGHT_FROM_FLOOR = LIGHT.searchFromFloor; // BRIEF: "Searchlight ... shows up from floor 2" (tuned in config LIGHT)
export const REROLLS = 6; // socket re-rolls per template before trying another template
/** Re-rolls after the first FULL_BUDGET_ROLLS spend two points less each time, so a crowded fill
 *  gives way to a lighter one before the generator gives up on a template. */
export const FULL_BUDGET_ROLLS = 3;
export const rollBudget = (budget, roll) => Math.max(0, budget - 2 * Math.max(0, roll - FULL_BUDGET_ROLLS + 1));
/** How many of a chunk's known homes are tried before the room goes without it. */
export const CHUNK_TRIES = 3;
export const FLOORS = 3;
export const ROOMS_PER_FLOOR = 4; // the last one is the perch
export const VAULT_FLOOR = 4;

const kindFor = (floor, index) => (floor === VAULT_FLOOR ? 'vault' : index === ROOMS_PER_FLOOR - 1 ? 'perch' : 'normal');
export function budgetFor(floor, index) {
  const k = kindFor(floor, index);
  return k === 'normal' ? BUDGET[floor] : BUDGET[k];
}

const setTile = (rows, c, r, ch) => { rows[r] = rows[r].slice(0, c) + ch + rows[r].slice(c + 1); };

/** Fill a parsed template's sockets with rng; empty = nothing optional at all (the fallback). */
export function fillTemplate(pt, rng, budget, floor, empty = false) {
  const K = pt.chunk || null; // a set-piece chunk pays for its own watchers first; they are never left out
  const rows = pt.src.map((row) => row.replace(/[gSlh$vo]/g, (ch) => (ch === 'h' ? '#' : ch === 'v' ? '=' : '.')));
  const guards = [];
  const searchlights = [];
  let spent = 0;
  const bought = { guard: 0, sweep: 0, lamp: 0 };
  if (K) {
    for (const q of K.guards) { guards.push({ c: rng.int(q.c0, q.c1), dir: q.dir, c0: q.c0, c1: q.c1, floor: q.floor, speed: q.speed, ...(q.role ? { role: q.role } : {}) }); spent += COST.guard; bought.guard++; }
    for (const q of K.lights) {
      searchlights.push({ c: q.c, r: q.r, base: Math.PI / 2, amp: ENEMY.drone.amp, period: rng.int(40, 60) / 10, phase: rng.int(0, 628) / 100, role: 'drone', size: 'small', range: ENEMY.drone.range, half: ENEMY.drone.half,
        track: { amp: q.drone.amp, period: q.drone.period, phase: rng.int(0, 628) / 100 } });
      spent += COST.sweep; bought.sweep++;
    }
  }
  if (!empty) {
    const guardSockets = rng.shuffle(pt.guardSockets);
    const searchSockets = rng.shuffle(pt.searchSockets);
    const lampSockets = rng.shuffle(pt.lampSockets);
    const maxGuards = floor === 1 ? MAX_GUARDS_FLOOR1 : Infinity;
    for (;;) {
      const left = budget - spent;
      const can = [];
      if (left >= COST.guard && guardSockets.length && bought.guard < maxGuards) can.push('guard');
      if (left >= COST.sweep && searchSockets.length && floor >= SEARCHLIGHT_FROM_FLOOR && bought.sweep < LIGHT.searchMaxPerBand) can.push('sweep');
      if (left >= COST.lamp && lampSockets.length) can.push('lamp');
      if (!can.length) break;
      const what = rng.pick(can);
      spent += COST[what];
      bought[what]++;
      if (what === 'guard') {
        const s = guardSockets.pop();
        guards.push({ c: rng.int(s.c0, s.c1), dir: rng.chance(0.5) ? 1 : -1, c0: s.c0, c1: s.c1, floor: s.floor, speed: rng.int(26, 34) });
      } else if (what === 'sweep') {
        const s = searchSockets.pop();
        // point outward (away from the climb shaft); never sweep the shaft. Size is seeded.
        const outward = s.c + 0.5 < pt.cols / 2 ? 1 : -1;
        searchlights.push({ c: s.c, r: s.r, base: Math.PI / 2 + outward * rng.int(20, 50) / 100,
          amp: rng.int(15, 30) / 100, period: rng.int(40, 60) / 10, phase: rng.int(0, 628) / 100,
          size: rng.pick(LIGHT.searchSizes.slice()) });
        // round 3: in open air it may be a spotter drone instead (enemies.js), a short beam on a track
        const span = floor >= ENEMY.drone.fromFloor ? droneSpan(rows, s.c, s.r) : 0;
        if (rng.chance(ENEMY.drone.chance) && span) Object.assign(searchlights[searchlights.length - 1], { role: 'drone', size: 'small', base: Math.PI / 2,
          amp: ENEMY.drone.amp, range: ENEMY.drone.range, half: ENEMY.drone.half, track: { amp: span, period: rng.int(70, 100) / 10, phase: rng.int(0, 628) / 100 } });
      } else {
        const s = lampSockets.pop();
        setTile(rows, s.c, s.r, 'L');
      }
    }
    // r5 B: no optional ring in the sky band (the draw still happens, so the rest of the fill is unchanged)
    const skyY = LATCH.skyFrac * pt.rows;
    for (const s of pt.rings) if (!s.required && rng.chance(0.5) && s.r + 0.5 >= skyY) setTile(rows, s.c, s.r, 'a');
    for (const s of pt.lootSockets) if (rng.chance(0.6)) setTile(rows, s.c, s.r, 'm');
    for (const s of pt.hideSockets) if (rng.chance(0.7)) setTile(rows, s.c, s.r, s.wood ? '~' : 's');
  }
  for (const l of pt.lamps) setTile(rows, l.c, l.r, 'L');
  return { rows, guards, searchlights, spent, bought };
}

/** Round 3: one watchman of a guarded room may be a Lamp-Warden (enemies.js). Same patrol, cone and
 *  hearing, so the proof above still holds; a hash of the room picks him, no rng stream is drawn from. */
export function addWarden(def, seed, floor, index) {
  const W = ENEMY.warden; const n = def.guards.length;
  if (floor < W.fromFloor || !n) return 0;
  const own = def.guards.filter((g) => g.role === 'warden').length; if (own) return own; // a chunk brought its own
  const h = hashSeed(seed, floor, index, 'warden');
  if (h % 100 >= W.chance && !(floor === VAULT_FLOOR && n > 1)) return 0;
  def.guards[(h >>> 8) % n].role = 'warden';
  return 1;
}

/** Does the proof play through the real sim? A move that only just makes its ledge in a probe can miss it mid-path. */
function replays(def) { const o = replayRoom(createWorld, structuredClone(def), { feathers: 3 }); return o.done && !o.caught && !o.alerts; }
/** Does every floor of the dressed room hold the lane minimum (js/lanes.js)? */
function hasLanes(def) {
  const level = parseLevel(def); attachSetpieces(level, def); const m = roomLanes(level); const w = worstFloor(m);
  return m.hall >= LANE.min.hall && m.strong >= LANE.min.strong && (!w || w.coverage >= LANE.min.floor);
}
/** The last check on a finished, dressed room (a few ms). */
export const sound = (def) => hasLanes(def) && replays(def);

/**
 * Generate one room. opts.entrySide: 'L' or 'R' (the side the previous room's exit was on).
 * opts.avoid: template ids not to reuse. Returns a level definition plus a `gen` record.
 */
export function generateRoom(seed, floor, index, opts = {}) {
  const t0 = performance.now();
  const kind = kindFor(floor, index);
  const budget = budgetFor(floor, index);
  const pickRng = createRng(hashSeed(seed, floor, index, 'pick'));
  const entrySide = opts.entrySide ?? (pickRng.chance(0.5) ? 'L' : 'R');
  const avoid = new Set(opts.avoid || []);
  const zone = opts.zone || null;
  // tonight's set piece for this room, from the seed (opts.chunk: an id, or null for none)
  const chunkId = kind !== 'normal' ? null : opts.chunk !== undefined ? opts.chunk : chunkPlan(seed, zone)[`${floor}-${index}`] || null;
  const pool = TEMPLATES.filter((t) => t.kind === kind);
  const order = pickRng.shuffle(pool.filter((t) => !avoid.has(t.id))).concat(pickRng.shuffle(pool.filter((t) => avoid.has(t.id))));
  if (chunkId) {
    const homes = pickRng.shuffle(fitsOf(chunkId)); const fresh = homes.filter((f) => !avoid.has(f.template.id));
    order.unshift(...(fresh.length ? fresh : homes).slice(0, CHUNK_TRIES).map((f) => stampChunk(f.template, chunkById(chunkId), f.c0)));
  }
  let attempts = 0;
  let last = null;
  let spare = null; // proved, but its lanes are thin: dealt only if nothing better comes, or before the planned set piece is given up
  let slipped = null; // proved, but the proof slips in the sim: the very last resort
  const dress = (def) => { if (kind === 'normal' || kind === 'vault') dressGenerated(def, hashSeed(seed, floor, index, 'kit')); return def; };
  const timed = (def) => { def.gen.ms = performance.now() - t0; def.gen.coldMs = coldMs; def.gen.warmMs = def.gen.ms - coldMs; return def; };
  let coldMs = 0; // building movement graphs not cached yet (once per template and flip per process)
  for (const t of order) {
    if (spare && chunkId && !t.chunk) { if (replays(spare)) return timed(spare); slipped ||= spare; spare = null; }
    // flip so the entry lands on the requested side
    let pt = parseStamped(t, false);
    if (pt.entrySide !== entrySide) pt = parseStamped(t, true);
    const K = pt.chunk || null;
    const tb = performance.now();
    const moves = movesFor(pt);
    coldMs += performance.now() - tb;
    for (let roll = 0; roll <= REROLLS; roll++) {
      attempts++;
      const empty = roll === REROLLS && t === order[order.length - 1];
      const rng = createRng(hashSeed(seed, floor, index, t.id, roll));
      const fill = fillTemplate(pt, rng, rollBudget(budget, roll), floor, empty);
      const def = {
        name: `${floor === VAULT_FLOOR ? 'VAULT' : `FLOOR ${floor}-${index + 1}`} ${t.name.toUpperCase()}`,
        rows: fill.rows, guards: fill.guards, searchlights: fill.searchlights,
        autoExit: true, prompts: [], checkpoints: [],
        latch: { skyY: LATCH.skyFrac * pt.rows, gap: LATCH.gap, order: LATCH.order }, // r5 B/C (level.js thins the kit latches)
      };
      if (K) {
        if (K.pieces.length) def.setpieces = K.pieces.map((p) => ({ ...p }));
        if (K.tower) def.miniTowers = [{ id: `mt-${floor}-${index}-court`, ...K.tower, relit: false }];
      }
      if (zone) def.zone = zone;
      // lanes are far cheaper than a proof: with a spare in hand, a fill whose lanes are thin is not worth proving
      if (spare && !hasLanes(dress({ ...structuredClone(def), gen: { floor, index } }))) continue;
      const v = validateRoom(def, moves);
      last = v;
      // r5 B: a fill whose rings let her go entry -> exit along the top band is refused like a failed proof
      if (v.ok && skyHighway(moves, pt.entry, pt.exit, new Set(parseLevel(def).rings.map((r) => r.id)))) { last = { ok: false, reason: 'sky highway' }; continue; }
      if (v.ok) {
        def.gen = { seed, floor, index, kind, template: t.base || t.id, ...(K ? { chunk: { id: K.id, kind: K.kind, at: t.chunk.c0, c0: K.c0, c1: K.c1, r0: K.r0, r1: K.r1 } } : {}), flip: pt.flip, entrySide: pt.entrySide, exitSide: pt.exitSide,
          budget, spent: fill.spent, bought: fill.bought, attempts, path: v.path, pathSlots: v.slots,
          fallback: empty, wardens: addWarden(def, seed, floor, index), ms: performance.now() - t0, coldMs, warmMs: performance.now() - t0 - coldMs };
        dress(def);
        if (!hasLanes(def)) spare ||= def; // replayed only if it comes to be used: a replay is the dear part
        else if (replays(def)) return timed(def);
        else slipped ||= def;
        last = { ok: false, reason: 'not sound' };
      }
    }
  }
  if (spare && replays(spare)) return timed(spare);
  if (spare || slipped) return timed(slipped || spare);
  throw new Error(`generateRoom(${seed}, ${floor}, ${index}): nothing validated (${last && last.reason})`);
}

/**
 * Build everything the generator caches, so later rooms only pay for socket fills and searches:
 * every template's movement graph in both flips (the costly part, ~30-220 ms each), and the
 * guard sight cones along every patrol socket. The game can call this behind the title screen.
 * Returns the ms spent.
 */
export function prepareGenerator() {
  const t0 = performance.now();
  for (const t of TEMPLATES) {
    for (const flip of [false, true]) {
      const pt = parseTemplate(t, flip);
      const moves = movesFor(pt);
      const fill = fillTemplate(pt, createRng(1), 0, 1, true);
      for (const speed of [26, 30, 34]) {
        const guards = pt.guardSockets.flatMap((s) => [1, -1].map((dir) => ({ c: s.c0, dir, c0: s.c0, c1: s.c1, floor: s.floor, speed })));
        const searchlights = pt.searchSockets.map((s) => ({ c: s.c, r: s.r, base: Math.PI / 2, amp: 0, period: 5, phase: 0 }));
        const level = parseLevel({ name: 'warm', rows: fill.rows, guards, searchlights });
        buildCoverage(level, 300, moves.cache || (moves.cache = new Map())).ensure(299);
      }
      validateRoom({ name: 'warm', rows: fill.rows, guards: [], searchlights: [] }, moves); // and the search code
    }
  }
  return performance.now() - t0;
}

/** The whole night: floors 1-3 (4 rooms each, the 4th a perch) and the vault. */
export function generateTower(seed) {
  const s = seed >>> 0;
  const floors = [];
  let side = null;
  for (let f = 1; f <= FLOORS + 1; f++) {
    const rooms = [];
    const n = f === VAULT_FLOOR ? 1 : ROOMS_PER_FLOOR;
    for (let i = 0; i < n; i++) {
      const room = generateRoom(s, f, i, { entrySide: side ?? undefined, avoid: rooms.map((r) => r.gen.template) });
      side = room.gen.exitSide; // the hatch she leaves by opens into the next room on that side
      rooms.push(room);
    }
    floors.push({ floor: f, vault: f === VAULT_FLOOR, rooms });
  }
  // a few mini moon towers per night (checkpoints). Seeded so a seed is repeatable.
  const rng = createRng(hashSeed(s, 'mini-towers'));
  const want = rng.int(MINI_TOWER.perLevelMin, MINI_TOWER.perLevelMax);
  const normals = floors.flatMap((fl) => fl.rooms.filter((r) => r.gen?.kind === 'normal'));
  const courts = normals.filter((r) => r.miniTowers?.length).length; // a moon tower approach brings its own
  rng.shuffle(normals.filter((r) => !r.miniTowers?.length)).slice(0, Math.max(0, want - courts)).forEach((room) => placeMiniTowers(room, createRng(hashSeed(s, room.gen.floor, room.gen.index, 'mt')), 1));
  hideGlimmers(floors.flatMap((fl) => fl.rooms), s); // art only (def.covers): after everything else, no rng stream
  return { seed: s, floors };
}
