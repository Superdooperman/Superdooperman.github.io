/* EdgeTable rules profiles + character model. © 2026 Superdooperman
 * Only generic mechanical labels live here (stat abbreviations, wound-state names, hit
 * locations). No book text, tables, role or skill lists: players add their own skills, or a
 * private pack on the GM's device supplies reference material. Pure functions (no DOM). */

export const SCHEMA_VERSION = 1;
export const STATS = ['INT', 'REF', 'TECH', 'COOL', 'ATTR', 'LUCK', 'MA', 'BODY', 'EMP'];
export const LOCATIONS = ['Head', 'Torso', 'Right Arm', 'Left Arm', 'Right Leg', 'Left Leg'];
export const LOC_SHORT = { Head: 'H', Torso: 'T', 'Right Arm': 'RA', 'Left Arm': 'LA', 'Right Leg': 'RL', 'Left Leg': 'LL' };

export const RULESETS = {
  cp2020: { id: 'cp2020', label: 'Cyberpunk 2020', short: '2020', woundModel: 'boxes', die: 'd10' },
  red: { id: 'red', label: 'Cyberpunk RED', short: 'RED', woundModel: 'hp', die: 'd10' },
  d20: { id: 'd20', label: 'd20 mode', short: 'd20', woundModel: 'hp', die: 'd20' },
};
export const LETHALITY = {
  cinematic: { id: 'cinematic', label: 'Cinematic (forgiving)' },
  classic: { id: 'classic', label: 'Classic' },
};

/** 40-box wound track: Light, Serious, Critical, Mortal 0..6, four boxes each. */
export const WOUND_GROUPS = ['Light', 'Serious', 'Critical', 'Mortal 0', 'Mortal 1', 'Mortal 2', 'Mortal 3', 'Mortal 4', 'Mortal 5', 'Mortal 6'];
export const WOUND_BOXES = 40;

/**
 * Wound state for a number of marked boxes (0..40).
 * level: 0 none, 1 Light, 2 Serious, 3 Critical, 4..10 Mortal 0..6.
 * stunPenalty: how much the stun save target drops at this state (0 at Light, +1 per state).
 */
export function woundState(boxes) {
  const b = Math.max(0, Math.min(WOUND_BOXES, Math.trunc(Number(boxes) || 0)));
  if (b === 0) return { boxes: 0, level: 0, label: 'Uninjured', group: null, mortal: null, stunPenalty: 0, severity: 'ok' };
  const idx = Math.ceil(b / 4) - 1; // 0..9
  const label = WOUND_GROUPS[idx];
  const mortal = idx >= 3 ? idx - 3 : null;
  const severity = idx === 0 ? 'light' : idx === 1 ? 'serious' : idx === 2 ? 'critical' : 'mortal';
  return { boxes: b, level: idx + 1, label, group: idx, mortal, stunPenalty: idx, severity };
}

/** Save cues shown under the wound track. Text is original guidance, not book text. */
export function saveCue(char, lethality = 'cinematic') {
  const body = num(char && char.stats && char.stats.BODY);
  const ws = woundState(char && char.wounds);
  if (ws.level === 0) return { stun: null, death: null, note: 'No saves needed.' };
  const stunTarget = body - ws.stunPenalty;
  const stun = `Stun save: roll 1d10 ≤ ${stunTarget} (BODY ${body}${ws.stunPenalty ? ` − ${ws.stunPenalty}` : ''})`;
  let death = null;
  let note = '';
  if (ws.mortal !== null) {
    const dt = body - ws.mortal;
    death = `Death save: roll 1d10 ≤ ${dt} (BODY ${body}${ws.mortal ? ` − ${ws.mortal}` : ''})`;
    note = lethality === 'classic'
      ? 'Classic: stun save whenever hit, death save every turn while Mortal. No safety net.'
      : 'Cinematic: make the death save when it matters. Spend Luck to push it, or get out: a retreat, a deal or a medic can save this runner.';
  } else {
    note = lethality === 'classic' ? 'Classic: stun save each time you take damage.' : 'Cinematic: stun save on big hits. The GM may call for it less often.';
  }
  return { stun, death, note };
}

/** HP model (RED / d20). Seriously Wounded at half max (rounded up). */
export function hpState(hp, ruleset = 'red') {
  const max = Math.max(1, num(hp && hp.max) || 1);
  const cur = num(hp && hp.current);
  const threshold = Math.ceil(max / 2);
  let label = 'Healthy';
  let severity = 'ok';
  if (cur <= 0) { label = ruleset === 'd20' ? 'Down (0 HP)' : 'Mortally Wounded'; severity = 'mortal'; }
  else if (cur < threshold) { label = ruleset === 'd20' ? 'Bloodied' : 'Seriously Wounded'; severity = 'serious'; }
  else if (cur < max) { label = 'Hurt'; severity = 'light'; }
  return { current: cur, max, threshold, label, severity };
}

function num(v) { const n = Number(v); return Number.isFinite(n) ? Math.trunc(n) : 0; }

