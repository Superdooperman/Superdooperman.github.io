// Tower kit drawing: Brook's atlases (art/in/kit-harbor-*.png/.json, loaded by js/art.js loadArt
// into sheets.kit) when present, else the flat placeholder art below (FEEL-PLAN §9.4).
// Every colour is a palette entry: STYLE-GUIDE §3 v1 base (SL, NV, TB, PX, IX, LG) plus the
// §3b Harbormaster's Tower accents (HA1 rust, HA2 verdigris). Interact cyan IX0/IX1 is used for
// grapple points only. Banners follow STYLE-GUIDE section 3c (DECIDED, Superdooperman, Oct 28 2026):
// Company banners (the default) are a GD2 field, GD1 folds, GD0 outline and a PX3 crest; PX1
// faded print red only for small (at most 1 tile wide), old, torn banners and posters. Never
// alarm red, never a gold crest, nothing glows.
import { PALETTE as P } from '../art.js';
import { tileAt, isGrating } from '../level.js';
import { PROP_TYPES, propGrip, propW } from './props.js';
import { SETPIECE_TYPES } from '../setpiece.js';
import { MINI_TOWER } from '../config.js';

export const KIT_COLORS = Object.freeze({
  wall: P.SL1, mortar: P.SL0, wallHi: P.SL2,
  glass: P.NV0, litGlass: P.LG1, frame: P.SL2, arch: P.NV0, recess: P.SL0, bars: P.SL3,
  beam: P.TB2, beamDark: P.TB1, beamHi: P.TB3,
  company: P.GD2, companyFold: P.GD1, companyLine: P.GD0, crest: P.PX3, // Company banner
  banner: P.PX1, bannerDark: P.PX0, paper: P.PX2, // small torn PX1 banners and posters
  iron: '#2E2726', // HA1 wet rust (STYLE-GUIDE §3b)
  verdigris: '#2F5A50', // HA2 lantern-room iron (§3b)
  stone: P.SL3, stoneDark: P.SL2, rope: P.WH0,
  grip: P.IX0, // every grapple point's outline (IX0 #3A9ED6)
  target: P.IX1, // the chosen target's outline (IX1 #8FDCFF)
});
const K = KIT_COLORS;

/** A Company banner: GD0 outline, GD2 field, GD1 fold lines, PX3 crest (a stencil chevron),
 *  swallowtail foot. Whole px. Used for anything wider than 1 tile. */
export function companyBanner(ctx, x, y, w, h) {
  x = Math.round(x); y = Math.round(y);
  ctx.fillStyle = K.companyLine; ctx.fillRect(x - 1, y - 1, w + 2, h + 1);
  ctx.fillStyle = K.company; ctx.fillRect(x, y, w, h - 4);
  const half = Math.floor(w / 2);
  ctx.fillRect(x, y + h - 4, half - 1, 4); ctx.fillRect(x + half + 1, y + h - 4, w - half - 1, 4); // swallowtail
  ctx.fillStyle = K.companyFold; for (let i = 3; i < w - 1; i += 5) ctx.fillRect(x + i, y + 2, 1, h - 7);
  if (w >= 8 && h >= 14) { // crest: a PX3 chevron over a bar, centred in the upper third
    const cx = x + half; const cy = y + Math.max(3, Math.floor(h / 4)); const k = Math.max(2, Math.floor(w / 5));
    ctx.fillStyle = K.crest;
    for (let i = 0; i <= k; i++) { ctx.fillRect(cx - k + i - 1, cy + i, 1, 1); ctx.fillRect(cx + k - i, cy + i, 1, 1); }
    ctx.fillRect(cx - k, cy + k + 2, k * 2, 1);
  }
}
/** A small, old, torn PX1 banner or poster (1 tile wide at most): PX0 ink edge, ragged foot,
 *  variant 1 is a newsprint (PX2) poster with PX0 ink and a PX1 stripe. */
export function tornBanner(ctx, x, y, w, h, variant = 0) {
  x = Math.round(x); y = Math.round(y); w = Math.min(w, 16);
  ctx.fillStyle = variant ? K.paper : K.banner; ctx.fillRect(x, y, w, h - 3);
  for (let i = 0; i < w; i++) if ((i * 7 + h) % 3) ctx.fillRect(x + i, y + h - 3, 1, ((i * 5) % 3) + 1); // ragged
  ctx.fillStyle = K.bannerDark; ctx.fillRect(x, y, w, 1);
  if (variant) { ctx.fillRect(x + 2, y + 3, w - 4, 1); ctx.fillRect(x + 2, y + 5, w - 6, 1); ctx.fillStyle = K.banner; ctx.fillRect(x + 1, y + h - 8, w - 2, 2); }
  else { ctx.fillRect(x + w - 3, y + 4, 2, 2); ctx.fillStyle = K.paper; ctx.fillRect(x + 2, y + Math.floor(h / 2), 3, 3); } // a tear and a newsprint patch
}

function course(ctx, x, y, w, h) { // ashlar courses: mortar every 8 px, staggered joints
  ctx.fillStyle = K.mortar;
  for (let yy = 0; yy < h; yy += 8) {
    ctx.fillRect(x, y + yy, w, 1);
    for (let xx = (yy / 8) % 2 ? 8 : 0; xx < w; xx += 16) ctx.fillRect(x + xx, y + yy, 1, 8);
  }
}

/** Blit one kit cell with its art box's top-left at (x, y); flip mirrors it inside the box. */
export function blitCell(ctx, cell, x, y, flip = false) {
  x = Math.round(x); y = Math.round(y);
  if (flip) { ctx.save(); ctx.translate(x + cell.w, y); ctx.scale(-1, 1); ctx.drawImage(cell.img, cell.x, cell.y, cell.w, cell.h, 0, 0, cell.w, cell.h); ctx.restore(); }
  else ctx.drawImage(cell.img, cell.x, cell.y, cell.w, cell.h, x, y, cell.w, cell.h);
}
/** The kit cell id a facade block draws: a plain variant, or the `-lit` cell of a lit window. */
export const facadeCellId = (b) => (b.type === 'plain-wall' ? (b.art || 'plain-wall') : b.lit ? `${b.type}-lit` : b.type);
/** The kit cell id a placed prop draws: railing spans and the torn banner are their own cells. */
export const propCellId = (p) => ((p.type === 'railing-a' || p.type === 'railing-b') && p.deco ? `${p.type}-span`
  : p.type === 'banner-deco' && tornAt(p) ? 'banner-deco-v2' : p.type);
const tornAt = (p) => (p.c * 3 + p.r) % 3 === 0; // now and then an old torn banner (same rule both looks)

