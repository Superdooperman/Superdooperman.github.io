/* EdgeTable dice engine. © 2026 Superdooperman
 * Pure functions only: no DOM, no globals. Every roller takes an injectable rng (() => [0,1))
 * so tests can feed scripted or seeded sequences. Results carry an exact, human-readable
 * breakdown so the shared log can show every die (Honest Rolling Rule). */

export const POLYHEDRALS = [4, 6, 8, 10, 12, 20, 100];
const MAX_CHAIN = 25; // safety cap for exploding / fumble chains

/** Small fast seeded PRNG (mulberry32). */
export function seededRng(seed = 1) {
  let a = seed >>> 0;
  return function rng() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** rng that returns the die faces you list (for tests): scriptedRng(10, [10, 7]) yields 10 then 7 on a d10. */
export function scriptedRng(sides, faces) {
  let i = 0;
  return () => {
    const f = faces[i++ % faces.length];
    return (f - 1 + 0.5) / sides;
  };
}

/** Prefer crypto randomness in browsers; fall back to Math.random. */
export function defaultRng() {
  try {
    const c = globalThis.crypto;
    if (c && c.getRandomValues) {
      const b = new Uint32Array(1);
      c.getRandomValues(b);
      return b[0] / 4294967296;
    }
  } catch (e) { /* fall through */ }
  return Math.random();
}

export function rollDie(sides, rng = defaultRng) {
  const s = Math.max(1, Math.floor(Number(sides) || 0));
  const r = Math.min(Math.max(rng(), 0), 0.9999999999);
  return 1 + Math.floor(r * s);
}

const num = (v) => (Number.isFinite(Number(v)) ? Math.trunc(Number(v)) : 0);
const signed = (n) => (n < 0 ? `− ${Math.abs(n)}` : `+ ${n}`);

/**
 * Cyberpunk-2020-style check: 1d10 + STAT + Skill + mods (+ Luck spent).
 * Natural 10 = critical success: roll again and add, chaining on further 10s.
 * Natural 1 = fumble: roll again and subtract, chaining on further 1s.
 * parts: [{label, value}] lets the caller name STAT / Skill / mods in the breakdown.
 */
export function rollCheck({ stat = 0, skill = 0, mods = 0, luck = 0, parts = null, rng = defaultRng } = {}) {
  const first = rollDie(10, rng);
  const dice = [{ sides: 10, v: first, sign: 1, tag: first === 10 ? 'crit' : first === 1 ? 'fumble' : null }];
  let dieTotal = first;
  if (first === 10) {
    let last = 10;
    for (let n = 0; last === 10 && n < MAX_CHAIN; n++) {
      last = rollDie(10, rng);
      dice.push({ sides: 10, v: last, sign: 1, tag: 'explode' });
      dieTotal += last;
    }
  } else if (first === 1) {
    let last = 1;
    for (let n = 0; last === 1 && n < MAX_CHAIN; n++) {
      last = rollDie(10, rng);
      dice.push({ sides: 10, v: last, sign: -1, tag: 'fumble-sub' });
      dieTotal -= last;
    }
  }
  const p = parts || [
    { label: 'STAT', value: num(stat) },
    { label: 'Skill', value: num(skill) },
    { label: 'Mods', value: num(mods) },
  ];
  const cleanParts = p.map((x) => ({ label: String(x.label), value: num(x.value) }));
  const luckN = Math.max(0, num(luck));
  if (luckN) cleanParts.push({ label: 'Luck', value: luckN });
  const flat = cleanParts.reduce((s, x) => s + x.value, 0);
  const total = flat + dieTotal;
  return {
    kind: 'check',
    dice,
    natural: first,
    crit: first === 10,
    fumble: first === 1,
    dieTotal,
    parts: cleanParts,
    luck: luckN,
    total,
    breakdown: checkBreakdown(cleanParts, dice, total),
  };
}

export function diceString(dice) {
  return dice
    .map((d, i) => {
      const mark = d.tag === 'crit' ? '!' : d.tag === 'explode' ? '!' : d.tag === 'fumble' ? '✗' : '';
      if (i === 0) return `${d.v}${mark}`;
      return `${d.sign < 0 ? '−' : '+'}${d.v}${d.tag === 'explode' && d.v === 10 ? '!' : ''}${d.tag === 'fumble-sub' && d.v === 1 ? '✗' : ''}`;
    })
    .join('');
}

function checkBreakdown(parts, dice, total) {
  const shown = parts.filter((x, i) => x.value !== 0 || i === 0);
  const head = shown
    .map((x, i) => (i === 0 ? `${x.label} ${x.value}` : `${x.value < 0 ? '−' : '+'} ${x.label} ${Math.abs(x.value)}`))
    .join(' ');
  const d = `d10[${diceString(dice)}]`;
  return `${head ? head + ' + ' : ''}${d} = ${total}`;
}

/** Friday-night-firefight style hit location table (1d10). */
export const HIT_LOCATIONS = ['Head', 'Torso', 'Right Arm', 'Left Arm', 'Right Leg', 'Left Leg'];
export function hitLocation(n) {
  const v = num(n);
  if (v === 1) return 'Head';
  if (v >= 2 && v <= 4) return 'Torso';
  if (v === 5) return 'Right Arm';
  if (v === 6) return 'Left Arm';
  if (v === 7 || v === 8) return 'Right Leg';
  if (v === 9 || v === 10) return 'Left Leg';
  return null;
}
export function rollHitLocation(rng = defaultRng) {
  const v = rollDie(10, rng);
  const location = hitLocation(v);
  return { kind: 'hit', dice: [{ sides: 10, v, sign: 1, tag: null }], natural: v, location, total: v, breakdown: `d10[${v}] → ${location}` };
}

/**
 * Parse simple dice expressions: "2d6+3", "1d10", "d20", "3d6-1", "2d6+1d4+2", "d100", "4".
 * Returns {terms:[{count,sides,sign}], mod, text} or null when invalid.
 */
export function parseExpr(input) {
  if (input == null) return null;
  const s = String(input).toLowerCase().replace(/\s+/g, '').replace(/−/g, '-');
  if (!s || s.length > 64) return null;
  if (!/^[+-]?(\d*d\d+|\d+)([+-](\d*d\d+|\d+))*$/.test(s)) return null;
  const terms = [];
  let mod = 0;
  const re = /([+-]?)(\d*d\d+|\d+)/g;
  let m;
  while ((m = re.exec(s))) {
    const sign = m[1] === '-' ? -1 : 1;
    const tok = m[2];
    if (tok.includes('d')) {
      const [c, sd] = tok.split('d');
      const count = c === '' ? 1 : parseInt(c, 10);
      const sides = parseInt(sd, 10);
      if (!(count >= 1 && count <= 100 && sides >= 2 && sides <= 1000)) return null;
      terms.push({ count, sides, sign });
    } else {
      mod += sign * parseInt(tok, 10);
    }
  }
  if (!terms.length && mod === 0 && !/^\+?0$/.test(s)) return null;
  const text = [
    ...terms.map((t, i) => `${i === 0 ? (t.sign < 0 ? '-' : '') : t.sign < 0 ? '-' : '+'}${t.count}d${t.sides}`),
    mod ? `${mod < 0 ? '-' : terms.length ? '+' : ''}${Math.abs(mod)}` : '',
  ].join('');
  return { terms, mod, text: text || String(mod) };
}

export function rollExpr(input, rng = defaultRng) {
  const parsed = typeof input === 'string' ? parseExpr(input) : input;
  if (!parsed) return null;
  const dice = [];
  let total = parsed.mod;
  const groups = [];
  for (const t of parsed.terms) {
    const vals = [];
    for (let i = 0; i < t.count; i++) {
      const v = rollDie(t.sides, rng);
      vals.push(v);
      dice.push({ sides: t.sides, v, sign: t.sign, tag: v === t.sides ? 'max' : v === 1 ? 'min' : null });
      total += t.sign * v;
    }
    groups.push(`${t.sign < 0 ? '− ' : ''}${t.count}d${t.sides}[${vals.join(',')}]`);
  }
  const breakdown = `${groups.join(' + ').replace(/\+ − /g, '− ')}${parsed.mod ? ` ${signed(parsed.mod)}` : ''} = ${total}`;
  return { kind: 'expr', expr: parsed.text, dice, mod: parsed.mod, total, breakdown };
}

/** d20 with Normal / Advantage / Disadvantage (2d20 keep high / low). */
export function rollD20({ mode = 'normal', mod = 0, rng = defaultRng } = {}) {
  const a = rollDie(20, rng);
  const dice = [{ sides: 20, v: a, sign: 1, tag: null }];
  let kept = a;
  if (mode === 'adv' || mode === 'dis') {
    const b = rollDie(20, rng);
    dice.push({ sides: 20, v: b, sign: 1, tag: null });
    kept = mode === 'adv' ? Math.max(a, b) : Math.min(a, b);
    const keptIdx = dice.findIndex((d) => d.v === kept);
    dice.forEach((d, i) => (d.tag = i === keptIdx ? 'kept' : 'dropped'));
  }
  const m = num(mod);
  const total = kept + m;
  const label = mode === 'adv' ? 'adv' : mode === 'dis' ? 'dis' : '';
  const ds = dice.length > 1 ? `2d20${label === 'adv' ? 'kh' : 'kl'}[${dice.map((d) => d.v).join(',')}→${kept}]` : `d20[${a}]`;
  return {
    kind: 'd20',
    mode,
    dice,
    kept,
    nat20: kept === 20,
    nat1: kept === 1,
    crit: kept === 20,
    fumble: kept === 1,
    mod: m,
    total,
    breakdown: `${ds}${m ? ` ${signed(m)}` : ''} = ${total}`,
  };
}

/** Initiative: 1d10 + REF (+ mods such as a combat-awareness ability). No explosion. */
export function rollInitiative({ ref = 0, mods = 0, rng = defaultRng } = {}) {
  const v = rollDie(10, rng);
  const total = v + num(ref) + num(mods);
  return {
    kind: 'init',
    dice: [{ sides: 10, v, sign: 1, tag: null }],
    total,
    breakdown: `d10[${v}] + REF ${num(ref)}${num(mods) ? ` ${signed(num(mods))}` : ''} = ${total}`,
  };
}

/** Single polyhedral die roll (d4..d100). */
export function rollPoly(sides, rng = defaultRng) {
  const v = rollDie(sides, rng);
  return { kind: 'die', dice: [{ sides, v, sign: 1, tag: v === sides ? 'max' : v === 1 ? 'min' : null }], total: v, breakdown: `d${sides}[${v}] = ${v}`, crit: sides === 20 && v === 20, fumble: sides === 20 && v === 1 };
}
