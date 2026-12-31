// Round 3 drawing (docs/round3-design.md): everything the new systems need on screen. The moonlit
// world and Wren's silver look during Moonrise, the towers' beacon and HUD arrow, the Lamp-Warden's
// shield, the Spotter Drone, the attack tells, flares, scared watchers, the Finisher mark, and the
// HUD's Moonrise bar, shard count and upgrade pips. Render only: it reads the world, never writes it.
// Colours are PALETTE ids only: MN0/MN1 is moonlight, SW the Company's cold light, AR a real danger.
import { VIEW_W, VIEW_H, HUD_H, TILE_PX, MOONRISE, ENEMY, SWING } from './config.js';
import { PALETTE as P, tintSilhouette, drawFrame } from './art.js';
import { drawText } from './font.js';
import { moonView, unlitTowers, towerClue, towerCrown } from './moonrise.js';
import { isWarden, shieldBlocks } from './enemies.js';
import { guardOut } from './setpiece.js';
import { finisherPoint } from './lark-moves.js';
import { upgradePips, levelOf } from './upgrades.js';

const T = TILE_PX;
const R = Math.round;
const rect = (ctx, col, x, y, w, h) => { ctx.fillStyle = P[col]; ctx.fillRect(R(x), R(y), w, h); };
/** A pixel diamond, half size n. */
function gem(ctx, col, x, y, n) { ctx.fillStyle = P[col]; for (let i = -n; i <= n; i++) { const w = n - Math.abs(i); ctx.fillRect(R(x) - w, R(y) + i, w * 2 + 1, 1); } }
/** Whole-pixel line of dots every step px. */
function dotted(ctx, col, x0, y0, x1, y1, step = 1, size = 1) {
  const n = Math.max(1, Math.floor(Math.hypot(x1 - x0, y1 - y0) / step)); ctx.fillStyle = P[col];
  for (let i = 0; i <= n; i++) ctx.fillRect(R(x0 + ((x1 - x0) * i) / n), R(y0 + ((y1 - y0) * i) / n), size, size);
}

// ---- Moonrise: the world ----
/** 0..1: how much of the moonlit look is on (in over .35 s, out over the last .5 s). */
export function moonWash(world) {
  const m = world.moonrise; if (!m) return 0;
  return Math.max(0, Math.min(1, m.age / 0.35, m.t / 0.5));
}
/** Silver light over the whole room: a wash and slanting shafts that drift (still in reduced motion). */
export function drawMoonWash(ctx, world, cam, reduced = false) {
  const k = moonWash(world); if (!(k > 0)) return 0;
  const h = VIEW_H - HUD_H; const t = reduced ? 0 : world.time;
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.16 * k; ctx.fillStyle = P.MN0; ctx.fillRect(0, HUD_H, VIEW_W, h);
  ctx.fillStyle = P.MN1;
  for (let i = -1; i < 5; i++) { // shafts lean the same way everywhere: one moon
    const x = R(((i * 131 - cam.x * 0.4 + t * 5) % 655 + 655) % 655) - 90; const w = 26 + ((i + 1) % 3) * 14;
    ctx.globalAlpha = (0.05 + 0.02 * Math.sin(t * 0.9 + i)) * k;
    for (let y = 0; y < h; y += 4) ctx.fillRect(x + R((h - y) * 0.45), HUD_H + y, w, 4);
  }
  ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  return k;
}

// ---- Moonrise: Wren ----
/** The colour her silhouette glows this frame, or null: moonlight in Moonrise, lavender in a Launch or
 *  a Finisher, an alarm edge for the moment she is knocked back. */
