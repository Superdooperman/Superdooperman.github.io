import * as E from './engine.js';
import * as V from './ui.js';
import { BOAT_DIE, TOWN_DIE } from './rules.js';
import { compass, icon } from './icons.js';
import { helpHtml, CREDIT, COPYRIGHT } from './help.js';
import { wsUrl } from './config.js';
import { cleanCode, validCode, ERRORS } from './net.js';
import { LocalTable, HostTable, GuestTable, savedSeat, SEAT_KEY } from './table.js';
import { startGamepad } from './gamepad.js';

const $ = (q, el = document) => el.querySelector(q);
const app = $('#app'), dialog = $('#dialog'), toasts = $('#toasts');
const esc = V.esc, calm = matchMedia('(prefers-reduced-motion: reduce)');
const footer = `<footer class="credit"><p>${CREDIT}</p><p>${COPYRIGHT}</p></footer>`;

let table = null; // the running game or lobby
let screen = 'home'; // home | local | join | host | table
let tab = 'sea', peek = null, seenLog = 0, lastAsk = '', moves = [], dieKeys = new Set(), endShown = false, lock = null;
const form = { name: '', code: '', count: 2, names: ['', '', '', ''], error: '' };
try { Object.assign(form, JSON.parse(localStorage.getItem('fleet.form')) || {}, { error: '', code: '' }); } catch { /* first visit */ }
const saveForm = () => { try { localStorage.setItem('fleet.form', JSON.stringify(form)); } catch { /* private mode */ } };

/* ---------- toasts ---------- */
function toast(text, kind = '') {
  const el = document.createElement('div');
  el.className = `toast t-${kind}`;
  el.textContent = text;
  toasts.append(el);
  while (toasts.children.length > 3) toasts.firstChild.remove();
  setTimeout(() => el.classList.add('bye'), 3600);
  setTimeout(() => el.remove(), 4000);
}
const notice = (x) => toast(ERRORS[x] || x, 'warn');
function announce(s) {
  const last = s.log.at(-1)?.id || 0;
  if (last < seenLog) { seenLog = last; return; } // undone
  const mine = table.mySeats;
  const fresh = s.log.filter((x) => x.id > seenLog && x.hot && (x.p < 0 || !mine || mine.includes(x.p)));
  seenLog = last;
  fresh.slice(-3).forEach((x) => toast(`${x.p >= 0 && s.players.length > 1 && !mine ? `${s.players[x.p].name}: ` : ''}${x.m}`, x.k));
}

/* ---------- screens ---------- */
const page = (body, back) => `<main class="page">${back ? '<button class="back" data-do="home" data-key="back">Back</button>' : ''}${body}${footer}</main>`;
const error = () => (form.error ? `<p class="error" role="alert">${esc(form.error)}</p>` : '');
const nameField = () => `<label>Your name<input id="name" maxlength="16" autocomplete="off" autocapitalize="words" value="${esc(form.name)}" data-key="name"></label>`;

