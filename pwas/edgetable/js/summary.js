/* EdgeTable "Copy Session State Summary" Markdown builder. © 2026 Superdooperman */
import { LOCATIONS, LOC_SHORT, RULESETS, LETHALITY } from './rules.js';
import { activeAndOnDeck } from './protocol.js';

const esc = (s) => String(s ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ');
const time = (ts) => { const d = new Date(ts); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };

/**
 * rows: [{handle, role, woundModel, woundLabel, wounds, hp, hpLabel, sp, luck, luckMax, humanity, humanityMax, online}]
 */
export function buildSessionSummary({ roomCode = null, ruleset = 'cp2020', lethality = 'cinematic', scene = {}, rows = [], initiative = null, spotlight = null, log = [], rulings = '', now = Date.now() } = {}) {
  const L = [];
  const date = new Date(now);
  L.push(`# EdgeTable Session Summary (${date.toISOString().slice(0, 10)} ${time(now)})`);
  L.push('');
  L.push(`- **Table:** ${roomCode ? `Room ${roomCode}` : 'Solo'}`);
  L.push(`- **Ruleset:** ${(RULESETS[ruleset] || RULESETS.cp2020).label} · **Lethality:** ${(LETHALITY[lethality] || LETHALITY.cinematic).label}`);
  L.push('');
  L.push('## Scene');
  L.push(`**${scene && scene.title ? scene.title : 'Untitled scene'}**`);
  if (scene && scene.notes) { L.push(''); L.push(scene.notes.trim()); }
  L.push('');
  L.push('## Characters');
  if (!rows.length) L.push('_No characters at the table._');
  else {
    L.push(`| Handle | Role | Wounds / HP | SP (${LOCATIONS.map((l) => LOC_SHORT[l]).join('/')}) | Luck | Humanity |`);
    L.push('| --- | --- | --- | --- | --- | --- |');
    for (const r of rows) {
      const wound = r.woundModel === 'hp' ? `${r.hp.current}/${r.hp.max} HP (${r.hpLabel})` : `${r.woundLabel} (${r.wounds}/40)`;
      const sp = LOCATIONS.map((l) => (r.sp && r.sp[l]) || 0).join('/');
      L.push(`| ${esc(r.handle)}${r.isBot ? ' (bot)' : ''} | ${esc(r.role || '-')} | ${wound} | ${sp} | ${r.luck}/${r.luckMax} | ${r.humanity}/${r.humanityMax} |`);
    }
  }
  L.push('');
  const ini = initiative || { combatants: [] };
  L.push(`## Initiative${ini.active ? ` (Round ${ini.round})` : ''}`);
  if (!ini.combatants || !ini.combatants.length) L.push('_No combat running._');
  else {
    const { active, onDeck } = activeAndOnDeck(ini);
    ini.combatants.forEach((c, i) => {
      const mark = active && c.id === active.id ? ' **← active**' : onDeck && c.id === onDeck.id ? ' _(on deck)_' : '';
      L.push(`${i + 1}. ${esc(c.name)}${c.kind === 'mook' && c.count > 1 ? ` ×${c.count}` : ''}: ${c.init == null ? '–' : c.init}${mark}`);
    });
  }
  L.push('');
  L.push('## Spotlight');
  const sp = spotlight || { acted: {} };
  const byId = new Map(rows.map((r) => [r.key || r.id, r]));
  const lastRow = sp.last ? byId.get(sp.last) : null;
  L.push(`- Last acted: ${lastRow ? lastRow.handle : sp.last ? sp.last : 'nobody yet'}`);
  const notYet = rows.filter((r) => !(sp.acted || {})[r.key || r.id]).map((r) => r.handle);
  L.push(`- Hasn't acted this scene: ${notYet.length ? notYet.join(', ') : 'everyone has had a turn'}`);
  L.push('');
  L.push('## Recent notable rolls');
  const rolls = (log || []).filter((e) => e.kind !== 'event' && e.kind !== 'scene' && !e.secret);
  const notable = rolls.filter((e) => e.crit || e.fumble);
  const recent = rolls.slice(-8);
  const pick = [...new Map([...notable.slice(-6), ...recent].map((e) => [e.id, e])).values()].sort((a, b) => a.ts - b.ts);
  if (!pick.length) L.push('_No rolls yet._');
  pick.forEach((e) => {
    const flag = e.crit ? ' **CRIT**' : e.fumble ? ' **FUMBLE**' : '';
    L.push(`- ${time(e.ts)} ${esc(e.who)}: ${esc(e.label)}: ${esc(e.breakdown)}${e.luck ? ` (Luck ${e.luck})` : ''}${flag}`);
  });
  L.push('');
  L.push('## Session rulings');
  L.push(rulings && rulings.trim() ? rulings.trim() : '_None logged._');
  L.push('');
  return L.join('\n');
}
