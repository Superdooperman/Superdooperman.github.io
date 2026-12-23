/* EdgeTable panel renderers. © 2026 Superdooperman
 * Each function returns an HTML string built from app state. Interactive elements carry
 * data-act (click actions) or data-bind="scope:path" (inputs); app.js wires them by delegation. */
import { esc, md, icon, timeStr, ago } from './ui.js';
import { STATS, LOCATIONS, LOC_SHORT, WOUND_GROUPS, woundState, saveCue, hpState, humanityCurrent, humanityMax, luckMax, RULESETS } from './rules.js';
import { activeAndOnDeck } from './protocol.js';
import { searchPacks, snippet } from './packs.js';
import { FIELD_GUIDE_ID, FIELD_GUIDE_NAME, FIELD_GUIDE_CATEGORIES, fieldGuidePack, categoryLabel, filterGuide } from './fieldguide.js';
import { hintHTML } from './tutorial.js';

const sevOfGroup = (g) => (g === 0 ? 'light' : g === 1 ? 'serious' : g === 2 ? 'critical' : 'mortal');
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);

/* ---------- shared bits ---------- */
export function diceChips(dice, sm = false) {
  return `<div class="dicerow">${(dice || []).map((d) => `<span class="die ${sm ? 'sm' : ''} ${d.tag || ''}" title="d${d.sides}${d.tag ? ` · ${d.tag}` : ''}">${d.v}<small>${d.sides === 10 ? '' : d.sides}</small></span>`).join('')}</div>`;
}

export function entryHTML(e, myId) {
  if (e.kind === 'event' || e.kind === 'scene') {
    return `<article class="entry ev ${e.kind === 'scene' ? 'scene' : ''}" data-entry="${esc(e.id)}">
      <div class="meta"><span class="who">${esc(e.who)}</span><time>${timeStr(e.ts)}</time>${e.kind === 'scene' ? '<span class="badge b-gm">scene</span>' : ''}</div>
      <div class="lbl">${esc(e.label)}${e.text ? `: ${esc(e.text)}` : ''}</div></article>`;
  }
  if (e.secret) {
    return `<article class="entry ev" data-entry="${esc(e.id)}"><div class="meta"><span class="who">${esc(e.who)}</span><time>${timeStr(e.ts)}</time><span class="badge b-secret">${icon('lock')} secret</span></div>
      <div class="lbl">${esc(e.label || 'GM secret roll')}${e.breakdown ? `: <span class="mono">${esc(e.breakdown)}</span>` : ''}</div></article>`;
  }
  const flag = e.crit ? '<span class="badge b-crit">crit</span>' : e.fumble ? '<span class="badge b-fumble">fumble</span>' : '';
  const luck = e.luck ? `<span class="badge b-luck">luck ${e.luck}</span>` : '';
  return `<article class="entry ${e.crit ? 'crit' : ''} ${e.fumble ? 'fumble' : ''} ${e.whoId === myId ? 'mine' : ''}" data-entry="${esc(e.id)}">
    <div class="meta"><span class="who">${esc(e.who)}</span><time>${timeStr(e.ts)}</time>${flag}${luck}</div>
    <div class="tot">${e.total == null ? '' : esc(e.total)}</div>
    <div class="lbl">${esc(e.label)}${e.location ? ` → <b class="sev-serious">${esc(e.location)}</b>` : ''}</div>
    ${diceChips(e.dice, true)}
    <div class="bd">${esc(e.breakdown)}</div>
  </article>`;
}

