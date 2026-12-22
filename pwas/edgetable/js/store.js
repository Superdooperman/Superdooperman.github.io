/* EdgeTable local-first storage (IndexedDB). © 2026 Superdooperman
 * DB "edgetable" with stores: kv, characters, packs, campaigns, maps (saved tile maps) and images
 * (custom map images as small data URLs). Version 2 only adds stores, so v1 data is kept as is.
 * Everything stays on this device. */

const DB_NAME = 'edgetable';
const DB_VERSION = 2;
let dbp = null;

function open() {
  if (dbp) return dbp;
  dbp = new Promise((resolve, reject) => {
    if (!('indexedDB' in globalThis)) { reject(new Error('IndexedDB unavailable')); return; }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
      if (!db.objectStoreNames.contains('characters')) db.createObjectStore('characters', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('packs')) db.createObjectStore('packs', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('campaigns')) db.createObjectStore('campaigns', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('maps')) db.createObjectStore('maps', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('images')) db.createObjectStore('images', { keyPath: 'id' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error('IndexedDB blocked by another tab'));
  });
  return dbp;
}

function tx(store, mode, fn) {
  return open().then((db) => new Promise((resolve, reject) => {
    const t = db.transaction(store, mode);
    const s = t.objectStore(store);
    let result;
    const r = fn(s);
    if (r && 'onsuccess' in r) r.onsuccess = () => { result = r.result; };
    t.oncomplete = () => resolve(result);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error || new Error('Transaction aborted'));
  }));
}

const clone = (v) => JSON.parse(JSON.stringify(v));

export const store = {
  ready: () => open().then(() => true).catch(() => false),
  kvGet: (key) => tx('kv', 'readonly', (s) => s.get(key)),
  kvSet: (key, value) => tx('kv', 'readwrite', (s) => s.put(clone(value), key)),
  kvDel: (key) => tx('kv', 'readwrite', (s) => s.delete(key)),
  allCharacters: () => tx('characters', 'readonly', (s) => s.getAll()).then((r) => r || []),
  putCharacter: (c) => tx('characters', 'readwrite', (s) => s.put(clone(c))),
  deleteCharacter: (id) => tx('characters', 'readwrite', (s) => s.delete(id)),
  allPacks: () => tx('packs', 'readonly', (s) => s.getAll()).then((r) => r || []),
  putPack: (p) => tx('packs', 'readwrite', (s) => s.put(clone(p))),
  deletePack: (id) => tx('packs', 'readwrite', (s) => s.delete(id)),
  getCampaign: (id) => tx('campaigns', 'readonly', (s) => s.get(id)),
  putCampaign: (c) => tx('campaigns', 'readwrite', (s) => s.put(clone(c))),
  allMaps: () => tx('maps', 'readonly', (s) => s.getAll()).then((r) => r || []),
  putMap: (m) => tx('maps', 'readwrite', (s) => s.put(clone(m))),
  deleteMap: (id) => tx('maps', 'readwrite', (s) => s.delete(id)),
  getImage: (id) => tx('images', 'readonly', (s) => s.get(id)),
  putImage: (im) => tx('images', 'readwrite', (s) => s.put(clone(im))),
};

/** Debounced writer: coalesces rapid edits (typing in the sheet) into one write. */
export function debounced(fn, ms = 300) {
  let t = null;
  let lastArgs = null;
  const run = () => { t = null; const a = lastArgs; lastArgs = null; return fn(...a); };
  const d = (...args) => { lastArgs = args; clearTimeout(t); t = setTimeout(run, ms); };
  d.flush = () => { if (t) { clearTimeout(t); run(); } };
  return d;
}
