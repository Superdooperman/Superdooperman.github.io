// Backgrounds / sets. All flat colour + 2x2 dither only where STYLE.md allows (skies, lamp falloff).
import * as C from '../engine/palette.js';
import { W, H } from '../engine/gfx.js';
import { pine, trophyCup, clapper, goldStatue, martini } from './props.js';
import { catSprite } from './chars.js';

export function office(g, t, o = {}) {
  g.clear(C.NV0);
  // wood panelling
  g.rect(0, 90, W, 90, C.HR0);
  for (let x = 0; x < W; x += 40) { g.rect(x, 96, 1, 84, C.SK0); g.rect(x + 4, 100, 32, 40, C.SK0); g.rect(x + 5, 101, 30, 38, C.HR0); }
  g.rect(0, 88, W, 3, C.GD0);
  // window with dusk sky
  g.rect(118, 12, 84, 62, C.GD0);
  g.bands(120, 14, 80, [C.PU1, C.PK1, C.OR1], 14);
  g.rect(120, 56, 80, 16, C.NV0);
  for (let i = 0; i < 9; i++) g.rect(122 + i * 9, 44 + ((i * 7) % 12), 6, 30, C.OL0);
  g.rect(159, 14, 2, 58, C.GD0); g.rect(120, 42, 80, 2, C.GD0);
  // bookshelf
  g.rect(10, 18, 70, 70, C.SK0);
  for (let s = 0; s < 3; s++) {
    g.rect(12, 38 + s * 22, 66, 2, C.HR0);
    for (let b = 0; b < 11; b++) g.rect(14 + b * 6, 22 + s * 22 + (b % 3), 5, 16 - (b % 3), [C.RD0, C.NV1, C.CG1, C.GD0, C.PU1][(b + s) % 5]);
  }
  // trophy shelf (cup egg lives here)
  g.rect(232, 50, 70, 3, C.GD0);
  trophyCup(g, 250, 50);
  clapper(g, 268, 36);
  martini(g, 294, 50);
  // hat stand
  g.rect(222, 40, 2, 50, C.GD0); g.rect(216, 40, 14, 2, C.GD0); g.ellipse(223, 37, 5, 3, C.SIL);
  if (o.desk !== false) desk(g);
}
export function desk(g) {
  g.rect(0, 140, W, 40, C.SK0); g.rect(0, 138, W, 4, C.HR0); g.rect(0, 142, W, 2, C.SK1);
}

export function lab(g, t) {
  g.clear(C.OL0);
  g.rect(0, 120, W, 60, C.NV0);
  for (let x = 0; x < W; x += 16) g.rect(x, 120, 1, 60, C.OL0);
  for (let y = 120; y < H; y += 12) g.rect(0, y, W, 1, C.OL0);
  // gadget shelves
  for (let s = 0; s < 2; s++) g.rect(20, 40 + s * 36, 120, 3, C.GY1);
  // umbrella, watch, pen, shaving foam, jetpack
  g.rect(30, 20, 2, 20, C.SIL); g.ellipse(31, 20, 7, 3, C.RD0);
  g.ring(55, 32, 4, C.GD1); g.rect(53, 30, 4, 4, C.TB2);
  g.rect(70, 28, 12, 3, C.GD1); g.rect(78, 28, 4, 3, C.GY1);
  g.rect(95, 22, 7, 18, C.WH0); g.rect(95, 22, 7, 3, C.RD1); g.rect(97, 19, 3, 3, C.GY1);
  g.rect(115, 18, 16, 22, C.GY1); g.rect(117, 20, 5, 18, C.NV1); g.rect(124, 20, 5, 18, C.NV1); g.rect(117, 38, 3, 3, C.OR1);
  // shelf 2: cufflinks of confetti, rubber duck, toaster
  g.rect(30, 68, 6, 6, C.GD2); g.rect(40, 68, 6, 6, C.GD2);
  g.rect(60, 64, 10, 10, C.GD2); g.rect(68, 62, 4, 4, C.GD2); g.px(69, 63, C.SIL); g.rect(72, 64, 3, 2, C.OR1);
  g.rect(90, 62, 18, 12, C.GY1); g.rect(93, 60, 4, 2, C.SIL); g.rect(101, 60, 4, 2, C.SIL);
  // blinking console
  g.rect(190, 30, 110, 70, C.NV0); g.rect(194, 34, 102, 40, C.TB0);
  for (let i = 0; i < 10; i++) g.rect(198 + i * 10, 80, 6, 4, (Math.floor(t * 3) + i) % 3 ? C.CG2 : C.RD2);
  for (let i = 0; i < 4; i++) g.rect(198, 38 + i * 9, 30 + ((i * 31 + Math.floor(t * 4) * 7) % 60), 3, C.TB2);
  // workbench
  g.rect(160, 118, 150, 6, C.HR0); g.rect(166, 124, 4, 30, C.HR0); g.rect(300, 124, 4, 30, C.HR0);
  g.rect(176, 108, 20, 10, C.GY1); g.rect(200, 112, 30, 6, C.GD1);
}