function home() {
  const saved = LocalTable.saved(), seat = savedSeat(), g = saved?.state;
  return page(`<header class="hero">${compass}<h1>Fleet <span>Dice</span></h1><p>Dice, score sheets and a sharp-eyed first mate for your voyages on Ridback Bay.</p></header>
  ${error()}<nav class="choices">
  ${seat && wsUrl() ? `<button class="primary" data-do="rejoin" data-key="rejoin">Return to room ${esc(seat.code)}<small>as ${esc(seat.name)}</small></button>` : ''}
  ${g && g.phase !== 'end' ? `<button class="primary" data-do="resume" data-key="resume">Resume your voyage<small>Round ${g.round}, ${esc(g.players.map((p) => p.name).join(', '))}</small></button>` : ''}
  <button data-do="go" data-to="local" data-key="local">Play on this device<small>1 to 4 captains, works offline</small></button>
  <button data-do="go" data-to="host" data-key="host">Host an online room<small>Get a code to share</small></button>
  <button data-do="go" data-to="join" data-key="join">Join a room<small>With a five-letter code</small></button>
  <button class="quiet" data-do="help" data-key="help">How to play</button></nav>`);
}
function localForm() {
  return page(`<h2>Who is sailing?</h2><div class="seg" role="group" aria-label="Number of players">${[1, 2, 3, 4].map((n) => `<button data-do="count" data-n="${n}" data-key="count-${n}" aria-pressed="${form.count === n}">${n === 1 ? 'Solo' : n}</button>`).join('')}</div>
  ${form.count === 1 ? '<p class="sum">Eight rounds against Captain Ruth, who crosses out boxes on your sheet.</p>' : ''}
  ${Array.from({ length: form.count }, (_, i) => `<label>Captain ${i + 1}<input data-name="${i}" maxlength="16" autocomplete="off" placeholder="Captain ${i + 1}" value="${esc(form.names[i])}" data-key="n${i}"></label>`).join('')}
  <button class="primary" data-do="sail" data-key="sail">Set sail</button>`, true);
}
function onlineForm(join) {
  const off = !wsUrl();
  return page(`<h2>${join ? 'Join a room' : 'Host a room'}</h2>${off ? '<p class="error">Online rooms are not switched on yet. Play on this device works now.</p>' : ''}${error()}
  ${nameField()}${join ? `<label>Room code<input id="code" class="codein" maxlength="5" autocomplete="off" autocapitalize="characters" spellcheck="false" value="${esc(form.code)}" data-key="code"></label>
  <p class="sum">Rejoining? Use the same name and you get your seat back.</p>` : '<p class="sum">Your device runs the game, so keep it open while you play.</p>'}
  <button class="primary" data-do="${join ? 'joinroom' : 'hostroom'}" data-key="online" ${off ? 'disabled' : ''}>${join ? 'Join' : 'Create room'}</button>`, true);
}
function lobby() {
  const l = table.lobby, host = table.mode === 'host', full = l?.players.length || 0;
  return page(`<h2>Room code</h2><p class="bigcode" id="roomcode">${esc(table.code)}</p>
  ${l ? `<button class="quiet" data-do="share" data-key="share">Share invitation link</button>
  <ol class="crew">${l.players.map((p, i) => `<li>${icon('wheel')}<span>${esc(p.name)}${i === 0 ? ' (host)' : ''}</span><small>${p.online ? 'aboard' : 'offline'}</small>${host && i ? `<button class="quiet" data-do="kick" data-seat="${i}" data-key="kick-${i}">Remove</button>` : ''}</li>`).join('')}</ol>
  ${host ? `<button class="primary" data-do="start" data-key="start" ${full < 2 ? 'disabled' : ''}>${full < 2 ? 'Waiting for another captain' : `Set sail with ${full}`}</button>` : '<p class="sum">Waiting for the host to set sail.</p>'}`
    : `<p class="sum">${table.status === 'reconnecting' ? 'Reconnecting' : 'Connecting'}…</p>`}
  <button class="quiet" data-do="quit" data-key="quit">Leave room</button>`);
}

/* ---------- game ---------- */
function viewSeat(s) {
  const acting = E.pending(s);
  if (!table.mySeats) return { acting, seat: acting[0] ?? 0 };
  return { acting, seat: table.mySeats.find((p) => acting.includes(p)) ?? table.mySeats[0] ?? 0, canAct: table.mySeats.some((p) => acting.includes(p)) };
}
function game() {
  const s = table.state, { acting, seat, canAct = true } = viewSeat(s), live = canAct && acting.includes(seat);
  moves = live ? E.legal(s, seat) : [];
  const ask = `${seat}:${s.acts[seat]}:${s.phase}`;
  const onSheet = V.sheetMoves(moves), tabs = new Set(Object.keys(onSheet).map(V.tabOf));
  if (ask !== lastAsk) { // a new question: show the sheet it is about
    lastAsk = ask;
    if (live) peek = null;
    if (tabs.size && !tabs.has(tab)) tab = [...tabs][0];
  }
  const shown = peek ?? seat, sh = V.sheet(s, shown, shown === seat ? onSheet : {}, tab);
  let head = '', sub = '', opts = '';
  if (s.phase === 'end') { head = 'The voyage is over'; opts = '<button class="opt primary" data-do="scores" data-key="scores">Final scores</button>'; } else if (live) {
    [head, sub] = V.prompt(s, seat);
    opts = V.options(s, seat, moves);
  } else {
    const hostAway = table.mode === 'guest' && table.lobby && !table.lobby.players[0].online;
    head = hostAway ? 'The host is offline' : `Waiting for ${acting.map((p) => esc(s.players[p].name)).join(' and ')}`;
    sub = hostAway ? 'Play resumes when they return.' : 'Tap a name to look at a sheet.';
  }
  if (peek !== null && peek !== seat) opts += `<button class="opt quiet" data-do="unpeek" data-key="unpeek">Back to ${live ? 'the move' : 'my sheet'}</button>`;
  const undo = table.canUndo() ? `<button class="iconbtn" data-do="undo" data-key="undo" aria-label="Undo last move">${icon('undo')}</button>` : '';
  if (!$('.game', app)) app.innerHTML = '<div class="game"><header id="top"></header><div id="chips"></div><div id="tabs" role="tablist"></div><div id="sheet"></div><div id="dock"></div></div>';
  const sheetEl = $('#sheet'), at = sheetEl.scrollTop, same = sheetEl.dataset.at === `${shown}${tab}`;
  $('#top').innerHTML = V.header(s, table.code, table.status);
  $('#chips').innerHTML = V.players(s, shown, acting, table.mySeats, table.lobby);
  $('#tabs').innerHTML = sh.tabs;
  sheetEl.innerHTML = sh.panels + footer;
  sheetEl.dataset.at = `${shown}${tab}`;
  sheetEl.scrollTop = same ? at : 0;
  $('#dock').innerHTML = `<div class="dice">${V.dice(s, moves)}</div><div class="ask"><div><p class="head">${head}</p>${sub ? `<p class="why">${sub}</p>` : ''}</div>${undo}</div><div class="opts">${opts}</div>`;
  toasts.style.bottom = `${$('#dock').offsetHeight + 10}px`;
  rollDice();
  announce(s);
  if (s.phase === 'end' && !endShown) { endShown = true; scores(); }
  if (s.phase !== 'end' && endShown) { endShown = false; dialog.close(); } // the host started a rematch
}
function rollDice() {
  const now = new Set(), els = [...document.querySelectorAll('[data-die]')];
  for (const el of els) {
    const key = el.dataset.die;
    now.add(key);
    if (dieKeys.has(key) || calm.matches || el.classList.contains('blank')) continue;
    const face = $('.face', el), end = face.outerHTML, pool = el.dataset.kind === 'boat' ? BOAT_DIE : TOWN_DIE;
    el.classList.add('rolling');
    let n = 0;
    const timer = setInterval(() => {
      const f = $('.face', el);
      if (!f || !el.isConnected) return clearInterval(timer);
      if (++n > 7) { clearInterval(timer); f.outerHTML = end; el.classList.remove('rolling'); } else f.outerHTML = V.dieFace(pool[Math.floor(Math.random() * pool.length)]);
    }, 75);
  }
  dieKeys = now;
}

