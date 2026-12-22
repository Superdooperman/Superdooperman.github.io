/* EdgeTable Map & Minis panels (HTML strings; the canvas itself lives in mapview.js). © 2026 Superdooperman */
import { esc, icon } from './ui.js';
import { TILES, ERASE, PRESETS, GRID_SIZES, TOKEN_KINDS, ROLE_ICONS, RING_COLORS, BAND_NAMES, METERS_PER_SQUARE, visibleTokens, normalizeBands } from './map.js';
import { roleIcon, ROLE_LABELS } from './tokens.js';

export const RULER_TIP = `Euclidean distance between square centers · ${METERS_PER_SQUARE} m per square · default bands (the GM can edit them in Settings)`;
const KIND_LABEL = { pc: 'Player', npc: 'NPC', enemy: 'Enemy', mook: 'Mook', prop: 'Prop' };

const tbtn = (A, v, label, ic, title) => `<button class="${A.S.mapUi.tool === v ? 'on' : ''}" data-act="map-tool" data-v="${v}" id="map-tool-${v}" title="${esc(title)}">${ic}<span>${label}</span></button>`;

export function bandsLegend(bands) {
  const b = normalizeBands(bands);
  return BAND_NAMES.map((n, i) => `${n} ≤ ${b[i]} m`).join(' · ');
}

export function renderMapBar(A) {
  const S = A.S;
  const ms = S.room.map;
  const gm = A.isGM();
  const tm = ms.tilemap;
  const tools = [tbtn(A, 'move', 'Move', icon('room'), 'Drag minis, drag empty space to pan, wheel / pinch to zoom'), tbtn(A, 'ruler', 'Ruler', icon('link'), RULER_TIP)];
  if (gm && S.mapUi.editor) tools.push(tbtn(A, 'paint', 'Paint', icon('plus'), 'Paint the selected tile (drag to paint)'));
  if (gm && ms.settings.fogEnabled) { tools.push(tbtn(A, 'reveal', 'Reveal', icon('eye'), 'Reveal brush: drag to clear fog')); tools.push(tbtn(A, 'hide', 'Hide', icon('lock'), 'Hide brush: drag to add fog')); }
  const mine = !gm && Object.values(ms.tokens).find((t) => t.owner === S.clientId);
  const r = S.mapUi.ruler;
  return `<div class="mapbar">
    <div class="seg seg-tools" id="map-toolseg">${tools.join('')}</div>
    <button class="btn btn-sm" data-act="map-fit" id="map-fit" title="Fit the whole map">Fit</button>
    ${mine ? '<button class="btn btn-sm" data-act="map-center-me" id="map-me" title="Center on your mini">Me</button>' : ''}
    ${gm ? `<button class="btn btn-sm ${S.mapUi.editor ? 'btn-on' : ''}" data-act="map-edit" id="map-edit-toggle" title="GM map editor">${icon('sheet')} ${S.mapUi.editor ? 'Editing' : 'Edit map'}</button>` : ''}
    <span class="grow"></span>
    <span class="map-meta dim small" id="map-meta">${tm ? `${esc(tm.name)} · ${tm.cols}×${tm.rows} · ${METERS_PER_SQUARE} m/sq` : 'No map yet'}${ms.settings.lockMovement ? ' · <b class="warnc">moves locked</b>' : ''}${ms.settings.fogEnabled ? ' · fog' : ''}</span>
  </div>
  <div class="map-ruler ${r ? 'on' : ''}" id="map-ruler" title="${esc(`${RULER_TIP}. ${bandsLegend(ms.settings.bands)}`)}">${r ? `<b>${r.squares} sq</b> · <b>${r.meters} m</b> · <span class="band">${esc(r.band)}</span>` : `<span class="dim">Ruler: drag between squares · ${METERS_PER_SQUARE} m/sq · <span title="${esc(bandsLegend(ms.settings.bands))}">default bands</span></span>`}</div>`;
}

function swatchClass(code) { const t = TILES.find((x) => x.code === code); return t ? `sw-${t.id}` : 'sw-erase'; }
function toggle(A, k, label, id) {
  const on = !!A.S.room.map.settings[k];
  return `<button class="btn btn-xs ${on ? 'btn-on' : ''}" data-act="map-toggle" data-v="${k}" id="${id}" aria-pressed="${on}">${label}</button>`;
}
function tokenRow(A, t) {
  const S = A.S;
  const owner = t.owner ? ((S.room.clients[t.owner] || {}).name || (S.room.sheets[t.owner] || {}).name || 'player') : '';
  return `<div class="tok-row ${S.mapUi.selected === t.id ? 'sel' : ''}" data-token="${esc(t.id)}">
    <span class="tok-ic" style="--ring:${esc(t.color)}">${t.portrait ? `<img src="${esc(t.portrait)}" alt="">` : roleIcon(t.icon)}</span>
    <button class="tok-name" data-act="tok-select" data-v="${esc(t.id)}">${esc(t.label)}<small>${KIND_LABEL[t.kind]}${owner ? ` · ${esc(owner)}` : ''}</small></button>
    ${A.isGM() ? `<button class="del" data-act="tok-delete" data-v="${esc(t.id)}" aria-label="Remove ${esc(t.label)}">${icon('x')}</button>` : ''}
  </div>`;
}

