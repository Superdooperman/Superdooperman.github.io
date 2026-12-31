// Live story beats (docs/round3-story.md section 2): neighbors, plaques, guards she overhears, the radio and her
// own whispers, spoken while she plays. Stepped after the sim, like the balloons (balloon.js), and it never
// writes the world: no pause, no taken button, no noise, no guard state. Walk away and the sentence ends.
//
//   one voice at a time     neighbor > plaque > guards > radio > whisper; a neighbor cuts in, the rest wait
//   an alarm shuts them up  and so do a catch, Lark Mode, the shaft's scene and the fake-out boss
//   Up beside a neighbor    turns the page (lines also turn by themselves)
import { VIEW_W, VIEW_H, HUD_H, TILE_PX, TUNING } from './config.js';
import { PALETTE as P } from './art.js';
import { drawText } from './font.js';
import { wrapLine } from './balloon.js';
import { introActive } from './shaft-intro.js';
import { PEOPLE } from './story-data.js';
import { drawNpc, NPC_BOX } from './npc16.js';

export const STORY = Object.freeze({
  near: 2.6, rise: 3, leave: 4.2, // tiles: a neighbor starts to talk, and how far off she may go before the line drops
  plaque: 2.4, plaqueLeave: 3.6, hear: 9, // tiles: reading a plaque, overhearing guards
  base: 1.5, perChar: 0.055, min: 2.4, gap: 0.35, // s a line stays, and the breath between voices
  wait: 7, enter: 1.4, // s a line waits for its turn before it is dropped; s into the room for her first whisper
  again: 20, // s before the same neighbor starts over
  wrap: Object.freeze({ bubble: 24, chat: 20, plaque: 28, whisper: 40, radio: 50 }),
});
export const PRIORITY = Object.freeze({ npc: 5, plaque: 4, guards: 3, radio: 2, whisper: 1 });
export const lineTime = (text) => Math.max(STORY.min, STORY.base + text.length * STORY.perChar);

const mute = (g) => !g || ['tied', 'down', 'alert', 'stagger', 'scared', 'search'].includes(g.state) || g.dazed || g.sees;
/** Nobody speaks over this. */
const hush = (w) => !w || w.phase !== 'play' || !!w.alert || (w.lark && w.lark.state !== 'idle') || introActive(w) || !!w.note;