/* ---------- render ---------- */
function render() {
  const key = document.activeElement?.dataset?.key;
  const sel = document.activeElement?.selectionStart;
  if (screen === 'table' && table?.stopped) {
    const why = ERRORS[table.stopped] || 'The room closed.', gone = ['no-room', 'removed', 'expired'].includes(table.stopped);
    if (gone) localStorage.removeItem(SEAT_KEY);
    table = null; screen = 'home'; form.error = why;
    dialog.close();
  }
  document.body.dataset.screen = screen;
  if (screen === 'table' && table.state) game();
  else { toasts.style.bottom = ''; app.innerHTML = screen === 'table' ? lobby() : screen === 'local' ? localForm() : screen === 'home' ? home() : onlineForm(screen === 'join'); }
  if (key && !dialog.open) {
    const el = $(`[data-key="${CSS.escape(key)}"]`, app);
    if (el) { el.focus({ preventScroll: true }); if (sel != null && el.setSelectionRange) el.setSelectionRange(sel, sel); } else if (document.documentElement.classList.contains('pad')) ($('#dock .legal, #dock .opt, .sec.legal, .primary', app) || $('button', app))?.focus({ preventScroll: true });
  }
}
function go(to) { screen = to; form.error = ''; render(); scrollTo(0, 0); }
function open(t) {
  table = t; screen = 'table'; peek = null; tab = 'sea'; lastAsk = ''; dieKeys = new Set(); endShown = false; form.error = '';
  seenLog = t.state?.log.at(-1)?.id || 0;
  render(); keepAwake();
}
const hooks = { onChange: () => table && render(), onNotice: notice };
const online = (Kind, extra = {}) => open(new Kind({ url: wsUrl(), name: form.name, ...hooks, ...extra }));
async function keepAwake() {
  if (!table || table.mode === 'local' || lock || document.hidden) return;
  try { lock = await navigator.wakeLock?.request('screen'); lock?.addEventListener('release', () => { lock = null; }); } catch { lock = null; }
}

/* ---------- dialogs ---------- */
function show(html) {
  dialog.innerHTML = `<button class="close" data-do="close" data-key="close" aria-label="Close">Close</button>${html}`;
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
}
function scores() {
  const s = table.state, end = s.phase === 'end';
  show(`${V.scoreTable(s, end)}${end ? `<div class="stack">${table.mode === 'guest' ? '' : '<button class="primary" data-do="rematch">Play again</button>'}<button class="quiet" data-do="close">Look over the sheets</button></div>` : ''}`);
}
const menu = () => show(`<h2>Menu</h2><div class="stack"><button data-do="scores">Scores</button><button data-do="help">How to play</button>
  ${table.canUndo() ? '<button data-do="undo">Undo last move</button>' : ''}<button data-do="leave">Leave the table</button></div>${table.code ? `<p class="sum">Room ${esc(table.code)}</p>` : ''}`);