/** Layer a: the facade blocks behind the playfield (drawn before tiles and lighting). */
export function drawFacade(ctx, level, cam, T, view, kit = null) {
  if (!level.facade) return;
  for (const b of level.facade) {
    const x = b.c * T - cam.x; const y = b.r * T - cam.y; const w = b.w * T; const h = b.h * T;
    if (x > view.w || y > view.h || x + w < 0 || y + h < 0) continue;
    const cell = kit && kit.cells[facadeCellId(b)];
    if (cell) { blitCell(ctx, cell, x, y, b.type === 'corner' && b.bc > 0); continue; } // corner: mirrored on the right
    ctx.fillStyle = K.wall; ctx.fillRect(x, y, w, h);
    course(ctx, x, y, w, h);
    const mx = x + w / 2;
    switch (b.type) {
      case 'window-narrow': ctx.fillStyle = K.frame; ctx.fillRect(mx - 6, y + 22, 12, 46); ctx.fillStyle = b.lit ? K.litGlass : K.glass; ctx.fillRect(mx - 4, y + 26, 8, 40); break;
      case 'window-large': ctx.fillStyle = K.frame; ctx.fillRect(mx - 16, y + 18, 32, 56); ctx.fillStyle = b.lit ? K.litGlass : K.glass; ctx.fillRect(mx - 13, y + 22, 26, 50); ctx.fillStyle = K.frame; ctx.fillRect(mx - 1, y + 22, 2, 50); break;
      case 'archway': ctx.fillStyle = K.frame; ctx.fillRect(mx - 18, y + 36, 36, 60); ctx.fillStyle = K.arch; ctx.fillRect(mx - 15, y + 40, 30, 56); break;
      case 'broken-wall': ctx.fillStyle = K.mortar; ctx.fillRect(x + 10, y + 30, 18, 12); ctx.fillRect(x + 36, y + 58, 14, 9); ctx.fillRect(x + 22, y + 42, 2, 16); break;
      case 'banner-wall': ctx.fillStyle = K.iron; ctx.fillRect(mx - 13, y + 12, 26, 2); companyBanner(ctx, mx - 11, y + 14, 22, 62); break; // big: Company
      case 'recessed-wall': ctx.fillStyle = K.recess; ctx.fillRect(x + 12, y + 24, w - 24, 48); ctx.fillStyle = K.bars; for (let i = 0; i < 4; i++) ctx.fillRect(x + 17 + i * 9, y + 24, 1, 48); break;
      case 'vertical-beam': ctx.fillStyle = K.beam; ctx.fillRect(mx - 4, y, 8, h); ctx.fillStyle = K.beamDark; ctx.fillRect(mx + 3, y, 1, h); break;
      case 'drainpipe': ctx.fillStyle = K.iron; ctx.fillRect(mx + 8, y, 4, h); for (let yy = 12; yy < h; yy += 24) ctx.fillRect(mx + 6, y + yy, 8, 2); break;
      case 'corner': { // quoins on the tower's outer edge (mirrored on the right side)
        const right = b.bc > 0; ctx.fillStyle = K.wallHi;
        for (let yy = 0; yy < h; yy += 8) ctx.fillRect(right ? x + w - ((yy / 8) % 2 ? 12 : 20) : x, y + yy + 1, (yy / 8) % 2 ? 12 : 20, 6);
        break;
      }
      default: break;
    }
  }
}

/** Layer b art: the placed platform pieces (level.pieces), over their collision tiles. Kit art
 *  when loaded (the floor's wall-segment tiled across it); the placeholder look is the tiles
 *  themselves plus each balcony's railing (no railing props on balconies: it is balcony art). */
export function drawPieces(ctx, level, cam, T, view, kit = null) {
  for (const q of level.pieces || []) {
    const x = q.c * T - cam.x; const y = q.r * T - cam.y; const w = q.w * T; const h = q.h * T;
    if (x > view.w || y > view.h || x + w < 0 || y + h + T < 0) continue;
    const cell = kit && kit.cells[q.piece];
    if (cell && q.piece === 'wall-segment') {
      ctx.save(); ctx.beginPath(); ctx.rect(Math.round(x), Math.round(y), w, h); ctx.clip();
      for (let yy = 0; yy < h; yy += cell.h) for (let xx = 0; xx < w; xx += cell.w) blitCell(ctx, cell, x + xx, y + yy);
      ctx.restore(); continue;
    }
    if (cell) { blitCell(ctx, cell, x, y, q.flip); continue; }
    if (/^(balcony|corner)-/.test(q.piece)) { // placeholder railing: rail, end posts, balusters
      const xr = Math.round(x); const yr = Math.round(y);
      ctx.fillStyle = K.stone; ctx.fillRect(xr, yr + 3, w, 2);
      ctx.fillStyle = K.stoneDark;
      for (let i = 6; i < w - 4; i += 5) ctx.fillRect(xr + i, yr + 5, 2, 11);
      ctx.fillStyle = K.stone; ctx.fillRect(xr, yr + 1, 3, 15); ctx.fillRect(xr + w - 3, yr + 1, 3, 15);
    }
  }
}

/** The iron grating placeholder (art-gaps/passthrough-grating-spec-2026-11-09.md): one 'g' tile.
 *  6 px deck: WK0 outline, SL4 top edge with a SL5 rivet, SL2 bars over SL0, and the 2 px gaps left
 *  unpainted so the facade shows through. An end of a run has its WK0 side and an iron bracket.
 *  Kit art for the grate-* pieces, once Brook delivers it, is blitted by drawPieces instead. */
export function drawGrating(ctx, level, c, r, x, y, T, kit = null) {
  if (kit && level.pieces && kit.cells['grate-short']) return;
  x = Math.round(x); y = Math.round(y);
  const endL = !isGrating(tileAt(level, c - 1, r));
  const endR = !isGrating(tileAt(level, c + 1, r));
  ctx.fillStyle = P.WK0; ctx.fillRect(x, y, T, 1); ctx.fillRect(x, y + 5, T, 1);
  ctx.fillStyle = P.SL4; ctx.fillRect(x, y + 1, T, 1);
  ctx.fillStyle = P.SL5; ctx.fillRect(x + 7, y + 1, 1, 1);
  for (let i = -1; i < T; i += 4) { // bars at px 15,0 / 3,4 / 7,8 / 11,12; gaps between them
    const x0 = Math.max(0, i); const w = Math.min(T, i + 2) - x0;
    ctx.fillStyle = P.SL2; ctx.fillRect(x + x0, y + 2, w, 2);
    ctx.fillStyle = P.SL0; ctx.fillRect(x + x0, y + 4, w, 1);
  }
  ctx.fillStyle = P.WK0;
  if (endL) ctx.fillRect(x, y, 1, 6);
  if (endR) ctx.fillRect(x + T - 1, y, 1, 6);
  for (const [on, bx] of [[endL, x + 2], [endR, x + T - 6]]) { // iron bracket, 8 px under the deck
    if (!on) continue;
    ctx.fillStyle = P.WK0; ctx.fillRect(bx, y + 6, 4, 2); ctx.fillRect(bx + 1, y + 8, 2, 6);
    ctx.fillStyle = P.SL2; ctx.fillRect(bx + 1, y + 6, 2, 1); ctx.fillRect(bx + 1, y + 7, 1, 6);
  }
}

