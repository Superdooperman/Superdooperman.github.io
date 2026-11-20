// Game core: scene manager, overlays, transitions (original circle wipe), toasts, clickable regions.
import * as C from './palette.js';
import { W, H } from './gfx.js';
import { writeSave } from '../logic/save.js';
import { findEgg, eggCount, EGG_TOTAL } from '../logic/eggs.js';
import { figure } from '../art/chars.js';

export class Game {
  constructor({ g, input, storage, save, music, sfx, test }) {
    Object.assign(this, { g, input, storage, save, music, sfx, test });
    this.scene = null; this.overlays = []; this.toasts = [];
    this.trans = null; this.regions = []; this.hitRegions = [];
    this.clickedId = null; this.hoverId = null; this.time = 0; this.shakeT = 0;
    this.onTouchConfig = null;
    this.applyAudioSettings();
  }
  // ---- persistence & settings
  persist() { writeSave(this.storage, this.save); }
  applyAudioSettings() {
    const st = this.save.settings;
    this.music.setEnabled(!st.muted && st.music);
    this.sfx.setEnabled(!st.muted && st.sfx);
  }
  toggleMute() {
    this.save.settings.muted = !this.save.settings.muted;
    this.applyAudioSettings(); this.persist();
    this.toast(this.save.settings.muted ? 'SOUND OFF' : 'SOUND ON', 'Press M to toggle.', { small: true });
  }
  // ---- eggs
  findEgg(id) {
    const egg = findEgg(this.save, id);
    if (!egg) return false;
    this.persist();
    this.sfx.play('egg');
    this.toast(`EASTER EGG! ${egg.name}  (${eggCount(this.save)}/${EGG_TOTAL})`, egg.caption, { egg: true });
    return true;
  }
  toast(title, text, o = {}) { this.toasts.push({ title, text, t: 0, dur: o.small ? 1.4 : 4.2, ...o }); }

  // ---- scenes
  setScene(s) {
    if (this.scene && this.scene.exit) this.scene.exit();
    this.scene = s; this.overlays = [];
    if (s.enter) s.enter();
    if (s.music !== undefined) this.music.play(s.music);
    this.touchChanged();
  }
  // go(fn, {title, sub, field, sil, quick})
  go(make, o = {}) {
    if (this.trans) return;
    this.sfx.play('wipe');
    this.trans = { phase: 'out', t: 0, make, o, card: !!o.title };
  }
  pushOverlay(o) { this.overlays.push(o); if (o.enter) o.enter(); this.touchChanged(); }
  popOverlay() { const o = this.overlays.pop(); if (o && o.exit) o.exit(); this.touchChanged(); }
  get top() { return this.overlays[this.overlays.length - 1] || this.scene; }
  touchChanged() { if (this.onTouchConfig) this.onTouchConfig(this.touchConfig()); }
  touchConfig() {
    if (this.trans) return { dirs: 'none' };
    const t = this.top;
    return (t && t.touch) || { dirs: 'ud', act: 'OK' };
  }
  pause() {
    if (this.overlays.length || this.trans || !this.scene || !this.scene.pausable) return;
    if (this.makePause) { this.sfx.play('back'); this.pushOverlay(this.makePause(this.scene)); }
  }

  // ---- immediate-mode clickable regions (registered during draw)
  button(id, x, y, w, h, label = '', o = {}) {
    this.regions.push({ id, x, y, w, h, label, hidden: !!o.hidden });
    const p = this.input.pointer;
    return this.input.lastDevice === 'mouse' && p.x >= x && p.x < x + w && p.y >= y && p.y < y + h;
  }
  clicked(id) { if (this.clickedId === id) { this.clickedId = null; return true; } return false; }

  update(dt) {
    this.time += dt;
    const inp = this.input;
    // resolve taps against last frame's regions (topmost = last registered)
    this.clickedId = null;
    if (inp.tap) {
      for (let i = this.hitRegions.length - 1; i >= 0; i--) {
        const r = this.hitRegions[i];
        if (inp.tap.x >= r.x && inp.tap.x < r.x + r.w && inp.tap.y >= r.y && inp.tap.y < r.y + r.h) { this.clickedId = r.id; break; }
      }
    }
    this.hoverId = null;
    if (inp.lastDevice === 'mouse') {
      for (let i = this.hitRegions.length - 1; i >= 0; i--) {
        const r = this.hitRegions[i], p = inp.pointer;
        if (p.x >= r.x && p.x < r.x + r.w && p.y >= r.y && p.y < r.y + r.h) { this.hoverId = r.id; break; }
      }
    }
    if (inp.hit('mute')) this.toggleMute();
    this.music.setPaused('menu', this.overlays.some(o => o.pausesMusic));
    if (this.trans) { this.updateTrans(dt); }
    else {
      if (inp.hit('pause') || this.clicked('pause-btn')) {
        const top = this.overlays[this.overlays.length - 1];
        if (top && top.onPauseKey) { inp.consume('pause'); top.onPauseKey(); }
        else if (!top) { inp.consume('pause'); this.pause(); }
      }
      const t = this.top;
      if (t && t.update) t.update(dt);
    }
    for (const ts of this.toasts) ts.t += dt;
    if (this.toasts.length && this.toasts[0].t > this.toasts[0].dur) this.toasts.shift();
    if (this.shakeT > 0) this.shakeT -= dt;
    inp.endFrame();
  }
  shake(t = 0.25) { if (this.save.settings.shake) this.shakeT = t; }

