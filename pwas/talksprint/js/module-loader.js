// Loads languages/index.json and a language module. Every file is optional: missing or broken
// files degrade to empty data so the app still runs while content is being generated.
// © 2026 Superdooperman

const DEFAULT_FILES = {
  script: 'script.json', sentences: 'sentences.json', phonology: 'phonology.json', grammar: 'grammar.json',
  register: 'register.json', scenarios: 'scenarios.json', listening: 'listening.json', speakers: 'speakers.json',
};

async function fetchJSON(url) {
  try {
    const r = await fetch(url, { cache: 'no-cache' });
    if (!r.ok) return null;
    return await r.json();
  } catch (e) {
    return null;
  }
}

export async function loadIndex() {
  const idx = await fetchJSON('languages/index.json');
  return idx && Array.isArray(idx.languages) ? idx.languages : [];
}

const arr = (x) => (Array.isArray(x) ? x : []);

export async function loadModule(entry) {
  const base = entry.path || ('languages/' + entry.code + '/');
  const meta = (await fetchJSON(base + 'module.json')) || null;
  // a module that declares its files gets exactly those (e.g. no script trainer / stroke data for Latin-script
  // languages); without a declaration fall back to the conventional names
  const declared = meta && meta.files && typeof meta.files === 'object' ? meta.files : null;
  const files = Object.assign({}, declared || DEFAULT_FILES);
  for (const k of Object.keys(files)) if (!files[k]) delete files[k];
  // optional stroke data for the writing track: declared file or the conventional name (404 = feature hidden)
  if (!declared) files.strokes = 'strokes.json';
  const OPTIONAL = new Set(['strokes']);
  const keys = Object.keys(files);
  const loaded = await Promise.all(keys.map((k) => fetchJSON(base + files[k])));
  const raw = {};
  const missing = [];
  keys.forEach((k, i) => { raw[k] = loaded[i]; if (loaded[i] == null && !OPTIONAL.has(k)) missing.push(files[k]); });
  if (!meta) missing.unshift('module.json');

  const m = {
    code: entry.code,
    entry,
    base,
    meta: meta || { lang: { name: entry.name, endonym: entry.endonym, bcp47: entry.code }, units: [], path: { days: 60, milestones: [] }, session: {}, tts: {} },
    missing,
    script: raw.script && Array.isArray(raw.script.lessons) ? raw.script : null,
    sentences: arr(raw.sentences).filter((s) => s && s.id && s.text),
    phonology: raw.phonology || { minimalSets: [], soundChangeRules: [], classLabels: {} },
    grammar: arr(raw.grammar),
    register: raw.register || { values: [] },
    scenarios: arr(raw.scenarios).filter((s) => s && s.id && s.nodes),
    listening: arr(raw.listening).filter((l) => l && l.id && Array.isArray(l.lines)),
    speakersDoc: raw.speakers || { expressions: [], speakers: [] },
    files,
    strokes: raw.strokes && raw.strokes.glyphs && typeof raw.strokes.glyphs === 'object' ? raw.strokes : null,
  };
  m.phonology.minimalSets = arr(m.phonology.minimalSets);
  m.phonology.soundChangeRules = arr(m.phonology.soundChangeRules);
  m.phonology.classLabels = m.phonology.classLabels || {};
  m.speakers = arr(m.speakersDoc.speakers);
  m.tts = Object.assign({ voices: [], fallbackLocale: (m.meta.lang && m.meta.lang.bcp47) || null, defaultVoice: null }, m.meta.tts || {});
  // icon for the script/primer step: Hangul uses 가; other modules a neutral glyph
  { const sc0 = (m.meta.scripts || [])[0]; m.scriptIcon = !sc0 || sc0.id === 'hangul' ? '가' : sc0.id === 'hanzi' ? '拼' : sc0.id === 'kana' ? 'あ' : 'Aa'; }
  m.session = Object.assign({ minutes: 18, reviewCap: 40, newPerDay: 8 }, m.meta.session || {});
  m.pathDef = Object.assign({ days: 60, milestones: [] }, m.meta.path || {});

  // units: from module.json, else derived from sentence/scenario unit ids
  let units = arr(m.meta.units);
  if (!units.length) {
    const ids = [];
    for (const s of m.sentences) if (s.unit && !ids.includes(s.unit)) ids.push(s.unit);
    units = ids.map((id) => ({ id, title: 'Unit ' + id.replace(/\D/g, ''), icon: '📘' }));
  }
  m.units = units;
  const unitIndex = {};
  units.forEach((u, i) => { unitIndex[u.id] = i; });
  m.unitIndex = unitIndex;

  // sentence order: unit order (vocab blocked by theme), then file order
  const order = new Map(m.sentences.map((s, i) => [s.id, i]));
  m.sentencesOrdered = m.sentences.slice().sort((a, b) => {
    const ua = unitIndex[a.unit] ?? 999, ub = unitIndex[b.unit] ?? 999;
    return ua - ub || order.get(a.id) - order.get(b.id);
  });
  m.sentenceById = new Map(m.sentences.map((s) => [s.id, s]));
  m.grammarById = new Map(m.grammar.map((g) => [g.id, g]));
  m.speakerById = new Map(m.speakers.map((s) => [s.id, s]));
  m.scenarioById = new Map(m.scenarios.map((s) => [s.id, s]));
  m.listeningById = new Map(m.listening.map((l) => [l.id, l]));
  m.scriptItemById = new Map(m.script ? arr(m.script.items).map((it) => [it.id, it]) : []);
  m.sentencesByUnit = {};
  for (const s of m.sentencesOrdered) (m.sentencesByUnit[s.unit] = m.sentencesByUnit[s.unit] || []).push(s);
  m.scenariosByUnit = {};
  for (const s of m.scenarios) (m.scenariosByUnit[s.unit] = m.scenariosByUnit[s.unit] || []).push(s);
  m.voiceLabel = (key) => { const v = m.tts.voices.find((x) => x.key === key); return v ? v.label : key; };
  m.url = (p) => (p ? (/^(https?:|data:|blob:)/.test(p) ? p : base + p) : null);
  m.counts = {
    sentences: m.sentences.length, scriptLessons: m.script ? m.script.lessons.length : 0,
    scriptItems: m.script ? arr(m.script.items).length : 0, minimalSets: m.phonology.minimalSets.length,
    soundChanges: m.phonology.soundChangeRules.length, grammar: m.grammar.length, scenarios: m.scenarios.length,
    listening: m.listening.length, speakers: m.speakers.length, units: units.length,
    strokeGlyphs: m.strokes ? Object.keys(m.strokes.glyphs).length : 0,
  };
  return m;
}

/** Every audio path referenced by the module (for "download all audio"). */
export function allAudioPaths(m) {
  const set = new Set();
  const add = (a) => {
    if (!a) return;
    if (typeof a === 'string') set.add(m.url(a));
    else if (typeof a === 'object') Object.values(a).forEach((v) => typeof v === 'string' && set.add(m.url(v)));
  };
  m.sentences.forEach((s) => add(s.audio));
  if (m.script) arr(m.script.items).forEach((it) => { add(it.audio); if (it.example) add(it.example.audio); });
  m.phonology.minimalSets.forEach((ms) => arr(ms.items).forEach((it) => add(it.audio)));
  m.scenarios.forEach((sc) => Object.values(sc.nodes || {}).forEach((n) => { if (n.say) add(n.say.audio); arr(n.choices).forEach((c) => add(c.audio)); }));
  m.listening.forEach((l) => l.lines.forEach((ln) => add(ln.audio)));
  return [...set];
}
