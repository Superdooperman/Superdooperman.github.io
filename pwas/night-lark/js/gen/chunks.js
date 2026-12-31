// Set-piece chunks (round 3 pass 2, docs/round3-design.md section 8): hand-authored slices, 10-14 columns wide and
// 8 rows tall, that the generator stamps into a room template. The template keeps its entry, its exit
// and everything outside the slice; the slice brings its own floor pieces, patrols, props, loot and moon
// tower, authored together so the pull-down really hangs over the walk.
//
//   rows     8 strings; the last one is the floor row and lands on the template's own floor. Room legend
//            (template.js), minus P and E, plus rotten boards 'w' and skylight glass 'W' (js/zip.js). ' ' keeps the template's tile, '.' clears it.
//   guards   { c0, c1, dir?, speed?, role? } patrols on the chunk's floor (or on `floor`, a chunk row).
//            They are always there: the generator pays for them first, then spends what is left.
//   lights   { c, r, drone: { amp, period } }: a spotter drone on its track
//   pieces   { type, c, r, flip? }: set pieces (setpiece.js), staged over a patrol
//   tower    { c, stack }: an unlit moon tower standing on the chunk's floor
//   kind     'ambush' | 'launch' | 'tower' | 'encounter' | 'loft'
//   floors   the first floor it may appear on; zone: only in that zone's rooms
//
// Which chunk fits which template, and where, is a baked table (chunk-fits.js, tools/gen/bake-fits.mjs):
// every entry was proven passable, hookable and free of a sky route. The generator still proves every
// filled room (validator.js), chunk or not.
import { parseTemplate } from './template.js';
import { TEMPLATES } from './templates.js';
import { ROOM_COLS } from '../config.js';
import { SETPIECE_TYPES } from '../setpiece.js';
import { hashSeed, createRng } from './rng.js';
import { CHUNK_FITS } from './chunk-fits.js';

export const CHUNK_H = 8;
export const CHUNK_KINDS = Object.freeze(['ambush', 'launch', 'tower', 'encounter', 'loft']);
export const CHUNK_NAMES = Object.freeze({ ambush: 'Pull-Down Ambush', launch: 'Lark Launch Shaft', tower: 'Moon Tower Approach', encounter: 'Enemy Encounter', loft: 'Shut Loft' });

