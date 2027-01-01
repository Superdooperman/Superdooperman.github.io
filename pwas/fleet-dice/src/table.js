// A "table" owns the game for the UI. Same surface for one device, host and guest:
//   state, mySeats (null = every seat), act(seat, action), undo(), canUndo(), leave()
import * as E from './engine.js';
import { Room, newCode } from './net.js';

const KEEP = 80, SAVE = 12; // undo depth in memory / in storage
const seed = () => crypto.getRandomValues(new Int32Array(1))[0];
const read = (store, key) => { try { return JSON.parse(store.getItem(key)); } catch { return null; } };
const write = (store, key, value) => { try { store.setItem(key, JSON.stringify(value)); } catch { /* full or blocked: play on unsaved */ } };

export class LocalTable {
  static KEY = 'fleet.local';
  static saved(store = localStorage) { const x = read(store, LocalTable.KEY); return x?.state?.v === 1 ? x : null; }
  constructor({ names, saved, store = globalThis.localStorage, onChange = () => {}, onNotice = () => {} }) {
    Object.assign(this, { mode: 'local', store, onChange, onNotice, mySeats: null, status: 'online', key: LocalTable.KEY });
    this.state = saved?.state || (names ? E.newGame({ names, seed: seed() }) : null);
    this.history = saved?.history || []; // [seat that acted, state before it]
    this.version = saved?.version || 0;
    if (this.state) this.commit();
  }
  commit() {
    this.version++;
    write(this.store, this.key, { state: this.state, history: this.history.slice(-SAVE), version: this.version });
    this.onChange();
  }
  act(seat, action) {
    try {
      const next = E.apply(this.state, seat, action);
      this.history.push([seat, this.state]);
      if (this.history.length > KEEP) this.history.shift();
      this.state = next;
    } catch (e) { this.onNotice(e.message); return false; }
    this.commit();
    return true;
  }
  canUndo() { return this.history.length > 0; }
  undo() {
    if (!this.canUndo()) return false;
    this.state = this.history.pop()[1];
    this.commit();
    return true;
  }
  rematch() {
    this.history = [];
    this.state = E.newGame({ names: this.state.players.map((p) => p.name), seed: seed() });
    this.commit();
  }
  leave() { this.store.removeItem(this.key); }
}

/** Remembered seat, so reopening the app returns to the room. */
export const SEAT_KEY = 'fleet.seat';
export const savedSeat = (store = localStorage) => read(store, SEAT_KEY);

class OnlineMixin {
  static join(table, { url, code, name, token, create }) {
    Object.assign(table, { code, name, lobby: null, status: 'connecting', stopped: null });
    table.room = new Room({
      url, code, name, token, create,
      onMessage: (m) => table.receive(m),
      onStatus: (status, reason) => { table.status = status; table.stopped = reason || null; table.onChange(); },
    });
  }
  static remember(table, m) {
    write(table.store, SEAT_KEY, { code: table.code, name: table.name, token: m.token, host: table.mode === 'host' });
  }
}

export class HostTable extends LocalTable {
  constructor({ url, name, code, token, store, onChange, onNotice }) {
    super({ store, onChange, onNotice });
    Object.assign(this, { mode: 'host', mySeats: [0], key: 'fleet.host', url, retries: 0 });
    OnlineMixin.join(this, { url, code: code || newCode(), name, token, create: !code });
  }
  receive(m) {
    if (m.t === 'welcome') {
      OnlineMixin.remember(this, m);
      this.base = m.version;
      const mine = read(this.store, this.key);
      if (this.state || (mine?.code === this.code && mine.version >= m.version && mine.state)) {
        if (!this.state) Object.assign(this, { state: mine.state, history: mine.history, version: mine.version });
        if (this.version > m.version) this.publish(); // moves made while the line was down
        else if (this.version < m.version) this.adopt(m);
      } else if (m.snap) this.adopt(m);
    } else if (m.t === 'lobby') this.lobby = m;
    else if (m.t === 'act') {
      if (!this.state) return;
      let reason = m.n === this.state.acts[m.seat] ? '' : 'The table moved on. Try again.';
      if (!reason) {
        const notice = this.onNotice;
        this.onNotice = (text) => { reason = text; };
        this.act(m.seat, m.action);
        this.onNotice = notice;
      }
      if (reason) this.room.send({ t: 'reject', seat: m.seat, reason });
      return;
    } else if (m.t === 'undo') {
      if (m.version === this.version && this.history.at(-1)?.[0] === m.seat) this.undo();
      else this.room.send({ t: 'reject', seat: m.seat, reason: 'Only the latest move can be undone, by whoever made it.' });
      return;
    } else if (m.t === 'error') {
      if (m.code === 'stale') { this.version = Math.max(this.version, m.version); this.commit(); return; }
      if (m.code === 'roster-changed') { this.state = null; this.history = []; }
      this.onNotice(m.code);
    }
    this.onChange();
  }
  adopt(m) {
    this.state = { ...m.snap.state, rng: m.secret?.rng ?? seed() };
    this.history = [];
    this.version = m.version;
  }
  start() {
    this.history = [];
    this.state = E.newGame({ names: this.lobby.players.map((p) => p.name), seed: seed() });
    this.commit();
  }
  commit() {
    this.version++;
    write(this.store, this.key, { code: this.code, state: this.state, history: this.history.slice(-SAVE), version: this.version });
    this.publish();
    this.onChange();
  }
  publish() {
    this.room?.send({
      t: 'snapshot', version: this.version, secret: { rng: this.state.rng },
      snap: { state: E.publicState(this.state), undoBy: this.history.at(-1)?.[0] ?? null },
    });
  }
  kick(seat) { this.room.send({ t: 'kick', seat }); }
  leave() { this.room.close(); this.store.removeItem(this.key); this.store.removeItem(SEAT_KEY); }
}

export class GuestTable {
  constructor({ url, name, code, token, store = globalThis.localStorage, onChange = () => {}, onNotice = () => {} }) {
    Object.assign(this, { mode: 'guest', store, onChange, onNotice, mySeats: [], state: null, version: 0, undoBy: null });
    OnlineMixin.join(this, { url, code, name, token, create: false });
  }
  receive(m) {
    if (m.t === 'welcome') { this.mySeats = [m.seat]; OnlineMixin.remember(this, m); }
    if (m.t === 'lobby') { this.lobby = m; this.mySeats = [m.seat]; }
    if ((m.t === 'welcome' || m.t === 'snapshot') && m.snap && m.version >= this.version) {
      this.state = m.snap.state; this.undoBy = m.snap.undoBy; this.version = m.version;
    }
    if (m.t === 'rejected') this.onNotice(m.reason);
    if (m.t === 'error') this.onNotice(m.code);
    this.onChange();
  }
  act(seat, action) {
    if (!this.mySeats.includes(seat)) return false;
    const sent = this.room.send({ t: 'act', action, n: this.state.acts[seat] });
    if (!sent) this.onNotice('Reconnecting. Your move was not sent.');
    return sent;
  }
  canUndo() { return this.undoBy !== null && this.mySeats.includes(this.undoBy); }
  undo() { return this.canUndo() && this.room.send({ t: 'undo', version: this.version }); }
  leave() {
    if (!this.state) this.room.send({ t: 'leave' });
    this.room.close(); this.store.removeItem(SEAT_KEY);
  }
}
