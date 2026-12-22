/* EdgeTable transports. © 2026 Superdooperman
 * Every transport speaks the same room protocol (see protocol.js), so the UI never cares which
 * one is active:
 *   - NullTransport: solo / offline, nothing leaves the device.
 *   - LocalBroadcastTransport: tabs on one device. BroadcastChannel per room, with a
 *     localStorage 'storage'-event fallback. The host tab (the GM / creator) keeps the
 *     authoritative room state in localStorage and answers hello with a snapshot.
 *   - WebSocketRelayTransport: the Cloudflare Worker + Durable Object relay. Reconnects with
 *     backoff and asks for a fresh snapshot on reconnect, tab wake (visibilitychange) and online.
 * Messages a client sends are never echoed back to it; the app applies its own sends locally. */
import { applyMessage, emptyRoomState, makeMessage, persistableState } from './protocol.js';

export class TransportAdapter {
  constructor(opts = {}) {
    this.opts = opts;
    this.status = 'idle';
    this.kind = 'base';
    this._onMsg = new Set();
    this._onStatus = new Set();
  }
  connect() { this._setStatus('open'); return this; }
  send(_msg) { /* no-op in the base adapter */ }
  onMessage(fn) { this._onMsg.add(fn); return () => this._onMsg.delete(fn); }
  onStatus(fn) { this._onStatus.add(fn); return () => this._onStatus.delete(fn); }
  close() { this._setStatus('closed'); this._onMsg.clear(); }
  _emit(msg) { for (const fn of [...this._onMsg]) { try { fn(msg); } catch (e) { console.warn('EdgeTable message handler failed', e); } } }
  _setStatus(status, info = {}) {
    this.status = status;
    for (const fn of [...this._onStatus]) { try { fn(status, info); } catch (e) { console.warn('EdgeTable status handler failed', e); } }
  }
}

/** Solo mode: no network at all. */
export class NullTransport extends TransportAdapter {
  constructor(opts) { super(opts); this.kind = 'solo'; }
  connect() { this._setStatus('solo'); return this; }
}

export const roomStorageKey = (code) => `edgetable-room-${code}`;
const busKey = (code) => `edgetable-bus-${code}`;
const OFFLINE_AFTER_MS = 15000;
const PING_MS = 5000;

export class LocalBroadcastTransport extends TransportAdapter {
  /** opts: { code, me:{clientId,name,role}, isHost } */
  constructor(opts) {
    super(opts);
    this.kind = 'local';
    this.code = opts.code;
    this.me = opts.me;
    this.isHost = !!opts.isHost;
    this.channel = null;
    this.hostState = null;
    this._timers = [];
    this._onStorage = this._onStorage.bind(this);
  }
  connect() {
    this._setStatus('connecting');
    if (typeof BroadcastChannel !== 'undefined') {
      this.channel = new BroadcastChannel(`edgetable-room-${this.code}`);
      this.channel.onmessage = (ev) => this._receive(ev.data);
    }
    window.addEventListener('storage', this._onStorage);
    const saved = this._loadSaved();
    if (this.isHost) {
      this.hostState = saved || emptyRoomState();
      Object.values(this.hostState.clients || {}).forEach((c) => { if (c.clientId !== this.me.clientId) c.online = false; });
      this._persist();
      this._timers.push(setInterval(() => this._sweep(), PING_MS));
    }
    // Late joiners and reloads get state immediately from the shared store, before the host answers.
    if (saved) this._emit({ t: 'snapshot', from: 'local-store', host: true, ts: Date.now(), d: { state: saved } });
    this._timers.push(setInterval(() => this.send(makeMessage('ping', null, this.me)), PING_MS));
    this._setStatus('open');
    return this;
  }
  _loadSaved() {
    try { const raw = localStorage.getItem(roomStorageKey(this.code)); return raw ? JSON.parse(raw) : null; } catch (e) { return null; }
  }
  _persist() {
    if (!this.hostState) return;
    try { localStorage.setItem(roomStorageKey(this.code), JSON.stringify(persistableState(this.hostState))); } catch (e) { console.warn('EdgeTable could not persist room state', e); }
  }
  _post(msg) {
    if (this.channel) { this.channel.postMessage(msg); return; }
    try { localStorage.setItem(busKey(this.code), JSON.stringify({ msg, n: Math.random() })); } catch (e) { /* storage full */ }
  }
  _onStorage(ev) {
    if (this.channel || ev.key !== busKey(this.code) || !ev.newValue) return;
    try { this._receive(JSON.parse(ev.newValue).msg); } catch (e) { /* ignore junk */ }
  }
  send(msg) {
    if (!msg) return;
    this._post(msg);
    if (this.isHost) this._hostApply(msg);
  }
  _hostApply(msg) {
    const changed = applyMessage(this.hostState, msg);
    if (msg.t === 'hello' || msg.t === 'bye' || (msg.t === 'ping' && changed)) this._broadcastRoster();
    if (changed && msg.t !== 'ping') this._persist();
  }
  _broadcastRoster() {
    const m = { t: 'roster', from: this.me.clientId, host: true, ts: Date.now(), d: { clients: this.hostState.clients } };
    this._post(m);
    this._emit(m);
  }
  _sweep() {
    const now = Date.now();
    let changed = false;
    for (const c of Object.values(this.hostState.clients)) {
      if (c.clientId === this.me.clientId) { c.lastSeen = now; c.online = true; continue; }
      if (c.online && now - (c.lastSeen || 0) > OFFLINE_AFTER_MS) { c.online = false; changed = true; }
    }
    if (changed) { this._persist(); this._broadcastRoster(); }
  }
  _receive(msg) {
    if (!msg || typeof msg !== 'object') return;
    if (msg.to && msg.to !== this.me.clientId) return;
    if (this.isHost) {
      this._hostApply(msg);
      if (msg.t === 'hello') {
        this._post({ t: 'snapshot', from: this.me.clientId, host: true, to: msg.from, ts: Date.now(), d: { state: this.hostState } });
      }
    }
    if (msg.t === 'ping') return; // keepalive only
    this._emit(msg);
  }
  close() {
    try { this.send(makeMessage('bye', null, this.me)); } catch (e) { /* closing anyway */ }
    this._timers.forEach(clearInterval);
    this._timers = [];
    window.removeEventListener('storage', this._onStorage);
    if (this.channel) this.channel.close();
    this.channel = null;
    super.close();
  }
}