export function auraOf(world, reduced = false) {
  if (world.hurtT > 0) return 'AR3';
  const m = world.moonrise;
  if (m) return m.t <= MOONRISE.warn && !reduced && Math.floor(m.t * 6) % 2 ? 'MN0' : 'MN1';
  return world.launch || world.fin ? 'WL2' : null;
}
/** A soft silver pool of light round her, behind her body. */
export function drawMoonAura(ctx, world, cam, reduced = false) {
  const k = moonWash(world); if (!(k > 0)) return false;
  const x = R(world.x * T - cam.x); const y = R((world.y - world.h * 0.75) * T - cam.y);
  const b = reduced ? 0 : R(Math.sin(world.time * 5) * 1.5);
  ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = P.MN1;
  for (const [r, a] of [[34, 0.07], [25, 0.1], [17, 0.14]]) { ctx.globalAlpha = a * k; ctx.beginPath(); ctx.arc(x, y, r + b, 0, Math.PI * 2); ctx.fill(); }
  ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  return true;
}
/** Her outline, one pixel out on every side. blit(img) draws img where her body goes. */
export function drawAuraRim(ctx, world, img, blit, reduced = false) {
  const id = auraOf(world, reduced); const rim = id && tintSilhouette(img, id); if (!rim) return false;
  for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) { ctx.translate(dx, dy); blit(rim); ctx.translate(-dx, -dy); }
  return true;
}
/** Afterimages: where she was a few drawn frames ago, as fading silhouettes. shot: this frame's
 *  { sheet, img, frame, face } (null: no sprite to copy, the list only fades). */
const ghosts = new WeakMap();
export const GHOSTS = Object.freeze({ every: 3, keep: 5, alpha: 0.42 });
export function drawGhosts(ctx, world, cam, shot, reduced = false) {
  let g = ghosts.get(world); if (!g) { g = { n: 0, list: [] }; ghosts.set(world, g); }
  const on = !reduced && !world.hidden && (world.moonrise || world.launch || world.fin);
  if (g.n++ % GHOSTS.every === 0) {
    if (on && shot) g.list.unshift({ ...shot, x: world.x, y: world.y, col: world.moonrise ? 'MN1' : 'WL1' });
    else g.list.pop();
    if (g.list.length > GHOSTS.keep) g.list.pop();
  }
  for (let i = g.list.length - 1; i >= 0; i--) {
    const q = g.list[i]; if (Math.hypot(q.x - world.x, q.y - world.y) < 0.35) continue;
    const im = tintSilhouette(q.img, q.col); if (!im) continue;
    ctx.globalAlpha = GHOSTS.alpha * (1 - i / GHOSTS.keep);
    drawFrame(ctx, q.sheet, q.frame, q.x * T - cam.x, q.y * T - cam.y, q.face, im);
  }
  ctx.globalAlpha = 1;
  return g.list.length;
}

// ---- towers ----
/** An unlit tower calls to her: a slow moonlit pulse at its crown and a mark over it. */
export function drawTowerBeacons(ctx, world, cam, reduced = false) {
  if (world.moonrise) return 0;
  let n = 0;
  for (const q of unlitTowers(world.level)) {
    const c = towerCrown(q.t); const x = R(c.x * T - cam.x); const y = R(c.y * T - cam.y) + 12; if (x < -40 || x > VIEW_W + 40) continue;
    const k = reduced ? 0.7 : 0.5 + 0.5 * Math.sin(world.time * 2.4);
    ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = P.MN1;
    for (const [r, a] of [[20, 0.05], [12, 0.09], [6, 0.16]]) { ctx.globalAlpha = a * (0.4 + k); ctx.beginPath(); ctx.arc(x, y, r + R(k * 3), 0, Math.PI * 2); ctx.fill(); }
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    const by = Math.max(HUD_H + 10, y - 24 - (reduced ? 0 : R(k * 3)));
    gem(ctx, 'NV0', x, by, 6); gem(ctx, 'MN0', x, by, 5); gem(ctx, 'NV1', x, by, 3); gem(ctx, 'MN1', x, by, 1 + (k > 0.6 ? 1 : 0));
    n += 1;
  }
  return n;
}
/** The HUD's pointer to an unlit tower that is near but off the screen. */
export function drawTowerArrow(ctx, world, cam) {
  const c = world.moonrise ? null : towerClue(world); if (!c) return null;
  const x = c.x * T - cam.x; const y = c.y * T - cam.y; const m = 14;
  if (x > m && x < VIEW_W - m && y > HUD_H + 4 && y < VIEW_H - 8) return null; // in view: its own beacon does it
  const px = Math.max(m, Math.min(VIEW_W - m, x)); const py = Math.max(HUD_H + m, Math.min(VIEW_H - m, y));
  const a = Math.atan2(y - py, x - px); const dx = Math.cos(a); const dy = Math.sin(a);
  gem(ctx, 'NV0', px, py, 7); gem(ctx, 'MN0', px, py, 5); gem(ctx, 'NV1', px, py, 3);
  for (let i = 0; i < 4; i++) { const w = 3 - i; for (let j = -w; j <= w; j++) rect(ctx, 'MN1', px + dx * (8 + i) - dy * j, py + dy * (8 + i) + dx * j, 1, 1); }
  return { x: px, y: py };
}

