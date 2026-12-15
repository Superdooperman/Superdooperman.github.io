// Persistent state (localStorage) + app clock + export/import. © 2026 Superdooperman
// ALL date logic in the app must go through now() so the debug fast-forward works everywhere.

const KEY = 'talksprint.v1';
const DAY = 86400000;
const listeners = new Set();

function defaults() {
  return {
    v: 1,
    createdAt: Date.now(),
    timeOffsetMs: 0,
    settings: {
      lang: null,
      onboarded: false,
      goal: 15,
      romanization: true,
      rate: 1,
      voice: 'auto',
      retention: 0.9,
      partner: null, // null = scenario default; "ko-03" built-in; "custom:<id>"
      roleplayBigPhoto: false, // role-play header: big edge-to-edge photo vs compact
    },
    fsrs: { maximum_interval: 36500, enable_fuzz: true, w: null },
    langs: {},
    customSpeakers: [],
  };
}

export function emptyProgress(startMs) {
  return {
    startDate: dayKey(startMs),
    cards: {},        // sentenceId -> ts-fsrs card JSON
    log: [],          // {id, rating, ts, elapsed, state, due}
    introduced: {},   // sentenceId -> ts introduced
    script: {},       // lessonId -> {done, best, ts}
    scenarios: {},    // scenarioId -> {passed, mistakes, ts, runs}
    pairs: {},        // contrast -> {n, correct}
    pairTrials: {},   // setId -> {n, correct}
    listening: {},    // listeningId -> {done, score, ts}
    shadow: {},       // sentenceId -> {n, last, rating}
    writing: { jamo: {}, cards: {}, log: [], blocks: {}, dictation: { n: 0, correct: 0, log: [] }, speed: [] }, // writing track (own FSRS namespace)
    days: {},         // YYYY-MM-DD -> {ms, steps:{}, reviews, newCount}
    minutesTotalMs: 0,
  };
}

let state = load();

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return defaults();
    return migrate(JSON.parse(raw));
  } catch (e) {
    return defaults();
  }
}

function migrate(s) {
  const d = defaults();
  if (!s || typeof s !== 'object') return d;
  const out = Object.assign(d, s);
  out.settings = Object.assign(defaults().settings, s.settings || {});
  out.fsrs = Object.assign(defaults().fsrs, s.fsrs || {});
  out.langs = s.langs && typeof s.langs === 'object' ? s.langs : {};
  for (const k of Object.keys(out.langs)) out.langs[k] = Object.assign(emptyProgress(Date.now()), out.langs[k]);
  out.customSpeakers = Array.isArray(s.customSpeakers) ? s.customSpeakers : [];
  out.timeOffsetMs = +s.timeOffsetMs || 0;
  return out;
}

let saveTimer = null;
export function save(immediate) {
  clearTimeout(saveTimer);
  const doSave = () => {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { console.warn('save failed', e); }
    listeners.forEach((fn) => { try { fn(state); } catch (e) { console.warn(e); } });
  };
  if (immediate) doSave(); else saveTimer = setTimeout(doSave, 60);
}
export function flush() { save(true); }
export function onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }

export function getState() { return state; }
export function settings() { return state.settings; }

export function now() { return Date.now() + (state.timeOffsetMs || 0); }
export function nowDate() { return new Date(now()); }
export function ffDays(n) { state.timeOffsetMs = (state.timeOffsetMs || 0) + n * DAY; save(true); return now(); }

export function dayKey(ms) {
  const d = new Date(ms == null ? now() : ms);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
export function daysBetween(aKey, bKey) {
  const a = new Date(aKey + 'T12:00:00'), b = new Date(bKey + 'T12:00:00');
  return Math.round((b - a) / DAY);
}
export function addDays(key, n) {
  const d = new Date(key + 'T12:00:00'); d.setDate(d.getDate() + n); return dayKey(d.getTime());
}

/** Progress for the active (or given) language. Created lazily. */
export function progress(lang) {
  const code = lang || state.settings.lang || 'ko';
  if (!state.langs[code]) state.langs[code] = emptyProgress(now());
  return state.langs[code];
}

export function today() {
  const p = progress();
  const k = dayKey();
  if (!p.days[k]) p.days[k] = { ms: 0, steps: {}, reviews: 0, newCount: 0 };
  return p.days[k];
}

export function markStep(id) { today().steps[id] = true; save(); }

export function addActiveMs(ms) {
  if (!state.settings.lang) return;
  const p = progress();
  today().ms += ms;
  p.minutesTotalMs = (p.minutesTotalMs || 0) + ms;
  save();
}

export function streak() {
  const p = progress();
  const active = (k) => { const d = p.days[k]; return d && (d.ms >= 60000 || d.reviews > 0 || Object.keys(d.steps || {}).length > 0); };
  let k = dayKey();
  let n = 0;
  if (!active(k)) k = addDays(k, -1);
  while (active(k)) { n++; k = addDays(k, -1); if (n > 3650) break; }
  return n;
}

export function setSetting(key, val) { state.settings[key] = val; save(); }

export function resetAll() {
  const keepLang = null;
  state = defaults();
  state.settings.lang = keepLang;
  save(true);
}

export function resetProgress(lang) {
  state.langs[lang || state.settings.lang || 'ko'] = emptyProgress(now());
  save(true);
}

// ---------- export / import ----------
export function exportJSON() {
  return JSON.stringify({ app: 'TalkSprint', format: 1, exportedAt: new Date(now()).toISOString(), state }, null, 1);
}

export function importJSON(text) {
  let data;
  try { data = JSON.parse(text); } catch (e) { throw new Error('That file is not valid JSON.'); }
  const s = data && data.app === 'TalkSprint' && data.state ? data.state : null;
  if (!s || typeof s !== 'object' || !s.settings) throw new Error('That file is not a TalkSprint progress export.');
  state = migrate(s);
  save(true);
  return state;
}

export function replaceState(s) { state = migrate(s); save(true); }

export function downloadText(filename, text, mime) {
  const blob = new Blob([text], { type: mime || 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; a.rel = 'noopener';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export const DAY_MS = DAY;
