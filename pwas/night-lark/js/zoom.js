// Dynamic camera zoom (feel fix 1, Superdooperman 6:01 PM; nearest ease Nov 12): the visible
// area widens with speed and the swing chain, Dead Cells style, and comes back in when she
// slows, the chain breaks, or a guard is near / alert. The art stays 1 art px per logical px;
// only how many logical px fit on the screen changes. Render only: the sim never reads any of
// this. All numbers are ZOOM in config.js.
//
// Resting states are only whole-number device scales (e.g. 1920x1080: 4x = 480x270 at rest,
// 3x = 640x360 zoomed out). Targets still use the existing speed / chain triggers, holdOut
// hysteresis, and guard-near pull-in. The drawn zoom eases between those steps with a
// nearest-neighbor blit (non-integer scale only while moving), then settles exactly on the
// rest scale. Never wider than ZOOM.min, and imageSmoothing stays off.
import { ZOOM, BASE_W, BASE_H, TILE_PX, HUD_H, setViewSize, VIEW_W, VIEW_H } from './config.js';
import { integerScale } from './canvas.js';

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const state = new WeakMap();
let last = null; // the zoom state drawn most recently

/** The eased camera look-ahead (logical px, + = right), or null when the zoom never ran. */
export function lookOf(world) { const s = world && state.get(world); return s ? s.look : null; }
export function zoomOf(world) { const s = world && state.get(world); return s ? s.zoom : 1; }
export function zoomInfo(world) { const s = world && state.get(world); return s ? { ...s } : null; }

/** A guard within ZOOM.guardNear tiles, an alert, or a filling meter pulls the view back in. */
export function guardPull(w, cfg = ZOOM) {
  if (w.alert || w.meter > 0 || w.phase === 'caught') return true;
  for (const g of (w.level && w.level.guards) || []) {
    if (g.state === 'tied' || g.state === 'down') continue;
    const dx = g.x - w.x; const dy = (g.floorY ?? g.y ?? w.y) - w.y;
    if (dx * dx + dy * dy <= cfg.guardNear * cfg.guardNear) return true;
  }
  return false;
}

/** Wanted zoom from the smoothed speed and the chain: 1 (calm) .. cfg.min (widest). */
export function zoomTarget(speed, chain, cfg = ZOOM) {
  const k = Math.max(clamp01((speed - cfg.speedFrom) / (cfg.speedFull - cfg.speedFrom)), clamp01((chain || 0) / cfg.chainFull));
  return 1 - (1 - cfg.min) * k;
}

/** Tightest zoom-out (smallest zoom number is widest) that still keeps the logical view from
 *  growing past the room on both axes at once. 0 when the room size is unknown (stub worlds,
 *  and rooms that still have more to show on at least one axis), so ZOOM.min still applies.
 *  A one-screen room (30x16) returns 1: the view already fills it, and zooming out would leave
 *  the room floating in empty sky. A tall 30-col shaft still zooms out (more height to show;
 *  the short axis is padded with the skyline). A room larger on both axes is clamped to the
 *  zoom that first covers it. */
export function roomZoomFloor(world, view = null, cfg = ZOOM) {
  const cols = world?.level?.cols;
  const rows = world?.level?.rows;
  if (!cols || !rows) return 0;
  const roomW = cols * TILE_PX;
  const roomH = rows * TILE_PX + HUD_H;
  let zW;
  let zH;
  if (view && view.base && view.devW && view.devH) {
    zW = view.devW / (view.base * roomW);
    zH = view.devH / (view.base * roomH);
  } else {
    zW = BASE_W / roomW;
    zH = BASE_H / roomH;
  }
  const fitsW = zW >= 1 - 1e-9;
  const fitsH = zH >= 1 - 1e-9;
  if (fitsW && fitsH) return 1;
  // Both axes still have more room to show: stop at the first one that fills.
  if (!fitsW && !fitsH) return Math.min(1, Math.max(zW, zH));
  // Only one axis has more to show: zoom out until that axis is covered (the already-fitting
  // axis will be padded with the skyline, whose apparent scale no longer shrinks).
  return Math.min(1, fitsW ? zH : zW);
}

/** The next whole-number screen scale at or inside (narrower than) `floor`. */
export function wholeTargetInward(floor, base) {
  if (!base || floor >= 1) return 1;
  const k = Math.min(base, Math.max(1, Math.ceil(base * floor - 1e-9)));
  return k / base;
}

/** Whole-number device scales this screen can rest and zoom out to, never wider than cfg.min.
 *  base 4 (1920x1080) -> 4 and 3 (zoom 1 and 0.75). base 5 -> 5 and 4 (zoom 1 and 0.8).
 *  base 2 or 3: the next integer scale down would be wider than 0.75, so only rest is allowed. */