// ---- scared watchers ----
/** Light a scared watcher still throws: a broken flicker (steady in reduced motion). 1: not scared. */
export function fearLight(o, time, reduced = false) {
  if (o.state !== 'scared') return 1;
  if (reduced) return 0.45;
  const s = Math.sin(time * 31 + (o.x || 0) * 7) + Math.sin(time * 47 + (o.x || 0) * 3);
  return s > 0.9 ? 0.05 : s > -0.4 ? 0.4 : 0.65;
}
export const fearReach = (o) => (o.state === 'scared' ? MOONRISE.coneMul : 1);
/** The shake of a scared guard, px. */
export const tremble = (g, time, reduced = false) => (g.state === 'scared' && !reduced ? (Math.floor(time * 24 + g.x) % 2 ? 1 : -1) : 0);
/** Over a scared watcher's head: '!?' and sweat. */
function drawFear(ctx, x, y, time, reduced) {
  for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) drawText(ctx, '!?', x - 7 + dx, y - 12 + dy, P.UI0, 2);
  drawText(ctx, '!?', x - 7, y - 12, P.MN1, 2);
  const k = reduced ? 0.5 : (time * 2) % 1;
  for (const s of [-1, 1]) rect(ctx, 'FX3', x + s * (7 + k * 5), y + 4 + k * k * 8, 1, 2);
}
/** A cornered guard, crouched with his hands up: the front frame sunk 9 px into the floor line. */
export function drawCower(ctx, sheet, g, cam, dx = 0) {
  const x = R(g.x * T - cam.x) + dx; const y = R(g.floorY * T - cam.y);
  ctx.save(); ctx.beginPath(); ctx.rect(x - 24, y - 60, 48, 60); ctx.clip();
  drawFrame(ctx, sheet, 6, x, y + 9, 1); ctx.restore();
  for (const s of [-1, 1]) { rect(ctx, 'GD1', x + s * 10 - 2, y - 36, 4, 12); rect(ctx, 'GD2', x + s * 10 - 2, y - 36, 1, 12); rect(ctx, 'WS0', x + s * 10 - 2, y - 40, 4, 4); }
}

// ---- the Lamp-Warden ----
/** His tower shield with its cold lamp slit, and the crest on his cap. Up: in front of him. Down on
 *  its edge while he is open; dropped flat when he is scared or out. */
export function drawWarden(ctx, g, cam, shake = 0) {
  if (!isWarden(g)) return null;
  const x = R(g.x * T - cam.x) + shake; const y = R(g.floorY * T - cam.y); const d = g.dir < 0 ? -1 : 1;
  const out = guardOut(g);
  if (out || g.state === 'scared') { // dropped
    rect(ctx, 'NV0', x + d * 16 - 14, y - 5, 28, 5); rect(ctx, 'SL3', x + d * 16 - 13, y - 4, 26, 3); rect(ctx, 'SL5', x + d * 16 - 13, y - 4, 26, 1);
    if (out) return 'dropped';
  }
  if (g.state !== 'down') { rect(ctx, 'NV0', x - 3, y - 51, 7, 7); rect(ctx, 'SL4', x - 2, y - 50, 5, 6); rect(ctx, 'SW1', x - 1, y - 50, 1, 5); } // the crest: tells him from a watchman at a glance
  if (g.state === 'scared') return 'dropped';
  const s = g.shieldDir ?? d; const up = shieldBlocks(g, g.x + s); // it lags his turn (enemies.js stepShield)
  const sx = up ? x + s * 13 : x - d * 8; const top = up ? y - 38 : y - 26; const h = y - top - (up ? 2 : 0);
  rect(ctx, 'NV0', sx - 6, top - 1, 12, h + 2);
  rect(ctx, 'SL2', sx - 5, top, 10, h); rect(ctx, 'SL4', s > 0 ? sx + 3 : sx - 5, top, 2, h); rect(ctx, 'SL5', sx - 5, top, 10, 1);
  rect(ctx, 'SL1', sx - 4, top + h - 5, 8, 1); rect(ctx, 'SL1', sx - 4, top + 4, 8, 1);
  rect(ctx, up ? 'SW2' : 'SW0', sx - 1, top + 8, 2, 12); // the lamp slit
  if (up) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.22; ctx.fillStyle = P.SW0; ctx.fillRect(sx - 4, top + 6, 8, 16); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; }
  return up ? 'up' : 'open';
}

