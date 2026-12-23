/* EdgeTable app controller. © 2026 Superdooperman
 * Local-first: characters, packs and campaigns live in IndexedDB. A room is just a transport plus
 * a shared room state (see protocol.js). Solo mode uses the same code path with no network. */
import { store, debounced } from './store.js';
import { $, $$, esc, setHTML, toast, copyText, download, readFile, icon } from './ui.js';
import { rollCheck, rollExpr, rollD20, rollInitiative, rollHitLocation, rollPoly, rollDie, defaultRng } from './dice.js';
import { blankCharacter, normalizeCharacter, sheetSummary, woundState, luckMax, RULESETS, uid } from './rules.js';
import { applyMessage, emptyRoomState, makeMessage, makeRoomCode, normalizeRoomCode, msgId, persistableState, sortInitiative, stepInitiative, normalizeInitiative, activeAndOnDeck, pushLog } from './protocol.js';
import { createTransport, resolveTransportKind } from './transport.js';
import { parsePackFile } from './packs.js';
import { buildCampaignExport, buildCharacterExport, parseBackup } from './backup.js';
import { buildSessionSummary } from './summary.js';
import * as V from './views.js';
import { renderMapBar, renderMapKit } from './mapui.js';
import { MapView } from './mapview.js';
import { processMapImage, processPortrait } from './mapimage.js';
import * as TU from './tutorial.js';
import * as WZ from './wizard.js';
import * as FG from './fieldguide.js';
import {
  emptyMap, normalizeMap, normalizeMapState, parseMapJSON, exportMapJSON, presetMap, resizeMap, beginStroke, paintCell, endStroke, undo as undoEdit,
  setFogCells, makeFog, canMoveToken, chunkImage, ImageAssembler, getTile, tokenCell, iconForRole, mapUid, normalizeBands, DEFAULT_BANDS, BAND_NAMES, EMPTY_TILE, TILE_CODES,
} from './map.js';

const CFG = window.EDGETABLE_CONFIG || {};
const DEFAULT_SETTINGS = { ruleset: 'cp2020', lethality: 'cinematic', transport: CFG.transport || 'auto', relayUrl: CFG.relayUrl || '', secretRolls: false, name: '', beginnerHints: true };
const num = (v) => (Number.isFinite(Number(v)) ? Math.trunc(Number(v)) : 0);

const S = {
  clientId: null,
  settings: { ...DEFAULT_SETTINGS },
  mode: 'home', // home | solo | room
  role: 'player',
  name: '',
  code: null,
  status: 'idle',
  characters: [],
  activeId: null,
  room: emptyRoomState(),
  rulings: '',
  sceneDraft: { title: '', notes: '' },
  packs: [],
  pendingLuck: 0,
  tab: 'dice',
  check: { stat: 'REF', statVal: 5, skill: 0, mods: 0, dv: 0, expr: '2d6+1', d20: 'normal', d20mod: 0, secret: false },
  iniForm: { kind: 'npc', name: '', ref: '', mods: '', count: 4 },
  lastResult: null,
  popResult: false,
  logFilter: 'all',
  refQuery: '',
  refOpen: {},
  handoutHidden: false,
  unseenLog: false,
  selection: null,
  desk: 'table', // desktop workspace: 'table' (classic columns) or 'map'
  guide: { open: false, query: '', category: 'all', openIds: {} }, // built-in Field Guide modal (v1.4.0)
  tutorial: null, // tutorial mode state (see tutorial.js); null outside the tutorial
  mapUi: { tool: 'move', editor: false, paint: '#', selected: null, ruler: null, preset: 'preset:neon-alley', saved: [], name: '', spawn: { label: '', kind: 'enemy', icon: 'mook', color: '#ff4d6d' } },
};
let transport = null;
const mapEd = { map: null, undo: [], stroke: null, maxUndo: 100 }; // GM editor undo stack (shared map.js editor shape)
const imgData = new ImageAssembler(); // custom map images: id -> data URL (memory)
const imgEls = new Map();

/* ---------- context handed to the views ---------- */
const A = {
  S,
  me: () => ({ clientId: S.clientId, name: S.name || 'Guest', role: S.mode === 'solo' || (S.mode === 'tutorial' && !!(S.tutorial && S.tutorial.practice)) ? 'gm' : S.role }),
  isSolo: () => S.mode === 'solo' || (S.mode === 'tutorial' && !(S.tutorial && S.tutorial.practice)),
  isTutorial: () => S.mode === 'tutorial',
  hintsOn: () => S.settings.beginnerHints !== false,
  isGM: () => S.mode === 'solo' || S.role === 'gm' || (S.mode === 'tutorial' && !!(S.tutorial && S.tutorial.practice)),
  isRoomGM: () => S.mode === 'room' && S.role === 'gm',
  activeChar: () => (A.isRoomGM() ? null : S.characters.find((c) => c.id === S.activeId) || null),
  ruleset: () => (S.mode === 'room' && S.role !== 'gm' && S.room.scene.ruleset) || S.settings.ruleset || 'cp2020',
  lethality: () => (S.mode === 'room' && S.role !== 'gm' && S.room.scene.lethality) || S.settings.lethality || 'cinematic',
  canSecret: () => A.isGM() && !!S.settings.secretRolls,
  inviteLink: () => `${location.origin}${location.pathname}?room=${S.code}`,
  transportLabel: () => (transport ? (transport.kind === 'relay' ? 'relay' : transport.kind === 'local' ? 'local tabs' : 'solo') : ''),
  glanceRows,
  canUndo: () => mapEd.undo.length > 0,
};

function glanceRows() {
  const rs = A.ruleset();
  if (S.mode === 'solo') return S.characters.map((c) => ({ ...sheetSummary(c, rs), key: c.id, online: 'local' }));
  return Object.values(S.room.sheets)
    .filter((s) => s && s.summary)
    .map((s) => ({ ...s.summary, key: s.clientId, player: s.name, online: !!(S.room.clients[s.clientId] || {}).online }))
    .sort((a, b) => String(a.handle).localeCompare(String(b.handle)));
}

/* ---------- persistence ---------- */
const saveSettings = () => store.kvSet('settings', S.settings).catch(() => {});
const saveChar = debounced((c) => { if (S.mode === 'tutorial' && !(S.tutorial && S.tutorial.kept)) return; return store.putCharacter(normalizeCharacter(c)).catch((e) => console.warn('save failed', e)); }, 300);
const saveCampaign = debounced(() => {
  if (S.mode === 'solo') return store.putCampaign({ id: 'solo', room: persistableState(S.room), rulings: S.rulings, sceneDraft: S.sceneDraft, savedAt: Date.now() }).catch(() => {});
  if (S.mode === 'room' && S.role === 'gm') return store.putCampaign({ id: `room:${S.code}`, room: persistableState(S.room), rulings: S.rulings, sceneDraft: S.sceneDraft, savedAt: Date.now() }).catch(() => {});
  return null;
}, 400);
const publishSheet = debounced(() => {
  const ch = A.activeChar();
  if (S.mode !== 'room' || S.role === 'gm' || !ch || !transport) return;
  send('sheet', { charId: ch.id, summary: sheetSummary(ch, A.ruleset()), sheet: normalizeCharacter(ch) });
}, 200);

/* ---------- messaging ---------- */
function send(t, d) {
  const msg = makeMessage(t, d, A.me());
  applyMessage(S.room, msg);
  if (transport) transport.send(msg);
  if (t === 'roll' || t === 'event') S.unseenLog = S.tab !== 'log';
  saveCampaign();
  render();
  return msg;
}

function sendHello() {
  if (S.mode !== 'room') return;
  store.kvGet(`gmkey:${S.code}`).catch(() => null).then((gmKey) => {
    send('hello', { clientId: S.clientId, name: S.name, role: S.role, gmKey: S.role === 'gm' ? gmKey || '' : undefined });
    if (S.role === 'gm' && S.settings.rangeBands && JSON.stringify(normalizeBands(S.settings.rangeBands)) !== JSON.stringify(S.room.map.settings.bands)) setTimeout(() => send('map-settings', { settings: { bands: normalizeBands(S.settings.rangeBands) } }), 400);
    if (S.role !== 'gm') { publishSheet(); publishSheet.flush(); }
  });
}

function onStatus(status, info) {
  S.status = status;
  if (status === 'open' && (info.resync !== false)) sendHello();
  renderHeader();
}

function onMessage(msg) {
  if (!msg || !msg.t) return;
  if (msg.to && msg.to !== S.clientId) return;
  const trusted = msg.from === 'relay' || msg.host === true;
  if (msg.t === 'map-image') { onImageChunk(msg); return; }
  if (msg.t === 'map-image-need') { onImageNeed(msg); return; }
  if (msg.t === 'snapshot') {
    if (msg.to && msg.to !== S.clientId) return;
    const flag = `et-hs-${S.code}`;
    const keep = !sessionStorage.getItem(flag);
    if (msg.from !== 'local-store') sessionStorage.setItem(flag, '1');
    const prevHandout = S.room.handout && S.room.handout.id;
    applyMessage(S.room, msg, { trustRoster: true, keepHandout: keep });
    if (msg.d && msg.d.you && msg.d.you.role && msg.d.you.role !== S.role) {
      S.role = msg.d.you.role;
      sessionStorage.setItem('et-session', JSON.stringify({ mode: S.mode, code: S.code, role: S.role, name: S.name }));
      applyLayout();
    }
    if (S.room.handout && S.room.handout.id !== prevHandout) S.handoutHidden = false;
    if (S.role === 'gm' && !S.sceneDraft.title && !S.sceneDraft.notes && S.room.scene.title) S.sceneDraft = { title: S.room.scene.title, notes: S.room.scene.notes };
    if (S.role !== 'gm') publishSheet();
    afterMapStateChange();
    render();
    return;
  }
  if (msg.t === 'event' && msg.d && msg.d.notice) { toast(msg.d.notice, 'warn', 4000); return; }
  const prevHandout = S.room.handout && S.room.handout.id;
  const changed = applyMessage(S.room, msg, { trustRoster: trusted });
  if (!changed) return;
  if (msg.t === 'handout' && S.room.handout && S.room.handout.id !== prevHandout) {
    S.handoutHidden = false;
    if (S.role !== 'gm') toast(`Handout: ${S.room.handout.title}`, 'hand', 3200);
  }
  if (msg.t === 'handout-clear' && prevHandout && S.role !== 'gm') toast('The GM cleared the handout', 'info');
  if (msg.t === 'roll' || msg.t === 'event') {
    if (S.tab !== 'log') S.unseenLog = true;
    const e = msg.d && msg.d.entry;
    if (A.isRoomGM() && e && e.kind === 'init') autoApplyInitiative(msg.from, e.total);
  }
  if (msg.t === 'scene' && S.role !== 'gm') toast(`Scene: ${S.room.scene.title || 'updated'}`, 'info');
  if (msg.t === 'map-set' || msg.t === 'map-image-clear') afterMapStateChange();
  saveCampaign();
  render();
}

/* ---------- entering / leaving ---------- */
async function ensureCharacter() {
  const key = S.mode === 'solo' ? 'active:solo' : `active:${String(S.name).toLowerCase()}`;
  let id = sessionStorage.getItem('et-active');
  if (!id || !S.characters.some((c) => c.id === id)) id = await store.kvGet(key).catch(() => null);
  if (!id || !S.characters.some((c) => c.id === id)) {
    const byName = S.mode === 'room' && S.characters.find((c) => c.handle && c.handle.toLowerCase() === String(S.name).toLowerCase() && !c.isBot);
    if (byName) id = byName.id;
  }
  if (!id || !S.characters.some((c) => c.id === id)) {
    const c = blankCharacter(S.mode === 'solo' ? (S.name || 'Runner') : S.name);
    S.characters.push(c);
    await store.putCharacter(c).catch(() => {});
    id = c.id;
  }
  setActive(id, key);
}
function setActive(id, key) {
  S.activeId = id;
  sessionStorage.setItem('et-active', id);
  store.kvSet(key || (S.mode === 'solo' ? 'active:solo' : `active:${String(S.name).toLowerCase()}`), id).catch(() => {});
  S.pendingLuck = 0;
}