export function createStory() {
  const s = {
    cur: null, // { kind, lines, i, t, key, who?, npc?, guard?, plaque?, voice? }
    queue: [], heard: new Set(), level: null, t: 0, gap: 0, shown: 0, log: [], page: 0,
    step, view, clear() { s.cur = null; s.queue = []; },
  };
  const story = () => s.level?.story || null;
  function open(w) { s.level = w.level; s.cur = null; s.queue = []; s.heard = new Set(); s.t = 0; s.gap = 0; s.at = new Map(); }
  function say(o) { s.cur = { i: 0, t: 0, ...o }; s.shown += 1; s.log.push(`${o.kind}:${o.lines[0]}`); if (s.log.length > 40) s.log.shift(); }
  function queue(o) { if (s.heard.has(o.key)) return; s.heard.add(o.key); s.queue.push({ wait: STORY.wait, ...o }); }
  const end = () => { s.cur = null; s.gap = STORY.gap; };

  /** events: this step's sim events (game.js reads them first). input: read only, for the page turn. */
  function step(dt, w, events = [], input = null, active = true) {
    if (!w || !w.level?.story) { if (s.level) { s.level = null; s.clear(); } return; }
    // a room reset builds a new level: she has heard this room already, only start clean
    if (w.level !== s.level) { const same = s.level && s.level.name === w.level.name; const heard = s.heard; open(w); if (same) { s.heard = heard; s.t = STORY.enter; } }
    if (!active) return;
    const D = story(); s.t += dt;
    for (const e of events) {
      if (e.type === 'mini-relight') { if (D.tower) queue({ kind: 'whisper', key: 'tower', lines: [D.tower] }); if (D.towerRadio) queue({ kind: 'radio', key: 'towerRadio', voice: D.towerRadio.voice, lines: [D.towerRadio.text], wait: 14 }); }
      else if (e.type === 'moonrise-end' && D.moonEnd) queue({ kind: 'whisper', key: 'moonEnd', lines: [D.moonEnd] });
      else if (e.type === 'exit-locked' && D.locked) { s.heard.delete('locked'); if (s.cur?.key !== 'locked') { s.queue = s.queue.filter((q) => q.key !== 'locked'); queue({ kind: 'whisper', key: 'locked', lines: [D.locked] }); } }
    }
    if (hush(w)) { s.cur = null; for (const q of s.queue) q.wait -= dt; s.queue = s.queue.filter((q) => q.wait > 0); return; }
    if (D.enter && s.t >= STORY.enter) queue({ kind: 'whisper', key: 'enter', lines: [D.enter] });
    for (const [i, r] of (D.radio || []).entries()) if (r.x !== undefined ? w.x >= r.x : s.t >= r.at) queue({ kind: 'radio', key: `radio${i}`, voice: r.voice, lines: [r.text] });

    const cy = w.y - 0.8; const near = nearNpc(D, w);
    if (s.cur) {
      const c = s.cur; c.t += dt;
      if (c.npc && c.kind === 'npc' && input?.pressed?.up && near === c.npc) { turn(c); return; }
      if (c.kind === 'npc' && Math.abs(w.x - c.npc.x) > STORY.leave) end();
      else if (c.kind === 'plaque' && Math.hypot(w.x - c.plaque.x, cy - c.plaque.y) > STORY.plaqueLeave) end();
      else if (c.kind === 'guards' && mute(c.pair[c.i % 2])) end();
      else if (c.t >= lineTime(c.lines[c.i])) turn(c);
      if (s.cur && s.cur.kind !== 'npc' && near && fresh(near)) end(); // somebody she walked up to
      else if (s.cur) return;
      if (!(near && fresh(near))) return;
      s.gap = 0;
    }
    if (near && (fresh(near) || (input?.pressed?.up && w.grounded))) { s.at.set(near.who, s.t); say({ kind: 'npc', key: near.who, npc: near, who: near.who, lines: near.lines }); return; }
    s.gap = Math.max(0, s.gap - dt);
    for (const q of s.queue) q.wait -= dt;
    s.queue = s.queue.filter((q) => q.wait > 0);
    if (s.gap > 0) return;
    for (const [i, p] of (D.plaques || []).entries()) {
      if (s.heard.has(`plaque${i}`) || Math.hypot(w.x - p.x, cy - p.y) > STORY.plaque) continue;
      s.heard.add(`plaque${i}`); say({ kind: 'plaque', key: `plaque${i}`, plaque: p, lines: [p.text] }); return;
    }
    if (D.chat && !s.heard.has('chat')) {
      const pair = talkers(w); if (pair) { s.heard.add('chat'); say({ kind: 'guards', key: 'chat', pair, lines: D.chat }); return; }
    }
    if (s.queue.length) { const best = s.queue.reduce((a, b) => (PRIORITY[b.kind] > PRIORITY[a.kind] ? b : a)); s.queue = s.queue.filter((q) => q !== best); say(best); }
  }
  /** Not talked to yet, or long enough ago that he may start again. */
  const fresh = (n) => !s.at.has(n.who) || s.t - s.at.get(n.who) > STORY.again;
  function turn(c) { s.page += 1; if (c.i + 1 < c.lines.length) { c.i += 1; c.t = 0; if (c.npc) s.at.set(c.who, s.t); } else { if (c.npc) s.at.set(c.who, s.t); end(); } }
  function nearNpc(D, w) {
    let best = null; let bd = STORY.near;
    for (const n of D.npcs || []) { const d = Math.abs(w.x - n.x); if (d < bd && Math.abs(w.y - n.floor) < STORY.rise) { best = n; bd = d; } }
    return best;
  }
  /** Two calm guards near enough to each other to talk and near enough to her to be heard: [the nearer, the other]. */
  function talkers(w) {
    const G = w.level.guards.filter((g) => g.kind === 'guard' && !mute(g)); const d = (g) => Math.hypot(g.x - w.x, g.floorY - w.y);
    const a = G.filter((g) => d(g) <= STORY.hear).sort((p, q) => d(p) - d(q))[0]; if (!a) return null;
    const b = G.filter((g) => g !== a && Math.hypot(g.x - a.x, g.floorY - a.floorY) <= 14).sort((p, q) => d(p) - d(q))[0];
    return b ? [a, b] : null;
  }
  function view() { const c = s.cur; return { up: !!c, kind: c?.kind || null, who: c?.who || null, voice: c?.voice || null, text: c ? c.lines[c.i] : null, i: c?.i ?? null, t: c?.t ?? null, shown: s.shown, waiting: s.queue.length, log: s.log.slice() }; }
  return s;
}

