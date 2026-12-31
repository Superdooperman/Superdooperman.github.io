// nl-lark r3 (Superdooperman, Nov 11 2026): off-screen guard speech balloons. Pure flavor.
//
// Every BALLOON.gapMin..gapMax seconds of PLAY time (the fixed loop step, counted only while the
// room is in play: not paused, no menu, no Lark planning or run) a guard who is off-screen says a
// line. The balloon is pinned to the screen edge on his side with a small tail pointing at him,
// pops in, holds, pops out (BALLOON.life s in all). No off-screen guard: the roll is skipped and
// tried again after a short retry. Pausing or entering Lark Mode while one is up cancels it.
//
// Nothing here writes the world: no alert, no noise, no stealth or guard state, no damage. The
// state lives in a balloon object owned by main.js (one per page), stepped after the sim step and
// drawn by render.js (opts.balloon) over the room. Seeded (mulberry32) so tests and shots can
// predict it; force() (tests, and the ?probe page hook) makes the next play step roll at once.
import { VIEW_W, VIEW_H, HUD_H, TILE_PX, TUNING } from './config.js';
import { PALETTE as P } from './art.js';
import { drawText } from './font.js';
import { mulberry32 } from './gen/rng.js';
import { introActive } from './shaft-intro.js';

export const BALLOON = Object.freeze({
  gapMin: 45, gapMax: 120, // s of play time between balloons (randomised in this range)
  retry: 6, // s: no off-screen guard on a roll, try again after this
  life: 2.5, popIn: 0.18, popOut: 0.22, // s on screen; the pop-in / pop-out inside that
  scale: 2, wrap: 20, // font scale and max chars per line (3x5 glyphs, 4 px advance at scale 1)
  pad: 5, edge: 6, tail: 8, // px: inner padding, gap to the screen edge, tail length
});

/** The lines (font-safe: A-Z 0-9 . , ! ? ' and space). BATGUY only. */
export const BALLOON_LINES = Object.freeze([
  "HEY, LOOK UP THERE! ISN'T THAT BATGUY?!",
  'DID YOU HEAR SOMETHING?',
  'PROBABLY JUST A BIRD... A BIG BIRD.',
  'WHO LEFT THE LAMP OUT?',
  "I DON'T GET PAID ENOUGH FOR THIS.",
]);

/** Word wrap to at most `max` chars per line. */
export function wrapLine(text, max = BALLOON.wrap) {
  const out = []; let cur = '';
  for (const word of text.split(' ')) {
    if (!cur) cur = word;
    else if (cur.length + 1 + word.length <= max) cur += ' ' + word;
    else { out.push(cur); cur = word; }
  }
  if (cur) out.push(cur);
  return out;
}

/** A guard who can talk: not tied, down, dazed, staggered or alert. */
const canTalk = (g) => g && g.kind === 'guard' && !['tied', 'down', 'alert', 'stagger'].includes(g.state) && !g.dazed;

/** Where a guard is relative to the view: null when on-screen, else 'left' | 'right' | 'top' | 'bottom'
 *  with his screen point { sx, sy } (his head). */
export function offscreenSide(g, cam, view = { w: VIEW_W, h: VIEW_H, hud: HUD_H }) {
  const sx = g.x * TILE_PX - cam.x;
  const sy = (g.floorY - TUNING.standHeight * 0.6) * TILE_PX - cam.y;
  const m = 4; // a guard half past the edge still counts as on-screen
  let side = null;
  if (sx < -m) side = 'left'; else if (sx > view.w + m) side = 'right';
  else if (sy < view.hud - m) side = 'top'; else if (sy > view.h + m) side = 'bottom';
  return side ? { side, sx, sy } : null;
}