async function enter(session) {
  S.mode = session.mode;
  S.role = session.mode === 'solo' ? 'gm' : session.role === 'gm' ? 'gm' : 'player';
  S.name = String(session.name || S.settings.name || (S.mode === 'solo' ? 'Runner' : 'Guest')).slice(0, 40);
  S.code = session.mode === 'room' ? session.code : null;
  S.room = emptyRoomState();
  S.rulings = '';
  S.sceneDraft = { title: '', notes: '' };
  S.lastResult = null;
  S.handoutHidden = false;
  S.mapUi.selected = null; S.mapUi.ruler = null; S.mapUi.editor = false; S.mapUi.tool = 'move';
  mapEd.undo = []; mapEd.stroke = null;
  mapView.ruler = null; mapView.fitted = false;
  S.tab = S.role === 'gm' && S.mode === 'room' ? 'table' : 'dice';
  sessionStorage.setItem('et-session', JSON.stringify({ mode: S.mode, code: S.code, role: S.role, name: S.name }));
  if (S.name && S.mode === 'room') { S.settings.name = S.name; saveSettings(); }

  if (!A.isRoomGM()) await ensureCharacter();
  const camp = await store.getCampaign(S.mode === 'solo' ? 'solo' : `room:${S.code}`).catch(() => null);
  if (camp) {
    S.rulings = camp.rulings || '';
    S.sceneDraft = camp.sceneDraft || S.sceneDraft;
    if (S.mode === 'solo' && camp.room) applyMessage(S.room, { t: 'snapshot', d: { state: camp.room } }, { trustRoster: true });
  }
  if (S.mode === 'solo') S.room.clients[S.clientId] = { clientId: S.clientId, name: S.name, role: 'gm', online: true, lastSeen: Date.now() };
  if (S.mode === 'solo') afterMapStateChange();

  if (transport) transport.close();
  transport = createTransport({ mode: S.settings.transport, relayUrl: S.settings.relayUrl, code: S.code, me: A.me(), isHost: S.role === 'gm', solo: S.mode === 'solo' || S.mode === 'tutorial' });
  transport.onMessage(onMessage);
  transport.onStatus(onStatus);

  if (S.mode === 'room') history.replaceState(null, '', `${location.pathname}?room=${S.code}`);
  else history.replaceState(null, '', location.pathname);
  document.body.className = `screen-app mode-${S.mode} role-${S.role}`;
  $('#home').hidden = true;
  $('#app').hidden = false;
  applyLayout();
  transport.connect();
  render();
}

function leave() {
  if (S.mode === 'tutorial' || (S.tutorial && S.tutorial.active && S.mode === 'home')) { tutExit({ home: false }); }
  if (transport) transport.close();
  transport = null;
  sessionStorage.removeItem('et-session');
  sessionStorage.removeItem('et-active');
  S.mode = 'home';
  S.room = emptyRoomState();
  history.replaceState(null, '', location.pathname);
  showHome();
}

function showHome(prefillCode) {
  document.body.className = 'screen-home';
  $('#app').hidden = true;
  $('#handout').hidden = true;
  const pill = $('#handout-pill');
  if (pill) pill.hidden = true;
  $('#home').hidden = false;
  $('#join-name').value = S.settings.name || '';
  $('#create-name').value = S.settings.name || '';
  if (prefillCode) {
    $('#join-code').value = prefillCode;
    $('#card-join').classList.add('invited');
    setTimeout(() => $('#join-name').focus(), 50);
  }
  const kind = resolveTransportKind(S.settings.transport, S.settings.relayUrl);
  renderCoach();
  $('#home-transport').textContent = kind === 'relay' ? `Rooms use the relay at ${S.settings.relayUrl}` : 'Rooms use local tabs on this device (no relay configured).';
}

/* ---------- layout ---------- */
const MAP_TAB = ['map', 'Map', 'map', ['map', 'mapkit']];
const TABS = {
  player: [['dice', 'Dice', 'dice', ['dice']], ['sheet', 'Sheet', 'sheet', ['sheet']], MAP_TAB, ['log', 'Log', 'log', ['log']], ['room', 'Room', 'room', ['room']]],
  gm: [['table', 'Table', 'table', ['glance', 'scene']], MAP_TAB, ['dice', 'Dice', 'dice', ['dice']], ['ref', 'Ref', 'ref', ['ref']], ['log', 'Log', 'log', ['log']], ['room', 'Room', 'room', ['room']]],
  solo: [['dice', 'Dice', 'dice', ['dice']], ['sheet', 'Sheet', 'sheet', ['sheet']], MAP_TAB, ['table', 'Table', 'table', ['glance', 'scene']], ['ref', 'Ref', 'ref', ['ref']], ['log', 'Log', 'log', ['log']], ['room', 'More', 'room', ['room']]],
};
const COLS = {
  player: [['sheet'], ['dice', 'room'], ['log']],
  gm: [['glance', 'room'], ['scene', 'dice'], ['ref'], ['log']],
  solo: [['sheet'], ['dice', 'scene'], ['glance', 'ref', 'room'], ['log']],
};
const COLS_MAP = { // desktop "Map" workspace
  player: [['map'], ['mapkit', 'dice', 'log']],
  gm: [['map'], ['mapkit', 'glance', 'scene', 'log']],
  solo: [['map'], ['mapkit', 'dice', 'glance', 'log']],
};
const desktopMQ = window.matchMedia('(min-width: 1000px)');
const layoutKind = () => (S.mode === 'tutorial' ? (S.tutorial && S.tutorial.practice ? 'gm' : 'player') : S.mode === 'solo' ? 'solo' : S.role === 'gm' ? 'gm' : 'player');

function applyLayout() {
  if (S.mode === 'home') return;
  const kind = layoutKind();
  const layout = $('#layout');
  const stash = $('#panels');
  $$('.panel').forEach((p) => stash.appendChild(p));
  layout.innerHTML = '';
  const tabs = TABS[kind];
  if (!tabs.some((t) => t[0] === S.tab)) S.tab = tabs[0][0];
  layout.classList.toggle('desk-map', desktopMQ.matches && S.desk === 'map');
  if (desktopMQ.matches) {
    const cols = (S.desk === 'map' ? COLS_MAP : COLS)[kind];
    layout.dataset.cols = String(cols.length);
    cols.forEach((names, i) => {
      const col = document.createElement('div');
      col.className = `col ${i === 0 && kind !== 'gm' && S.desk !== 'map' ? 'flow' : ''}`;
      names.forEach((n) => col.appendChild($(`#p-${n}`)));
      layout.appendChild(col);
    });
  } else {
    delete layout.dataset.cols;
    const t = tabs.find((x) => x[0] === S.tab);
    t[3].forEach((n) => layout.appendChild($(`#p-${n}`)));
  }
  renderTabs();
}
desktopMQ.addEventListener('change', () => { applyLayout(); render(); });

function renderTabs() {
  const tabs = TABS[layoutKind()];
  setHTML($('#tabbar'), tabs.map(([id, label, ic]) => `<button class="tab ${S.tab === id ? 'on' : ''}" data-act="tab" data-v="${id}" id="tab-${id}" aria-current="${S.tab === id ? 'page' : 'false'}">${icon(ic)}<span>${label}</span>${id === 'log' && S.unseenLog ? '<span class="pip"></span>' : ''}${id === 'room' && S.room.handout && S.handoutHidden && S.role !== 'gm' ? '<span class="pip"></span>' : ''}</button>`).join(''));
}

/* ---------- rendering ---------- */
let rafPending = false;
function render() {
  if (rafPending) return;
  rafPending = true;
  requestAnimationFrame(() => { rafPending = false; renderNow(); });
}
function renderNow(skipSheet = false) {
  if (S.mode === 'home') return;
  const kind = layoutKind();
  const pb = (id) => $(`#p-${id} .pb`);
  setHTML(pb('dice'), V.renderDice(A));
  if (!skipSheet && kind !== 'gm') setHTML(pb('sheet'), V.renderSheet(A));
  setHTML(pb('log'), V.renderLog(A));
  setHTML(pb('room'), V.renderRoom(A));
  if (kind !== 'player') {
    setHTML(pb('glance'), V.renderGlance(A));
    setHTML(pb('scene'), V.renderScene(A));
    setHTML(pb('ref'), V.renderRef(A));
  }
  renderMap();
  if (desktopMQ.matches || S.tab === 'log') S.unseenLog = false;
  S.popResult = false;
  renderHeader();
  renderHintsButton();
  renderCoach();
  renderTabs();
  renderHandout();
}

function renderMap() {
  { const T0 = tut(); if (T0 && !T0.gm && T0.step >= 4 && tutChar()) tutSetupMap(); }
  if (S.mapUi.selected && !S.room.map.tokens[S.mapUi.selected]) S.mapUi.selected = null;
  if (!A.isGM() && ['paint', 'reveal', 'hide'].includes(S.mapUi.tool)) S.mapUi.tool = 'move';
  if (S.mapUi.tool === 'paint' && !S.mapUi.editor) S.mapUi.tool = 'move';
  if ((S.mapUi.tool === 'reveal' || S.mapUi.tool === 'hide') && !S.room.map.settings.fogEnabled) S.mapUi.tool = 'move';
  setHTML($('#map-bar'), renderMapBar(A));
  setHTML($('#p-mapkit .pb'), renderMapKit(A));
  const stage = $('#map-stage');
  const tm = S.room.map.tilemap;
  if (stage && !desktopMQ.matches && tm && stage.clientWidth) { // phones: size the stage to the map's aspect ratio
    const h = `${Math.round(Math.min(window.innerHeight * 0.62, Math.max(260, (stage.clientWidth * tm.rows) / tm.cols + 18)))}px`;
    if (stage.style.height !== h) stage.style.height = h;
  } else if (stage && stage.style.height && (desktopMQ.matches || !tm)) stage.style.height = '';
  const ph = $('#p-mapkit .ph');
  if (ph) ph.textContent = A.isGM() ? 'Map kit' : 'Minis';
  mapView.draw();
}

function renderHeader() {
  if (S.mode === 'home') return;
  const desk = $('#tb-desk');
  if (desk) setHTML(desk, [['table', 'Table'], ['map', 'Map']].map(([v, l]) => `<button class="${S.desk === v ? 'on' : ''}" data-act="desk" data-v="${v}" id="desk-${v}" type="button">${l}</button>`).join(''));
  const sc = S.room.scene;
  setHTML($('#tb-scene'), sc.title ? `<b class="sc-k">Scene</b> <span class="sc-t">${esc(sc.title)}</span>` : `<span class="dim">${S.mode === 'tutorial' ? (S.tutorial && S.tutorial.practice ? 'GM practice table' : 'Tutorial') : S.mode === 'solo' ? 'Solo table' : A.isRoomGM() ? 'Set a scene to frame the stakes' : 'Waiting for the GM to set a scene'}</span>`);
  const room = $('#tb-room');
  if (S.mode === 'room') { room.hidden = false; setHTML(room, `${icon('link')}${esc(S.code)}`); } else if (S.mode === 'tutorial') { room.hidden = false; setHTML(room, S.tutorial && S.tutorial.practice ? esc(S.code) : 'TUTORIAL'); } else { room.hidden = false; setHTML(room, 'SOLO'); }
  const st = S.mode === 'solo' || S.mode === 'tutorial' ? ['local', S.mode === 'tutorial' ? 'Tutorial · offline' : 'Solo · offline'] : S.status === 'open' ? ['on', transport && transport.kind === 'relay' ? 'Online' : 'Local tabs'] : S.status === 'reconnecting' || S.status === 'connecting' ? ['warn', 'Reconnecting'] : ['off', 'Offline'];
  setHTML($('#tb-status'), `<span class="dot ${st[0]}"></span><span class="st-label">${st[1]}</span>`);
  $('#tb-status').title = st[1];
  setHTML($('#tb-summary'), icon('summary'));
  setHTML($('#tb-settings'), icon('gear'));
  setHTML($('#tb-leave'), icon('exit'));
  const strip = $('#strip');
  const ini = S.room.initiative;
  const { active, onDeck } = activeAndOnDeck(ini);
  if (ini.active && active) {
    const mine = A.activeChar();
    const isMe = active.clientId && (active.clientId === S.clientId || (S.mode === 'solo' && mine && active.clientId === mine.id));
    const deckMe = onDeck && onDeck.clientId && onDeck.clientId === S.clientId;
    strip.hidden = false;
    strip.className = `strip ${isMe ? 'me' : ''}`;
    setHTML(strip, `<span class="rnd">ROUND ${ini.round}</span><span>▶ ${isMe ? '<b>Your turn</b>' : `Active: <b id="strip-active">${esc(active.name)}</b>`}</span>${onDeck ? `<span class="muted">On deck: ${deckMe ? '<b>you</b>' : esc(onDeck.name)}</span>` : ''}`);
  } else strip.hidden = true;
}

function renderHandout() {
  const el = $('#handout');
  const h = S.room.handout;
  let pill = $('#handout-pill');
  if (!pill) {
    pill = document.createElement('button');
    pill.id = 'handout-pill';
    pill.className = 'btn btn-magenta btn-sm handout-pill';
    pill.title = 'Show the GM handout'; pill.setAttribute('aria-label', 'Show the GM handout');
    pill.dataset.act = 'handout-show';
    pill.hidden = true;
    ($('.tb-right') || document.body).prepend(pill);
  }
  if (h && !S.handoutHidden && S.mode !== 'home') { setHTML(el, V.renderHandout(A)); el.hidden = false; pill.hidden = true; }
  else { el.hidden = true; pill.hidden = !(h && S.mode !== 'home' && !A.isRoomGM()); pill.innerHTML = `${icon('share')}<span class="hp-label"> Handout</span>`; }
}

