// Lark Mode drawing (nl-lark): the noir tint and vignette while planning, the numbered tag markers
// (1, 2, 3), the dotted path from Wren through them, the aim pick, the HUD meter, and the camera
// lead during a run. Palette colours only (art.js PALETTE / PLACEHOLDER), no new hexes. Render
// only: nothing here writes the sim.
import { VIEW_W, VIEW_H, TILE_PX, LARK } from './config.js';
import { PALETTE as P, PLACEHOLDER as C } from './art.js';
import { drawText } from './font.js';
import { tagPoint } from './lark-mode.js';

/** Camera lead (logical px), eased per drawn frame; cameraFor adds it before the room clamp. */
export const LARK_LOOK = Object.freeze({ plan: 0.35, run: 0.5, maxX: 140, maxY: 70, easeIn: 5, easeOut: 2.5 });
const looks = new WeakMap();
export function larkLookOf(world) { return looks.get(world) || null; }
export function updateLarkLook(world, dt = 1 / 60) {
  const L = world && world.lark;
  let tx = 0; let ty = 0;
  if (L && L.state !== 'idle' && L.tags.length) {
    const i = L.state === 'run' && L.run ? Math.min(L.run.i, L.tags.length - 1) : L.tags.length - 1;
    const p = tagPoint(L.tags[i]);
    const k = L.state === 'run' ? LARK_LOOK.run : LARK_LOOK.plan;
    tx = Math.max(-LARK_LOOK.maxX, Math.min(LARK_LOOK.maxX, (p.x - world.x) * TILE_PX * k));
    ty = Math.max(-LARK_LOOK.maxY, Math.min(LARK_LOOK.maxY, (p.y - (world.y - 1)) * TILE_PX * k));
  }
  const cur = looks.get(world) || { x: 0, y: 0 };
  const on = L && L.state !== 'idle';
  const a = Math.min(1, (on ? LARK_LOOK.easeIn : LARK_LOOK.easeOut) * dt);
  const next = { x: cur.x + (tx - cur.x) * a, y: cur.y + (ty - cur.y) * a };
  if (Math.abs(next.x) < 0.2 && Math.abs(next.y) < 0.2 && !on) { looks.delete(world); return null; }
  looks.set(world, next);
  return next;
}

/** The noir tint: a night-blue wash and a stepped vignette (UI0 bands, deeper at the edge). */
export function drawNoir(ctx, k = 1) {
  ctx.globalAlpha = 0.5 * k; ctx.fillStyle = P.NV0; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  for (let i = 0; i < 6; i++) {
    const m = 6 + i * 8;
    ctx.globalAlpha = 0.13 * k; ctx.fillStyle = P.UI0;
    ctx.fillRect(0, 0, VIEW_W, m); ctx.fillRect(0, VIEW_H - m, VIEW_W, m);
    ctx.fillRect(0, m, m, VIEW_H - 2 * m); ctx.fillRect(VIEW_W - m, m, m, VIEW_H - 2 * m);
  }
  ctx.globalAlpha = 1;
}

function dots(ctx, x0, y0, x1, y1, color, gap = 4, skip = 2) {
  const len = Math.hypot(x1 - x0, y1 - y0); if (len < 1) return;
  const n = Math.floor(len / gap);
  ctx.fillStyle = color;
  for (let i = skip; i <= n - skip; i++) {
    const t = (i * gap) / len;
    ctx.fillRect(Math.round(x0 + (x1 - x0) * t), Math.round(y0 + (y1 - y0) * t), 2, 2);
  }
}

function marker(ctx, x, y, n, kind, live) {
  const r = kind === 'guard' ? 9 : 8;
  ctx.globalAlpha = 1; ctx.strokeStyle = kind === 'guard' ? P.AR3 : kind === 'yank' ? P.LG3 : P.IX1; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
  if (live) { ctx.lineWidth = 1; ctx.strokeStyle = P.UI4; ctx.beginPath(); ctx.arc(x, y, r + 3, 0, Math.PI * 2); ctx.stroke(); }
  const bx = Math.round(x + r - 2); const by = Math.round(y - r - 9);
  ctx.fillStyle = P.UI0; ctx.fillRect(bx - 2, by - 2, 11, 14);
  ctx.fillStyle = kind === 'guard' ? P.AR2 : P.IX0; ctx.fillRect(bx - 1, by - 1, 9, 12);
  drawText(ctx, String(n), bx + 1, by + 1, P.UI4, 2);
}

