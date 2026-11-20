// Mission 2: Swiss Alps three-lane ski chase, ends with a ski jump + parachute.
import * as C from '../engine/palette.js';
import { W, H } from '../engine/gfx.js';
import { LevelScene } from './level.js';
import { figure, outlined } from '../art/chars.js';
import { pine, rock, snowman, bowler, cello, martini } from '../art/props.js';
import { newSki, stepSki, laneOf } from '../logic/ski.js';

const LANE_X = [112, 160, 208], PY = 52;

export class AlpsScene extends LevelScene {
  constructor(game, deps) { super(game, deps, 1); }
  setup() { this.ski = newSki(this.rng, { assist: this.assist }); this.vx = LANE_X[1]; this.chute = 0; this.quip = null; }
  playTouch() { return { dirs: 'lr' }; }
  tick(dt) {
    const g = this.game, inp = g.input, s = this.ski;
    if (s.finished) {
      this.chute += dt;
      if (this.chute > 2.6) this.win();
      return;
    }
    let move = 0;
    if (inp.hit('left') || g.clicked('lane-l')) move = -1;
    if (inp.hit('right') || g.clicked('lane-r')) move = 1;
    stepSki(s, dt, move);
    for (const e of s.events) {
      if (e === 'swish') g.sfx.play('swish');
      if (e.startsWith('crash')) { g.sfx.play('crash'); g.shake(0.25); this.say(e.endsWith('hat') ? 'Brim: "MY HAT!"' : e.endsWith('snowman') ? 'Rob: "...sorry, sir."' : 'Rob: "Ow. Moodily."'); }
      if (e === 'get:martini') { g.sfx.play('pickup'); if (s.martinis === 10) g.findEgg('shaker'); }
      if (e === 'get:bowler') { g.sfx.play('pickup'); g.findEgg('bowler'); }
      if (e === 'get:cello') { g.sfx.play('pickup'); g.findEgg('cello'); this.say('Rob: "...it IS faster."'); }
      if (e === 'finish') { g.sfx.play('win'); }
      if (e === 'fail') this.fail();
    }
    const tx = LANE_X[s.lane];
    this.vx += Math.sign(tx - this.vx) * Math.min(Math.abs(tx - this.vx), 260 * dt);
    if (this.quip) { this.quip.t -= dt; if (this.quip.t <= 0) this.quip = null; }
  }
  say(text) { this.quip = { text, t: 1.6 }; }
  debugState() {
    const s = this.ski;
    return { phase: this.phase, lane: s.lane, dist: s.dist, hp: s.hp, martinis: s.martinis, finished: s.finished,
      ahead: s.objs.filter(o => !o.gone && o.y - s.dist > -8 && o.y - s.dist < 90).map(o => ({ type: o.type, lane: laneOf(o, s.dist), rel: Math.round(o.y - s.dist) })) };
  }
  render(g) {
    const s = this.ski, t = this.t, game = this.game;
    if (s.finished) return this.renderChute(g);
    g.clear(C.WH0);
    // ski tracks & lane hints
    const off = Math.floor(s.dist) % 12;
    for (const lx of LANE_X) for (let y = -off; y < H; y += 12) { g.rect(lx - 4, y, 1, 6, C.TB3); g.rect(lx + 3, y, 1, 6, C.TB3); }
    for (let y = -(Math.floor(s.dist) % 24); y < H; y += 24) { g.rect(84, y, 2, 10, C.TB3); g.rect(234, y, 2, 10, C.TB3); }
    // forest on the sides
    for (let k = 0; k < 9; k++) {
      const y = ((k * 47 - s.dist * 1) % 220 + 220) % 220 - 20;
      pine(g, 20 + (k * 13) % 40, y, 1); pine(g, 270 + (k * 17) % 40, (y + 90) % 220 - 10, 1);
    }
    // objects
    const items = s.objs.filter(o => !o.gone && o.y - s.dist > -40 && o.y - s.dist < 150);
    for (const o of items) {
      const y = PY + (o.y - s.dist), x = o.type === 'hat' ? this.hatX(o, s) : LANE_X[o.lane];
      if (o.type === 'tree') pine(g, x, y + 6, 1);
      else if (o.type === 'rock') rock(g, x, y + 5);
      else if (o.type === 'snowman') snowman(g, x, y + 6, t);
      else if (o.type === 'hat') { bowler(g, x, y + 3, false, t); if (Math.floor(t * 10) % 2) g.rect(x - 10, y + 2, 3, 1, C.GY1); }
      else if (o.type === 'martini') martini(g, x, y + 5, { glint: Math.floor(t * 4) % 2 === 0 });
      else if (o.type === 'bowler') { bowler(g, x, y + 3, true, t); g.text('!', x, y - 12, { align: 'center', color: C.GD1 }); }
      else if (o.type === 'cello') cello(g, x, y + 8);
    }
    // Brim skis ahead (bottom) and throws hats back uphill
    const bx = 160 + Math.round(Math.sin(t * 1.3) * 40);
    figure(g, bx, 176, 'brim', { pose: 'ski', t, flip: true });
    // Rob
    const blink = s.invuln > 0 && Math.floor(t * 12) % 2 === 0;
    if (!blink) {
      outlined(g, () => { g.rect(this.vx - 6, PY + 1, 3, 9, C.RD1); g.rect(this.vx + 3, PY + 1, 3, 9, C.RD1); });
      figure(g, Math.round(this.vx), PY + 2, 'rob', { pose: 'ski', t, sparkle: game.save.sparkle });
      g.rect(this.vx - 4, PY - 15, 8, 2, C.RD1); g.rect(this.vx + 3, PY - 15, 2, 6, C.RD1); // scarf
    }
    // touch/click lane halves
    game.button('lane-l', 0, 16, W / 2, H - 16, 'left', { hidden: true });
    game.button('lane-r', W / 2, 16, W / 2, H - 16, 'right', { hidden: true });
    // HUD
    g.rect(0, 0, W, 14, C.SIL);
    this.hearts(g, 4, 4, s.hp, s.maxHp);
    martini(g, 52, 12); g.text(`${s.martinis}`, 60, 4, { color: C.TB3 });
    this.progress(g, 84, 5, 150, s.dist / s.length, 'JUMP');
    if (this.quip) { g.panel(160 - 64, 148 - 20, 128, 13, C.SIL, C.GY1); g.text(this.quip.text, 160, 131, { align: 'center', color: C.WH0 }); }
  }
  hatX(o, s) {
    const rel = o.y - s.dist;
    const phase = Math.max(0, Math.min(1, (130 - rel) / 130));
    const f = o.lanef === 0 ? phase * 2 : 2 - phase * 2;
    return Math.round(LANE_X[0] + f * 48);
  }
  renderChute(g) {
    const k = this.chute, t = this.t;
    g.bands(0, 0, W, [C.TB1, C.TB2, C.TB3], 30);
    g.tri(-20, 180, 80, 90, 180, 180, C.WH0); g.tri(140, 180, 260, 70, 380, 180, C.NV1); g.tri(232, 92, 260, 70, 285, 95, C.WH0);
    const x = 70 + k * 50, y = 30 + k * 30;
    // striped parachute (no flags), pink/white/blue
    const cols = [C.PK1, C.WH0, C.TB1, C.WH0, C.PK1];
    outlined(g, () => { g.ellipse(x, y - 30, 26, 10, C.WH0); g.rect(x - 26, y - 30, 53, 3, C.WH0); });
    for (let i = 0; i < 5; i++) g.rect(x - 25 + i * 10, y - 38 + Math.abs(2 - i) * 2, 10, 10 - Math.abs(2 - i) * 2, cols[i]);
    g.line(x - 24, y - 28, x - 2, y - 14, C.GY1); g.line(x + 24, y - 28, x + 2, y - 14, C.GY1);
    figure(g, Math.round(x), Math.round(y + 8), 'rob', { pose: 'cheer', t });
    g.text('Rob: "...I meant to do that."', W / 2, 160, { align: 'center', color: C.SIL });
  }
}
