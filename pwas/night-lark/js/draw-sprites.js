// Brook sprite draws for rooms: autotiled harbor tiles, lamps, pickups, guards, HUD, reticle,
// hook-head, moon-mast pieces, mini-towers. Placeholder rects stay if a sheet is missing.
import { TILE_PX, HUD_H, VIEW_W, HEALTH, MINI_TOWER } from './config.js';
import { tileAt, isStandable, isWood, isStone } from './level.js';
import { PLACEHOLDER as C, PALETTE, blitFrame, drawFrame, frameSrc } from './art.js';
import { drawText } from './font.js';
import { muzzlePx, wrenPose, ropeOriginFor, hasWren } from './wren.js';
import { miniTowerFoot } from './mini-tower.js';

const GUARD_ANIMS = Object.freeze({ walk: [0, 5], turn: 6, alert: 7, search: [8, 9], tied: 10 });
const PICKUP_ROW = Object.freeze({ m: 0, n: 1, k: 2, '*': 3 });
const POWERUP_FRAME = Object.freeze({
  'soft-soles': 0, 'long-line': 1, 'quick-reel': 2, smoke: 3, cloak: 5, snuffer: 6, 'double-line': 7, 'tie-line': 12,
});

function solid(ch) { return ch === '#' || ch === 's' || ch === 'b' || ch === 'D'; }
function nameIndex(sheet, name) {
  const n = sheet && sheet.tileNames ? sheet.tileNames.indexOf(name) : -1;
  return n;
}

/** Autotile frame for a stone/wood/shadow cell from tiles-harbor (+ b1 extras). */
export function tileFrameName(level, c, r, doorsOpen) {
  const ch = tileAt(level, c, r);
  const up = tileAt(level, c, r - 1);
  const dn = tileAt(level, c, r + 1);
  const lf = tileAt(level, c - 1, r);
  const rt = tileAt(level, c + 1, r);
  if (ch === 'b') return 'hide_stone';
  if (isWood(ch)) {
    const sh = ch === '~';
    if (!solid(lf) && !isWood(lf)) return sh ? 'plank_shadow_l' : 'plank_l';
    if (!solid(rt) && !isWood(rt)) return sh ? 'plank_shadow_r' : 'plank_r';
    return sh ? 'plank_shadow_mid' : 'beam_h';
  }
  if (ch === 's') {
    if (!solid(up)) {
      if (!solid(lf)) return 'shadow_floor_top_l';
      if (!solid(rt)) return 'shadow_floor_top_r';
      return 'shadow_floor_top';
    }
    return 'shadow_floor_fill';
  }
  if (ch === '#') {
    if (!solid(up)) {
      if (!solid(lf) && !solid(rt)) return 'ledge_mid';
      if (!solid(lf)) return 'floor_top_l';
      if (!solid(rt)) return 'floor_top_r';
      return 'floor_top';
    }
    if (!solid(dn)) return 'floor_bottom';
    if (!solid(lf)) return 'floor_side_l';
    if (!solid(rt)) return 'floor_side_r';
    return (c + r) % 3 === 0 ? 'wall_b' : (c + r) % 5 === 0 ? 'wall_cracked' : 'wall_a';
  }
  return null;
}

export function drawHarborTile(ctx, sheets, level, c, r, cam, T, doorsOpen) {
  const ch = tileAt(level, c, r);
  const x = c * T - cam.x; const y = r * T - cam.y;
  const harbor = sheets && sheets['tiles-harbor'];
  const b1 = sheets && sheets['tiles-harbor-b1'];
  const name = tileFrameName(level, c, r, doorsOpen);
  const frameOf = (sheet, n) => {
    if (!sheet || !n) return -1;
    if (sheet.tileNames) { const i = sheet.tileNames.indexOf(n); return i; }
    return -1;
  };
  let sheet = harbor; let fr = frameOf(harbor, name);
  if (fr < 0) { sheet = b1; fr = frameOf(b1, name); }
  if (sheet && fr >= 0 && sheet.img) { blitFrame(ctx, sheet, fr, x, y); return true; }
  return false;
}

export function drawLampSprite(ctx, sheets, lamp, cam, T, lit = true) {
  const company = lamp.kind !== 'home' && sheets && sheets['lamp-company'];
  const home = sheets && sheets.lamp;
  const sheet = company || home;
  if (!sheet || !sheet.img) return false;
  const frame = lit ? 0 : 1;
  drawFrame(ctx, sheet, frame, lamp.x * T - cam.x, lamp.y * T - cam.y, 1);
  const pool = company && sheets['lamp-company-pool'];
  if (pool && pool.img && lit) {
    const px = lamp.x * T - cam.x - (pool.pivot?.[0] || 48);
    const py = lamp.y * T - cam.y + 8;
    blitFrame(ctx, pool, 0, px, py);
  }
  return true;
}