/* ---------- Dice ---------- */
export function renderDice(A) {
  const S = A.S;
  const ch = A.activeChar();
  const rs = A.ruleset();
  const ck = S.check;
  const statVal = ch ? num(ch.stats[ck.stat]) : num(ck.statVal);
  const r = S.lastResult;
  const res = r
    ? `<div class="result ${r.crit ? 'crit' : ''} ${r.fumble ? 'fumble' : ''} ${S.popResult ? 'pop' : ''}" id="dice-result" aria-live="polite">
        <div class="r-label">${esc(r.label)} ${r.crit ? '<span class="badge b-crit">critical</span>' : ''}${r.fumble ? '<span class="badge b-fumble">fumble</span>' : ''}${r.location ? ` <span class="chip chip-yel">${esc(r.location)}</span>` : ''}</div>
        <div class="r-total">${esc(r.total)}</div>
        ${diceChips(r.dice)}
        <div class="r-break">${esc(r.breakdown)}${r.dv ? ` · vs DV ${r.dv}: <span class="verdict ${r.total >= r.dv ? 'ok' : 'no'}">${r.total >= r.dv ? 'success' : 'miss'}</span>` : ''}</div>
      </div>`
    : `<div class="result" id="dice-result"><div class="r-label muted">Tap a roll. Every die shows up in the shared log.</div><div class="r-total dim">--</div></div>`;
  const luckChip = S.pendingLuck
    ? `<div class="luckchip">${icon('star')}<span class="grow"><b>+${S.pendingLuck} Luck</b> attached to your next check</span><button class="btn btn-xs" data-act="luck-cancel">Refund</button></div>`
    : '';
  const dvs = [0, 10, 15, 20, 25, 30];
  const check = `
    <div class="sub">Check · 1d10 + STAT + Skill<span class="grow"></span></div>
    <div class="checkrow ${ch ? '' : 'four'}">
      <label class="field"><span>Stat</span><select data-bind="ck:stat" id="ck-stat">${STATS.map((s) => `<option value="${s}" ${s === ck.stat ? 'selected' : ''}>${s}${ch ? ` (${num(ch.stats[s])})` : ''}</option>`).join('')}</select></label>
      ${ch ? '' : `<label class="field"><span>Value</span><input type="number" inputmode="numeric" data-bind="ck:statVal" value="${esc(ck.statVal)}"></label>`}
      <label class="field"><span>Skill</span><input type="number" inputmode="numeric" data-bind="ck:skill" value="${esc(ck.skill)}"></label>
      <label class="field"><span>Mods</span><input type="number" inputmode="numeric" data-bind="ck:mods" value="${esc(ck.mods)}"></label>
    </div>
    <div class="dv dv-fit" role="group" aria-label="Difficulty value"><span class="dv-k">DV</span>${dvs.map((d) => `<button class="btn ${num(ck.dv) === d ? 'btn-on' : ''}" data-act="set-dv" data-v="${d}" aria-label="${d ? `Difficulty ${d}` : 'No difficulty'}">${d || '—'}</button>`).join('')}</div>
    <button class="btn btn-primary btn-big" style="margin-top:10px" data-act="roll-check" id="btn-roll-check">${icon('dice')} Roll check · ${ck.stat} ${statVal} + ${num(ck.skill)}${num(ck.mods) ? ` ${num(ck.mods) > 0 ? '+' : '−'} ${Math.abs(num(ck.mods))}` : ''}</button>
    <div class="quick" style="margin-top:8px">
      <button class="btn" data-act="roll-hit" id="btn-roll-hit">Hit location</button>
      <button class="btn" data-act="roll-init" id="btn-roll-init">Initiative · REF ${ch ? num(ch.stats.REF) : num(ck.statVal)}</button>
    </div>`;
  const weapons = ch ? ch.weapons.filter((w) => w.damage) : [];
  const expr = `
    <div class="sub">Damage &amp; dice expressions<span class="grow"></span></div>
    <div class="row"><input data-bind="ck:expr" value="${esc(ck.expr)}" placeholder="2d6+3" spellcheck="false" class="mono" id="ck-expr"><button class="btn btn-magenta" data-act="roll-expr" id="btn-roll-expr">Roll</button></div>
    <div class="dv">${['1d6', '2d6', '3d6', '4d6', '1d10'].map((x) => `<button class="btn" data-act="quick-expr" data-v="${x}">${x}</button>`).join('')}${weapons.map((w) => `<button class="btn" data-act="weapon-dmg" data-id="${esc(w.id)}" title="${esc(w.name)}">${esc(w.name.slice(0, 14))} ${esc(w.damage)}</button>`).join('')}</div>`;
  const d20 = `
    <div class="sub">d20 · advantage / disadvantage<span class="grow"></span></div>
    <div class="row">
      <div class="seg grow" role="group">${[['normal', 'Normal'], ['adv', 'Adv'], ['dis', 'Dis']].map(([v, l]) => `<button class="${ck.d20 === v ? 'on' : ''}" data-act="d20-mode" data-v="${v}">${l}</button>`).join('')}</div>
      <input type="number" style="width:70px" data-bind="ck:d20mod" value="${esc(ck.d20mod)}" aria-label="d20 modifier">
      <button class="btn btn-yellow" data-act="roll-d20" id="btn-roll-d20">d20</button>
    </div>`;
  const polys = `
    <div class="sub">Polyhedrals<span class="grow"></span></div>
    <div class="polys">${[4, 6, 8, 10, 12, 20, 100].map((s) => `<button class="btn" data-act="roll-poly" data-v="${s}">d${s}</button>`).join('')}</div>`;
  const secret = A.canSecret()
    ? `<label class="check small"><input type="checkbox" data-bind="ck:secret" ${ck.secret ? 'checked' : ''}> <span>${icon('lock')} GM secret roll (table sees that you rolled, not the result)</span></label>`
    : '';
  const body = rs === 'd20' ? d20 + polys + expr + check : check + expr + d20 + polys;
  return luckChip + res + hintHTML(A.hintsOn(), 'dice') + body + secret;
}