export const CHUNKS = Object.freeze([
  // ---- Pull-Down Ambush: the fixture hangs over the walk ----
  { id: 'big-lamp', kind: 'ambush', name: 'Under the big lamp', floors: 1,
    rows: ['..========..', '............', '............', '............', '.$........$.', '............', '............', 'hh########hh'],
    guards: [{ c0: 1, c1: 10, speed: 28 }], pieces: [{ type: 'chandelier', c: 4, r: 1 }] },
  { id: 'gargoyle-gate', kind: 'ambush', name: 'Gargoyle gate', floors: 1,
    rows: ['....a##a....', '.....##.....', '.....##.....', '............', '............', '............', '............', 'h##########h'],
    guards: [{ c0: 2, c1: 9, speed: 28 }], pieces: [{ type: 'gargoyle', c: 7, r: 1 }, { type: 'gargoyle', c: 3, r: 1, flip: true }] },
  { id: 'chain-gallery', kind: 'ambush', name: 'Chain gallery', floors: 2,
    rows: ['=====..=====', '............', '............', '............', '......$.....', '............', '............', 'h##########h'],
    guards: [{ c0: 1, c1: 10, speed: 30 }, { c0: 2, c1: 9, dir: -1, speed: 26 }], pieces: [{ type: 'chandelier', c: 0, r: 1 }, { type: 'chandelier', c: 8, r: 1 }] },
  { id: 'cargo-crane', kind: 'ambush', name: 'Loose cargo', floors: 1, zone: 'docks',
    rows: ['.==========.', '............', '............', '............', '$...........', '............', '............', 'hh#########h'],
    guards: [{ c0: 2, c1: 10, speed: 28 }], pieces: [{ type: 'cargo', c: 5, r: 2 }] },
  { id: 'fog-bell', kind: 'ambush', name: 'The fog bell', floors: 2, zone: 'docks',
    rows: ['...======...', '............', '............', '............', '.$........$.', '............', '............', 'h##########h'],
    guards: [{ c0: 1, c1: 10, speed: 28 }, { c0: 1, c1: 10, dir: -1, speed: 32, role: 'warden' }], pieces: [{ type: 'fogbell', c: 5, r: 1 }] },
  // ---- Lark Launch Shaft: loot she sees from the floor, too high to jump, no hook on the way ----
  { id: 'long-fall', kind: 'launch', name: 'The long fall', floors: 1,
    rows: ['............', '$..$....$..$', '====....====', '............', '............', '............', '............', 'h##########h'],
    guards: [{ c0: 3, c1: 9, speed: 26 }] },
  { id: 'skylight', kind: 'launch', name: 'Skylight drop', floors: 1,
    rows: ['##........##', '##.$.$$.$.##', '##.======.##', '............', '............', '............', '............', 'hh########hh'],
    guards: [{ c0: 2, c1: 9, speed: 30 }] },
  // ---- Moon Tower Approach: a dark tower in the open with a crowd round it ----
  { id: 'moon-court', kind: 'tower', name: 'Moon court', floors: 1,
    rows: ['..............', '..............', '..............', '..............', '..............', '.$..........$.', '..............', 'h############h'],
    guards: [{ c0: 0, c1: 5, dir: 1, speed: 26 }, { c0: 8, c1: 13, dir: -1, speed: 26 }], tower: { c: 5, stack: 'low' } },
  { id: 'moon-gate', kind: 'tower', name: 'Moon gate', floors: 2,
    rows: ['..............', '..............', '..............', '..............', '..............', '..............', '..............', 'h############h'],
    guards: [{ c0: 0, c1: 5, dir: 1, speed: 26 }, { c0: 7, c1: 13, dir: -1, speed: 28, role: 'warden' }], lights: [{ c: 7, r: 1, drone: { amp: 3, period: 9 } }], tower: { c: 5, stack: 'low' } },
  // ---- Enemy Encounter ----
  { id: 'drone-alley', kind: 'encounter', name: 'Drone alley', floors: 2,
    rows: ['............', '............', '............', '............', '$..........$', '====....====', '............', 'hh########hh'],
    guards: [{ c0: 1, c1: 10, speed: 28 }], lights: [{ c: 5, r: 1, drone: { amp: 3, period: 8 } }] },
  { id: 'night-watch', kind: 'encounter', name: 'The night watch', floors: 2,
    rows: ['............', '............', '............', '$..........$', '===......===', '............', '............', 'hh########hh'],
    guards: [{ c0: 0, c1: 7, speed: 28 }, { c0: 4, c1: 11, dir: -1, speed: 26, role: 'warden' }], lights: [{ c: 6, r: 1, drone: { amp: 2.5, period: 9 } }] },
  { id: 'rope-bridge', kind: 'encounter', name: 'Rope bridge', floors: 1,
    rows: ['............', '............', '............', '............', '============', '............', '............', 'h#h######h#h'],
    guards: [{ c0: 1, c1: 10, floor: 4, speed: 28 }, { c0: 1, c1: 10, dir: -1, speed: 26 }] },
  // ---- Shut Loft (round 4): glimmers behind boards, or a shelf under a skylight. The line goes through, a zip takes her with it. Never the only way ----
  { id: 'nailed-loft', kind: 'loft', name: 'Nailed shut', floors: 2,
    rows: ['..########..', '..#$..a.$#..', '..#$....$#..', '..wwwwwwww..', '............', '............', '............', 'hh########hh'],
    guards: [{ c0: 1, c1: 10, speed: 28 }] },
  { id: 'glass-roof', kind: 'loft', name: 'Glass roof', floors: 2,
    rows: ['............', '.$..$a.$..$.', '............', '.###WWWW###.', '............', '............', '............', 'h##########h'],
    guards: [{ c0: 1, c1: 10, dir: -1, speed: 30 }] },
].map(Object.freeze));
export const chunkById = (id) => CHUNKS.find((k) => k.id === id) || null;
const templateById = new Map(TEMPLATES.map((t) => [t.id, t]));

