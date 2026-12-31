// LANTERN ROW: the last warm roof in Gloamport, before every Zone 1 night (docs/round3-story.md 3.1).
//
// The roof is one lesson, read left to right, and nothing on it is an order. Mrs. Pell knows the tower hums. Tock
// watches a guard stop under a big lamp in the sunken yard. Ada can see something shiny on a shelf no jump reaches.
// The tower is dark, and the first time the gate at the end stays shut until it wakes (def.forceTower), so
// everybody has lit one and run in Moonrise once before the climb. After that the gate is open and it is a choice.
// Round 4: Farmer Peck's pigeon coop is boarded up over his head, a hook showing through the gaps. A zip opens it.
//
// Safe ground: no watcher sees anything left of the gate, and a fall into the yard has a way out at each end.
import { sheet, roomDef, guard, tower } from './author.js';

export const ROW = Object.freeze({ floor: 12, yard: 16, tower: 41, gate: 66, shelf: Object.freeze({ c0: 33, c1: 38, r: 6 }), coop: Object.freeze({ c: 45, r: 2 }) });

export function lanternRow({ gated = false } = {}) {
  const F = ROW.floor; const Y = ROW.yard; const H = ROW.shelf;
  const S = sheet(68, 18, F)
    .clear(19, 30, F, Y - 1).wood(19, 22, F).wood(27, 30, F).stone(29, 30, 14, 15).stone(19, 20, 14, 15)
    .wood(20, 29, 1).put('P', [2, F - 1]).put('E', [ROW.gate, F - 1])
    .wood(H.c0, H.c1, H.r).mote([34, 5], [35, 5], [36, 5], [37, 5]).mote([25, 10], [55, 6], [62, 6])
    .wood(53, 57, 7).wood(60, 64, 7).shade(52, 52, F).shade(64, 64, F)
    .ring([9, 7], [14, 6], [51, 5], [55, 3], [58, 4], [64, 4]).lamp([4, 8], [12, 9], [32, 9], [45, 8])
    .loft(ROW.coop.c, ROW.coop.r);
  return roomDef('LANTERN ROW', S, {
    hub: true, lampKind: 'home', forceTower: gated, facade: [],
    guards: [guard(21, 28, Y, { speed: 22 }), guard(55, 62, F, { speed: 24 }), guard(56, 63, F, { dir: -1, speed: 26 })],
    setpieces: [{ type: 'chandelier', c: 23, r: 5 }], miniTowers: [tower('row-9', ROW.tower, F)],
    npcs: { pell: 6, tock: 17, ada: 32, peck: 47, odell: 50 }, npcFloor: F, plaque: { c: 40, r: F - 3 },
    gen: { kind: 'hub', floor: 0, index: 0, entrySide: 'L', exitSide: 'R' },
  });
}
