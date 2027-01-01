// Pure view functions: state in, HTML strings out. main.js owns events and the DOM.
import * as R from './rules.js';
import * as E from './engine.js';
import { icon, hull } from './icons.js';

export const esc = (x) => String(x).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const coin = (n = 1) => icon('coin').repeat(n), star = (n = 1) => icon('star').repeat(n);

const PLAQUES = {
  shrimp: ['any face', `any ${star()}`, `any ×2 ${star()}`],
  cod: [1, 2, 3].map((n) => `launch ${n}${coin()}`),
  lobster: [1, 2, 3].map((n) => `income ${n}${coin()}`),
  swordfish: [`fished ${star()}`, `fished ${star()}${coin()}`, `fished ${star(2)}`],
  oyster: ['holds 6', 'holds 8', 'holds 10'],
};
const LICENSE_TIP = {
  shrimp: 'A Shrimp die you choose counts as any face', cod: 'Coins each time you launch a boat', lobster: 'Extra coins at income',
  swordfish: 'Star actions after the Fishing Phase', oyster: 'Second fish may be a coin instead; sets boat capacity',
};
const WHARF_NOTE = {
  casino: 'Reroll chosen die', bank: '2 VP a box', salvage: 'Die = star, 3 uses', bait: 'Any die = 2 coins', canning: 'Income +1 per full boat',
  smokehouse: 'Market +2 coins', pub: 'All four boxes', buffet: '1, 3, 6, 10, 15 VP',
};

/* ---------- sheet ---------- */
function boxes(pl, sec) {
  const track = R.TRACKS[sec], { f, s } = pl.sec[sec];
  return track.map((code, i) => {
    const on = i < f, out = i >= track.length - s, next = i === f && !out;
    const word = { L: 'license', B: 'boat', '?': 'either', F: 'fish' }[code];
    return `<span class="bx ${code === '-' ? '' : 'rd'} ${on ? 'on' : ''} ${out ? 'out' : ''} ${next ? 'next' : ''}"><i>${'LB?F'.includes(code) ? code : ''}</i>${word && R.SPECIES.concat('crab', 'club').includes(sec) ? `<em>${word}</em>` : ''}</span>`;
  }).join('');
}
function pips(fish, cap) {
  return `<span class="pips">${Array.from({ length: cap }, (_, i) => `<b class="${i < fish ? 'on' : ''}"></b>`).join('')}</span>`;
}
function fleet(pl, type) {
  const spec = R.BOATS[type], kind = { inuit: 'canoe', barge: 'barge', crab: 'liner', research: 'liner' }[type] || 'boat', cap = E.capacity(pl, type);
  return Array.from({ length: spec.n }, (_, i) => {
    const fish = pl.boats[type][i], out = fish !== undefined, full = out && cap && fish >= cap;
    return `<span class="ship ${out ? 'out' : ''} ${full ? 'full' : ''}" title="${out ? `${fish} of ${cap} fish` : 'Not launched'}">${hull(kind)}${cap ? pips(fish || 0, cap) : ''}<small>${full ? 'full' : spec.vp ? `${spec.vp} VP` : ''}</small></span>`;
  }).join('');
}
const wrap = (sec, cls, move, label, body) => (move === undefined
  ? `<div class="sec ${cls}" data-sec="${sec}">${body}</div>`
  : `<button class="sec ${cls} legal" data-sec="${sec}" data-key="sec-${sec}" data-move="${move}" aria-label="${esc(label)}">${body}</button>`);

