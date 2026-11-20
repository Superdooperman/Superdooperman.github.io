// Overlays: pause, settings, controls, eggs gallery. Plus the credits scene.
import * as C from '../engine/palette.js';
import { W, H } from '../engine/gfx.js';
import { Menu, drawButton, modal } from '../engine/ui.js';
import { EGGS, eggCount, EGG_TOTAL } from '../logic/eggs.js';
import { endingCount, ENDING_TOTAL } from '../logic/endings.js';
import { CREDITS } from '../data/script.js';
import { figure } from '../art/chars.js';
import { martini } from '../art/props.js';

const MENU_TOUCH = { dirs: 'all', act: 'OK' };

export class PauseMenu {
  constructor(game, scene) {
    this.game = game; this.scene = scene; this.touch = MENU_TOUCH; this.pausesMusic = true;
    const items = [{ id: 'resume', label: 'RESUME', onSelect: () => game.popOverlay() }];
    if (scene.restart) items.push({ id: 'restart', label: 'RESTART LEVEL', onSelect: () => { game.popOverlay(); scene.restart(); } });
    items.push({ id: 'controls', label: 'CONTROLS', onSelect: () => game.pushOverlay(new ControlsOverlay(game)) });
    items.push({ id: 'settings', label: 'SETTINGS', onSelect: () => game.pushOverlay(new SettingsOverlay(game)) });
    items.push({ id: 'eggs', label: 'EASTER EGGS', onSelect: () => game.pushOverlay(new EggsOverlay(game)) });
    if (scene.quitToMap) items.push({ id: 'quit', label: 'QUIT TO MAP', onSelect: () => { game.popOverlay(); scene.quitToMap(); } });
    if (scene.quitToTitle) items.push({ id: 'title', label: 'QUIT TO TITLE', onSelect: () => { game.popOverlay(); scene.quitToTitle(); } });
    this.menu = new Menu(items, { w: 120, h: 13, gap: 3 });
  }
  onPauseKey() { this.game.popOverlay(); }
  update() { this.menu.update(this.game); }
  draw(g) {
    const h = this.menu.height() + 44;
    const m = modal(g, 160, h, 'PAUSED', { titleScale: 2 });
    this.menu.draw(this.game, g, m.x + 20, m.y + 24);
    g.text(`Easter Eggs Found ${eggCount(this.game.save)}/${EGG_TOTAL}`, W / 2, m.y + h - 13, { align: 'center', color: C.GD2 });
  }
}

export class SettingsOverlay {
  constructor(game) {
    this.game = game; this.touch = MENU_TOUCH;
    const st = game.save.settings;
    const onoff = v => (v ? 'ON' : 'OFF');
    const cyc = { auto: 'on', on: 'off', off: 'auto' };
    const apply = () => { game.applyAudioSettings(); game.persist(); game.onSettingsChanged && game.onSettingsChanged(); };
    this.items = [
      { id: 'set-touch', label: () => `TOUCH BUTTONS: ${st.touch.toUpperCase()}`, onSelect: () => { st.touch = cyc[st.touch]; apply(); } },
      { id: 'set-music', label: () => `MUSIC: ${onoff(st.music)}`, onSelect: () => { st.music = !st.music; apply(); } },
      { id: 'set-sfx', label: () => `SOUND FX: ${onoff(st.sfx)}`, onSelect: () => { st.sfx = !st.sfx; apply(); } },
      { id: 'set-mute', label: () => `MUTE ALL (M): ${onoff(st.muted)}`, onSelect: () => { st.muted = !st.muted; apply(); } },
      { id: 'set-assist', label: () => `Q'S ASSIST ALWAYS: ${onoff(st.assist)}`, onSelect: () => { st.assist = !st.assist; apply(); } },
      { id: 'set-shake', label: () => `SCREEN SHAKE: ${onoff(st.shake)}`, onSelect: () => { st.shake = !st.shake; apply(); } },
      { id: 'set-back', label: 'BACK', onSelect: () => game.popOverlay() },
    ];
    this.menu = new Menu(this.items, { w: 168, h: 13, gap: 3 });
  }
  onPauseKey() { this.game.popOverlay(); }
  update() {
    const inp = this.game.input;
    if ((inp.hit('left') || inp.hit('right')) && this.menu.focused.id !== 'set-back') this.menu.select(this.game);
    this.menu.update(this.game);
  }
  draw(g) {
    const h = this.menu.height() + 44;
    const m = modal(g, 204, h, 'SETTINGS', { titleScale: 2 });
    this.menu.draw(this.game, g, m.x + 18, m.y + 24);
    g.text('Touch AUTO = buttons only on touch screens', W / 2, m.y + h - 13, { align: 'center', color: C.GY1 });
  }
}

