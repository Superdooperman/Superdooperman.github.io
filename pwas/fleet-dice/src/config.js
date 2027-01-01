// The one place to set the online room server.
// After deploying server/, paste its address here, e.g. 'wss://fleet-dice-rooms.example.workers.dev'
export const WS_URL = 'wss://fleet-dice-rooms.mikeazzato.workers.dev';

// Testing override: ?ws=ws://localhost:8787 (limited to local addresses and workers.dev,
// so a shared link cannot quietly send players to somebody else's server).
export function wsUrl(loc = globalThis.location) {
  const local = /^(localhost|127\.0\.0\.1|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+)$/;
  const asked = loc && new URLSearchParams(loc.search).get('ws');
  if (asked) {
    try {
      const u = new URL(asked);
      if (/^wss?:$/.test(u.protocol) && (local.test(u.hostname) || u.hostname.endsWith('.workers.dev'))) return u.origin === 'null' ? `${u.protocol}//${u.host}` : u.origin;
    } catch { /* ignore a malformed override */ }
  }
  if (WS_URL) return WS_URL.replace(/\/+$/, '');
  return loc && local.test(loc.hostname) ? `ws://${loc.hostname}:8787` : '';
}
