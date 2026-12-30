// Everything flat: meters, subtitles, prompts, letterbox, menus and the credit roll.
import settings, { setSetting } from '../settings.js';
import { audio } from '../audio.js';
import { FACES, faceName } from '../models/people.js';

const $ = (s) => document.querySelector(s);
const HAT = '<svg viewBox="0 0 24 18"><path d="M1 13c3 2 7 3 11 3s8-1 11-3c-2 0-4-.6-5.4-1.4L16 4c-.6-2-2-2.6-4-1.6C10 1.4 8.6 2 8 4l-1.6 7.6C5 12.4 3 13 1 13z"/></svg>';
export const GLYPH = {
  kbm: { use: 'E', fire: 'Left click', aim: 'Right click', reload: 'R', roll: 'Space', move: 'W A S D', look: 'Mouse', pause: 'Esc', skip: 'E' },
  pad: { use: 'A', fire: 'RT', aim: 'LT', reload: 'X', roll: 'B', move: 'Left stick', look: 'Right stick', pause: 'Start', skip: 'A' },
  touch: { use: 'Tap', fire: 'Fire', aim: 'Aim', reload: 'Reload', roll: 'Roll', move: 'Left thumb', look: 'Right thumb', pause: 'Pause', skip: 'Tap' },
};

export function createHud(input) {
  const body = document.body.classList;
  const el = { hud: $('#hud'), now: $('#life .now'), late: $('#life .late'), goal: $('#goal'), purse: $('#purse b'), gun: $('#gun'), cyl: $('#cyl'), spare: $('#spare'), cross: $('#cross'), mark: $('#mark'), hurt: $('#hurt'), men: $('#men'),
    prompt: $('#prompt'), hint: $('#hint'), toasts: $('#toasts'), sub: $('#sub'), skip: $('#skip'), duel: $('#duel'), call: $('#call'), card: $('#card'), title: $('#title'), panel: $('#panel'), roll: $('#roll'), touch: $('#touch'), plate: $('#plate'), flask: $('#flask') };
  const set = (e, on) => { if (e.hidden === on) e.hidden = !on; };
  const text = (e, t) => { if (e.textContent !== t) e.textContent = t; };
  const last = {};
  let shownMoney = 0;
  let late = 1;
  let promptText = null;
  let hintRaw = null;
  let turns = 0;

  // the cylinder, seen from the loading gate
  el.cyl.innerHTML = `<circle r="46" fill="rgba(16,9,5,.62)" stroke="#f0e2c4" stroke-opacity=".5" stroke-width="2"/>${[0, 1, 2, 3, 4, 5].map((i) => { const a = (i * 60 - 90) * Math.PI / 180; const x = Math.cos(a) * 27; const y = Math.sin(a) * 27; return `<g transform="translate(${x.toFixed(2)} ${y.toFixed(2)})"><circle r="11.5" fill="#0c0704" stroke="#c9ab78" stroke-opacity=".5"/><g class="rd"><circle r="10" fill="#c98f3c"/><circle r="4" fill="#8a5a22"/></g></g>`; }).join('')}<circle r="5" fill="#c9ab78" fill-opacity=".6"/>`;
  const rounds = [...el.cyl.querySelectorAll('.rd')];

  const glyph = (k) => GLYPH[input.device][k] || k;
  const fmt = (t) => t.replace(/\{(\w+)\}/g, (_, k) => `<kbd>${glyph(k)}</kbd>`);

  const hud = {
    el, glyph,
    device() {
      body.toggle('touch', input.device === 'touch');
      hud.touchOn();
      if (hintRaw) el.hint.innerHTML = fmt(hintRaw);
      if (promptText) hud.prompt(promptText, true);
      last.skip = null;
    },
    touchOn() { set(el.touch, input.device === 'touch' && hud.playing && !menu); },
    playing: false,
    play(on) { hud.playing = on; set(el.hud, on); hud.touchOn(); },
    mode(m) { for (const k of ['riding', 'dueling', 'calm']) body.toggle(k, m === k); },
    wide(on, snap = false) { body.toggle('snap', snap); body.toggle('wide', on); },
    health(v, dt) {
      late = Math.max(v, late - dt * 0.35);
      if (last.h !== v) { el.now.style.transform = `scaleX(${v})`; last.h = v; }
      if (last.l !== late) { el.late.style.transform = `scaleX(${late})`; last.l = late; }
    },
    kit(plate, flask) { set(el.plate, plate); set(el.flask, flask > 0); if (flask > 0) text(el.flask, flask > 1 ? `WHISKEY ×${flask}` : 'WHISKEY'); body.toggle('kit', plate || flask > 0); },
    ammo(n, spare, show) {
      set(el.gun, show);
      if (last.n !== n) { if (last.n > n) { turns++; el.cyl.style.transform = `rotate(${-60 * turns}deg)`; } rounds.forEach((r, i) => { r.style.opacity = ((i - turns) % 6 + 6) % 6 < n ? 1 : 0; }); last.n = n; }
      text(el.spare, String(spare));
    },
    money(v, dt) {
      if (shownMoney === v) return;
      const step = Math.max(1, Math.ceil(Math.abs(v - shownMoney) * dt * 4));
      shownMoney = v > shownMoney ? Math.min(v, shownMoney + step) : v;
      text(el.purse, `$${shownMoney.toLocaleString('en-US')}`);
      if (shownMoney === v) { const p = el.purse.parentElement; p.classList.remove('bump'); void p.offsetWidth; p.classList.add('bump'); }
    },
    cross(on, spread = 9, hot = false) { set(el.cross, on); if (!on) return; const g = `${spread.toFixed(1)}px`; if (last.g !== g) { el.cross.style.setProperty('--g', g); last.g = g; } el.cross.classList.toggle('on', hot); },
    aiming(on) { body.toggle('aiming', on); },
    hitmark(kill) { el.mark.className = ''; void el.mark.offsetWidth; el.mark.className = kill ? 'kill' : 'hit'; },
    hurtFrom(angle) { el.hurt.style.transition = 'none'; el.hurt.style.opacity = 1; el.hurt.style.transform = `rotate(${angle}rad)`; void el.hurt.offsetWidth; el.hurt.style.transition = ''; el.hurt.style.opacity = 0; },
    men(total, down) { set(el.men, total > 0); const k = `${total}/${down}`; if (last.men === k) return; last.men = k; if (el.men.children.length !== total) el.men.innerHTML = HAT.repeat(total); [...el.men.children].forEach((c, i) => c.classList.toggle('down', i < down)); },
    goal(t) { if (last.goal === t) return; last.goal = t; el.goal.classList.toggle('on', !!t); if (t) text(el.goal, t); },
    prompt(t, force) {
      if (promptText === t && !force) return;
      promptText = t;
      set(el.prompt, !!t);
      const b = el.touch.querySelector('.use');
      set(b, !!t);
      if (t) { text(el.prompt.children[0], glyph('use')); text(el.prompt.children[1], t); text(b.firstElementChild, t.length > 16 ? t.split(' ')[0] : t); }
    },
    hint(t, sec = 6) { hintRaw = t; set(el.hint, !!t); if (t) el.hint.innerHTML = fmt(t); hud.hintT = sec; },
    hintT: 0,
    toast(t) { const p = document.createElement('p'); p.innerHTML = t; el.toasts.append(p); while (el.toasts.children.length > 3) el.toasts.firstChild.remove(); p.addEventListener('animationend', () => p.remove()); },
    say(who, t) { set(el.sub, !!t); if (t) { text(el.sub.children[0], who || ''); text(el.sub.children[1], t); } },
    skippable(on) { if (last.skip === on) return; last.skip = on; set(el.skip, on); if (on) el.skip.innerHTML = `<kbd>${glyph('skip')}</kbd> Next`; },
    card(a, b) { set(el.card, !!a); if (a) { text(el.card.children[0], a); text(el.card.children[1], b || ''); } },
    duel(on) { set(el.duel, on); hud.tolls(0); el.call.className = ''; hud.foe(null); },
    tolls(n) { [...$('#tolls').children].forEach((c, i) => c.classList.toggle('on', i < n)); },
    call(t, small) { text(el.call, t); el.call.className = small ? 'small' : ''; void el.call.offsetWidth; el.call.classList.add('on'); },
    foe(which, x, y) { for (const s of $('#foes').children) { const on = s.dataset.w === which; s.classList.toggle('on', on); if (on) { s.style.left = `${x}px`; s.style.top = `${y}px`; } } },
    tick(dt) { if (hud.hintT > 0 && (hud.hintT -= dt) <= 0) hud.hint(null); },
  };

  // ---------------------------------------------------------------- menus: one selection model for keys, pad and fingers
  let menu = null;
  function openMenu(nav, items, onBack) {
    menu = { nav, items, i: 0, onBack };
    nav.replaceChildren(...items.map((it, i) => {
      const live = () => menu?.items === items;
      if (it.value) {
        const r = document.createElement('div');
        r.className = 'row';
        r.innerHTML = `<label>${it.label}</label><output><button aria-label="Less ${it.label}">◂</button><span></span><button aria-label="More ${it.label}">▸</button></output>`;
        const show = () => text(r.querySelector('span'), it.value());
        const [a, b] = r.querySelectorAll('button');
        a.onclick = (e) => { e.stopPropagation(); if (live()) { it.step(-1); show(); select(i); } };
        b.onclick = (e) => { e.stopPropagation(); if (live()) { it.step(1); show(); select(i); } };
        r.onclick = () => { if (live()) { it.step(1); show(); select(i); } };
        it.show = show;
        show();
        it.el = r;
      } else {
        const b = document.createElement('button');
        b.textContent = it.label;
        b.onclick = () => { if (!live()) return; input.gesture?.(); audio.play('gate', { gain: 0.5, wet: 0.05 }); it.go(); };
        it.el = b;
      }
      it.el.onpointerenter = (e) => { if (live() && e.pointerType === 'mouse') select(i); };
      return it.el;
    }));
    select(0, true);
    input.menu = true;
    input.unlock();
    hud.touchOn();
  }
  function select(i, quiet) {
    if (!quiet && i !== menu.i) audio.play('tick', { gain: 0.35, wet: 0 });
    menu.i = i;
    menu.items.forEach((it, k) => it.el.classList.toggle('sel', k === i));
    menu.items[i].el.scrollIntoView?.({ block: 'nearest' });
  }
  hud.menuInput = () => {
    if (!menu) return false;
    const m = menu;
    const n = m.items.length;
    const flick = Math.abs(input.move.y) > 0.6 && input.device === 'pad';
    const dir = input.hit.down || (flick && !hud.flicked && input.move.y > 0) ? 1 : input.hit.up || (flick && !hud.flicked && input.move.y < 0) ? -1 : 0;
    hud.flicked = flick;
    if (dir) select((m.i + dir + n) % n);
    const it = m.items[m.i];
    if (it.step && (input.hit.left || input.hit.right)) { it.step(input.hit.right ? 1 : -1); it.show(); audio.play('tick', { gain: 0.35, wet: 0 }); }
    const start = input.pad.start && !m.onBack; // Start opens the title menu's choice; in the pause menu it backs out
    if (input.hit.ok || start || (input.hit.use && input.device === 'pad')) { if (it.step) { it.step(1); it.show(); } else it.el.click(); } else if ((input.hit.back || input.hit.pause) && m.onBack) { audio.play('gate', { gain: 0.4, wet: 0.05 }); m.onBack(); }
    return true;
  };
  hud.closeMenu = () => { menu = null; input.menu = false; set(el.panel, false); set(el.title, false); hud.touchOn(); };
  hud.inMenu = () => !!menu;
  hud.menuState = () => (menu ? { items: menu.items.map((i) => i.label), i: menu.i } : null);

  hud.panel = (h, html, items, onBack) => { set(el.panel, true); text(el.panel.querySelector('h2'), h); el.panel.querySelector('.body').innerHTML = html || ''; openMenu(el.panel.querySelector('nav'), items, onBack); };
  hud.titleScreen = (items) => { set(el.panel, false); set(el.title, true); openMenu(el.title.querySelector('nav'), items); };
  const pct = (k) => ({ value: () => `${Math.round(settings[k] * 100)}%`, step: (d) => setSetting(k, Math.max(0, Math.min(1, Math.round(settings[k] * 10 + d) / 10))) });
  const flip = (k) => ({ value: () => (settings[k] ? 'On' : 'Off'), step: () => setSetting(k, !settings[k]) });
  hud.settings = (back) => hud.panel('Settings', '', [
    { label: 'Face', value: () => FACES[faceName(settings.face)].label, step: (d) => { const f = Object.keys(FACES); setSetting('face', f[(f.indexOf(faceName(settings.face)) + d + f.length) % f.length]); } },
    { label: 'Music', ...pct('music') }, { label: 'Sound', ...pct('sfx') },
    { label: 'Quality', value: () => ({ low: 'Low', medium: 'Medium', high: 'High' })[settings.quality], step: (d) => { const q = ['low', 'medium', 'high']; setSetting('quality', q[(q.indexOf(settings.quality) + d + 3) % 3]); } },
    { label: 'Look speed', value: () => `${settings.sensitivity.toFixed(1)}×`, step: (d) => setSetting('sensitivity', Math.max(0.3, Math.min(2.5, Math.round(settings.sensitivity * 10 + d) / 10))) },
    { label: 'Invert look', ...flip('invert') }, { label: 'Vibration', ...flip('haptics') }, { label: 'Film grain', ...flip('grain') }, { label: 'Done', go: back },
  ], back);
  hud.controls = (back) => {
    const rows = [['', 'KEYS', 'PAD', 'TOUCH'], ['Move', 'W A S D', 'Left stick', 'Left thumb'], ['Look', 'Mouse', 'Right stick', 'Right thumb'], ['Aim', 'Right click', 'LT', 'Eye button'], ['Fire', 'Left click', 'RT', 'Sight button'], ['Reload', 'R', 'X', 'Turning arrow'], ['Dodge roll', 'Space', 'B', 'Curl button'], ['Talk, take, use', 'E or F', 'A', 'Gold button'], ['Pause', 'Esc', 'Start', 'Top corner']];
    hud.panel('Controls', `<div class="keys">${rows.map((r, i) => r.map((c, k) => (i === 0 || k === 0 ? `<b>${c}</b>` : `<span>${c}</span>`)).join('')).join('')}</div>`, [{ label: 'Done', go: back }], back);
  };

  // ---------------------------------------------------------------- credits
  const CREDITS = `<h2>The Stranger</h2>
    <h3>IN THIS STORY</h3><p>The Stranger, no other name given</p><p>Colonel Augustus Vane</p><p>Cuervo Salas</p><p>Marisol, who keeps the bar</p><p>J. Crane, undertaker</p><p>Sheriff Amos Boone</p><p>Nito, who rang the bell</p><p>El Tuerto and five other men</p>
    <h3>FACES, CLOTH, STONE AND WEATHER</h3><p>Sculpted, woven and painted in code. Every face is sculpted for this game.</p>
    <h3>MUSIC</h3><p>An original score, whistled and twanged for this game</p><p>FluidSynth with MuseScore General SoundFont (MIT licence)</p>
    <h3>BUILT ON</h3><p>three.js (MIT licence)</p><p>Rye by Sorkin Type, Zilla Slab by The Mozilla Foundation (SIL Open Font License)</p>
    <p class="big">A tribute to Sergio Leone's Dollars trilogy</p><p>A non-commercial work, made with affection.</p><p>Not affiliated with the films or their owners.</p>
    <h3>THE END</h3><p>© 2026 Superdooperman</p>`;
  let reel = null;
  hud.credits = (sec, done) => { const r = el.roll.firstElementChild; r.innerHTML = CREDITS; set(el.roll, true); reel = { r, t: 0, sec, done }; };
  hud.creditsTick = (dt) => {
    if (!reel) return false;
    reel.t += dt;
    const h = reel.r.offsetHeight + innerHeight;
    reel.r.style.transform = `translateY(${-(reel.t / reel.sec) * h}px)`;
    if (reel.t >= reel.sec) { const d = reel.done; hud.creditsStop(); d?.(); }
    return true;
  };
  hud.creditsStop = () => { reel = null; set(el.roll, false); };
  return hud;
}
