/* EdgeTable map canvas: procedural tiles, custom image backdrop, grid, fog, minis, ruler.
 * © 2026 Superdooperman. Pan with drag (mouse / one finger), zoom with the wheel or a pinch.
 * The view owns only camera + gesture state; everything shared goes through the host callbacks. */
import { getTile, isFogged, isTokenVisibleTo, fogView, lineCells, measureRange, formatRange, TILE_CODES } from './map.js';
import { roleDataURL } from './tokens.js';

const U = 32; // offscreen pixels per cell for the cached tile layer
const MIN_S = 8;
const MAX_S = 160;

function hash(x, y) { let h = (x * 374761393 + y * 668265263) ^ 0x5bd1e995; h = (h ^ (h >>> 13)) * 1274126177; return (h ^ (h >>> 16)) >>> 0; }

/* ---------- procedural tiles ---------- */
function drawTile(g, code, x, y, map) {
  const px = x * U; const py = y * U;
  const same = (dx, dy) => getTile(map, x + dx, y + dy) === code;
  const h = hash(x, y);
  const floor = () => {
    g.fillStyle = '#121522'; g.fillRect(px, py, U, U);
    g.strokeStyle = 'rgba(120,140,200,.07)'; g.lineWidth = 1; g.strokeRect(px + 0.5, py + 0.5, U - 1, U - 1);
    if (h % 7 === 0) { g.fillStyle = 'rgba(255,255,255,.025)'; g.fillRect(px + 4, py + 4, U - 8, U - 8); }
  };
  switch (code) {
    case '.': floor(); break;
    case 's': {
      g.fillStyle = '#0b0c11'; g.fillRect(px, py, U, U);
      for (let i = 0; i < 5; i++) { const k = hash(x * 7 + i, y * 13 - i); g.fillStyle = `rgba(160,170,200,${0.03 + (k % 5) / 100})`; g.fillRect(px + (k % U), py + ((k >>> 5) % U), 1.5, 1.5); }
      if (!same(0, -1) && same(0, 1)) { g.fillStyle = 'rgba(255,225,77,.28)'; g.fillRect(px, py + 1, U, 2); }
      if (h % 5 === 0 && same(-1, 0) && same(1, 0)) { g.fillStyle = 'rgba(255,225,77,.18)'; g.fillRect(px + 8, py + U / 2 - 1, 14, 2); }
      break;
    }
    case '#': {
      g.fillStyle = '#1b1f2e'; g.fillRect(px, py, U, U);
      g.fillStyle = '#272d43'; g.fillRect(px + 3, py + 3, U - 6, U - 6);
      g.fillStyle = 'rgba(255,255,255,.04)'; g.fillRect(px + 3, py + 3, U - 6, 3);
      g.save(); g.shadowColor = '#18f0ff'; g.shadowBlur = 6; g.strokeStyle = 'rgba(24,240,255,.75)'; g.lineWidth = 1.6;
      g.beginPath();
      if (!same(0, -1)) { g.moveTo(px, py + 0.8); g.lineTo(px + U, py + 0.8); }
      if (!same(0, 1)) { g.moveTo(px, py + U - 0.8); g.lineTo(px + U, py + U - 0.8); }
      if (!same(-1, 0)) { g.moveTo(px + 0.8, py); g.lineTo(px + 0.8, py + U); }
      if (!same(1, 0)) { g.moveTo(px + U - 0.8, py); g.lineTo(px + U - 0.8, py + U); }
      g.stroke(); g.restore();
      break;
    }
    case 'b': {
      floor();
      g.fillStyle = '#3a3220'; g.fillRect(px + 3, py + 9, U - 6, U - 18);
      g.save(); g.beginPath(); g.rect(px + 3, py + 9, U - 6, U - 18); g.clip();
      g.strokeStyle = 'rgba(255,225,77,.85)'; g.lineWidth = 3;
      for (let i = -U; i < U * 2; i += 8) { g.beginPath(); g.moveTo(px + i, py + U); g.lineTo(px + i + U, py); g.stroke(); }
      g.restore();
      g.strokeStyle = 'rgba(0,0,0,.6)'; g.lineWidth = 1; g.strokeRect(px + 3.5, py + 9.5, U - 7, U - 19);
      break;
    }
    case 'd': {
      floor();
      const vertical = same(0, -1) || same(0, 1) || getTile(map, x, y - 1) === '#' || getTile(map, x, y + 1) === '#';
      g.fillStyle = '#16303a';
      if (vertical) g.fillRect(px + 10, py + 1, U - 20, U - 2); else g.fillRect(px + 1, py + 10, U - 2, U - 20);
      g.save(); g.shadowColor = '#3dffa8'; g.shadowBlur = 6; g.fillStyle = '#3dffa8';
      if (vertical) g.fillRect(px + U / 2 - 1, py + 3, 2, U - 6); else g.fillRect(px + 3, py + U / 2 - 1, U - 6, 2);
      g.restore();
      break;
    }
    case '~': {
      g.fillStyle = '#061826'; g.fillRect(px, py, U, U);
      g.strokeStyle = 'rgba(24,240,255,.28)'; g.lineWidth = 1.2;
      for (let k = 0; k < 3; k++) {
        const yy = py + 6 + k * 10 + (h % 3);
        g.beginPath(); g.moveTo(px + 2, yy);
        g.quadraticCurveTo(px + U / 4, yy - 3, px + U / 2, yy); g.quadraticCurveTo(px + (3 * U) / 4, yy + 3, px + U - 2, yy); g.stroke();
      }
      break;
    }
    case 'c': {
      floor();
      if (h % 3 === 0) { // terminal
        g.fillStyle = '#10161d'; g.fillRect(px + 5, py + 6, U - 10, U - 12);
        g.save(); g.shadowColor = '#3dffa8'; g.shadowBlur = 5; g.fillStyle = 'rgba(61,255,168,.8)';
        g.fillRect(px + 8, py + 10, U - 16, 2); g.fillRect(px + 8, py + 15, U - 20, 2); g.fillRect(px + 8, py + 20, U - 18, 2);
        g.restore();
      } else { // crate
        g.fillStyle = '#3a2817'; g.fillRect(px + 4, py + 4, U - 8, U - 8);
        g.strokeStyle = '#ff9a3d'; g.lineWidth = 1.4; g.strokeRect(px + 4.5, py + 4.5, U - 9, U - 9);
        g.beginPath(); g.moveTo(px + 5, py + 5); g.lineTo(px + U - 5, py + U - 5); g.moveTo(px + U - 5, py + 5); g.lineTo(px + 5, py + U - 5); g.strokeStyle = 'rgba(255,154,61,.55)'; g.stroke();
      }
      break;
    }
    case 'n': {
      g.fillStyle = '#170b1f'; g.fillRect(px, py, U, U);
      g.save(); g.shadowColor = '#ff2bd6'; g.shadowBlur = 8; g.strokeStyle = '#ff2bd6'; g.lineWidth = 1.8;
      g.beginPath();
      if (!same(0, -1)) { g.moveTo(px + 1, py + 3); g.lineTo(px + U - 1, py + 3); }
      if (!same(0, 1)) { g.moveTo(px + 1, py + U - 3); g.lineTo(px + U - 1, py + U - 3); }
      if (!same(-1, 0)) { g.moveTo(px + 3, py + 1); g.lineTo(px + 3, py + U - 1); }
      if (!same(1, 0)) { g.moveTo(px + U - 3, py + 1); g.lineTo(px + U - 3, py + U - 1); }
      g.stroke();
      g.fillStyle = 'rgba(255,43,214,.10)'; g.fillRect(px + 4, py + 4, U - 8, U - 8);
      g.restore();
      break;
    }
    default: break; // '-' void: transparent (shows the custom image underneath)
  }
}