/* ---------- rolling ---------- */
function whoName() {
  if (A.isRoomGM()) return `${S.name} (GM)`;
  const ch = A.activeChar();
  return (ch && ch.handle) || S.name || 'Someone';
}
function logRoll(result, label, extra = {}) {
  const entry = {
    id: msgId(), ts: Date.now(), who: whoName(), whoId: S.clientId, kind: result.kind, label, breakdown: result.breakdown, total: result.total,
    dice: result.dice, crit: !!result.crit, fumble: !!result.fumble, luck: result.luck || 0, location: result.location || null,
  };
  S.lastResult = { ...entry, dv: extra.dv || 0 };
  S.popResult = true;
  if (S.check.secret && A.canSecret()) {
    pushLog(S.room.log, { ...entry, secret: true, label: `Secret: ${label}`, breakdown: `${result.breakdown}` });
    const pub = { ...entry, secret: true, label: 'GM made a secret roll', breakdown: '', total: null, dice: [] };
    if (transport && S.mode === 'room') transport.send(makeMessage('roll', { entry: pub }, A.me()));
    saveCampaign();
    render();
    return entry;
  }
  send('roll', { entry });
  return entry;
}
function feedEvent(text, kind = 'event') {
  const entry = { id: msgId(), ts: Date.now(), who: whoName(), whoId: S.clientId, kind, label: text };
  send('event', { entry });
}
const pendingEvents = new Map();
function feedEventSoon(key, fn) {
  clearTimeout(pendingEvents.get(key));
  pendingEvents.set(key, setTimeout(() => { pendingEvents.delete(key); const t = fn(); if (t) feedEvent(t); }, 1200));
}

function doCheck(parts, label) {
  const luck = S.pendingLuck;
  S.pendingLuck = 0;
  const r = rollCheck({ parts, luck });
  return logRoll(r, label, { dv: num(S.check.dv) });
}

/* ---------- character mutations ---------- */
function charChanged(ch, { rerender = true } = {}) {
  if (!ch) return;
  ch.updatedAt = Date.now();
  saveChar(ch);
  publishSheet();
  if (rerender) render(); else { renderNow(true); }
}
function setPath(obj, path, value) {
  const keys = path.split('.');
  let o = obj;
  for (let i = 0; i < keys.length - 1; i++) {
    const k = /^\d+$/.test(keys[i]) ? Number(keys[i]) : keys[i];
    if (o[k] == null) o[k] = {};
    o = o[k];
  }
  o[keys[keys.length - 1]] = value;
}

/* ---------- initiative ---------- */
function sendInitiative(ini) {
  const i = normalizeInitiative(ini);
  i.updatedAt = Date.now();
  send('initiative', { initiative: i });
}
function autoApplyInitiative(fromId, total) {
  const ini = normalizeInitiative(S.room.initiative);
  const c = ini.combatants.find((x) => x.clientId === fromId);
  if (!c) return;
  c.init = total;
  sendInitiative(ini.active ? ini : sortInitiative(ini));
}

/* ---------- map & minis ---------- */
const mapView = new MapView({
  mapState: () => S.room.map,
  viewer: () => A.me(),
  tool: () => S.mapUi.tool,
  selectedId: () => S.mapUi.selected,
  image: (id) => imageEl(id),
  canMove: (t) => canMoveToken(A.me(), t, S.room.map.settings),
  bands: () => S.room.map.settings.bands,
  onSelect: (id) => { if (S.mapUi.selected !== id) { S.mapUi.selected = id; render(); } },
  onTokenMove: (id, x, y, final) => queueMove(id, x, y, final),
  onPaint: (cells, final) => paintCells(cells, final),
  onFog: (cells, hidden, final) => brushFog(cells, hidden, final),
  onRuler: (r) => { S.mapUi.ruler = r; setHTML($('#map-bar'), renderMapBar(A)); const T = tut(); if (T && !T.gm && T.step === 4 && r && !T.measured) { T.measured = true; renderCoachSoon(); } },
});

function imageEl(id) {
  if (!id) return null;
  let el = imgEls.get(id);
  if (!el) {
    const url = imgData.get(id);
    if (!url) return null;
    el = new Image();
    el.onload = () => { mapView.draw(); document.documentElement.dataset.mapImage = id; };
    el.src = url;
    imgEls.set(id, el);
  }
  return el.complete && el.naturalWidth ? el : null;
}

/** After a snapshot / map change: GM pulls its own image from IndexedDB, players ask for a missing image. */
function afterMapStateChange() {
  const im = S.room.map.image;
  if (!im) return;
  if (A.isGM()) {
    if (!imgData.has(im.id)) store.getImage(im.id).then((r) => { if (r && r.dataUrl) { imgData.set(im.id, r.dataUrl); mapView.draw(); } }).catch(() => {});
    return;
  }
  checkImageNeed();
}
const needTries = new Map();
let needTimer = null;
function checkImageNeed() {
  const im = S.room.map.image;
  if (!im || S.mode !== 'room' || A.isGM() || imgData.has(im.id)) return;
  clearTimeout(needTimer);
  needTimer = setTimeout(() => {
    const cur = S.room.map.image;
    if (!cur || imgData.has(cur.id) || !transport) return;
    const n = (needTries.get(cur.id) || 0) + 1;
    needTries.set(cur.id, n);
    if (n > 6) return;
    transport.send(makeMessage('map-image-need', { id: cur.id }, A.me()));
    checkImageNeed();
  }, needTries.get(im.id) ? 4000 : 1500);
}
function onImageChunk(msg) {
  if (msg.role !== 'gm') return;
  const changed = applyMessage(S.room, msg);
  const url = imgData.add(msg.d || {});
  if (url) { mapView.draw(); render(); return; }
  if (changed) { saveCampaign(); render(); checkImageNeed(); }
}
const lastStream = new Map();
function onImageNeed(msg) {
  const im = S.room.map.image;
  if (!A.isGM() || !im || !msg.d || msg.d.id !== im.id || !imgData.has(im.id)) return;
  const k = msg.from || '?';
  if (Date.now() - (lastStream.get(k) || 0) < 2500) return;
  lastStream.set(k, Date.now());
  streamImage(im.id, msg.from);
}
/** Send the image as chunk messages (each far below the relay's 64 KB message cap). */
function streamImage(id, to = null) {
  const url = imgData.get(id);
  const meta = S.room.map.image;
  if (!url || !meta || meta.id !== id) return;
  for (const c of chunkImage(id, url, meta)) {
    const m = makeMessage('map-image', c, A.me(), to ? { to } : {});
    if (!to) applyMessage(S.room, m);
    if (transport && S.mode === 'room') transport.send(m);
  }
}
async function importMapImage(file) {
  if (!A.isGM() || !file) return;
  try {
    toast('Processing image in your browser…', 'info', 1800);
    const r = await processMapImage(file);
    const id = mapUid('img');
    const name = String(file.name || 'map image').replace(/\.[a-z0-9]+$/i, '').slice(0, 60);
    await store.putImage({ id, name, dataUrl: r.dataUrl, w: r.w, h: r.h, bytes: r.bytes, savedAt: Date.now() }).catch(() => {});
    imgData.set(id, r.dataUrl);
    const cur = S.room.map.tilemap;
    const cols = cur ? cur.cols : 24;
    const rows = cur ? cur.rows : Math.max(6, Math.min(40, Math.round(24 * r.h / r.w)));
    pushMapUndo();
    send('map-set', { tilemap: { ...emptyMap(cols, rows, name, EMPTY_TILE), name } }); // void tiles: the image shows through
    const first = chunkImage(id, r.dataUrl, { name, w: r.w, h: r.h, bytes: r.bytes })[0];
    applyMessage(S.room, makeMessage('map-image', first, A.me())); // sets the image meta locally
    streamImage(id);
    saveCampaign();
    render();
    toast(`Map image ready: ${r.w}×${r.h}, ${Math.round(r.bytes / 1024)} KB (${r.mime.replace('image/', '')})`, 'ok', 3200);
  } catch (e) {
    toast(`Image import failed: ${e.message}`, 'err', 4000);
  }
}

/* token moves: throttled while dragging, exact on drop */
let movePending = null;
let moveTimer = null;
function queueMove(id, x, y, final) {
  movePending = { id, x, y };
  if (final) { clearTimeout(moveTimer); moveTimer = null; flushMove(); return; }
  if (!moveTimer) moveTimer = setTimeout(() => { moveTimer = null; flushMove(); }, 90);
}
function flushMove() {
  const p = movePending; movePending = null;
  if (p && S.mode === 'tutorial') setTimeout(tutAfterMove, 0);
  if (p) send('token-move', p);
}

/* editor painting: live tile diffs, throttled */
let tileDiff = [];
let tileTimer = null;
function pushMapUndo() {
  const tm = S.room.map.tilemap;
  if (!tm) return;
  mapEd.undo.push({ tiles: tm.tiles, cols: tm.cols, rows: tm.rows });
  if (mapEd.undo.length > mapEd.maxUndo) mapEd.undo.shift();
}
function setTilemap(tm, { undoable = true, extra = {} } = {}) {
  if (undoable) pushMapUndo();
  S.mapUi.name = '';
  send('map-set', { tilemap: tm, ...extra });
  mapView.fitted = false;
}
function paintCells(cells, final) {
  if (!A.isGM()) return;
  if (!S.room.map.tilemap) setTilemap(emptyMap(20, 14, 'Untitled map'), { undoable: false });
  const tm = S.room.map.tilemap;
  if (cells.length) {
    if (!mapEd.stroke) { mapEd.map = tm; beginStroke(mapEd); }
    for (const [x, y] of cells) { const d = paintCell(mapEd, x, y, S.mapUi.paint); if (d) tileDiff.push(d); }
    mapView.draw();
  }
  if (final) { endStroke(mapEd); flushTiles(); render(); } else if (!tileTimer) tileTimer = setTimeout(flushTiles, 120);
}
function flushTiles() {
  clearTimeout(tileTimer); tileTimer = null;
  if (!tileDiff.length) return;
  const diff = tileDiff; tileDiff = [];
  send('map-tiles', { diff });
}

/* fog brush */
let fogTimer = null;
let fogDirty = false;
function brushFog(cells, hidden, final) {
  const ms = S.room.map; const tm = ms.tilemap;
  if (!A.isGM() || !tm) return;
  if (cells.length) {
    const next = setFogCells(ms.fog || makeFog(tm.cols, tm.rows, false), tm.cols, cells, hidden);
    if (next !== ms.fog) { ms.fog = next; fogDirty = true; mapView.draw(); }
  }
  if (final) flushFog(); else if (!fogTimer) fogTimer = setTimeout(flushFog, 150);
}
function flushFog() {
  clearTimeout(fogTimer); fogTimer = null;
  if (!fogDirty) return;
  fogDirty = false;
  send('map-fog', { fog: S.room.map.fog });
}

/* spawning */
function freeCell(side = 'center') {
  const tm = S.room.map.tilemap;
  if (!tm) return [0, 0];
  const occ = new Set(Object.values(S.room.map.tokens).map((t) => tokenCell(t).join(',')));
  const cells = [];
  for (let y = 0; y < tm.rows; y++) for (let x = 0; x < tm.cols; x++) {
    const c = getTile(tm, x, y);
    if (c === '#' || c === '~' || c === 'c' || c === 'b' || occ.has(`${x},${y}`)) continue;
    const cx = side === 'left' ? 1 : side === 'right' ? tm.cols - 2 : tm.cols / 2;
    cells.push([x, y, Math.abs(x - cx) * 1.6 + Math.abs(y - tm.rows / 2)]);
  }
  cells.sort((a, b) => a[2] - b[2]);
  return cells.length ? [cells[0][0], cells[0][1]] : [0, 0];
}
function spawnToken(tok, side) {
  if (!S.room.map.tilemap) { toast('Load a map first', 'warn'); return null; }
  const [x, y] = freeCell(side);
  const t = { id: uid('tk'), x, y, ...tok };
  send('token-add', { token: t });
  return t;
}
function playerSeats() {
  if (S.mode === 'solo') return S.characters.map((c) => ({ key: c.id, label: c.handle || 'Runner', role: c.role, mini: c.mini || null }));
  const seen = new Map();
  for (const r of glanceRows()) seen.set(r.key, { key: r.key, label: r.handle, role: r.role });
  for (const c of Object.values(S.room.clients)) if (c.role !== 'gm' && c.online && !seen.has(c.clientId)) seen.set(c.clientId, { key: c.clientId, label: c.name, role: '' });
  return [...seen.values()];
}
const PC_COLORS = ['#18f0ff', '#ffe14d', '#3dffa8', '#9d7bff', '#ff9a3d', '#e8edff'];
function spawnPlayer(seat, i) {
  if (Object.values(S.room.map.tokens).some((t) => t.owner === seat.key)) return false;
  return !!spawnToken({ kind: 'pc', label: seat.label, icon: (seat.mini && seat.mini.icon) || iconForRole(seat.role), color: (seat.mini && seat.mini.color) || PC_COLORS[i % PC_COLORS.length], owner: seat.key }, 'left');
}