export function drawPickupSprite(ctx, sheets, it, cam, T, time) {
  if (it.t === 'E') {
    const hatch = sheets && sheets['exit-hatch'];
    if (hatch && hatch.img) {
      drawFrame(ctx, hatch, 0, it.x * T - cam.x, it.y * T - cam.y + 8, 1);
      return true;
    }
    return false;
  }
  const glim = it.t === 'm' && sheets && sheets['pickups-glimmer'];
  const pick = sheets && sheets.pickups;
  const sheet = glim || pick;
  if (!sheet || !sheet.img) return false;
  let frame = Math.floor((time || 0) * (sheet.fps || 8)) % 4;
  if (!glim && pick) {
    const row = PICKUP_ROW[it.t];
    if (row == null) return false;
    frame = row * 4 + frame;
  }
  drawFrame(ctx, sheet, frame, it.x * T - cam.x, it.y * T - cam.y, 1);
  return true;
}

export function guardFrame(g, time) {
  if (g.state === 'tied' || g.state === 'down') return GUARD_ANIMS.tied; // knocked out (set pieces): the slumped frame until Brook's KO frame
  if (g.state === 'alert') return GUARD_ANIMS.alert;
  if (g.atk) return g.atk.phase === 'recover' ? GUARD_ANIMS.search[1] : GUARD_ANIMS.alert; // an attack: braced, then his lamp arm drops
  if (g.state === 'suspicious' && g.sus?.phase === 'walk') return Math.abs(Math.floor(g.x * 2)) % 6; // going over to look: his walk
  if (g.state === 'suspicious' && g.sus?.phase === 'pause') return GUARD_ANIMS.turn; // stopped dead
  if (g.state === 'search' || g.state === 'suspicious') return GUARD_ANIMS.search[Math.floor((time || 0) * 4) % 2];
  if (g.state === 'stagger') return GUARD_ANIMS.alert;
  if (g.state === 'scared') return Math.abs(Math.floor(g.x * 3)) % 6; // Moonrise: he runs for it
  return Math.abs(Math.floor(g.x * 2)) % 6;
}

export function drawGuardSprite(ctx, sheets, g, cam, T, time) {
  const sheet = (sheets && (sheets['guard-watchman-v2'] || sheets['guard-watchman']));
  if (!sheet || !sheet.img) return false;
  const face = g.dir < 0 ? -1 : 1;
  const x = g.x * T - cam.x;
  const y = g.floorY * T - cam.y;
  if (g.state === 'down' || (g.knocked && g.dazed)) { // knocked out by a set piece, or flat on his back from a zip: his walk frame turned flat on the floor (a quarter turn is pixel exact)
    ctx.save(); ctx.translate(Math.round(x - face * 22), Math.round(y - 9)); ctx.rotate(face * Math.PI / 2);
    drawFrame(ctx, sheet, 0, 0, 0, face);
    ctx.restore();
    return true;
  }
  drawFrame(ctx, sheet, guardFrame(g, time), x, y, face);
  return true;
}

export function drawGrappleMarker(ctx, sheets, r, cam, T, targeted) {
  const sheet = sheets && sheets['grapple-marker'];
  if (!sheet || !sheet.img) return false;
  drawFrame(ctx, sheet, targeted ? 1 : 0, r.x * T - cam.x, r.y * T - cam.y, 1);
  return true;
}

export function drawReticleSprite(ctx, sheets, world, cam, T) {
  const sheet = sheets && sheets.reticle;
  if (!sheet || !sheet.img || !world.reticle) return false;
  const frame = (world.fireKind ?? (world.grappleMode === 'pull' ? 'pull' : 'swing')) === 'pull' ? 2 : 1; // the armed button's kind
  drawFrame(ctx, sheet, frame, world.reticle.x * T - cam.x, world.reticle.y * T - cam.y, 1);
  return true;
}

export function gunHookPx(world, sheets, cam, T) {
  if (sheets && hasWren(sheets)) {
    const o = ropeOriginFor(sheets)(world);
    if (o) return { x: o.x * T - cam.x, y: o.y * T - cam.y };
  }
  // fallback: gun-out muzzle-ish, or hook-head tip 7,4 in front of her
  const face = world.face < 0 ? -1 : 1;
  return { x: world.x * T - cam.x + face * 10, y: (world.center ? world.center() : world.y - 0.5) * T - cam.y - 4 };
}