// ---- the Spotter Drone ----
export function drawDrone(ctx, s, cam, time, world, reduced = false) {
  const scared = s.state === 'scared'; const shake = scared && !reduced ? (Math.floor(time * 24) % 2 ? 1 : -1) : 0;
  const bob = s.state === 'down' || reduced ? 0 : R(Math.sin(time * 4 + s.x) * 1);
  const x = R(s.x * T - cam.x) + shake; const y = R(s.y * T - cam.y) + bob;
  if (s.state === 'down') { // a tipped shell, its lens dark
    rect(ctx, 'NV0', x - 10, y - 3, 20, 9); rect(ctx, 'SL2', x - 9, y - 2, 18, 7); rect(ctx, 'SL3', x - 9, y - 2, 18, 2); rect(ctx, 'SL0', x + 2, y + 1, 4, 3);
    rect(ctx, 'SL4', x - 14, y - 6, 8, 1); return 'down';
  }
  const lock = s.lockT > 0;
  rect(ctx, 'NV0', x - 11, y - 6, 22, 12); // shell: a flat beetle with two rotors, nothing else in the tower looks like it
  rect(ctx, 'SL3', x - 10, y - 5, 20, 5); rect(ctx, 'SL2', x - 8, y, 16, 5); rect(ctx, 'SL5', x - 9, y - 5, 18, 1); rect(ctx, 'SL1', x - 3, y - 1, 7, 6);
  for (const d of [-1, 1]) {
    rect(ctx, 'SL4', x + d * 9 - 1, y - 9, 2, 4);
    const w = reduced ? 13 : Math.floor(time * 30) % 2 ? 15 : 7;
    rect(ctx, 'NV0', x + d * 9 - (w >> 1) - 1, y - 11, w + 2, 3); rect(ctx, 'FX3', x + d * 9 - (w >> 1), y - 10, w, 1);
  }
  rect(ctx, 'NV0', x - 2, y, 5, 5); rect(ctx, lock ? 'AR2' : scared ? 'MN0' : 'SW2', x - 1, y + 1, 3, 3);
  if (lock) { // the lock: a ring that closes on her, and dots of alarm down the line
    const k = Math.min(1, s.lockT / ENEMY.drone.lock);
    const wx = world.x * T - cam.x; const wy = (world.y - world.h * 0.6) * T - cam.y; const rad = 26 - 16 * k;
    ctx.globalAlpha = 0.35 + 0.5 * k; dotted(ctx, 'AR2', x, y + 4, wx, wy, 7); ctx.globalAlpha = 1;
    ctx.strokeStyle = P[k > 0.7 ? 'AR3' : 'AR2']; ctx.lineWidth = 1;
    for (let i = 0; i < 4; i++) { const a = i * (Math.PI / 2) + Math.PI / 4; ctx.beginPath(); ctx.arc(R(wx), R(wy), rad, a - 0.45, a + 0.45); ctx.stroke(); }
  }
  if (scared) drawFear(ctx, x, y - 15, time, reduced);
  return lock ? 'lock' : s.state;
}