/** Layer c: the attachments (after tiles, before the anchor markers). */
export function drawProps(ctx, level, cam, T, kit = null) {
  for (const p of level.props || []) {
    const t = PROP_TYPES[p.type]; if (!t) continue;
    if (p.type === 'balcony-post') continue; // grip only: the post is in the balcony art
    const x = p.c * T - cam.x; const y = p.r * T - cam.y; const w = propW(p) * T; const h = t.h * T;
    const cell = kit && kit.cells[propCellId(p)];
    if (cell) { blitCell(ctx, cell, x, y, p.flip); continue; }
    const g = propGrip(p) || { x: p.c + t.w / 2, y: p.r }; const gx = g.x * T - cam.x; const gy = g.y * T - cam.y;
    const fl = (px, pw) => (p.flip ? x + w - px - pw : x + px); // mirror inside the box
    switch (p.type) {
      case 'railing-a': case 'railing-b':
        ctx.fillStyle = K.stone; ctx.fillRect(x, y + 3, T, 2); // rail
        ctx.fillStyle = K.stoneDark; ctx.fillRect(x + (p.deco ? 3 : 6), y + 5, p.deco ? 2 : 4, 11);
        if (p.deco) ctx.fillRect(x + 11, y + 5, 2, 11);
        break;
      case 'statue':
        ctx.fillStyle = K.stoneDark; ctx.fillRect(x + 3, y + 22, 10, 10);
        ctx.fillStyle = K.stone; ctx.fillRect(x + 4, y + 8, 8, 14); ctx.fillRect(x + 5, y + 3, 6, 5); ctx.fillRect(gx - 1, gy, 2, 8);
        break;
      case 'flagpole-tall':
        ctx.fillStyle = K.iron; ctx.fillRect(x + 7, y + 2, 2, h - 2);
        tornBanner(ctx, x + 9, y + 6, 6, 40, (p.c + p.r) % 2); // narrow pennant: small torn PX1 or poster
        break;
      case 'flagpole-short':
        ctx.fillStyle = K.iron; ctx.fillRect(fl(0, 47), y + 3, 47, 2);
        companyBanner(ctx, fl(14, 18), y + 5, 18, 24);
        break;
      case 'hanging-lantern': // the lamp itself is the 'L' tile in the box's bottom cell (danger light)
        ctx.fillStyle = K.verdigris; ctx.fillRect(x + 5, y + 1, 6, 2); for (let i = 3; i < 16; i += 4) ctx.fillRect(x + 7, y + i, 2, 3);
        break;
      case 'cage':
        ctx.fillStyle = K.iron; ctx.fillRect(x + 7, y + 1, 2, 9);
        for (let i = 0; i < 4; i++) ctx.fillRect(x + 3 + i * 3, y + 10, 1, 20);
        ctx.fillRect(x + 3, y + 10, 10, 1); ctx.fillRect(x + 3, y + 29, 10, 2);
        break;
      case 'grapple-hook':
        ctx.fillStyle = K.iron; for (let i = 2; i < 16; i += 4) ctx.fillRect(x + 7, y + i, 2, 3);
        ctx.fillRect(x + 7, y + 16, 2, 10); ctx.fillRect(x + 3, y + 25, 4, 2); ctx.fillRect(x + 3, y + 21, 2, 4); ctx.fillRect(x + 9, y + 25, 4, 2); ctx.fillRect(x + 11, y + 21, 2, 4);
        break;
      case 'bracket':
        ctx.fillStyle = K.stoneDark; ctx.fillRect(x + 3, y, 10, 4); ctx.fillRect(x + 5, y + 4, 6, 4); ctx.fillRect(x + 7, y + 8, 2, 3);
        break;
      case 'support':
        ctx.fillStyle = K.beamDark; ctx.fillRect(x + 6, y, 4, h); ctx.fillStyle = K.beam; ctx.fillRect(x + 6, y, 1, h);
        break;
      case 'banner-deco':
        ctx.fillStyle = K.iron; ctx.fillRect(x + 1, y, 14, 2);
        if (tornAt(p)) tornBanner(ctx, x + 3, y + 2, 10, h - 6, p.r % 2); // now and then an old torn one
        else companyBanner(ctx, x + 3, y + 2, 10, h - 6 - ((p.c + p.r) % 2) * 8); // Company, two lengths
        break;
      case 'cloth-drape':
        ctx.fillStyle = K.stoneDark; for (let i = 0; i < w; i += 2) ctx.fillRect(x + i, y + 4 + Math.round(8 * Math.sin((i / w) * Math.PI)), 2, 6);
        break;
      case 'vines':
        ctx.fillStyle = K.verdigris; for (let i = 2; i < w; i += 6) ctx.fillRect(x + i, y, 2, 10 + ((i * 7) % 14));
        break;
      case 'pots-crates': case 'misc-details':
        ctx.fillStyle = K.beamDark; ctx.fillRect(x + 2, y + 6, 12, 10); ctx.fillStyle = K.stoneDark; ctx.fillRect(x + 17, y + 9, 9, 7);
        break;
      case 'bird-perch':
        ctx.fillStyle = K.beamDark; ctx.fillRect(x + 7, y + 8, 2, 8); ctx.fillStyle = K.stone; ctx.fillRect(x + 5, y + 4, 6, 4);
        break;
      case 'beam-rope':
        ctx.fillStyle = K.beam; ctx.fillRect(fl(0, 44), y + 4, 44, 5); ctx.fillStyle = K.beamDark; ctx.fillRect(fl(0, 6), y, 6, 48);
        ctx.fillStyle = K.rope; ctx.fillRect(gx - 0.5, gy, 1, 30);
        break;
      case 'chain-ring':
        ctx.fillStyle = K.iron; for (let i = 0; i < 36; i += 4) ctx.fillRect(x + 7, y + i, 2, 3);
        ctx.fillRect(x + 4, y + 38, 8, 1); ctx.fillRect(x + 4, y + 46, 8, 1); ctx.fillRect(x + 4, y + 38, 1, 9); ctx.fillRect(x + 11, y + 38, 1, 9);
        break;
      case 'banner-bracket':
        ctx.fillStyle = K.iron; ctx.fillRect(fl(0, 30), y + 3, 30, 2); ctx.fillRect(fl(0, 3), y, 3, 12);
        companyBanner(ctx, fl(10, 16), y + 5, 16, 24 - (p.r % 2) * 6);
        break;
      case 'small-hook':
        ctx.fillStyle = K.iron; ctx.fillRect(fl(0, 6), y + 7, 6, 2); ctx.fillRect(x + 5, y + 4, 6, 1); ctx.fillRect(x + 5, y + 11, 6, 1); ctx.fillRect(x + 4, y + 5, 1, 6); ctx.fillRect(x + 11, y + 5, 1, 6);
        break;
      case 'gargoyle':
        ctx.fillStyle = K.stoneDark; ctx.fillRect(fl(0, 22), y + 3, 22, 11); ctx.fillStyle = K.stone; ctx.fillRect(fl(18, 12), y + 5, 12, 5);
        break;
      default: ctx.fillStyle = K.stone; ctx.fillRect(x, y, w, h);
    }
  }
}