function seaTab(s, pl, moves) {
  return `<div class="sea">${R.SPECIES.map((sp) => wrap(sp, `col ${sp}`, moves[sp], `Fill next ${R.NAMES[sp]} box`, `
    <span class="head">${icon(sp)}<strong>${R.NAMES[sp]}</strong>${token(s, sp)}</span>
    <span class="track">${boxes(pl, sp)}</span>
    <span class="plaques" title="${LICENSE_TIP[sp]}">${PLAQUES[sp].map((t, i) => `<span class="pq ${pl.lic[sp] === i + 1 ? 'on' : pl.lic[sp] > i + 1 ? 'past' : ''}">${t}${i === 2 ? `<small>${R.LICENSE3_VP[sp]} VP</small>` : i === 1 ? `<small>+2${coin()}</small>` : ''}</span>`).join('')}</span>
    <span class="fleet">${fleet(pl, sp)}</span>`)).join('')}</div>`;
}
const token = (s, sec) => (s.solo && Object.values(s.tokens).includes(sec) ? '<span class="ruth" title="Captain Ruth">⚓</span>' : '');

function townTab(s, pl, moves) {
  const taken = (b) => s.players.find((x) => x.bonus === b);
  const crab = wrap('crab', 'crab', moves.crab, 'Fill next King Crab box', `
    <span class="head">${icon('crab')}<strong>King Crab</strong>${token(s, 'crab')}</span><span class="track">${boxes(pl, 'crab')}</span>
    <span class="pq big ${pl.lic.crab ? 'on' : ''}">License 5 VP</span>
    <span class="bonuses">${Object.entries(R.CRAB_BONUS).map(([k, t]) => `<span class="${pl.bonus === k ? 'mine' : taken(k) ? 'gone' : ''}">${t}</span>`).join('')}</span>
    <span class="fleet">${fleet(pl, 'crab')}</span>`);
  const ships = [['club', 'Fishing trips for you alone'], ['research', 'No fish, 1 VP each'], ['barge', '+1 fish per full boat'], ['inuit', 'Two canoes']]
    .map(([k, note]) => wrap(k, 'ship-card', moves[k], `Fill next ${R.NAMES[k]} box`, `
      <span class="head"><strong>${R.NAMES[k]}</strong>${token(s, k)}</span><small class="note">${note}</small>
      <span class="track row">${boxes(pl, k)}</span>${R.BOATS[k] ? `<span class="fleet row">${fleet(pl, k)}</span>` : ''}`)).join('');
  const shops = R.WHARF.map((k) => wrap(k, `shop ${pl.done[k] ? 'done' : ''}`, moves[k], `Fill next ${R.NAMES[k]} box`, `
      <span class="head"><strong>${R.NAMES[k]}</strong>${token(s, k)}</span><small class="note">${WHARF_NOTE[k]}</small>
      <span class="track row">${boxes(pl, k)}${R.BUILDING_VP[k] ? `<small class="vp">${R.BUILDING_VP[k]} VP</small>` : ''}</span>
      ${k === 'salvage' ? `<span class="uses">${[0, 1, 2].map((i) => icon('star', i < pl.salvage ? 'used' : '')).join('')}</span>` : ''}
      ${k === 'buffet' ? `<span class="uses">${R.SPECIES.map((h) => `<span class="hex ${h} ${pl.hex.includes(h) ? 'on' : ''}">${icon(h)}</span>`).join('')}</span>` : ''}`)).join('');
  return `<div class="town"><h3>${icon('harbor')} Harbor</h3><div class="harbor">${crab}<div class="ships">${ships}</div></div>
    <h3>${icon('wharf')} Wharf</h3><div class="shops">${shops}</div></div>`;
}