export function integerZoomScales(base, cfg = ZOOM) {
  const b = Math.max(1, base | 0);
  const kMin = Math.min(b, Math.max(1, Math.ceil(b * cfg.min - 1e-9)));
  const out = [];
  for (let k = b; k >= kMin; k--) out.push(k);
  return out;
}

/** The nearest allowed whole-scale zoom at or inside (narrower than / equal to) `want`.
 *  Ties go wider. Never below 1x, and never wider than cfg.min. No base: the free target. */
export function wholeTarget(want, base, cfg = ZOOM) {
  if (!base || want >= 1) return want;
  const kMin = Math.min(base, Math.max(1, Math.ceil(base * cfg.min - 1e-9)));
  const k = Math.max(kMin, Math.ceil(base * want - 0.5));
  return Math.min(1, k / base);
}

/** One drawn frame (dt = real seconds since the last one). Returns the zoom.
 *  view: { base } from the presenter (whole-scale targets); omitted = free targets. */
export function stepZoom(w, dt, cfg = ZOOM, view = null) {
  if (!w) return 1;
  let s = state.get(w);
  if (!s) { // a new room carries the zoom over from the last one (no snap at a doorway)
    s = { zoom: last ? last.zoom : 1, speed: last ? last.speed : 0, target: last ? last.target : 1, hold: 0, look: (w.face || 1) * cfg.lookAhead * 0.4, guard: false };
    state.set(w, s);
  }
  last = s;
  dt = Math.max(0, Math.min(0.1, dt));
  // On a line her whole speed counts. Off it only the run (|vx|) does, plus a fall faster than
  // fallFrom: a plain jump's rise and landing never zoom the view out (feel fix 2, Chopper).
  const fall = (w.vy || 0) > cfg.fallFrom ? Math.min(w.vy, cfg.speedFull) : 0;
  const v = w.anchor ? Math.hypot(w.vx || 0, w.vy || 0) : Math.max(Math.abs(w.vx || 0), fall);
  s.speed += (v - s.speed) * (1 - Math.exp(-dt / (v > s.speed ? (cfg.speedRise ?? cfg.speedSmooth) : cfg.speedSmooth)));
  const guard = guardPull(w, cfg);
  s.guard = guard;
  let want = cfg.enabled ? zoomTarget(s.speed, w.chain, cfg) : 1;
  if (guard) want = 1;
  const roomFloor = roomZoomFloor(w, view, cfg);
  want = Math.max(want, roomFloor);
  if (cfg.wholeScale && view && view.base) {
    const snapped = wholeTarget(want, view.base);
    // A whole scale that is wider than the room is refused; keep the unsnapped (already
    // room-clamped) target rather than jumping all the way back to rest.
    want = (roomFloor > 0 && snapped < roomFloor - 1e-9) ? want : snapped;
  }
  // hysteresis: a wider target is taken at once and held holdOut s after the trigger drops
  if (want <= s.target || guard) { if (want < s.target) s.hold = cfg.holdOut; s.target = want; if (guard) s.hold = 0; }
  else if (s.hold > 0) s.hold = Math.max(0, s.hold - dt);
  else s.target = want;
  const time = s.target < s.zoom ? cfg.outTime : (guard ? cfg.guardInTime : cfg.inTime);
  // exponential ease, ~95% of the way in `time` seconds; then snap exactly to the rest target
  s.zoom += (s.target - s.zoom) * (1 - Math.exp(-3 * dt / time));
  if (Math.abs(s.zoom - s.target) < 1e-3) s.zoom = s.target;
  // look-ahead: eased toward the direction of travel (facing when slow), never a snap on a turn
  const vx = w.vx || 0;
  const dir = Math.abs(vx) > 1 ? Math.sign(vx) : (w.face || 1);
  const lookWant = dir * cfg.lookAhead * Math.max(0.4, clamp01(Math.abs(vx) / cfg.lookFull));
  s.look += (lookWant - s.look) * (1 - Math.exp(-3 * dt / cfg.lookTime));
  return s.zoom;
}

/** Forget a world's zoom and the carried last-room zoom (tests, and a calm start). */
export function resetZoom(w) { if (w) state.delete(w); last = null; }

/** View size and device scale for a zoom on a dev-px screen whose whole-number base scale is
 *  `base` (canvas.js fill rule). At a rest target the scale is exactly a whole number. While
 *  easing, the scale may be fractional (clamped between the allowed rest steps, never wider
 *  than cfg.min), chosen so the view is a whole number of logical rows. */
