// Casting Call: pick Rob's co-star (+ two secret options). Then the ending.
import * as C from '../engine/palette.js';
import { W, H } from '../engine/gfx.js';
import { Dialogue, drawButton, modal } from '../engine/ui.js';
import { figure, portrait, catSprite, CHARS } from '../art/chars.js';
import { castingDesk, studio } from '../art/sets.js';
import { martini, confetti } from '../art/props.js';
import { availableChoices, endingFor, recordEnding, endingCount, ENDING_TOTAL, ENDINGS } from '../logic/endings.js';
import { eggCount } from '../logic/eggs.js';
import { CASTING_INTRO, ENDINGS_TEXT, AUDITIONS } from '../data/script.js';

const SHORT = { viva: 'VIVA', dunya: 'DUNYA', flo: 'FLO', marlowe: 'MARLOWE', zee: 'ZEE', ensemble: 'ALL FIVE', cat: 'THE CAT' };
const TAG = {
  ensemble: 'All five. It is an ensemble now.',
  cat: 'Honest. Unbothered. White.',
};

export class CastingScene {
  constructor(game, deps) {
    this.game = game; this.deps = deps; this.t = 0; this.name = 'casting'; this.music = 'lounge';
    this.pausable = true; this.sel = 0; this.confirm = null;
    this.ensembleRevealed = false; this.catRevealed = false;
    const s = game.save;
    this.dlg = s.castingIntroSeen ? null : new Dialogue(game, CASTING_INTRO, { onDone: () => { s.castingIntroSeen = true; game.persist(); this.dlg = null; game.touchChanged(); } });
  }
  get touch() { return this.dlg ? { dirs: 'none', act: 'NEXT' } : { dirs: this.confirm ? 'lr' : 'lr', act: 'CHOOSE', x: 'PET' }; }
  quitToMap() { this.game.go(() => this.deps.map(this.game, { select: 5 })); }
  quitToTitle() { this.game.go(() => this.deps.title(this.game)); }
  get choices() { return availableChoices({ ensembleRevealed: this.ensembleRevealed, catRevealed: this.catRevealed, eggs: eggCount(this.game.save) }); }
  catX() { const k = this.t % 11; return k < 7 ? Math.floor(-20 + (k / 7) * 360) : null; }
  revealCat() {
    if (this.catRevealed) return;
    this.catRevealed = true; this.game.sfx.play('egg');
    this.game.toast('SECRET OPTION!', 'The cat sits on the headshots. Penny: "...she wants the part."');
    this.sel = this.choices.indexOf('cat');
  }
  revealEnsemble() {
    if (this.ensembleRevealed && this.choices.includes('ensemble')) return;
    this.ensembleRevealed = true; this.game.sfx.play('egg');
    this.game.toast('SECRET OPTION!', 'The clapperboard snaps. Rob: "...what if we cast... everyone?"');
    this.sel = this.choices.indexOf('ensemble');
  }
  pick(choice) {
    const g = this.game, e = endingFor(choice);
    g.toasts = g.toasts.filter(t => t.egg);
    g.go(() => this.deps.ending(g, e.id), { title: e.title, sub: 'ENDING', field: C.PK1, sil: 'rob', pose: 'stand', sil2: choice === 'ensemble' ? 'viva' : choice });
  }
  update(dt) {
    this.t += dt;
    const g = this.game, inp = g.input;
    if (this.dlg) { if (g.clicked('skip')) this.dlg.skipAll(); else this.dlg.update(dt); return; }
    const ch = this.choices;
    if (this.confirm) {
      if (inp.hit('left') || inp.hit('right')) this.confirm.i ^= 1;
      const yes = g.clicked('confirm-yes') || (inp.hit('act') && this.confirm.i === 0);
      const no = g.clicked('confirm-no') || (inp.hit('act') && this.confirm.i === 1);
      inp.consume('act');
      if (yes) { const c = this.confirm.choice; this.confirm = null; g.sfx.play('select'); this.pick(c); }
      else if (no) { this.confirm = null; g.sfx.play('back'); }
      return;
    }
    if (g.clicked('egg-cup')) g.findEgg('cup');
    if (g.clicked('secret-ensemble')) this.revealEnsemble();
    const cx = this.catX();
    if (g.clicked('secret-cat') || (cx !== null && inp.hit('x'))) this.revealCat();
    if (inp.hit('left')) { this.sel = (this.sel + ch.length - 1) % ch.length; g.sfx.play('blip'); }
    if (inp.hit('right')) { this.sel = (this.sel + 1) % ch.length; g.sfx.play('blip'); }
    ch.forEach((c, i) => { if (g.clicked('cand-' + c)) { this.sel = i; this.ask(c); } if (g.hoverId === 'cand-' + c) this.sel = i; });
    if (inp.hit('act')) { inp.consume('act'); this.ask(ch[this.sel]); }
  }
  ask(choice) { this.game.sfx.play('select'); this.confirm = { choice, i: 0 }; }
  draw(g) {
    const t = this.t, game = this.game;
    const cx = this.catX();
    castingDesk(g, t, null);
    game.button('egg-cup', 242, 34, 17, 18, 'cup', { hidden: true });
    game.button('secret-ensemble', 264, 28, 22, 22, 'clapperboard', { hidden: true });
    figure(g, 44, 116, 'n', { pose: 'stand', t });
    figure(g, 282, 116, 'penny', { pose: 'stand', t, flip: true });
    figure(g, 160, 116, 'rob', { pose: 'stand', t, sparkle: game.save.sparkle });
    if (cx !== null) { catSprite(g, cx, 120, { t, tail: 'idle', flip: true }); const hw = 36; game.button('secret-cat', Math.min(W - hw, Math.max(0, cx - hw / 2)), 100, hw, 22, 'cat', { hidden: true }); }
    if (this.dlg) { this.dlg.draw(g); drawButton(game, g, 'skip', W - 64, 3, 42, 12, 'SKIP ▶▶', { fill: C.OL0 }); return; }
    // headshots on the desk
    const ch = this.choices, n = ch.length;
    const step = Math.min(46, Math.floor(312 / n)), cw = 40;
    const x0 = Math.floor(W / 2 - (step * (n - 1) + cw) / 2);
    ch.forEach((c, i) => {
      const x = x0 + i * step, y = 124, sel = i === this.sel;
      const yy = sel ? y - 3 : y;
      game.button('cand-' + c, x, yy, cw, 52, SHORT[c]);
      g.rect(x, yy + 1, cw, 50, C.SIL);
      g.panel(x, yy, cw, 50, C.WH0, sel ? C.GD2 : C.GD0);
      g.rect(x + 4, yy + 4, 32, 32, C.FIELDS[i % 4]);
      if (c === 'ensemble') { ['viva', 'dunya', 'flo', 'marlowe', 'zee'].forEach((k, j) => { g.push(x + 5 + j * 6, yy + 34); figure(g, 0, 0, k, { t }); g.pop(); }); }
      else portrait(g, x + 4, yy + 4, c, { mood: sel ? 'happy' : undefined, t });
      g.text(SHORT[c], x + cw / 2, yy + 39, { align: 'center', color: C.SIL });
    });
    // info strip
    const c = ch[this.sel];
    g.rect(0, 0, W, 24, C.SIL); g.rect(0, 24, W, 1, C.GD1);
    g.text('CASTING CALL: choose Rob\'s co-star', 4, 3, { color: C.GD2 });
    g.text(`Endings ${endingCount(game.save)}/${ENDING_TOTAL}`, W - 22, 3, { color: C.PK1, align: 'right' });
    const info = AUDITIONS[c] ? `${CHARS[c].name}: ${AUDITIONS[c].skill}` : TAG[c];
    g.text(info, 4, 13, { color: C.WH0 });
    g.text('Penny: "Please do not pet the cat."', W - 4, 106, { align: 'right', color: C.PK1, outline: C.SIL });
    if (this.t > 20 && !this.choices.includes('ensemble')) g.text('Can\'t decide? The clapperboard might.', 4, 106, { color: C.GD2, outline: C.SIL });
    if (this.confirm) {
      const m = modal(g, 210, 64, 'MAKE THE CALL?');
      const nm = this.confirm.choice === 'ensemble' ? 'ALL FIVE candidates' : this.confirm.choice === 'cat' ? 'THE CAT' : CHARS[this.confirm.choice].name;
      g.text(`Cast ${nm}?`, W / 2, m.y + 22, { align: 'center', color: C.WH0 });
      drawButton(game, g, 'confirm-yes', m.x + 30, m.y + 42, 64, 14, 'YES', { focus: this.confirm.i === 0 });
      drawButton(game, g, 'confirm-no', m.x + 116, m.y + 42, 64, 14, 'NO', { focus: this.confirm.i === 1 });
    }
  }
}