function coinTab(s, pl) {
  const next = R.STARS.find((c) => c > pl.coins && !pl.struck.includes(c)), inc = E.incomeFor(pl), m = E.marketFor(pl);
  const track = Array.from({ length: R.COIN_MAX }, (_, i) => {
    const n = i + 1, st = R.STARS.includes(n), out = pl.struck.includes(n);
    return `<span class="cn ${st ? 'st' : ''} ${n <= pl.coins && !out ? 'on' : ''} ${out ? 'out' : ''}">${st ? icon('star') : n % 10 === 0 ? n : ''}</span>`;
  }).join('');
  const entries = s.log.slice(-120).reverse().map((x) => `<li class="k-${x.k}"><b>R${x.r}</b> ${x.p >= 0 ? `<u>${esc(s.players[x.p].name)}</u> ` : ''}${esc(x.m)}</li>`).join('');
  return `<div class="ledger"><h3>${icon('coin')} Coins: ${E.coinsHeld(pl)}</h3>
    <p class="sum">${next ? `Next star in ${plural(next - pl.coins - pl.struck.filter((c) => c > pl.coins && c < next).length, 'coin')}.` : 'No stars left.'}
    Income now ${inc.total} (1${inc.lobster ? ` + ${inc.lobster} Lobster` : ''}${inc.canning ? ` + ${inc.canning} Canning` : ''}${inc.capped ? ', capped at 10' : ''}).
    Market now ${m.total}${m.smoke ? ' with Smokehouse' : ''}, for ${E.fishTotal(pl)} fish.</p>
    <div class="coins">${track}</div>
    <h3>Ship’s log</h3><ol class="log">${entries}</ol></div>`;
}
export const TABS = [['sea', 'Boat sheet'], ['town', 'Harbor & Wharf'], ['coins', 'Coins & Log']];
export const tabOf = (sec) => (R.SPECIES.includes(sec) ? 'sea' : 'town');

/** Which sheet sections can be tapped: section -> index in the legal list. */
export function sheetMoves(list) {
  const out = {};
  list.forEach((a, i) => { if (a.t === 'star' || (a.t === 'use' && a.as === 'sec')) out[a.sec] = i; });
  return out;
}
export function sheet(s, seat, moves, tab) {
  const pl = s.players[seat], count = (t) => Object.keys(moves).filter((k) => tabOf(k) === t).length;
  const body = { sea: seaTab(s, pl, moves), town: townTab(s, pl, moves), coins: coinTab(s, pl) };
  return {
    tabs: TABS.map(([k, label]) => `<button role="tab" data-do="tab" data-tab="${k}" data-key="tab-${k}" aria-selected="${k === tab}">${label}${count(k) ? `<sup>${count(k)}</sup>` : ''}</button>`).join(''),
    panels: TABS.map(([k]) => `<section class="panel ${k === tab ? 'on' : ''}" data-panel="${k}">${body[k]}</section>`).join(''),
  };
}

/* ---------- header, players, dice, choices ---------- */
const PHASES = [['boat', 'Boat'], ['income', 'Income'], ['fishing', 'Fishing'], ['town', 'Town']];
export function header(s, code, status) {
  return `<div class="round"><b>${s.phase === 'end' ? 'Final' : s.phase === 'setup' ? 'Setup' : `Round ${s.round}`}</b><small>of ${s.rounds}</small></div>
  <ol class="phases">${PHASES.map(([k, t]) => `<li class="${s.phase === k ? 'on' : ''} ${k === 'fishing' && s.round % 2 ? 'off' : ''}">${t}</li>`).join('')}</ol>
  ${code ? `<span class="code ${status === 'online' ? '' : 'bad'}">${status === 'online' ? code : 'offline'}</span>` : ''}
  <button class="iconbtn" data-do="menu" data-key="menu" aria-label="Menu">${icon('menu')}</button>`;
}
export function players(s, view, acting, mine, lobby) {
  return s.players.map((pl, i) => `<button class="chip ${i === view ? 'view' : ''} ${acting.includes(i) ? 'act' : ''}" data-do="view" data-seat="${i}" data-key="chip-${i}" aria-pressed="${i === view}">
    ${i === s.first && !s.solo ? icon('wheel', 'first') : ''}<span>${esc(pl.name)}${mine?.includes(i) ? ' (you)' : ''}</span><b>${E.score(pl).total}</b>${lobby && !lobby.players[i]?.online ? '<i title="Offline">zz</i>' : ''}</button>`).join('');
}
export const dieFace = (face) => `<span class="face f-${face} ${R.SPECIES.includes(face) ? face : ''}">${icon(face)}</span>`;
export function dice(s, list) {
  if (s.phase === 'setup') {
    return s.players.map((pl, i) => `<span class="die boat static ${pl.start ? '' : 'blank'}" data-die="start-${i}-${pl.start || ''}" data-kind="boat">${pl.start ? dieFace(pl.start) : '<span class="face">?</span>'}<small>${esc(pl.name)}</small></span>`).join('');
  }
  return s.dice.map((x, i) => {
    const m = list.findIndex((a) => a.t === 'pick' && a.die === i), who = x.by === null ? '' : x.by === 'all' ? 'everyone' : x.by === 'ruth' ? 'Ruth' : s.players[x.by].name;
    const state = x.by === null ? (m >= 0 ? 'legal' : 'free') : x.by === 'all' ? 'shared' : 'taken';
    const tag = m >= 0 ? 'button' : 'span';
    return `<${tag} class="die ${x.kind} ${state}" data-die="${s.round}${s.phase}${i}${x.re || 0}" data-kind="${x.kind}" ${m >= 0 ? `data-move="${m}" data-key="die-${i}"` : ''} aria-label="${R.NAMES[x.face]} die${who ? `, ${esc(who)}` : ''}">${dieFace(x.face)}<small>${who ? esc(who) : R.NAMES[x.face]}</small></${tag}>`;
  }).join('');
}

