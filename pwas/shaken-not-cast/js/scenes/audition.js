// Audition cutscenes: the candidate out-skills Rob, then Penny's scorecard.
import * as C from '../engine/palette.js';
import { W, H } from '../engine/gfx.js';
import { Dialogue, drawButton, modal, starRow } from '../engine/ui.js';
import { figure, portrait, catSprite, CHARS } from '../art/chars.js';
import { casino, feltTable, alpsSky, londonStreet, lagoonView, volcanoView } from '../art/sets.js';
import { card, carTop, confetti, bowler, pine } from '../art/props.js';
import { LEVELS } from '../logic/levels.js';
import { AUDITIONS } from '../data/script.js';

const GROUND = 124;

const STUNTS = {
  viva(g, t) {
    casino(g, t); feltTable(g, 92);
    portrait(g, 200, 50, 'mono', { mood: t > 4 ? 'shock' : 'annoyed' });
    g.push(232, 100, 2); catSprite(g, 0, 0, { t, tail: 'up' }); g.pop();
    // card fountain arcing between her hands
    for (let i = 0; i < 9; i++) {
      const k = ((t * 1.4 + i / 9) % 1);
      const x = 96 + k * 34, y = 92 - Math.sin(k * Math.PI) * 26;
      card(g, Math.floor(x), Math.floor(y), 0, 0, { back: true, w: 7, h: 10 });
    }
    figure(g, 112, GROUND, 'viva', { pose: 'cheer', t });
    // the queen placed on the table: checkmate
    if (t > 3) { g.rect(196, 118, 6, 2, C.WH0); g.rect(197, 110, 4, 8, C.WH0); g.px(197, 108, C.WH0); g.px(199, 107, C.WH0); g.px(200, 108, C.WH0); }
  },
  dunya(g, t) {
    alpsSky(g, t);
    for (let i = 0; i < 6; i++) pine(g, 10 + i * 60, 110, 1);
    // jump loop with flips in 90 degree steps (pixel-perfect rotation)
    const k = (t % 3.2) / 3.2;
    const x = Math.floor(-20 + k * 360), y = Math.floor(GROUND - Math.max(0, Math.sin(k * Math.PI)) * 60);
    g.push(x, y - 14);
    g.ctx.rotate(Math.floor(k * 8) * (Math.PI / 2));
    figure(g, 0, 14, 'dunya', { pose: 'ski', t });
    g.rect(-9, 14, 18, 1, C.GD1);
    g.pop();
    figure(g, 268, GROUND, 'brim', { pose: 'stand', t, flip: true });
    bowler(g, 160, 30 + Math.floor(Math.sin(t * 2) * 3), false, t);
  },
  flo(g, t) {
    londonStreet(g, t);
    // drifting around Rob in a perfect circle, tyre smoke behind
    for (let i = 1; i < 6; i++) { const a = t * 2.2 - i * 0.35; g.circle(150 + Math.cos(a) * 70, GROUND - 4 + Math.sin(a) * 16, 3 + i, i % 2 ? C.GY1 : C.WH0); }
    const a = t * 2.2;
    carTop(g, Math.floor(150 + Math.cos(a) * 70), Math.floor(GROUND - 4 + Math.sin(a) * 16), 'hero');
    figure(g, 236, GROUND, 'flo', { pose: 'point', t, flip: true });
    g.rect(222, GROUND - 22, 6, 7, C.WH0); g.rect(222, GROUND - 20, 6, 5, C.RD1); g.rect(221, GROUND - 23, 8, 2, C.GD1); // jam jar
  },
  marlowe(g, t) {
    lagoonView(g, t);
    const k = t % 4;
    const x = 170;
    figure(g, 252, GROUND, 'gnasher', { pose: k < 1.5 ? 'cheer' : 'stand', t, flip: true });
    if (k < 1.5) {
      figure(g, x, GROUND, 'marlowe', { pose: 'stand', t });
      for (let i = 0; i < 26; i += 4) g.vline(x - 12 + i, GROUND - 34, 34, C.GY1);
      for (let j = 0; j < 34; j += 5) g.hline(x - 12, GROUND - 34 + j, 26, C.GY1);
    } else {
      g.push(x, GROUND - 14);
      g.ctx.rotate(Math.floor((k - 1.5) * 6) % 4 * (Math.PI / 2));
      figure(g, 0, 14, 'marlowe', { pose: 'cheer', t });
      g.pop();
      for (let i = 0; i < 26; i += 4) g.vline(x - 12 + i, GROUND - 4, 4, C.GY1);
      g.hline(x - 12, GROUND - 2, 26, C.GY1);
      if (k > 2.5) confetti(g, k, 3, { x: 130, y: 40, w: 80, h: 80 });
    }
  },
  zee(g, t) {
    volcanoView(g, t);
    // sky-writing "HI ROB" in jetpack smoke
    const msg = 'HI ROB';
    const n = Math.min(msg.length, Math.floor(t * 2));
    g.text(msg.slice(0, n), 160, 14, { align: 'center', scale: 3, color: C.WH0, outline: C.GY1 });
    const k = Math.min(1, t / 3);
    const x = t < 3 ? Math.floor(100 + k * 130) : Math.floor(230 - Math.min(1, (t - 3) / 1.5) * 20);
    const y = t < 3 ? 36 : Math.floor(36 + Math.min(1, (t - 3) / 1.5) * (GROUND - 36));
    g.rect(x - 9, y - 18, 5, 10, C.GY1);
    g.rect(x - 9, y - 8, 5, 3 + (Math.floor(t * 20) % 3), C.OR1);
    figure(g, x, y, 'zee', { pose: t < 4.5 ? 'cheer' : 'walk', t });
  },
};