// ---- attack tells ----
/** How far a guard leans while he winds up or lunges, px. */
export function attackLean(g) {
  const a = g.atk; if (!a) return 0;
  if (a.phase === 'windup') return -a.dir * R(4 * Math.min(1, a.t / (ENEMY[a.kind].windup * 0.6)));
  return a.phase === 'strike' ? a.dir * 3 : 0;
}
function bang(ctx, x, y) {
  for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) drawText(ctx, '!', x - 3 + dx, y + dy, P.UI0, 2);
  drawText(ctx, '!', x - 3, y, P.AR3, 2);
}
/** The tell (what is coming and exactly where it reaches), then the strike. Returns 'kind-phase'. */
export function drawAttack(ctx, world, g, cam, time, reduced = false) {
  const a = g.atk; if (!a) return null;
  const K = ENEMY[a.kind]; const x = R(g.x * T - cam.x) + attackLean(g); const y = R(g.floorY * T - cam.y); const d = a.dir;
  const k = a.phase === 'windup' ? Math.min(1, a.t / K.windup) : 1; const go = a.phase === 'windup' && k > 0.75;
  const spark = (sx, sy, n) => { rect(ctx, 'SW1', sx - n, sy, n * 2 + 1, 1); rect(ctx, 'SW1', sx, sy - n, 1, n * 2 + 1); rect(ctx, 'SW2', sx - 1, sy - 1, 3, 3); };
  if (a.phase === 'recover') { // open: his guard is down, three specks say so
    for (let i = 0; i < 3; i++) rect(ctx, 'FX3', x - 6 + i * 6, y - 52 - (reduced ? 0 : (Math.floor(time * 6) + i) % 3), 2, 2);
    return `${a.kind}-recover`;
  }
  if (a.phase === 'windup' && a.kind !== 'flare') { // the floor he will cover, filling up
    const len = (a.kind === 'lunge' ? K.dist + K.reach : K.reach) * T;
    ctx.globalAlpha = 0.45 + 0.45 * k;
    for (let q = 6; q < len * k; q += 6) rect(ctx, go ? 'AR3' : 'AR2', x + d * q - 2, y - 1, 4, 2);
    ctx.globalAlpha = 1;
  }
  if (a.kind === 'lunge') { // the truncheon, back over his shoulder, then straight out
    if (a.phase === 'windup') { const bx = x - d * 9; const by = y - 32; dotted(ctx, 'NV0', bx - 1, by, bx - d * 11 - 1, by - 13, 1, 4); dotted(ctx, 'SL5', bx, by + 1, bx - d * 11, by - 12, 1, 2); if (go) spark(bx - d * 11, by - 13, 5); }
    else {
      rect(ctx, 'NV0', d > 0 ? x + 8 : x - 30, y - 29, 22, 4); rect(ctx, 'SW1', d > 0 ? x + 9 : x - 29, y - 28, 20, 2);
      if (!reduced) for (const [dy, w] of [[-38, 18], [-24, 26], [-12, 20]]) { ctx.globalAlpha = 0.6; rect(ctx, 'SW0', d > 0 ? x - 12 - w : x + 12, y + dy, w, 1); ctx.globalAlpha = 1; }
    }
  } else if (a.kind === 'flare') { // the arm goes up with a hissing flare; the mark is where it comes down
    if (a.phase === 'windup') {
      rect(ctx, 'NV0', x - d * 5 - 2, y - 52, 5, 22); rect(ctx, 'GD2', x - d * 5 - 1, y - 51, 3, 20);
      spark(x - d * 5, y - 55, 2 + R(k * 4) + (reduced ? 0 : Math.floor(time * 20) % 2));
      const mx = a.tx * T - cam.x; const my = a.ty * T - cam.y; const x0 = x + d * 8; const y0 = y - 29; const F = ENEMY.flare;
      const vx = (mx - x0) / F.flight; const vy = (my - y0) / F.flight - (F.g * T * F.flight) / 2;
      ctx.globalAlpha = 0.75;
      for (let i = 1; i < 14 * k; i++) { const t = (i / 14) * F.flight; rect(ctx, 'SW1', x0 + vx * t, y0 + vy * t + (F.g * T * t * t) / 2, 1, 1); }
      ctx.globalAlpha = 1; const n = 8 - R(3 * k);
      for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) dotted(ctx, go ? 'AR3' : 'AR2', mx + sx * n, my + sy * n, mx + sx * (n - 3), my + sy * (n - 3), 1, 1);
    }
  } else if (a.phase === 'windup') { // the warden's lamp-pole, hauled up and over
    const px = x - d * R(4 + 8 * k); const py = y - 52 - R(6 * k);
    dotted(ctx, 'NV0', x - 1, y - 28, px - 1, py, 1, 4); dotted(ctx, 'TB3', x, y - 28, px, py, 1, 2);
    rect(ctx, 'SL1', px - 4, py - 5, 9, 9); rect(ctx, 'SW1', px - 2, py - 3, 5, 5); if (go) spark(px, py - 1, 8);
  } else { // the swing: a cold arc from over his head to the floor in front
    const s = Math.min(1, a.t / K.strike);
    ctx.lineWidth = 3;
    for (const [r, col, al] of [[K.reach * T, 'SW2', 0.95], [K.reach * T - 5, 'SW1', 0.6], [K.reach * T - 10, 'SW0', 0.35]]) {
      const a0 = -Math.PI / 2; const a1 = a0 + (Math.PI / 2) * (0.3 + 0.7 * s);
      ctx.globalAlpha = al; ctx.strokeStyle = P[col]; ctx.beginPath();
      if (d > 0) ctx.arc(x, y - 4, r, a0, a1); else ctx.arc(x, y - 4, r, Math.PI - a1, Math.PI - a0);
      ctx.stroke();
    }
    ctx.globalAlpha = 1; ctx.lineWidth = 1;
  }
  if (a.phase === 'windup') bang(ctx, x, y - 72);
  return `${a.kind}-${a.phase}`;
}
/** The '!?' over a scared guard. */
export function drawGuardFear(ctx, g, cam, time, reduced = false) {
  if (g.state !== 'scared') return false;
  drawFear(ctx, R(g.x * T - cam.x), R(g.floorY * T - cam.y) - 52, time, reduced); return true;
}
/** Flares in the air, and the burning stub where one lies (its light is a lamp, drawn with the lamps). */
export function drawFlares(ctx, level, cam, time, reduced = false) {
  let n = 0;
  for (const f of level.flares || []) {
    const x = f.x * T - cam.x; const y = f.y * T - cam.y;
    for (let i = 1; i < 6; i++) { ctx.globalAlpha = 0.6 - i * 0.1; rect(ctx, 'SW0', x - f.vx * i * 0.16, y - f.vy * i * 0.16, 2, 2); }
    ctx.globalAlpha = 1; const s = reduced ? 3 : 3 + (Math.floor(time * 24) % 2);
    rect(ctx, 'SW1', x - s, y, s * 2 + 1, 1); rect(ctx, 'SW1', x, y - s, 1, s * 2 + 1); rect(ctx, 'SW2', x - 1, y - 1, 3, 3); n += 1;
  }
  for (const l of level.lamps || []) if (l.flare !== undefined) {
    const x = l.x * T - cam.x; const y = l.y * T - cam.y; const h = reduced ? 3 : 2 + (Math.floor(time * 18) % 3);
    rect(ctx, 'SL1', x - 3, y + 1, 7, 2); rect(ctx, 'SW1', x - 1, y - h, 3, h + 1); rect(ctx, 'SW2', x, y - h + 1, 1, h); n += 1;
  }
  return n;
}
/** Who the Finisher would take right now: a lavender chevron, beating, right over him. */
export function drawFinisherMark(ctx, world, cam, reduced = false) {
  const q = world.finMark; if (!q) return false;
  const p = finisherPoint(q.o); const x = R(p.x * T - cam.x);
  const y = R(((q.o.floorY ?? q.o.y + 2.4) - 3.2) * T - cam.y) - 14 + (reduced ? 0 : Math.floor(world.time * 6) % 2);
  for (const [col, g] of [['UI0', 1], ['WL2', 0]]) for (let i = 0; i < 5; i++) { rect(ctx, col, x - 6 + i - g, y + i - g, 3 + g * 2, 2 + g * 2); rect(ctx, col, x + 4 - i - g, y + i - g, 3 + g * 2, 2 + g * 2); }
  return true;
}