/* ---------- Sheet ---------- */
export function renderSheet(A) {
  const S = A.S;
  const ch = A.activeChar();
  const rs = A.ruleset();
  const leth = A.lethality();
  const chars = S.characters;
  const bar = `<div class="charbar">
      <select data-act-change="switch-char" aria-label="Character">${chars.map((c) => `<option value="${esc(c.id)}" ${ch && c.id === ch.id ? 'selected' : ''}>${esc(c.handle || 'Unnamed')}${c.isBot ? ' · bot' : ''}</option>`).join('')}</select>
      <button class="btn btn-sm btn-wiz" data-act="wiz-open" data-v="sheet" id="btn-sheet-wizard" title="Character Wizard: guided character builder">✦ Character Wizard</button>
      <button class="iconbtn" data-act="new-char" title="New character" aria-label="New character">${icon('plus')}</button>
      <button class="iconbtn" data-act="new-bot" title="Add bot companion" aria-label="Add bot companion">${icon('bot')}</button>
      <button class="iconbtn" data-act="export-char" title="Export character JSON" aria-label="Export character JSON">${icon('download')}</button>
      ${chars.length > 1 ? `<button class="iconbtn" data-act="delete-char" title="Delete character" aria-label="Delete character">${icon('trash')}</button>` : ''}
    </div>`;
  if (!ch) return bar + '<div class="empty">No character yet.</div>';
  const B = (p) => `data-bind="char:${p}"`;
  const ident = `
    <div class="grid2">
      <label class="field"><span>Handle</span><input ${B('handle')} value="${esc(ch.handle)}" placeholder="Street name" id="sheet-handle"></label>
      <label class="field"><span>Role</span><input ${B('role')} value="${esc(ch.role)}" placeholder="Your role"></label>
    </div>
    <div class="row" style="margin-top:10px">
      <label class="field grow"><span>Special ability</span><input ${B('special.name')} value="${esc(ch.special.name)}" placeholder="Ability name"></label>
      <label class="field" style="width:84px"><span>Level</span><input type="number" ${B('special.level')} value="${esc(ch.special.level)}"></label>
      <button class="btn" style="align-self:flex-end" data-act="roll-special" title="Roll special ability">${icon('dice')}</button>
    </div>`;
  const stats = `
    <div class="sub">Stats<span class="grow"></span><span class="dim">tap ${icon('dice')} to roll</span></div>
    <div class="stats">${STATS.map((s) => `<div class="stat"><label for="st-${s}">${s}</label><input id="st-${s}" type="number" inputmode="numeric" ${B(`stats.${s}`)} value="${esc(ch.stats[s])}"><button class="roll" data-act="roll-stat" data-v="${s}" title="Roll ${s} check" aria-label="Roll ${s}">${icon('dice')}</button></div>`).join('')}</div>`;
  const lmax = luckMax(ch);
  const luck = `
    <div class="sub">Remaining Luck<span class="grow"></span></div>
    <div class="luck">
      <span class="num" id="luck-num">${ch.luck.current}<span class="dim">/${lmax}</span></span>
      <div class="pips">${Array.from({ length: Math.max(lmax, ch.luck.current) }, (_, i) => `<span class="pip ${i < ch.luck.current ? 'full' : ''}"></span>`).join('')}</div>
      <button class="btn btn-magenta btn-sm" data-act="luck-spend" id="btn-luck-spend" ${ch.luck.current <= 0 ? 'disabled' : ''}>Spend 1 → next roll</button>
      <button class="btn btn-sm" data-act="luck-add" title="Restore 1">+1</button>
      <button class="btn btn-sm btn-ghost" data-act="luck-reset" title="Refill to LUCK">Refill</button>
    </div>${hintHTML(A.hintsOn(), 'luck')}`;
  let wounds;
  if (RULESETS[rs].woundModel === 'boxes') {
    const ws = woundState(ch.wounds);
    const cue = saveCue(ch, leth);
    const groups = WOUND_GROUPS.map((g, gi) => `<div class="wg"><div class="wl" title="${g}">${g.replace('Mortal ', 'M')}</div><div class="wb">${[0, 1, 2, 3].map((k) => {
      const idx = gi * 4 + k + 1;
      return `<button class="wbox ${idx <= ch.wounds ? 'on' : ''} ${sevOfGroup(gi)}" data-act="wound-set" data-v="${idx}" aria-label="Wound box ${idx}" aria-pressed="${idx <= ch.wounds}"></button>`;
    }).join('')}</div></div>`).join('');
    wounds = `
      <div class="sub">Wounds · 40-box track<span class="grow"></span></div>
      <div class="wstate"><span class="big sev-${ws.severity}" id="wound-label">${esc(ws.label)}</span><span class="mono muted">${ws.boxes}/40</span>
        <span class="row"><button class="btn btn-sm" data-act="wound-dec" aria-label="Heal one box">−1</button><button class="btn btn-sm" data-act="wound-inc" aria-label="Mark one box">+1</button></span></div>
      <div class="wounds" id="wound-track">${groups}</div>${hintHTML(A.hintsOn(), 'wounds')}
      <div class="row" style="margin-top:10px">
        <label class="field" style="width:90px"><span>BTM</span><input type="number" ${B('btm')} value="${esc(ch.btm)}"></label>
        <div class="grow"></div>
        <button class="btn btn-sm" data-act="roll-save" data-v="stun">Roll stun save</button>
        ${ws.mortal !== null ? '<button class="btn btn-sm btn-danger" data-act="roll-save" data-v="death">Roll death save</button>' : ''}
      </div>
      ${ws.level ? `<div class="cue ${leth === 'classic' ? 'classic' : ''}" id="save-cue"><div class="mono">${esc(cue.stun)}</div>${cue.death ? `<div class="mono"><b>${esc(cue.death)}</b></div>` : ''}<div>${esc(cue.note)}</div></div>` : ''}`;
  } else {
    const hs = hpState(ch.hp, rs);
    const pct = Math.max(0, Math.min(100, (hs.current / hs.max) * 100));
    const thr = (hs.threshold / hs.max) * 100;
    wounds = `
      <div class="sub">Hit points<span class="grow"></span></div>
      <div class="wstate"><span class="big sev-${hs.severity}" id="wound-label">${esc(hs.label)}</span>
        ${rs === 'red' ? `<span class="muted small">Seriously Wounded below <b class="mono">${hs.threshold}</b></span>` : ''}</div>
      <div class="hpbar"><i class="${hs.severity}" style="width:${pct}%"></i>${rs === 'red' ? `<em style="left:${thr}%"></em>` : ''}</div>
      <div class="row wrap">
        <button class="btn btn-sm" data-act="hp" data-v="-5">−5</button><button class="btn btn-sm" data-act="hp" data-v="-1">−1</button>
        <label class="field" style="width:82px"><span>Current</span><input type="number" ${B('hp.current')} value="${esc(ch.hp.current)}" id="hp-current"></label>
        <label class="field" style="width:82px"><span>Max</span><input type="number" ${B('hp.max')} value="${esc(ch.hp.max)}"></label>
        <button class="btn btn-sm" data-act="hp" data-v="1">+1</button><button class="btn btn-sm" data-act="hp" data-v="5">+5</button>
      </div>
      ${hs.severity === 'mortal' ? `<div class="cue ${leth === 'classic' ? 'classic' : ''}">${leth === 'classic' ? 'Classic: death save every turn until stabilized.' : 'Cinematic: make the death save when it matters; Luck, a retreat or a friend can still pull you out.'}</div>` : ''}`;
  }
  const armor = `
    <div class="sub">Armor SP<span class="grow"></span><span class="dim">−1 = ablate when pierced</span></div>
    ${hintHTML(A.hintsOn(), 'armor')}<div class="armor">${LOCATIONS.map((l) => `<div class="loc"><div class="ln">${l}</div><div class="lr"><input type="number" inputmode="numeric" ${B(`sp.${l}`)} value="${esc(ch.sp[l])}" aria-label="${l} SP"><button class="btn" data-act="ablate" data-v="${l}" aria-label="Ablate ${l}">−1</button></div></div>`).join('')}</div>`;
  const hum = `
    <div class="sub">Humanity<span class="grow"></span></div>
    <div class="row">
      <label class="field grow"><span>Current</span><input type="number" ${B('humanity.current')} value="${esc(humanityCurrent(ch))}"></label>
      <label class="field grow"><span>Max (EMP × 10 = ${num(ch.stats.EMP) * 10})</span><input type="number" ${B('humanity.max')} value="${esc(humanityMax(ch))}"></label>
    </div>`;
  const skills = `
    <div class="sub">Skills<span class="grow"></span><button class="btn btn-xs" data-act="add-skill" id="btn-add-skill">${icon('plus')} Skill</button></div>
    ${ch.skills.length ? ch.skills.map((s, i) => `<div class="list-row skill-row">
        <input ${B(`skills.${i}.name`)} value="${esc(s.name)}" placeholder="Skill name" aria-label="Skill name">
        <select ${B(`skills.${i}.stat`)} aria-label="Stat">${STATS.map((x) => `<option ${x === s.stat ? 'selected' : ''}>${x}</option>`).join('')}</select>
        <input type="number" ${B(`skills.${i}.level`)} value="${esc(s.level)}" aria-label="Level">
        <button class="btn btn-sm btn-primary" data-act="roll-skill" data-v="${i}" title="Roll ${esc(s.name)}" aria-label="Roll ${esc(s.name || 'skill')}">${icon('dice')}</button>
        <button class="del" data-act="del-skill" data-v="${i}" aria-label="Remove skill">${icon('x')}</button>
      </div>`).join('') : '<div class="empty">No skills yet. Add your own, or copy them from your notes.</div>'}`;
  const weapons = `
    <div class="sub">Weapons<span class="grow"></span><button class="btn btn-xs" data-act="add-weapon">${icon('plus')} Weapon</button></div>
    ${ch.weapons.length ? ch.weapons.map((w, i) => `<div class="list-row weapon-row">
        <input ${B(`weapons.${i}.name`)} value="${esc(w.name)}" placeholder="Weapon" aria-label="Weapon name">
        <input ${B(`weapons.${i}.skill`)} value="${esc(w.skill)}" placeholder="Skill used" list="skill-names" aria-label="Weapon skill">
        <input ${B(`weapons.${i}.damage`)} value="${esc(w.damage)}" placeholder="2d6+1" class="mono" aria-label="Damage">
        <div class="wctl">
          <button class="btn btn-sm btn-primary" data-act="weapon-attack" data-v="${i}">Attack</button>
          <button class="btn btn-sm btn-magenta" data-act="weapon-dmg" data-id="${esc(w.id)}">Damage</button>
          <span class="ammo"><button class="btn" data-act="ammo" data-v="${i}" data-d="-1" aria-label="Spend ammo">−</button><b>${w.ammo}${w.ammoMax ? `/${w.ammoMax}` : ''}</b><button class="btn" data-act="ammo" data-v="${i}" data-d="1" aria-label="Add ammo">+</button></span>
          <button class="btn btn-xs btn-ghost" data-act="reload" data-v="${i}">Reload</button>
          <label class="small muted row" style="gap:4px">max <input type="number" style="width:62px" ${B(`weapons.${i}.ammoMax`)} value="${esc(w.ammoMax)}" aria-label="Magazine size"></label>
          <span class="grow"></span>
          <button class="del" data-act="del-weapon" data-v="${i}" aria-label="Remove weapon">${icon('x')}</button>
        </div>
      </div>`).join('') : '<div class="empty">No weapons. Add one to get attack + damage buttons and an ammo counter.</div>'}
    <datalist id="skill-names">${ch.skills.map((s) => `<option value="${esc(s.name)}">`).join('')}</datalist>`;
  const notes = `
    <div class="sub">Cyberware · gear · eb<span class="grow"></span></div>
    <label class="field"><span>Cyberware notes</span><textarea ${B('cyberware')} rows="3" placeholder="Your implants, in your own words">${esc(ch.cyberware)}</textarea></label>
    <label class="field"><span>Gear notes</span><textarea ${B('gear')} rows="3" placeholder="Kit, meds, keys, favors">${esc(ch.gear)}</textarea></label>
    <div class="row" style="margin-top:10px">
      <label class="field grow"><span>Eurobucks (eb)</span><input type="number" ${B('eb')} value="${esc(ch.eb)}"></label>
      <label class="check" style="margin-top:22px"><input type="checkbox" ${B('isBot')} ${ch.isBot ? 'checked' : ''}> <span>Bot companion</span></label>
    </div>
    <label class="field" style="margin-top:10px"><span>Notes</span><textarea ${B('notes')} rows="3">${esc(ch.notes)}</textarea></label>`;
  return bar + ident + stats + luck + wounds + armor + hum + skills + weapons + notes;
}