export class AuditionScene {
  constructor(game, deps, idx) {
    this.game = game; this.deps = deps; this.idx = idx; this.t = 0; this.name = 'audition';
    this.music = 'lounge';
    this.L = LEVELS[idx]; this.cand = this.L.candidate; this.data = AUDITIONS[this.cand];
    this.dlg = new Dialogue(game, this.data.lines, { onDone: () => { this.card = true; this.ct = 0; game.touchChanged(); game.sfx.play('win'); } });
    this.card = false;
  }
  get touch() { return { dirs: 'none', act: this.card ? 'OK' : 'NEXT' }; }
  done() {
    const g = this.game;
    g.go(() => this.deps.map(g, { select: Math.min(this.idx + 1, 5) }), { title: 'WORLD MAP', sub: this.idx === 4 ? 'All auditions done. Casting call unlocked!' : 'Next stop...', field: C.TB1 });
    this.left = true;
  }
  update(dt) {
    this.t += dt;
    const g = this.game;
    if (this.card) {
      this.ct += dt;
      if (this.left) return;
      if (g.clicked('score-ok') || (this.ct > 0.4 && g.input.hit('act'))) { g.input.consume('act'); this.done(); }
      return;
    }
    if (g.clicked('skip')) { this.dlg.skipAll(); return; }
    this.dlg.update(dt);
  }
  draw(g) {
    const t = this.t;
    STUNTS[this.cand](g, t);
    figure(g, 40, GROUND, 'rob', { pose: 'stand', t, sparkle: this.game.save.sparkle });
    g.text('AUDITION', 4, 4, { color: C.GD2, outline: C.SIL });
    if (!this.card) {
      this.dlg.draw(g);
      drawButton(this.game, g, 'skip', W - 46, 3, 42, 12, 'SKIP ▶▶', { fill: C.OL0 });
      return;
    }
    // Penny's scorecard
    const m = modal(g, 220, 128, 'AUDITION SCORECARD', { y: 24 });
    g.rect(m.x + 8, m.y + 18, 36, 36, C.FIELDS[this.idx % 4]);
    portrait(g, m.x + 10, m.y + 20, this.cand, { mood: 'happy', t });
    const ch = CHARS[this.cand];
    g.text(ch.name, m.x + 52, m.y + 20, { color: ch.nameC });
    g.text(this.data.skill, m.x + 52, m.y + 31, { color: C.WH0 });
    this.data.scores.forEach(([k, v], i) => { g.text(k, m.x + 52, m.y + 44 + i * 10, { color: C.GY1 }); starRow(g, m.x + 100, m.y + 44 + i * 10, v); });
    g.para(this.data.robLine, m.x + 10, m.y + 78, m.w - 20, { color: C.TB3, lh: 9 });
    g.text('— scored by Penny Moneyfeather', m.x + m.w - 8, m.y + 98, { color: C.PK1, align: 'right' });
    drawButton(this.game, g, 'score-ok', m.x + m.w / 2 - 30, m.y + m.h - 18, 60, 13, 'CONTINUE', { focus: true });
  }
}