export function casino(g, t) {
  g.clear(C.RD0);
  // velvet curtains with folds
  for (let x = 0; x < W; x += 12) { g.rect(x, 0, 6, 110, C.RD1); g.rect(x + 2, 0, 2, 110, C.RD2); }
  g.rect(0, 0, W, 10, C.GD0); g.rect(0, 10, W, 2, C.GD1);
  for (let x = 6; x < W; x += 20) g.rect(x, 12, 8, 4, C.GD1);
  // chandelier with dithered lamp falloff
  g.dither(130, 16, 60, 24, C.RD0, C.RD1);
  g.rect(158, 10, 4, 12, C.GD1); g.rect(140, 22, 40, 3, C.GD1);
  for (let i = 0; i < 5; i++) { g.rect(142 + i * 9, 25, 2, 5, C.GD2); g.px(142 + i * 9, 30 + (Math.floor(t * 4 + i) % 2), C.WH0); }
  g.rect(0, 110, W, 70, C.OL0);
  g.rect(0, 108, W, 2, C.GD0);
}

export function feltTable(g, y) {
  g.ellipse(160, y + 40, 150, 46, C.HR0);
  g.ellipse(160, y + 38, 146, 44, C.GD0);
  g.ellipse(160, y + 38, 140, 40, C.CG1);
  g.ellipse(160, y + 40, 120, 30, C.CG0);
  g.ellipse(160, y + 38, 118, 28, C.CG1);
  for (let i = 0; i < 24; i++) g.px(60 + i * 9, y + 38 + ((i * 5) % 7) - 3, C.CG2);
}

export function alpsSky(g, t, scrollY = 0) {
  g.bands(0, 0, W, [C.TB1, C.TB2, C.TB3], 20);
  // mountains
  g.tri(-20, 70, 60, 10, 140, 70, C.NV1); g.tri(40, 8, 60, 10, 75, 26, C.WH0);
  g.tri(90, 70, 190, 4, 290, 70, C.NV1); g.tri(172, 18, 190, 4, 210, 22, C.WH0);
  g.tri(200, 70, 280, 22, 360, 70, C.NV0); g.tri(270, 28, 280, 22, 292, 34, C.WH0);
  g.rect(0, 60, W, 120, C.WH0);
}

export function londonStreet(g, t) {
  g.bands(0, 0, W, [C.PU1, C.PK1, C.OR1], 18);
  // skyline silhouettes (generic: clock tower, dome, wheel, terraces)
  const sky = [[0, 70, 30], [28, 60, 22], [50, 74, 30], [80, 40, 10], [90, 66, 40], [130, 54, 26], [156, 70, 30], [186, 48, 34], [220, 66, 28], [248, 58, 30], [278, 72, 42]];
  for (const [x, y, w] of sky) g.rect(x, y, w, 110 - y, C.NV0);
  g.rect(82, 30, 6, 12, C.NV0); g.tri(80, 30, 90, 30, 85, 20, C.NV0); g.rect(83, 36, 4, 4, C.GD2);
  g.ellipse(203, 48, 14, 8, C.NV0); g.ring(282, 40, 22, C.NV1, 2); g.ring(282, 40, 21, C.NV1, 2);
  for (let i = 0; i < 30; i++) g.rect(4 + ((i * 37) % 310), 76 + ((i * 13) % 30), 2, 3, C.GD2);
  g.rect(0, 110, W, 70, C.OL0); g.rect(0, 110, W, 3, C.GY1);
  for (let x = 0; x < W; x += 24) g.rect(x + (Math.floor(t * 40) % 24), 140, 12, 2, C.WH0);
}

export function lagoonView(g, t) {
  g.bands(0, 0, W, [C.OR1, C.PK1], 20);
  g.rect(0, 36, W, 144, C.TB1);
  g.dither(0, 36, W, 3, C.TB1, C.TB2);
  g.rect(0, 96, W, 2, C.TB3);
  g.ellipse(250, 30, 30, 10, C.CG0); g.rect(244, 4, 3, 24, C.HR0); g.ellipse(246, 4, 9, 3, C.CG1);
  g.rect(0, 112, W, 68, C.SK3); g.rect(0, 110, W, 2, C.TB3);
  for (let x = 0; x < W; x += 16) g.px(x + ((x * 7) % 11), 118 + ((x * 3) % 8), C.GD2);
}

export function volcanoView(g, t) {
  g.clear(C.OR1);
  g.bands(0, 0, W, [C.PU1, C.RD0, C.OR1], 30);
  g.tri(60, 124, 160, 50, 260, 124, C.OL0); g.rect(140, 50, 40, 6, C.OR1);
  for (let i = 0; i < 8; i++) { const yy = 46 - ((t * 30 + i * 13) % 50); g.rect(150 + ((i * 9) % 22), yy, 3, 3, i % 2 ? C.GD2 : C.OR1); }
  g.rect(0, 124, W, 56, C.SIL); g.rect(0, 124, W, 1, C.RD1);
}

export function studio(g, t) {
  g.clear(C.OL0);
  // spotlight cone with dithered falloff
  g.tri(160, 0, 70, 160, 250, 160, C.NV0);
  g.dither(110, 120, 100, 40, C.NV0, C.NV1);
  g.ellipse(160, 160, 80, 10, C.NV1);
  g.rect(0, 160, W, 20, C.SIL);
}

export function castingDesk(g, t, catX = null) {
  office(g, t, { desk: false });
  g.rect(0, 116, W, 64, C.SK0); g.rect(0, 114, W, 4, C.HR0); g.rect(0, 118, W, 2, C.SK1);
  if (catX !== null) catSprite(g, catX, 116, { t, tail: 'idle', flip: true });
}

export { goldStatue };
