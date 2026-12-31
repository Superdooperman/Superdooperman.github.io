// TALL SHAFT (swing-feel prototype, Oct 28 2026), now the outside of a tower built from
// Superdooperman's tower kit sheet: three independent layers.
//   a facade      seamless 4 x 6-tile wall blocks on a fixed 7-block-wide grid (js/kit/facade.js),
//                 art only: no collision, no grapple points.
//   b platforms   short/medium/long iron gratings (one-way), balconies, corner balconies, open ledges
//                 (js/kit/pieces.js): the only collision; every exposed ledge corner and top is
//                 grappleable, a stacked piece cancels what it covers.
//   c attachments flagpoles, lanterns, cages, beam + rope, chain + ring, banner brackets, hooks,
//                 railing end posts, statues, gargoyles (js/kit/props.js): grips and decoration.
// No hanging rings. The route (b + c) is SEEDED (js/kit/route.js) over the facade, so no two
// seeds climb alike and the route never follows the block seams. ?room=tall&seed=N picks one;
// test/tower-kit.test.mjs checks the default seed (and a sweep) with the generator's validator.
// The old hand-built ring room is tallShaftRings() (?room=tall&anchors=rings).
//   - The floor is solid and every platform sits over a lower one or the floor: a miss drops her
//     lower, never resets her. fallCost 'height' (default) or 'feather' (?fall=feather).
//   - Checkpoints: the floor and every second platform. A catch sends her to the last one.
//   - Freefall: the middle lane (c11-16, 6 wide) has no slab from the top to the floor.
import { blankRows, fillRect, putTile } from '../level.js';
import { towerRoute } from '../kit/route.js';
import { PROP_TYPES } from '../kit/props.js';
import { boxClear, SETPIECE_TYPES } from '../setpiece.js';

import { LATCH } from '../config.js';
import { coverLatches } from '../kit/dress.js';
import { validateRoom } from '../gen/validator.js';
import { movesFor } from '../gen/moves.js';

export const TALL_SEED = 1;
/** Seed -> its first finishable route attempt (towerRoute(seed, attempt)), found by
 *  tallAttempt() with the solver. Seeds 1..TALL_REROLL_N not listed are attempt 0 with no solve;
 *  any other seed is solved at load (about 8 s a try in node for the dense tower). test/tall-shaft.test.mjs re-checks every entry; regenerate it if the generator changes
 *  (node tools/tall-reroll.mjs). */
export const TALL_REROLL = Object.freeze({ 2: 1, 6: 1, 23: 1, 37: 3, 39: 1, 40: 1 }); // seeds 1-40; unlisted = attempt 0 (regenerated Dec 30 2026 with the 6-tile latch spacing)
export const TALL_REROLL_N = 40;
export const TALL_MAX_ATTEMPTS = 16;
/** The table's attempt for a seed, or undefined when the seed is outside the table. */
export function tallTableAttempt(seed) {
  return Number.isInteger(seed) && seed >= 1 && seed <= TALL_REROLL_N ? (TALL_REROLL[seed] ?? 0) : undefined;
}

/** The built route for a seed (assembly, facade, steps), for the room, tests and docs. */
export function tallShaftKit(seed = TALL_SEED, attempt = TALL_REROLL[seed] ?? 0) { return towerRoute(seed, attempt); }

/** Can the generator's solver finish this room (spawn to exit)? The prototype stays on the
 *  legacy feel (feel fix 1 did not retune it, and TALL_REROLL was found with it): it is solved,
 *  and played (def.feel), in 'legacy'. */
export function tallSolve(def) {
  // the feel goes to the probes directly; the global SETTINGS is never changed (audit F6)
  return validateRoom(def, movesFor({ id: `tall-${def.seed}-${def.attempt}`, flip: false, phys: def.rows, anchors: def.anchors, props: def.props, latch: def.latch }, 'legacy'));
}
/** The first attempt whose route the solver can finish. Deterministic: same seed, same answer. */
export function tallAttempt(seed) {
  for (let a = 0; a < TALL_MAX_ATTEMPTS; a++) if (tallSolve(buildTall(seed, a)).ok) return a;
  throw new Error(`tall shaft seed ${seed}: no finishable route in ${TALL_MAX_ATTEMPTS} attempts`);
}

/** The room for a seed. The generator rejects a route its solver can't finish and rerolls
 *  (attempt 1, 2, ... each its own stream), so every seed is finishable. attempt: force one. */
export function tallShaft({ fallCost = 'height', seed = TALL_SEED, attempt } = {}) {
  return buildTall(seed, attempt ?? tallTableAttempt(seed) ?? tallAttempt(seed), fallCost);
}

/** The prototype room: the kit tower with the same latch spacing as every other room (config LATCH). */
function buildTall(seed, attempt, fallCost = 'height') {
  const def = { ...buildKitTower(seed, attempt, { fallCost }), latch: { gap: LATCH.gap, order: LATCH.order } };
  coverLatches(def);
  return def;
}