function optionLabel(s, pl, a) {
  const c = E.dieCoins(pl);
  if (a.t === 'start') return ['Roll for your starting boat', 'primary'];
  if (a.t === 'roll') return [`Roll the ${s.phase === 'boat' ? 'boat' : 'town'} dice`, 'primary'];
  if (a.t === 'reroll') return ['Casino: reroll it', 'star'];
  if (a.t === 'skip') return ['Skip this star', 'quiet'];
  if (a.t === 'lorb') return a.pick === 'L' ? ['Activate a license', ''] : ['Launch a boat', ''];
  if (a.t === 'bonus') return [R.CRAB_BONUS[a.bonus], ''];
  if (a.t === 'oyster') return a.pick === 'fish' ? [`${icon('fish')} Second fish`, ''] : [`${coin()} 1 coin`, ''];
  if (a.t === 'use') {
    if (a.as === 'market') return [`${icon('market')} Market: ${E.marketFor(pl).total} coins`, 'primary'];
    if (a.as === 'coins') return [`${icon('coins')} ${pl.lic.shrimp === 3 && s.dice[E.decision(s, s.players.indexOf(pl)).i].face === 'shrimp' ? 6 : 3} coins`, 'primary'];
    if (a.as === 'coin') return [`Use as ${plural(c, 'coin')}`, 'quiet'];
    if (a.as === 'star') return [`${star()} Salvage Yard (${R.SALVAGE_USES - pl.salvage} left)`, 'star'];
    if (a.as === 'hex') return [`Buffet: ${R.NAMES[a.sec]} hex`, 'star'];
  }
  return null;
}
/** What the acting captain is being asked, with the easily forgotten reason attached. */
export function prompt(s, seat) {
  const pl = s.players[seat], d = E.decision(s, seat), name = esc(pl.name);
  if (!d) {
    if (s.step === 'roll') return [`${name}, roll for the ${s.phase === 'boat' ? 'Boat' : 'Town'} Phase`, s.phase === 'boat' && s.round % 2 === 0 ? 'Even round: boats go fishing after income.' : ''];
    return [`${name}, choose a die`, pl.done.casino ? 'Casino: you can reroll whichever you take.' : pl.lic.shrimp ? 'Shrimp license: a Shrimp die counts as any face.' : ''];
  }
  const waiting = s.q[seat].filter((x) => x.k === 'star').length;
  if (d.k === 'start') return [`${name}, roll your first boat`, 'You begin with its license and one boat. 3 Coins is rolled again.'];
  if (d.k === 'die') {
    const face = s.dice[d.i].face, shrimp = face === 'shrimp' && d.src === 'chosen' && pl.lic.shrimp;
    const where = ['harbor', 'wharf'].includes(face) ? `tap a glowing ${face === 'harbor' ? 'ship' : 'building'}` : ['market', 'coins'].includes(face) ? 'collect coins' : 'tap the glowing column';
    return [`${name}: ${d.src === 'shared' ? 'shared ' : ''}${R.NAMES[face]} die, ${where}`,
      shrimp ? `Shrimp license ${shrimp}: any face${shrimp === 3 ? ', twice' : ''}${shrimp > 1 ? ', then a star action' : ''}.`
        : d.src === 'shared' && face === 'shrimp' && pl.lic.shrimp ? 'Shared die: your Shrimp license does not apply.'
          : pl.done.smokehouse && face === 'market' ? 'Smokehouse: +2 coins included.' : pl.done.casino && d.src === 'chosen' && !d.rerolled ? 'Casino available: reroll this die once.' : ''];
  }
  if (d.k === 'star') return [`${name}: star action, tap any glowing section`, `From ${esc(d.why || 'a star')}.${waiting > 1 ? ` ${waiting - 1} more waiting.` : ''}`];
  if (d.k === 'lorb') return [`${name}: ${R.NAMES[d.sec]} license or boat?`, `You hold ${plural(pl.lic[d.sec], 'license')} and ${plural(pl.boats[d.sec].length, 'boat')} here.`];
  if (d.k === 'bonus') return [`${name}: claim a King Crab bonus`, 'Nobody else can take the one you pick. Worth up to 10 VP.'];
  if (d.k === 'oyster') return [`${name}: Oyster boat ${d.b + 1} caught 1 fish. And then?`, `Oyster license: a second fish, or a coin. ${pl.boats.oyster[d.b]} of ${E.capacity(pl, 'oyster')} aboard.`];
  return ['', ''];
}
export function options(s, seat, list) {
  return list.map((a, i) => {
    const o = optionLabel(s, s.players[seat], a);
    return o ? `<button class="opt ${o[1]}" data-move="${i}" data-key="opt-${a.t}-${a.as || a.pick || a.bonus || ''}">${o[0]}</button>` : '';
  }).join('');
}

