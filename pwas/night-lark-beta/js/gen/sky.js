// nl-lark r5 B: the sky highway check. A room has a sky highway when the exit can be reached from
// the entry without ever standing lower than the entry / exit ledges (one row of slack): walking,
// jumping, dropping or swinging on the rings placed in that room, every landing stays up in the
// top band, so the room in between is skipped. The generator rejects a fill that has one, and the
// tests run it over every template. Uses the validator's movement graph (moves.js), so every move
// it counts is one the real sim made.

/** The deepest ground row a "sky" route may stand on: the lower of the entry and exit ledges, + 1. */
export const skyFloor = (entry, exit) => Math.max(entry.r, exit.r) + 2;

/** True when entry -> exit is reachable standing only on nodes at or above skyFloor. moves: the
 *  room's movement graph; ringIds: the rings placed in this room (a Set of ids). */
export function skyHighway(moves, entry, exit, ringIds) {
  const { nodes, nodeAt, out, cols } = moves;
  const start = nodeAt[(entry.r + 1) * cols + entry.c];
  if (start < 0) return false;
  const band = skyFloor(entry, exit);
  const goal = new Set();
  for (const dc of [-1, 0, 1]) {
    const c = exit.c + dc;
    if (c < 0 || c >= cols) continue;
    const n = nodeAt[(exit.r + 1) * cols + c];
    if (n >= 0) goal.add(n);
  }
  const bySeg = new Map();
  for (const n of nodes) { if (!bySeg.has(n.seg)) bySeg.set(n.seg, []); bySeg.get(n.seg).push(n.i); }
  const seen = new Uint8Array(nodes.length);
  seen[start] = 1;
  const q = [start];
  while (q.length) {
    const n = q.pop();
    if (goal.has(n)) return true;
    const next = [...bySeg.get(nodes[n].seg)];
    for (const e of out[n]) if (!e.ring || ringIds.has(e.ring)) next.push(e.to);
    for (const m of next) if (!seen[m] && nodes[m].g <= band) { seen[m] = 1; q.push(m); }
  }
  return false;
}
