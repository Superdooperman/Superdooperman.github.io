// WebSocket to a room, with keep-alive and automatic reconnection.
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ'; // no I, L or O
export const cleanCode = (x) => String(x || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 5);
export const validCode = (x) => new RegExp(`^[${LETTERS}]{5}$`).test(x);
export function newCode() {
  const b = crypto.getRandomValues(new Uint32Array(5));
  return [...b].map((n) => LETTERS[n % LETTERS.length]).join('');
}
export const ERRORS = {
  'no-room': 'No room has that code. Check it with your host.',
  'name-taken': 'Someone with that name is already in the room.',
  'name-needed': 'Enter a name first.',
  started: 'That game has already started. To rejoin, use the same name as before.',
  full: 'That room already has four players.',
  removed: 'The host removed you from the lobby.',
  replaced: 'This seat was opened on another device.',
  expired: 'This room has expired.',
  unreachable: "Can't reach the room server. Check your connection and try again.",
  'host-away': 'The host is offline. Play resumes when they return.',
  'roster-changed': 'Someone joined or left just then. Check the list and start again.',
};

export class Room {
  constructor({ url, code, name, token, create = false, onMessage, onStatus }) {
    Object.assign(this, { url, code, name, token, create, onMessage, onStatus, tries: 0, closed: false, joined: false });
    this.connect();
  }
  connect() {
    if (this.closed) return;
    clearTimeout(this.retry);
    let ws;
    try { ws = new WebSocket(`${this.url}/room/${this.code}`); } catch { return this.stop('unreachable'); }
    this.ws = ws;
    ws.onopen = () => {
      this.seen = Date.now();
      ws.send(JSON.stringify({ t: 'hello', name: this.name, token: this.token, create: this.create }));
      clearInterval(this.beat);
      this.beat = setInterval(() => {
        if (Date.now() - this.seen > 45000) { ws.close(); if (this.ws === ws) this.dropped(ws); } else if (ws.readyState === 1) ws.send('ping');
      }, 15000);
    };
    ws.onmessage = ({ data }) => {
      if (this.ws !== ws) return;
      this.seen = Date.now();
      if (data === 'pong') return;
      const m = JSON.parse(data);
      if (m.t === 'welcome') { this.token = m.token; this.joined = true; this.create = false; this.tries = 0; this.onStatus('online'); }
      if (m.t === 'error' && m.fatal) return this.stop(m.code);
      this.onMessage(m);
    };
    ws.onclose = (e) => {
      if (this.ws !== ws) return;
      if (e.code >= 4001 && e.code <= 4003) return this.stop(e.reason);
      this.dropped(ws);
    };
    ws.onerror = () => {};
  }
  dropped() {
    if (this.closed) return;
    clearInterval(this.beat);
    this.ws = null;
    if (!this.joined && this.tries >= 1) return this.stop('unreachable');
    this.onStatus('reconnecting');
    this.retry = setTimeout(() => this.connect(), Math.min(10000, 500 * 2 ** this.tries++));
  }
  /** Called when a phone wakes or the network returns. */
  wake() { if (!this.closed && !this.ws) { this.tries = 0; this.connect(); } }
  send(m) {
    if (this.ws?.readyState !== 1) return false;
    this.ws.send(JSON.stringify(m));
    return true;
  }
  stop(code) {
    if (this.closed) return;
    this.close();
    this.onStatus('stopped', code);
  }
  close() {
    this.closed = true;
    clearInterval(this.beat); clearTimeout(this.retry);
    const ws = this.ws;
    this.ws = null;
    try { ws?.close(1000); } catch { /* already closed */ }
  }
}
