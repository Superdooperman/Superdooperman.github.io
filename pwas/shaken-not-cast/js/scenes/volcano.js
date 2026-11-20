// Mission 5: Volcano lair jetpack escape. One button: hold to thrust.
import * as C from '../engine/palette.js';
import { W, H } from '../engine/gfx.js';
import { LevelScene } from './level.js';
import { figure, outlined, portrait } from '../art/chars.js';
import { newJet, stepJet, pillarRects, PX, CEIL, FLOOR, PILLAR_W, LASER_ROOM, inLaserRoom } from '../logic/jetpack.js';

export class VolcanoScene extends LevelScene {
  constructor(game, deps) { super(game, deps, 4); }
  setup() { this.j = newJet(this.rng, { assist: this.assist }); this.puffT = 0; this.escape = 0; this.cutT = 0; }
  playTouch() { return { dirs: 'none', act: 'THRUST' }; }
  tick(dt) {
    const g = this.game, inp = g.input, j = this.j;
    if (j.finished) { this.escape += dt; if (this.escape > 1.6) this.win(); j.y -= 90 * dt; return; }
    const thrust = inp.down('act') || inp.down('up') || (inp.pointer.down && inp.lastDevice !== 'keyboard' && inp.pointer.y > 14);
    this.thrusting = thrust;
    stepJet(j, dt, thrust);
    if (thrust) { this.puffT -= dt; if (this.puffT <= 0) { g.sfx.play('thrust'); this.puffT = 0.12; } }
    for (const e of j.events) {
      if (e === 'hit') { g.sfx.play('crash'); g.shake(0.3); }
      if (e === 'egg:lasertable') g.findEgg('lasertable');
      if (e === 'fail') this.fail();
      if (e === 'finish') g.sfx.play('win');
    }
    if (inLaserRoom(j)) this.cutT += dt;
  }
  debugState() {
    const j = this.j, wx = j.dist + PX;
    const next = j.pillars.find(p => p.x + PILLAR_W > wx - 8);
    return { phase: this.phase, y: j.y, vy: j.vy, dist: j.dist, hp: j.hp, next: next ? { dx: next.x - wx, gapY: next.gapY, gapH: next.gapH } : null };
  }
  render(g) {
    const j = this.j, t = this.t, cam = Math.floor(j.dist);
    const room = j.dist + W > LASER_ROOM.start && j.dist < LASER_ROOM.end;
    // cave background with parallax
    g.clear(C.RD0);
    for (let k = 0; k < 8; k++) { const x = ((k * 61 - cam * 0.3) % 400 + 400) % 400 - 40; g.tri(x, 0, x + 30, 0, x + 15, 40 + (k % 3) * 10, C.OL0); g.tri(x + 10, H, x + 50, H, x + 30, 120 - (k % 2) * 16, C.OL0); }
    // lair interior for the laser room
    if (room) {
      const lx = LASER_ROOM.start - cam, rw = LASER_ROOM.end - LASER_ROOM.start;
      g.rect(lx, 0, rw, H, C.NV0);
      for (let x = lx; x < lx + rw; x += 20) g.rect(x, 0, 1, H, C.NV1);
      g.rect(lx, 30, rw, 2, C.GY1);
      // laser table
      const tx = LASER_ROOM.tableX - cam;
      g.rect(tx, FLOOR - 8, LASER_ROOM.tableW, 6, C.GD1); g.rect(tx + 4, FLOOR - 2, 6, 14, C.GY1); g.rect(tx + LASER_ROOM.tableW - 10, FLOOR - 2, 6, 14, C.GY1);
      g.rect(tx + LASER_ROOM.tableW / 2 - 6, FLOOR - 26, 12, 8, C.GY1); g.rect(tx + LASER_ROOM.tableW / 2 - 1, FLOOR - 18, 2, 2, C.RD2);
      if (Math.floor(t * 8) % 2) g.line(tx + LASER_ROOM.tableW / 2, FLOOR - 17, tx + 20 + ((t * 40) % 70), FLOOR - 9, C.RD2);
      // Dr. Monologue on his balcony, cut off as usual
      const mx = lx + 260;
      g.rect(mx - 30, 52, 70, 4, C.GY1);
      portrait(g, mx - 16, 20, 'mono', { mood: 'annoyed', talk: this.cutT < 3, t });
      const line = 'No, Mr Pattinson, I expect you to';
      const shown = line.slice(0, Math.floor(this.cutT * 18));
      g.panel(mx - 110, 60, 160, 14, C.WH0, C.OL0);
      g.text(shown + (shown.length >= line.length ? '—' : ''), mx - 106, 63, { color: C.SIL });
    }
    // pillars (stalactites and stalagmites)
    for (const p of j.pillars) {
      const x = p.x - cam;
      if (x < -PILLAR_W - 4 || x > W + 4) continue;
      const [top, bot] = pillarRects(p);
      outlined(g, () => {
        g.rect(x, 0, PILLAR_W, top.h - 6, C.NV0); g.tri(x, top.h - 6, x + PILLAR_W, top.h - 6, x + PILLAR_W / 2, top.h, C.NV0);
        g.rect(x, bot.y + 6, PILLAR_W, H, C.NV0); g.tri(x, bot.y + 6, x + PILLAR_W, bot.y + 6, x + PILLAR_W / 2, bot.y, C.NV0);
      });
      g.rect(x + 3, 0, 3, top.h - 8, C.NV1); g.rect(x + 3, bot.y + 8, 3, H, C.NV1);
      g.px(x + 9, top.h - 10, C.OR1); g.px(x + 12, bot.y + 12, C.OR1);
    }
    // lava floor
    g.rect(0, FLOOR + 6, W, H, C.OR1);
    for (let x = -(cam % 12); x < W; x += 12) { g.rect(x, FLOOR + 6, 6, 2, C.GD2); g.rect(x + 3 + Math.floor(Math.sin(t * 3 + x) * 2), FLOOR + 12, 3, 2, C.RD1); }
    g.rect(0, FLOOR + 4, W, 2, C.SIL);
    g.rect(0, 0, W, CEIL - 6, C.SIL);
    // exit sky at the end
    const ex = j.length + PX - cam;
    if (ex < W + 40) { g.rect(ex, 0, W, H, C.OR1); g.bands(ex, 0, W, [C.PU1, C.PK1, C.OR1], 30); }
    // Rob with jetpack
    const blink = j.invuln > 0 && Math.floor(t * 12) % 2 === 0;
    const ry = Math.floor(j.y) + 13;
    if (!blink) {
      outlined(g, () => { g.rect(PX - 9, ry - 16, 5, 10, C.GY1); });
      g.rect(PX - 8, ry - 15, 3, 2, C.TB2);
      if (this.thrusting || j.finished) { g.rect(PX - 9, ry - 6, 5, 3 + (Math.floor(t * 20) % 3), C.OR1); g.rect(PX - 8, ry - 6, 3, 2, C.GD2); }
      figure(g, PX, ry, 'rob', { pose: this.thrusting ? 'cheer' : 'stand', t, sparkle: this.game.save.sparkle });
    }
    // HUD
    g.rect(0, 0, W, 12, C.SIL);
    this.hearts(g, 4, 3, j.hp, j.maxHp);
    this.progress(g, 70, 4, 170, j.dist / j.length, 'EXIT');
  }
}
