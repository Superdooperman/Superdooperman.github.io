// Mission 3: London top-down car chase with OIL / SMOKE / EJECT (luggage!).
import * as C from '../engine/palette.js';
import { W, H } from '../engine/gfx.js';
import { drawButton } from '../engine/ui.js';
import { LevelScene } from './level.js';
import { carTop, suitcase } from '../art/props.js';
import { newChase, stepChase, useGadget, GADGETS, ROAD_L, ROAD_R, PLAYER_Y, LANE_W } from '../logic/car.js';

const BAG_LINES = ['Quentin: "MY GOOD SOCKS!"', 'Quentin: "Not the sun hat!"', 'Quentin: "That was my travel kettle!"', 'Quentin: "My novel! I was on page 4!"', 'Quentin: "...I had a holiday, once."'];

export class LondonScene extends LevelScene {
  constructor(game, deps) { super(game, deps, 2); }
  setup() { this.car = newChase(this.rng, { assist: this.assist }); this.quip = null; this.board = { y: -60 }; this.bags = 0; }
  playTouch() { return { dirs: 'lr', act: 'OIL', x: 'SMOKE', z: 'EJECT' }; }
  say(text) { this.quip = { text, t: 1.8 }; }
  gadget(kind) {
    const g = this.game, s = this.car;
    if (!useGadget(s, kind)) { g.sfx.play('blip'); return; }
    g.sfx.play(kind === 'smoke' ? 'smoke' : 'gadget');
    if (kind === 'eject') { this.say(BAG_LINES[this.bags++ % BAG_LINES.length]); if (s.uses.eject >= 5) g.findEgg('ejector'); }
    if (kind === 'smoke' && s.uses.smoke >= 3) { g.findEgg('invisible'); }
  }
  tick(dt) {
    const g = this.game, inp = g.input, s = this.car;
    let steer = 0;
    if (inp.down('left')) steer -= 1;
    if (inp.down('right')) steer += 1;
    if (inp.pointer.down && inp.pointer.y > 16 && inp.pointer.y < 140 && inp.lastDevice !== 'keyboard') steer = Math.sign(inp.pointer.x - s.x) * (Math.abs(inp.pointer.x - s.x) > 4 ? 1 : 0);
    if (inp.hit('act') || g.clicked('g-oil')) this.gadget('oil');
    if (inp.hit('x') || g.clicked('g-smoke')) this.gadget('smoke');
    if (inp.hit('z') || g.clicked('g-eject')) this.gadget('eject');
    if (g.clicked('egg-tenet')) g.findEgg('tenet');
    stepChase(s, dt, steer);
    for (const e of s.events) {
      if (e.startsWith('hit')) { g.sfx.play('crash'); g.shake(0.25); this.say(e === 'hit:ram' ? 'Goon: "Sorry! Big fan!"' : 'Rob: "...sorry! Sorry!"'); }
      if (e.startsWith('shaken')) g.sfx.play('good');
      if (e === 'siren') g.sfx.play('siren');
      if (e === 'fail') this.fail();
      if (e === 'finish') this.win();
    }
    this.board.y += 140 * dt;
    if (this.board.y > 240) this.board.y = -60 - Math.floor(this.rng() * 200);
    if (this.quip) { this.quip.t -= dt; if (this.quip.t <= 0) this.quip = null; }
  }
  debugState() {
    const s = this.car;
    return { phase: this.phase, x: s.x, hp: s.hp, shaken: s.shaken, goal: s.goal, cd: { ...s.cd }, uses: { ...s.uses },
      pursuers: s.pursuers.map(p => ({ x: Math.round(p.x), y: Math.round(p.y), state: p.state })), traffic: s.traffic.map(c => ({ x: c.x, y: Math.round(c.y) })) };
  }
  render(g) {
    const s = this.car, t = this.t, game = this.game;
    const sc = Math.floor(s.scroll);
    // pavements & rooftops
    g.clear(C.GY1);
    g.rect(0, 0, ROAD_L - 10, H, C.NV1); g.rect(ROAD_R + 10, 0, W, H, C.NV1);
    for (let k = -1; k < 5; k++) {
      const y = ((k * 52 + sc) % 260) - 52;
      g.rect(4, y, 44, 44, [C.RD0, C.HR0, C.NV0][((k % 3) + 3) % 3]); g.rect(8, y + 4, 36, 4, C.SK0); g.rect(30, y + 20, 8, 8, C.GY1);
      g.rect(ROAD_R + 16, y + 20, 44, 40, [C.HR0, C.NV0, C.RD0][((k % 3) + 3) % 3]); g.rect(ROAD_R + 20, y + 24, 8, 8, C.GY1);
    }
    for (let y = (sc % 16) - 16; y < H; y += 16) { g.rect(ROAD_L - 10, y, 10, 1, C.NV1); g.rect(ROAD_R, y, 10, 1, C.NV1); }
    // road
    g.rect(ROAD_L, 0, ROAD_R - ROAD_L, H, C.OL0);
    g.rect(ROAD_L, 0, 2, H, C.WH0); g.rect(ROAD_R - 2, 0, 2, H, C.WH0);
    for (let l = 1; l < 4; l++) for (let y = (sc % 24) - 24; y < H; y += 24) g.rect(ROAD_L + l * LANE_W - 1, y, 2, 12, l === 2 ? C.GD2 : C.WH0);
    // TENET billboard on the pavement
    const by = Math.floor(this.board.y);
    g.rect(ROAD_R + 18, by, 46, 22, C.SIL); g.rect(ROAD_R + 19, by + 1, 44, 20, C.WH0);
    g.text('TENET', ROAD_R + 41, by + 4, { align: 'center', color: C.SIL }); g.text('T3N3T', ROAD_R + 41, by + 12, { align: 'center', color: C.GY1 });
    game.button('egg-tenet', ROAD_R + 14, by - 4, 54, 30, 'tenet', { hidden: true });
    // drops
    for (const d of s.drops) {
      if (d.kind === 'oil') { g.ellipse(d.x, d.y, 11, 6, C.SIL); g.ellipse(d.x - 2, d.y - 1, 5, 2, C.PU1); g.px(d.x + 3, d.y + 1, C.TB2); }
      if (d.kind === 'eject') { suitcase(g, d.x, d.y - (d.fly > 0 ? Math.floor(Math.sin((0.35 - d.fly) / 0.35 * Math.PI) * 14) : 0)); }
    }
    for (const c of s.traffic) carTop(g, c.x, c.y, ['bus', 'cab', 'van'][c.kind]);
    for (const p of s.pursuers) carTop(g, p.x, p.y, 'goon', { spin: p.state === 'spin' ? p.spin : 0 });
    const blink = s.invuln > 0 && Math.floor(t * 12) % 2 === 0;
    if (!blink) carTop(g, s.x, PLAYER_Y, 'hero');
    if (game.save.sparkle && Math.floor(t * 8) % 2) g.px(s.x + 3, PLAYER_Y - 8, C.WH0);
    for (const d of s.drops) if (d.kind === 'smoke') {
      const r = Math.floor(d.r * Math.min(1, (2.6 - d.life) * 3));
      g.circle(d.x, d.y, r * 0.7, C.GY1); g.circle(d.x - r * 0.4, d.y - 6, r * 0.45, C.WH0); g.circle(d.x + r * 0.4, d.y + 4, r * 0.4, C.TB3);
    }
    // HUD
    g.rect(0, 0, W, 14, C.SIL);
    this.hearts(g, 4, 4, s.hp, s.maxHp);
    g.text(`GOONS SHAKEN ${s.shaken}/${s.goal}`, 160, 4, { align: 'center', color: C.GD2 });
    // gadget buttons with cooldown bars (clickable)
    ['oil', 'smoke', 'eject'].forEach((k, i) => {
      const ready = s.cd[k] <= 0, by = 112 + i * 22;
      const key = ['SPC', 'X', 'Z'][i];
      drawButton(game, g, 'g-' + k, 3, by, 52, 17, `${GADGETS[k].label} ${key}`, { fill: ready ? C.NV0 : C.OL0, disabled: !ready });
      if (!ready) g.rect(5, by + 14, Math.floor(48 * (1 - s.cd[k] / GADGETS[k].cd)), 1, C.GD2);
    });
    if (this.quip) { g.panel(ROAD_L + 4, 20, ROAD_R - ROAD_L - 8, 13, C.SIL, C.GY1); g.text(this.quip.text, 160, 23, { align: 'center', color: C.WH0 }); }
  }
}
