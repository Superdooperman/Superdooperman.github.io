// A small sheet for hand-made tile rooms (the hub, the docks): rectangles and marks instead of counted ASCII.
// Rows are level.js rows; r is a tile row, c a tile column, both ends of a span included.
import { blankRows, fillRect, putTile } from '../level.js';
import { LATCH, ENEMY } from '../config.js';
import { dressGenerated } from '../kit/dress.js';

export function sheet(cols, rows, floor) {
  const t = blankRows(cols, rows);
  const S = {
    rows: t, cols,
    stone(c0, c1, r0, r1 = r0) { fillRect(t, r0, r1, c0, c1, '#'); return S; },
    clear(c0, c1, r0, r1 = r0) { fillRect(t, r0, r1, c0, c1, '.'); return S; },
    wood(c0, c1, r) { fillRect(t, r, r, c0, c1, '='); return S; },
    /** Round 4: a shut loft, 5 wide and 5 tall with its top left at (c, r): stone round it, a floor of rotten boards
     *  ('w') or skylight glass ('W'), a hook inside and four glimmers. Only a zip gets in (js/zip.js), so it is
     *  always a bonus: nothing a room needs is ever in one. */
    loft(c, r, ch = 'w') { S.stone(c, c + 4, r).stone(c, c, r, r + 3).stone(c + 4, c + 4, r, r + 3); fillRect(t, r + 4, r + 4, c, c + 4, ch); return S.ring([c + 2, r + 2]).mote([c + 1, r + 1], [c + 3, r + 1], [c + 1, r + 2], [c + 3, r + 2]); },
    /** Shadow: a hide spot on the floor that is there already (stone stays stone, wood stays wood). */
    shade(c0, c1, r) { for (let c = c0; c <= c1; c++) putTile(t, r, c, t[r][c] === '=' ? '~' : 's'); return S; },
    put(ch, ...at) { for (const [c, r] of at) putTile(t, r, c, ch); return S; },
    ring(...at) { return S.put('a', ...at); }, mote(...at) { return S.put('m', ...at); }, lamp(...at) { return S.put('L', ...at); },
  };
  if (floor !== undefined) S.stone(0, cols - 1, floor, rows - 1);
  return S;
}

/** Give a hand-made room the generator's look and kit grips. Its walls stay exactly as drawn. */
export function dressRoom(def, seed) {
  def.latch = { skyY: LATCH.skyFrac * def.rows.length, gap: LATCH.gap, order: LATCH.order };
  return dressGenerated(def, seed);
}
export const guard = (c0, c1, floor, more = {}) => ({ c: Math.round((c0 + c1) / 2), dir: 1, c0, c1, speed: 28, floor, ...more });
/** A spotter drone on its track (enemies.js), as the generator writes one. */
export const drone = (c, r, amp, period = 8, phase = 0) => ({ c, r, base: Math.PI / 2, amp: ENEMY.drone.amp, period: 5, phase, role: 'drone', size: 'small', range: ENEMY.drone.range, half: ENEMY.drone.half, track: { amp, period, phase } });
export const tower = (id, c, floor, stack = 'low') => ({ id, c, r: floor - 1, stack, relit: false });
export const roomDef = (name, S, more = {}) => ({ name, rows: S.rows, guards: [], searchlights: [], autoExit: true, prompts: [], checkpoints: [], ...more });