export function zoomView(devW, devH, base, zoom, cfg = ZOOM) {
  const steps = integerZoomScales(base, cfg);
  const sMax = steps[0];
  const sMin = steps[steps.length - 1];
  const want = Math.max(sMin, Math.min(sMax, base * zoom));
  // settle exactly on a rest scale when we are on (or a hair off) one
  for (const k of steps) {
    if (Math.abs(want - k) <= 1e-3) {
      const s = k;
      const vw = Math.max(BASE_W, Math.ceil(devW / s));
      const vh = Math.max(BASE_H, Math.ceil(devH / s));
      return { s, vw, vh };
    }
  }
  const vh = Math.max(BASE_H, Math.round(devH / want));
  let s = devH / vh;
  if (s < sMin - 1e-12) s = sMin;
  if (s > sMax + 1e-12) s = sMax;
  const vw = Math.max(BASE_W, Math.ceil(devW / s));
  return { s, vw, vh: Math.max(BASE_H, Math.ceil(devH / s)) };
}

/** The integer-scale presenter. frame(zoom, draw) sets the live view size, calls draw(ctx) in
 *  logical px, and puts the result on screen. */
export function createPresenter(canvas, win = window, { mode = ZOOM.render, doc = win.document } = {}) {
  const ctx = canvas.getContext('2d');
  const bb = doc.createElement('canvas'); const bctx = bb.getContext('2d');
  const st = { dpr: 1, devW: BASE_W, devH: BASE_H, base: 1, s: 1, vw: BASE_W, vh: BASE_H, cssW: BASE_W, cssH: BASE_H, mode };
  function resize() {
    st.dpr = win.devicePixelRatio || 1;
    st.cssW = win.innerWidth; st.cssH = win.innerHeight;
    st.devW = Math.round(st.cssW * st.dpr); st.devH = Math.round(st.cssH * st.dpr);
    st.base = integerScale(st.cssW, st.cssH, st.dpr, BASE_W, BASE_H);
    st.layout = '';
    view(1);
  }
  // At a whole-number rest scale the canvas is the logical view itself, CSS-scaled and centred
  // exactly like canvas.js fillBox, drawn straight in: pixel-exact, no blit. While easing, the
  // canvas is device-pixel sized and the logical view is nearest-blitted (never smooth).
  function layout(whole) {
    const want = whole ? `L${st.vw}x${st.vh}@${st.s}` : `D${st.devW}x${st.devH}`;
    if (st.layout === want) return;
    st.layout = want;
    const cw = whole ? st.vw : st.devW; const ch = whole ? st.vh : st.devH;
    if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
    ctx.imageSmoothingEnabled = false;
    const w = whole ? (st.vw * st.s) / st.dpr : st.devW / st.dpr;
    const h = whole ? (st.vh * st.s) / st.dpr : st.devH / st.dpr;
    Object.assign(canvas.style, { width: `${w}px`, height: `${h}px`, left: `${Math.floor((st.cssW - w) / 2)}px`, top: `${Math.floor((st.cssH - h) / 2)}px` });
  }
  function view(zoom) {
    const z = zoomView(st.devW, st.devH, st.base, zoom);
    st.s = z.s; st.vw = Math.max(BASE_W, z.vw); st.vh = Math.max(BASE_H, z.vh);
    st.whole = Number.isInteger(st.s);
    if (st.whole) st.vh = Math.max(BASE_H, Math.ceil(st.devH / st.s)); // fillBox rule: cover, never short
    layout(st.whole);
    setViewSize(st.vw, st.vh);
    canvas.dataset.scale = String(+st.s.toFixed(4));
    canvas.dataset.view = `${VIEW_W}x${VIEW_H}`;
    canvas.dataset.zoom = String(+zoom.toFixed(3));
    return st;
  }
  function grow(c, w, h) { if (c.width < w || c.height < h) { c.width = Math.max(c.width, w); c.height = Math.max(c.height, h); } }
  function frame(zoom, draw) {
    view(zoom);
    const { s, vw, vh } = st;
    ctx.imageSmoothingEnabled = false;
    if (st.whole) { // rest: logical canvas, CSS-scaled, pixel-exact
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      draw(ctx);
      return st;
    }
    // mid-ease: nearest only (never imageSmoothing)
    if (st.mode === 'direct') {
      ctx.setTransform(s, 0, 0, s, 0, 0); ctx.imageSmoothingEnabled = false;
      draw(ctx);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      return st;
    }
    grow(bb, vw, vh);
    bctx.setTransform(1, 0, 0, 1, 0, 0); bctx.imageSmoothingEnabled = false;
    bctx.save(); bctx.beginPath(); bctx.rect(0, 0, vw, vh); bctx.clip();
    draw(bctx);
    bctx.restore();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(bb, 0, 0, vw, vh, 0, 0, vw * s, vh * s);
    return st;
  }
  /** CSS client point -> logical px in the current view. */
  function toLogical(clientX, clientY) {
    const r = canvas.getBoundingClientRect();
    const k = st.whole ? st.vw / r.width : st.dpr / st.s; // logical px per CSS px in either layout
    return { x: (clientX - r.left) * k, y: (clientY - r.top) * (st.whole ? st.vh / r.height : k) };
  }
  resize();
  win.addEventListener('resize', resize);
  return { ctx, frame, resize, toLogical, state: st };
}
