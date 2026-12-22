/* EdgeTable private reference packs. © 2026 Superdooperman
 * Packs are the user's own JSON or Markdown notes, imported into IndexedDB on their device only.
 * JSON schema: { schemaVersion, name, entries: [{ id, title, tags, body }] }
 * Markdown: split into entries at "# " and "## " headings; pack name = file name. Pure functions. */

export const PACK_SCHEMA_VERSION = 1;
const MAX_ENTRIES = 5000;

function slug(s) {
  return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48) || 'entry';
}
export function baseName(filename) {
  const f = String(filename || 'pack').split(/[\\/]/).pop();
  return f.replace(/\.(json|md|markdown|txt)$/i, '') || 'pack';
}
function normTags(t) {
  if (Array.isArray(t)) return t.map((x) => String(x).trim()).filter(Boolean).slice(0, 30);
  if (typeof t === 'string') return t.split(/[,;]/).map((x) => x.trim()).filter(Boolean).slice(0, 30);
  return [];
}
function packId(name) { return `pack-${slug(name)}`; }

export function parseJsonPack(text, filename = 'pack.json') {
  let data;
  try { data = typeof text === 'string' ? JSON.parse(text) : text; } catch (e) { throw new Error('Pack is not valid JSON'); }
  if (!data || typeof data !== 'object' || !Array.isArray(data.entries)) throw new Error('Pack JSON needs an "entries" array');
  const name = String(data.name || baseName(filename)).slice(0, 120);
  const seen = new Set();
  const entries = data.entries.slice(0, MAX_ENTRIES).map((e, i) => {
    const title = String((e && e.title) || `Entry ${i + 1}`).slice(0, 200);
    let id = String((e && e.id) || slug(title));
    while (seen.has(id)) id = `${id}-${i}`;
    seen.add(id);
    return { id, title, tags: normTags(e && e.tags), body: String((e && e.body) || '').slice(0, 100000) };
  });
  return { id: packId(name), name, schemaVersion: Number(data.schemaVersion) || PACK_SCHEMA_VERSION, source: 'json', importedAt: Date.now(), entries };
}

export function parseMarkdownPack(text, filename = 'pack.md') {
  const name = baseName(filename);
  const lines = String(text || '').replace(/\r\n?/g, '\n').split('\n');
  const entries = [];
  let cur = null;
  let parentH1 = '';
  const seen = new Set();
  const push = () => {
    if (!cur) return;
    let body = cur.lines.join('\n').trim();
    // Optional first-line tags: "Tags: a, b"
    const m = body.match(/^tags\s*:\s*(.+)$/im);
    let tags = [...cur.tags];
    if (m && body.split('\n')[0].match(/^tags\s*:/i)) {
      tags = tags.concat(normTags(m[1]));
      body = body.split('\n').slice(1).join('\n').trim();
    }
    if (!cur.title && !body) return;
    let id = slug(cur.title || name);
    let n = 2;
    while (seen.has(id)) id = `${slug(cur.title || name)}-${n++}`;
    seen.add(id);
    entries.push({ id, title: cur.title || name, tags: [...new Set(tags)], body });
  };
  let inFence = false;
  for (const line of lines) {
    if (/^\s*```/.test(line)) inFence = !inFence;
    const h = !inFence && line.match(/^(#{1,2})\s+(.+?)\s*#*\s*$/);
    if (h) {
      push();
      const title = h[2].trim();
      if (h[1] === '#') parentH1 = title;
      cur = { title, tags: h[1] === '##' && parentH1 ? [parentH1] : [], lines: [] };
    } else {
      if (!cur) cur = { title: '', tags: [], lines: [] };
      cur.lines.push(line);
    }
    if (entries.length >= MAX_ENTRIES) break;
  }
  push();
  return { id: packId(name), name, schemaVersion: PACK_SCHEMA_VERSION, source: 'markdown', importedAt: Date.now(), entries };
}

export function parsePackFile(filename, text) {
  if (/\.json$/i.test(filename)) return parseJsonPack(text, filename);
  if (/\.(md|markdown|txt)$/i.test(filename)) return parseMarkdownPack(text, filename);
  const t = String(text || '').trim();
  if (t.startsWith('{')) return parseJsonPack(t, filename);
  return parseMarkdownPack(t, filename);
}

/** Search entries across packs. Title hits outrank tag hits, which outrank body hits. */
export function searchPacks(packs, query, limit = 60) {
  const q = String(query || '').toLowerCase().trim();
  const words = q.split(/\s+/).filter(Boolean);
  const out = [];
  for (const p of packs || []) {
    for (const e of p.entries || []) {
      if (!words.length) { out.push({ pack: p, entry: e, score: 0 }); continue; }
      const title = e.title.toLowerCase();
      const tags = (e.tags || []).join(' ').toLowerCase();
      const body = e.body.toLowerCase();
      let score = 0;
      let all = true;
      for (const w of words) {
        let s = 0;
        if (title.includes(w)) s += title.startsWith(w) ? 12 : 8;
        if (tags.includes(w)) s += 5;
        if (body.includes(w)) s += 1;
        if (!s) { all = false; break; }
        score += s;
      }
      if (all) out.push({ pack: p, entry: e, score });
    }
  }
  out.sort((a, b) => b.score - a.score || a.entry.title.localeCompare(b.entry.title));
  return out.slice(0, limit);
}

export function snippet(body, query, len = 160) {
  const b = String(body || '').replace(/\s+/g, ' ').trim();
  const w = String(query || '').toLowerCase().split(/\s+/).filter(Boolean)[0];
  if (!w) return b.slice(0, len) + (b.length > len ? '…' : '');
  const i = b.toLowerCase().indexOf(w);
  if (i < 0) return b.slice(0, len) + (b.length > len ? '…' : '');
  const start = Math.max(0, i - 50);
  return (start ? '…' : '') + b.slice(start, start + len) + (start + len < b.length ? '…' : '');
}