function selectedEditor(A) {
  const S = A.S;
  const t = S.room.map.tokens[S.mapUi.selected];
  if (!t) return '';
  return `<div class="box tok-edit" id="tok-edit">
    <div class="row between"><b>${esc(t.label)}</b><span class="dim small">${KIND_LABEL[t.kind]}</span></div>
    <div class="grid2" style="margin-top:8px">
      <label class="field"><span>Label</span><input data-bind="tok:label" value="${esc(t.label)}" maxlength="40" id="tok-label"></label>
      <label class="field"><span>Icon</span><select data-bind="tok:icon" id="tok-icon">${ROLE_ICONS.map((i) => `<option value="${i}" ${t.icon === i ? 'selected' : ''}>${ROLE_LABELS[i]}</option>`).join('')}</select></label>
    </div>
    <div class="swatches" style="margin-top:8px">${RING_COLORS.map((c) => `<button class="swatch ${t.color === c ? 'on' : ''}" style="--c:${c}" data-act="tok-color" data-v="${c}" aria-label="Ring color ${c}"></button>`).join('')}</div>
    <div class="row wrap" style="margin-top:8px">
      <label class="btn btn-xs btn-file">${icon('upload')} Portrait<input type="file" id="map-file-portrait" accept="image/png,image/jpeg,image/webp" hidden></label>
      ${t.portrait ? '<button class="btn btn-xs" data-act="tok-portrait-clear">Use icon</button>' : ''}
      <span class="grow"></span>
      <button class="btn btn-xs btn-danger" data-act="tok-delete" data-v="${esc(t.id)}" id="tok-delete">${icon('trash')} Remove</button>
    </div>
  </div>`;
}