const mapActions = {
  desk: (el) => { S.desk = el.dataset.v === 'map' ? 'map' : 'table'; mapView.fitted = false; applyLayout(); render(); },
  'map-tool': (el) => { S.mapUi.tool = el.dataset.v; if (S.mapUi.tool !== 'ruler') { S.mapUi.ruler = null; mapView.setRuler(null); } render(); },
  'map-fit': () => mapView.fit(),
  'map-center-me': () => { const t = Object.values(S.room.map.tokens).find((x) => x.owner === S.clientId); if (t) mapView.centerOn(t.x, t.y); },
  'map-edit': () => { S.mapUi.editor = !S.mapUi.editor; S.mapUi.tool = S.mapUi.editor ? 'paint' : 'move'; render(); },
  'map-pal': (el) => { S.mapUi.paint = TILE_CODES.has(el.dataset.v) ? el.dataset.v : '#'; S.mapUi.tool = 'paint'; render(); },
  'map-load-preset': () => {
    const p = presetMap(S.mapUi.preset);
    if (!p) return;
    setTilemap({ ...p, id: p.id }, { extra: { clearImage: true } });
    if (S.room.map.image) send('map-image-clear', null);
    feedEvent(`GM loaded the map: ${p.name}`, 'scene');
  },
  'map-image-clear': () => send('map-image-clear', null),
  'map-new': () => {
    const tm = S.room.map.tilemap;
    setTilemap(emptyMap(tm ? tm.cols : 20, tm ? tm.rows : 14, 'Untitled map'));
    S.mapUi.editor = true; S.mapUi.tool = 'paint';
    render();
  },
  'map-undo': () => {
    const tm = S.room.map.tilemap;
    if (!tm) return;
    mapEd.map = tm;
    if (undoEdit(mapEd)) { send('map-set', { tilemap: mapEd.map }); mapView.fitted = false; }
    render();
  },
  'map-save': async () => {
    const tm = S.room.map.tilemap;
    if (!tm) { toast('Nothing to save yet', 'warn'); return; }
    const name = (S.mapUi.name || tm.name || 'Untitled map').trim().slice(0, 80);
    const id = tm.id && !String(tm.id).startsWith('preset:') && S.mapUi.saved.some((m) => m.id === tm.id && m.name === name) ? tm.id : mapUid();
    const m = normalizeMap({ ...tm, id, name, updatedAt: Date.now() });
    await store.putMap(m);
    S.mapUi.saved = (await store.allMaps()).map(normalizeMap).filter(Boolean).sort((a, b) => b.updatedAt - a.updatedAt);
    if (tm.id !== id || tm.name !== name) send('map-set', { tilemap: m });
    toast(`Saved map "${name}" on this device`, 'ok');
    render();
  },
  'map-load-saved': (el) => {
    const m = S.mapUi.saved.find((x) => x.id === el.dataset.v);
    if (!m) return;
    setTilemap(m, { extra: { clearImage: true } });
    if (S.room.map.image) send('map-image-clear', null);
    toast(`Loaded ${m.name}`, 'ok');
  },
  'map-del-saved': async (el) => {
    const m = S.mapUi.saved.find((x) => x.id === el.dataset.v);
    if (!m || !confirm(`Delete saved map "${m.name}" from this device?`)) return;
    await store.deleteMap(m.id);
    S.mapUi.saved = S.mapUi.saved.filter((x) => x.id !== m.id);
    render();
  },
  'map-export': () => {
    const tm = S.room.map.tilemap;
    if (!tm) { toast('Nothing to export yet', 'warn'); return; }
    download(`edgetable-map-${(tm.name || 'map').replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.json`, exportMapJSON({ ...tm, name: S.mapUi.name || tm.name }));
  },
  'map-toggle': (el) => {
    const k = el.dataset.v;
    const ms = S.room.map;
    const on = !ms.settings[k];
    if (k === 'fogEnabled' && on) {
      if (!ms.tilemap) { toast('Load a map first', 'warn'); return; }
      if (!ms.fog.includes('1')) send('map-fog', { fog: makeFog(ms.tilemap.cols, ms.tilemap.rows, true) });
    }
    send('map-settings', { settings: { [k]: on } });
    if (k === 'fogEnabled' && on) S.mapUi.tool = 'reveal';
    render();
  },
  'fog-all': (el) => { const tm = S.room.map.tilemap; if (tm) send('map-fog', { fog: makeFog(tm.cols, tm.rows, el.dataset.v === '1') }); },
  'map-spawn-players': () => {
    const seats = playerSeats();
    let n = 0;
    seats.forEach((s, i) => { if (spawnPlayer(s, i)) n++; });
    toast(n ? `Placed ${n} player mini${n === 1 ? '' : 's'}` : seats.length ? 'Every player already has a mini' : 'No players at the table yet', n ? 'ok' : 'info');
  },
  'map-spawn-ini': () => {
    const ini = S.room.initiative;
    if (!ini.combatants.length) { toast('Initiative is empty', 'info'); return; }
    const labels = new Set(Object.values(S.room.map.tokens).map((t) => t.label));
    let n = 0;
    ini.combatants.forEach((c, i) => {
      if (c.kind === 'pc') { if (c.clientId && spawnPlayer({ key: c.clientId, label: c.name, role: '' }, i)) n++; return; }
      const count = c.kind === 'mook' ? Math.min(12, c.count) : 1;
      for (let k = 1; k <= count; k++) {
        const label = count > 1 ? `${c.name} ${k}` : c.name;
        if (labels.has(label)) continue;
        if (spawnToken({ kind: c.kind === 'mook' ? 'mook' : 'npc', label, icon: c.kind === 'mook' ? 'mook' : 'corp', color: c.kind === 'mook' ? '#ff4d6d' : '#ffe14d' }, 'right')) n++;
      }
    });
    toast(n ? `Placed ${n} mini${n === 1 ? '' : 's'} from initiative` : 'Everyone in initiative is already on the map', n ? 'ok' : 'info');
  },
  'map-spawn-add': () => {
    const sp = S.mapUi.spawn;
    const t = spawnToken({ kind: sp.kind, label: sp.label.trim() || (sp.kind === 'prop' ? 'Prop' : sp.kind === 'npc' ? 'NPC' : 'Enemy'), icon: sp.icon, color: sp.color }, sp.kind === 'npc' || sp.kind === 'prop' ? 'center' : 'right');
    if (t) { S.mapUi.selected = t.id; S.mapUi.spawn = { ...sp, label: '' }; render(); }
  },
  'spawn-color': (el) => { S.mapUi.spawn.color = el.dataset.v; render(); },
  'tok-select': (el) => { S.mapUi.selected = el.dataset.v; const t = S.room.map.tokens[el.dataset.v]; if (t && !desktopMQ.matches) mapView.centerOn(t.x, t.y); render(); },
  'tok-delete': (el) => { const id = el.dataset.v; if (!S.room.map.tokens[id]) return; send('token-remove', { id }); if (S.mapUi.selected === id) S.mapUi.selected = null; render(); },
  'tok-color': (el) => { const t = S.room.map.tokens[S.mapUi.selected]; if (t) send('token-update', { token: { id: t.id, color: el.dataset.v } }); },
  'tok-portrait-clear': () => { const t = S.room.map.tokens[S.mapUi.selected]; if (t) send('token-update', { token: { id: t.id, portrait: null } }); },
};