  updateTrans(dt) {
    const tr = this.trans;
    tr.t += dt;
    if (tr.phase === 'out' && tr.t >= 0.42) {
      tr.phase = tr.card ? 'card' : 'in'; tr.t = 0;
      this.setScene(tr.make());
    } else if (tr.phase === 'card' && (tr.t >= (tr.o.cardTime || 1.3) || (tr.t > 0.35 && (this.input.hit('act') || this.input.tap)))) {
      tr.phase = 'in'; tr.t = 0;
    } else if (tr.phase === 'in' && tr.t >= 0.42) {
      this.trans = null; this.touchChanged();
    }
  }

  draw() {
    const g = this.g;
    this.regions = [];
    const ctx = g.ctx;
    ctx.save();
    if (this.shakeT > 0) ctx.translate(Math.round(Math.sin(this.time * 70) * 2), Math.round(Math.cos(this.time * 53) * 1));
    if (this.scene) this.scene.draw(g);
    ctx.restore();
    if (this.scene && this.scene.pausable && !this.overlays.length && !this.trans) this.drawPauseButton(g);
    for (const o of this.overlays) { this.regions = []; o.draw(g); }
    if (this.trans) { this.regions = []; this.drawTrans(g); }
    this.drawToasts(g);
    this.hitRegions = this.regions;
  }
  drawPauseButton(g) {
    const x = W - 15, y = 2;
    const hov = this.button('pause-btn', x - 2, y - 1, 16, 15, 'pause');
    g.panel(x, y, 12, 12, hov ? C.GD1 : C.OL0, C.GD1);
    g.rect(x + 4, y + 3, 1, 6, hov ? C.SIL : C.WH0); g.rect(x + 7, y + 3, 1, 6, hov ? C.SIL : C.WH0);
  }
  // Original circle wipe: an iris ringed by two counter-rotating dotted gold rings.
  drawIris(g, r) {
    const cx = W / 2, cy = H / 2;
    g.iris(cx, cy, r, C.SIL);
    if (r > 2) {
      const n = 18, a0 = this.time * 2;
      for (let i = 0; i < n; i++) {
        const a = a0 + (i / n) * Math.PI * 2;
        g.rect(Math.floor(cx + Math.cos(a) * (r + 3)) - 1, Math.floor(cy + Math.sin(a) * (r + 3)) - 1, 2, 2, C.GD2);
        const b = -a0 * 1.5 + (i / n) * Math.PI * 2;
        g.px(Math.floor(cx + Math.cos(b) * (r + 8)), Math.floor(cy + Math.sin(b) * (r + 8)), C.GD1);
      }
    }
  }
  drawTrans(g) {
    const tr = this.trans, maxR = 190;
    const ease = x => 1 - (1 - x) * (1 - x);
    if (tr.phase === 'out') this.drawIris(g, maxR * (1 - ease(Math.min(1, tr.t / 0.42))));
    else if (tr.phase === 'card') this.drawCard(g, tr);
    else this.drawIris(g, maxR * ease(Math.min(1, tr.t / 0.42)));
  }
  // Binder-style title card: one bright field, pure silhouettes, gold type.
  drawCard(g, tr) {
    const o = tr.o, field = o.field || C.OR1;
    g.clear(field);
    const t = tr.t;
    // concentric rings opening
    for (let i = 0; i < 5; i++) g.ring(W / 2, 80, 20 + i * 18 + (t * 30) % 18, i % 2 ? C.SIL : field === C.PK1 ? C.PU1 : C.GD1, 2);
    g.sil = C.SIL;
    figure(g, 70 + Math.floor(t * 12), 150, o.sil || 'rob', { pose: o.pose || 'walk', t });
    if (o.sil2) figure(g, 250 - Math.floor(t * 10), 150, o.sil2, { pose: 'stand', t, flip: true });
    g.sil = null;
    g.rect(0, 150, W, 30, C.SIL);
    g.text(o.title, W / 2, 30, { align: 'center', scale: 3, color: C.GD2, outline: C.SIL });
    if (o.sub) g.text(o.sub, W / 2, 62, { align: 'center', color: C.WH0, outline: C.SIL });
    if (o.foot) g.text(o.foot, W / 2, 162, { align: 'center', color: C.GD1 });
  }
  drawToasts(g) {
    const ts = this.toasts[0];
    if (!ts) return;
    const inT = Math.min(1, ts.t / 0.2), outT = Math.min(1, (ts.dur - ts.t) / 0.25);
    const k = Math.min(inT, outT);
    if (ts.small) {
      const w = 110, x = W / 2 - w / 2, y = -20 + Math.floor(24 * k);
      g.panel(x, y, w, 15, C.SIL, C.GD1);
      g.text(ts.title, W / 2, y + 4, { align: 'center', color: C.GD2 });
      return;
    }
    const w = 270, x = Math.floor(W / 2 - w / 2), h = 37, y = -h + Math.floor((h + 3) * k);
    g.rect(x, y + 2, w, h, C.SIL);
    g.panel(x, y, w, h, C.OL0, C.GD2);
    // egg icon
    g.ellipse(x + 12, y + 18, 6, 8, C.WH0); g.rect(x + 7, y + 17, 11, 2, C.PK1); g.px(x + 10, y + 13, C.TB2); g.px(x + 14, y + 22, C.GD2);
    g.text(ts.title, x + 24, y + 5, { color: C.GD2 });
    g.para(ts.text, x + 24, y + 16, w - 30, { color: C.WH0, lh: 9 });
  }
}