export function renderMapKit(A) {
  const S = A.S;
  const ms = S.room.map;
  const tm = ms.tilemap;
  if (!A.isGM()) {
    const mine = Object.values(ms.tokens).filter((t) => t.owner === S.clientId);
    const vis = visibleTokens(ms, A.me()).filter((t) => t.owner !== S.clientId);
    return `<div class="sub">Your mini<span class="grow"></span></div>
      ${mine.length ? mine.map((t) => tokenRow(A, t)).join('') + `<p class="small dim">${ms.settings.lockMovement ? 'The GM has locked movement for now.' : 'Drag your mini on the map. You can only move your own.'}</p>` : '<div class="empty">The GM will place your mini on the map.</div>'}
      <div class="sub">On the map<span class="grow"></span><span class="dim">${vis.length}</span></div>
      <div id="map-tokens">${vis.length ? vis.map((t) => tokenRow(A, t)).join('') : '<div class="empty">Nothing in sight.</div>'}</div>
      <div class="sub">Legend<span class="grow"></span></div>
      <div class="legend">${TILES.map((t) => `<span><i class="sw ${swatchClass(t.code)}"></i>${esc(t.label)}</span>`).join('')}</div>`;
  }
  const ui = S.mapUi;
  const mapSec = `<div class="sub">Map<span class="grow"></span></div>
    <div class="row wrap">
      <select id="map-preset" aria-label="Preset map" data-bind="mapui:preset">${PRESETS.map((p) => `<option value="${p.id}" ${ui.preset === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select>
      <button class="btn btn-sm btn-primary" data-act="map-load-preset" id="map-load-preset">Load preset</button>
      <label class="btn btn-sm btn-file" title="PNG / JPG / WebP, resized in your browser">${icon('upload')} Image<input type="file" id="map-file-image" accept="image/png,image/jpeg,image/webp" hidden></label>
      ${ms.image ? '<button class="btn btn-sm btn-ghost" data-act="map-image-clear" id="map-image-clear">Clear image</button>' : ''}
    </div>
    ${ms.image ? `<p class="small dim" id="map-image-info">Image: ${esc(ms.image.name || 'custom')} · ${ms.image.w}×${ms.image.h} · ${Math.round((ms.image.bytes || 0) / 1024)} KB · streamed to players, memory only</p>` : ''}
    <div class="row wrap" style="margin-top:8px">${toggle(A, 'grid', 'Grid', 'map-set-grid')}${toggle(A, 'snap', 'Snap', 'map-set-snap')}${toggle(A, 'lockMovement', 'Lock moves', 'map-set-lock')}${toggle(A, 'fogEnabled', 'Fog of war', 'map-set-fog')}</div>
    ${ms.settings.fogEnabled ? '<div class="row wrap" style="margin-top:8px"><button class="btn btn-xs" data-act="fog-all" data-v="0" id="fog-reveal-all">Reveal all</button><button class="btn btn-xs" data-act="fog-all" data-v="1" id="fog-hide-all">Hide all</button><span class="small dim">Use the Reveal / Hide brushes on the map.</span></div>' : ''}`;
  const editor = ui.editor ? `<div class="sub">Editor<span class="grow"></span></div>
    <div class="palette" id="map-palette">${[...TILES, ERASE].map((t) => `<button class="pal ${ui.paint === t.code ? 'on' : ''}" data-act="map-pal" data-v="${esc(t.code)}" id="pal-${t.id}" title="${esc(t.label)}"><i class="sw ${swatchClass(t.code)}"></i><span>${esc(t.label)}</span></button>`).join('')}</div>
    <div class="row wrap" style="margin-top:8px">
      <select id="map-size" data-act-change="map-size" aria-label="Grid size">${GRID_SIZES.map(([c, r]) => `<option value="${c}x${r}" ${tm && tm.cols === c && tm.rows === r ? 'selected' : ''}>${c}×${r}</option>`).join('')}${tm && !GRID_SIZES.some(([c, r]) => c === tm.cols && r === tm.rows) ? `<option selected>${tm.cols}×${tm.rows}</option>` : ''}</select>
      <button class="btn btn-sm" data-act="map-undo" id="map-undo" ${A.canUndo() ? '' : 'disabled'}>Undo</button>
      <button class="btn btn-sm btn-ghost" data-act="map-new" id="map-new">New blank</button>
    </div>
    <div class="row wrap" style="margin-top:8px">
      <input data-bind="mapui:name" id="map-name" value="${esc(tm ? tm.name : '')}" placeholder="Map name" maxlength="80" aria-label="Map name" style="flex:1;min-width:120px">
      <button class="btn btn-sm btn-primary" data-act="map-save" id="map-save">Save</button>
      <button class="btn btn-sm" data-act="map-export" id="map-export">${icon('download')} JSON</button>
      <label class="btn btn-sm btn-file">${icon('upload')} JSON<input type="file" id="map-file-json" accept=".json,application/json" hidden></label>
    </div>
    <div id="map-saved" style="margin-top:8px">${ui.saved.length ? ui.saved.map((m) => `<div class="saved-row"><span class="nm">${esc(m.name)} <small class="dim">${m.cols}×${m.rows}</small></span><button class="btn btn-xs" data-act="map-load-saved" data-v="${esc(m.id)}">Load</button><button class="del" data-act="map-del-saved" data-v="${esc(m.id)}" aria-label="Delete ${esc(m.name)}">${icon('x')}</button></div>`).join('') : '<div class="small dim">No saved maps yet.</div>'}</div>` : '';
  const toks = Object.values(ms.tokens);
  const sp = ui.spawn;
  const minis = `<div class="sub">Minis<span class="grow"></span><span class="dim">${toks.length}</span></div>
    <div class="row wrap">
      <button class="btn btn-sm" data-act="map-spawn-players" id="map-spawn-players">${icon('room')} Players</button>
      <button class="btn btn-sm" data-act="map-spawn-ini" id="map-spawn-ini">${icon('next')} From initiative</button>
    </div>
    <div class="spawn">
      <input data-bind="spawn:label" id="spawn-label" value="${esc(sp.label)}" placeholder="Label" maxlength="40" aria-label="Token label">
      <select data-bind="spawn:kind" id="spawn-kind" aria-label="Kind">${TOKEN_KINDS.filter((k) => k !== 'pc').map((k) => `<option value="${k}" ${sp.kind === k ? 'selected' : ''}>${KIND_LABEL[k]}</option>`).join('')}</select>
      <select data-bind="spawn:icon" id="spawn-icon" aria-label="Icon">${ROLE_ICONS.map((i) => `<option value="${i}" ${sp.icon === i ? 'selected' : ''}>${ROLE_LABELS[i]}</option>`).join('')}</select>
      <button class="btn btn-sm btn-magenta" data-act="map-spawn-add" id="map-spawn-add">${icon('plus')} Add</button>
    </div>
    <div class="swatches" style="margin-top:6px">${RING_COLORS.map((c) => `<button class="swatch ${sp.color === c ? 'on' : ''}" style="--c:${c}" data-act="spawn-color" data-v="${c}" aria-label="New token ring ${c}"></button>`).join('')}</div>
    ${selectedEditor(A)}
    <div id="map-tokens" class="tok-list">${toks.length ? toks.map((t) => tokenRow(A, t)).join('') : '<div class="empty">No minis yet. Spawn the players, a mook squad from initiative, or a custom token.</div>'}</div>`;
  return (tm ? '' : '<p class="small muted">Load a preset to start, build one in the editor, or import an image.</p>') + mapSec + editor + minis;
}