/* ---------- actions ---------- */
const actions = {
  tab: (el) => { S.tab = el.dataset.v; if (S.tab === 'log') S.unseenLog = false; applyLayout(); render(); window.scrollTo({ top: 0 }); },

  'set-dv': (el) => { S.check.dv = num(el.dataset.v); render(); },
  'roll-check': () => {
    const ch = A.activeChar();
    const stat = S.check.stat;
    const sv = ch ? num(ch.stats[stat]) : num(S.check.statVal);
    doCheck([{ label: stat, value: sv }, { label: 'Skill', value: num(S.check.skill) }, { label: 'Mods', value: num(S.check.mods) }], `${stat} check`);
  },
  'roll-stat': (el) => {
    const ch = A.activeChar(); if (!ch) return;
    const s = el.dataset.v;
    doCheck([{ label: s, value: num(ch.stats[s]) }], `${s} check`);
  },
  'roll-skill': (el) => {
    const ch = A.activeChar(); if (!ch) return;
    const sk = ch.skills[num(el.dataset.v)]; if (!sk) return;
    doCheck([{ label: sk.stat, value: num(ch.stats[sk.stat]) }, { label: sk.name || 'Skill', value: num(sk.level) }], `${sk.name || 'Skill'} (${sk.stat})`);
  },
  'roll-special': () => {
    const ch = A.activeChar(); if (!ch) return;
    doCheck([{ label: ch.special.name || 'Special', value: num(ch.special.level) }], ch.special.name || 'Special ability');
  },
  'roll-hit': () => logRoll(rollHitLocation(), 'Hit location'),
  'roll-init': () => {
    const ch = A.activeChar();
    const ref = ch ? num(ch.stats.REF) : num(S.check.statVal);
    logRoll(rollInitiative({ ref }), 'Initiative');
  },
  'roll-expr': () => {
    const r = rollExpr(S.check.expr);
    if (!r) { toast('Try something like 2d6+3, 1d10 or d20', 'warn'); return; }
    logRoll(r, `Roll ${r.expr}`);
  },
  'quick-expr': (el) => { S.check.expr = el.dataset.v; actions['roll-expr'](); },
  'd20-mode': (el) => { S.check.d20 = el.dataset.v; render(); },
  'roll-d20': () => {
    const r = rollD20({ mode: S.check.d20, mod: num(S.check.d20mod) });
    logRoll(r, `d20${S.check.d20 === 'adv' ? ' with advantage' : S.check.d20 === 'dis' ? ' with disadvantage' : ''}`);
  },
  'roll-poly': (el) => { const s = num(el.dataset.v); logRoll(rollPoly(s), `d${s}`); },
  'roll-save': (el) => {
    const ch = A.activeChar(); if (!ch) return;
    const ws = woundState(ch.wounds);
    const body = num(ch.stats.BODY);
    const isDeath = el.dataset.v === 'death';
    const target = body - (isDeath ? (ws.mortal || 0) : ws.stunPenalty);
    const v = rollDie(10);
    const pass = v <= target;
    logRoll({ kind: 'save', dice: [{ sides: 10, v, sign: 1, tag: null }], total: v, breakdown: `d10[${v}] vs ≤ ${target} → ${pass ? 'PASS' : 'FAIL'}`, crit: false, fumble: false }, `${isDeath ? 'Death' : 'Stun'} save: ${pass ? 'pass' : 'FAIL'}`);
  },
  'luck-spend': () => {
    const ch = A.activeChar(); if (!ch || ch.luck.current <= 0) return;
    ch.luck.current -= 1;
    S.pendingLuck += 1;
    charChanged(ch);
    if (S.mode !== 'tutorial') toast(`+${S.pendingLuck} Luck on your next check`, 'ok'); // the coach banner already says it
  },
  'luck-cancel': () => { const ch = A.activeChar(); if (ch) { ch.luck.current += S.pendingLuck; S.pendingLuck = 0; charChanged(ch); } },
  'luck-add': () => { const ch = A.activeChar(); if (ch) { ch.luck.current += 1; charChanged(ch); } },
  'luck-reset': () => { const ch = A.activeChar(); if (ch) { ch.luck.current = luckMax(ch); S.pendingLuck = 0; charChanged(ch); feedEvent(`${ch.handle || 'Runner'} refilled Luck to ${ch.luck.current}`); } },
  'wound-set': (el) => {
    const ch = A.activeChar(); if (!ch) return;
    const idx = num(el.dataset.v);
    ch.wounds = idx === ch.wounds ? idx - 1 : idx;
    charChanged(ch);
    feedEventSoon(`w-${ch.id}`, () => { const ws = woundState(ch.wounds); return `${ch.handle || 'Runner'} wounds: ${ws.label} (${ws.boxes}/40)`; });
  },
  'wound-inc': () => { const ch = A.activeChar(); if (ch) actions['wound-set']({ dataset: { v: Math.min(40, ch.wounds + 1) } }); },
  'wound-dec': () => { const ch = A.activeChar(); if (ch && ch.wounds > 0) actions['wound-set']({ dataset: { v: ch.wounds } }); },
  hp: (el) => {
    const ch = A.activeChar(); if (!ch) return;
    ch.hp.current = num(ch.hp.current) + num(el.dataset.v);
    charChanged(ch);
    feedEventSoon(`hp-${ch.id}`, () => `${ch.handle || 'Runner'} HP: ${ch.hp.current}/${ch.hp.max}`);
  },
  ablate: (el) => {
    const ch = A.activeChar(); if (!ch) return;
    const l = el.dataset.v;
    const before = num(ch.sp[l]);
    if (before <= 0) return;
    ch.sp[l] = before - 1;
    charChanged(ch);
    feedEventSoon(`sp-${ch.id}-${l}`, () => `${ch.handle || 'Runner'} ${l} SP ablated → ${ch.sp[l]}`);
  },
  'add-skill': () => { const ch = A.activeChar(); if (!ch) return; ch.skills.push({ id: uid('sk'), name: '', stat: 'REF', level: 0 }); charChanged(ch); setTimeout(() => { const ins = $$('#p-sheet [data-bind$=".name"][data-bind^="char:skills"]'); if (ins.length) ins[ins.length - 1].focus(); }, 60); },
  'del-skill': (el) => { const ch = A.activeChar(); if (!ch) return; ch.skills.splice(num(el.dataset.v), 1); charChanged(ch); },
  'add-weapon': () => { const ch = A.activeChar(); if (!ch) return; ch.weapons.push({ id: uid('wp'), name: '', skill: '', damage: '', ammo: 0, ammoMax: 0 }); charChanged(ch); },
  'del-weapon': (el) => { const ch = A.activeChar(); if (!ch) return; ch.weapons.splice(num(el.dataset.v), 1); charChanged(ch); },
  ammo: (el) => { const ch = A.activeChar(); const w = ch && ch.weapons[num(el.dataset.v)]; if (!w) return; w.ammo = Math.max(0, num(w.ammo) + num(el.dataset.d)); charChanged(ch); },
  reload: (el) => { const ch = A.activeChar(); const w = ch && ch.weapons[num(el.dataset.v)]; if (!w) return; w.ammo = num(w.ammoMax); charChanged(ch); feedEventSoon(`rl-${w.id}`, () => `${ch.handle || 'Runner'} reloaded ${w.name || 'weapon'} (${w.ammo})`); },
  'weapon-attack': (el) => {
    const ch = A.activeChar(); const w = ch && ch.weapons[num(el.dataset.v)]; if (!w) return;
    const sk = ch.skills.find((s) => s.name && w.skill && s.name.toLowerCase() === w.skill.toLowerCase());
    const stat = sk ? sk.stat : 'REF';
    doCheck([{ label: stat, value: num(ch.stats[stat]) }, { label: sk ? sk.name : (w.skill || 'Weapon skill'), value: sk ? num(sk.level) : 0 }, { label: 'Mods', value: num(S.check.mods) }], `${w.name || 'Weapon'} attack`);
  },
  'weapon-dmg': (el) => {
    const ch = A.activeChar(); const w = ch && ch.weapons.find((x) => x.id === el.dataset.id); if (!w) return;
    const r = rollExpr(w.damage);
    if (!r) { toast(`Set a damage like 2d6+1 for ${w.name || 'this weapon'}`, 'warn'); return; }
    logRoll(r, `${w.name || 'Weapon'} damage`);
  },
  'new-char': async () => { const c = blankCharacter('New runner'); S.characters.push(c); await store.putCharacter(c); setActive(c.id); publishSheet(); render(); },
  'new-bot': async () => {
    const n = S.characters.filter((c) => c.isBot).length + 1;
    const c = blankCharacter(`Bot ${n}`, { isBot: true });
    S.characters.push(c);
    await store.putCharacter(c);
    if (S.mode !== 'solo') toast('Bot added to your sheet list. Glance shows bots in solo mode.', 'info'); else toast(`${c.handle} joined the crew`, 'ok');
    render();
  },
  'delete-char': async () => {
    const ch = A.activeChar(); if (!ch || S.characters.length < 2) return;
    if (!confirm(`Delete ${ch.handle || 'this character'} from this device? Export it first if you want a backup.`)) return;
    S.characters = S.characters.filter((c) => c.id !== ch.id);
    await store.deleteCharacter(ch.id);
    setActive(S.characters[0].id);
    publishSheet();
    render();
  },
  'export-char': () => { const ch = A.activeChar(); if (!ch) { toast('No character to export', 'warn'); return; } download(`edgetable-${(ch.handle || 'character').replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.json`, JSON.stringify(buildCharacterExport(ch), null, 2)); },

  'log-filter': (el) => { S.logFilter = el.dataset.v; render(); },

  'scene-send': () => {
    const scene = { title: S.sceneDraft.title.trim(), notes: S.sceneDraft.notes.trim(), ruleset: S.settings.ruleset, lethality: S.settings.lethality, updatedAt: Date.now() };
    send('scene', { scene });
    feedEvent(scene.title || 'Scene updated', 'scene');
    toast('Scene broadcast to the table', 'ok');
  },
  'ini-kind': (el) => { S.iniForm.kind = el.dataset.v; render(); },
  'ini-add': () => {
    const f = S.iniForm;
    const name = String(f.name || '').trim() || (f.kind === 'mook' ? 'Mooks' : 'NPC');
    const ini = normalizeInitiative(S.room.initiative);
    ini.combatants.push({ id: uid('cb'), name, kind: f.kind, count: f.kind === 'mook' ? Math.max(1, num(f.count) || 1) : 1, ref: num(f.ref), mods: f.kind === 'mook' ? 0 : num(f.mods), init: null, clientId: null });
    S.iniForm = { ...f, name: '' };
    sendInitiative(ini);
  },
  'ini-add-players': () => {
    const ini = normalizeInitiative(S.room.initiative);
    let added = 0;
    for (const r of glanceRows()) {
      if (ini.combatants.some((c) => c.clientId === r.key)) continue;
      ini.combatants.push({ id: uid('cb'), name: r.handle, kind: 'pc', count: 1, ref: num(r.stats && r.stats.REF), mods: 0, init: null, clientId: r.key });
      added++;
    }
    if (!added) { toast('Everyone at the table is already in the order', 'info'); return; }
    sendInitiative(ini);
  },
  'ini-roll-all': () => {
    const ini = normalizeInitiative(S.room.initiative);
    if (!ini.combatants.length) return;
    const parts = [];
    ini.combatants.forEach((c) => { const r = rollInitiative({ ref: c.ref, mods: c.mods }); c.init = r.total; parts.push(`${c.name} ${r.total} (${r.breakdown.replace(/ = \d+$/, '')})`); });
    const sorted = sortInitiative({ ...ini, active: false });
    sorted.active = ini.active;
    sorted.turn = 0;
    sendInitiative(sorted);
    feedEvent(`Initiative rolled: ${parts.join(' · ')}`);
  },
  'ini-roll-one': (el) => {
    const ini = normalizeInitiative(S.room.initiative);
    const c = ini.combatants.find((x) => x.id === el.dataset.id); if (!c) return;
    const r = rollInitiative({ ref: c.ref, mods: c.mods });
    c.init = r.total;
    sendInitiative(ini);
    feedEvent(`${c.name} initiative ${r.breakdown}`);
  },
  'ini-sort': () => sendInitiative(sortInitiative(S.room.initiative)),
  'ini-next': () => {
    const before = normalizeInitiative(S.room.initiative);
    if (!before.combatants.length) { toast('Add combatants first', 'warn'); return; }
    const start = !before.active;
    const next = stepInitiative(start ? sortInitiative(before) : before, 1);
    sendInitiative(next);
    if (start) feedEvent(`Combat! Round 1 · ${next.combatants[next.turn].name} acts first`);
    else if (next.round !== before.round) feedEvent(`Round ${next.round} begins`);
  },
  'ini-prev': () => sendInitiative(stepInitiative(S.room.initiative, -1)),
  'ini-end': () => { const i = normalizeInitiative(S.room.initiative); if (!i.active) return; i.active = false; i.turn = 0; sendInitiative(i); feedEvent(`Combat over after ${i.round} round${i.round === 1 ? '' : 's'}`); },
  'ini-clear': () => { if (!S.room.initiative.combatants.length || confirm('Clear the whole initiative order?')) sendInitiative({ combatants: [], turn: 0, round: 1, active: false }); },
  'ini-del': (el) => {
    const ini = normalizeInitiative(S.room.initiative);
    const idx = ini.combatants.findIndex((c) => c.id === el.dataset.id); if (idx < 0) return;
    ini.combatants.splice(idx, 1);
    if (ini.turn >= ini.combatants.length) ini.turn = 0;
    sendInitiative(ini);
  },
  'spot-mark': (el) => {
    const sp = JSON.parse(JSON.stringify(S.room.spotlight));
    const now = Date.now();
    sp.acted[el.dataset.v] = now; sp.last = el.dataset.v; sp.lastTs = now; sp.updatedAt = now;
    send('spotlight', { spotlight: sp });
  },
  'spot-reset': () => send('spotlight', { spotlight: { acted: {}, last: null, lastTs: 0, updatedAt: Date.now() } }),

  'ref-toggle': (el) => { const k = el.dataset.v; S.refOpen[k] = !S.refOpen[k]; render(); },
  'share-entry': (el) => shareEntry(el.dataset.v, false),
  'share-selection': (el) => shareEntry(el.dataset.v, true),
  'pack-del': async (el) => {
    const p = S.packs.find((x) => x.id === el.dataset.v); if (!p) return;
    if (!confirm(`Delete pack "${p.name}" from this device?`)) return;
    await store.deletePack(p.id);
    S.packs = S.packs.filter((x) => x.id !== p.id);
    toast(`Deleted ${p.name}`, 'ok');
    render();
  },
  'handout-clear': () => { send('handout-clear', null); feedEvent('GM cleared the handout'); },
  'handout-hide': () => { S.handoutHidden = true; render(); },
  'handout-show': () => { S.handoutHidden = false; render(); },

  'copy-invite': async () => { const ok = await copyText(A.inviteLink()); toast(ok ? 'Invite link copied' : A.inviteLink(), ok ? 'ok' : 'info', 4000); },
  summary: () => openSummary(),
  settings: () => openSettings(),
  leave: () => { if (S.mode === 'tutorial') { tutExit(); return; } if (confirm(S.mode === 'solo' ? 'Leave the solo table? Everything stays saved on this device.' : 'Leave this room? You can rejoin with the same code.')) leave(); },
};

Object.assign(actions, mapActions);
Object.assign(actions, {
  'tut-pick': (el) => tutPick(el.dataset.v),
  'tut-next': () => { const T = tut(); if (!T) return; if (T.step === 1) tutEnsureStarter(); tutAdvance(T.step + 1); },
  'tut-skip': () => tutSkip(),
  'tut-exit': () => tutExit(),
  'tut-keep': () => tutKeep(),
  'tut-gm': () => tutStartGM(),
  'tut-home': () => tutExit(),
  'tut-gm-practice': () => tutOpenPractice(),
  'tut-gm-next': () => { const T = S.tutorial; if (!T || !T.gm) return; if (T.gm === 1 && !T.practice) { tutOpenPractice().then(() => { S.tutorial.gm = 2; render(); }); return; } if (T.gm < 3) { T.gm += 1; T.reply = ''; render(); } },
  /* Character Builder Wizard */
  'wiz-open': (el) => wizOpen((el && el.dataset.v) || (S.mode === 'home' ? 'home' : 'sheet')),
  'wiz-close': () => wizClose(),
  'wiz-next': () => { const W = S.wizard; if (!W) return; W.step = Math.min(5, W.step + 1); renderWizard(); },
  'wiz-back': () => { const W = S.wizard; if (!W) return; W.step = Math.max(1, W.step - 1); renderWizard(); },
  'wiz-goto': (el) => { const W = S.wizard; if (!W) return; const n = num(el.dataset.v); if (n >= 1 && n <= (W.maxStep || 1)) { W.step = n; renderWizard(); } },
  'wiz-random': () => { const W = S.wizard; if (!W) return; WZ.quickRandom(W); renderWizard(); },
  'wiz-handle': () => { const W = S.wizard; if (!W) return; W.handle = WZ.randomHandle(); renderWizard(); },
  'wiz-role': (el) => { const W = S.wizard; if (!W) return; WZ.setRole(W, el.dataset.v); renderWizard(); },
  'wiz-color': (el) => { const W = S.wizard; if (!W) return; W.color = el.dataset.v; renderWizard(); },
  'wiz-statmode': (el) => { const W = S.wizard; if (!W) return; WZ.setStatMode(W, el.dataset.v); renderWizard(); },
  'wiz-reroll': () => { const W = S.wizard; if (!W) return; WZ.rerollStats(W); renderWizard(); },
  'wiz-stat': (el) => { const W = S.wizard; if (!W) return; WZ.adjustStat(W, el.dataset.v, num(el.dataset.d)); renderWizard(); },
  'wiz-skill': (el) => { const W = S.wizard; if (!W) return; WZ.adjustSkill(W, num(el.dataset.v), num(el.dataset.d)); renderWizard(); },
  'wiz-skills-reset': () => { const W = S.wizard; if (!W) return; W.skills = WZ.roleDefaultSkills(W.roleId); renderWizard(); },
  'wiz-skill-add': () => {
    const W = S.wizard; if (!W) return;
    if (!WZ.addCustomSkill(W, W.customName, W.customStat)) { toast(W.customName.trim() ? 'That skill is already on the list' : 'Type a skill name first', 'warn'); return; }
    W.customName = ''; renderWizard();
  },
  'wiz-kit': (el) => { const W = S.wizard; if (!W) return; WZ.applyKit(W, el.dataset.v); renderWizard(); },
  'wiz-spark': () => { const W = S.wizard; if (!W) return; W.spark = WZ.rollSpark(); renderWizard(); },
  'wiz-save': () => wizSave(),
  'guide-open': (el) => guideOpen(el && el.dataset ? el.dataset.v : ''),
  'guide-close': () => guideClose(),
  'guide-cat': (el) => { S.guide.category = el.dataset.v || 'all'; renderGuide(false); },
  'guide-toggle': (el) => { const id = el.dataset.v; S.guide.openIds[id] = !S.guide.openIds[id]; renderGuide(); },
  'guide-share': (el) => {
    if (!A.isGM() || S.mode === 'home') { toast('Only the GM can share handouts', 'warn'); return; }
    shareEntry(`${FG.FIELD_GUIDE_ID}::${el.dataset.v}`, false);
  },
  'hints-toggle': () => { S.settings.beginnerHints = S.settings.beginnerHints === false; saveSettings(); render(); renderHintsButton(); },
});
function renderCoachSoon() { setTimeout(() => { renderCoach(); }, 40); }
function renderHintsButton() {
  const b = $('#tb-hints'); if (!b) return;
  const on = S.settings.beginnerHints !== false;
  b.textContent = '? Hints';
  b.classList.toggle('on', on);
  b.setAttribute('aria-pressed', on ? 'true' : 'false');
  b.title = on ? 'Beginner hints are on (tap to hide)' : 'Beginner hints are off (tap to show)';
}