export function drawHookHead(ctx, sheets, from, to) {
  const sheet = sheets && sheets['hook-head'];
  if (!sheet || !sheet.img) return;
  const ang = Math.atan2(to.y - from.y, to.x - from.x);
  const tip = sheet.tip || [7, 4];
  ctx.save();
  ctx.translate(Math.round(to.x), Math.round(to.y));
  ctx.rotate(ang);
  ctx.drawImage(sheet.img, 0, 0, sheet.frameW, sheet.frameH, -tip[0], -tip[1], sheet.frameW, sheet.frameH);
  ctx.restore();
}

export function drawSearchlightProp(ctx, sheets, s, cam, T) {
  const big = s.size === 'big' && sheets && sheets['searchlight-prop-32'];
  const small = sheets && sheets['searchlight-head'];
  const sheet = big || small;
  if (!sheet || !sheet.img) return false;
  drawFrame(ctx, sheet, 1, s.x * T - cam.x, s.y * T - cam.y, 1);
  return true;
}

export function drawHudBand(ctx, sheets) {
  const band = sheets && sheets['hud-band'];
  if (!band || !band.img) {
    ctx.fillStyle = C.hudStrip; ctx.fillRect(0, 0, VIEW_W, HUD_H); return;
  }
  blitFrame(ctx, band, 0, 0, 0);
  const mid = 16;
  for (let x = 16; x < VIEW_W - 16; x += mid) blitFrame(ctx, band, 1, x, 0);
  blitFrame(ctx, band, 2, VIEW_W - 16, 0);
}

/** HUD feather sheets (STYLE-GUIDE v3.3 sec 4 (2)). Prefers `feather-v2` (0 full, 1 lost,
 *  2-5 refill); else `feather` (full/lost) with the `feather-rekindle` 4-frame refill; else
 *  `feather` alone (no refill: today's full/lost blit). null: nothing loaded (placeholder). */
export function featherSheets(sheets) {
  const v2 = sheets && sheets['feather-v2'];
  if (v2 && v2.img) return { base: v2, full: 0, lost: 1, refill: { sheet: v2, frames: (v2.anims && v2.anims.refill) || [2, 3, 4, 5], fps: v2.refillFps || 12 } };
  const f = sheets && sheets.feather;
  if (!f || !f.img) return null;
  const rk = sheets['feather-rekindle'];
  return { base: f, full: 0, lost: 1, refill: rk && rk.img ? { sheet: rk, frames: (rk.anims && rk.anims.refill) || [0, 1, 2, 3], fps: rk.fps || 12 } : null };
}

/** Refill frame at age t (s) on the refill sheet, or null once it has played (hold full). */
export function refillFrameAt(t, frames, fps = 12) {
  const i = Math.floor(t * fps + 1e-9);
  return i >= 0 && i < frames.length ? frames[i] : null;
}

/** Which cell HUD slot i shows: { sheet, frame }. refills: fx.refills ({ slot, t }), visual only. */
export function featherCell(i, world, cells, refills = null) {
  if (i >= world.feathers) return { sheet: cells.base, frame: cells.lost };
  const r = cells.refill && refills && refills.find((q) => q.slot === i);
  const f = r ? refillFrameAt(r.t, cells.refill.frames, cells.refill.fps) : null;
  return f == null ? { sheet: cells.base, frame: cells.full } : { sheet: cells.refill.sheet, frame: f };
}

export function drawFeathers(ctx, sheets, world, refills = null) {
  const cells = featherSheets(sheets);
  const max = Math.max(world.maxFeathers, world.feathers);
  if (HEALTH.hud === 'gauge') {
    ctx.fillStyle = C.featherLost; ctx.fillRect(8, 6, 40, 5);
    ctx.fillStyle = C.feather; ctx.fillRect(8, 6, Math.round((40 * world.feathers) / max), 5);
    return;
  }
  for (let i = 0; i < max; i++) {
    const x = 3 + i * 14;
    if (cells) { const c = featherCell(i, world, cells, refills); blitFrame(ctx, c.sheet, c.frame, x, 0); }
    else {
      ctx.fillStyle = i < world.feathers ? C.feather : C.featherLost;
      ctx.fillRect(x + 3, 4, 1, 9); ctx.fillRect(x + 1, 5, 2, 5); ctx.fillRect(x + 4, 6, 2, 4);
    }
  }
}