const PAGES = [
  { title: 'CONTROLS: EVERYWHERE', rows: [
    ['Move / choose', 'ARROWS or WASD'], ['Action / confirm', 'SPACE or ENTER'], ['Alt actions', 'X and Z'],
    ['Pause', 'P or ESC (or the II button)'], ['Mute', 'M'], ['Menus & dialogue', 'Click or tap works too'],
    ['Touch screens', 'On-screen buttons (Settings)'], ['Stuck?', 'Fail twice: Q\'s Assist'],
  ] },
  { title: 'MISSIONS 1-3', rows: [
    ['1 MONTE CARLO', 'Card duel. First to 4.'], ['  UP / DOWN', 'Next card HIGHER / LOWER'], ['  Tip', 'Cat tail UP = higher'],
    ['2 SWISS ALPS', 'Ski chase, 3 lanes.'], ['  LEFT / RIGHT', 'Switch lanes'], ['  Tip', 'Grab martinis, dodge hats'],
    ['3 LONDON', 'Car chase. Shake 6 goons.'], ['  LEFT / RIGHT', 'Steer'], ['  SPACE / X / Z', 'OIL / SMOKE / EJECT'],
  ] },
  { title: 'MISSIONS 4-5 + CASTING', rows: [
    ['4 LAIR LAGOON', 'Stealth swim to the dock.'], ['  ARROWS', 'Swim in any direction'], ['  Tip', 'Seaweed hides you'],
    ['5 VOLCANO LAIR', 'Jetpack escape.'], ['  HOLD SPACE', 'Thrust up (or hold screen)'], ['  Tip', 'Little taps = hover'],
    ['CASTING CALL', 'Pick a co-star.'], ['  Click / ENTER', 'Choose a headshot'], ['  Secret', 'Some options are hidden...'],
  ] },
];

export class ControlsOverlay {
  constructor(game) { this.game = game; this.page = 0; this.touch = { dirs: 'lr', act: 'BACK' }; }
  onPauseKey() { this.game.popOverlay(); }
  update() {
    const g = this.game, inp = g.input;
    if (inp.hit('left') || g.clicked('ctl-prev')) { this.page = (this.page + PAGES.length - 1) % PAGES.length; g.sfx.play('blip'); }
    if (inp.hit('right') || g.clicked('ctl-next')) { this.page = (this.page + 1) % PAGES.length; g.sfx.play('blip'); }
    if (inp.hit('act') || g.clicked('ctl-back')) { inp.consume('act'); g.sfx.play('back'); g.popOverlay(); }
  }
  draw(g) {
    const p = PAGES[this.page];
    const m = modal(g, 300, 170, p.title, { y: 5 });
    p.rows.forEach(([a, b], i) => {
      const y = m.y + 20 + i * 13;
      g.text(a, m.x + 10, y, { color: a.startsWith('  ') ? C.TB2 : C.GD2 });
      g.text(b, m.x + 120, y, { color: C.WH0 });
    });
    const by = m.y + m.h - 18;
    drawButton(this.game, g, 'ctl-prev', m.x + 10, by, 50, 13, '◀ PREV');
    drawButton(this.game, g, 'ctl-back', m.x + 125, by, 50, 13, 'BACK', { focus: true });
    drawButton(this.game, g, 'ctl-next', m.x + 240, by, 50, 13, 'NEXT ▶');
    g.text(`${this.page + 1}/${PAGES.length}`, W / 2, by - 11, { align: 'center', color: C.GY1 });
  }
}