/** Architecture anchors: a cyan IX0 outline on every grip, IX1 brackets on the chosen one.
 *  Rings (kind 'ring') keep the ring placeholder (drawn by render.js). */
export function drawArchAnchor(ctx, a, cam, T, isTarget) {
  const x = Math.round(a.x * T - cam.x); const y = Math.round(a.y * T - cam.y);
  ctx.fillStyle = K.grip;
  ctx.fillRect(x - 2, y - 3, 5, 1); ctx.fillRect(x - 2, y + 3, 5, 1); ctx.fillRect(x - 3, y - 2, 1, 5); ctx.fillRect(x + 3, y - 2, 1, 5);
  if (isTarget) {
    ctx.strokeStyle = K.target; ctx.lineWidth = 1; ctx.strokeRect(x - 6.5, y - 6.5, 13, 13);
    ctx.fillStyle = K.target; ctx.fillRect(x, y, 1, 1);
  }
}

// ---- set pieces (js/setpiece.js): PLACEHOLDER art until Brook's set-piece sheets (ART-NEEDS) ----
// Whole px, locked palette only. A yankable reads apart from the plain kit gargoyle by its tell:
// a 2 px WK0 gap at the wall join, SL0 cracks in the mortar and across the body (drawn over the
// kit cell too), SL4 chips, FX1 grit, and a short WH2/FX1 glint at the join so it does not
// blend into ordinary kit gargoyles. Hooked or targeted, it shivers.
// A chandelier is a 64 x 48 (4 x 3 tile) fixture, the same box as the small mini-tower crown
// plus its glow: heavy iron arms, a ring of five lamps, hanging from a visible ceiling chain.
// The chain and body swing as a pendulum (sp.theta).
const SPK = Object.freeze({ gap: P.WK0, crack: P.SL0, chip: P.SL4, grit: P.FX1, wax: P.PX3, waxDark: P.PX2, flame: P.LG3, flameCore: P.LG4, wick: P.WK0, shard: P.WH2, glass: P.SL5 });

/** The yank tell on the wall round a gargoyle's mount: WK0 cracks running out of the join into the
 *  mortar, SL4 broken edges; the 2 px open gap with a jog at the join (lit edge); grit trickling. */
function gargoyleTell(ctx, y, fl, t) {
  ctx.fillStyle = SPK.gap;
  ctx.fillRect(fl(0, 2), y - 8, 2, 6); ctx.fillRect(fl(1, 2), y - 3, 2, 4); ctx.fillRect(fl(-3, 3), y - 9, 3, 2); ctx.fillRect(fl(2, 3), y - 1, 3, 2); // up
  ctx.fillRect(fl(1, 2), y + 14, 2, 4); ctx.fillRect(fl(0, 2), y + 17, 2, 5); ctx.fillRect(fl(-3, 4), y + 21, 4, 2); ctx.fillRect(fl(2, 4), y + 16, 4, 2); // down
  ctx.fillRect(fl(3, 3), y + 1, 3, 7); ctx.fillRect(fl(5, 2), y + 7, 2, 5); ctx.fillRect(fl(3, 3), y + 10, 3, 6); // the join, a 2-3 px open gap
  ctx.fillStyle = SPK.chip; ctx.fillRect(fl(-1, 2), y - 8, 2, 4); ctx.fillRect(fl(2, 2), y + 17, 2, 4); ctx.fillRect(fl(-3, 2), y + 20, 2, 2);
  ctx.fillRect(fl(6, 2), y + 3, 2, 5); ctx.fillRect(fl(7, 2), y + 7, 2, 4); ctx.fillRect(fl(6, 2), y + 10, 2, 5);
  if (t !== null) { // grit trickling from the join (none in reduced motion)
    const k = Math.floor(t * 12) % 16;
    if (k < 10) { ctx.fillStyle = SPK.grit; ctx.fillRect(fl(5, 2), y + 16 + k * 2, 2, 2); }
    // a short glint at the cracked join so the tell reads at a glance
    const g = Math.floor(t * 6) % 8;
    if (g < 3) { ctx.fillStyle = P.WH2; ctx.fillRect(fl(4, 2), y + 4, 2, 2); ctx.fillStyle = P.FX1; ctx.fillRect(fl(5, 1), y + 5, 1, 1); }
  }
}

/** Body crack drawn over the kit cell as well as the placeholder, so a kit-blit yankable still reads. */
function gargoyleBodyCrack(ctx, y, fl) {
  ctx.fillStyle = SPK.crack;
  ctx.fillRect(fl(11, 2), y + 4, 2, 3); ctx.fillRect(fl(12, 2), y + 7, 2, 3); ctx.fillRect(fl(11, 2), y + 10, 2, 4);
}

function gargoyleBody(ctx, x, y, fl, t, mounted = true) {
  ctx.fillStyle = K.stoneDark; ctx.fillRect(fl(0, 22), y + 3, 22, 11);
  ctx.fillStyle = K.stone; ctx.fillRect(fl(5, 17), y + 3, 17, 2); ctx.fillRect(fl(18, 12), y + 5, 12, 5);
  ctx.fillStyle = SPK.chip; ctx.fillRect(fl(6, 14), y + 3, 14, 1); ctx.fillRect(fl(20, 9), y + 5, 9, 1); // lit top edges (it stands proud)
  ctx.fillStyle = SPK.gap; ctx.fillRect(fl(27, 2), y + 8, 2, 1); ctx.fillRect(fl(16, 2), y + 6, 2, 2); // the mouth (the spout), an eye
  gargoyleBodyCrack(ctx, y, fl);
  if (mounted) gargoyleTell(ctx, y, fl, t);
}