export function drawPowerupIcon(ctx, sheets, id, x, y, size = 7) {
  const sheet = sheets && (size > 16 ? sheets['powerups-32'] : sheets['powerups-16']);
  const fr = POWERUP_FRAME[id];
  if (sheet && sheet.img && fr != null) {
    const { sx, sy, fw, fh } = frameSrc(sheet, fr);
    ctx.drawImage(sheet.img, sx, sy, fw, fh, x, y, size, size);
    return true;
  }
  return false;
}

export function drawMoonPieces(ctx, sheets, level, cam, T) {
  for (const q of level.pieces || []) {
    if (!q.piece || !String(q.piece).startsWith('moon-')) continue;
    const sheet = sheets && sheets[q.piece];
    if (!sheet || !sheet.img) continue;
    blitFrame(ctx, sheet, q.frame || 0, q.c * T - cam.x, q.r * T - cam.y);
  }
}

/** nl-lark r5: Brook's mini moon tower art, wired. Dark: the pre-baked stack (Company brick shell,
 *  battlement, dark crown, cameras). Relight (MINI_TOWER.relightAnim from t.relitAt, sim time): the
 *  bare iron frame (pole / transition / mast / platform / neck) with the shell crumbling over it
 *  top-down (shell-crumble top_* for the battlement and top course, mid_* below, 12 fps, staggered),
 *  bricks falling (shell-particles), the rubble settling at the foot (rubble-settle), the crown
 *  flickering on (crown dark -> flicker_a/b -> relit) with its dithered glow, and the warm pool
 *  revealed by ordered-dither thresholds (never alpha). Relit: the pool, the crown glow and the
 *  pre-baked relit stack (rubble mound, warm crown). Nearest-neighbour blits only. Returns what was
 *  drawn per tower (tests). */
export const MINI_TOWER_STACKS = Object.freeze({
  low: ['mini-tower-pole', 'mini-tower-transition', 'mini-tower-mast', 'mini-tower-platform', 'mini-tower-neck'],
  tall: ['mini-tower-pole', 'mini-tower-pole', 'mini-tower-transition', 'mini-tower-mast', 'mini-tower-mast', 'mini-tower-platform', 'mini-tower-neck'],
});
const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
/** 17 copies of the pool (0..16 of 16 ordered-dither thresholds shown), built once per sheet. */
function poolMasks(pool) {
  if (pool._masks !== undefined) return pool._masks;
  pool._masks = null;
  const doc = globalThis.document;
  if (!doc || !pool.img) return null;
  try {
    const W = pool.img.width; const H = pool.img.height;
    const src = doc.createElement('canvas'); src.width = W; src.height = H;
    const sx = src.getContext('2d'); sx.drawImage(pool.img, 0, 0);
    const data = sx.getImageData(0, 0, W, H);
    const out = [];
    for (let k = 0; k <= 16; k++) {
      const c = doc.createElement('canvas'); c.width = W; c.height = H;
      const cx = c.getContext('2d'); const d = cx.createImageData(W, H);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const i = (y * W + x) * 4;
        if (BAYER4[(y & 3) * 4 + (x & 3)] < k) { d.data[i] = data.data[i]; d.data[i + 1] = data.data[i + 1]; d.data[i + 2] = data.data[i + 2]; d.data[i + 3] = data.data[i + 3]; }
      }
      cx.putImageData(d, 0, 0); out.push(c);
    }
    pool._masks = out;
  } catch { pool._masks = null; }
  return pool._masks;
}

/** The relight sequence at age a (s): which frame of each part shows. Pure (tests, shots). */
export function relightFrames(a, sections) {
  const k = (t0) => Math.floor((a - t0) * 12);
  const shell = [];
  for (let i = 0; i < sections; i++) shell.push(Math.max(0, k(i * 0.08))); // 0 intact .. 5 stubs, >5 gone
  const crown = a < 0.5 ? 0 : a < 1.1 ? 1 + (Math.floor(a * 10) % 2) : 3;
  const rubble = a < 0.55 ? -1 : a < 0.65 ? 0 : a < 0.75 ? 1 : 2;
  const pool = a < 1.0 ? 0 : Math.min(16, Math.floor(((a - 1.0) / 0.6) * 16));
  return { shell, crown, rubble, pool, glow: crown >= 2 };
}