export class WebSocketRelayTransport extends TransportAdapter {
  /** opts: { url, code, me } */
  constructor(opts) {
    super(opts);
    this.kind = 'relay';
    this.code = opts.code;
    this.me = opts.me;
    this.base = String(opts.url || '').replace(/\/+$/, '').replace(/^http/i, 'ws');
    this.ws = null;
    this.queue = [];
    this.helloSent = false; // relay drops anything a socket sends before its hello
    this.attempt = 0;
    this.closed = false;
    this._retry = null;
    this._ping = null;
    this._wake = () => this._onWake();
  }
  get url() { return `${this.base}/room/${encodeURIComponent(this.code)}`; }
  connect() {
    this.closed = false;
    document.addEventListener('visibilitychange', this._wake);
    window.addEventListener('online', this._wake);
    this._open();
    return this;
  }
  _open() {
    clearTimeout(this._retry);
    if (this.closed) return;
    this._setStatus(this.attempt ? 'reconnecting' : 'connecting', { attempt: this.attempt });
    let ws;
    try { ws = new WebSocket(this.url); } catch (e) { this._scheduleRetry(); return; }
    this.ws = ws;
    ws.onopen = () => {
      if (ws !== this.ws) return;
      this.attempt = 0;
      this.helloSent = false;
      // Queued messages wait for the hello (sendHello runs on the 'open' status) and are flushed right after it.
      this._setStatus('open', { resync: true });
      clearInterval(this._ping);
      this._ping = setInterval(() => this._raw(makeMessage('ping', null, this.me)), 20000);
    };
    ws.onmessage = (ev) => {
      let msg;
      try { msg = JSON.parse(ev.data); } catch (e) { return; }
      if (msg && msg.t === 'pong') return;
      this._emit(msg);
    };
    ws.onclose = () => { if (ws === this.ws) { this.helloSent = false; clearInterval(this._ping); this._scheduleRetry(); } };
    ws.onerror = () => { /* onclose follows */ };
  }
  _scheduleRetry() {
    if (this.closed) return;
    this.attempt += 1;
    const delay = Math.min(15000, 500 * 2 ** Math.min(this.attempt - 1, 5)) * (0.75 + Math.random() * 0.5);
    this._setStatus('reconnecting', { attempt: this.attempt, delay });
    clearTimeout(this._retry);
    this._retry = setTimeout(() => this._open(), delay);
  }
  _onWake() {
    if (document.visibilityState === 'hidden' || this.closed) return;
    if (!this.ws || this.ws.readyState > 1) { this.attempt = Math.max(1, this.attempt); this._open(); }
    else if (this.ws.readyState === 1) this._setStatus('open', { resync: true }); // app re-sends hello -> fresh snapshot
  }
  _raw(msg) {
    if (this.ws && this.ws.readyState === 1) { this.ws.send(JSON.stringify(msg)); return true; }
    return false;
  }
  send(msg) {
    if (!msg) return;
    const open = !!(this.ws && this.ws.readyState === 1);
    if (msg.t === 'hello') {
      if (this._raw(msg)) {
        this.helloSent = true;
        const q = this.queue.splice(0);
        q.forEach((m) => this._raw(m));
      }
      return;
    }
    if (open && this.helloSent) { this._raw(msg); return; }
    if (msg.t !== 'ping') {
      this.queue.push(msg);
      if (this.queue.length > 200) this.queue.shift();
    }
  }
  close() {
    this.closed = true;
    clearTimeout(this._retry);
    clearInterval(this._ping);
    document.removeEventListener('visibilitychange', this._wake);
    window.removeEventListener('online', this._wake);
    try { if (this.ws) { this._raw(makeMessage('bye', null, this.me)); this.ws.close(1000, 'leave'); } } catch (e) { /* ignore */ }
    this.ws = null;
    super.close();
  }
}

/** mode: 'auto' | 'local' | 'relay'. auto = relay when a relay URL is configured, else local. */
export function resolveTransportKind(mode, relayUrl) {
  if (mode === 'local') return 'local';
  if (mode === 'relay') return relayUrl ? 'relay' : 'local';
  return relayUrl ? 'relay' : 'local';
}

export function createTransport({ mode = 'auto', relayUrl = '', code, me, isHost = false, solo = false }) {
  if (solo) return new NullTransport({ me });
  const kind = resolveTransportKind(mode, relayUrl);
  if (kind === 'relay') return new WebSocketRelayTransport({ url: relayUrl, code, me });
  return new LocalBroadcastTransport({ code, me, isHost });
}