/** The shaft's set piece (js/setpiece.js): one cracked gargoyle on the wall over a climb platform
 *  (the watchman's, if there is one), 4-7 rows up, with open air straight down to that platform, so
 *  a yank drops it on him and its rubble plugs that column of the climb. Seeded by the route only
 *  (no RNG): same seed, same spot. The solver never sees it (it is not a kit prop), so every seed
 *  validates exactly as before. */
export function tallSetpieces(def) {
  const rows = def.rows;
  const open = (c, r) => rows[r]?.[c] === '.';
  const boxes = (def.props || []).map((p) => ({ c0: p.c, c1: p.c + (p.w ?? PROP_TYPES[p.type]?.w ?? 1) - 1, r0: p.r, r1: p.r + (PROP_TYPES[p.type]?.h ?? 1) - 1 }));
  const free = (c, r) => !boxes.some((b) => c + 1 >= b.c0 && c <= b.c1 && r >= b.r0 && r <= b.r1);
  const g = def.guards[0];
  const mid = def.steps.slice(1, -1);
  const order = [...(g ? mid.filter((s) => s.top === g.floor && s.c0 <= g.c && g.c <= s.c1) : []), ...mid.slice(Math.floor(mid.length / 3)), ...mid];
  for (const s of order) {
    if (s.c1 - s.c0 < 3) continue;
    const centre = g && s.top === g.floor ? g.c : Math.floor((s.c0 + s.c1) / 2);
    const cols = [];
    for (let c = s.c0; c < s.c1; c++) cols.push(c);
    cols.sort((a, b) => Math.abs(a + 1 - centre) - Math.abs(b + 1 - centre));
    for (const c of cols) for (let k = 4; k <= 7; k++) {
      const r = s.top - k;
      if (r < 1 || !boxClear(rows, 'gargoyle', c, r) || !free(c, r)) continue;
      let clear = true;
      for (let rr = r + 1; rr < s.top && clear; rr++) clear = open(c, rr) && open(c + 1, rr);
      if (clear && rows[s.top][c] !== '.' && rows[s.top][c + 1] !== '.') return [{ type: 'gargoyle', c, r, flip: c + 1 > def.rows[0].length / 2 }];
    }
  }
  return [];
}


/** A crown-sized chandelier hanging under a mid/upper climb platform on a 5-9 tile chain,
 *  in open air, not on top of the shaft's gargoyle. Seeded by the route only (no extra RNG).
 *  Returns [] only if no hang fits; every seed 1-20 is expected to place one. */
export function tallChandelier(def, taken = []) {
  const rows = def.rows;
  const cols = rows[0].length;
  const W = SETPIECE_TYPES.chandelier.w;
  const H = SETPIECE_TYPES.chandelier.h;
  const boxes = [
    ...(def.props || []).map((p) => ({ c0: p.c, c1: p.c + (p.w ?? PROP_TYPES[p.type]?.w ?? 1) - 1, r0: p.r, r1: p.r + (PROP_TYPES[p.type]?.h ?? 1) - 1 })),
    ...taken.map((p) => {
      const t = SETPIECE_TYPES[p.type];
      return { c0: p.c, c1: p.c + t.w - 1, r0: p.r, r1: p.r + t.h - 1 };
    }),
  ];
  const blocked = (c, r) => boxes.some((b) => c + W - 1 >= b.c0 && c <= b.c1 && r + H - 1 >= b.r0 && r <= b.r1);
  const open = (c, r) => rows[r]?.[c] === '.';
  const solid = (c, r) => { const ch = rows[r]?.[c]; return !!ch && ch !== '.'; };
  const tries = [];
  const steps = (def.steps || []).slice(1);
  for (const s of steps) {
    const top = s.top;
    for (let k = 5; k <= 9; k++) {
      const r = top + k;
      if (r + H >= rows.length - 2) continue;
      for (let c = 1; c <= cols - W - 1; c++) {
        const cc = c + Math.floor(W / 2);
        // the chain wants a solid tile at the platform row above its column
        if (!solid(cc, top)) continue;
        if (!boxClear(rows, 'chandelier', c, r) || blocked(c, r)) continue;
        let clear = true;
        for (let rr = top + 1; rr < r && clear; rr++) clear = open(cc, rr);
        if (!clear) continue;
        const mid = Math.abs(cc - cols / 2);
        const belowOpen = open(cc, r + H) && open(cc, Math.min(rows.length - 1, r + H + 2));
        // prefer mid-height hangs, more open air below, nearer the shaft centre
        const midH = Math.abs((top + r) / 2 - rows.length * 0.45);
        tries.push({ type: 'chandelier', c, r, score: (belowOpen ? 24 : 0) - mid - midH - Math.abs(k - 6) });
      }
    }
  }
  tries.sort((a, b) => b.score - a.score || a.r - b.r || a.c - b.c);
  if (!tries.length) return [];
  const best = tries[0];
  return [{ type: 'chandelier', c: best.c, r: best.r }];
}