/* ---------- Log ---------- */
export function renderLog(A) {
  const S = A.S;
  const f = S.logFilter;
  let log = S.room.log.slice();
  if (f === 'rolls') log = log.filter((e) => e.kind !== 'event' && e.kind !== 'scene');
  if (f === 'mine') log = log.filter((e) => e.whoId === A.me().clientId);
  if (f === 'notable') log = log.filter((e) => e.crit || e.fumble || e.kind === 'scene');
  const tools = `<div class="logtools"><div class="seg grow">${[['all', 'All'], ['rolls', 'Rolls'], ['notable', 'Crits'], ['mine', 'Mine']].map(([v, l]) => `<button class="${f === v ? 'on' : ''}" data-act="log-filter" data-v="${v}">${l}</button>`).join('')}</div></div>`;
  const list = log.length ? log.reverse().map((e) => entryHTML(e, A.me().clientId)).join('') : '<div class="empty">No rolls yet. Honest Rolling Rule: every roll lands here for the whole table.</div>';
  return tools + `<div class="loglist" id="loglist">${list}</div>`;
}

/* ---------- GM glance ---------- */
function miniBoxes(n) {
  return `<div class="mini-boxes" aria-label="${n} of 40 boxes">${Array.from({ length: 40 }, (_, i) => `<i class="${i < n ? sevOfGroup(Math.floor(i / 4)) : ''}"></i>`).join('')}</div>`;
}
export function glanceCard(r, activeKey) {
  const dot = r.online === 'local' ? 'local' : r.online ? 'on' : 'off';
  const woundCell = r.woundModel === 'hp'
    ? `<span class="k2">HP</span><span class="v sev-${r.hpSeverity}">${r.hp.current}/${r.hp.max}</span> <span class="small sev-${r.hpSeverity}">${esc(r.hpLabel)}</span>${r.ruleset === 'red' ? `<span class="small dim"> · SW&lt;${r.hp.threshold}</span>` : ''}`
    : `<span class="k2">Wounds</span><span class="v sev-${r.woundSeverity}" data-glance-wound>${esc(r.woundLabel)}</span> <span class="small dim mono">${r.wounds}/40</span>${miniBoxes(r.wounds)}`;
  return `<div class="gl-card ${activeKey && activeKey === r.key ? 'active' : ''}" data-glance="${esc(r.key)}">
    <div class="gl-top"><span class="dot ${dot}" title="${dot === 'on' ? 'online' : dot === 'local' ? 'local' : 'offline'}"></span><span class="h">${esc(r.handle)}</span>${r.isBot ? '<span class="badge b-bot">bot</span>' : ''}<span class="r grow">${esc(r.role || '')}${r.player && r.player !== r.handle ? ` · ${esc(r.player)}` : ''}</span></div>
    <div class="gl-grid">
      <div>${woundCell}</div>
      <div><span class="k2">Luck</span><span class="v" data-glance-luck style="color:var(--magenta)">${r.luck}/${r.luckMax}</span></div>
      <div><span class="k2">Humanity</span><span class="v">${r.humanity}/${r.humanityMax}</span></div>
    </div>
    <div class="sp-mini">${LOCATIONS.map((l) => `<span>${LOC_SHORT[l]} <b>${(r.sp && r.sp[l]) || 0}</b></span>`).join('')}${r.btm ? `<span>BTM <b>${r.btm}</b></span>` : ''}${r.special ? `<span style="color:var(--yellow)">${esc(r.special)}</span>` : ''}</div>
  </div>`;
}
export function renderGlance(A) {
  const rows = A.glanceRows();
  const { active } = activeAndOnDeck(A.S.room.initiative);
  const activeKey = active && active.clientId;
  if (!rows.length) return `<div class="empty">${A.isSolo() ? 'Add bot companions from the sheet to fill the table.' : 'Waiting for players. Share the room code or invite link.'}</div>`;
  return `<div id="glance-list">${rows.map((r) => glanceCard(r, activeKey)).join('')}</div>`;
}