function gargoyleWreck(ctx, x, y, fl) {
  ctx.fillStyle = K.stoneDark; ctx.fillRect(fl(0, 32), y + 9, 32, 7); ctx.fillRect(fl(2, 12), y + 5, 12, 4);
  ctx.fillStyle = K.stone; ctx.fillRect(fl(12, 12), y + 3, 12, 6); ctx.fillRect(fl(24, 6), y + 8, 6, 4);
  ctx.fillStyle = SPK.chip; ctx.fillRect(fl(12, 12), y + 3, 12, 1); ctx.fillRect(fl(2, 12), y + 5, 12, 1); ctx.fillRect(fl(24, 6), y + 8, 6, 1);
  ctx.fillStyle = SPK.crack; ctx.fillRect(fl(16, 1), y + 4, 1, 5); ctx.fillRect(fl(7, 1), y + 9, 1, 7); ctx.fillRect(fl(22, 1), y + 11, 1, 5); ctx.fillRect(fl(0, 32), y + 15, 32, 1);
  ctx.fillStyle = SPK.gap; ctx.fillRect(fl(13, 2), y + 6, 2, 1); // the snout's mouth, on its side
  ctx.fillStyle = K.stone; ctx.fillRect(fl(30, 2), y + 14, 2, 2); ctx.fillRect(fl(-2, 2), y + 14, 2, 2); // chips past the ends
}

/** A visible ceiling chain (4-5 px iron links with an HA2 edge), along a straight segment. */
function chainRod(ctx, x0, y0, x1, y1) {
  const dx = x1 - x0, dy = y1 - y0, d = Math.hypot(dx, dy) || 1;
  const nx = dx / d, ny = dy / d;
  for (let s = 0; s < d - 1; s += 6) {
    const lx = Math.round(x0 + nx * s) - 2;
    const ly = Math.round(y0 + ny * s);
    ctx.fillStyle = K.iron; ctx.fillRect(lx, ly, 5, 5);
    ctx.fillStyle = K.verdigris; ctx.fillRect(lx + 3, ly + 1, 1, 3);
  }
}
function chainLinks(ctx, x, y0, y1, loose) {
  chainRod(ctx, x, y0, x + (loose ? 1 : 0), y1);
}

function chandelierBody(ctx, x, y, lit, t, tilt = 0) {
  // 64 x 48 placeholder, filled like the small mini-tower crown: a central pole and finial,
  // two spreader arms, five hanging lamps (3 upper, 2 lower). Locked palette only.
  const cx = x + 32;
  ctx.fillStyle = K.iron;
  ctx.fillRect(cx - 3, y + 2, 6, 3); ctx.fillRect(cx - 4, y + 5, 8, 2); // the top ring (the grip)
  ctx.fillRect(cx - 2, y + 7, 4, 16); // the stem
  ctx.fillRect(x + 4, y + 16 + tilt, 56, 4); // the upper arm, 56 px — as wide as the crown
  ctx.fillRect(x + 12, y + 28, 40, 3); // the lower arm
  ctx.fillRect(x + 2, y + 12 + tilt, 4, 8); ctx.fillRect(x + 58, y + 12, 4, 8); // curled ends
  ctx.fillRect(x + 12, y + 26, 3, 5); ctx.fillRect(x + 49, y + 26, 3, 5);
  ctx.fillStyle = K.verdigris;
  ctx.fillRect(cx - 3, y + 22, 6, 4); ctx.fillRect(cx - 2, y + 26, 4, 3); // the finial
  ctx.fillRect(x + 6, y + 17 + tilt, 8, 2); ctx.fillRect(x + 50, y + 17, 8, 2); // arm stays
  // five lamps, crown-like: [offsetX, offsetY from box top]
  const lamps = [[8, 14 + tilt], [32, 10], [56, 14], [18, 30], [46, 30]];
  for (const [cxp, cy0] of lamps) {
    const px = x + cxp; const cy = y + cy0;
    ctx.fillStyle = K.iron; ctx.fillRect(px - 5, cy, 10, 2); ctx.fillRect(px - 4, cy + 2, 8, 3); // shade
    ctx.fillRect(px - 1, cy + 5, 2, 3); // hanger
    ctx.fillStyle = lit ? SPK.flameCore : SPK.waxDark;
    ctx.fillRect(px - 3, cy + 7, 6, 6); // the globe
    if (lit) {
      const pulse = t === null ? 0 : (Math.floor(t * 9 + cxp) % 3 ? 0 : 1);
      ctx.fillStyle = SPK.flame; ctx.fillRect(px - 2, cy + 8 - pulse, 4, 4 + pulse);
      ctx.fillStyle = SPK.flameCore; ctx.fillRect(px - 1, cy + 9, 2, 2);
    } else {
      ctx.fillStyle = SPK.wick; ctx.fillRect(px - 1, cy + 9, 2, 2);
    }
  }
  if (lit && t !== null) {
    const g = Math.floor(t * 5) % 10;
    if (g < 3) { ctx.fillStyle = P.WH2; ctx.fillRect(x + 31, y + 12, 2, 2); ctx.fillRect(x + 55, y + 16, 2, 2); }
  }
}

function chandelierWreck(ctx, x, y) {
  const b = y + 47; // floor line of the 48 px box
  ctx.fillStyle = K.iron;
  ctx.fillRect(x + 2, b - 3, 26, 3); ctx.fillRect(x + 26, b - 6, 3, 4); ctx.fillRect(x + 28, b - 8, 10, 3); ctx.fillRect(x + 36, b - 4, 24, 3); // the arm, bent
  ctx.fillRect(x + 1, b - 7, 4, 6); ctx.fillRect(x + 58, b - 8, 4, 6);
  ctx.fillRect(x + 38, b - 14, 8, 2); ctx.fillRect(x + 38, b - 8, 8, 2); ctx.fillRect(x + 38, b - 14, 2, 8); ctx.fillRect(x + 44, b - 14, 2, 8); // the ring, rolled off
  ctx.fillStyle = K.verdigris; ctx.fillRect(x + 30, b - 10, 6, 3);
  ctx.fillStyle = SPK.wax; ctx.fillRect(x + 8, b - 2, 6, 2); ctx.fillRect(x + 18, b - 6, 3, 5); ctx.fillRect(x + 50, b - 2, 6, 2); ctx.fillRect(x - 4, b, 4, 2);
  ctx.fillStyle = SPK.shard; for (const [dx, dy] of [[14, -2], [22, 0], [34, -2], [42, 0], [60, 0], [-6, 0], [54, -3]]) ctx.fillRect(x + dx, b + dy, 2, 2);
  ctx.fillStyle = SPK.glass; for (const [dx, dy] of [[11, 0], [30, 0], [58, -1], [-3, -1]]) ctx.fillRect(x + dx, b + dy, 2, 1);
}

