// Round 4: what a zip does on its way (sim.js calls this each step she is zipping; numbers in config.js ZIP).
//   guards   she knocks him flat: dazed for ZIP.knockTime (no sight, no hearing), so the Finisher can follow.
//            A warden's shield does not help him. A tied, knocked-out or already dazed guard is left alone.
//   boards   'w' rotten boards and 'W' skylight glass burst, the whole joined patch at once. Nothing else
//            opens them: a walk, a dash, a swing and a set piece all stop there. They are back after a room reset.
// Pure sim: no drawing, no sound (the events 'zip-knock' and 'board-break' carry what those need).
import { TUNING, ZIP } from './config.js';
import { tileAt, isBoard, putTile } from './level.js';
import { bodyBlocked } from './physics.js';
import { guardOut, hitGuard } from './setpiece.js';
import { lineOfSight } from './los.js';

/** Is she hitting things now: on the pull of a zip or a warp-pull, or just off one and still flying? */
export const zipPower = (w) => !!w.anchor && !!(w.yank || w.pull) || (w.zipT > 0 && !w.grounded && Math.hypot(w.vx, w.vy) >= ZIP.flyMin);

/** Break the whole patch of joined boards at (c, r) (one kind). Returns { kind, x, y, n } or null. */
export function breakBoards(level, c, r) {
  const ch = tileAt(level, c, r); if (!isBoard(ch)) return null;
  const todo = [[c, r]]; const tiles = [];
  while (todo.length) {
    const [cc, rr] = todo.pop();
    if (cc < 0 || rr < 0 || cc >= level.cols || rr >= level.rows || level.grid[rr][cc] !== ch) continue;
    putTile(level.grid, rr, cc, '.'); tiles.push([cc, rr]);
    todo.push([cc + 1, rr], [cc - 1, rr], [cc, rr + 1], [cc, rr - 1]);
  }
  const mid = (i) => tiles.reduce((s, t) => s + t[i], 0) / tiles.length + 0.5;
  return { kind: ch === 'W' ? 'glass' : 'boards', x: mid(0), y: mid(1), n: tiles.length, tiles };
}

/** Her whole path this step (a fast zip covers almost two tiles): break and knock what it crosses.
 *  Stops at the first stone. Returns { knocks, breaks }. */
export function zipSweep(w, level, dt, emit) {
  const out = { knocks: 0, breaks: 0 };
  const dx = w.vx * dt; const dy = w.vy * dt; const n = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 0.25));
  for (let i = 0; i <= n; i++) {
    const x = w.x + (dx * i) / n; const y = w.y + (dy * i) / n; const p = ZIP.boardPad; const hw = TUNING.halfWidth + p;
    for (let r = Math.floor(y - w.h - p); r <= Math.floor(y + p); r++) for (let c = Math.floor(x - hw); c <= Math.floor(x + hw); c++) {
      const b = breakBoards(level, c, r); if (!b) continue;
      out.breaks += 1; emit('board-break', { ...b, dir: Math.sign(w.vx) || w.face });
    }
    if (i && bodyBlocked(level, x, y, w.h, w.doorsOpen)) break;
    for (const g of level.guards) {
      if (guardOut(g) || g.state === 'scared') continue; // (scared: Moonrise, where a touch already drops him)
      if (Math.abs(g.x - x) > ZIP.guardX || y < g.floorY - TUNING.standHeight - ZIP.guardUp || y - w.h > g.floorY) continue;
      if (!lineOfSight(level, x, y - w.h / 2, g.x, g.floorY - TUNING.standHeight / 2, w.doorsOpen)) continue;
      g.atk = null; hitGuard(w, g, 'stun', ZIP.knockTime, emit, { id: 'zip', x: x - (Math.sign(dx) || w.face) });
      g.knocked = true; out.knocks += 1;
      emit('zip-knock', { x: g.x, y: g.floorY, dir: Math.sign(dx) || w.face });
    }
  }
  return out;
}