/* ---------- Scene / initiative / spotlight (GM) ---------- */
export function initiativeList(ini, editable) {
  const { active, onDeck } = activeAndOnDeck(ini);
  if (!ini.combatants.length) return `<div class="empty">${editable ? 'Add players from the roster, NPCs or a mook squad.' : 'No combat running.'}</div>`;
  return `<ol class="ini-list" id="ini-list">${ini.combatants.map((c, i) => {
    const isA = active && c.id === active.id;
    const isD = onDeck && c.id === onDeck.id;
    return `<li class="ini ${isA ? 'active' : ''} ${isD ? 'deck' : ''}" data-ini="${esc(c.id)}">
      ${editable ? `<input class="iv" type="number" value="${c.init == null ? '' : c.init}" data-act-change="ini-set" data-id="${esc(c.id)}" aria-label="Initiative for ${esc(c.name)}">` : `<span class="iv">${c.init == null ? '–' : c.init}</span>`}
      <span class="nm">${esc(c.name)}${c.kind === 'mook' ? `<small>×${c.count} mooks</small>` : c.kind === 'npc' ? '<small>NPC</small>' : ''}<small>REF ${c.ref}${c.mods ? ` ${c.mods > 0 ? '+' : ''}${c.mods}` : ''}</small></span>
      <span class="ctl">${isA ? '<span class="tag">active</span>' : isD ? '<span class="tag">on deck</span>' : ''}
        ${editable ? `<button class="btn btn-xs" data-act="ini-roll-one" data-id="${esc(c.id)}" title="Roll">${icon('dice')}</button><button class="del" data-act="ini-del" data-id="${esc(c.id)}" aria-label="Remove">${icon('x')}</button>` : ''}</span>
    </li>`;
  }).join('')}</ol>`;
}
export function spotlightView(A, editable) {
  const rows = A.glanceRows();
  const sp = A.S.room.spotlight;
  if (!rows.length) return '<div class="empty">Nobody at the table yet.</div>';
  const waiting = rows.filter((r) => !sp.acted[r.key]);
  const lastRow = rows.find((r) => r.key === sp.last);
  return `<div class="small muted" style="margin-bottom:6px" id="spot-summary">Last acted: <b style="color:var(--magenta)">${lastRow ? esc(lastRow.handle) : 'nobody yet'}</b>${sp.lastTs ? ` · ${ago(sp.lastTs)}` : ''} · Waiting: <b style="color:var(--yellow)">${waiting.length ? waiting.map((r) => esc(r.handle)).join(', ') : 'everyone has acted'}</b></div>
    <div class="spot">${rows.map((r) => `<div class="spot-row ${r.key === sp.last ? 'last' : ''} ${!sp.acted[r.key] ? 'waiting' : ''}">
      <span class="nm">${esc(r.handle)}</span><span class="when">${sp.acted[r.key] ? ago(sp.acted[r.key]) : 'hasn’t acted'}</span>
      ${editable ? `<button class="btn btn-xs ${sp.acted[r.key] ? '' : 'btn-on'}" data-act="spot-mark" data-v="${esc(r.key)}">${sp.acted[r.key] ? 'Again' : 'Acted'}</button>` : ''}
    </div>`).join('')}</div>
    ${editable ? '<div class="row end" style="margin-top:8px"><button class="btn btn-sm btn-ghost" data-act="spot-reset">Reset spotlight</button></div>' : ''}`;
}
export function renderScene(A) {
  const S = A.S;
  const ini = S.room.initiative;
  const d = S.sceneDraft;
  const scene = `
    <div class="sub">Scene<span class="grow"></span>${S.room.scene.updatedAt ? `<span class="dim">sent ${ago(S.room.scene.updatedAt)}</span>` : ''}</div>
    <label class="field"><span>Title</span><input data-bind="scene:title" value="${esc(d.title)}" placeholder="Where are we, what's at stake?" id="scene-title"></label>
    <label class="field"><span>Notes (shared with the table)</span><textarea data-bind="scene:notes" rows="3" placeholder="Two sharp details and the clock that is ticking">${esc(d.notes)}</textarea></label>
    <div class="row end" style="margin-top:8px"><button class="btn btn-magenta" data-act="scene-send" id="btn-scene-send">${icon('bolt')} Broadcast scene</button></div>`;
  const add = S.iniForm;
  const initiative = `
    <div class="sub">Initiative · 1d10 + REF<span class="grow"></span></div>
    <div class="ini-head">
      <span class="round" id="ini-round">${ini.active ? `ROUND ${ini.round}` : 'NOT STARTED'}</span>
      <span class="grow"></span>
      <button class="btn btn-sm" data-act="ini-prev" aria-label="Previous turn">${icon('prev')}</button>
      <button class="btn btn-sm btn-primary" data-act="ini-next" id="btn-ini-next">${icon('next')} ${ini.active ? 'Next' : 'Start'}</button>
    </div>
    <div class="row wrap" style="margin-top:8px">
      <button class="btn btn-sm" data-act="ini-add-players" id="btn-ini-add-players">${icon('room')} Add players</button>
      <button class="btn btn-sm" data-act="ini-roll-all" id="btn-ini-roll-all">${icon('dice')} Roll all</button>
      <button class="btn btn-sm" data-act="ini-sort">Sort</button>
      <button class="btn btn-sm btn-ghost" data-act="ini-end">End combat</button>
      <button class="btn btn-sm btn-ghost btn-danger" data-act="ini-clear">Clear</button>
    </div>
    ${initiativeList(ini, true)}
    <div class="addform">
      <input data-bind="ini:name" value="${esc(add.name)}" placeholder="${add.kind === 'mook' ? 'Squad name' : 'NPC name'}" aria-label="Name" id="ini-name">
      <input type="number" data-bind="ini:ref" value="${esc(add.ref)}" placeholder="REF" aria-label="REF">
      <input type="number" data-bind="ini:${add.kind === 'mook' ? 'count' : 'mods'}" value="${esc(add.kind === 'mook' ? add.count : add.mods)}" placeholder="${add.kind === 'mook' ? 'Count' : 'Mods'}" aria-label="${add.kind === 'mook' ? 'Count' : 'Mods'}">
      <button class="btn btn-sm" data-act="ini-add" id="btn-ini-add">${icon('plus')}</button>
    </div>
    <div class="seg" style="margin-top:6px">${[['npc', 'NPC'], ['mook', 'Mook squad']].map(([v, l]) => `<button class="${add.kind === v ? 'on' : ''}" data-act="ini-kind" data-v="${v}">${l}</button>`).join('')}</div>`;
  const spotlight = `<div class="sub">Spotlight (out of combat)<span class="grow"></span></div>${spotlightView(A, true)}`;
  const rulings = `
    <div class="sub">Session rulings<span class="grow"></span></div>
    <textarea data-bind="rulings:text" rows="3" placeholder="For tonight we're ruling... (check the book after)">${esc(S.rulings)}</textarea>
    <button class="btn btn-big" style="margin-top:10px" data-act="summary" id="btn-summary">${icon('summary')} Copy session state summary</button>`;
  return scene + initiative + spotlight + rulings;
}