/** The kit tower room for a seed and attempt. Defaults are the tall-shaft prototype (legacy feel,
 *  ROUTE.towerRows). Feel pass 1 (G) builds its vertical rooms with this too: opts.feel,
 *  opts.towerRows (taller), opts.name. Nothing here is new generation: the same seeded route,
 *  dressing and kit. */
export function buildKitTower(seed, attempt, { fallCost = 'height', feel = 'legacy', towerRows, name } = {}) {
  const R = towerRoute(seed, attempt, towerRows ? { towerRows } : {});
  const A = R.assembly;
  const spawn = { c: R.steps[0].side === 'L' ? 22 : 4, r: R.floorTop - 1 }; // (28-col tower: audit S8)
  const last = R.steps[R.steps.length - 1];
  const exit = { c: last.side === 'L' ? last.c0 + 1 : last.c1 - 1, r: last.top - 1 };
  A.mark('P', spawn.c, spawn.r);
  A.mark('E', exit.c, exit.r);
  // every hanging lantern is a danger light: its lamp (bottom cell of the 1x2 box) is a lamp tile
  for (const p of A.props) if (p.type === 'hanging-lantern' && A.grid[p.r + 1]?.[p.c] === '.') A.mark('L', p.c, p.r + 1);
  const def = A.def();
  const mids = R.steps.slice(0, -1).filter((_, k) => k % 2 === 1);
  const guardOn = R.steps.slice(1, -1).find((s) => s.c1 - s.c0 >= 7 && !s.stacked);
  const room = {
    name: name ?? (attempt ? `TALL SHAFT #${seed}.${attempt}` : `TALL SHAFT #${seed}`),
    ...def,
    facade: R.facade,
    pieces: A.layout().map((q) => ({ ...q })), // layer b placements, for the kit art (js/kit/draw.js)
    steps: R.steps,
    seed,
    attempt,
    tall: true,
    feel,
    fallCost,
    autoExit: true,
    guards: guardOn ? [{ c: Math.floor((guardOn.c0 + guardOn.c1) / 2), dir: 1, c0: guardOn.c0, c1: guardOn.c1, speed: 30, floor: guardOn.top }] : [],
    searchlights: [],
    prompts: [],
    checkpoints: [
      { c0: 0, c1: R.cols - 1, x: spawn.c + 0.5, top: R.floorTop },
      ...mids.map((s) => ({ c0: s.c0, c1: s.c1, x: (s.c0 + s.c1 + 1) / 2, top: s.top })),
    ],
  };
  const gargoyles = tallSetpieces(room); // one cracked gargoyle over a climb platform
  room.setpieces = [...gargoyles, ...tallChandelier(room, gargoyles)];
  return room;
}

// ---- the ring version (before the kit), kept for comparison: ?room=tall&anchors=rings -------
const TR = { cols: 30, rows: 46, floor: 43, ledges: [[23, 29, 37], [0, 9, 31], [23, 29, 19], [0, 9, 13], [23, 29, 6]], perch: [11, 16, 25],
  rings: [[15, 36], [13, 30], [8, 25], [15, 20], [12, 14], [17, 7], [20, 16], [20, 28], [14, 34]] };
export function tallShaftRings({ fallCost = 'height' } = {}) {
  const t = blankRows(TR.cols, TR.rows);
  fillRect(t, TR.floor, TR.rows - 1, 0, TR.cols - 1, '#');
  for (const [c0, c1, top] of TR.ledges) fillRect(t, top, top, c0, c1, 'g'); // the climb's side ledges: iron grating
  fillRect(t, TR.perch[2], TR.perch[2], TR.perch[0], TR.perch[1], '=');
  for (const [c, r] of TR.rings) putTile(t, r, c, 'a');
  putTile(t, 30, 26, 'L'); putTile(t, 42, 3, 'P'); putTile(t, 5, 27, 'E');
  return { name: 'TALL SHAFT (rings)', rows: t, anchors: 'rings', tall: true, fallCost, autoExit: true,
    // Side ledge: a flashlight on the centre perch (28 px up) covers the whole climb.
    guards: [{ c: 4, dir: 1, c0: 0, c1: 9, speed: 30, floor: 31 }], searchlights: [], prompts: [],
    checkpoints: [{ c0: 0, c1: 29, x: 3.5, top: 43 }, { c0: 0, c1: 9, x: 4.5, top: 31 }, { c0: 11, c1: 16, x: 13.5, top: 25 }, { c0: 23, c1: 29, x: 25.5, top: 19 }, { c0: 0, c1: 9, x: 4.5, top: 13 }] };
}