function pressSet(g, t) {
  studio(g, t);
  g.rect(0, 0, W, 100, C.NV0);
  for (let y = 6; y < 96; y += 22) for (let x = (y / 22) % 2 ? 10 : 30; x < W; x += 40) martini(g, x, y + 14);
  g.rect(0, 98, W, 2, C.GD1);
  g.rect(140, 96, 40, 32, C.HR0); g.rect(142, 98, 36, 4, C.GD1);
  for (let i = 0; i < 3; i++) { g.rect(150 + i * 8, 86, 2, 10, C.GY1); g.rect(149 + i * 8, 84, 4, 3, C.SIL); }
  // camera flashes
  for (let i = 0; i < 3; i++) {
    const k = Math.floor(t * 5 + i * 7);
    if (k % 4 === 0) { const x = (k * 53) % W, y = 130 + (k * 17) % 30; g.rect(x - 4, y, 9, 1, C.WH0); g.rect(x, y - 4, 1, 9, C.WH0); g.rect(x - 1, y - 1, 3, 3, C.WH0); }
  }
}

export class EndingScene {
  constructor(game, deps, id) {
    this.game = game; this.deps = deps; this.id = id; this.t = 0; this.name = 'ending'; this.music = 'ending';
    this.e = ENDINGS.find(x => x.id === id); this.text = ENDINGS_TEXT[id];
    this.phase = 'talk';
    this.dlg = new Dialogue(game, this.text.lines, { onDone: () => { this.phase = 'card'; this.ct = 0; game.touchChanged(); game.sfx.play('win'); } });
    this.isNew = recordEnding(game.save, id); game.persist();
    const items = ['cast-again', 'end-credits', 'end-title']; this.items = items; this.focus = 0;
  }
  get touch() { return this.phase === 'card' ? { dirs: 'lr', act: 'OK' } : { dirs: 'none', act: 'NEXT' }; }
  update(dt) {
    this.t += dt;
    const g = this.game, inp = g.input;
    if (this.phase === 'talk') { if (g.clicked('skip')) this.dlg.skipAll(); else this.dlg.update(dt); return; }
    this.ct += dt;
    if (inp.hit('left')) this.focus = (this.focus + 2) % 3;
    if (inp.hit('right')) this.focus = (this.focus + 1) % 3;
    let act = null;
    for (const id of this.items) if (g.clicked(id)) act = id;
    if (!act && this.ct > 0.5 && inp.hit('act')) { inp.consume('act'); act = this.items[this.focus]; }
    if (!act) return;
    g.sfx.play('select');
    if (act === 'cast-again') g.go(() => this.deps.casting(g), { title: 'CASTING CALL', sub: 'Again! With feeling.', field: C.PK1, sil: 'rob', sil2: 'cat' });
    if (act === 'end-credits') g.go(() => this.deps.credits(g));
    if (act === 'end-title') g.go(() => this.deps.title(g));
  }
  cast() { return this.id === 'ensemble' ? ['viva', 'dunya', 'flo', 'marlowe', 'zee'] : this.id === 'cat' ? ['cat'] : [this.id]; }
  draw(g) {
    const t = this.t, game = this.game, cast = this.cast();
    if (this.phase === 'talk') {
      pressSet(g, t);
      figure(g, 120, 124, 'rob', { pose: 'stand', t, sparkle: game.save.sparkle });
      if (this.id === 'cat') { figure(g, 60, 124, 'mono', { t }); g.push(200, 124, 2); catSprite(g, 0, 0, { t, tail: 'up' }); g.pop(); }
      else cast.forEach((c, i) => figure(g, 200 + i * 22 - (cast.length - 1) * 8, 124, c, { pose: 'cheer', t: t + i }));
      this.dlg.draw(g);
      drawButton(game, g, 'skip', W - 46, 3, 42, 12, 'SKIP ▶▶', { fill: C.OL0 });
      return;
    }
    // The poster: one Binder field, pure silhouettes, gold type.
    const field = [C.OR1, C.PK1, C.PU1, C.TB1][ENDINGS.indexOf(this.e) % 4];
    g.clear(field);
    for (let i = 0; i < 6; i++) g.ring(160, 70, 16 + i * 16 + ((t * 10) % 16), i % 2 ? C.SIL : C.GD1, 2);
    g.sil = C.SIL;
    const big = (id, x, o) => { g.push(x, 98, 2); figure(g, 0, 0, id, o); g.pop(); };
    if (this.id === 'cat') { g.push(196, 96, 3); catSprite(g, 0, 0, { t, tail: 'up' }); g.pop(); big('rob', 80, { pose: 'stand', t }); }
    else if (cast.length > 1) { big('rob', 60, { pose: 'stand', t }); cast.forEach((c, i) => big(c, 120 + i * 40, { pose: 'cheer', t: t + i, flip: true })); }
    else { big('rob', 125, { pose: 'stand', t }); big(cast[0], 195, { pose: 'cheer', t, flip: true }); }
    g.sil = null;
    confetti(g, t, ENDINGS.indexOf(this.e), { x: 0, y: 0, w: W, h: 100 });
    g.rect(0, 0, W, 22, C.SIL);
    g.text(`ENDING ${ENDINGS.indexOf(this.e) + 1}: ${this.e.title}`, W / 2, 4, { align: 'center', scale: 2, color: C.GD2 });
    g.rect(0, 98, W, 82, C.SIL); g.rect(0, 98, W, 1, C.GD1);
    g.para(this.text.caption, 10, 103, W - 20, { color: C.WH0, lh: 9 });
    g.text(`${this.isNew ? 'NEW! ' : ''}Endings found ${endingCount(game.save)}/${ENDING_TOTAL}`, W / 2, 142, { align: 'center', color: this.isNew ? C.GD2 : C.PK1 });
    drawButton(game, g, 'cast-again', 20, 158, 84, 15, 'CAST AGAIN', { focus: this.focus === 0 });
    drawButton(game, g, 'end-credits', 118, 158, 84, 15, 'CREDITS', { focus: this.focus === 1 });
    drawButton(game, g, 'end-title', 216, 158, 84, 15, 'TITLE', { focus: this.focus === 2 });
  }
}