export function renderTileLayer(map) {
  const c = document.createElement('canvas');
  c.width = map.cols * U; c.height = map.rows * U;
  const g = c.getContext('2d');
  for (let y = 0; y < map.rows; y++) for (let x = 0; x < map.cols; x++) { const code = map.tiles[y * map.cols + x]; if (TILE_CODES.has(code)) drawTile(g, code, x, y, map); }
  return c;
}

/* ---------- the view ---------- */
export class MapView {
  /** host: { mapState(), viewer(), tool(), selectedId(), image(id), canMove(token), onSelect(id), onTokenMove(id,x,y,final), onPaint(cells,final), onFog(cells,hidden,final), onRuler(r), bands() } */
  constructor(host) {
    this.host = host;
    this.stage = null; this.canvas = null; this.g = null;
    this.cam = { ox: 0, oy: 0, s: 32 };
    this.fitted = false;
    this.tileCache = { key: '', canvas: null };
    this.icons = new Map();
    this.portraits = new Map();
    this.pointers = new Map();
    this.op = null;
    this.drag = null; // { id, x, y } local preview while dragging a token
    this.ruler = null; // { a:{x,y}, b:{x,y} } in cell-center coordinates
    this.raf = 0;
    this.dims = '';
    this.lastDrawn = [];
  }