/** World layer: drawn after the room and Wren, before the HUD. Returns what it drew (tests). */
export function drawLarkLayer(ctx, world, cam, opts = {}) {
  const L = world && world.lark;
  const out = { noir: false, markers: 0, path: false, reticle: false };
  if (!L || L.state === 'idle') return out;
  const T = TILE_PX;
  const sx = (x) => Math.round(x * T - cam.x); const sy = (y) => Math.round(y * T - cam.y);
  if (L.state === 'plan' || (L.state === 'run' && L.ease < 1)) {
    drawNoir(ctx, L.state === 'plan' ? 1 : 1 - L.ease);
    out.noir = true;
    // Wren stays readable through the wash: a thin lavender ring
    ctx.strokeStyle = P.WL2; ctx.lineWidth = 1; ctx.globalAlpha = 0.8;
    ctx.beginPath(); ctx.arc(sx(world.x), sy(world.y - world.h / 2), 13, 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 1;
  }
  const start = L.state === 'run' && L.run ? L.run.i : 0;
  let px = sx(world.x); let py = sy(world.y - world.h / 2);
  L.tags.forEach((t, i) => {
    const p = tagPoint(t);
    const x = sx(p.x); const y = sy(p.y);
    if (i >= start) { dots(ctx, px, py, x, y, i === start ? P.IX1 : P.SW1); out.path = true; }
    px = x; py = y;
  });
  if (L.state === 'plan' && L.reticle && L.tags.length < LARK.maxTags) {
    const p = tagPoint(L.reticle);
    const x = sx(p.x); const y = sy(p.y);
    dots(ctx, px, py, x, y, P.UI2, 5, 1);
    ctx.strokeStyle = P.LG3; ctx.lineWidth = 1;
    for (const [qx, qy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      ctx.beginPath(); ctx.moveTo(x + qx * 11, y + qy * 6); ctx.lineTo(x + qx * 11, y + qy * 11); ctx.lineTo(x + qx * 6, y + qy * 11); ctx.stroke();
    }
    out.reticle = true;
  }
  L.tags.forEach((t, i) => {
    if (L.state === 'run' && L.run && i < L.run.i) return;
    const p = tagPoint(t);
    marker(ctx, sx(p.x), sy(p.y), t.n, t.kind, L.state === 'run' && L.run && i === L.run.i);
    out.markers += 1;
  });
  return out;
}

/** HUD: the Lark meter in the top strip (compact layout), the reserve shown while planning. */
export function drawLarkMeter(ctx, world, x = Math.round(VIEW_W / 2 - 40), y = 4) {
  const L = world && world.lark; if (!L) return false;
  const w = 48; const h = 5;
  drawText(ctx, 'LARK', x, y + 1, L.meter + 1e-9 >= LARK.enterCost || L.state !== 'idle' ? C.hud : C.hudDim, 1);
  const bx = x + 20;
  ctx.fillStyle = P.UI1; ctx.fillRect(bx - 1, y, w + 2, h + 2);
  ctx.fillStyle = P.UI0; ctx.fillRect(bx, y + 1, w, h);
  const fill = Math.round(w * Math.max(0, Math.min(1, L.meter / LARK.meterMax)));
  ctx.fillStyle = L.meter + 1e-9 >= LARK.enterCost ? P.IX1 : P.IX0; ctx.fillRect(bx, y + 1, fill, h);
  if (L.reserved > 0) { // the reserve this plan holds, ghosted after the fill
    ctx.globalAlpha = 0.6; ctx.fillStyle = P.LG3; ctx.fillRect(bx + fill, y + 1, Math.round(w * L.reserved), h); ctx.globalAlpha = 1;
  }
  ctx.fillStyle = P.UI3; ctx.fillRect(bx + Math.round(w * LARK.enterCost), y, 1, h + 2); // the entry mark
  return true;
}