function shareEntry(key, selectionOnly) {
  const [pid, eid] = key.split('::');
  const pack = pid === FG.FIELD_GUIDE_ID ? FG.fieldGuidePack() : S.packs.find((p) => p.id === pid);
  const entry = pack && pack.entries.find((e) => e.id === eid);
  if (!entry) return;
  let body = entry.body;
  let title = entry.title;
  if (selectionOnly) {
    const sel = S.selection && S.selection.key === key ? S.selection.text : '';
    if (!sel) { toast('Select some text in the entry first', 'warn'); return; }
    body = sel;
    title = `${entry.title} (excerpt)`;
  }
  send('handout', { handout: { id: msgId(), title, body, source: pack.name } });
  feedEvent(`GM shared a handout: ${title}`);
  S.handoutHidden = S.mode === 'room';
  toast(S.mode === 'room' ? 'Shared with the room (memory only on their devices)' : 'Handout shown', 'hand');
}

document.addEventListener('selectionchange', () => {
  const sel = document.getSelection();
  if (!sel || sel.isCollapsed) return;
  const node = sel.anchorNode && (sel.anchorNode.nodeType === 1 ? sel.anchorNode : sel.anchorNode.parentElement);
  const box = node && node.closest && node.closest('[data-refbody]');
  if (box) S.selection = { key: box.getAttribute('data-refbody'), text: sel.toString().trim().slice(0, 20000) };
});

/* ---------- summary / settings / backup ---------- */
function summaryMarkdown() {
  return buildSessionSummary({
    roomCode: S.mode === 'room' ? S.code : null, ruleset: A.ruleset(), lethality: A.lethality(), scene: S.room.scene.title || S.room.scene.notes ? S.room.scene : S.sceneDraft,
    rows: glanceRows(), initiative: S.room.initiative, spotlight: S.room.spotlight, log: S.room.log, rulings: S.rulings,
  });
}
async function openSummary() {
  const text = summaryMarkdown();
  $('#summary-text').value = text;
  const dlg = $('#dlg-summary');
  if (!dlg.open) dlg.showModal();
  const ok = await copyText(text);
  $('#summary-status').textContent = ok ? 'Copied to your clipboard as Markdown.' : 'Select all and copy: clipboard access was blocked.';
}
$('#summary-copy').addEventListener('click', async () => { const ok = await copyText($('#summary-text').value); toast(ok ? 'Summary copied' : 'Copy blocked: select the text manually', ok ? 'ok' : 'warn'); });