/** Docks: two crates in a rope sling (32 x 32). A strap frays where the grip is: the tell. */
function cargoBody(ctx, x, y, intact, t) {
  const crate = (cx, cy, w, h) => {
    ctx.fillStyle = P.TB1; ctx.fillRect(cx, cy, w, h);
    ctx.fillStyle = P.TB2; ctx.fillRect(cx + 1, cy + 1, w - 2, h - 2);
    ctx.fillStyle = P.TB3; ctx.fillRect(cx + 1, cy + 1, w - 2, 1); for (let k = 5; k < h - 1; k += 5) ctx.fillRect(cx + 2, cy + k, w - 4, 1);
    ctx.fillStyle = P.TB0; ctx.fillRect(cx + 3, cy + 1, 1, h - 2); ctx.fillRect(cx + w - 4, cy + 1, 1, h - 2);
  };
  crate(x + 2, y + 17, 28, 15); crate(x + 6, y + 8, 19, 9);
  ctx.fillStyle = K.iron; ctx.fillRect(x + 13, y + 2, 6, 2); ctx.fillRect(x + 13, y + 2, 1, 4); ctx.fillRect(x + 18, y + 2, 1, 4); // the hook ring
  ctx.fillStyle = P.PX3; // the sling
  for (let i = 0; i < 12; i++) { ctx.fillRect(x + 15 - i, y + 5 + i, 1, 1); ctx.fillRect(x + 16 + i, y + 5 + i, 1, 1); }
  ctx.fillRect(x + 4, y + 17, 1, 15); ctx.fillRect(x + 27, y + 17, 1, 15);
  if (!intact) return;
  ctx.fillStyle = P.UI4; ctx.fillRect(x + 20, y + 8, 2, 1); ctx.fillRect(x + 22, y + 11, 2, 1); ctx.fillRect(x + 19, y + 7, 1, 1); // the fray
  if (t !== null && Math.floor(t * 1.5) % 4 === 0) ctx.fillRect(x + 24, y + 13, 1, 2);
}
function cargoWreck(ctx, x, y) {
  const b = y + 31;
  ctx.fillStyle = P.TB1; ctx.fillRect(x - 3, b - 3, 38, 4); ctx.fillRect(x + 4, b - 9, 15, 7);
  ctx.fillStyle = P.TB2; ctx.fillRect(x + 5, b - 8, 13, 5); ctx.fillRect(x + 21, b - 6, 9, 3); ctx.fillRect(x - 1, b - 2, 10, 2);
  ctx.fillStyle = P.TB3; ctx.fillRect(x + 5, b - 8, 13, 1); ctx.fillRect(x + 21, b - 6, 9, 1); ctx.fillRect(x + 14, b - 2, 18, 1);
  ctx.fillStyle = P.PX3; ctx.fillRect(x + 10, b - 10, 1, 8); ctx.fillRect(x + 24, b - 1, 12, 1); // the rope, slack
}
/** Docks: the old copper fog bell (32 x 32) under its yoke. */
function bellBody(ctx, x, y, intact, t) {
  ctx.fillStyle = K.iron; ctx.fillRect(x + 9, y + 1, 14, 3); ctx.fillRect(x + 13, y, 6, 6);
  const rows = [[11, 10], [9, 14], [8, 16], [7, 18], [7, 18], [6, 20], [6, 20], [5, 22], [4, 24], [2, 28]];
  rows.forEach(([a, w], i) => {
    const yy = y + 6 + i * 2 + (i > 8 ? 1 : 0); const h = i === 8 ? 3 : i === 9 ? 3 : 2;
    ctx.fillStyle = P.HA1; ctx.fillRect(x + a, yy, w, h);
    ctx.fillStyle = P.HA2; ctx.fillRect(x + a + 2, yy, Math.max(2, Math.round(w * 0.4)), h);
    ctx.fillStyle = P.HA3; ctx.fillRect(x + a + 3, yy, 2, h);
  });
  ctx.fillStyle = K.iron; ctx.fillRect(x + 2, y + 27, 28, 1); ctx.fillRect(x + 14, y + 28, 4, 3); // the lip, the clapper
  if (!intact) return;
  ctx.fillStyle = SPK.gap; ctx.fillRect(x + 20, y, 1, 3); ctx.fillRect(x + 21, y + 2, 1, 2); // the yoke is cracked
  if (t !== null && Math.floor(t * 1.2) % 5 === 0) { ctx.fillStyle = P.HA3; ctx.fillRect(x + 10, y + 12, 1, 3); }
}
function bellWreck(ctx, x, y) {
  const b = y + 31;
  ctx.fillStyle = P.HA1; ctx.fillRect(x + 2, b - 13, 18, 13); ctx.fillRect(x + 20, b - 17, 5, 17); ctx.fillRect(x - 1, b - 9, 4, 6);
  ctx.fillStyle = P.HA2; ctx.fillRect(x + 4, b - 12, 15, 4); ctx.fillRect(x + 21, b - 15, 2, 11);
  ctx.fillStyle = P.HA3; ctx.fillRect(x + 6, b - 11, 11, 1);
  ctx.fillStyle = K.iron; ctx.fillRect(x + 25, b - 14, 1, 11); ctx.fillRect(x + 24, b - 5, 8, 3); ctx.fillRect(x - 3, b, 36, 1);
}
const HANGERS = { chandelier: { body: (ctx, x, y, on, t) => chandelierBody(ctx, x, y, on, t, on ? 0 : 2), wreck: chandelierWreck }, cargo: { body: cargoBody, wreck: cargoWreck }, fogbell: { body: bellBody, wreck: bellWreck } };

/** Set pieces: intact (with the tell), falling, or the wreck. opts.time (s), opts.reduced, opts.hot:
 *  the anchor hooked or targeted (it shivers), opts.kit: Brook's kit atlas (a gargoyle then blits the
 *  kit's own 'gargoyle' cell, so it matches the room's other gargoyles, with the tell drawn over it).
 *  Called after the kit props (layer c). */
