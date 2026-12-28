// App shell: boot, title flyby, menus, campaign flow, the frame loop and the test hook.
import * as THREE from 'three';
import settings, { onSetting, setSetting } from './settings.js';
import input from './input.js';
import scores from './scores.js';
import audio from './audio.js';
import vox, { LINES } from './vox.js';
import { createRenderer } from './engine/renderer.js';
import { createEffects, Ribbon } from './vfx/effects.js';
import { createTitleEnv } from './world/environments.js';
import { buildAircraft, flameTime, NAMES } from './models/aircraft.js';
import { createHud } from './hud/hud.js';
import { createGame } from './game/play.js';
import { SORTIES, STILLS } from './game/sorties.js';

const $ = (id) => document.getElementById(id);
const ui = $('ui');
const boot = $('boot');

const STORY = [
  ['attract_01_void', 'THE PACIFIC VOID, 1947.', 'The war did not stop at the sea.\nIt went up.'],
  ['attract_02_selene', 'MONDSTAB HOLDS THE FAR SIDE.', 'Festung Selene.\nA gun cut from the Moon itself.'],
  ['attract_03_rail', 'ONE ROD HAS ALREADY FIRED.', 'A second is on the rail.\nThe yard that feeds it is moving.'],
  ['attract_04_doors', 'YOU ARE CAT.', 'F6F-V Voidcat. Hale has the deck. Fork has your wing.\nOpen the doors. Be wary of a channel that goes quiet.'],
];
const PILOTS = [
  ['catshadow', 'CAT', 'Voidcat. The seat you are in.\nPacific Void Command. No face on the wire, on purpose. Flies the F6F-V. Guns, a fusion ring, and a mouth he should use less.\nIf the channel is quiet, he is still up.'],
  ['hale', 'HALE', 'Captain. Flag bridge, carrier in orbit.\nGives the order and does not decorate it. Three things, then launch.\nHe counts you home on the hook.'],
  ['fork', 'FORK', 'Lieutenant Reyes. Your wing.\nTwin-boom fighter, cyan mark on the helmet. She peels targets off you and does not ask you to thank her.\nIf her channel goes quiet, do not sit on it.'],
  ['sichel', 'SICHEL', 'Mondsichel. Flying wing. The rival.\nWide turn, long gun, red crescent. He talks like the fight is a courtesy.\nDo not chase him off the brief.'],
  ['geist', 'GEIST', 'Silbergeist. Twin nacelle.\nHe does not fly the patrol. He comes down for the rod.\nIf the cradle is still alive, he is already in the dark.'],
  ['rabe', 'RABE', 'Oberst. Festung Selene.\nThe man at the foundry console, not the man in the dart. The gun is his. The Moon is the barrel.\nHe will still be talking when the well starts to close.'],
  ['mond', 'MONDSTAB', 'Dart pilot. The ones in the trench.\nRed crescent, short life, shorter temper.\nThe aces are the ones who do not yell.'],
];
const CRAFT = [
  ['voidcat', 'Your ship. Fat, armoured, and faster than she looks.'],
  ['starfork', "Fork's twin-boom escort. Sees the pair on your six first."],
  ['nachtschwalbe', 'Swept-wing jet. Comes head-on, then turns.'],
  ['wuerger', 'Radial fighter. Hunts in pairs and holds its burst.'],
  ['stuka', 'Gull-wing dive bomber. Listen for the siren.'],
  ['silbergeist', 'Chrome interceptor. Rare, quick, and mean.'],
  ['moonhog', 'Heavy bomber. Yours to walk through the doors.'],
  ['mondsichel', "Sichel's crescent. Read the wing before it reads you."],
  ['eisenwurm', 'Armoured locomotive and rod cradle. Kill the emitters first.'],
];

let R;
let fx;
let hud;
let game;
let mode = 'boot';
let title = null;
let camp = null; // { index, flags, total, single }
let fps = 60;
let manual = false;