/* ---------- events ---------- */
const DO = {
  home: () => go('home'),
  go: (d) => go(d.to),
  help: () => show(helpHtml()),
  close: () => dialog.close(),
  count: (d) => { form.count = +d.n; saveForm(); render(); },
  sail: () => {
    const names = Array.from({ length: form.count }, (_, i) => form.names[i].trim() || `Captain ${i + 1}`);
    open(new LocalTable({ names, ...hooks }));
  },
  resume: () => open(new LocalTable({ saved: LocalTable.saved(), ...hooks })),
  hostroom: () => { if (needName()) online(HostTable); },
  joinroom: () => {
    if (!needName()) return;
    if (!validCode(form.code)) { form.error = 'Room codes are five letters, and never use I, L or O.'; return render(); }
    online(GuestTable, { code: form.code });
  },
  rejoin: () => { const seat = savedSeat(); online(seat.host ? HostTable : GuestTable, seat); },
  share: async () => {
    const url = new URL(location.href);
    url.searchParams.set('room', table.code);
    const data = { title: 'Fleet Dice', text: `Join my table with code ${table.code}`, url: url.href };
    try { if (navigator.share) await navigator.share(data); else { await navigator.clipboard.writeText(url.href); toast('Link copied.'); } } catch (e) { if (e.name !== 'AbortError') toast(`Share this code: ${table.code}`); }
  },
  kick: (d) => table.kick(+d.seat),
  start: () => { seenLog = 0; table.start(); },
  quit: () => { table.leave(); table = null; go('home'); },
  leave: () => show(`<h2>Leave the table?</h2><p>${table.mode === 'local' ? 'Your voyage is saved on this device.' : 'Your seat is kept. Return with the same code and name.'}</p><div class="stack"><button class="primary" data-do="reallyleave">Leave</button><button class="quiet" data-do="close">Stay</button></div>`),
  reallyleave: () => { dialog.close(); table.room?.close(); table = null; go('home'); },
  menu, scores,
  rematch: () => { dialog.close(); seenLog = 0; table.rematch(); },
  undo: () => { dialog.close(); if (table.undo()) toast('Took back the last move.'); },
  tab: (d) => { tab = d.tab; render(); },
  view: (d) => { peek = +d.seat; render(); },
  unpeek: () => { peek = null; render(); },
};
function needName() {
  form.name = form.name.trim();
  saveForm();
  form.error = form.name ? '' : 'Enter a name first.';
  if (form.error) render();
  return !form.error;
}
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-do],[data-move]');
  if (!el || el.disabled) return;
  if (el.dataset.move !== undefined) table.act(viewSeat(table.state).seat, moves[+el.dataset.move]);
  else DO[el.dataset.do](el.dataset);
});
document.addEventListener('input', ({ target: t }) => {
  if (t.id === 'name') form.name = t.value;
  else if (t.id === 'code') { form.code = cleanCode(t.value); t.value = form.code; } else if (t.dataset.name) form.names[+t.dataset.name] = t.value;
  saveForm();
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target.matches('input')) $('.primary', app)?.click();
  if (e.key === 'Escape' && !dialog.open) back();
});
function back() {
  if (dialog.open) return dialog.close();
  if (screen !== 'table') return screen === 'home' ? undefined : go('home');
  if (!table.state) return;
  if (peek !== null) return DO.unpeek();
  const s = table.state, d = E.decision(s, viewSeat(s).seat);
  if (d?.k === 'die' && d.src === 'chosen' && !d.rerolled && table.canUndo()) return DO.undo(); // put the die back
  menu();
}
function turnTab(step) {
  if (screen !== 'table' || !table.state || dialog.open) return;
  const keys = V.TABS.map(([k]) => k);
  tab = keys[(keys.indexOf(tab) + step + keys.length) % keys.length];
  render();
  const el = $(`[data-key="tab-${tab}"]`);
  (el?.offsetParent ? el : $(`[data-panel="${tab}"]`))?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  el?.focus({ preventScroll: true });
}
startGamepad({ onBack: back, onTab: turnTab, onConnect: () => toast('Controller ready.') });

const wake = () => { if (!document.hidden) { table?.room?.wake(); keepAwake(); } };
document.addEventListener('visibilitychange', wake);
addEventListener('online', wake);

const invited = cleanCode(new URLSearchParams(location.search).get('room'));
if (validCode(invited)) { form.code = invited; screen = savedSeat()?.code === invited ? 'home' : 'join'; }
render();
if ('serviceWorker' in navigator && isSecureContext) navigator.serviceWorker.register('./sw.js').catch(() => {});