/* ---------- Reference drawer (GM): built-in Field Guide + private packs ---------- */
export function refPacks(A) {
  // Built-in guide first, then the GM's private local packs. The built-in pack is never stored.
  return [fieldGuidePack(), ...(A.S.packs || []).filter((p) => p && !p.builtIn && p.id !== FIELD_GUIDE_ID)];
}
export function renderRef(A) {
  const S = A.S;
  const packs = S.packs;
  const all = refPacks(A);
  // Your own private notes win ties against the built-in guide, so private results keep their old order.
  const results = searchPacks(all, S.refQuery, 400).sort((a, b) => b.score - a.score || (a.pack.builtIn ? 1 : 0) - (b.pack.builtIn ? 1 : 0) || a.entry.title.localeCompare(b.entry.title)).slice(0, 40);
  const h = S.room.handout;
  const drop = `<div class="drop" id="drop" data-drop>
      <div>${icon('upload')} Drop private <b>.json</b> / <b>.md</b> packs here</div>
      <div class="small dim">Stored only in this browser (IndexedDB). Only snippets you share leave this device.</div>
      <label class="btn btn-sm">Choose files<input type="file" id="file-pack" accept=".json,.md,.markdown,.txt,application/json,text/markdown" multiple hidden></label>
    </div>`;
  const builtin = `<div class="packs" id="builtin-pack-row"><span class="pack pack-builtin" data-pack="${FIELD_GUIDE_ID}"><button class="pack-open" data-act="guide-open" data-v="ref" title="Open the Field Guide">${icon('sheet')} ${esc(FIELD_GUIDE_NAME.replace('EdgeTable ', ''))}</button> <span class="dim">· ${fieldGuidePack().entries.length}</span><span class="src-tag src-builtin">Built-in · Original</span></span></div>`;
  const list = packs.length
    ? `<div class="packs" id="pack-list">${packs.map((p) => `<span class="pack" data-pack="${esc(p.id)}">${esc(p.name)} <span class="dim">· ${p.entries.length}</span><span class="src-tag src-private">Private · Local only</span><button data-act="pack-del" data-v="${esc(p.id)}" title="Delete pack" aria-label="Delete pack ${esc(p.name)}">${icon('x')}</button></span>`).join('')}</div>`
    : '<p class="small dim" id="no-private-packs" style="margin-top:8px">No private packs yet. The built-in Field Guide above is ready to use; import your own notes as JSON or Markdown any time.</p>';
  const active = h ? `<div class="luckchip" style="margin-top:10px">${icon('share')}<span class="grow">Showing: <b>${esc(h.title)}</b></span><button class="btn btn-xs" data-act="handout-clear" id="btn-handout-clear">Clear for all</button></div>` : '';
  const search = `<div class="row" style="margin-top:10px"><input data-bind="ref:q" value="${esc(S.refQuery)}" placeholder="Search the Field Guide and your packs" id="ref-search" type="search"></div>`;
  const res = `<div class="refresults" id="ref-results">${results.length ? results.map(({ pack, entry }) => {
        const key = `${pack.id}::${entry.id}`;
        const open = !!S.refOpen[key];
        const bi = !!pack.builtIn;
        const src = bi ? `<span class="src-tag src-builtin">Built-in · Original</span>` : `<span class="src-tag src-private">Private · Local only</span>`;
        return `<div class="refentry ${open ? 'open' : ''} ${bi ? 'ref-builtin' : 'ref-private'}" data-ref="${esc(key)}" data-src="${bi ? 'builtin' : 'private'}">
          <button class="rt" data-act="ref-toggle" data-v="${esc(key)}"><div class="t">${esc(entry.title)}</div>
            ${open ? '' : `<div class="s">${esc(snippet(entry.body, S.refQuery))}</div>`}
            <div class="tags">${src}<span>${esc(bi ? categoryLabel(entry.category) : pack.name)}</span>${(entry.tags || []).map((t) => `<span>${esc(t)}</span>`).join('')}</div></button>
          ${open ? `<div class="refbody"><div class="md" data-refbody="${esc(key)}">${md(entry.body) || '<p class="dim">(empty)</p>'}</div>
            <div class="row wrap" style="margin-top:8px"><button class="btn btn-sm btn-magenta" data-act="share-entry" data-v="${esc(key)}">${icon('share')} Share to room</button>
            <button class="btn btn-sm" data-act="share-selection" data-v="${esc(key)}" title="Select text above first">Share selection</button></div></div>` : ''}
        </div>`;
      }).join('') : '<div class="empty">No matches.</div>'}</div>`;
  return drop + builtin + list + active + search + res;
}