  mount(stage) {
    if (this.stage === stage) return;
    this.stage = stage;
    const c = document.createElement('canvas');
    c.id = 'map-canvas';
    c.setAttribute('aria-label', 'Shared battle map');
    c.tabIndex = 0;
    stage.appendChild(c);
    this.canvas = c; this.g = c.getContext('2d');
    c.addEventListener('pointerdown', (e) => this.down(e));
    c.addEventListener('pointermove', (e) => this.move(e));
    c.addEventListener('pointerup', (e) => this.up(e));
    c.addEventListener('pointercancel', (e) => this.up(e, true));
    c.addEventListener('wheel', (e) => this.wheel(e), { passive: false });
    c.addEventListener('contextmenu', (e) => e.preventDefault());
    if ('ResizeObserver' in window) new ResizeObserver(() => this.draw()).observe(stage);
    window.addEventListener('resize', () => this.draw());
  }

  /* ----- coordinates ----- */
  toWorld(clientX, clientY) { const r = this.canvas.getBoundingClientRect(); return { x: (clientX - r.left - this.cam.ox) / this.cam.s, y: (clientY - r.top - this.cam.oy) / this.cam.s }; }
  cellAt(clientX, clientY) { const w = this.toWorld(clientX, clientY); return [Math.floor(w.x), Math.floor(w.y)]; }
  /** Client (CSS px) coordinates of a cell's center. Handy for tests and for centering. */
  cellToClient(cx, cy) { const r = this.canvas.getBoundingClientRect(); return { x: r.left + this.cam.ox + (cx + 0.5) * this.cam.s, y: r.top + this.cam.oy + (cy + 0.5) * this.cam.s }; }
  board() { const tm = this.host.mapState().tilemap; return tm ? { cols: tm.cols, rows: tm.rows } : { cols: 20, rows: 14 }; }

  fit() {
    if (!this.canvas) return;
    const w = this.canvas.clientWidth; const h = this.canvas.clientHeight;
    if (!w || !h) return;
    const b = this.board();
    const s = Math.max(MIN_S, Math.min(MAX_S, Math.min((w - 16) / b.cols, (h - 16) / b.rows)));
    this.cam = { s, ox: (w - b.cols * s) / 2, oy: (h - b.rows * s) / 2 };
    this.fitted = true;
    this.draw();
  }
  zoomAt(px, py, factor) {
    const s = Math.max(MIN_S, Math.min(MAX_S, this.cam.s * factor));
    const k = s / this.cam.s;
    this.cam.ox = px - (px - this.cam.ox) * k;
    this.cam.oy = py - (py - this.cam.oy) * k;
    this.cam.s = s;
    this.draw();
  }
  centerOn(x, y) { if (!this.canvas) return; this.cam.ox = this.canvas.clientWidth / 2 - (x + 0.5) * this.cam.s; this.cam.oy = this.canvas.clientHeight / 2 - (y + 0.5) * this.cam.s; this.draw(); }