export function createBalloons(opts = {}) {
  const rnd = mulberry32(opts.seed ?? 0xb411);
  const gapMin = opts.gapMin ?? BALLOON.gapMin; const gapMax = opts.gapMax ?? BALLOON.gapMax;
  const gap = () => gapMin + (gapMax - gapMin) * rnd();
  const b = {
    next: gap(), // play seconds until the next roll
    playT: 0, // play seconds counted so far
    cur: null, // { text, lines, guard, side, t }
    shown: 0, skipped: 0, cancelled: 0, lineI: Math.floor(rnd() * BALLOON_LINES.length),
    forced: false,
    /** Make the next play step roll now (tests; the ?probe page hook). */
    force() { b.forced = true; },
    step, cancel, view,
  };

  function cancel(why) { if (b.cur) { b.cur = null; b.cancelled += 1; b.lastCancel = why; } }

  /** One loop step. active: the room is in play (the screen is play and the world steps). */
  function step(dt, w, cam, active) {
    const busy = !w || !active || w.phase !== 'play' || (w.lark && w.lark.state !== 'idle') || introActive(w) || !!w.note;
    if (busy) { cancel(!active ? 'paused' : 'busy'); return; }
    b.playT += dt;
    if (b.cur) {
      b.cur.t += dt;
      if (b.cur.t >= BALLOON.life) b.cur = null;
      return;
    }
    if (!b.forced) { b.next -= dt; if (b.next > 0) return; }
    b.forced = false;
    // a guard off-screen who can talk (the nearest one: his side is where the balloon goes)
    let best = null; let bd = Infinity;
    for (const g of w.level.guards || []) {
      if (!canTalk(g)) continue;
      const o = offscreenSide(g, cam);
      if (!o) continue;
      const d = Math.abs(g.x - w.x) + Math.abs(g.floorY - w.y);
      if (d < bd) { bd = d; best = { g, ...o }; }
    }
    if (!best) { b.skipped += 1; b.next = BALLOON.retry; return; }
    const text = BALLOON_LINES[b.lineI % BALLOON_LINES.length];
    b.lineI += 1;
    b.cur = { text, lines: wrapLine(text), guard: best.g, side: best.side, t: 0 };
    b.shown += 1;
    b.next = gap();
  }

  /** A read-only view for the probe / shots. */
  function view() {
    return { up: !!b.cur, text: b.cur ? b.cur.text : null, side: b.cur ? b.cur.side : null, t: b.cur ? b.cur.t : null,
      next: b.next, playT: b.playT, shown: b.shown, skipped: b.skipped, cancelled: b.cancelled };
  }
  return b;
}

/** The balloon's box and tail for a guard on `side` (screen px). Pinned to that edge, slid along it
 *  toward him; the tail tip points at him. */
export function balloonLayout(cur, cam, view = { w: VIEW_W, h: VIEW_H, hud: HUD_H }) {
  const S = BALLOON.scale; const lines = cur.lines;
  const tw = Math.max(...lines.map((l) => l.length)) * 4 * S - S;
  const th = lines.length * 6 * S - S;
  const bw = tw + BALLOON.pad * 2; const bh = th + BALLOON.pad * 2;
  const g = cur.guard;
  const o = offscreenSide(g, cam, view) || { side: cur.side, sx: g.x * TILE_PX - cam.x, sy: (g.floorY - 1) * TILE_PX - cam.y };
  const side = cur.side; // stays where it popped up (no jumping between edges)
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const E = BALLOON.edge; const L = BALLOON.tail;
  let x; let y; let tip;
  if (side === 'left' || side === 'right') {
    x = side === 'left' ? E + L : view.w - E - L - bw;
    y = clamp(Math.round(o.sy - bh / 2), view.hud + 4, view.h - bh - 4);
    const ty = clamp(o.sy, y + 4, y + bh - 4);
    tip = { x: side === 'left' ? E - 2 : view.w - E + 2, y: Math.round(ty) };
  } else {
    x = clamp(Math.round(o.sx - bw / 2), 4, view.w - bw - 4);
    y = side === 'top' ? view.hud + E + L : view.h - E - L - bh;
    const tx = clamp(o.sx, x + 6, x + bw - 6);
    tip = { x: Math.round(tx), y: side === 'top' ? view.hud + E - 2 : view.h - E + 2 };
  }
  return { x, y, w: bw, h: bh, tip, side, lines };
}

/** Pop scale at time t (in: overshoot to 1.08 then 1; out: shrink). Reduced motion: 1 throughout. */
export function balloonScale(t, reduced = false) {
  if (reduced) return 1;
  if (t < BALLOON.popIn) { const k = t / BALLOON.popIn; return k < 0.7 ? 0.2 + (1.08 - 0.2) * (k / 0.7) : 1.08 - 0.08 * ((k - 0.7) / 0.3); }
  const outAt = BALLOON.life - BALLOON.popOut;
  if (t > outAt) return Math.max(0, 1 - (t - outAt) / BALLOON.popOut);
  return 1;
}