const esc = (s) => String(s).replace(/[&<>"]/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[m]);
const nextFrame = () => new Promise((r) => { setTimeout(r, 30); });

// ---------------------------------------------------------------- screens

function screen(html, cls = '') {
  const n = document.createElement('section');
  n.className = `screen ${cls}`;
  n.innerHTML = html;
  ui.replaceChildren(n);
  if (input.padInUse || !document.body.classList.contains('touch')) n.querySelector('.main, .btn, button')?.focus({ preventScroll: true });
  return n;
}
const on = (root, map) => root.addEventListener('click', (e) => {
  const b = e.target.closest('[data-a]');
  if (b && map[b.dataset.a]) {
    audio.click(b.classList.contains('main'));
    map[b.dataset.a](b);
  }
});

function setMode(m) {
  mode = m;
  document.body.classList.toggle('flying', m === 'play');
  document.body.classList.toggle('debriefing', m === 'debrief');
  document.body.classList.toggle('briefing', m === 'briefing');
  input.setEnabled(m === 'play');
  hud?.show(m === 'play' || m === 'paused');
}

async function curtain(text, work) {
  $('boot-text').textContent = text;
  $('boot-bar').style.transform = 'scaleX(.35)';
  boot.classList.add('on');
  await nextFrame();
  try {
    work();
    R.render();
  } finally {
    $('boot-bar').style.transform = 'scaleX(1)';
    await nextFrame();
    boot.classList.remove('on');
  }
}

// ---------------------------------------------------------------- title flyby

function openStage() {
  if (title) return;
  game.unload();
  const env = createTitleEnv(R);
  title = { env, t: 0, pos: new THREE.Vector3(), kind: null, ship: null, drag: 0, spin: 0, trails: [] };
  setCraft('voidcat');
}

function setCraft(kind) {
  if (title.kind === kind) return;
  if (title.ship) R.scene.remove(title.ship.root);
  for (const t of title.trails) t.rb.dispose();
  title.kind = kind;
  title.ship = buildAircraft(kind);
  title.trails = [];
  for (const [x, y, z] of title.ship.meta.tips || []) title.trails.push({ rb: new Ribbon(R.scene, { n: 60, width: 0.06, life: 1.1, color: 0xd6f0ff, power: 0.9 }), p: new THREE.Vector3(x, y, z) });
  for (const [x, y, z] of title.ship.meta.boosters || []) title.trails.push({ rb: new Ribbon(R.scene, { n: 30, width: 0.17, life: 0.4, color: kind === 'voidcat' || kind === 'starfork' ? 0x4fc6ff : 0xff7a3a, power: 1.4 }), p: new THREE.Vector3(x, y, z) });
  R.scene.add(title.ship.root);
}

function closeStage() {
  if (!title) return;
  R.scene.remove(title.ship.root);
  for (const t of title.trails) t.rb.dispose();
  title.env.dispose();
  title = null;
  fx.clear();
}

const tv = new THREE.Vector3();
function stageFrame(dt) {
  const T = title;
  T.t += dt;
  flameTime.value = T.t;
  T.pos.z -= 70 * dt;
  if (T.pos.z < -20000) {
    T.pos.z = 0;
    for (const t of T.trails) t.rb.clear();
  }
  const hang = mode === 'hangar';
  const t = T.t;
  const { ship } = T;
  ship.root.position.copy(T.pos).add(tv.set(0, Math.sin(t * 0.6) * 0.5, 0));
  ship.root.rotation.set(Math.sin(t * 0.43) * 0.05, Math.sin(t * 0.31) * 0.06, hang ? Math.sin(t * 0.5) * 0.08 : Math.sin(t * 0.37) * 0.3, 'YXZ');
  ship.animate(dt, t, 0.85);
  const portrait = R.camera.aspect < 0.9;
  T.spin += dt * 0.3 + T.drag;
  T.drag *= Math.exp(-4 * dt);
  const az = hang ? T.spin : 0.62 + Math.sin(t * 0.11) * 0.62;
  const el = hang ? 0.24 : 0.2 + Math.sin(t * 0.16 + 1) * 0.13;
  const rad = ship.meta.radius * (hang ? 3.2 : 2.7) * (portrait ? 2 : 1);
  const cam = R.camera;
  cam.position.copy(T.pos).add(tv.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(rad));
  cam.lookAt(T.pos);
  // Slide the ship clear of the menu column.
  cam.updateMatrixWorld();
  if (portrait) cam.position.addScaledVector(tv.setFromMatrixColumn(cam.matrixWorld, 1), -rad * (hang ? 0.14 : 0.2));
  else if (!hang) cam.position.addScaledVector(tv.setFromMatrixColumn(cam.matrixWorld, 0), -rad * 0.2);
  if (Math.abs(cam.fov - 42) > 0.01) {
    cam.fov = 42;
    cam.updateProjectionMatrix();
  }
  for (const r of T.trails) r.rb.update(dt, tv.copy(r.p).applyEuler(ship.root.rotation).add(ship.root.position), cam, 0.8);
  T.env.update(dt, t, 0);
  R.focusLights(T.pos);
  fx.beginFrame();
  fx.motes(cam.position, tv.set(0, 0, -70), 0.5);
  R.tick(dt);
  fx.update(dt);
}

function showTitle() {
  vox.clear();
  openStage();
  setCraft('voidcat');
  setMode('title');
  audio.music('title', 1.4);
  const c = scores.campaign;
  const go = c && c.index > 0 && c.index < 7;
  const s = screen(`
    <h1>MOON AXIS<em>UNLEASHED</em></h1>
    <p class="lead">1947. The war went up. One Hellcat, one Moon, seven sorties.</p>
    <nav class="menu">
      ${go ? `<button class="main" data-a="cont">Continue Campaign<small>Sortie ${c.index + 1}, ${esc(SORTIES[c.index].name)}</small></button><button data-a="new">New Campaign</button>` : '<button class="main" data-a="new">Launch Campaign</button>'}
      <button data-a="select">Sortie Select 1–7</button>
      <button data-a="hangar">Hangar</button>
      <button data-a="settings">Settings</button>
    </nav>
    <div class="foot"><span>© 2026 Superdooperman</span><span>${scores.total ? `Best campaign ${scores.total.toLocaleString('en-US')}` : 'Headphones recommended'}</span></div>`, 'title');
  on(s, {
    new: () => { camp = { index: 0, flags: { forkDead: false, sichelAlive: true }, total: 0 }; showStory(0); },
    cont: () => { camp = { index: c.index, flags: { ...c.flags }, total: c.total }; showBrief(); },
    select: () => showSelect(),
    hangar: () => showHangar('voidcat', 0),
    settings: () => showSettings(showTitle),
  });
}

const pick = { forkDead: false, sichelAlive: true };
function showSelect() {
  setMode('select');
  const s = screen(`<div class="wrap"><h2>Sortie Select</h2>
    <div class="sorties">${SORTIES.map((x, i) => `<button data-a="go" data-i="${i}"><img alt="" src="./img/${x.card}"><div><b>${i + 1}  ${esc(x.name)}</b><small>${scores.medal(i) ? `<u>${scores.medal(i)}</u>${scores.best(i).toLocaleString('en-US')}` : esc(x.place)}</small></div></button>`).join('')}</div>
    <div class="branch">
      <div class="seg">Fork <span><button data-a="fork" data-v="0">Flying</button><button data-a="fork" data-v="1">Lost</button></span></div>
      <div class="seg">Sichel <span><button data-a="sichel" data-v="1">Escaped</button><button data-a="sichel" data-v="0">Burned</button></span></div>
      <button class="btn" data-a="back">Back</button>
    </div></div>`, 'sheet');
  const paint = () => {
    for (const b of s.querySelectorAll('[data-a=fork]')) b.classList.toggle('on', (b.dataset.v === '1') === pick.forkDead);
    for (const b of s.querySelectorAll('[data-a=sichel]')) b.classList.toggle('on', (b.dataset.v === '1') === pick.sichelAlive);
  };
  paint();
  on(s, {
    go: (b) => { camp = { index: +b.dataset.i, flags: { ...pick }, total: 0, single: true }; showBrief(); },
    fork: (b) => { pick.forkDead = b.dataset.v === '1'; paint(); },
    sichel: (b) => { pick.sichelAlive = b.dataset.v === '1'; paint(); },
    back: showTitle,
  });
}

function showSettings(back) {
  if (mode !== 'paused') setMode('settings');
  const range = (k, label, min = 0, max = 1) => `<label class="rowx">${label}<input type="range" data-k="${k}" min="${min}" max="${max}" step="0.05" value="${settings[k]}"></label>`;
  const seg = (k, label, opts) => `<div class="rowx seg">${label}<span>${opts.map(([v, t]) => `<button data-a="seg" data-k="${k}" data-v="${v}">${t}</button>`).join('')}</span></div>`;
  const s = screen(`<div class="wrap set"><h2>Settings</h2><div style="margin-top:18px">
    ${range('music', 'Music volume')}${range('sfx', 'Effects volume')}${range('voice', 'Voice volume')}
    ${seg('quality', 'Graphics quality', [['low', 'Low'], ['medium', 'Medium'], ['high', 'High']])}
    ${seg('bloom', 'Bloom', [[false, 'Off'], [true, 'On']])}
    ${seg('invert', 'Invert pitch', [[false, 'Off'], [true, 'On']])}
    ${range('sensitivity', 'Stick and mouse sensitivity', 0.5, 1)}
    ${seg('haptics', 'Vibration', [[false, 'Off'], [true, 'On']])}
    </div><div class="btns"><button class="btn main" data-a="back">Done</button></div></div>`, 'sheet');
  const paint = () => {
    for (const b of s.querySelectorAll('[data-a=seg]')) b.classList.toggle('on', String(settings[b.dataset.k]) === b.dataset.v);
    for (const r of s.querySelectorAll('input')) r.style.setProperty('--k', `${((r.value - r.min) / (r.max - r.min)) * 100}%`);
  };
  paint();
  s.addEventListener('input', (e) => {
    setSetting(e.target.dataset.k, +e.target.value);
    paint();
  });
  s.addEventListener('change', (e) => { if (e.target.dataset.k === 'sfx') audio.click(true); });
  on(s, {
    seg: (b) => { const { k, v } = b.dataset; setSetting(k, v === 'true' ? true : v === 'false' ? false : v); paint(); },
    back,
  });
}

function showHangar(kind, pilot) {
  setMode('hangar');
  setCraft(kind);
  const c = CRAFT.find((x) => x[0] === kind);
  const p = PILOTS[pilot];
  const s = screen(`
    <div><h2>Hangar</h2><nav class="menu" style="margin-top:14px">${CRAFT.map(([k]) => `<button data-a="craft" data-k="${k}" class="${k === kind ? 'on' : ''}">${NAMES[k]}</button>`).join('')}</nav><div class="btns back"><button class="btn" data-a="back">Back</button></div></div>
    <div class="spec"><h2>${NAMES[kind]}</h2><p class="lead">${esc(c[1])}</p></div>
    <div class="card"><img alt="" src="./img/charcards/charcard_${p[0]}.jpg"><div class="pilots">${PILOTS.map((x, i) => `<button data-a="pilot" data-i="${i}" class="${i === pilot ? 'on' : ''}" aria-label="${x[1]}"><img alt="" src="./img/charcards/charcard_${x[0]}.jpg"></button>`).join('')}</div><h2 style="font-size:32px">${p[1]}</h2><p>${esc(p[2])}</p></div>`, 'hangar');
  s.querySelector('.menu .on')?.scrollIntoView({ inline: 'center', block: 'nearest' });
  on(s, { craft: (b) => showHangar(b.dataset.k, pilot), pilot: (b) => showHangar(kind, +b.dataset.i), back: showTitle });
  let px = null;
  s.addEventListener('pointerdown', (e) => { if (!e.target.closest('button')) px = e.clientX; });
  s.addEventListener('pointermove', (e) => {
    if (px == null) return;
    title.drag = (px - e.clientX) * 0.006;
    px = e.clientX;
  });
  s.addEventListener('pointerup', () => { px = null; });
}

// ---------------------------------------------------------------- campaign flow

let artTimer = 0;
function showStory(i) {
  setMode('prologue');
  clearTimeout(artTimer);
  const [img, head, body] = STORY[i];
  const next = () => { clearTimeout(artTimer); if (i < STORY.length - 1) showStory(i + 1); else showBrief(); };
  const s = screen(`<div class="art"><img class="on" alt="" src="./img/attract/${img}.jpg"></div><div class="copy"><h2>${head}</h2><p>${esc(body)}</p><div class="btns"><button class="btn main" data-a="next">Next</button><button class="btn" data-a="skip">Skip intro</button></div></div>`, 'brief');
  on(s, { next, skip: () => { clearTimeout(artTimer); showBrief(); } });
  artTimer = setTimeout(next, 7500);
}

function showBrief() {
  const i = camp.index;
  const d = SORTIES[i];
  setMode('briefing');
  vox.clear();
  vox.setFlags(camp.flags);
  audio.music(camp.flags.forkDead && i === 4 ? 'forkDead' : d.music, 1);
  const s = screen(`<div class="art"><img class="on" alt="" src="./img/${d.card}"></div><div class="copy"><div class="n">Sortie ${i + 1} of 7, ${esc(d.place)}</div><h2>${esc(d.name)}</h2><p>${esc(d.brief(camp.flags))}</p><p class="cap"></p><div class="btns"><button class="btn main" data-a="go">Skip</button><button class="btn" data-a="quit">Main menu</button></div></div>`, 'brief');
  const btn = s.querySelector('[data-a=go]');
  const art = s.querySelector('.art');
  const cap = s.querySelector('.cap');
  let ready = false;
  const arm = () => {
    ready = true;
    btn.textContent = 'Launch';
    vox.onIdle = null;
  };
  const still = ([src, text]) => {
    if (!s.isConnected) return;
    const im = new Image();
    im.alt = '';
    im.src = `./img/briefings/${src}.jpg`;
    art.append(im);
    requestAnimationFrame(() => requestAnimationFrame(() => im.classList.add('on')));
    cap.textContent = text;
  };
  vox.onIdle = arm;
  onRadio = (line) => {
    const set = line && STILLS[line.id];
    if (!set) return;
    set.forEach((x, k) => setTimeout(() => { if (vox.lastId === line.id && mode === 'briefing') still(x); }, (k * line.duration * 1000) / set.length));
  };
  on(s, {
    go: () => {
      if (!ready) {
        arm();
        vox.clear();
        return;
      }
      launch();
    },
    quit: () => { vox.onIdle = null; onRadio = null; showTitle(); },
  });
  vox.say(d.radio(camp.flags));
}

function begin() {
  clearTimeout(artTimer);
  vox.onIdle = null;
  onRadio = null;
  vox.clear();
  closeStage();
  ui.replaceChildren();
  hud.clear();
  game.load(camp.index, { flags: { ...camp.flags }, done: debrief, fail: debrief });
  audio.music(SORTIES[camp.index].music, 0.8);
  setMode('play');
}

async function launch() {
  mode = 'loading';
  await curtain(`Sortie ${camp.index + 1}: ${SORTIES[camp.index].name}`, begin);
  vox.bark('cat_launch');
}

function pause() {
  if (mode !== 'play') return;
  setMode('paused');
  audio.pauseMusic(true);
  audio.silence();
  const s = screen(`<div class="wrap" style="max-width:640px"><h2>Paused</h2><p class="lead">Sortie ${game.S.sortie + 1}, ${esc(game.sortie.name)}. ${esc(game.S.objective)}.</p>
    <div class="btns"><button class="btn main" data-a="resume">Resume</button><button class="btn" data-a="retry">Restart sortie</button><button class="btn" data-a="settings">Settings</button><button class="btn" data-a="quit">Quit to title</button></div>
    <div class="keys">${input.padInUse ? '<b>Left stick or D-pad</b>Steer<b>RT, A or X</b>Fire<b>LB or RB</b>Dodge roll<b>LT or Y</b>Boost<b>Start</b>Pause' : '<b>Mouse, WASD or arrows</b>Steer<b>Space or click</b>Fire<b>Shift, E or right-click</b>Dodge roll<b>B or F</b>Boost<b>P or Esc</b>Pause'}</div></div>`, 'sheet');
  on(s, {
    resume,
    retry: () => { audio.pauseMusic(false); launch(); },
    settings: () => showSettings(() => { mode = 'play'; pause(); }),
    quit: () => { audio.pauseMusic(false); stageCurtain(); },
  });
}

function resume() {
  ui.replaceChildren();
  audio.pauseMusic(false);
  setMode('play');
}

const stageCurtain = () => curtain('Back to the carrier', showTitle);

function debrief(r) {
  setMode('debrief');
  const last = r.index === 6;
  if (r.won) {
    scores.record(r.index, r.score, r.medal);
    camp.flags = r.flags;
    camp.total += r.score;
    if (!camp.single) {
      if (last) {
        scores.recordTotal(camp.total);
        scores.saveCampaign(null);
      } else scores.saveCampaign({ index: r.index + 1, flags: r.flags, total: camp.total });
    }
    audio.medal(['BRONZE', 'SILVER', 'GOLD', 'ACE'].indexOf(r.medal));
    if (last) vox.say(['cat_win_01', 'hale_bark_07', 'cat_win_03']);
    else if (r.index === 3 && !r.flags.forkDead) vox.say('hale_bark_05');
    if (last) audio.music('title', 2);
  } else vox.interrupt('cat_lose_01');

  const notes = [];
  if (r.won && r.index === 2) notes.push(r.flags.sichelAlive ? 'Sichel got out. He will be waiting in the throat.' : 'Sichel burned over Selene.');
  if (r.won && r.index === 3) notes.push(r.flags.forkDead ? "Fork is off the board. Don't sit on that channel." : 'Fork is still flying. The hogs are through the doors.');
  if (r.won && r.index === 5) notes.push('The core is dead and the Staff is coming down around you.');
  const num = (n) => Math.round(n).toLocaleString('en-US');
  const head = r.won ? (last ? 'THE PACIFIC STAYS BLUE' : `${SORTIES[r.index].name} COMPLETE`) : 'VOIDCAT LOST';
  const lead = r.won ? (last ? 'The Staff is dark. Come home on the hook, Hellcat.' : notes.join(' ')) : 'The rod still lives.';
  const m = Math.floor(r.time / 60);
  const s = screen(`<div class="wrap" style="max-width:760px"><h2>${esc(head)}</h2><p class="lead">${esc(lead)}</p>
    <div class="medal ${r.won ? r.medal : 'LOST'}">${r.won ? r.medal : 'NO MEDAL'}</div>
    <div class="tally"><div><span>Kills</span><b>${r.kills}</b></div><div><span>Accuracy</span><b>${Math.round(r.accuracy * 100)}%</b></div><div><span>Damage taken</span><b>${r.hurt}</b></div><div><span>Time</span><b>${m}:${String(Math.floor(r.time % 60)).padStart(2, '0')}</b></div>
    ${r.won ? `<div><span>Bonus${r.hurt === 0 ? ', untouched' : ''}</span><b>+${num(r.bonus)}</b></div>` : ''}<div class="sum"><span>Score</span><b>${num(r.score)}</b></div>${!camp.single && r.won ? `<div><span>Campaign total</span><b>${num(camp.total)}</b></div>` : ''}</div>
    <div class="btns">${r.won ? (last || camp.single ? '<button class="btn main" data-a="title">Main menu</button>' : '<button class="btn main" data-a="next">Next sortie</button>') : '<button class="btn main" data-a="retry">Try again</button>'}
    ${r.won && camp.single ? '<button class="btn" data-a="select">Sortie select</button>' : ''}${r.won ? '' : '<button class="btn" data-a="title">Main menu</button>'}</div>${last && r.won ? '<p class="lead" style="margin-top:22px">© 2026 Superdooperman</p>' : ''}</div>`, 'sheet debrief');
  on(s, {
    next: () => { camp.index = r.index + 1; showBrief(); },
    retry: () => { vox.clear(); launch(); },
    select: () => curtain('Back to the carrier', () => { vox.clear(); openStage(); showSelect(); audio.music('title', 1); }),
    title: stageCurtain,
  });
}

// ---------------------------------------------------------------- gamepad menus

let toastTimer = 0;
function toast(text) {
  const t = $('toast');
  t.textContent = text;
  t.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('on'), 2400);
}

/** Move focus to the nearest control in a direction, falling back to document order. */
function moveFocus(dx, dy) {
  const all = [...ui.querySelectorAll('button, input')].filter((n) => n.offsetParent);
  if (!all.length) return;
  const cur = all.includes(document.activeElement) ? document.activeElement : null;
  if (!cur) {
    (ui.querySelector('.main') || all[0]).focus();
    return;
  }
  if (dx && cur.matches('input[type=range]')) {
    if (dx > 0) cur.stepUp();
    else cur.stepDown();
    for (const type of ['input', 'change']) cur.dispatchEvent(new Event(type, { bubbles: true }));
    return;
  }
  const a = cur.getBoundingClientRect();
  let best = null;
  let score = Infinity;
  for (const n of all) {
    if (n === cur) continue;
    const b = n.getBoundingClientRect();
    const ahead = dx ? (b.left + b.width / 2 - a.left - a.width / 2) * dx : (b.top + b.height / 2 - a.top - a.height / 2) * dy;
    const gap = dx ? Math.max(0, b.top - a.bottom, a.top - b.bottom) : Math.max(0, b.left - a.right, a.left - b.right);
    if (ahead < 6 || (dx && gap > 0)) continue;
    const s = ahead + gap * 2.5;
    if (s < score) {
      score = s;
      best = n;
    }
  }
  if (!best) best = all[(all.indexOf(cur) + (dx || dy) + all.length) % all.length];
  best.focus();
}

function padMenu({ navX, navY, accept, back, start }) {
  if (navX || navY) moveFocus(navX, navY);
  const main = ui.querySelector('.main');
  if (accept) {
    const at = document.activeElement;
    (ui.contains(at) && at.matches('button') ? at : main)?.click();
  } else if (back) {
    const way = ui.querySelector('[data-a=back]');
    if (way) way.click();
    else if (mode === 'paused') resume();
    else ui.querySelector('[data-a=quit], [data-a=title], [data-a=skip]')?.click();
  } else if (start) main?.click();
}

// ---------------------------------------------------------------- loop

let onRadio = null;
let lastT = 0;

function advance(dt) {
  const inp = input.sample();
  vox.update(dt);
  if (mode === 'play') {
    if (inp.pause) {
      pause();
      return;
    }
    game.update(dt, inp);
    hud.update(dt, game);
    return;
  }
  if (inp.pause && mode === 'paused') resume();
  else {
    padMenu(input.pad);
    if (title) stageFrame(dt);
  }
}

function frame(now) {
  requestAnimationFrame(frame);
  const raw = (now - lastT) / 1000;
  lastT = now;
  if (raw > 0) fps += (1 / raw - fps) * 0.08;
  if (manual || mode === 'boot' || mode === 'loading') return;
  advance(Math.min(0.05, Math.max(0.0005, raw)));
  // Opaque artwork covers the scene on these screens; save the battery.
  if (mode !== 'prologue' && mode !== 'briefing') R.render();
}

function firstGesture() {
  audio.unlock();
  if (!firstGesture.done) {
    firstGesture.done = true;
    vox.preload();
  }
}

async function main() {
  const bar = (k, t) => {
    $('boot-bar').style.transform = `scaleX(${k})`;
    if (t) $('boot-text').textContent = t;
  };
  const touchy = () => document.body.classList.add('touch');
  if (matchMedia('(pointer: coarse)').matches || innerWidth <= 600) touchy();
  addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') touchy(); firstGesture(); }, { capture: true });
  addEventListener('keydown', (e) => {
    firstGesture();
    if (mode === 'play') return;
    const d = { ArrowDown: 1, ArrowUp: -1 }[e.code];
    if (!d || e.target.matches?.('input')) return;
    const all = [...ui.querySelectorAll('button')];
    const i = all.indexOf(document.activeElement);
    if (all.length) all[(i + d + all.length) % all.length].focus();
  }, { capture: true });
  document.addEventListener('visibilitychange', () => { if (document.hidden && !manual) pause(); });
  $('btn-pause').addEventListener('click', pause);

  await Promise.all(['400', '500', '600', '700', 'italic 800'].map((w) => document.fonts.load(`${w} 40px "Barlow Condensed"`))).catch(() => {});
  bar(0.2, 'Charting the far side');
  await nextFrame();
  R = createRenderer($('game'), settings);
  bar(0.55, 'Fueling the Voidcat');
  await nextFrame();
  fx = createEffects(R);
  hud = createHud(R.camera);
  game = createGame(R, fx, hud);
  input.init();
  input.onPad = (on, wasFlying) => {
    toast(on ? 'Controller connected' : 'Controller disconnected');
    if (wasFlying) pause();
  };
  // Browsers that count a pad button as a gesture may start audio on it; the rest wait for a tap or key.
  input.onPadPress = () => { if (navigator.userActivation?.hasBeenActive ?? true) firstGesture(); };
  vox.onLine = (d) => {
    hud.radio(d);
    onRadio?.(d);
  };
  onSetting((k) => { if (k === 'quality' || k === 'bloom') R.applyQuality(); });
  expose();
  showTitle();
  bar(0.85, 'Clearing the deck');
  await nextFrame();
  stageFrame(0.016);
  R.render();
  bar(1);
  boot.classList.remove('on');
  requestAnimationFrame((t) => {
    lastT = t;
    frame(t);
  });
}

function expose() {
  const idle = { x: 0, y: 0, fire: false, boost: false, roll: 0, pause: false, source: 'keys' };
  window.__MOON_AXIS__ = {
    getState() {
      const { S } = game;
      const live = S.active;
      return {
        scene: mode, sortieIndex: S.sortie, sortieName: SORTIES[S.sortie].name, hp: Math.round(S.hull + S.shield), maxHp: 200,
        rolling: live && game.rolling(), shakeIntensity: live && !game.rolling() ? S.shake : 0,
        enemiesCount: S.enemies.filter((e) => !e.dead && !e.ally).length, tracersCount: S.bolts.length + S.ebolts.length,
        score: S.score, lastVoxId: vox.lastId, bloomEnabled: R.bloomEnabled, fps: Math.round(fps),
      };
    },
    startSortie(index, flags = {}) {
      const i = Math.max(0, Math.min(6, index | 0));
      camp = { index: i, flags: { forkDead: false, sichelAlive: true, ...flags }, total: 0, single: true };
      boot.classList.remove('on');
      begin();
      return this.getState();
    },
    triggerDodgeRoll: (dir = 1) => game.S.active && game.dodge(dir),
    triggerFire: () => game.fireNow(),
    triggerVox: (id) => !!LINES[id] && vox.interrupt(id, { force: true }),
    setAltitude: (y) => game.setAltitude(y),
    // Soak-test helpers: drive the simulation without waiting on the renderer.
    hold(v = true) { manual = v; },
    step(seconds, dt = 1 / 60, render = false) {
      for (let t = 0; t < seconds && mode === 'play'; t += dt) {
        vox.update(dt);
        game.update(dt, { ...idle });
      }
      hud.update(0.001, game);
      if (render) R.render();
      return this.getState();
    },
    autopilot(v = true) { game.S.autopilot = v; },
    game,
    renderer: R,
  };
}

main().catch((err) => {
  console.error(err);
  $('boot-text').textContent = 'This game needs WebGL2. Try a current desktop or mobile browser with hardware acceleration on.';
});