/** The template's floor under columns c0..c1: the row they all share as their lowest standing row, or -1. */
export function floorUnder(rows, c0, c1) {
  let g = rows.length;
  for (let c = c0; c <= c1; c++) { let r = rows.length; while (r > 0 && '#h'.includes(rows[r - 1][c])) r--; if (c > c0 && r !== g) return -1; g = r; }
  return g >= CHUNK_H - 1 && g < rows.length ? g : -1;
}

/** Can the slice go here at all? Its floor is flat, and it cuts into no stone that holds something up. */
export function slotFor(template, chunk, c0) {
  const w = chunk.rows[0].length; const c1 = c0 + w - 1;
  if (c0 < 1 || c1 > ROOM_COLS - 2) return null;
  const g = floorUnder(template.rows, c0, c1); if (g < 0) return null;
  const top = g - CHUNK_H + 1;
  for (let r = top; r < g; r++) for (let c = c0; c <= c1; c++) if ('#hPEa'.includes(template.rows[r][c]) && !(template.rows[r][c] === 'a' && r > top)) return null;
  return { g, top };
}

/** The stamped template: the same object shape as templates.js, plus `chunk` (what the slice brings, in room columns). */
export function stampChunk(template, chunk, c0) {
  const at = slotFor(template, chunk, c0); if (!at) return null;
  const { g, top } = at; const w = chunk.rows[0].length;
  const rows = template.rows.map((row, r) => {
    const k = r - top; let out = row;
    if (k >= 0 && k < CHUNK_H) out = row.slice(0, c0) + chunk.rows[k].split('').map((ch, i) => (ch === ' ' ? row[c0 + i] : ch)).join('') + row.slice(c0 + w);
    // the slice brings the patrol of this floor: what is left of the template's own only stays if it is still a walk
    return out.replace(/g+/g, (s) => (s.length >= 5 && (k < 0 || k >= CHUNK_H - 2 ? r !== g - 1 : false) ? s : '.'.repeat(s.length)));
  });
  return {
    id: `${template.id}+${chunk.id}@${c0}`, base: template.id, kind: template.kind, name: chunk.name, rows, note: `${template.name} with ${chunk.name}`,
    chunk: { id: chunk.id, kind: chunk.kind, c0, c1: c0 + w - 1, r0: top, r1: g, flip: false,
      guards: (chunk.guards || []).map((q) => ({ c0: c0 + q.c0, c1: c0 + q.c1, dir: q.dir || 1, speed: q.speed || 28, floor: q.floor === undefined ? g : top + q.floor, ...(q.role ? { role: q.role } : {}) })),
      lights: (chunk.lights || []).map((q) => ({ c: c0 + q.c, r: top + q.r, drone: { ...q.drone } })),
      pieces: (chunk.pieces || []).map((q) => ({ type: q.type, c: c0 + q.c, r: top + q.r, ...(q.flip ? { flip: true } : {}) })),
      tower: chunk.tower ? { c: c0 + chunk.tower.c, r: g - 1, stack: chunk.tower.stack } : null },
  };
}

/** Mirror what the slice brought, the way template.js mirrors the rows. */
function mirror(k) {
  const M = ROOM_COLS - 1; const flip = (q) => ({ ...q, c0: M - q.c1, c1: M - q.c0 });
  return { ...flip(k), flip: true, guards: k.guards.map((q) => ({ ...flip(q), dir: -q.dir })), lights: k.lights.map((q) => ({ ...q, c: M - q.c })),
    pieces: k.pieces.map((q) => { const { flip: f, ...p } = q; return { ...p, c: ROOM_COLS - q.c - SETPIECE_TYPES[q.type].w, ...(f ? {} : { flip: true }) }; }),
    tower: k.tower ? { ...k.tower, c: ROOM_COLS - k.tower.c - 3 } : null };
}