// ---------------------------------------------------------------- drawing
const S2 = 2; const LH = 6 * S2; // the balloons' type size
const widthOf = (lines) => Math.max(...lines.map((l) => l.length)) * 4 * S2 - S2;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** The neighbors and the brass plates: part of the room, behind the guards and Wren. */
export function drawStoryScene(ctx, world, cam, sheets, time, still = false, cur = null) {
  const D = world.level.story; if (!D) return 0; const T = TILE_PX; let n = 0;
  for (const p of D.plaques || []) {
    const x = Math.round(p.x * T - cam.x); const y = Math.round(p.y * T - cam.y); if (x < -20 || x > VIEW_W + 20 || y < -20 || y > VIEW_H + 20) continue;
    // old brass on a dark board: a line of light along its top edge, three lines of cut lettering, a screw at each end
    ctx.fillStyle = P.TB0; ctx.fillRect(x - 11, y - 7, 22, 14); ctx.fillStyle = P.TB2; ctx.fillRect(x - 10, y - 6, 20, 12); ctx.fillStyle = P.TB3; ctx.fillRect(x - 8, y - 5, 16, 10);
    ctx.fillStyle = P.TB0; [[-6, 12], [-6, 8], [-6, 11]].forEach(([o, w], i) => ctx.fillRect(x + o, y - 3 + i * 3, w, 1));
    ctx.fillStyle = P.TB4; ctx.fillRect(x - 8, y - 5, 16, 1); ctx.fillRect(x - 10, y, 1, 1); ctx.fillRect(x + 9, y, 1, 1); n++;
  }
  for (const q of D.npcs || []) {
    const x = Math.round(q.x * T - cam.x); const y = Math.round(q.floor * T - cam.y); if (x < -30 || x > VIEW_W + 30 || y < -4 || y > VIEW_H + 60) continue;
    drawNpc(ctx, sheets, q.who, x, y, { face: world.x < q.x ? -1 : 1, time, still, talk: cur?.npc?.who === q.who }); n++;
  }
  return n;
}

/** Where the voice on screen goes: { kind, x, y, w, h, lines, tip? } in screen px. */
export function storyLayout(cur, world, cam, view = { w: VIEW_W, h: VIEW_H, hud: HUD_H }) {
  const text = cur.lines[cur.i]; const T = TILE_PX; const W = STORY.wrap;
  if (cur.kind === 'whisper') { const lines = wrapLine(text, W.whisper); const w = widthOf(lines); return { kind: 'whisper', lines, x: Math.round((view.w - w) / 2), y: view.h - 40 - (lines.length - 1) * LH, w, h: lines.length * LH }; }
  if (cur.kind === 'radio') { const lines = wrapLine(text, W.radio); const w = widthOf(lines) + 26; return { kind: 'radio', lines, x: Math.round((view.w - w) / 2), y: view.hud + 6, w, h: lines.length * LH + 9 }; }
  if (cur.kind === 'plaque') { const lines = wrapLine(text, W.plaque); const w = widthOf(lines) + 18; const h = lines.length * LH + 13; const px = cur.plaque.x * T - cam.x; const py = cur.plaque.y * T - cam.y;
    return { kind: 'plaque', lines, x: clamp(Math.round(px - w / 2), 4, view.w - w - 4), y: clamp(Math.round(py - 14 - h), view.hud + 4, view.h - h - 4), w, h }; }
  const g = cur.kind === 'guards' ? cur.pair[cur.i % 2] : null; const name = g ? null : PEOPLE[cur.who].name;
  const lines = wrapLine(text, g ? W.chat : W.bubble); const w = Math.max(widthOf(lines), name ? name.length * 4 : 0) + 12; const h = lines.length * LH + 9 + (name ? 8 : 0);
  const hx = (g ? g.x : cur.npc.x) * T - cam.x; const hy = (g ? g.floorY - TUNING.standHeight : cur.npc.floor) * T - cam.y - (g ? 8 : NPC_BOX[cur.who].h + 4);
  const x = clamp(Math.round(hx - w / 2), 4, view.w - w - 4); const y = clamp(Math.round(hy - 8 - h), view.hud + 4, view.h - h - 14);
  return { kind: g ? 'guards' : 'npc', name, lines, x, y, w, h, tip: { x: Math.round(clamp(hx, x + 8, x + w - 8)), y: Math.round(Math.max(y + h + 3, Math.min(hy, y + h + 9))) }, more: cur.i + 1 < cur.lines.length && !g };
}