/** Paint a cream balloon with a tail (palette only). `t` is seconds the balloon has been up. */
export function paintBalloon(ctx, lay, t, opts = {}) {
  const s = balloonScale(t, !!opts.reducedMotion);
  if (s <= 0.01) return lay;
  const ink = P.UI0; const paper = P.WH2; const shade = P.WH1;
  const ax = lay.side === 'left' ? lay.x : lay.side === 'right' ? lay.x + lay.w : lay.tip.x;
  const ay = lay.side === 'top' ? lay.y : lay.side === 'bottom' ? lay.y + lay.h : lay.tip.y;
  ctx.save();
  ctx.translate(ax, ay); ctx.scale(s, s); ctx.translate(-ax, -ay);
  const { x, y, w, h, tip } = lay;
  const root = lay.side === 'left' ? [[x + 1, tip.y - 4], [x + 1, tip.y + 3]]
    : lay.side === 'right' ? [[x + w - 1, tip.y - 4], [x + w - 1, tip.y + 3]]
      : lay.side === 'top' ? [[tip.x - 4, y + 1], [tip.x + 3, y + 1]] : [[tip.x - 4, y + h - 1], [tip.x + 3, y + h - 1]];
  const tri = (grow) => { ctx.beginPath(); ctx.moveTo(tip.x, tip.y); ctx.lineTo(root[0][0], root[0][1] - grow); ctx.lineTo(root[1][0], root[1][1] + grow); ctx.closePath(); };
  ctx.fillStyle = ink; tri(1); ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = ink; ctx.stroke();
  const box = (bx, by, bw, bh, c) => { ctx.fillStyle = c; ctx.fillRect(bx + 2, by, bw - 4, bh); ctx.fillRect(bx, by + 2, bw, bh - 4); ctx.fillRect(bx + 1, by + 1, bw - 2, bh - 2); };
  box(x - 2, y - 2, w + 4, h + 4, ink);
  box(x, y, w, h, paper);
  ctx.fillStyle = shade; ctx.fillRect(x + 2, y + h - 2, w - 4, 1);
  ctx.fillStyle = paper; tri(-1); ctx.fill();
  if (s > 0.85) lay.lines.forEach((l, i) => {
    const lw = l.length * 4 * BALLOON.scale - BALLOON.scale;
    drawText(ctx, l, Math.round(x + (w - lw) / 2), y + BALLOON.pad + i * 6 * BALLOON.scale, ink, BALLOON.scale);
  });
  ctx.restore();
  return lay;
}

/** Draw an in-game off-screen guard balloon. Returns the layout. */
export function drawBalloon(ctx, b, cam, opts = {}) {
  const cur = b && b.cur;
  if (!cur) return null;
  return paintBalloon(ctx, balloonLayout(cur, cam), cur.t, opts);
}

/** Title-screen street balloon (r3b): from below, tail pointing down at the street under the tower.
 *  Sits in the lower-right so it never covers the left menu rows or the footer hints. */
export const TITLE_BALLOON = Object.freeze({
  gapMin: 8, gapMax: 20, // s of idle time on the title between balloons
  life: BALLOON.life, popIn: BALLOON.popIn, popOut: BALLOON.popOut,
  anchorX: 372, // px: under the tower on the key art (right half of the 480 px view)
  wrap: 18, // a slightly tighter wrap so the longer reply still fits a phone-width box
  replyDelay: 1.5, // s between beats of the bird / plane / Superdude chain
  // A reply is a second passerby: voice 1 sits to the left of the street strip (right of the
  // footer), voices 0 and 2 stay under the tower on the right, so two balloons never cover
  // each other's text. menuClearY is below the last title menu row (titleMenuHit is y-only).
  zoneLeft: 152,
  menuClearY: 216,
});

/** Title lines (font-safe). BATGUY only, a parody name. Plane / Superdude also live in the random pool. */
export const TITLE_BALLOON_LINES = Object.freeze([
  "HEY, LOOK UP THERE! ISN'T THAT BATGUY?!",
  'IS THAT A BIRD?',
  'MOM, THE GARGOYLE MOVED!',
  "...NO, I THINK IT'S A PLANE",
  "IT'S SUPERDUDE!",
]);

/** When "IS THAT A BIRD?" pops, these replies follow 1.5 s apart, each a different voice. */
export const TITLE_BALLOON_CHAIN = Object.freeze([
  'IS THAT A BIRD?',
  "...NO, I THINK IT'S A PLANE",
  "IT'S SUPERDUDE!",
]);

const TITLE_BALLOON_REPLIES = Object.freeze(TITLE_BALLOON_CHAIN.slice(1));

export function titleWrap(text) {
  const tight = wrapLine(text, TITLE_BALLOON.wrap);
  if (tight.length <= 2) return tight;
  return wrapLine(text, BALLOON.wrap); // the longer BATGUY line stays two lines at 20
}