/** Upgrades at work, on her: glints run up a LONG TALON line, NIGHT WING streaks trail an air dash. */
export function drawUpgradeFx(ctx, world, cam, reduced = false) {
  const x = world.x * T - cam.x; const y = (world.y - world.h * 0.7) * T - cam.y; let n = 0;
  const talon = levelOf(world.upgrades, 'talon'); const a = world.anchor;
  if (talon && a) for (let i = 0; i < talon; i++) {
    const k = reduced ? (i + 1) / (talon + 1) : (world.time * 1.6 + i / talon) % 1;
    rect(ctx, 'PL2', x + (a.x * T - cam.x - x) * k - 1, y + (a.y * T - cam.y - y) * k - 1, 2, 2); n += 1;
  }
  if (levelOf(world.upgrades, 'wing') && world.dodge && !world.grounded) {
    const d = Math.sign(world.vx) || world.face;
    for (const [dy, w, c] of [[-9, 16, 'PL1'], [-4, 24, 'PL2'], [2, 20, 'PL1'], [7, 12, 'PL0']]) rect(ctx, c, d > 0 ? x - 8 - w : x + 8, y + dy, w, 1);
    n += 1;
  }
  return n;
}

// ---- HUD ----
export const MOON_BAR = Object.freeze({ w: 132, h: 5 });
/** The Moonrise bar under the HUD strip: time left, blinking in its last seconds, and the chain. */
export function drawMoonBar(ctx, world, reduced = false) {
  const v = moonView(world); if (!v) return null;
  const { w, h } = MOON_BAR; const x = R(VIEW_W / 2 - w / 2); const y = HUD_H + 13;
  const on = !v.ending || reduced || Math.floor(v.left * 6) % 2 === 0;
  ctx.fillStyle = P.UI0; ctx.fillRect(x - 6, y - 11, w + 12, h + 15);
  drawText(ctx, 'MOONRISE', x, y - 8, P.MN1, 1);
  const s = `${Math.max(0, v.left).toFixed(1)}`; drawText(ctx, s, x + w - s.length * 4 + 1, y - 8, on ? P.MN1 : P.UI2, 1);
  if (v.chain > 0) { const c = `CHAIN X${v.chain}`; drawText(ctx, c, R(VIEW_W / 2 - c.length * 2 + 8), y - 8, P.PL2, 1); }
  ctx.fillStyle = P.MN0; ctx.fillRect(x - 1, y - 1, w + 2, h + 2); ctx.fillStyle = P.NV1; ctx.fillRect(x, y, w, h);
  ctx.fillStyle = P[on ? 'MN1' : 'MN0']; ctx.fillRect(x, y, R(w * v.k), h);
  return { fill: R(w * v.k), on, chain: v.chain };
}
/** A moon shard, 7 px wide. */
export function drawShard(ctx, x, y) { gem(ctx, 'MN0', x + 3, y + 3, 3); gem(ctx, 'MN1', x + 3, y + 3, 1); }
/** Tonight's shards, then one pip per upgrade she owns: its ticks are its level, and it lights up
 *  while it is doing something. */