export function uid(prefix = 'id') {
  const r = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now().toString(36)}-${r}`;
}

export function blankCharacter(handle = '', opts = {}) {
  const stats = {};
  STATS.forEach((s) => (stats[s] = 5));
  const sp = {};
  LOCATIONS.forEach((l) => (sp[l] = 0));
  return {
    schemaVersion: SCHEMA_VERSION,
    id: opts.id || uid('char'),
    handle: String(handle || '').slice(0, 60),
    role: '',
    special: { name: '', level: 0 },
    stats,
    luck: { current: 5 },
    wounds: 0,
    btm: 0,
    sp,
    humanity: { current: null, max: null }, // null = derived from EMP x 10
    hp: { current: 40, max: 40 },
    skills: [],
    weapons: [],
    cyberware: '',
    gear: '',
    eb: 0,
    notes: '',
    isBot: !!opts.isBot,
    updatedAt: Date.now(),
  };
}

export function humanityMax(char) {
  const h = char && char.humanity;
  if (h && h.max != null && h.max !== '') return num(h.max);
  return num(char && char.stats && char.stats.EMP) * 10;
}
export function humanityCurrent(char) {
  const h = char && char.humanity;
  if (h && h.current != null && h.current !== '') return num(h.current);
  return humanityMax(char);
}
export function luckMax(char) { return num(char && char.stats && char.stats.LUCK); }

/** Repair / upgrade any character object (imports, old saves, network payloads). */
export function normalizeCharacter(input) {
  const base = blankCharacter('', { id: input && input.id });
  const c = input && typeof input === 'object' ? input : {};
  const out = { ...base, ...pick(c, ['handle', 'role', 'cyberware', 'gear', 'notes']) };
  out.id = typeof c.id === 'string' && c.id ? c.id.slice(0, 80) : base.id;
  ['handle', 'role', 'cyberware', 'gear', 'notes'].forEach((k) => (out[k] = String(out[k] ?? '').slice(0, k === 'handle' || k === 'role' ? 80 : 20000)));
  out.special = { name: String((c.special && c.special.name) || '').slice(0, 80), level: num(c.special && c.special.level) };
  out.stats = { ...base.stats };
  STATS.forEach((s) => { if (c.stats && c.stats[s] != null) out.stats[s] = num(c.stats[s]); });
  out.luck = { current: c.luck && c.luck.current != null ? num(c.luck.current) : out.stats.LUCK };
  out.wounds = Math.max(0, Math.min(WOUND_BOXES, num(c.wounds)));
  out.btm = num(c.btm);
  out.sp = { ...base.sp };
  LOCATIONS.forEach((l) => { if (c.sp && c.sp[l] != null) out.sp[l] = Math.max(0, num(c.sp[l])); });
  out.humanity = {
    current: c.humanity && c.humanity.current != null && c.humanity.current !== '' ? num(c.humanity.current) : null,
    max: c.humanity && c.humanity.max != null && c.humanity.max !== '' ? num(c.humanity.max) : null,
  };
  out.hp = { current: c.hp && c.hp.current != null ? num(c.hp.current) : base.hp.current, max: c.hp && c.hp.max != null ? Math.max(1, num(c.hp.max)) : base.hp.max };
  out.skills = Array.isArray(c.skills) ? c.skills.slice(0, 200).map((s) => ({
    id: (s && s.id) || uid('sk'), name: String((s && s.name) || '').slice(0, 60), stat: STATS.includes(s && s.stat) ? s.stat : 'REF', level: num(s && s.level),
  })) : [];
  out.weapons = Array.isArray(c.weapons) ? c.weapons.slice(0, 50).map((w) => ({
    id: (w && w.id) || uid('wp'), name: String((w && w.name) || '').slice(0, 60), skill: String((w && w.skill) || '').slice(0, 60),
    damage: String((w && w.damage) || '').slice(0, 30), ammo: Math.max(0, num(w && w.ammo)), ammoMax: Math.max(0, num(w && w.ammoMax)),
  })) : [];
  out.eb = num(c.eb);
  out.isBot = !!c.isBot;
  // optional map-mini look chosen in the Character Wizard
  if (c.mini && typeof c.mini === 'object' && typeof c.mini.icon === 'string') {
    out.mini = { icon: c.mini.icon.slice(0, 20), color: /^#[0-9a-f]{6}$/i.test(String(c.mini.color || '')) ? String(c.mini.color).toLowerCase() : '#18f0ff' };
  }
  out.schemaVersion = SCHEMA_VERSION;
  out.updatedAt = num(c.updatedAt) || Date.now();
  return out;
}
function pick(o, keys) { const r = {}; keys.forEach((k) => { if (o[k] != null) r[k] = o[k]; }); return r; }

/** Compact public summary for the GM glance + session summary. */
export function sheetSummary(char, ruleset = 'cp2020') {
  const c = normalizeCharacter(char);
  const ws = woundState(c.wounds);
  const model = (RULESETS[ruleset] || RULESETS.cp2020).woundModel;
  const hs = hpState(c.hp, ruleset);
  return {
    id: c.id,
    handle: c.handle || 'Unnamed',
    role: c.role,
    special: c.special.name ? `${c.special.name} ${c.special.level}` : '',
    ruleset,
    woundModel: model,
    wounds: ws.boxes,
    woundLabel: ws.label,
    woundSeverity: ws.severity,
    hp: { current: hs.current, max: hs.max, threshold: hs.threshold },
    hpLabel: hs.label,
    hpSeverity: hs.severity,
    sp: { ...c.sp },
    luck: c.luck.current,
    luckMax: luckMax(c),
    humanity: humanityCurrent(c),
    humanityMax: humanityMax(c),
    btm: c.btm,
    stats: { ...c.stats },
    isBot: c.isBot,
  };
}

export function stateText(sum) {
  if (!sum) return '';
  if (sum.woundModel === 'hp') return `${sum.hp.current}/${sum.hp.max} HP (${sum.hpLabel})`;
  return `${sum.woundLabel} (${sum.wounds}/40)`;
}
export function spText(sp) {
  return LOCATIONS.map((l) => `${LOC_SHORT[l]}${(sp && sp[l]) || 0}`).join(' ');
}