export function createTitleBalloons(opts = {}) {
  const rnd = mulberry32(opts.seed ?? 0x71b11e);
  const gapMin = opts.gapMin ?? TITLE_BALLOON.gapMin; const gapMax = opts.gapMax ?? TITLE_BALLOON.gapMax;
  const gap = () => gapMin + (gapMax - gapMin) * rnd();
  const delay = opts.replyDelay ?? TITLE_BALLOON.replyDelay;
  const b = {
    next: gap(), playT: 0, cur: null, curs: [], queue: [], shown: 0, cancelled: 0,
    lineI: Math.floor(rnd() * TITLE_BALLOON_LINES.length), forced: false, forcedText: null, skipReplies: false,
    force(text) { b.forced = true; if (text) b.forcedText = text; },
    forceChain() { b.force(TITLE_BALLOON_CHAIN[0]); },
    step, cancel, view,
  };
  function cancel(why) {
    if (b.curs.length || b.cur) { b.cancelled += 1; b.lastCancel = why; }
    b.curs = []; b.queue = []; b.cur = null;
  }
  function spawn(text, voice = 0) {
    const item = { text, lines: titleWrap(text), side: 'bottom', t: 0, voice };
    b.curs.push(item);
    b.cur = item;
    b.shown += 1;
  }
  function pickLine() {
    if (b.forcedText) { const t = b.forcedText; b.forcedText = null; return t; }
    for (let n = 0; n < TITLE_BALLOON_LINES.length; n++) {
      const text = TITLE_BALLOON_LINES[b.lineI % TITLE_BALLOON_LINES.length];
      b.lineI += 1;
      if (b.skipReplies && TITLE_BALLOON_REPLIES.includes(text)) continue;
      b.skipReplies = false;
      return text;
    }
    b.skipReplies = false;
    return TITLE_BALLOON_LINES[0];
  }
  function step(dt, active) {
    if (!active) { cancel('leave'); return; }
    b.playT += dt;
    for (const c of b.curs) c.t += dt;
    b.curs = b.curs.filter((c) => c.t < TITLE_BALLOON.life);
    b.cur = b.curs.length ? b.curs[b.curs.length - 1] : null;
    if (b.queue.length) {
      for (const q of b.queue) q.wait -= dt;
      const due = b.queue.filter((q) => q.wait <= 0);
      b.queue = b.queue.filter((q) => q.wait > 0);
      for (const q of due) spawn(q.text, q.voice);
    }
    const busy = b.curs.length || b.queue.length;
    if (busy) return;
    if (!b.forced) { b.next -= dt; if (b.next > 0) return; }
    b.forced = false;
    const text = pickLine();
    spawn(text, 0);
    if (text === TITLE_BALLOON_CHAIN[0]) {
      TITLE_BALLOON_REPLIES.forEach((reply, i) => {
        b.queue.push({ wait: delay * (i + 1), text: reply, voice: i + 1 });
      });
      b.skipReplies = true;
    }
    b.next = gap();
  }
  function view() {
    const top = b.curs.length ? b.curs[b.curs.length - 1] : null;
    return {
      up: b.curs.length > 0, text: top ? top.text : null, side: top ? top.side : null, t: top ? top.t : null,
      balloons: b.curs.map((c) => ({ text: c.text, t: c.t, voice: c.voice })),
      next: b.next, playT: b.playT, shown: b.shown, cancelled: b.cancelled,
    };
  }
  return b;
}

/** Layout: pinned to the bottom edge, on the right under the tower, tail pointing down at the street.
 *  A reply (voice 1 or 2) is offset so it reads as a different passerby. Stays below the title menu.
 *  view.anchorX: the tower's column when it is not the key art's; view.lift: px kept clear at the foot. */
export function titleBalloonLayout(cur, view = { w: VIEW_W, h: VIEW_H }) {
  const S = BALLOON.scale; const lines = cur.lines;
  const tw = Math.max(...lines.map((l) => l.length)) * 4 * S - S;
  const th = lines.length * 6 * S - S;
  const bw = tw + BALLOON.pad * 2; const bh = th + BALLOON.pad * 2;
  const E = BALLOON.edge; const L = BALLOON.tail;
  const voice = cur.voice | 0;
  const left = TITLE_BALLOON.zoneLeft; const foot = view.h - (view.lift || 0);
  const right = view.w - E - bw;
  // voice 1 answers from the left of the strip; 0 and 2 stay under the tower on the right
  const x = voice === 1 ? left : Math.max(left, Math.min(right, Math.round((view.anchorX ?? TITLE_BALLOON.anchorX) - bw / 2)));
  let y = foot - E - L - bh;
  if (y < TITLE_BALLOON.menuClearY) y = TITLE_BALLOON.menuClearY;
  const tipX = voice === 1 ? Math.round(x + bw * 0.38) : Math.round(x + bw * 0.62);
  const tip = { x: tipX, y: foot - 1 };
  return { x, y, w: bw, h: bh, tip, side: 'bottom', lines };
}

export function drawTitleBalloon(ctx, b, opts = {}) {
  if (!b) return null;
  const list = b.curs && b.curs.length ? b.curs : (b.cur ? [b.cur] : []);
  let last = null;
  for (const c of list) last = paintBalloon(ctx, titleBalloonLayout(c, opts.view), c.t, opts);
  return last;
}