/** parseTemplate for a stamped template: the parsed template with pt.chunk turned to match. */
export function parseStamped(t, flip = false) {
  const pt = parseTemplate(t, flip);
  if (t.chunk) { pt.base = t.base; pt.chunk = flip ? mirror(t.chunk) : t.chunk; }
  return pt;
}

/** The parsed template a generated room was built on, chunk included (tests, tools). */
export function templateOf(gen) {
  const base = templateById.get(gen.template);
  return parseStamped(gen.chunk ? stampChunk(base, chunkById(gen.chunk.id), gen.chunk.at) : base, gen.flip);
}

/** Every proven home of a chunk: [{ template, c0 }], from the baked table. */
export const fitsOf = (id) => (CHUNK_FITS[id] || []).map(([t, c0]) => ({ template: templateById.get(t), c0 }));

/** Tonight's chunks: { 'floor-index': chunk id }. Two of the three rooms of every floor, no chunk twice in a
 *  night. Floor 1 always has a moon court and a pull-down; floor 2 a launch shaft; floor 3 a pull-down.
 *  Every night has one shut loft, on floor 2 or 3, in place of that floor's other chunk (its own hash, so the rest of the plan stands). */
export function chunkPlan(seed, zone = null) {
  const rng = createRng(hashSeed(seed, 'chunks', zone || ''));
  const used = new Set(); const plan = {};
  const pick = (kind, floor) => {
    const all = CHUNKS.filter((k) => !used.has(k.id) && k.floors <= floor && fitsOf(k.id).length && (!k.zone || k.zone === zone) && (!kind || k.kind === kind));
    const own = zone ? all.filter((k) => k.zone === zone) : []; const list = own.length ? own : all;
    const k = rng.pick(list.length ? list : CHUNKS.filter((q) => !used.has(q.id) && q.floors <= floor && !q.zone)); used.add(k.id); return k.id;
  };
  const want = { 1: ['tower', 'ambush'], 2: ['launch', 'encounter'], 3: ['ambush', rng.pick(['tower', 'encounter'])] };
  for (const f of [1, 2, 3]) { const rooms = rng.shuffle([0, 1, 2]).slice(0, 2).sort(); const kinds = rng.shuffle(want[f]); rooms.forEach((i, n) => { plan[`${f}-${i}`] = pick(kinds[n], f); }); }
  const h = hashSeed(seed, 'loft', zone || ''); const lofts = CHUNKS.filter((k) => k.kind === 'loft' && fitsOf(k.id).length);
  if (lofts.length) { const f = 2 + (h & 1); const must = f === 2 ? 'launch' : 'ambush'; const at = Object.keys(plan).find((q) => q[0] === String(f) && chunkById(plan[q]).kind !== must); if (at) plan[at] = lofts[(h >>> 1) % lofts.length].id; }
  return plan;
}

/** Share of the time (seconds in every six) a patrolling guard stands under a staged pull-down, the direct hit only. */
export function overlapPerSix(piece, guard, seconds = 120) {
  const w = SETPIECE_TYPES[piece.type].w; const v = guard.speed / 16; const lo = guard.c0 + 0.5; const hi = guard.c1 + 0.5;
  let x = (lo + hi) / 2; let d = guard.dir || 1; let n = 0; const dt = 1 / 60;
  for (let t = 0; t < seconds; t += dt) { x += d * v * dt; if (x > hi) { x = hi; d = -1; } else if (x < lo) { x = lo; d = 1; } if (x + 0.45 > piece.c && x - 0.45 < piece.c + w) n += dt; }
  return (n / seconds) * 6;
}