function openSettings() {
  const s = S.settings;
  $('#set-ruleset').value = s.ruleset;
  $('#set-lethality').value = s.lethality;
  $('#set-transport').value = s.transport;
  $('#set-relay').value = s.relayUrl;
  $('#set-secret').checked = !!s.secretRolls;
  $('#set-hints').checked = s.beginnerHints !== false;
  const lock = S.mode === 'room' && S.role !== 'gm';
  const bands = S.mode === 'home' ? normalizeBands(s.rangeBands) : (lock ? S.room.map.settings.bands : normalizeBands(s.rangeBands || S.room.map.settings.bands));
  BAND_NAMES.forEach((_, i) => { const inp = $(`#set-band-${i}`); inp.value = bands[i]; inp.disabled = lock; });
  $('#set-bands-reset').disabled = lock;
  $('#set-ruleset').disabled = lock;
  $('#set-lethality').disabled = lock;
  $('#btn-export-char').hidden = !A.activeChar();
  $('#dlg-settings').showModal();
}
$('#form-settings').addEventListener('submit', (ev) => {
  const submitter = ev.submitter;
  if (!submitter || submitter.value !== 'save') return;
  const before = { ...S.settings };
  S.settings.ruleset = $('#set-ruleset').value;
  S.settings.lethality = $('#set-lethality').value;
  S.settings.transport = $('#set-transport').value;
  S.settings.relayUrl = $('#set-relay').value.trim();
  S.settings.secretRolls = $('#set-secret').checked;
  S.settings.beginnerHints = $('#set-hints').checked;
  if (!S.settings.secretRolls) S.check.secret = false;
  if (!(S.mode === 'room' && S.role !== 'gm')) S.settings.rangeBands = normalizeBands(BAND_NAMES.map((_, i) => Number($(`#set-band-${i}`).value)));
  if (A.isGM() && S.mode !== 'home' && JSON.stringify(normalizeBands(S.settings.rangeBands)) !== JSON.stringify(S.room.map.settings.bands)) send('map-settings', { settings: { bands: S.settings.rangeBands } });
  saveSettings();
  toast('Settings saved', 'ok');
  if (S.mode === 'room') {
    const transportChanged = resolveTransportKind(before.transport, before.relayUrl) !== resolveTransportKind(S.settings.transport, S.settings.relayUrl) || before.relayUrl !== S.settings.relayUrl;
    if (transportChanged) { enter({ mode: 'room', code: S.code, role: S.role, name: S.name }); return; }
    if (S.role === 'gm' && (before.ruleset !== S.settings.ruleset || before.lethality !== S.settings.lethality)) {
      send('scene', { scene: { ...S.room.scene, ruleset: S.settings.ruleset, lethality: S.settings.lethality, updatedAt: Date.now() } });
      feedEvent(`Table rules: ${RULESETS[S.settings.ruleset].label}, ${S.settings.lethality === 'classic' ? 'Classic' : 'Cinematic'} lethality`);
    }
  }
  if (S.mode === 'home') showHome();
  publishSheet();
  render();
});
$('#set-bands-reset').addEventListener('click', () => DEFAULT_BANDS.forEach((b, i) => { $(`#set-band-${i}`).value = b; }));
$('#btn-export-campaign').addEventListener('click', async () => {
  const packs = $('#set-export-packs').checked ? await store.allPacks() : null;
  const maps = await store.allMaps().catch(() => []);
  const data = buildCampaignExport({ characters: S.characters, settings: { ruleset: S.settings.ruleset, lethality: S.settings.lethality, rangeBands: normalizeBands(S.settings.rangeBands) }, log: S.room.log, initiative: S.room.initiative, scene: S.room.scene, spotlight: S.room.spotlight, rulings: S.rulings, packs, maps, mapScene: S.mode !== 'home' ? S.room.map : null });
  download(`edgetable-campaign-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(data, null, 2));
});
$('#btn-export-char').addEventListener('click', () => actions['export-char']());
$('#file-import').addEventListener('change', async (ev) => {
  const f = ev.target.files && ev.target.files[0];
  ev.target.value = '';
  if (!f) return;
  try { await importBackup(await readFile(f)); } catch (e) { toast(`Import failed: ${e.message}`, 'err', 4000); }
});
async function importBackup(text) {
  const b = parseBackup(text);
  if (b.kind === 'character') {
    const i = S.characters.findIndex((c) => c.id === b.character.id);
    if (i >= 0) S.characters[i] = b.character; else S.characters.push(b.character);
    await store.putCharacter(b.character);
    if (S.mode !== 'home' && !A.isRoomGM()) setActive(b.character.id);
    toast(`Imported ${b.character.handle || 'character'}`, 'ok');
  } else {
    for (const c of b.characters) {
      const i = S.characters.findIndex((x) => x.id === c.id);
      if (i >= 0) S.characters[i] = c; else S.characters.push(c);
      await store.putCharacter(c);
    }
    if (b.settings.ruleset) S.settings.ruleset = b.settings.ruleset;
    if (b.settings.lethality) S.settings.lethality = b.settings.lethality;
    saveSettings();
    if (b.packs) { for (const p of b.packs) await store.putPack(p); S.packs = await store.allPacks(); }
    if (b.settings.rangeBands) S.settings.rangeBands = normalizeBands(b.settings.rangeBands);
    for (const m of b.maps) await store.putMap(m).catch(() => {});
    if (b.maps.length) S.mapUi.saved = (await store.allMaps()).map(normalizeMap).filter(Boolean).sort((x, y) => y.updatedAt - x.updatedAt);
    S.rulings = b.rulings;
    S.sceneDraft = { title: b.scene.title, notes: b.scene.notes };
    if (S.mode === 'solo') {
      S.room.log = b.log; S.room.initiative = b.initiative; S.room.scene = b.scene; S.room.spotlight = b.spotlight;
      if (b.mapScene) S.room.map = normalizeMapState(b.mapScene);
    } else if (A.isRoomGM()) {
      send('scene', { scene: b.scene }); send('initiative', { initiative: b.initiative }); send('spotlight', { spotlight: b.spotlight });
      if (b.mapScene && b.mapScene.tilemap) {
        send('map-set', { tilemap: b.mapScene.tilemap, fog: b.mapScene.fog, clearImage: true });
        send('map-settings', { settings: b.mapScene.settings });
        Object.values(b.mapScene.tokens).forEach((t) => send('token-add', { token: t }));
      }
    }
    saveCampaign();
    toast(`Campaign restored: ${b.characters.length} character(s)${b.maps.length ? `, ${b.maps.length} map(s)` : ''}`, 'ok');
  }
  if ($('#dlg-settings').open) $('#dlg-settings').close();
  if (S.mode === 'home') return;
  if (!A.isRoomGM() && !A.activeChar() && S.characters.length) setActive(S.characters[0].id);
  publishSheet();
  render();
}

/* ---------- packs ---------- */
async function importPackFiles(files) {
  for (const f of files) {
    try {
      const pack = parsePackFile(f.name, await readFile(f));
      await store.putPack(pack);
      S.packs = S.packs.filter((p) => p.id !== pack.id).concat(pack);
      toast(`Imported ${pack.name}: ${pack.entries.length} entries`, 'ok');
    } catch (e) {
      toast(`${f.name}: ${e.message}`, 'err', 4000);
    }
  }
  render();
}

/* ---------- DOM wiring ---------- */
document.addEventListener('click', (ev) => {
  const el = ev.target.closest('[data-act]');
  if (!el || el.disabled) return;
  const fn = actions[el.dataset.act];
  if (!fn) return;
  ev.preventDefault();
  const tutBefore = S.lastResult;
  fn(el, ev);
  if (S.mode === 'tutorial' && !String(el.dataset.act).startsWith('tut-')) { tutAfterAction(el.dataset.act, el); renderCoachSoon(); }
  void tutBefore;
});

function onBind(el, final) {
  const [scope, path] = el.dataset.bind.split(':');
  let v;
  if (el.type === 'checkbox') v = el.checked;
  else if (el.type === 'number') v = el.value === '' ? '' : Number(el.value);
  else v = el.value;
  switch (scope) {
    case 'char': {
      const ch = A.activeChar(); if (!ch) return;
      if (path.startsWith('humanity.') && v === '') v = null;
      else if (el.type === 'number' && v === '') v = 0;
      setPath(ch, path, el.type === 'number' && v !== null ? Math.trunc(v) : v);
      if (path === 'stats.LUCK' && final) ch.luck.current = Math.min(ch.luck.current, num(v)) || ch.luck.current;
      charChanged(ch, { rerender: final || el.tagName === 'SELECT' || el.type === 'checkbox' });
      return;
    }
    case 'ck': S.check[path] = v; if (final || el.tagName === 'SELECT' || el.type === 'checkbox') render(); else renderNow(true); return;
    case 'scene': S.sceneDraft[path] = v; saveCampaign(); return;
    case 'ini': S.iniForm[path] = v; return;
    case 'rulings': S.rulings = v; saveCampaign(); return;
    case 'ref': S.refQuery = v; render(); return;
    case 'mapui': S.mapUi[path] = v; if (el.tagName === 'SELECT') render(); return;
    case 'spawn': S.mapUi.spawn[path] = v; if (el.tagName === 'SELECT') render(); return;
    case 'tok': {
      const t = S.room.map.tokens[S.mapUi.selected];
      if (!t || !A.isGM() || !(final || el.tagName === 'SELECT')) return;
      send('token-update', { token: { id: t.id, [path]: String(v).slice(0, 40) } });
      return;
    }
    default:
  }
}
document.addEventListener('input', (ev) => { const el = ev.target; if (el.dataset && el.dataset.bind && el.type !== 'checkbox' && el.tagName !== 'SELECT') onBind(el, false); });
document.addEventListener('change', (ev) => {
  const el = ev.target;
  if (el.dataset && el.dataset.bind) { onBind(el, true); return; }
  const act = el.dataset && el.dataset.actChange;
  if (act === 'switch-char') { setActive(el.value); publishSheet(); render(); }
  if (act === 'ini-set') {
    const ini = normalizeInitiative(S.room.initiative);
    const c = ini.combatants.find((x) => x.id === el.dataset.id);
    if (c) { c.init = el.value === '' ? null : num(el.value); sendInitiative(ini); }
  }
  if (el.id === 'file-pack') { importPackFiles([...el.files]); el.value = ''; }
  if (act === 'map-size') {
    const [c, r] = String(el.value).split('x').map(Number);
    const tm = S.room.map.tilemap;
    if (c && r) setTilemap(tm ? resizeMap(tm, c, r) : emptyMap(c, r));
  }
  if (el.id === 'map-file-image') { const f = el.files && el.files[0]; el.value = ''; importMapImage(f); }
  if (el.id === 'map-file-json') {
    const f = el.files && el.files[0]; el.value = '';
    if (f) readFile(f).then((text) => { const m = parseMapJSON(text); setTilemap(m, { extra: { clearImage: true } }); if (S.room.map.image) send('map-image-clear', null); toast(`Imported map ${m.name}`, 'ok'); }).catch((e) => toast(e.message, 'err', 4500));
  }
  if (el.id === 'map-file-portrait') {
    const f = el.files && el.files[0]; el.value = '';
    const t = S.room.map.tokens[S.mapUi.selected];
    if (f && t) processPortrait(f).then((url) => send('token-update', { token: { id: t.id, portrait: url } })).catch((e) => toast(e.message, 'err'));
  }
});
document.addEventListener('keydown', (ev) => {
  if (ev.key === 'Enter' && ev.target.matches && ev.target.matches('[data-bind="ck:expr"]')) { ev.preventDefault(); S.check.expr = ev.target.value; actions['roll-expr'](); }
  if (ev.key === 'Enter' && ev.target.matches && ev.target.matches('[data-bind^="ini:"]')) { ev.preventDefault(); actions['ini-add'](); }
  if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'z' && S.mapUi.editor && A.isGM() && !(ev.target.matches && ev.target.matches('input, textarea'))) { ev.preventDefault(); actions['map-undo'](); }
});
document.addEventListener('dragover', (ev) => {
  if (ev.target.closest && ev.target.closest('#map-stage') && A.isGM()) { ev.preventDefault(); return; }
  const d = ev.target.closest && ev.target.closest('[data-drop]');
  if (!d) return;
  ev.preventDefault();
  d.classList.add('over');
});
document.addEventListener('dragleave', (ev) => { const d = ev.target.closest && ev.target.closest('[data-drop]'); if (d) d.classList.remove('over'); });
document.addEventListener('drop', (ev) => {
  if (ev.target.closest && ev.target.closest('#map-stage')) {
    ev.preventDefault();
    const f = ev.dataTransfer && ev.dataTransfer.files && ev.dataTransfer.files[0];
    if (f && A.isGM()) importMapImage(f);
    return;
  }
  const d = ev.target.closest && ev.target.closest('[data-drop]');
  if (!d) return;
  ev.preventDefault();
  d.classList.remove('over');
  const files = [...(ev.dataTransfer && ev.dataTransfer.files ? ev.dataTransfer.files : [])];
  if (files.length) importPackFiles(files);
});

$('#tb-room').addEventListener('click', () => { if (S.mode === 'room') actions['copy-invite'](); });
$('#tb-summary').addEventListener('click', () => openSummary());
$('#tb-settings').addEventListener('click', () => openSettings());
$('#tb-leave').addEventListener('click', () => actions.leave());
$('#btn-home-settings').addEventListener('click', () => openSettings());
$('#join-code').addEventListener('input', (ev) => { ev.target.value = ev.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5); });

$('#form-join').addEventListener('submit', (ev) => {
  ev.preventDefault();
  const code = normalizeRoomCode($('#join-code').value);
  const name = $('#join-name').value.trim();
  if (!code) { toast('Room codes are 5 characters (no 0, O, 1 or I)', 'warn'); $('#join-code').focus(); return; }
  if (!name) { $('#join-name').focus(); return; }
  const role = (new FormData(ev.target).get('role')) === 'gm' ? 'gm' : 'player';
  S.settings.name = name; saveSettings();
  enter({ mode: 'room', code, role, name });
});
$('#form-create').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const name = $('#create-name').value.trim();
  if (!name) { $('#create-name').focus(); return; }
  const code = makeRoomCode(defaultRng);
  const key = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
  await store.kvSet(`gmkey:${code}`, key).catch(() => {});
  S.settings.name = name; saveSettings();
  enter({ mode: 'room', code, role: 'gm', name });
});
$('#btn-solo').addEventListener('click', () => enter({ mode: 'solo', name: S.settings.name || 'Runner' }));
$('#btn-tutorial').addEventListener('click', () => startTutorial());
$('#btn-home-gmqs').addEventListener('click', () => tutStartGM());
$('#tb-hints').addEventListener('click', () => actions['hints-toggle']());

window.addEventListener('pagehide', () => {
  saveChar.flush(); saveCampaign.flush();
  if (transport && S.mode === 'room') { try { transport.send(makeMessage('bye', null, A.me())); } catch (e) { /* closing */ } }
});

/* ---------- boot ---------- */
async function boot() {
  let cid = sessionStorage.getItem('et-client');
  if (!cid) { cid = uid('c'); sessionStorage.setItem('et-client', cid); }
  S.clientId = cid;
  const ok = await store.ready();
  if (!ok) toast('Local storage unavailable: changes will not persist', 'warn', 5000);
  const saved = ok ? await store.kvGet('settings').catch(() => null) : null;
  S.settings = { ...DEFAULT_SETTINGS, ...(saved || {}) };
  if (!S.settings.relayUrl && CFG.relayUrl) S.settings.relayUrl = CFG.relayUrl;
  S.characters = ok ? (await store.allCharacters()).map(normalizeCharacter) : [];
  S.packs = ok ? await store.allPacks() : [];
  S.mapUi.saved = ok ? (await store.allMaps().catch(() => [])).map(normalizeMap).filter(Boolean).sort((a, b) => b.updatedAt - a.updatedAt) : [];
  mapView.mount($('#map-stage'));
  const params = new URLSearchParams(location.search);
  const urlCode = normalizeRoomCode(params.get('room'));
  let session = null;
  try { session = JSON.parse(sessionStorage.getItem('et-session') || 'null'); } catch (e) { session = null; }
  if (session && session.mode === 'solo') await enter(session);
  else if (session && session.mode === 'room' && session.code && (!urlCode || urlCode === session.code)) await enter(session);
  else showHome(urlCode);
  document.documentElement.dataset.ready = '1';
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('./sw.js').catch((e) => console.warn('Service worker registration failed', e));
  }
}
boot();

// Test / debugging hook (read-only view of state; no secrets live in the client).
window.__edgetable = {
  state: S, summaryMarkdown,
  map: { view: mapView, cellToClient: (x, y) => mapView.cellToClient(x, y), drawn: () => mapView.lastDrawn.slice(), hasImage: (id) => imgData.has(id), imageLoaded: (id) => !!imageEl(id), editor: mapEd },
};

/* ---------- tutorial mode: "First Night in the Sprawl" (Vex the fixer) ---------- */
const tut = () => (S.tutorial && S.tutorial.active && (S.mode === 'tutorial' || (S.mode === 'home' && S.tutorial.gm)) ? S.tutorial : null);
const tutChar = () => { const T = tut(); return T && T.charId ? S.characters.find((c) => c.id === T.charId) || null : null; };
let tutRoster = null; // characters as they were before the tutorial (the tutorial runner is in memory only)

async function startTutorial() {
  if (transport) { transport.close(); transport = null; }
  tutRoster = S.characters.slice();
  S.tutorial = TU.newTutorial();
  S.mode = 'tutorial'; S.role = 'player'; S.code = null; S.name = 'Runner';
  S.room = emptyRoomState();
  S.rulings = ''; S.sceneDraft = { title: '', notes: '' };
  S.lastResult = null; S.pendingLuck = 0; S.handoutHidden = false;
  S.mapUi.selected = null; S.mapUi.ruler = null; S.mapUi.editor = false; S.mapUi.tool = 'move';
  mapView.ruler = null; mapView.fitted = false;
  S.tab = 'sheet'; S.desk = 'table';
  S.activeId = null;
  S.room.scene = { ...S.room.scene, title: TU.TUTORIAL_TITLE };
  S.check.dv = 15;
  sessionStorage.removeItem('et-session');
  history.replaceState(null, '', location.pathname);
  document.body.className = 'screen-app mode-tutorial role-player';
  $('#home').hidden = true;
  $('#app').hidden = false;
  applyLayout();
  render();
}

function tutPick(id) {
  const T = tut(); if (!T) return;
  const sid = TU.STARTERS[id] ? id : 'kestrel';
  if (T.charId) S.characters = S.characters.filter((c) => c.id !== T.charId);
  const c = TU.makeStarter(sid);
  S.characters.push(c);
  T.starterId = sid; T.charId = c.id;
  S.activeId = c.id;
  S.pendingLuck = 0;
  T.phase = 'review'; T.reply = '';
  S.tab = 'sheet';
  applyLayout(); render();
}

function tutEnsureStarter() {
  const T = tut(); if (!T) return;
  if (!tutChar()) tutPick(T.starterId || 'kestrel');
}

function tutSetupMap() {
  const T = tut(); const c = tutChar(); if (!T || !c) return;
  if (S.room.map.tilemap && S.room.map.tilemap.id === 'preset:neon-alley' && S.room.map.tokens['tut-runner']) return;
  const p = presetMap('neon-alley');
  const st = STARTER_ICON(T.starterId);
  S.room.map = normalizeMapState({
    tilemap: { ...p }, image: null, fog: '',
    tokens: {
      'tut-runner': { id: 'tut-runner', kind: 'pc', label: c.handle, icon: st, color: '#18f0ff', x: 3, y: 7, owner: S.clientId },
      'tut-guard': { id: 'tut-guard', kind: 'enemy', label: 'Street guard', icon: 'mook', color: '#ff4d6d', x: 15, y: 8, owner: null },
    },
    settings: { ...S.room.map.settings },
  });
  T.startPos = [3, 7];
  mapView.fitted = false;
}
function STARTER_ICON(id) { return (TU.STARTERS[id] && TU.STARTERS[id].icon) || 'solo'; }

function tutCtx() {
  const T = tut(); const c = tutChar();
  const mobile = !desktopMQ.matches;
  const starter = TU.STARTERS[(T && T.starterId) || 'kestrel'];
  const skillIndex = c ? c.skills.findIndex((k) => k.name === starter.talk) : -1;
  const onMap = mobile ? S.tab === 'map' : S.desk === 'map';
  return {
    mobile, onSheet: !mobile || S.tab === 'sheet', onDice: !mobile || S.tab === 'dice', onMap: onMap && !!S.room.map.tilemap,
    onRoom: !mobile || S.tab === 'room', onTable: !mobile || S.tab === 'table',
    skillIndex: skillIndex >= 0 ? skillIndex : null,
  };
}

let tutLastTarget = null;
function renderCoach() {
  const el = $('#coach'); if (!el) return;
  const host = S.mode === 'home' ? $('#home .home-inner') : $('#app');
  if (host && S.mode === 'home' && el.parentElement !== host) host.insertBefore(el, host.firstChild);
  if (host && S.mode !== 'home' && el.previousElementSibling !== $('.topbar')) $('.topbar').after(el);
  const T = tut();
  $$('.tut-glow').forEach((n) => n.classList.remove('tut-glow'));
  if (!T) { el.hidden = true; el.innerHTML = ''; tutLastTarget = null; document.body.classList.remove('in-tutorial'); return; }
  document.body.classList.add('in-tutorial');
  if (T.step === 4 && !T.gm) tutSetupMap();
  const v = TU.coachView(T, tutCtx());
  const btns = v.buttons.map((b) => '<button type="button" class="btn btn-sm ' + (b.primary ? 'btn-yellow' : '') + '" data-act="' + b.act + '"' + (b.v ? ' data-v="' + b.v + '"' : '') + (b.title ? ' title="' + esc(b.title) + '"' : '') + ' id="' + b.act + (b.quick ? '-quick' : b.v ? '-' + b.v : '') + '">' + esc(b.label) + '</button>').join('');
  setHTML(el, '<div class="coach-avatar" aria-hidden="true">V</div><div class="coach-body">'
    + '<div class="coach-top"><b class="coach-who">Vex</b><span class="coach-name">' + esc(v.name) + '</span><span class="grow"></span><span class="coach-step" id="coach-step">' + esc(v.progress) + '</span></div>'
    + '<p class="coach-cue" id="coach-cue">' + esc(v.cue) + '</p>'
    + (v.reply ? '<p class="coach-reply" id="coach-reply">' + esc(v.reply) + '</p>' : '')
    + '<div class="coach-actions">' + btns + '<span class="grow"></span>'
    + (v.skip ? '<button type="button" class="coach-link" data-act="tut-skip" id="tut-skip">Skip step</button>' : '')
    + '<button type="button" class="coach-link" data-act="tut-exit" id="tut-exit">Exit Tutorial</button></div></div>');
  el.hidden = false;
  document.documentElement.style.setProperty('--coach-h', Math.ceil(el.getBoundingClientRect().height) + 'px');
  el.dataset.step = String(T.gm ? 'gm' + T.gm : T.step);
  el.dataset.phase = T.phase;
  if (v.target) {
    const t = $(v.target);
    if (t) {
      t.classList.add('tut-glow');
      if (tutLastTarget !== v.target + T.step + T.phase + T.moved) {
        tutLastTarget = v.target + T.step + T.phase + T.moved;
        const r = t.getBoundingClientRect();
        const coachBottom = el.getBoundingClientRect().bottom;
        const off = r.bottom < coachBottom + 8 || r.top > window.innerHeight - 80; // only scroll when the target is really out of view
        if (off) setTimeout(() => { t.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, 30);
      }
    }
  }
}

function tutAdvance(step) {
  const T = tut(); if (!T) return; TU.goToStep(T, step);
  if (!T.gm && desktopMQ.matches) { S.desk = T.step === 4 ? 'map' : 'table'; mapView.fitted = false; }
  applyLayout(); render();
}
function tutSkip() {
  const T = tut(); if (!T) return;
  if (!T.gm && T.step === 1) tutEnsureStarter();
  if (!T.gm && T.step === 3 && S.pendingLuck) { const c = tutChar(); if (c) c.luck.current += S.pendingLuck; S.pendingLuck = 0; }
  TU.skipStep(T);
  if (!T.gm && T.step > 1) tutEnsureStarter();
  if (!T.gm && desktopMQ.matches) { S.desk = T.step === 4 ? 'map' : 'table'; mapView.fitted = false; }
  applyLayout(); render();
}

/** Called after real UI actions so the tutorial can react to what the player actually did. */
function tutAfterAction(act, el) {
  const T = tut(); if (!T) return;
  if (T.gm) {
    if (act === 'copy-invite' && T.gm === 2) T.reply = 'Copied. In a real room you would paste that link into your group chat.';
    if (act === 'scene-send' && T.gm === 3) T.reply = 'Scene broadcast. Players see it at the top of their screen. That is the GM loop: create, invite, frame the scene.';
    return;
  }
  const r = S.lastResult;
  if (T.step === 2 && T.phase === 'act' && (act === 'roll-skill' || act === 'roll-check') && r) {
    const parts = String(r.breakdown || '').split(' + d10')[0].split(' - d10')[0];
    T.reply = TU.reactToCheck({ total: r.total, dv: 15, crit: r.crit, fumble: r.fumble, luck: r.luck, parts, dice: r.dice });
    T.phase = 'done';
  } else if (T.step === 3) {
    if (T.phase === 'act' && act === 'luck-spend' && S.pendingLuck > 0) { T.luckSpent = S.pendingLuck; T.phase = 'roll'; }
    else if (T.phase === 'roll' && (act === 'roll-check' || act === 'roll-skill') && r) {
      T.reply = (r.luck ? 'Your roll got +' + r.luck + ' from Luck. ' : 'That roll did not use Luck. ') + 'Result: ' + r.total + (r.luck ? ' (includes Luck)' : '') + '. Spend Luck before the roll, never after.';
      T.phase = 'done';
    }
  } else if (T.step === 5) {
    if (T.phase === 'act' && act === 'weapon-attack' && r) {
      T.attack = r.total;
      T.reply = 'Attack roll: ' + r.total + ' (' + r.breakdown + '). Beat the defender and it hits.';
      T.phase = 'hit';
    } else if (T.phase === 'hit' && act === 'roll-hit' && r) {
      T.hit = r.location || 'Torso';
      T.reply = 'Hit location: ' + T.hit + '. Armor is tracked per body part, so location matters.';
      T.phase = 'damage';
    } else if (T.phase === 'damage' && (act === 'weapon-dmg' || act === 'roll-expr' || act === 'quick-expr') && r) {
      T.damage = r.total;
      const c = tutChar();
      const locName = T.hit && c && c.sp[T.hit] != null ? T.hit : 'Torso';
      const sp = c ? num(c.sp[locName]) : 0;
      if (sp <= 0) {
        T.armorNote = 'The ' + locName + ' has no armor (SP 0), so all ' + T.damage + ' damage gets through. Armored spots stop damage up to their SP.';
      } else if (T.damage > sp) {
        T.armorNote = 'Damage ' + T.damage + ' beats ' + locName + ' armor SP ' + sp + ': ' + (T.damage - sp) + ' gets through, and that armor drops by 1 SP (pierced).';
        if (c) c.sp[locName] = sp - 1;
      } else {
        T.armorNote = 'Damage ' + T.damage + ' does not beat ' + locName + ' armor SP ' + sp + ', so the armor stops it. Armor only drops by 1 when it is pierced.';
      }
      T.reply = '';
      T.phase = 'wound';
    } else if (T.phase === 'wound' && (act === 'wound-inc' || act === 'wound-set')) {
      T.woundMarked = true;
      const c = tutChar();
      T.reply = 'Marked. ' + (c ? c.wounds : 1) + ' box(es) on the Wound Track. The more boxes, the worse the wound state (Light, Serious, Critical...). Use a med-patch later to patch up.';
      T.phase = 'done';
    }
  }
}

function tutAfterMove() {
  const T = tut(); if (!T || T.gm || T.step !== 4 || T.moved) return;
  const t = S.room.map.tokens['tut-runner'];
  if (t && T.startPos && (Math.round(t.x) !== T.startPos[0] || Math.round(t.y) !== T.startPos[1])) {
    T.moved = true;
    T.reply = 'Moved to a new spot. Minis snap to the grid; each square is about 2 m.';
    render();
  }
}

async function tutExit({ home = true } = {}) {
  const T = S.tutorial;
  saveChar.flush && saveChar.flush();
  if (tutRoster) {
    const keep = T && T.kept && T.charId ? S.characters.find((c) => c.id === T.charId) : null;
    S.characters = tutRoster.slice();
    if (keep) S.characters.push(keep);
    tutRoster = null;
  }
  if (T && T.charId && S.activeId === T.charId && !(T.kept)) S.activeId = null;
  if (transport) { transport.close(); transport = null; }
  S.tutorial = null;
  sessionStorage.removeItem('et-active');
  if (home) leave();
}

async function tutKeep() {
  const T = tut(); const c = tutChar(); if (!T || !c) { toast('Pick a runner first', 'warn'); return; }
  T.kept = true;
  const saved = normalizeCharacter({ ...c });
  await store.putCharacter(saved).catch(() => {});
  const idx = S.characters.findIndex((x) => x.id === c.id); if (idx >= 0) S.characters[idx] = saved;
  toast(c.handle + ' saved to your roster', 'ok', 3500);
  T.reply = c.handle + ' is saved on this device. Start Solo or Join a Room and pick ' + c.handle + ' from the character list.';
  render();
}

function tutStartGM() {
  const T = S.tutorial && S.tutorial.active ? S.tutorial : null;
  if (!T) { startTutorial().then(() => { S.tutorial.gm = 1; tutShowHomeForGM(); }); return; }
  T.gm = 1; T.reply = ''; T.practice = false;
  tutShowHomeForGM();
}
function tutShowHomeForGM() {
  if (transport) { transport.close(); transport = null; }
  S.mode = 'home';
  document.body.className = 'screen-home in-tutorial';
  $('#app').hidden = true;
  $('#home').hidden = false;
  showHome();
  document.body.classList.add('in-tutorial');
  renderCoach();
}
async function tutOpenPractice() {
  const T = S.tutorial; if (!T) return;
  T.practice = true; T.gm = 1; T.reply = '';
  S.mode = 'tutorial'; S.role = 'gm'; S.code = 'PRACT'; S.name = S.settings.name || 'GM';
  S.room = emptyRoomState();
  S.room.clients[S.clientId] = { clientId: S.clientId, name: S.name, role: 'gm', online: true, lastSeen: Date.now() };
  S.room.scene = { ...S.room.scene, title: '' };
  S.tab = 'table'; S.desk = 'table';
  S.sceneDraft = { title: '', notes: '' };
  document.body.className = 'screen-app mode-tutorial role-gm';
  $('#home').hidden = true; $('#app').hidden = false;
  applyLayout(); render();
}

/* ---------- Character Builder Wizard ---------- */
function wizHost() {
  let h = $('#wizard-host');
  if (!h) { h = document.createElement('div'); h.id = 'wizard-host'; document.body.appendChild(h); }
  return h;
}
function renderWizard(keepScroll = true) {
  const h = wizHost();
  const W = S.wizard && S.wizard.open ? S.wizard : null;
  const body = $('#wz-body');
  const top = keepScroll && body && h.dataset.step === String(W && W.step) ? body.scrollTop : 0;
  const focusId = document.activeElement && h.contains(document.activeElement) ? document.activeElement.id : '';
  setHTML(h, W ? WZ.renderWizard(W) : '');
  h.dataset.step = W ? String(W.step) : '';
  document.body.classList.toggle('wizard-open', !!W);
  if (!W) return;
  const nb = $('#wz-body'); if (nb) nb.scrollTop = top;
  if (focusId && /^wz-/.test(focusId)) { const f = document.getElementById(focusId); if (f && f !== document.activeElement && (f.tagName === 'INPUT' || f.tagName === 'TEXTAREA')) f.focus(); }
}
function wizOpen(source) {
  S.wizard = WZ.newWizard(source === 'tutorial' || source === 'sheet' ? source : 'home');
  renderWizard(false);
  setTimeout(() => { const h = $('#wz-handle'); if (h && window.matchMedia('(min-width: 1000px)').matches) h.focus(); }, 30);
}
function wizClose() { S.wizard = null; renderWizard(false); }

async function wizSave() {
  const W = S.wizard; if (!W) return;
  const c = WZ.buildWizardCharacter(W);
  const source = W.source;
  if (source === 'tutorial' && (S.mode === 'tutorial' || (S.tutorial && S.tutorial.active))) await tutExit({ home: true });
  saveChar.flush && saveChar.flush();
  S.characters = S.characters.filter((x) => x.id !== c.id);
  S.characters.push(c);
  await store.putCharacter(c).catch(() => {});
  S.wizard = null; renderWizard(false);
  const goSolo = source !== 'sheet' || S.mode === 'home';
  if (goSolo && S.mode !== 'solo') {
    sessionStorage.setItem('et-active', c.id); // so Solo opens on the new runner instead of making a blank one
    await store.kvSet('active:solo', c.id).catch(() => {});
    await enter({ mode: 'solo', name: S.settings.name || 'Runner' });
  }
  if (!A.isRoomGM() || S.mode === 'solo') setActive(c.id);
  S.tab = 'sheet';
  applyLayout(); publishSheet(); render();
  toast(`${c.handle} saved to your roster`, 'ok', 3500);
}
function wizField(el) {
  const W = S.wizard; if (!W || !el.dataset || !el.dataset.wz) return false;
  const f = el.dataset.wz;
  W[f] = f === 'torsoSP' ? (el.value === '' ? '' : Math.max(0, Math.min(30, num(el.value)))) : el.value;
  if (f === 'torsoSP') { const a = $('#wz-armor span:nth-child(2) b'); if (a) a.textContent = String(W.torsoSP === '' ? 0 : W.torsoSP); }
  return true;
}
document.addEventListener('input', (ev) => { wizField(ev.target); });
document.addEventListener('change', (ev) => { wizField(ev.target); });
document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && S.wizard && S.wizard.open) { wizClose(); } });

/* ---------- Built-in Field Guide (v1.4.0) ---------- */
function guideHost() {
  let h = $('#guide-host');
  if (!h) { h = document.createElement('div'); h.id = 'guide-host'; document.body.appendChild(h); }
  return h;
}
function renderGuide(keepScroll = true) {
  const h = guideHost();
  const G = S.guide && S.guide.open ? S.guide : null;
  const list = $('#fg-list');
  const top = keepScroll && list ? list.scrollTop : 0;
  const ae = document.activeElement;
  const keepFocus = !!(ae && ae.id === 'fg-search' && h.contains(ae));
  const caret = keepFocus ? [ae.selectionStart, ae.selectionEnd] : null;
  setHTML(h, G ? V.renderFieldGuide(A, G) : '');
  document.body.classList.toggle('guide-open', !!G);
  if (!G) return;
  const nl = $('#fg-list'); if (nl) nl.scrollTop = top;
  if (keepFocus) { const f = $('#fg-search'); if (f) { f.focus(); try { f.setSelectionRange(caret[0], caret[1]); } catch (e) { /* ignore */ } } }
}
function guideOpen(source) {
  S.guide = { open: true, query: '', category: 'all', openIds: {}, source: source || '' };
  renderGuide(false);
}
function guideClose() {
  const src = S.guide && S.guide.source;
  S.guide = { open: false, query: '', category: 'all', openIds: {} };
  renderGuide(false);
  const back = src === 'home' ? $('#btn-home-guide') : src === 'ref' ? null : $('#tb-guide');
  if (back && back.offsetParent) back.focus();
}
document.addEventListener('input', (ev) => {
  const el = ev.target;
  if (el && el.id === 'fg-search' && S.guide) { S.guide.query = el.value; renderGuide(false); }
});
document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && S.guide && S.guide.open) { guideClose(); } });
document.addEventListener('click', (ev) => {
  if (ev.target && ev.target.id === 'field-guide') guideClose(); // backdrop click
});