export function drawMiniTowers(ctx, sheets, level, cam, T, time = 0, opts = {}) { // opts.pool false: the scene lights the settled pocket itself
  const out = [];
  const animLen = MINI_TOWER.relightAnim;
  for (const t of level.miniTowers || []) {
    const tall = t.stack === 'tall';
    const stack = sheets && sheets[tall ? 'mini-tower-stack-tall' : 'mini-tower-stack'];
    const f = miniTowerFoot(t);
    const fx = Math.round(f.x * T - cam.x); const fy = Math.round(f.y * T - cam.y);
    const left = fx - 23; // the stack's pivot column (pivot x 23)
    const a = t.relit ? time - (t.relitAt ?? -Infinity) : -1;
    const pool = sheets && sheets['mini-tower-pool'];
    const glow = sheets && sheets['mini-tower-crown-glow'];
    const crown = sheets && sheets['mini-tower-crown'];
    const drawn = { id: t.id, state: !t.relit ? 'dark' : a < animLen ? 'relighting' : 'relit' };
    out.push(drawn);
    if (!t.relit) { if (stack && stack.img) drawFrame(ctx, stack, 0, fx, fy, 1); continue; }
    const fr = a < animLen ? relightFrames(a, MINI_TOWER_STACKS[tall ? 'tall' : 'low'].length) : null;
    drawn.frames = fr;
    // the warm pool (light layer): dither reveal during the relight, whole after
    if (pool && pool.img) {
      const px = fx - (pool.pivot?.[0] ?? 80); const py = fy - (pool.pivot?.[1] ?? 80);
      const k = fr ? fr.pool : 16;
      const masks = k < 16 ? poolMasks(pool) : null;
      if (k >= 16) { if (fr || opts.pool !== false) blitFrame(ctx, pool, 0, px, py); }
      else if (masks && k > 0) ctx.drawImage(masks[k], Math.round(px), Math.round(py));
      drawn.pool = k;
    }
    const pieces = MINI_TOWER_STACKS[tall ? 'tall' : 'low'];
    const H = pieces.length * 16 + 32;
    const crownTop = fy + 1 - H; // crown sits on the neck at the top
    if (!fr) { // relit, settled
      if (glow && glow.img) blitFrame(ctx, glow, 0, fx - 32, crownTop + 32 - 48);
      if (stack && stack.img) drawFrame(ctx, stack, 1, fx, fy, 1);
      drawn.glow = !!(glow && glow.img);
      continue;
    }
    // relighting: iron frame, crown, crumbling shell, falling bricks, settling rubble
    let y = fy + 1;
    const tops = [];
    for (const name of pieces) { y -= 16; tops.push(y); const sh = sheets[name]; if (sh && sh.img) blitFrame(ctx, sh, 0, left, y); }
    if (fr.glow && glow && glow.img) blitFrame(ctx, glow, 0, fx - 32, crownTop + 32 - 48);
    if (crown && crown.img) blitFrame(ctx, crown, fr.crown, left, crownTop);
    const crumble = sheets['mini-tower-shell-crumble'];
    const parts = sheets['mini-tower-shell-particles'];
    // shell sections from the top: 0 = battlement (over the neck), 1 = top course, then the mids
    const secTop = (i) => tops[pieces.length - 1 - i];
    for (let i = 0; i < fr.shell.length; i++) {
      const k = fr.shell[i];
      if (k > 5 || !crumble || !crumble.img) continue;
      blitFrame(ctx, crumble, (i <= 1 ? 0 : 6) + k, left, secTop(i));
    }
    if (parts && parts.img) {
      for (let i = 0; i < fr.shell.length; i++) {
        const s = a - i * 0.08 - 2 / 12; // bricks loosen at crumble frame 2
        if (s <= 0) continue;
        for (let j = 0; j < 3; j++) {
          const by = secTop(i) + 6 + 300 * s * s;
          if (by >= fy - 4) continue;
          const bx = left + 8 + j * 15 + ((i + j) % 2 ? 1 : -1) * Math.round(s * 10);
          blitFrame(ctx, parts, j === 2 ? 4 + (Math.floor(s * 12) % 2) : Math.floor(s * 12 + j) % 4, bx - 4, Math.round(by) - 4);
        }
      }
    }
    const settle = sheets['mini-tower-rubble-settle'];
    const rubble = sheets['mini-tower-rubble'];
    if (fr.rubble === 2 && rubble && rubble.img) { // settled: the modular pile (left, the mound over the pole, right)
      blitFrame(ctx, rubble, 0, fx - 24, fy - 15); blitFrame(ctx, rubble, 5, fx - 8, fy - 15); blitFrame(ctx, rubble, 4, fx + 8, fy - 15);
    } else if (fr.rubble >= 0 && settle && settle.img) blitFrame(ctx, settle, fr.rubble, fx - 24, fy - 15);
  }
  return out;
}

export { POWERUP_FRAME };
