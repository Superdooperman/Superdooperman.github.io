// Title screen: Binder-style colour fields, big-head Rob, gold type, menu.
import * as C from '../engine/palette.js';
import { W, H } from '../engine/gfx.js';
import { Menu, drawButton, modal } from '../engine/ui.js';
import { portrait, figure } from '../art/chars.js';
import { martini } from '../art/props.js';
import { eggCount, EGG_TOTAL, matchCode } from '../logic/eggs.js';
import { endingCount, ENDING_TOTAL } from '../logic/endings.js';
import { newGame, levelsDone } from '../logic/save.js';
import { VERSION } from '../version.js';
import { SettingsOverlay, ControlsOverlay, EggsOverlay, CreditsScene } from './menus.js';

export class TitleScene {
  constructor(game, deps) {
    this.game = game; this.deps = deps; this.t = 0; this.name = 'title'; this.music = 'title';
    this.touch = { dirs: 'ud', act: 'OK' };
    this.brow = 0; this.taps = []; this.confirm = null;
    const s = game.save;
    const hasProgress = s.started && (levelsDone(s) > 0 || s.done.some(Boolean) || s.started);
    this.menu = new Menu([
      { id: 'new', label: 'NEW GAME', onSelect: () => (hasProgress && levelsDone(s) > 0 ? this.askNew() : this.startNew()) },
      { id: 'continue', label: 'CONTINUE', disabled: !hasProgress, onSelect: () => game.go(() => deps.map(game), { title: 'WORLD MAP', sub: 'Pick your next mission', field: C.TB1 }) },
      { id: 'controls', label: 'CONTROLS', onSelect: () => game.pushOverlay(new ControlsOverlay(game)) },
      { id: 'settings', label: 'SETTINGS', onSelect: () => game.pushOverlay(new SettingsOverlay(game)) },
      { id: 'eggs', label: 'EASTER EGGS', onSelect: () => game.pushOverlay(new EggsOverlay(game)) },
      { id: 'credits', label: 'CREDITS', onSelect: () => game.go(() => new CreditsScene(game, () => new TitleScene(game, deps))) },
    ], { w: 100, h: 12, gap: 3 });
    if (hasProgress) this.menu.i = 1;
  }
  askNew() {
    this.confirm = { i: 1 };
  }
  startNew() {
    const g = this.game;
    g.save = newGame(g.save); g.persist();
    g.go(() => this.deps.intro(g), { title: 'SHAKEN, NOT CAST', sub: 'Rob is the new 007. He needs a co-star.', field: C.PU1, sil: 'rob', pose: 'stand' });
  }
  toggleSparkle() {
    const g = this.game;
    g.save.sparkle = !g.save.sparkle; g.persist();
    g.sfx.play('egg');
    if (!g.findEgg('sparkle')) g.toast(g.save.sparkle ? 'SPARKLE MODE ON' : 'SPARKLE MODE OFF', '', { small: true });
  }
  update(dt) {
    this.t += dt;
    const g = this.game, inp = g.input;
    if (this.brow > 0) this.brow -= dt;
    if (this.confirm) {
      if (inp.hit('left') || inp.hit('right') || inp.hit('up') || inp.hit('down')) this.confirm.i ^= 1;
      const yes = g.clicked('confirm-yes') || (inp.hit('act') && this.confirm.i === 0);
      const no = g.clicked('confirm-no') || (inp.hit('act') && this.confirm.i === 1) || inp.hit('pause');
      inp.consume('act');
      if (yes) { this.confirm = null; this.startNew(); } else if (no) { this.confirm = null; g.sfx.play('back'); }
      return;
    }
    if (g.clicked('egg-eyebrow')) { this.brow = 2.5; g.sfx.play('blip'); g.findEgg('eyebrow'); }
    if (g.clicked('rob-face')) {
      this.taps = this.taps.filter(x => this.t - x < 3); this.taps.push(this.t);
      g.sfx.play('blip');
      if (this.taps.length >= 5) { this.taps = []; this.toggleSparkle(); }
    }
    if (matchCode(inp.typed, 'SPARKLE')) { inp.typed = ''; this.toggleSparkle(); }
    this.menu.update(g);
  }
  draw(g) {
    const t = this.t;
    const fi = Math.floor(t / 3.5) % 4, field = C.FIELDS[fi];
    g.clear(field);
    // rotating concentric rings (original design)
    for (let i = 0; i < 7; i++) g.ring(250, 80, 14 + i * 16 + ((t * 12) % 16), i % 2 ? C.SIL : C.GD1, 2);
    // silhouettes dancing along the bottom
    g.sil = C.SIL;
    for (let i = 0; i < 6; i++) figure(g, 160 + i * 28 + Math.floor(Math.sin(t + i) * 3), 166, ['viva', 'dunya', 'flo', 'marlowe', 'zee', 'cat'][i], { pose: i % 2 ? 'cheer' : 'walk', t: t + i, flip: i % 2 === 1 });
    martini(g, 300, 30); martini(g, 194, 18);
    g.sil = null;
    g.rect(0, 166, W, 14, C.SIL);
    // big-head Rob
    const rx = 198, ry = 22;
    portrait(g, rx, ry, 'rob', { scale: 3, mood: this.brow > 0 ? 'eyebrow' : 'brood', t, sparkle: this.game.save.sparkle });
    this.game.button('rob-face', rx + 24, ry + 30, 48, 50, 'rob', { hidden: true });
    this.game.button('egg-eyebrow', rx + 54, ry + 24, 18, 12, 'eyebrow', { hidden: true });
    // title type: chunky gold with dark outline + drop shadow
    g.text('SHAKEN,', 12, 8, { scale: 3, color: C.GD2, shadow: C.SIL });
    g.text('NOT CAST', 12, 34, { scale: 3, color: C.GD2, shadow: C.SIL });
    g.rect(12, 60, 140, 1, C.SIL);
    g.text('Rob is the new 007. He needs a co-star.', 12, 64, { color: C.WH0, outline: C.SIL });
    this.menu.draw(this.game, g, 22, 75);
    g.text(`Eggs ${eggCount(this.game.save)}/${EGG_TOTAL}  Endings ${endingCount(this.game.save)}/${ENDING_TOTAL}`, 4, 170, { color: C.GD1 });
    g.text(VERSION, W - 3, 170, { color: C.GY1, align: 'right' });
    if (this.confirm) {
      const m = modal(g, 200, 64, 'START A NEW GAME?');
      g.text('Mission progress resets.', W / 2, m.y + 20, { align: 'center', color: C.WH0 });
      g.text('Eggs and endings are kept.', W / 2, m.y + 30, { align: 'center', color: C.TB3 });
      drawButton(this.game, g, 'confirm-yes', m.x + 30, m.y + 44, 60, 13, 'YES', { focus: this.confirm.i === 0 });
      drawButton(this.game, g, 'confirm-no', m.x + 110, m.y + 44, 60, 13, 'NO', { focus: this.confirm.i === 1 });
    }
  }
}
