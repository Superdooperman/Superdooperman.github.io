// Mission 1: Monte Carlo higher/lower card duel. Read the cat's tail!
import * as C from '../engine/palette.js';
import { W, H } from '../engine/gfx.js';
import { drawButton } from '../engine/ui.js';
import { LevelScene } from './level.js';
import { portrait, catSprite } from '../art/chars.js';
import { casino, feltTable, goldStatue } from '../art/sets.js';
import { card, chips, martini } from '../art/props.js';
import { newDuel, guess } from '../logic/cards.js';
import { MONOLOGUES, ROB_RIGHT, ROB_WRONG } from '../data/script.js';

export class MonteScene extends LevelScene {
  constructor(game, deps) { super(game, deps, 0); }
  setup() {
    this.duel = newDuel(this.rng, { assist: this.assist });
    this.sub = 'guess'; this.st = 0; this.mono = MONOLOGUES[Math.floor(this.rng() * MONOLOGUES.length)];
    this.monoChars = 0; this.cut = false; this.react = ''; this.laser = 0; this.deckCut = false;
  }
  playTouch() { return { dirs: 'ud', labels: { up: 'HIGHER', down: 'LOWER' }, x: 'X' }; }
  tickIdle(dt) { this.monoChars += dt * 30; }
  choose(dir) {
    const res = guess(this.duel, dir, this.rng);
    if (!res) return;
    this.sub = 'reveal'; this.st = 0; this.cut = true;
    this.game.sfx.play('card'); this.game.sfx.play('cut');
    this.react = res.correct ? ROB_RIGHT[res.round % ROB_RIGHT.length] : ROB_WRONG[res.round % ROB_WRONG.length];
    setTimeout(() => this.game.sfx.play(res.correct ? 'good' : 'bad'), 250);
  }
  tick(dt) {
    const g = this.game, inp = g.input;
    this.st += dt;
    this.monoChars += dt * 30;
    if (this.laser > 0) this.laser -= dt;
    if (g.clicked('egg-statue')) g.findEgg('statue');
    if (g.clicked('egg-martini')) g.findEgg('martini');
    if (inp.hit('x') || g.clicked('watch')) { this.laser = 0.6; this.deckCut = true; g.sfx.play('gadget'); g.findEgg('watch'); }
    if (this.sub === 'guess') {
      if (inp.hit('up') || g.clicked('btn-higher')) this.choose('up');
      else if (inp.hit('down') || g.clicked('btn-lower')) this.choose('down');
    } else if (this.sub === 'reveal' && this.st > 1.3) {
      if (this.duel.over) { if (this.duel.winner === 'you') this.win(); else this.fail(); return; }
      this.sub = 'guess'; this.st = 0; this.cut = false; this.monoChars = 0;
      this.mono = MONOLOGUES[(MONOLOGUES.indexOf(this.mono) + 1) % MONOLOGUES.length];
    }
  }
  debugState() {
    const d = this.duel;
    return { phase: this.phase, sub: this.sub, tell: d.tell, cur: d.cur, you: d.you, him: d.him, over: d.over, winner: d.winner };
  }
  render(g) {
    const t = this.t, d = this.duel, game = this.game;
    casino(g, t);
    goldStatue(g, 30, 108, t);
    game.button('egg-statue', 18, 74, 24, 36, 'statue', { hidden: true });
    // Dr. Monologue behind the table
    portrait(g, 128, 30, 'mono', { scale: 2, mood: this.phase === 'failed' ? 'happy' : this.cut ? 'shock' : 'annoyed', talk: !this.cut && this.phase !== 'failed', t });
    feltTable(g, 96);
    chips(g, 92, 132, 5); chips(g, 102, 134, 3, C.TB1); chips(g, 226, 132, 6, C.GD1); chips(g, 236, 135, 2);
    martini(g, 266, 128, { glint: Math.floor(t * 2) % 3 === 0 });
    game.button('egg-martini', 256, 112, 20, 20, 'martini', { hidden: true });
    // the cat: the TELL. Sits on the table edge, big enough to read.
    const tail = this.phase === 'play' && this.sub === 'guess' ? d.tell : 'idle';
    g.push(212, 112, 2); catSprite(g, 0, 0, { t, tail }); g.pop();
    if (this.assist && tail !== 'idle') {
      g.panel(226, 62, 16, 14, C.WH0, C.OL0);
      g.text(tail === 'up' ? '▲' : '▼', 234, 66, { align: 'center', color: C.CG1 });
    }
    // cards: your current card (face up) and the dealer's next card (face down until reveal)
    const revealing = this.sub === 'reveal';
    if (this.deckCut) { g.rect(90, 104, 10, 14, C.RD0); g.rect(91, 112, 8, 1, C.RD2); g.rect(100, 106, 8, 12, C.RD0); }
    else card(g, 92, 104, 0, 0, { back: true, w: 14, h: 18 });
    const prev = revealing && d.last ? d.last.from : d.cur;
    card(g, 128, 100, prev, revealing ? (d.suit + 1) % 4 : d.suit);
    if (revealing && d.last) card(g, 170, 100, d.last.to, d.suit);
    else card(g, 170, 100, 0, 0, { back: true });
    g.text('YOURS', 139, 133, { align: 'center', color: C.GD2, outline: C.SIL });
    g.text('NEXT', 181, 133, { align: 'center', color: C.GD2, outline: C.SIL });
    if (revealing && d.last) {
      const ok = d.last.correct;
      g.text(ok ? 'CORRECT!' : 'WRONG!', 160, 88, { align: 'center', scale: 2, color: ok ? C.CG2 : C.RD2, outline: C.SIL });
    }
    // monologue bubble (always cut off)
    const txt = this.mono.replace('—', '');
    const shown = this.cut ? txt.slice(0, Math.floor(this.monoChars)) + '—' : txt.slice(0, Math.floor(this.monoChars));
    g.panel(30, 3, 260, 23, C.WH0, C.OL0);
    g.tri(150, 26, 160, 26, 156, 31, C.WH0);
    g.para(shown || '...', 35, 6, 250, { color: C.SIL, lh: 9 });
    // scores
    this.score(g, 6, 34, 'ROB', d.you, C.GD2);
    this.score(g, 252, 34, 'DR. M', d.him, C.RD2);
    // back of Rob's head (over-the-shoulder view)
    g.ellipse(160, 182, 22, 14, C.HR0); g.ellipse(166, 170, 12, 6, C.HR0); g.rect(150, 166, 6, 3, C.SK0);
    g.rect(138, 176, 44, 4, C.SIL);
    if (game.save.sparkle) { g.px(150 + Math.floor(t * 20) % 20, 172, C.WH0); }
    if (this.laser > 0) { g.line(176, 170, 99, 112, C.RD2); g.px(99, 112, C.WH0); }
    if (this.react && revealing) { g.panel(186, 150, measureLen(this.react) + 8, 12, C.SIL, C.GY1); g.text(this.react, 190, 153, { color: C.WH0 }); }
    // buttons
    if (this.phase === 'play' && this.sub === 'guess') {
      drawButton(game, g, 'btn-higher', 8, 146, 76, 15, '▲ HIGHER');
      drawButton(game, g, 'btn-lower', 8, 163, 76, 15, '▼ LOWER');
      game.button('watch', 140, 160, 40, 20, 'watch', { hidden: true });
    }
  }
  score(g, x, y, label, n, c) {
    g.panel(x, y, 62, 20, C.SIL, C.GD0);
    g.text(label, x + 4, y + 3, { color: c });
    for (let i = 0; i < 4; i++) { g.circle(x + 8 + i * 12, y + 14, 3, C.GD0); if (i < n) g.circle(x + 8 + i * 12, y + 14, 2, c); }
  }
}
import { measure } from '../engine/font.js';
const measureLen = s => measure(s);