function plate(ctx, x, y, w, h, line, fill) { // a box with cut corners, 1 px line
  ctx.fillStyle = line; ctx.fillRect(x + 1, y - 1, w - 2, h + 2); ctx.fillRect(x - 1, y + 1, w + 2, h - 2); ctx.fillRect(x, y, w, h);
  ctx.fillStyle = fill; ctx.fillRect(x + 1, y, w - 2, h); ctx.fillRect(x, y + 1, w, h - 2);
}
const put = (ctx, lines, x, y, w, c, center = true) => lines.forEach((l, i) => drawText(ctx, l, Math.round(center ? x + (w - (l.length * 4 * S2 - S2)) / 2 : x), y + i * LH, c, S2));

/** The voice, over the room and under the HUD. Returns the layout, or null. */
export function drawStory(ctx, story, world, cam, opts = {}) {
  const cur = story?.cur; if (!cur || !world) return null;
  const L = storyLayout(cur, world, cam); if (L.kind === 'radio' && (opts.storyLow || world.moonrise)) L.y += 26; // under the toast, or the Moonrise bar
  const still = !!opts.reducedMotion;
  const a = still ? 1 : Math.min(1, cur.t / 0.12, Math.max(0.15, (lineTime(cur.lines[cur.i]) - cur.t) / 0.15));
  ctx.globalAlpha = a;
  if (L.kind === 'whisper') { // hers: lavender, no box, a dark edge so it reads on anything
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [0, 2]]) put(ctx, L.lines, L.x + dx, L.y + dy, L.w, P.NV0);
    put(ctx, L.lines, L.x, L.y, L.w, P.WL1);
  } else if (L.kind === 'radio') {
    const wk = cur.voice === 'wkuk'; const c = wk ? P.PL2 : P.SW1;
    plate(ctx, L.x, L.y, L.w, L.h, wk ? P.PL0 : P.SW0, P.UI0);
    ctx.fillStyle = c; const b = still ? 3 : 2 + (Math.floor(cur.t * 8) % 3); // the set hums while it talks
    ctx.fillRect(L.x + 6, L.y + 7, 2, 5); for (let k = 0; k < 3; k++) if (k < b) ctx.fillRect(L.x + 10 + k * 3, L.y + 7 - k, 1, 5 + k * 2);
    put(ctx, L.lines, L.x + 21, L.y + 5, 0, c, false);
  } else if (L.kind === 'plaque') {
    plate(ctx, L.x, L.y, L.w, L.h, P.TB0, P.TB3); ctx.fillStyle = P.TB4; ctx.fillRect(L.x + 2, L.y + 2, L.w - 4, L.h - 4);
    ctx.fillStyle = P.TB1; for (const [rx, ry] of [[4, 4], [L.w - 5, 4], [4, L.h - 5], [L.w - 5, L.h - 5]]) ctx.fillRect(L.x + rx, L.y + ry, 1, 1);
    put(ctx, L.lines, L.x, L.y + 8, L.w, P.UI0);
  } else {
    const npc = L.kind === 'npc'; const paper = npc ? P.UI4 : P.UI3; const { tip } = L;
    plate(ctx, L.x, L.y, L.w, L.h, P.UI0, paper);
    for (let k = 0; k < tip.y - L.y - L.h + 1; k++) { const hw = Math.max(0, 3 - Math.floor(k * 0.6)); ctx.fillStyle = P.UI0; ctx.fillRect(tip.x - hw - 1, L.y + L.h + k, hw * 2 + 3, 1); ctx.fillStyle = paper; if (hw) ctx.fillRect(tip.x - hw, L.y + L.h + k, hw * 2 + 1, 1); }
    ctx.fillStyle = paper; ctx.fillRect(tip.x - 3, L.y + L.h - 1, 7, 1);
    if (L.name) drawText(ctx, L.name, L.x + 6, L.y + 4, P.UI2, 1);
    put(ctx, L.lines, L.x + 6, L.y + (L.name ? 12 : 5), L.w, P.UI0, false);
    if (L.more && (still || cur.t % 0.8 < 0.5)) { ctx.fillStyle = P.UI2; ctx.fillRect(L.x + L.w - 9, L.y + L.h - 5, 5, 1); ctx.fillRect(L.x + L.w - 8, L.y + L.h - 4, 3, 1); ctx.fillRect(L.x + L.w - 7, L.y + L.h - 3, 1, 1); }
  }
  ctx.globalAlpha = 1;
  return L;
}