/* ---------- final score ---------- */
export function scoreTable(s, final) {
  const rows = E.standings(s), line = (label, get, cls = '') => `<tr class="${cls}"><th scope="row">${label}</th>${rows.map((r) => `<td>${get(r)}</td>`).join('')}</tr>`;
  const top = rows.filter((r) => r.rank === 1);
  const title = !final ? 'Score so far' : s.solo ? R.soloRank(rows[0].total) : top.length > 1 ? 'A shared victory' : `${esc(top[0].name)} wins`;
  const tie = final && !s.solo && top.length === 1 && rows[1].total === top[0].total;
  return `<h2>${title}</h2>${final ? `<p class="sum">${s.solo ? `${rows[0].total} VP against Captain Ruth.` : tie ? 'Level on points, decided by most fish.' : top.length > 1 ? 'Level on points and on fish.' : `${top[0].total} VP after ${s.rounds} rounds.`}</p>` : ''}
  <div class="tablewrap"><table class="score"><thead><tr><td></td>${rows.map((r) => `<th scope="col">${esc(r.name)}</th>`).join('')}</tr></thead><tbody>
  ${line(`${icon('fish')} Fish`, (r) => r.fish)}${line(`${icon('harbor')} Boats`, (r) => r.boats)}
  ${line('<small>at sea</small>', (r) => r.seaBoats, 'sub')}${line('<small>in harbor</small>', (r) => r.harborBoats, 'sub')}
  ${line(`${icon('check')} Licenses`, (r) => r.licenses)}${line(`${icon('wharf')} Buildings`, (r) => r.buildings)}${line(`${icon('crab')} Bonus`, (r) => r.bonus)}
  ${line('Total', (r) => r.total, 'total')}</tbody></table></div>`;
}