export function drawSetpieces(ctx, level, cam, T, opts = {}) {
  const t = opts.reduced ? null : (opts.time ?? 0);
  for (const sp of level.setpieces || []) {
    if (sp.state === 'gone') continue;
    const hot = sp.state === 'intact' && opts.hot && opts.hot === sp.anchor;
    const jig = hot && t !== null ? (Math.floor(t * 24) % 2 ? 1 : -1) : 0;
    const x0 = Math.round(sp.x * T - cam.x); const x = x0 + jig; const y = Math.round(sp.y * T - cam.y);
    const typ = SETPIECE_TYPES[sp.type];
    if (opts.doorsOpen !== undefined && sp.state === 'intact' && typ && boxCovered(level, sp.x, sp.y, typ.w, typ.h, opts.doorsOpen)) continue; // wholly behind tiles
    const w = (typ ? typ.w : 2) * T;
    const fl = (px, pw) => (sp.flip ? x + w - px - pw : x + px);
    if (sp.type === 'gargoyle') {
      const cell = opts.kit && opts.kit.cells && opts.kit.cells.gargoyle;
      if (sp.state === 'landed') gargoyleWreck(ctx, x, y, fl);
      else if (cell) {
        blitCell(ctx, cell, x, y, sp.flip);
        if (sp.state === 'intact') { gargoyleBodyCrack(ctx, y, fl); gargoyleTell(ctx, y, fl, t); }
      } else gargoyleBody(ctx, x, y, fl, sp.state === 'intact' ? t : null, sp.state === 'intact');
    } else if (HANGERS[sp.type]) {
      const art = HANGERS[sp.type];
      const gx = typ.grip[0] * T; const gy = typ.grip[1] * T;
      const gripX = sp.anchor ? Math.round(sp.anchor.x * T - cam.x) : x + gx;
      const gripY = sp.anchor ? Math.round(sp.anchor.y * T - cam.y) : y + gy;
      const topX = sp.pivot ? Math.round(sp.pivot.x * T - cam.x) : gripX;
      const topY = Math.round((sp.chainTop ?? 0) * T - cam.y);
      if (sp.state === 'intact') {
        chainRod(ctx, topX, topY, gripX, gripY);
        ctx.save();
        if (sp.theta) { ctx.translate(gripX, gripY); ctx.rotate(sp.theta); ctx.translate(-gripX, -gripY); }
        art.body(ctx, x, y, true, t);
        ctx.restore();
        continue;
      }
      chainRod(ctx, topX, topY, topX, topY + 10); // the snapped end still hangs up there
      if (sp.state === 'falling') { chainRod(ctx, x + w / 2, y - 8, x + w / 2, y + 2); art.body(ctx, x, y, false, t); }
      else art.wreck(ctx, x, y);
    }
  }
}

/** Does this tile's art paint over its whole cell? render.js draws '#', 's', 'b' and a closed 'D' as
 *  full 16 px tiles. Wood and grating leave most of the cell open; rubble 'r' paints no tile. */
const coversCell = (ch, doorsOpen) => ch === '#' || ch === 's' || ch === 'b' || (ch === 'D' && !doorsOpen);

/** Is a box (tiles) wholly behind painted tiles, so nothing of it shows on screen? Tiles are the only
 *  thing that can hide a sprite here: the camera looks straight at one tile plane, the facade is drawn
 *  behind the playfield, and the darkness and fog are drawn before items and set pieces, so neither
 *  ever paints over one. Any open cell means part of it shows. render.js and drawSetpieces skip a
 *  Glimmer / set piece by this same test, so only one of the art and its Glimmer Sight cue ever draws.
 *  Centre cell first: a visible object costs one lookup. */
export function boxCovered(level, x, y, w, h, doorsOpen = false) {
  if (!coversCell(tileAt(level, Math.floor(x + w / 2), Math.floor(y + h / 2)), doorsOpen)) return false;
  const c0 = Math.floor(x + 1e-6); const c1 = Math.floor(x + w - 1e-6);
  const r0 = Math.floor(y + 1e-6); const r1 = Math.floor(y + h - 1e-6);
  for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) if (!coversCell(tileAt(level, c, r), doorsOpen)) return false;
  return true;
}

/** The banner over a hidden Glimmer (item.cover, kit/dress.js): 1x3 tiles centred on its cell, the
 *  kit's own banner (its rows 3-40 are solid 12 px, so no crystal pixel shows) or the placeholder.
 *  Drawn in the item's place, behind guards and Wren; it goes when the Glimmer is taken. */
export function drawGlimmerCover(ctx, it, cam, T, kit = null) {
  const x = Math.round((it.x - 0.5) * T - cam.x); const y = Math.round((it.y - 1.5) * T - cam.y);
  const cell = kit && kit.cells && kit.cells['banner-deco'];
  if (cell) blitCell(ctx, cell, x, y); else companyBanner(ctx, x + 2, y + 1, T - 4, 3 * T - 6);
}

const coverCache = new WeakMap(); // level -> Map(cue id -> record); a room reset is a new level, so a new map
/** boxCovered for a cue, kept until its box, its centre tile or doorsOpen changes (1 lookup a frame). */
function cueCovered(c, level, doorsOpen) {
  let byId = coverCache.get(level);
  if (!byId) { byId = new Map(); coverCache.set(level, byId); }
  let k = byId.get(c.id);
  if (!k) { k = { x: NaN, y: NaN, ch: '', doors: false, hidden: false }; byId.set(c.id, k); }
  const b = c.box;
  const ch = tileAt(level, Math.floor(b.x + b.w / 2), Math.floor(b.y + b.h / 2));
  if (k.x !== b.x || k.y !== b.y || k.ch !== ch || k.doors !== doorsOpen) {
    k.x = b.x; k.y = b.y; k.ch = ch; k.doors = doorsOpen;
    k.hidden = boxCovered(level, b.x, b.y, b.w, b.h, doorsOpen);
  }
  return k.hidden;
}

/** Draw this cue now? (STYLE-GUIDE sec 4 (3) "Occluded only".) On screen, and hidden there by tiles.
 *  Decided per drawn frame, so a cue is gone the frame its object shows. The sim's list (w.glimmer)
 *  is untouched. Without opts.level (the art tests) every cue draws. */
function cueShown(c, cam, T, opts) {
  if (!opts.level) return true;
  const b = c.box; const x = b.x * T - cam.x; const y = b.y * T - cam.y;
  if (x + b.w * T <= 0 || x >= opts.viewW || y + b.h * T <= opts.viewTop || y >= opts.viewH) return false;
  return c.cover || cueCovered(c, opts.level, !!opts.doorsOpen);
}

/** Glimmer Sight, yankable half (STYLE-GUIDE v3.3.1 section 4 (3)): for each cue (setpiece.js
 *  sightCues) a 1 px LG2 dashed outline (2 on, 2 off) on the art box inset 1 px, no fill, and a
 *  3x3 LG3 pip at the grip. Pulse 2.0 s, outline alpha 40%..85%; reduced motion: mid alpha.
 *  opts.level (with doorsOpen, viewW, viewH, viewTop): only cues hidden on screen draw (cueShown).
 *  The cap (opts.max, default MINI_TOWER.glimmerMax 8) counts only cues that draw, so a visible
 *  object never takes a slot; cues come nearest first. Returns how many drew. */
