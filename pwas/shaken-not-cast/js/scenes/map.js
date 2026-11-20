// World map between missions. Stylised, borderless, apolitical blobs.
import * as C from '../engine/palette.js';
import { W, H } from '../engine/gfx.js';
import { drawButton } from '../engine/ui.js';
import { figure, portrait, CHARS } from '../art/chars.js';
import { clapper } from '../art/props.js';
import { LEVELS, CASTING } from '../logic/levels.js';
import { isUnlocked, castingUnlocked, nextLevel } from '../logic/save.js';
import { eggCount, EGG_TOTAL } from '../logic/eggs.js';
import { endingCount, ENDING_TOTAL } from '../logic/endings.js';

const NODES = [...LEVELS.map((l, i) => ({ ...l, i })), { ...CASTING, i: 5 }];

export class MapScene {
  constructor(game, deps, o = {}) {
    this.game = game; this.deps = deps; this.t = 0; this.name = 'map'; this.music = 'map';
    this.pausable = true; this.touch = { dirs: 'all', act: 'GO' };
    const s = game.save;
    this.sel = o.select ?? Math.min(nextLevel(s), 5);
    this.robAt = { ...NODES[this.sel].map };
    this.worm = 0; this.bat = 0; this.safari = 0;
  }
  quitToTitle() { this.game.go(() => this.deps.title(this.game)); }
  unlocked(i) { return i === 5 ? castingUnlocked(this.game.save) : isUnlocked(this.game.save, i); }
  launch(i) {
    const g = this.game;
    if (!this.unlocked(i)) { g.sfx.play('bad'); g.toast('LOCKED', 'Finish the previous mission first.', { small: true }); return; }
    g.sfx.play('select');
    if (i === 5) g.go(() => this.deps.casting(g), { title: 'CASTING CALL', sub: 'Choose wisely. Choose quickly.', field: C.PK1, sil: 'rob', pose: 'stand', sil2: 'cat' });
    else {
      const L = LEVELS[i];
      g.go(() => this.deps.briefing(g, i), { title: L.name, sub: `Mission ${i + 1}: ${L.game}`, field: C.FIELDS[i % 4], sil: 'rob', sil2: L.candidate });
    }
  }
  update(dt) {
    this.t += dt;
    const g = this.game, inp = g.input;
    const order = [0, 1, 2, 3, 4, 5];
    if (inp.hit('right') || inp.hit('down')) { this.sel = order[(this.sel + 1) % 6]; g.sfx.play('blip'); }
    if (inp.hit('left') || inp.hit('up')) { this.sel = order[(this.sel + 5) % 6]; g.sfx.play('blip'); }
    for (const n of NODES) if (g.clicked('node-' + n.id)) { if (this.sel === n.i) this.launch(n.i); else { this.sel = n.i; g.sfx.play('blip'); } }
    if (g.clicked('map-go') || inp.hit('act')) { inp.consume('act'); this.launch(this.sel); }
    if (g.clicked('map-menu')) g.pause();
    // eggs
    if (g.clicked('egg-sandworm')) { this.worm = 3; g.sfx.play('crash'); g.shake(0.4); g.findEgg('sandworm'); }
    if (g.clicked('egg-batcloud')) { this.bat = 4; g.findEgg('batcloud'); }
    if (g.clicked('egg-safari')) { this.safari = 2; g.findEgg('safari'); }
    if (g.clicked('egg-jetpack')) { g.findEgg('jetpack'); }
    this.worm = Math.max(0, this.worm - dt); this.bat = Math.max(0, this.bat - dt); this.safari = Math.max(0, this.safari - dt);
    // walk Rob's token toward the selected node
    const tgt = NODES[this.sel].map;
    this.robAt.x += Math.sign(tgt.x - this.robAt.x) * Math.min(Math.abs(tgt.x - this.robAt.x), 160 * dt);
    this.robAt.y += Math.sign(tgt.y - this.robAt.y) * Math.min(Math.abs(tgt.y - this.robAt.y), 160 * dt);
  }
  drawWorld(g, t) {
    g.clear(C.TB0);
    for (let y = 18; y < 140; y += 8) for (let x = (y * 3) % 16; x < W; x += 16) if ((x + y + Math.floor(t * 2) * 4) % 32 < 4) g.rect(x, y, 3, 1, C.TB1);
    const land = (pts) => pts.forEach(([x, y, rx, ry]) => g.ellipse(x, y, rx, ry, C.CG1));
    const shore = (pts) => pts.forEach(([x, y, rx, ry]) => g.ellipse(x, y, rx + 2, ry + 2, C.TB2));
    const west = [[46, 44, 26, 20], [60, 66, 18, 14], [70, 112, 14, 22], [80, 132, 8, 8]];
    const mid = [[150, 52, 30, 20], [132, 42, 8, 8], [168, 104, 26, 30], [158, 72, 12, 6]];
    const east = [[236, 50, 50, 26], [276, 80, 18, 12], [292, 132, 14, 9]];
    shore([...west, ...mid, ...east]);
    land([...west, ...mid, ...east]);
    // highlights, desert, snow
    g.ellipse(40, 36, 12, 6, C.CG2); g.ellipse(230, 42, 22, 8, C.CG2);
    g.ellipse(165, 94, 16, 9, C.GD2); g.ellipse(160, 92, 8, 4, C.GD1); // desert
    g.tri(152, 60, 160, 50, 168, 60, C.WH0); g.tri(160, 60, 166, 54, 172, 60, C.WH0); // alps
    // little islands
    g.ellipse(66, 102, 7, 4, C.TB2); g.ellipse(66, 102, 5, 3, C.GD2); g.rect(66, 95, 1, 6, C.HR0); g.rect(63, 95, 7, 1, C.CG1);
    g.ellipse(252, 120, 11, 5, C.TB2); g.ellipse(252, 120, 9, 4, C.OL0); g.tri(244, 120, 252, 108, 260, 120, C.SIL); g.rect(250, 108, 5, 2, C.OR1);
    if (Math.floor(t * 3) % 2) g.px(252, 104, C.OR1); else g.px(253, 102, C.GD2);
    g.ellipse(100, 36, 9, 4, C.TB2); g.ellipse(100, 36, 7, 3, C.CG1);
    // cloud with (secret) bat signal
    const cx = 210 + Math.floor(Math.sin(t / 3) * 6);
    g.ellipse(cx, 26, 14, 5, C.WH0); g.ellipse(cx + 8, 22, 8, 5, C.WH0); g.ellipse(cx - 8, 24, 6, 4, C.TB3);
    if (this.bat > 0) { g.ellipse(cx, 25, 8, 4, C.GD2); g.tri(cx - 6, 24, cx, 24, cx - 3, 27, C.SIL); g.tri(cx, 24, cx + 6, 24, cx + 3, 27, C.SIL); g.rect(cx - 1, 23, 3, 3, C.SIL); g.px(cx - 1, 22, C.SIL); g.px(cx + 1, 22, C.SIL); }
    this.game.button('egg-batcloud', cx - 16, 16, 34, 14, 'cloud', { hidden: true });
    // sandworm
    this.game.button('egg-sandworm', 152, 86, 26, 14, 'desert', { hidden: true });
    if (this.worm > 0) {
      const up = Math.min(1, (3 - this.worm) * 3) * Math.min(1, this.worm * 2);
      const hgt = Math.floor(18 * up);
      g.rect(162, 96 - hgt, 8, hgt, C.GD0); g.rect(163, 96 - hgt, 6, hgt, C.SK1);
      g.ellipse(166, 96 - hgt, 6, 3, C.GD0); g.ellipse(166, 96 - hgt, 4, 2, C.SIL);
      for (let k = 0; k < 4; k++) g.px(162 + k * 2, 96 - hgt + 2, C.WH0);
    }
    // safari tourist
    const sx = 182 + Math.floor(Math.sin(t / 2) * 3);
    figure(g, sx, 132, 'quentin', { pose: this.safari > 0 ? 'cheer' : 'walk', t });
    g.ellipse(sx, 103, 6, 2, C.GD1);
    this.game.button('egg-safari', sx - 8, 100, 16, 34, 'tourist', { hidden: true });
    // jetpack flyer crossing the sky every 14s
    const jt = (t % 14) / 14;
    if (jt < 0.5) {
      const jx = Math.floor(-20 + jt * 2 * (W + 40)), jy = 24 + Math.floor(Math.sin(jt * 20) * 4);
      g.rect(jx - 3, jy - 4, 6, 7, C.GY1); g.circle(jx, jy - 7, 3, C.SK2); g.rect(jx - 3, jy - 10, 6, 2, C.HR0);
      g.rect(jx - 3, jy + 3, 2, 3 + (Math.floor(t * 10) % 2), C.OR1); g.rect(jx + 1, jy + 3, 2, 3, C.GD2);
      this.game.button('egg-jetpack', jx - 8, jy - 14, 16, 22, 'jetpack', { hidden: true });
    }
  }
  draw(g) {
    const t = this.t, game = this.game, s = game.save;
    this.drawWorld(g, t);
    // routes
    for (let k = 0; k < NODES.length - 1; k++) {
      const a = NODES[k].map, b = NODES[k + 1].map;
      const done = k < 5 ? s.done[k] : false;
      const n = 14;
      for (let j = 1; j < n; j++) if (j % 2) g.px(Math.round(a.x + ((b.x - a.x) * j) / n), Math.round(a.y + ((b.y - a.y) * j) / n), done ? C.GD2 : C.TB2);
    }
    // nodes
    NODES.forEach(n => {
      const { x, y } = n.map, open = this.unlocked(n.i), done = n.i < 5 && s.done[n.i], sel = this.sel === n.i;
      game.button('node-' + n.id, x - 9, y - 9, 18, 18, n.name);
      if (sel) g.ring(x, y, 9 + (Math.floor(t * 4) % 2), C.GD2);
      if (n.i === 5) { clapper(g, x - 8, y - 4); if (!open) g.text('?', x, y - 2, { color: C.GD2, align: 'center' }); return; }
      g.circle(x, y, 6, open ? C.GD1 : C.NV1);
      g.circle(x, y, 4, done ? C.CG2 : open ? C.SIL : C.NV0);
      g.text(done ? '★' : String(n.i + 1), x + (done ? 0 : 1), y - 3, { align: 'center', color: done ? C.GD2 : open ? C.GD2 : C.GY1 });
    });
    figure(g, Math.round(this.robAt.x), Math.round(this.robAt.y) - 5, 'rob', { pose: 'stand', t, sparkle: s.sparkle });
    // top bar
    g.rect(0, 0, W, 14, C.SIL); g.rect(0, 14, W, 1, C.GD1);
    g.text('WORLD MAP', 4, 4, { color: C.GD2 });
    g.text(`Easter Eggs Found ${eggCount(s)}/${EGG_TOTAL}`, 70, 4, { color: C.WH0 });
    g.text(`Endings ${endingCount(s)}/${ENDING_TOTAL}`, 196, 4, { color: C.PK1 });
    drawButton(game, g, 'map-menu', W - 52, 1, 34, 12, 'MENU', { fill: C.OL0 });
    // info panel
    const n = NODES[this.sel], open = this.unlocked(n.i);
    g.rect(0, 140, W, 40, C.SIL); g.rect(0, 140, W, 1, C.GD1);
    if (n.i < 5) {
      const L = LEVELS[n.i], done = s.done[n.i];
      g.rect(4, 144, 34, 34, C.FIELDS[n.i % 4]);
      if (done) portrait(g, 5, 145, L.candidate, { mood: 'happy' });
      else { g.sil = C.SIL; portrait(g, 5, 145, L.candidate); g.sil = null; g.text('?', 21, 156, { color: C.WH0, align: 'center', scale: 2 }); }
      g.text(`${n.i + 1}. ${L.name}`, 44, 145, { color: C.GD2, scale: 1 });
      g.text(L.game, 44, 156, { color: C.WH0 });
      g.text(done ? `Auditioned: ${CHARS[L.candidate].name} ★` : open ? 'Audition: ???' : 'LOCKED: finish the last mission', 44, 167, { color: done ? C.CG2 : open ? C.TB3 : C.GY1 });
    } else {
      g.rect(4, 144, 34, 34, C.PK1); clapper(g, 13, 160);
      g.text('CASTING CALL', 44, 145, { color: C.GD2 });
      g.text('Pick Rob\'s co-star. 7 endings!', 44, 156, { color: C.WH0 });
      g.text(open ? `Endings found: ${endingCount(s)}/${ENDING_TOTAL}` : 'LOCKED: complete all 5 missions', 44, 167, { color: open ? C.PK1 : C.GY1 });
    }
    drawButton(game, g, 'map-go', W - 58, 150, 50, 18, open ? (n.i < 5 && s.done[n.i] ? 'REPLAY' : 'GO ▶') : 'LOCKED', { focus: open, disabled: !open });
  }
}
