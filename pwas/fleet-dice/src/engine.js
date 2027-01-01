// Pure game engine: JSON state in, JSON state out. No DOM, clock or Math.random.
// Every player choice goes through legal(); apply() refuses anything not in that list.
import * as R from './rules.js';

// Log entries never change once written, so they are shared rather than copied.
const clone = ({ log: entries, ...rest }) => ({ ...JSON.parse(JSON.stringify(rest)), log: entries.slice() });
export const same = (a, b) => {
  const ka = Object.keys(a), kb = Object.keys(b);
  return ka.length === kb.length && ka.every((k) => a[k] === b[k]);
};

/* ---------- randomness (seeded, so undo cannot be used to fish for better dice) ---------- */
function rand(s) {
  s.rng = (s.rng + 0x6d2b79f5) | 0;
  let t = Math.imul(s.rng ^ (s.rng >>> 15), 1 | s.rng);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const pickOne = (s, list) => list[Math.floor(rand(s) * list.length)];
const rollFace = (s, kind) => pickOne(s, kind === 'boat' ? R.BOAT_DIE : R.TOWN_DIE);

/* ---------- state ---------- */
export function newPlayer(name) {
  return {
    name,
    sec: Object.fromEntries(R.SECTIONS.map((k) => [k, { f: 0, s: 0 }])), // filled from top, struck from bottom
    lic: { shrimp: 0, cod: 0, lobster: 0, swordfish: 0, oyster: 0, crab: 0 },
    boats: Object.fromEntries(R.BOAT_TYPES.map((k) => [k, []])), // fish aboard each launched boat
    done: {}, hex: [], salvage: 0, bonus: null,
    coins: 0, struck: [], // coins = last coin box reached; struck = stars lost to the solo Captain
  };
}

export function newGame({ names, seed }) {
  if (!Array.isArray(names) || names.length < 1 || names.length > 4) throw new Error('Fleet plays 1 to 4');
  const s = {
    v: 1, rng: seed | 0, solo: names.length === 1, rounds: R.roundsFor(names.length),
    players: names.map(newPlayer), round: 1, phase: 'setup', step: 'start', first: 0, turn: 0,
    dice: [], q: names.map(() => [{ k: 'start' }]), tokens: { sea: 'shrimp', harbor: 'crab', wharf: 'casino' },
    acts: names.map(() => 0), log: [], logId: 0,
  };
  if (!s.solo) s.first = Math.floor(rand(s) * names.length);
  log(s, -1, 'info', s.solo ? 'Solo voyage: 8 rounds against Captain Ruth.' : `${names[s.first]} takes the first-player marker.`);
  return s;
}

export const publicState = (s) => { const { rng, ...rest } = s; return rest; };

function log(s, p, k, m, hot) {
  s.log.push({ id: ++s.logId, r: s.round, p, k, m, ...(hot ? { hot: 1 } : {}) });
}
const who = (s, p) => s.players[p].name;

/* ---------- queries ---------- */
export const open = (pl, sec) => R.TRACKS[sec].length - pl.sec[sec].f - pl.sec[sec].s;
export const openSections = (pl, list = R.SECTIONS) => list.filter((k) => open(pl, k) > 0);
export const capacity = (pl, type) => (type === 'oyster' ? R.OYSTER_CAP[pl.lic.oyster] : R.BOATS[type].cap);
export const fishTotal = (pl) => R.BOAT_TYPES.reduce((n, t) => n + pl.boats[t].reduce((a, b) => a + b, 0), 0);
export const fullBoats = (pl) => R.BOAT_TYPES.reduce((n, t) => {
  const cap = capacity(pl, t);
  return n + (cap ? pl.boats[t].filter((f) => f >= cap).length : 0);
}, 0);
export const coinsHeld = (pl) => pl.coins - pl.struck.filter((x) => x <= pl.coins).length;
export function incomeFor(pl) {
  const lobster = pl.lic.lobster, canning = pl.done.canning ? fullBoats(pl) : 0, raw = 1 + lobster + canning;
  return { base: 1, lobster, canning, raw, total: Math.min(R.INCOME_CAP, raw), capped: raw > R.INCOME_CAP };
}
export function marketFor(pl) {
  const base = R.marketCoins(fishTotal(pl)), smoke = pl.done.smokehouse ? 2 : 0;
  return { base, smoke, total: base + smoke };
}
export const dieCoins = (pl) => (pl.done.bait ? 2 : 1);

export function order(s) {
  if (s.solo) return s.round % 2 ? [0, 'ruth'] : ['ruth', 0];
  return s.players.map((_, i) => (s.first + i) % s.players.length);
}
const roller = (s) => (s.solo ? 0 : s.first);

/** Seats that may act right now, in turn order. */
export function pending(s) {
  if (s.phase === 'end') return [];
  const waiting = order(s).filter((p) => p !== 'ruth' && s.q[p].length);
  if (waiting.length) return waiting;
  if (s.step === 'roll') return [roller(s)];
  if (s.step === 'draft') return [order(s)[s.turn]];
  return [];
}
export const decision = (s, p) => s.q[p]?.[0] || null;

export function legal(s, p) {
  if (!pending(s).includes(p)) return [];
  const pl = s.players[p], d = decision(s, p);
  if (!d) {
    if (s.step === 'roll') return [{ t: 'roll' }];
    return s.dice.flatMap((x, i) => (x.by === null ? [{ t: 'pick', die: i }] : []));
  }
  switch (d.k) {
    case 'start': return [{ t: 'start' }];
    case 'die': return dieOptions(s, pl, d);
    case 'star': return [...openSections(pl).map((sec) => ({ t: 'star', sec })), { t: 'skip' }];
    case 'lorb': return [{ t: 'lorb', pick: 'L' }, { t: 'lorb', pick: 'B' }];
    case 'bonus': return bonusesLeft(s).map((bonus) => ({ t: 'bonus', bonus }));
    case 'oyster': return [{ t: 'oyster', pick: 'fish' }, { t: 'oyster', pick: 'coin' }];
    default: return [];
  }
}
const bonusesLeft = (s) => Object.keys(R.CRAB_BONUS).filter((b) => !s.players.some((x) => x.bonus === b));

function dieOptions(s, pl, d) {
  const { kind, face } = s.dice[d.i], out = [], use = (as, sec) => out.push(sec ? { t: 'use', as, sec } : { t: 'use', as });
  if (face === 'harbor') openSections(pl, R.HARBOR).forEach((x) => use('sec', x));
  else if (face === 'wharf') openSections(pl, R.WHARF).forEach((x) => use('sec', x));
  else if (face === 'market') use('market');
  else if (face === 'coins') use('coins');
  else if (face === 'shrimp' && d.src === 'chosen' && pl.lic.shrimp) {
    openSections(pl, R.SPECIES).forEach((x) => use('sec', x));
    use('coins');
  } else if (open(pl, face)) use('sec', face);
  if (kind === 'boat' && face !== 'coins' && pl.done.buffet && !pl.hex.includes(face)) use('hex', face);
  if (pl.done.salvage && pl.salvage < R.SALVAGE_USES && openSections(pl).length) use('star');
  use('coin');
  if (d.src === 'chosen' && pl.done.casino && !d.rerolled) out.push({ t: 'reroll' });
  return out;
}

/* ---------- queue: immediate choices first, then stars ---------- */
const NOW = ['lorb', 'bonus', 'oyster'];
function queue(s, p, item) {
  const q = s.q[p], first = item.k === 'star' ? [...NOW, 'star'] : NOW;
  let i = 0;
  while (i < q.length && first.includes(q[i].k)) i++;
  q.splice(i, 0, item);
}

/* ---------- effects ---------- */
function gain(s, p, n, why, hot) {
  const pl = s.players[p], stars = [];
  let got = 0;
  while (got < n) {
    let next = pl.coins + 1;
    while (pl.struck.includes(next)) next++;
    if (next > R.COIN_MAX) break;
    pl.coins = next; got++;
    if (R.STARS.includes(next)) stars.push(next);
  }
  log(s, p, 'coin', `+${got} coin${got === 1 ? '' : 's'}: ${why}.${got < n ? ' The coin track is full.' : ''}`, hot);
  for (const at of stars) star(s, p, `coin ${at}`);
}
function star(s, p, why) {
  queue(s, p, { k: 'star', why });
  log(s, p, 'star', `Star action unlocked (${why}).`, true);
}
function launch(s, p, type) {
  const pl = s.players[p];
  if (pl.boats[type].length >= R.BOATS[type].n) return;
  pl.boats[type].push(0);
  log(s, p, 'boat', `Launched ${type === 'inuit' ? 'an Inuit canoe' : type === 'barge' ? 'the Barge' : `${NAMES(type)} ${type === 'research' ? '' : 'boat '}${pl.boats[type].length}`}.`);
  if (pl.lic.cod) gain(s, p, pl.lic.cod, 'Cod license, boat launched');
}
const NAMES = (k) => R.NAMES[k];
function license(s, p, type) {
  const pl = s.players[p];
  pl.lic[type]++;
  if (type === 'crab') {
    log(s, p, 'license', 'King Crab license: claim one scoring bonus.', true);
    queue(s, p, { k: 'bonus' });
    return;
  }
  log(s, p, 'license', `${NAMES(type)} license ${pl.lic[type]} active.`, true);
  if (pl.lic[type] === 2) gain(s, p, R.SECOND_LICENSE_COINS, `second ${NAMES(type)} license`);
}
function fill(s, p, sec) {
  const pl = s.players[p];
  if (!open(pl, sec)) return false;
  const code = R.TRACKS[sec][pl.sec[sec].f++];
  log(s, p, 'box', `Filled ${NAMES(sec)} box ${pl.sec[sec].f}.`);
  if (code === 'L') license(s, p, sec);
  else if (code === 'B') launch(s, p, sec);
  else if (code === 'F') { log(s, p, 'fish', "Captain's Club: personal fishing trip (no Swordfish bonus).", true); goFishing(s, p, true); }
  else if (code === '?') {
    const canL = pl.lic[sec] < 3, canB = pl.boats[sec].length < R.BOATS[sec].n;
    if (canL && canB) queue(s, p, { k: 'lorb', sec });
    else if (canL) license(s, p, sec);
    else if (canB) launch(s, p, sec);
  }
  if (R.WHARF.includes(sec) && !open(pl, sec)) {
    pl.done[sec] = true;
    log(s, p, 'build', `${NAMES(sec)} finished!${BUILT[sec] ? ` ${BUILT[sec]}` : ''}`, true);
  }
  return true;
}
const BUILT = {
  casino: 'You may now reroll each die you choose.',
  salvage: 'Three times this game, a die can be a star action.',
  bait: 'Any die can now be 2 coins.',
  canning: 'Income: +1 coin per full boat.',
  smokehouse: 'Market pays 2 extra coins.',
  buffet: 'Boat dice can now fill species hexes.',
};

export function goFishing(s, p, personal = false) {
  const pl = s.players[p], before = fishTotal(pl);
  if (pl.boats.barge.length) {
    const n = Math.min(fullBoats(pl), R.BOATS.barge.cap - pl.boats.barge[0]);
    if (n > 0) { pl.boats.barge[0] += n; log(s, p, 'fish', `Barge: +${n} fish for full boats.`, true); }
  }
  let coins = 0;
  for (const type of R.BOAT_TYPES) {
    if (type === 'barge' || type === 'research') continue;
    const cap = capacity(pl, type);
    pl.boats[type].forEach((f, b) => {
      if (f >= cap) return;
      pl.boats[type][b]++;
      if (type !== 'oyster') return;
      if (f + 1 < cap) queue(s, p, { k: 'oyster', b });
      else coins++; // one space left: fish + coin beats a lone fish
    });
  }
  const caught = fishTotal(pl) - before;
  log(s, p, 'fish', caught ? `Caught ${caught} fish.` : 'Caught nothing this time.');
  if (coins) gain(s, p, coins, 'Oyster license, nearly full boat');
  if (!personal && pl.lic.swordfish) {
    if (pl.lic.swordfish === 2) gain(s, p, 1, 'Swordfish license after fishing');
    for (let i = 0; i < (pl.lic.swordfish === 3 ? 2 : 1); i++) star(s, p, 'Swordfish license after fishing');
  }
}

/* ---------- applying a choice ---------- */
export function apply(state, p, action) {
  if (!action || typeof action !== 'object' || !legal(state, p).some((a) => same(a, action))) throw new Error('That move is not legal right now');
  const s = clone(state), pl = s.players[p], d = decision(s, p), a = action;
  s.acts[p]++;
  switch (a.t) {
    case 'start': {
      s.q[p].shift();
      let face = rollFace(s, 'boat');
      while (face === 'coins') { log(s, p, 'dice', 'Starting roll: 3 Coins, so roll again.'); face = rollFace(s, 'boat'); }
      pl.start = face;
      log(s, p, 'dice', `Starting roll: ${NAMES(face)}.`, true);
      for (let i = 0; i < 3; i++) fill(s, p, face);
      break;
    }
    case 'roll': {
      const pool = (s.phase === 'boat' ? R.boatPool : R.townPool)(s.players.length);
      s.dice = pool.map((kind) => ({ kind, face: rollFace(s, kind), by: null }));
      s.step = 'draft'; s.turn = 0;
      log(s, p, 'dice', `Rolled ${s.dice.map((x) => NAMES(x.face)).join(', ')}.`);
      break;
    }
    case 'pick':
      s.dice[a.die].by = p;
      s.q[p].push({ k: 'die', src: 'chosen', i: a.die });
      log(s, p, 'dice', `Chose ${NAMES(s.dice[a.die].face)}.`);
      if (pl.done.casino) log(s, p, 'info', 'Casino available: you may reroll the chosen die.', true);
      break;
    case 'reroll': {
      const x = s.dice[d.i], was = x.face;
      d.rerolled = true;
      x.face = rollFace(s, x.kind);
      x.re = 1;
      log(s, p, 'dice', `Casino reroll: ${NAMES(was)} became ${NAMES(x.face)}.`);
      break;
    }
    case 'use': useDie(s, p, d, a); break;
    case 'star': s.q[p].shift(); log(s, p, 'star', `Star action: ${NAMES(a.sec)}.`); fill(s, p, a.sec); break;
    case 'skip': s.q[p].shift(); log(s, p, 'star', 'Skipped a star action.'); break;
    case 'lorb': s.q[p].shift(); (a.pick === 'L' ? license : launch)(s, p, d.sec); break;
    case 'bonus': s.q[p].shift(); pl.bonus = a.bonus; log(s, p, 'license', `Claimed King Crab bonus: ${R.CRAB_BONUS[a.bonus]}.`); break;
    case 'oyster':
      s.q[p].shift();
      if (a.pick === 'fish') { pl.boats.oyster[d.b]++; log(s, p, 'fish', `Oyster boat ${d.b + 1}: second fish.`); }
      else gain(s, p, 1, `Oyster boat ${d.b + 1}, instead of a second fish`);
      break;
  }
  advance(s);
  return s;
}

function useDie(s, p, d, a) {
  const pl = s.players[p], { face } = s.dice[d.i];
  s.q[p].shift();
  if (a.as === 'coin') return gain(s, p, dieCoins(pl), pl.done.bait ? 'die used at the Bait Shop' : 'die used as a coin');
  if (a.as === 'star') { pl.salvage++; return star(s, p, `Salvage Yard, use ${pl.salvage} of ${R.SALVAGE_USES}`); }
  if (a.as === 'hex') { pl.hex.push(a.sec); return log(s, p, 'build', `Seafood Buffet: ${NAMES(a.sec)} hex filled (${pl.hex.length} of 5).`); }
  if (a.as === 'market') {
    const m = marketFor(pl);
    return gain(s, p, m.total, `Market with ${fishTotal(pl)} fish${m.smoke ? ', Smokehouse +2 included' : ''}`);
  }
  const shrimp = face === 'shrimp' && d.src === 'chosen' ? pl.lic.shrimp : 0;
  for (let i = 0; i < (shrimp === 3 ? 2 : 1); i++) {
    if (a.as === 'coins') gain(s, p, 3, '3 Coins');
    else fill(s, p, a.sec);
  }
  if (shrimp >= 2) star(s, p, 'Shrimp license');
}

/* ---------- round flow ---------- */
function advance(s) {
  for (;;) {
    s.q.forEach((q, p) => {
      while (q[0]?.k === 'star' && !openSections(s.players[p]).length) { q.shift(); log(s, p, 'star', 'Star action lost: the sheet is full.'); }
    });
    if (s.phase === 'end' || s.step === 'roll' || s.q.some((q) => q.length)) return;
    if (s.phase === 'setup') { startPhase(s, 'boat'); continue; }
    if (s.step === 'draft') {
      const ord = order(s);
      const last = ord[s.turn];
      if (last !== 'ruth' && !s.dice.some((x) => x.by === last)) return; // still choosing
      if (last === 'ruth' && !s.dice.some((x) => x.by === 'ruth')) ruthDraft(s);
      if (++s.turn < ord.length) continue;
      startShared(s);
      continue;
    }
    if (s.step === 'shared') {
      if (s.solo && s.round % 2) ruthUse(s, s.dice.find((x) => x.by === 'all'), 1);
      if (s.phase === 'boat') startPhase(s, 'income');
      else endRound(s);
      continue;
    }
    if (s.phase === 'income') { startPhase(s, s.round % 2 ? 'town' : 'fishing'); continue; }
    if (s.phase === 'fishing') { startPhase(s, 'town'); continue; }
    return;
  }
}
function startShared(s) {
  const i = s.dice.findIndex((x) => x.by === null);
  s.dice[i].by = 'all';
  s.step = 'shared';
  log(s, -1, 'dice', `Everyone uses the last die: ${NAMES(s.dice[i].face)}.`, true);
  if (s.solo && s.round % 2 === 0) ruthUse(s, s.dice[i], 1);
  s.q.forEach((q) => q.push({ k: 'die', src: 'shared', i }));
}
function startPhase(s, phase) {
  s.phase = phase;
  s.turn = 0;
  if (phase === 'boat' || phase === 'town') {
    s.step = 'roll'; s.dice = [];
    log(s, -1, 'phase', `Round ${s.round}: ${phase === 'boat' ? 'Boat' : 'Town'} Phase.`);
    return;
  }
  s.step = 'resolve';
  for (const p of order(s)) {
    if (p === 'ruth') continue;
    if (phase === 'fishing') { goFishing(s, p); continue; }
    const inc = incomeFor(s.players[p]);
    const parts = ['1 base', inc.lobster && `${inc.lobster} Lobster`, inc.canning && `${inc.canning} Canning`].filter(Boolean).join(' + ');
    if (inc.capped) log(s, p, 'info', `Income capped at 10 coins (would be ${inc.raw}).`, true);
    gain(s, p, inc.total, `income (${parts})`, true);
  }
}
function endRound(s) {
  if (s.solo) moveTokens(s);
  if (s.round >= s.rounds) {
    s.phase = 'end'; s.step = 'end'; s.dice = [];
    log(s, -1, 'info', 'The voyage is over. Final scores are in.');
    return;
  }
  s.round++;
  if (!s.solo) { s.first = (s.first + 1) % s.players.length; log(s, -1, 'info', `First-player marker passes to ${who(s, s.first)}.`); }
  startPhase(s, 'boat');
}

/* ---------- Captain Ruth (solo) ---------- */
const LOOPS = { sea: R.SPECIES, harbor: R.HARBOR, wharf: R.WHARF };
function nextOpen(s, loop, from, skipSelf) {
  const list = LOOPS[loop], at = list.indexOf(from);
  for (let i = skipSelf ? 1 : 0; i < list.length + (skipSelf ? 1 : 0); i++) {
    const k = list[(at + i) % list.length];
    if (open(s.players[0], k)) return k;
  }
  return null;
}
function moveTokens(s) {
  for (const loop of Object.keys(LOOPS)) s.tokens[loop] = nextOpen(s, loop, s.tokens[loop], true) || s.tokens[loop];
  log(s, -1, 'ruth', `Captain Ruth moves to ${Object.values(s.tokens).map(NAMES).join(', ')}.`);
}
function strike(s, sec, n) {
  if (!sec) return;
  const k = Math.min(n, open(s.players[0], sec));
  s.players[0].sec[sec].s += k;
  if (k) log(s, -1, 'ruth', `Captain Ruth strikes ${k} ${NAMES(sec)} box${k > 1 ? 'es' : ''}.`, true);
}
export function ruthChoice(s) {
  const pl = s.players[0], free = s.dice.map((x, i) => ({ ...x, i })).filter((x) => x.by === null);
  const at = R.SPECIES.indexOf(s.tokens.sea);
  const seaRank = (x) => {
    if (x.face === 'coins') return nextOpen(s, 'sea', s.tokens.sea) ? 10 : Infinity;
    return open(pl, x.face) ? (R.SPECIES.indexOf(x.face) - at + 5) % 5 : Infinity;
  };
  const rank = (x) => {
    if (x.kind === 'boat') return (s.phase === 'town' ? 200 : 0) + seaRank(x);
    if (x.face === 'harbor') return nextOpen(s, 'harbor', s.tokens.harbor) ? 0 : Infinity;
    if (x.face === 'wharf') return nextOpen(s, 'wharf', s.tokens.wharf) ? 100 : Infinity;
    return 300;
  };
  return free.reduce((best, x) => (rank(x) < rank(best) ? x : best)).i;
}
function ruthDraft(s) {
  const x = s.dice[ruthChoice(s)];
  x.by = 'ruth';
  log(s, -1, 'ruth', `Captain Ruth takes ${NAMES(x.face)}.`);
  ruthUse(s, x, 2);
}
function ruthUse(s, x, n) {
  const pl = s.players[0];
  if (x.face === 'market') {
    const at = R.STARS.find((c) => c > pl.coins && !pl.struck.includes(c));
    if (at) { pl.struck.push(at); log(s, -1, 'ruth', `Captain Ruth strikes the star at coin ${at}.`, true); }
  } else if (x.face === 'coins') strike(s, nextOpen(s, 'sea', s.tokens.sea), 1);
  else if (x.face === 'harbor' || x.face === 'wharf') strike(s, nextOpen(s, x.face, s.tokens[x.face]), n);
  else strike(s, x.face, n);
}

/* ---------- scoring ---------- */
export function score(pl) {
  const fish = fishTotal(pl);
  const vp = (types) => types.reduce((n, t) => n + pl.boats[t].length * R.BOATS[t].vp, 0);
  const seaBoats = vp(R.SPECIES), harborBoats = vp(['crab', 'research', 'barge', 'inuit']);
  const licenses = R.SPECIES.reduce((n, t) => n + (pl.lic[t] === 3 ? R.LICENSE3_VP[t] : 0), 0) + (pl.lic.crab ? R.CRAB_LICENSE_VP : 0);
  const buildings = Object.keys(R.BUILDING_VP).reduce((n, b) => n + (pl.done[b] ? R.BUILDING_VP[b] : 0), 0)
    + pl.sec.bank.f * R.BANK_BOX_VP + R.BUFFET_VP[pl.hex.length];
  const raw = {
    building: 2 * Object.keys(pl.done).length,
    fish: Math.floor(fish / 6),
    license: Object.values(pl.lic).reduce((a, b) => a + b, 0),
    coins: Math.floor(coinsHeld(pl) / 10),
  }[pl.bonus] || 0;
  const bonus = Math.min(R.CRAB_BONUS_MAX, raw), boats = seaBoats + harborBoats;
  return { fish, boats, seaBoats, harborBoats, licenses, buildings, bonus, total: fish + boats + licenses + buildings + bonus };
}
export function standings(s) {
  const rows = s.players.map((pl, p) => ({ p, name: pl.name, ...score(pl) })).sort((a, b) => b.total - a.total || b.fish - a.fish);
  rows.forEach((r, i) => { r.rank = i && rows[i - 1].total === r.total && rows[i - 1].fish === r.fish ? rows[i - 1].rank : i + 1; });
  return rows;
}