export class EggsOverlay {
  constructor(game) { this.game = game; this.sel = 0; this.touch = { dirs: 'all', act: 'BACK' }; }
  onPauseKey() { this.game.popOverlay(); }
  update() {
    const g = this.game, inp = g.input, n = EGGS.length, half = Math.ceil(n / 2);
    if (inp.hit('down')) this.sel = (this.sel + 1) % n;
    if (inp.hit('up')) this.sel = (this.sel + n - 1) % n;
    if (inp.hit('right') || inp.hit('left')) this.sel = this.sel < half ? Math.min(n - 1, this.sel + half) : this.sel - half;
    EGGS.forEach((e, i) => { if (g.clicked('egg-' + e.id)) this.sel = i; });
    if (inp.hit('act') || g.clicked('eggs-back')) { inp.consume('act'); g.sfx.play('back'); g.popOverlay(); }
  }
  draw(g) {
    const save = this.game.save;
    const m = modal(g, 312, 176, `EASTER EGGS FOUND ${eggCount(save)}/${EGG_TOTAL}`, { y: 2 });
    const half = Math.ceil(EGGS.length / 2);
    EGGS.forEach((e, i) => {
      const col = i < half ? 0 : 1, row = i % half;
      const x = m.x + 8 + col * 152, y = m.y + 17 + row * 11;
      const found = !!save.eggs[e.id];
      const sel = i === this.sel;
      this.game.button('egg-' + e.id, x - 2, y - 2, 148, 11, e.name);
      if (sel) g.rect(x - 2, y - 2, 148, 11, C.NV0);
      g.text(found ? '★' : '☆', x, y, { color: found ? C.GD2 : C.GY1 });
      g.text(found ? e.name : '???', x + 9, y, { color: found ? C.WH0 : C.GY1 });
    });
    const e = EGGS[this.sel];
    const found = !!save.eggs[e.id];
    g.rect(m.x + 6, m.y + 138, m.w - 12, 1, C.GD0);
    g.para(found ? e.caption : 'Not found yet. Keep poking at things.', m.x + 8, m.y + 141, 236, { color: found ? C.TB3 : C.GY1, lh: 9 });
    drawButton(this.game, g, 'eggs-back', m.x + m.w - 56, m.y + m.h - 19, 48, 13, 'BACK', { focus: true });
    g.text(`Endings ${endingCount(save)}/${ENDING_TOTAL}`, m.x + 8, m.y + m.h - 11, { color: C.GD1 });
  }
}

export class CreditsScene {
  constructor(game, next) { this.game = game; this.next = next; this.t = 0; this.music = 'ending'; this.touch = { dirs: 'none', act: 'SKIP' }; }
  update(dt) {
    this.t += dt;
    const g = this.game;
    if ((this.t > 0.6 && (g.input.hit('act') || g.input.tap)) || this.t > 30) { g.input.consume('act'); g.go(this.next); }
  }
  draw(g) {
    g.clear(C.SIL);
    const field = C.FIELDS[Math.floor(this.t / 4) % 4];
    g.rect(0, 0, W, H, field);
    g.sil = C.SIL;
    figure(g, 40, 170, 'rob', { pose: 'walk', t: this.t });
    figure(g, 280, 170, 'zee', { pose: 'cheer', t: this.t, flip: true });
    martini(g, 270, 60);
    g.sil = null;
    g.rect(60, 0, 200, H, C.SIL); g.rect(59, 0, 1, H, C.GD1); g.rect(260, 0, 1, H, C.GD1);
    let y = 190 - this.t * 16;
    for (const [txt, kind] of CREDITS) {
      if (y > -20 && y < H + 10) {
        if (kind === 'title') g.text(txt, W / 2, y, { align: 'center', scale: 2, color: C.GD2, outline: C.GD0 });
        else if (kind === 'big') g.text(txt, W / 2, y, { align: 'center', color: C.GD2 });
        else if (kind === 'head') g.text(txt, W / 2, y, { align: 'center', color: C.PK1 });
        else g.text(txt, W / 2, y, { align: 'center', color: kind === 'small' ? C.GY1 : C.WH0 });
      }
      y += kind === 'title' ? 26 : 13;
    }
    if (y < -10) this.t = Math.min(this.t, 30);
  }
}