export function drawProgressHud(ctx, world, x = R(VIEW_W / 2 + 40)) {
  drawShard(ctx, x, 3); drawText(ctx, String(world.shards || 0), x + 10, 5, P.MN1, 1);
  const pips = upgradePips(world); let px = x + 30;
  for (const u of pips) { drawUpgradeIcon(ctx, u.id, px, 1, u.on ? 'on' : 'idle'); for (let i = 0; i < u.level; i++) rect(ctx, u.on ? 'PL2' : 'PL0', px + 1 + i * 3, 11, 2, 2); px += 12; }
  return pips;
}
/** 9 x 9 pixel icons, one per upgrade ('#' main, '+' second tone). */
const ICONS = Object.freeze({
  talon: ['#......#.', '##....##.', '.##..##..', '..####...', '...##....', '...##....', '..#++#...', '..#++#...', '...##....'],
  wing: ['.......##', '.....####', '...#####.', '.######+.', '#####++..', '..###+...', '....++...', '.....+...', '.........'],
  moon: ['...###...', '..##.....', '.##......', '.##......', '.##......', '.###...#.', '..######.', '...####..', '.........'],
  crest: ['....#....', '...###...', '..#####..', '.##.#.##.', '....#....', '...+++...', '....#....', '...+++...', '.........'],
  drop: ['....+....', '....+....', '....+....', '..#####..', '.#######.', '.#######.', '..#####..', '#..#.#..#', '.#.....#.'],
  feather: ['.......##', '.....####', '....###+.', '...###+..', '...##+...', '..#+.....', '.#.......', '#..#.#.#.', '..#.#.#..'],
  coat: ['......##.', '....####.', '...###+#.', '..###+##.', '.###+##..', '.##+##...', '.#+##....', '.+.......', '+........'],
});
export function drawUpgradeIcon(ctx, id, x, y, look = 'idle') {
  const rows = ICONS[id]; if (!rows) return false;
  const [a, b] = { on: ['PL2', 'PL1'], idle: ['PL1', 'PL0'], off: ['UI2', 'UI1'] }[look];
  rows.forEach((row, j) => { for (let i = 0; i < 9; i++) { const c = row[i]; if (c !== '.') { ctx.fillStyle = P[c === '#' ? a : b]; ctx.fillRect(x + i, y + j, 1, 1); } } });
  return true;
}