export function drawGlimmerSight(ctx, cues, cam, T, opts = {}) {
  if (!cues || !cues.length) return 0;
  if (opts.sheet && opts.sheet.img) return drawGlimmerSightArt(ctx, cues, cam, T, opts.sheet, opts);
  const a = opts.reduced ? 0.62 : 0.625 + 0.225 * Math.sin((2 * Math.PI * (opts.time ?? 0)) / 2.0);
  const max = opts.max ?? MINI_TOWER.glimmerMax;
  let n = 0;
  for (const c of cues) {
    if (n >= max) break;
    if (!cueShown(c, cam, T, opts)) continue;
    n++;
    if (c.kind === 'glimmer') { // r5: a Glimmer's through-wall cue: a dashed LG2 diamond (2 on, 2 off) with an LG3 glint
      const cx = Math.round(c.pip.x * T - cam.x); const cy = Math.round(c.pip.y * T - cam.y);
      ctx.globalAlpha = a; ctx.fillStyle = P.LG2;
      for (let i = 0; i < 7; i++) {
        if (i % 4 >= 2) continue;
        for (const [sx, sy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) ctx.fillRect(cx + sx * i, cy + sy * (7 - i), 1, 1);
      }
      ctx.globalAlpha = 1; ctx.fillStyle = P.LG3; ctx.fillRect(cx, cy, 1, 1);
      continue;
    }
    const x0 = Math.round(c.box.x * T - cam.x) + 1; const y0 = Math.round(c.box.y * T - cam.y) + 1;
    const w = c.box.w * T - 2; const h = c.box.h * T - 2;
    ctx.globalAlpha = a; ctx.fillStyle = P.LG2;
    for (let i = 0; i < w; i += 4) { const n = Math.min(2, w - i); ctx.fillRect(x0 + i, y0, n, 1); ctx.fillRect(x0 + i, y0 + h - 1, n, 1); }
    for (let i = 0; i < h; i += 4) { const n = Math.min(2, h - i); ctx.fillRect(x0, y0 + i, 1, n); ctx.fillRect(x0 + w - 1, y0 + i, 1, n); }
    ctx.globalAlpha = 1; ctx.fillStyle = P.LG3;
    ctx.fillRect(Math.round(c.pip.x * T - cam.x) - 1, Math.round(c.pip.y * T - cam.y) - 1, 3, 3);
  }
  ctx.globalAlpha = 1;
  return n;
}

/** Glimmer Sight pulse (STYLE-GUIDE v3.3.1 sec 4 (3); fx-glimmer-sight sidecar `engine`): one
 *  soft 2.0 s sine, outline alpha 40%..85%, fill 15%..30%. Reduced motion: both at mid, no sine. */
export const GLIMMER_SIGHT_LOOK = Object.freeze({ period: 2.0, outline: [0.4, 0.85], fill: [0.15, 0.3] });
export function glimmerSightAlpha(time = 0, reduced = false) {
  const L = GLIMMER_SIGHT_LOOK;
  const s = reduced ? 0 : Math.sin((2 * Math.PI * time) / L.period);
  const at = (r) => (r[0] + r[1]) / 2 + ((r[1] - r[0]) / 2) * s;
  return { outline: at(L.outline), fill: at(L.fill) };
}

/** Glimmer Sight from Brook's `fx-glimmer-sight` strip (16x16 cells, pivot 8,8).
 *  Glimmer: cell 2 (LG1 diamond fill, additive, fill alpha) under cell 0 (LG2 dashed diamond,
 *  alpha over, outline alpha), then cell 0's LG3 glint (anchors.glimmerGlint) at full alpha.
 *  Yankable: cell 1 is a template, so it is never scaled: the 1 px LG2 dashes (sidecar `dash`,
 *  2 on / 2 off) are laid along the box inset 1 px from one LG2 pixel of the cell's own edge,
 *  no fill, and the cell's 3x3 LG3 pip (anchors.yankPip) is blitted at the grip at full alpha. */
function drawGlimmerSightArt(ctx, cues, cam, T, sheet, opts) {
  const a = glimmerSightAlpha(opts.time ?? 0, !!opts.reduced);
  const fw = sheet.frameW || 16; const fh = sheet.frameH || 16; const pv = sheet.pivot || [8, 8];
  const cell = (i) => ({ sx: i * fw, sy: 0 });
  const glint = (sheet.anchors && sheet.anchors.glimmerGlint) || [8, 7];
  const pip = (sheet.anchors && sheet.anchors.yankPip) || [8, 8];
  const [on, off] = sheet.dash || [2, 2]; const period = on + off;
  const im = sheet.img;
  const max = opts.max ?? MINI_TOWER.glimmerMax;
  let n = 0;
  for (const c of cues) {
    if (n >= max) break;
    if (!cueShown(c, cam, T, opts)) continue;
    n++;
    const px = Math.round(c.pip.x * T - cam.x); const py = Math.round(c.pip.y * T - cam.y);
    if (c.kind === 'glimmer') {
      const x = px - pv[0]; const y = py - pv[1];
      const fill = cell(2); const line = cell(0);
      ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = a.fill;
      ctx.drawImage(im, fill.sx, fill.sy, fw, fh, x, y, fw, fh);
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = a.outline;
      ctx.drawImage(im, line.sx, line.sy, fw, fh, x, y, fw, fh);
      ctx.globalAlpha = 1;
      ctx.drawImage(im, line.sx + glint[0], line.sy + glint[1], 1, 1, x + glint[0], y + glint[1], 1, 1);
      continue;
    }
    const t = cell(1);
    const x0 = Math.round(c.box.x * T - cam.x) + 1; const y0 = Math.round(c.box.y * T - cam.y) + 1;
    const w = Math.round(c.box.w * T) - 2; const h = Math.round(c.box.h * T) - 2;
    const dash = (dx, dy, dw, dh) => ctx.drawImage(im, t.sx + 1, t.sy + 1, 1, 1, dx, dy, dw, dh); // the template's top-left dash pixel (LG2)
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = a.outline;
    for (let i = 0; i < w; i += period) { const n = Math.min(on, w - i); dash(x0 + i, y0, n, 1); dash(x0 + i, y0 + h - 1, n, 1); }
    for (let i = 0; i < h; i += period) { const n = Math.min(on, h - i); dash(x0, y0 + i, 1, n); dash(x0 + w - 1, y0 + i, 1, n); }
    ctx.globalAlpha = 1;
    ctx.drawImage(im, t.sx + pip[0] - 1, t.sy + pip[1] - 1, 3, 3, px - 1, py - 1, 3, 3);
  }
  ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  return n;
}

/** Knocked out (or dazed by a stun): three specks circling over his head (UI4 / SL5). t null: still. */
export function drawDazed(ctx, x, y, t) {
  const k = t === null ? 0 : t * 5;
  for (let i = 0; i < 3; i++) {
    const a = k + (i * 2 * Math.PI) / 3;
    ctx.fillStyle = i % 2 ? P.SL5 : P.UI4;
    ctx.fillRect(Math.round(x + Math.cos(a) * 7) - 1, Math.round(y + Math.sin(a) * 2) - 1, 2, 2);
  }
}