  /* ----- gestures ----- */
  local(e) { const r = this.canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  hitToken(w) {
    const ms = this.host.mapState();
    const viewer = this.host.viewer();
    const fog = fogView(ms);
    const list = Object.values(ms.tokens || {}).filter((t) => isTokenVisibleTo(viewer, t, fog));
    for (let i = list.length - 1; i >= 0; i--) { const t = list[i]; if (Math.hypot(w.x - (t.x + 0.5), w.y - (t.y + 0.5)) <= 0.48) return t; }
    return null;
  }
  down(e) {
    this.canvas.focus({ preventScroll: true });
    try { this.canvas.setPointerCapture(e.pointerId); } catch (err) { /* synthetic */ }
    this.pointers.set(e.pointerId, this.local(e));
    if (this.pointers.size === 2) { this.cancelOp(); const [a, b] = [...this.pointers.values()]; this.op = { kind: 'pinch', d: Math.hypot(a.x - b.x, a.y - b.y), mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } }; return; }
    if (this.pointers.size > 2) return;
    const p = this.local(e);
    const w = this.toWorld(e.clientX, e.clientY);
    const tool = this.host.tool();
    if (e.button === 1 || e.button === 2) { this.op = { kind: 'pan', last: p }; return; }
    if (tool === 'ruler') { const c = [Math.floor(w.x), Math.floor(w.y)]; this.ruler = { a: { x: c[0], y: c[1] }, b: { x: c[0], y: c[1] } }; this.op = { kind: 'ruler' }; this.emitRuler(); this.draw(); return; }
    if (tool === 'paint' || tool === 'reveal' || tool === 'hide') {
      const c = [Math.floor(w.x), Math.floor(w.y)];
      this.op = { kind: tool === 'paint' ? 'paint' : 'fog', last: c };
      this.stroke([c], false);
      return;
    }
    const t = this.hitToken(w);
    if (t) {
      this.host.onSelect(t.id);
      if (this.host.canMove(t)) { this.op = { kind: 'token', id: t.id, dx: w.x - t.x, dy: w.y - t.y, start: { x: t.x, y: t.y }, moved: false }; this.drag = { id: t.id, x: t.x, y: t.y }; this.draw(); return; }
    } else this.host.onSelect(null);
    this.op = { kind: 'pan', last: p };
  }
  move(e) {
    if (!this.pointers.has(e.pointerId)) return;
    const p = this.local(e);
    this.pointers.set(e.pointerId, p);
    const op = this.op;
    if (!op) return;
    if (op.kind === 'pinch') {
      if (this.pointers.size < 2) return;
      const [a, b] = [...this.pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      this.cam.ox += mid.x - op.mid.x; this.cam.oy += mid.y - op.mid.y;
      if (op.d > 0) this.zoomAt(mid.x, mid.y, d / op.d);
      op.d = d; op.mid = mid;
      this.draw();
      return;
    }
    if (op.kind === 'pan') { this.cam.ox += p.x - op.last.x; this.cam.oy += p.y - op.last.y; op.last = p; this.draw(); return; }
    const w = this.toWorld(e.clientX, e.clientY);
    if (op.kind === 'ruler') {
      const c = { x: Math.floor(w.x), y: Math.floor(w.y) };
      if (c.x !== this.ruler.b.x || c.y !== this.ruler.b.y) { this.ruler.b = c; this.emitRuler(); this.draw(); }
      return;
    }
    if (op.kind === 'paint' || op.kind === 'fog') {
      const c = [Math.floor(w.x), Math.floor(w.y)];
      if (c[0] === op.last[0] && c[1] === op.last[1]) return;
      const cells = lineCells(op.last[0], op.last[1], c[0], c[1]).slice(1);
      op.last = c;
      this.stroke(cells, false);
      return;
    }
    if (op.kind === 'token') {
      const b = this.board();
      const x = Math.max(0, Math.min(b.cols - 1, w.x - op.dx));
      const y = Math.max(0, Math.min(b.rows - 1, w.y - op.dy));
      this.drag = { id: op.id, x, y };
      op.moved = true;
      this.host.onTokenMove(op.id, Math.round(x * 100) / 100, Math.round(y * 100) / 100, false);
      this.draw();
    }
  }
  up(e, cancelled = false) {
    this.pointers.delete(e.pointerId);
    const op = this.op;
    if (op && op.kind === 'pinch') { if (this.pointers.size < 2) this.op = this.pointers.size === 1 ? { kind: 'pan', last: [...this.pointers.values()][0] } : null; return; }
    if (!op) return;
    this.op = null;
    if (op.kind === 'paint' || op.kind === 'fog') this.stroke([], true);
    if (op.kind === 'ruler') this.emitRuler(true);
    if (op.kind === 'token') {
      const d = this.drag; this.drag = null;
      if (d && op.moved && !cancelled) {
        const snap = this.host.mapState().settings.snap;
        const x = snap ? Math.round(d.x) : Math.round(d.x * 100) / 100;
        const y = snap ? Math.round(d.y) : Math.round(d.y * 100) / 100;
        this.host.onTokenMove(op.id, x, y, true);
      }
      this.draw();
    }
  }
  cancelOp() { if (this.op && (this.op.kind === 'paint' || this.op.kind === 'fog')) this.stroke([], true); this.op = null; this.drag = null; }
  stroke(cells, final) {
    const b = this.board();
    const inb = cells.filter(([x, y]) => x >= 0 && y >= 0 && x < b.cols && y < b.rows);
    const tool = this.host.tool();
    if (tool === 'paint') this.host.onPaint(inb, final);
    else this.host.onFog(inb, tool === 'hide', final);
  }
  wheel(e) {
    e.preventDefault();
    const p = this.local(e);
    this.zoomAt(p.x, p.y, Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.0015)));
  }
  emitRuler(final = false) {
    if (!this.ruler) { this.host.onRuler(null, final); return; }
    this.host.onRuler(measureRange(this.ruler.a, this.ruler.b, this.host.bands()), final);
  }
  setRuler(a, b) { this.ruler = a && b ? { a, b } : null; this.emitRuler(true); this.draw(); }

  /* ----- drawing ----- */
  draw() { if (this.raf || !this.canvas) return; this.raf = requestAnimationFrame(() => { this.raf = 0; this.drawNow(); }); }
  iconImage(name, color) {
    const k = `${name}|${color}`;
    if (!this.icons.has(k)) { const im = new Image(); im.onload = () => this.draw(); im.src = roleDataURL(name, color); this.icons.set(k, im); }
    const im = this.icons.get(k);
    return im.complete && im.naturalWidth ? im : null;
  }
  portraitImage(url) {
    if (!this.portraits.has(url)) { const im = new Image(); im.onload = () => this.draw(); im.src = url; this.portraits.set(url, im); if (this.portraits.size > 120) this.portraits.delete(this.portraits.keys().next().value); }
    const im = this.portraits.get(url);
    return im.complete && im.naturalWidth ? im : null;
  }
  drawNow() {
    const c = this.canvas; if (!c || !c.isConnected) return;
    const cw = c.clientWidth; const ch = c.clientHeight;
    if (!cw || !ch) return;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    if (c.width !== Math.round(cw * dpr) || c.height !== Math.round(ch * dpr)) { c.width = Math.round(cw * dpr); c.height = Math.round(ch * dpr); }
    const ms = this.host.mapState();
    const tm = ms.tilemap;
    const dims = tm ? `${tm.cols}x${tm.rows}` : 'none';
    if (!this.fitted || dims !== this.dims || this.lastSize !== `${cw}x${ch}`) { this.dims = dims; this.lastSize = `${cw}x${ch}`; this.fitted = false; }
    if (!this.fitted) { this.fitted = true; const b = this.board(); const s = Math.max(MIN_S, Math.min(MAX_S, Math.min((cw - 16) / b.cols, (ch - 16) / b.rows))); this.cam = { s, ox: (cw - b.cols * s) / 2, oy: (ch - b.rows * s) / 2 }; }
    const g = this.g;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = '#05060a'; g.fillRect(0, 0, cw, ch);
    const { ox, oy, s } = this.cam;
    const viewer = this.host.viewer();
    const isGM = viewer.role === 'gm';
    if (!tm) {
      g.fillStyle = '#5b6386'; g.font = '600 14px system-ui, sans-serif'; g.textAlign = 'center';
      g.fillText(isGM ? 'Pick a preset, build a map in the editor, or import an image.' : 'Waiting for the GM to set up a map…', cw / 2, ch / 2);
      return;
    }
    const W = tm.cols * s; const H = tm.rows * s;
    g.save();
    g.shadowColor = 'rgba(24,240,255,.25)'; g.shadowBlur = 24; g.fillStyle = '#07080d'; g.fillRect(ox, oy, W, H);
    g.restore();
    // custom image backdrop (contain-fit inside the board)
    const img = ms.image ? this.host.image(ms.image.id) : null;
    if (img) {
      const k = Math.min(W / img.naturalWidth, H / img.naturalHeight);
      const iw = img.naturalWidth * k; const ih = img.naturalHeight * k;
      g.imageSmoothingEnabled = true;
      g.drawImage(img, ox + (W - iw) / 2, oy + (H - ih) / 2, iw, ih);
    } else if (ms.image) {
      g.fillStyle = '#5b6386'; g.font = '600 13px system-ui, sans-serif'; g.textAlign = 'center';
      g.fillText('Receiving map image…', ox + W / 2, oy + H / 2);
    }
    // tiles (cached offscreen)
    const key = `${tm.cols}x${tm.rows}:${tm.tiles}`;
    if (this.tileCache.key !== key) this.tileCache = { key, canvas: renderTileLayer(tm) };
    g.imageSmoothingEnabled = s < U;
    g.drawImage(this.tileCache.canvas, ox, oy, W, H);
    // grid
    if (ms.settings.grid) {
      g.strokeStyle = 'rgba(24,240,255,.13)'; g.lineWidth = 1;
      g.beginPath();
      for (let x = 0; x <= tm.cols; x++) { const X = Math.round(ox + x * s) + 0.5; g.moveTo(X, oy); g.lineTo(X, oy + H); }
      for (let y = 0; y <= tm.rows; y++) { const Y = Math.round(oy + y * s) + 0.5; g.moveTo(ox, Y); g.lineTo(ox + W, Y); }
      g.stroke();
    }
    // fog
    const fog = fogView(ms);
    if (fog.enabled) {
      for (let y = 0; y < tm.rows; y++) for (let x = 0; x < tm.cols; x++) {
        if (!isFogged(ms.fog, tm.cols, x, y)) continue;
        const X = ox + x * s; const Y = oy + y * s;
        if (isGM) { g.fillStyle = 'rgba(10,6,28,.64)'; g.fillRect(X, Y, s + 0.5, s + 0.5); }
        else { g.fillStyle = '#06070c'; g.fillRect(X - 0.25, Y - 0.25, s + 0.75, s + 0.75); }
      }
      if (!isGM) { // opaque for players, with faint static so fog never reads as dark floor
        g.save(); g.beginPath();
        for (let y = 0; y < tm.rows; y++) for (let x = 0; x < tm.cols; x++) if (isFogged(ms.fog, tm.cols, x, y)) g.rect(ox + x * s, oy + y * s, s, s);
        g.clip(); g.strokeStyle = 'rgba(110,120,170,.10)'; g.lineWidth = 1;
        g.beginPath(); for (let i = -H; i < W; i += 6) { g.moveTo(ox + i, oy); g.lineTo(ox + i + H, oy + H); } g.stroke();
        g.restore();
      }
      if (isGM) { // hatch so the GM can tell fog from dark floor
        g.save(); g.beginPath();
        for (let y = 0; y < tm.rows; y++) for (let x = 0; x < tm.cols; x++) if (isFogged(ms.fog, tm.cols, x, y)) g.rect(ox + x * s, oy + y * s, s, s);
        g.clip(); g.strokeStyle = 'rgba(157,123,255,.34)'; g.lineWidth = 1;
        g.beginPath(); for (let i = -H; i < W; i += 10) { g.moveTo(ox + i, oy + H); g.lineTo(ox + i + H, oy); } g.stroke();
        g.restore();
      }
    }
    // tokens
    const sel = this.host.selectedId();
    const list = Object.values(ms.tokens || {});
    this.lastDrawn = [];
    for (const t0 of list) {
      const t = this.drag && this.drag.id === t0.id ? { ...t0, x: this.drag.x, y: this.drag.y } : t0;
      const vis = isTokenVisibleTo(viewer, t, fog);
      if (!vis) continue; // players never draw hidden tokens
      this.lastDrawn.push(t.id);
      const hiddenForPlayers = isGM && !isTokenVisibleTo({ role: 'player' }, t, fog);
      this.drawToken(g, t, ox, oy, s, { selected: t.id === sel, ghost: hiddenForPlayers, mine: t.owner && t.owner === viewer.clientId });
    }
    // ruler
    if (this.ruler) {
      const a = this.ruler.a; const b = this.ruler.b;
      const A = { x: ox + (a.x + 0.5) * s, y: oy + (a.y + 0.5) * s }; const B = { x: ox + (b.x + 0.5) * s, y: oy + (b.y + 0.5) * s };
      g.save(); g.shadowColor = '#ffe14d'; g.shadowBlur = 8; g.strokeStyle = '#ffe14d'; g.lineWidth = 2.5; g.setLineDash([8, 5]);
      g.beginPath(); g.moveTo(A.x, A.y); g.lineTo(B.x, B.y); g.stroke(); g.setLineDash([]);
      g.fillStyle = '#ffe14d'; [A, B].forEach((P) => { g.beginPath(); g.arc(P.x, P.y, 4.5, 0, Math.PI * 2); g.fill(); });
      g.restore();
      const label = formatRange(measureRange(a, b, this.host.bands()));
      g.font = '700 12.5px ui-monospace, Menlo, monospace';
      const tw = g.measureText(label).width + 16;
      const LX = Math.min(cw - tw - 4, Math.max(4, (A.x + B.x) / 2 - tw / 2)); const LY = Math.max(4, Math.min(ch - 28, (A.y + B.y) / 2 - 34));
      g.fillStyle = 'rgba(7,8,13,.92)'; g.strokeStyle = '#ffe14d'; g.lineWidth = 1;
      g.beginPath(); g.roundRect ? g.roundRect(LX, LY, tw, 24, 6) : g.rect(LX, LY, tw, 24); g.fill(); g.stroke();
      g.fillStyle = '#ffe14d'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(label, LX + 8, LY + 12.5); g.textBaseline = 'alphabetic';
    }
  }
  drawToken(g, t, ox, oy, s, { selected, ghost, mine }) {
    const cx = ox + (t.x + 0.5) * s; const cy = oy + (t.y + 0.5) * s; const r = s * 0.42;
    g.save();
    if (ghost) g.globalAlpha = 0.55;
    g.shadowColor = t.color; g.shadowBlur = selected ? 18 : 8;
    g.fillStyle = '#0a0c14'; g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill();
    g.shadowBlur = 0;
    const pim = t.portrait ? this.portraitImage(t.portrait) : null;
    if (pim) { g.save(); g.beginPath(); g.arc(cx, cy, r * 0.86, 0, Math.PI * 2); g.clip(); g.drawImage(pim, cx - r, cy - r, r * 2, r * 2); g.restore(); }
    else { const im = this.iconImage(t.icon, t.color); if (im) g.drawImage(im, cx - r * 0.62, cy - r * 0.62, r * 1.24, r * 1.24); }
    g.lineWidth = Math.max(2, s * 0.075); g.strokeStyle = t.color;
    if (ghost) g.setLineDash([4, 3]);
    g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.stroke(); g.setLineDash([]);
    if (selected) { g.strokeStyle = '#ffffff'; g.lineWidth = 1.5; g.beginPath(); g.arc(cx, cy, r + Math.max(3, s * 0.07), 0, Math.PI * 2); g.stroke(); }
    if (mine) { g.fillStyle = '#ffe14d'; g.beginPath(); g.arc(cx + r * 0.72, cy - r * 0.72, Math.max(3, s * 0.08), 0, Math.PI * 2); g.fill(); }
    if (s >= 14) {
      const fs = Math.max(8.5, Math.min(13, s * 0.26));
      g.font = `700 ${fs}px system-ui, sans-serif`; g.textAlign = 'center';
      const label = t.label.length > 14 ? `${t.label.slice(0, 13)}…` : t.label;
      const tw = g.measureText(label).width + 8;
      g.fillStyle = 'rgba(7,8,13,.86)'; g.fillRect(cx - tw / 2, cy + r + 2, tw, fs + 4);
      g.fillStyle = '#e8edff'; g.fillText(label, cx, cy + r + fs + 2.5);
    }
    g.restore();
  }
}