// ---- round 4 ----
/** Grapple held on the line: a bright bead runs up the rope from her hand as the hold fills (SWING.yankHold);
 *  at the hook it zips. An ordinary tap is over before it shows. It is progress, so reduced motion keeps it.
 *  from: her hand (tiles). Returns how full it is (0 = nothing drawn). */
export function drawZipCue(ctx, world, cam, from) {
  const b = world.bLine; const a = world.anchor;
  if (!b || b.zipped || !a || !from || b.t < SWING.yankCueFrom) return 0;
  const k = Math.min(1, (b.t - SWING.yankCueFrom) / (SWING.yankHold - SWING.yankCueFrom));
  const x0 = from.x * T - cam.x; const y0 = from.y * T - cam.y; const dx = a.x * T - cam.x - x0; const dy = a.y * T - cam.y - y0; const d = Math.hypot(dx, dy) || 1;
  for (let i = 0; i <= Math.min(18, d * k); i++) rect(ctx, i < 4 ? 'UI4' : i < 10 ? 'IX1' : 'IX0', x0 + dx * k - (dx / d) * i, y0 + dy * k - (dy / d) * i, i < 10 ? 2 : 1, i < 10 ? 2 : 1);
  rect(ctx, 'UI4', x0 + dx * k - 1, y0 + dy * k - 1, 3, 3);
  return k;
}

/** One wing at three points of the beat, root at the bottom left of the first, top left of the others. */
const WING = Object.freeze([
  ['.........11.', '.......1122.', '......12223.', '.....122334.', '....122334..', '...1223344..', '..1223345...', '.1223345....', '1223345.....', '223345......', '33445.......'],
  ['11..........', '2211........', '33222111....', '4433222211..', '.5443332222.', '...554433333', '......544443', '.........554'],
  ['12..........', '2231........', '32231.......', '433221......', '.443321.....', '..5443321...', '...544332...', '....54433...', '.....5444...', '......554...', '.......5....'],
]);
const WING_C = Object.freeze({ 1: 'WL3', 2: 'WL2', 3: 'WL1', 4: 'WP4', 5: 'WP3' });
export const FEATHER_STEP = Object.freeze({ time: 0.3, at: [0.07, 0.16] });
/** The double jump (Feather Step, or the jump a zip gives back): two wings beat once at her shoulders.
 *  Returns the frame drawn, or -1. */
export function drawFeatherStep(ctx, world, cam, reduced = false) {
  const t = world.airJumpAt >= 0 ? world.time - world.airJumpAt : -1;
  if (t < 0 || t >= FEATHER_STEP.time || world.grounded) return -1;
  const f = reduced ? 1 : t < FEATHER_STEP.at[0] ? 0 : t < FEATHER_STEP.at[1] ? 1 : 2; const art = WING[f];
  const x = Math.round(world.x * T - cam.x); const y = Math.round((world.y - world.h * 0.8) * T - cam.y) - (f === 0 ? art.length - 2 : 2);
  art.forEach((row, j) => { for (let i = 0; i < row.length; i++) { const id = WING_C[row[i]]; if (id) { rect(ctx, id, x + 4 + i, y + j, 1, 1); rect(ctx, id, x - 5 - i, y + j, 1, 1); } } });
  return f;
}
