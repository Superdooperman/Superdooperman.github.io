// Mission 4: Lair Lagoon stealth swim. Searchlights, seaweed, Gnasher's net.
import * as C from '../engine/palette.js';
import { W, H } from '../engine/gfx.js';
import { LevelScene } from './level.js';
import { figure, outlined, CHARS } from '../art/chars.js';
import { seaweed, shell, carSub, boat } from '../art/props.js';
import { newStealth, stepStealth, lightAt, boatX, netState, WORLD_W, SURFACE, FLOOR, EXIT_X, SHELL, CARSUB } from '../logic/stealth.js';

export class LagoonScene extends LevelScene {
  constructor(game, deps) { super(game, deps, 3); this.music = 'tense'; }
  setup() { this.s = newStealth({ assist: this.assist }); this.cam = 0; this.alarmT = 0; this.grin = 0; }
  playTouch() { return { dirs: 'all' }; }
  tick(dt) {
    const g = this.game, inp = g.input, s = this.s;
    let dx = (inp.down('right') ? 1 : 0) - (inp.down('left') ? 1 : 0);
    let dy = (inp.down('down') ? 1 : 0) - (inp.down('up') ? 1 : 0);
    if (inp.pointer.down && inp.lastDevice !== 'keyboard' && inp.pointer.y > 14) {
      const wx = inp.pointer.x + this.cam, wy = inp.pointer.y;
      if (Math.hypot(wx - s.x, wy - s.y) > 6) { dx = wx - s.x; dy = wy - s.y; const l = Math.hypot(dx, dy); dx /= l; dy /= l; }
    }
    if (g.clicked('egg-teeth')) { this.grin = 1.5; g.sfx.play('blip'); g.findEgg('teeth'); }
    stepStealth(s, dt, dx, dy);
    for (const e of s.events) {
      if (e === 'net') { g.sfx.play('splash'); g.shake(0.2); }
      if (e === 'egg:shell') g.findEgg('shell');
      if (e === 'egg:carsub') g.findEgg('carsub');
      if (e === 'fail') this.fail();
      if (e === 'finish') this.win();
    }
    if (s.seen) { this.alarmT -= dt; if (this.alarmT <= 0) { g.sfx.play('alarm'); this.alarmT = 0.6; } }
    if (this.grin > 0) this.grin -= dt;
    this.cam = Math.max(0, Math.min(WORLD_W - W, s.x - 130));
  }
  debugState() { const s = this.s; return { phase: this.phase, x: s.x, y: s.y, sus: s.sus, seen: !!s.seen, hidden: !!s.hidden }; }
  render(g) {
    const s = this.s, t = this.t, cam = Math.floor(this.cam), game = this.game;
    // sky & far island
    g.bands(0, 0, W, [C.PU1, C.PK1, C.OR1], 10);
    g.ellipse(200 - cam * 0.2, 36, 60, 10, C.NV0); g.tri(170 - cam * 0.2, 36, 200 - cam * 0.2, 6, 230 - cam * 0.2, 36, C.NV0);
    // water
    g.rect(0, SURFACE, W, H - SURFACE, C.TB1);
    g.rect(0, 110, W, H - 110, C.TB0);
    g.dither(0, 108, W, 4, C.TB1, C.TB0);
    for (let x = -(cam % 16); x < W; x += 16) g.rect(x + Math.floor(Math.sin(t * 2 + x) * 2), SURFACE, 8, 1, C.TB3);
    // sea floor
    g.rect(0, FLOOR, W, H - FLOOR, C.GD1); g.rect(0, FLOOR, W, 1, C.GD2);
    for (let x = -(cam % 24); x < W; x += 24) g.px(x + 7, FLOOR + 5, C.GD0);
    // searchlight cones (solid lighter-water beams; gold when they spot Rob)
    s.lights.forEach(l => {
      const c = lightAt(l, s.t);
      const ox = c.x - cam;
      if (ox < -160 || ox > W + 160) return;
      const a1 = c.angle - c.half, a2 = c.angle + c.half;
      g.tri(ox, c.y, ox + Math.cos(a1) * c.len, c.y + Math.sin(a1) * c.len, ox + Math.cos(a2) * c.len, c.y + Math.sin(a2) * c.len, s.seen ? C.GD2 : C.TB2);
      g.tri(ox, c.y, ox + Math.cos(c.angle - 0.06) * c.len, c.y + Math.sin(c.angle - 0.06) * c.len, ox + Math.cos(c.angle + 0.06) * c.len, c.y + Math.sin(c.angle + 0.06) * c.len, s.seen ? C.WH0 : C.TB3);
    });
    // floor again over beams' ends
    g.rect(0, FLOOR, W, H - FLOOR, C.GD1); g.rect(0, FLOOR, W, 1, C.GD2);
    // eggs in the world
    if (!s.found.shell) shell(g, SHELL.x - cam, SHELL.y + 4, t);
    carSub(g, CARSUB.x - cam, CARSUB.y + 6, t);
    // net
    const n = s.net, ns = netState(n);
    const nx = n.x - cam;
    const gx = nx + n.w / 2;
    g.line(gx, SURFACE - 6, gx, ns.y, C.GY1);
    for (let i = 0; i <= n.w; i += 5) g.vline(nx + i, ns.y - 10, 12, C.GY1);
    for (let j = 0; j <= 12; j += 4) g.hline(nx, ns.y - 10 + j, n.w, C.GY1);
    if (ns.warn) g.text('!', gx, SURFACE + 4, { align: 'center', color: C.RD2, outline: C.SIL });
    // boats (with Gnasher on the net boat)
    s.lights.forEach(l => boat(g, boatX(l, s.t) - cam, SURFACE + 2));
    boat(g, gx, SURFACE + 2);
    figure(g, gx - 2, SURFACE - 10, 'gnasher', { pose: 'stand', t, mood: this.grin > 0 ? 'happy' : undefined });
    if (this.grin > 0) { g.rect(gx - 4, SURFACE - 30, 5, 2, C.WH0); g.text('*PING*', gx + 6, SURFACE - 40, { color: C.WH0, outline: C.SIL }); }
    game.button('egg-teeth', gx - 12, SURFACE - 44, 24, 40, 'gnasher', { hidden: true });
    // Rob swimming
    const rx = Math.floor(s.x - cam), ry = Math.floor(s.y);
    this.swimmer(g, rx, ry, t);
    // seaweed (drawn over Rob so he really hides)
    s.cover.forEach(cv => seaweed(g, cv.x - cam, cv.top, cv.w, FLOOR - cv.top, t));
    // dock / exit
    const dx = EXIT_X - cam;
    g.rect(dx, SURFACE - 8, 80, 6, C.HR0); for (let i = 0; i < 80; i += 14) g.rect(dx + i, SURFACE - 8, 3, FLOOR - SURFACE + 8, C.SK0);
    g.text('DOCK', dx + 14, SURFACE - 18, { color: C.GD2, outline: C.SIL });
    // HUD
    g.rect(0, 0, W, 14, C.SIL);
    g.text('ALARM', 4, 4, { color: s.sus > 0.6 ? C.RD2 : C.WH0 });
    g.rect(36, 4, 82, 7, C.GY1); g.rect(37, 5, 80, 5, C.OL0); g.rect(37, 5, Math.floor(80 * s.sus), 5, s.sus > 0.6 ? C.RD1 : C.OR1);
    this.progress(g, 130, 5, 100, s.x / EXIT_X, 'DOCK');
    if (s.hidden) g.text('HIDDEN', rx, ry - 16, { align: 'center', color: C.CG2, outline: C.SIL });
    else if (s.seen) g.text('!!', rx, ry - 16, { align: 'center', color: C.RD2, outline: C.SIL });
  }
  swimmer(g, x, y, t) {
    const kick = Math.floor(t * 6) % 2;
    const [skin] = [C.SK3];
    outlined(g, () => {
      g.rect(x - 10, y - 2, 12, 5, C.SIL);
      g.rect(x - 16, y - 1 + kick, 7, 2, C.SIL); g.rect(x - 16, y + 2 - kick, 7, 2, C.SIL);
      g.rect(x - 2, y - 4 + kick, 6, 2, C.SIL);
      g.circle(x + 6, y - 2, 5, skin);
      g.ellipse(x + 5, y - 6, 6, 3, C.HR0); g.rect(x + 7, y - 9, 5, 2, C.HR0);
      g.rect(x + 3, y - 12, 2, 6, C.GD1);
    });
    g.px(x + 8, y - 3, C.SIL); g.tri(x - 6, y - 2, x - 2, y - 2, x - 4, y + 2, C.WH0);
    if (Math.floor(t * 2) % 3 === 0) { g.px(x + 4, y - 16 - Math.floor(t * 10) % 6, C.TB3); g.px(x + 6, y - 20 - Math.floor(t * 10) % 6, C.TB3); }
    if (this.game.save.sparkle && Math.floor(t * 6) % 2) g.px(x + 2, y - 8, C.WH0);
  }
}