/* ---------- Built-in Field Guide modal ---------- */
export function renderFieldGuide(A, G) {
  if (!G || !G.open) return '';
  const canShare = A.isGM() && A.S.mode !== 'home';
  const entries = filterGuide(G.query, G.category);
  const counts = Object.fromEntries(FIELD_GUIDE_CATEGORIES.map((c) => [c.id, filterGuide(G.query, c.id).length]));
  const pills = [{ id: 'all', label: 'All' }, ...FIELD_GUIDE_CATEGORIES].map((c) => {
    const n = c.id === 'all' ? filterGuide(G.query, 'all').length : counts[c.id];
    const on = (G.category || 'all') === c.id;
    return `<button type="button" class="fg-pill ${on ? 'on' : ''}" data-act="guide-cat" data-v="${c.id}" aria-pressed="${on}" id="fg-cat-${c.id}">${esc(c.label)} <small>${n}</small></button>`;
  }).join('');
  const cards = entries.length ? entries.map((e) => {
    const open = !!G.openIds[e.id];
    return `<article class="fg-card ${open ? 'open' : ''}" data-guide-entry="${esc(e.id)}">
      <button type="button" class="fg-card-head" data-act="guide-toggle" data-v="${esc(e.id)}" aria-expanded="${open}">
        <span class="fg-cat">${esc(categoryLabel(e.category))}</span>
        <span class="fg-title">${esc(e.title)}</span>
        <span class="fg-chev" aria-hidden="true">${open ? '−' : '+'}</span>
      </button>
      ${open ? `<div class="fg-body-md md">${md(e.body)}</div>` : `<p class="fg-snip">${esc(snippet(e.body.replace(/[*_`#]+/g, ''), G.query, 130))}</p>`}
      ${canShare ? `<div class="fg-card-actions"><button type="button" class="btn btn-sm btn-magenta fg-share" data-act="guide-share" data-v="${esc(e.id)}">${icon('share')} Share Handout</button></div>` : ''}
    </article>`;
  }).join('') : '<div class="empty" id="fg-empty">No guide entries match. Try another word or tap <b>All</b>.</div>';
  return `<div class="wz-back fg-back" id="field-guide" data-act-backdrop="guide-close">
    <div class="wz-panel fg-panel" role="dialog" aria-modal="true" aria-labelledby="fg-heading">
      <div class="wz-head fg-head"><div class="grow"><h2 id="fg-heading">Field Guide</h2><div class="small muted">${esc(FIELD_GUIDE_NAME)} · <span class="src-tag src-builtin">Built-in · Original</span></div></div>
        <button type="button" class="iconbtn" id="fg-close" data-act="guide-close" aria-label="Close Field Guide">×</button></div>
      <div class="fg-tools">
        <input id="fg-search" type="search" data-guide-search value="${esc(G.query)}" placeholder="Search rules, gear, enemies, gigs…" aria-label="Search the Field Guide" autocomplete="off">
        <div class="fg-pills" id="fg-pills" role="group" aria-label="Categories">${pills}</div>
      </div>
      <div class="fg-list" id="fg-list"><div class="fg-count small muted" id="fg-count">${entries.length} ${entries.length === 1 ? 'entry' : 'entries'}${canShare ? ' · Share Handout beams an entry to your players' : ''}</div>${cards}</div>
      <div class="wz-foot fg-foot"><span class="small dim grow">Original EdgeTable rules &amp; setting for Chrome Harbor. © 2026 Superdooperman</span><button type="button" class="btn btn-sm" data-act="guide-close">Close</button></div>
    </div>
  </div>`;
}

/* ---------- Room ---------- */
export function renderRoom(A) {
  const S = A.S;
  const me = A.me();
  let top;
  if (A.isSolo()) {
    top = `<div class="sub">Solo table<span class="grow"></span></div>
      <p class="muted">Offline. Nothing leaves this device. Add bot companions on the sheet; they show up in the GM glance and initiative.</p>
      <div class="row wrap"><button class="btn btn-sm" data-act="new-bot">${icon('bot')} Add bot companion</button></div>`;
  } else {
    const clients = Object.values(S.room.clients).sort((a, b) => (a.role === 'gm' ? -1 : 0) - (b.role === 'gm' ? -1 : 0) || a.name.localeCompare(b.name));
    top = `<div class="sub">Room<span class="grow"></span><span class="dim">${esc(A.transportLabel())}</span></div>
      <div class="row between wrap"><div class="roomcode" id="room-code">${esc(S.code)}</div><button class="btn btn-sm" data-act="copy-invite" id="btn-copy-invite">${icon('link')} Copy invite</button></div>
      <div class="invite mono" id="invite-link">${esc(A.inviteLink())}</div>${hintHTML(A.hintsOn(), 'room')}
      <div class="sub">At the table · ${clients.filter((c) => c.online).length} online<span class="grow"></span></div>
      <div class="roster" id="roster">${clients.length ? clients.map((c) => {
        const sh = S.room.sheets[c.clientId];
        return `<div class="who-row"><span class="dot ${c.online ? 'on' : 'off'}"></span><span class="nm">${esc(c.name)}${c.clientId === me.clientId ? ' <span class="dim">(you)</span>' : ''}</span>${sh && sh.summary ? `<span class="ch">${esc(sh.summary.handle)}</span>` : ''}${c.role === 'gm' ? '<span class="badge b-gm">GM</span>' : ''}</div>`;
      }).join('') : '<div class="empty">Connecting…</div>'}</div>`;
  }
  let player = '';
  if (!A.isGM()) {
    const sc = S.room.scene;
    player = `<div class="sub">Scene<span class="grow"></span></div>
      ${sc.title || sc.notes ? `<div class="box"><div style="font-weight:800;color:var(--yellow)" id="player-scene-title">${esc(sc.title || 'Untitled scene')}</div>${sc.notes ? `<div class="md small">${md(sc.notes)}</div>` : ''}</div>` : '<div class="empty">The GM hasn’t set a scene yet.</div>'}
      <div class="sub">Initiative${S.room.initiative.active ? ` · round ${S.room.initiative.round}` : ''}<span class="grow"></span></div>
      ${initiativeList(S.room.initiative, false)}
      <div class="sub">Spotlight<span class="grow"></span></div>
      ${spotlightView(A, false)}
      ${S.room.handout ? `<button class="btn btn-sm" style="margin-top:10px" data-act="handout-show">${icon('eye')} Show handout</button>` : ''}`;
  }
  const tools = `<div class="sub">Session<span class="grow"></span></div>
    <div class="row wrap">
      <button class="btn btn-sm" data-act="summary">${icon('summary')} State summary</button>
      <button class="btn btn-sm" data-act="settings">${icon('gear')} Settings &amp; backup</button>
      <button class="btn btn-sm btn-danger" data-act="leave">${icon('exit')} Leave</button>
    </div>
    <p class="small dim" style="margin-top:10px">${esc(RULESETS[A.ruleset()].label)} · ${A.lethality() === 'classic' ? 'Classic' : 'Cinematic (forgiving)'} lethality${A.isGM() ? '' : ' (set by the GM)'} · you are <b>${esc(me.name)}</b>${A.isGM() ? ' (GM)' : ''}</p>`;
  return top + player + tools;
}

/* ---------- Handout overlay ---------- */
export function renderHandout(A) {
  const h = A.S.room.handout;
  if (!h) return '';
  return `<div class="hh"><div class="grow"><div class="hk">${icon('share')} Handout from the GM</div><h3 id="handout-title">${esc(h.title)}</h3></div>
      <button class="iconbtn" data-act="handout-hide" aria-label="Hide handout">${icon('x')}</button></div>
    <div class="hb md" id="handout-body">${md(h.body)}</div>
    <div class="hf"><span class="muted">${esc(h.source || '')} · in memory only</span>${A.isGM() ? '<button class="btn btn-sm btn-danger" data-act="handout-clear">Clear for all</button>' : ''}<button class="btn btn-sm" data-act="handout-hide">Hide</button></div>`;
}
