// Shared mission flow: ready card -> play -> win banner -> audition, or fail -> retry / Q's Assist.
import * as C from '../engine/palette.js';
import { W, H } from '../engine/gfx.js';
import { Menu, modal } from '../engine/ui.js';
import { LEVELS } from '../logic/levels.js';
import { completeLevel, recordFail, assistOn, setAssist } from '../logic/save.js';
import { makeRng } from '../logic/rng.js';
import { CONTROL_HINTS, TOUCH_HINTS, FAILS, WINS, ASSIST_LINE } from '../data/script.js';

export class LevelScene {
  constructor(game, deps, idx) {
    this.game = game; this.deps = deps; this.idx = idx; this.L = LEVELS[idx];
    this.name = 'level:' + this.L.id; this.music = 'level'; this.pausable = true;
    this.t = 0; this.seed = 1 + Math.floor(Math.random() * 1e6);
  }
  enter() { this.reset(); }
  get assist() { return assistOn(this.game.save, this.idx); }
  reset() {
    this.phase = 'ready'; this.pt = 0; this.failMenu = null; this.t = 0;
    this.rng = makeRng(this.seed++);
    this.setup();
    this.game.touchChanged();
  }
  restart() { this.reset(); }
  quitToMap() { this.game.go(() => this.deps.map(this.game, { select: this.idx })); }
  setPhase(p) { this.phase = p; this.pt = 0; this.game.touchChanged(); }
  get touch() {
    if (this.phase === 'play') return this.playTouch();
    if (this.phase === 'ready') return { dirs: 'none', act: 'GO!' };
    if (this.phase === 'won') return { dirs: 'none', act: 'NEXT' };
    return { dirs: 'ud', act: 'OK' };
  }
  playTouch() { return { dirs: 'all', act: 'ACT' }; }

  win() {
    if (this.phase === 'won') return;
    completeLevel(this.game.save, this.idx);
    this.game.persist();
    if (!this.game.music.sting()) this.game.sfx.play('win'); // music sting, or the SFX jingle if it can't play
    this.setPhase('won');
  }
  fail() {
    if (this.phase !== 'play') return;
    const g = this.game;
    const { fails, offerAssist } = recordFail(g.save, this.idx);
    g.persist();
    g.sfx.play('lose'); g.shake(0.3);
    if (fails >= 2) g.findEgg('otherfellow');
    const items = [{ id: 'retry', label: 'RETRY', onSelect: () => this.reset() }];
    if (offerAssist) items.unshift({ id: 'assist', label: 'TRY WITH Q\'S ASSIST', onSelect: () => { setAssist(g.save, this.idx, true); g.persist(); this.reset(); } });
    items.push({ id: 'fail-map', label: 'BACK TO MAP', onSelect: () => this.quitToMap() });
    this.failMenu = new Menu(items, { w: 140, h: 13, gap: 3 });
    this.offerAssist = offerAssist;
    this.setPhase('failed');
  }
  toAudition() {
    const g = this.game;
    g.go(() => this.deps.audition(g, this.idx), { title: 'AUDITION', sub: CHARS_NAME(this.L.candidate), field: C.FIELDS[(this.idx + 2) % 4], sil: this.L.candidate, pose: 'cheer', sil2: 'rob' });
  }

  update(dt) {
    this.t += dt; this.pt += dt;
    const g = this.game, inp = g.input;
    if (this.phase === 'ready') {
      this.tickIdle && this.tickIdle(dt);
      if (this.pt > 2.2 || (this.pt > 0.25 && (inp.hit('act') || g.clicked('ready')))) { inp.consume('act'); this.setPhase('play'); g.sfx.play('select'); }
    } else if (this.phase === 'play') {
      this.tick(dt);
    } else if (this.phase === 'won') {
      this.tickWon && this.tickWon(dt);
      if (this.pt > 3.2 || (this.pt > 0.6 && (inp.hit('act') || g.clicked('won')))) { inp.consume('act'); this.toAudition(); this.phase = 'leaving'; }
    } else if (this.phase === 'failed') {
      this.failMenu.update(g);
    }
  }

  draw(g) {
    this.render(g);
    const game = this.game;
    if (this.assist && this.phase === 'play') g.text('Q\'S ASSIST', 4, H - 9, { color: C.TB2 });
    if (this.phase === 'ready') {
      game.button('ready', 0, 0, W, H, 'start');
      const m = modal(g, 260, 58, `MISSION ${this.idx + 1}: ${this.L.name}`, { dim: false, y: 52 });
      const touch = game.input.lastDevice === 'touch' || game.touchVisible;
      g.para(touch ? TOUCH_HINTS[this.L.id] : CONTROL_HINTS[this.L.id], m.x + 8, m.y + 20, m.w - 16, { color: C.WH0, align: 'center', lh: 9 });
      if (this.assist) g.text('Q\'s Assist is ON: slower and gentler.', W / 2, m.y + 38, { align: 'center', color: C.TB2 });
      if (Math.floor(this.pt * 3) % 2 === 0) g.text('GET READY!', W / 2, m.y + 48, { align: 'center', color: C.GD2 });
    }
    if (this.phase === 'won' || this.phase === 'leaving') {
      game.button('won', 0, 0, W, H, 'continue');
      const k = Math.min(1, this.pt * 4);
      g.rect(0, 70, W, Math.floor(40 * k), C.SIL);
      g.rect(0, 70, W, 1, C.GD1); g.rect(0, 70 + Math.floor(40 * k), W, 1, C.GD1);
      if (k >= 1) {
        g.text('MISSION COMPLETE', W / 2, 75, { align: 'center', scale: 2, color: C.GD2, outline: C.GD0 });
        g.text(WINS[this.L.id], W / 2, 97, { align: 'center', color: C.WH0 });
      }
    }
    if (this.phase === 'failed') {
      const h = this.failMenu.height() + (this.offerAssist ? 62 : 50);
      const m = modal(g, 240, h, 'MISSION FAILED');
      g.para(FAILS[this.L.id], m.x + 8, m.y + 18, m.w - 16, { color: C.WH0, align: 'center', lh: 9 });
      let y = m.y + 38;
      if (this.offerAssist) { g.para(ASSIST_LINE, m.x + 8, y - 1, m.w - 16, { color: C.TB2, align: 'center', lh: 9 }); y += 20; }
      this.failMenu.draw(game, g, m.x + 50, y);
    }
  }

  // HUD helpers
  hearts(g, x, y, hp, max) { for (let i = 0; i < max; i++) g.text('♥', x + i * 7, y, { color: i < hp ? C.PK1 : C.NV1, outline: C.SIL }); }
  progress(g, x, y, w, k, label) {
    g.rect(x - 1, y - 1, w + 2, 6, C.SIL); g.rect(x, y, w, 4, C.NV0); g.rect(x, y, Math.floor(w * Math.min(1, k)), 4, C.GD2);
    if (label) g.text(label, x + w + 4, y - 2, { color: C.WH0, outline: C.SIL });
  }
}

import { CHARS } from '../art/chars.js';
const CHARS_NAME = id => CHARS[id].name;
