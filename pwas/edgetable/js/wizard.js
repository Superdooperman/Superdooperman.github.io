/* EdgeTable Character Builder Wizard. © 2026 Superdooperman
 * A guided 5-step builder for players who have never made a cyberpunk character:
 * 1 Role, 2 Stats, 3 Skills, 4 Gear, 5 Review. All role summaries, skill lists, gear kits,
 * handles and Street Spark lines are original text written for EdgeTable (no book content).
 * Pure state + math + HTML rendering; app.js wires it to storage, the roster and Solo mode. */
import { STATS, LOCATIONS, blankCharacter, normalizeCharacter, uid } from './rules.js';
import { roleIcon } from './tokens.js';
import { esc } from './ui.js';
import { rollDie, defaultRng } from './dice.js';

export const WIZARD_STEPS = ['Role', 'Stats', 'Skills', 'Gear', 'Review'];
export const STAT_POINTS = 60;
export const STAT_MIN = 2;
export const STAT_MAX = 10;
export const ROLL_MIN = 3;
export const CAREER_POINTS = 40;
export const SKILL_MAX = 10;

export const STAT_INFO = {
  INT: 'Thinking, memory, spotting clues',
  REF: 'Aim, dodging, quick reactions',
  TECH: 'Fixing, building, using gadgets',
  COOL: 'Nerve, calm under pressure',
  ATTR: 'Looks, style, first impressions',
  LUCK: 'Spend before rolls for +1',
  MA: 'Speed and movement',
  BODY: 'Toughness, strength, staying up',
  EMP: 'Reading people & Humanity',
};

/* ---------- roles (icon = one of EdgeTable's existing mini glyphs) ---------- */
export const ROLES = [
  { id: 'solo', label: 'Solo', icon: 'solo', summary: 'Hired muscle and bodyguard. Best at fighting and staying alive.', special: 'Combat Sense' },
  { id: 'netrunner', label: 'Netrunner', icon: 'netrunner', summary: 'Hacker who slips into cameras, locks and networks from a deck.', special: 'Interface' },
  { id: 'techie', label: 'Techie', icon: 'techie', summary: 'Builder and fixer of machines, weapons and cyberware.', special: 'Jury Rig' },
  { id: 'fixer', label: 'Fixer', icon: 'fixer', summary: 'Deal-maker who knows everyone and can get anything, for a price.', special: 'Street Contacts' },
  { id: 'medtech', label: 'Medtech', icon: 'medtech', summary: 'Street doctor who patches up the crew after a bad night.', special: 'Medical Tech' },
  { id: 'rocker', label: 'Rocker', icon: 'rocker', summary: 'Performer and rabble-rouser who moves crowds with words and music.', special: 'Charismatic Lead' },
  { id: 'nomad', label: 'Nomad', icon: 'nomad', summary: 'Road-family driver and scout. Knows vehicles and the badlands.', special: 'Family Ties' },
  { id: 'media', label: 'Media', icon: 'drone', summary: 'Reporter chasing the truth with a camera, a drone and nerve.', special: 'Credibility' },
  { id: 'exec', label: 'Exec', icon: 'corp', summary: 'Corporate climber with money, influence and a team on call.', special: 'Resources' },
  { id: 'law', label: 'Law Enforcer', icon: 'mook', summary: 'Cop or hired security who keeps order, bends it, or both.', special: 'Authority' },
];
export const ROLE_IDS = ROLES.map((r) => r.id);
export const roleById = (id) => ROLES.find((r) => r.id === id) || ROLES[0];

const S9 = (a) => Object.fromEntries(STATS.map((s, i) => [s, a[i]]));
/* Recommended 60-point spreads, tailored per role. Order: INT REF TECH COOL ATTR LUCK MA BODY EMP */
export const STAT_PRESETS = {
  solo: S9([6, 9, 4, 8, 5, 6, 7, 8, 7]),
  netrunner: S9([9, 7, 8, 6, 5, 6, 5, 5, 9]),
  techie: S9([8, 6, 9, 6, 5, 6, 5, 6, 9]),
  fixer: S9([7, 6, 5, 8, 7, 7, 6, 6, 8]),
  medtech: S9([8, 6, 9, 6, 6, 6, 5, 6, 8]),
  rocker: S9([6, 6, 5, 8, 9, 7, 6, 5, 8]),
  nomad: S9([6, 8, 7, 7, 5, 6, 8, 8, 5]),
  media: S9([8, 6, 6, 7, 7, 6, 6, 5, 9]),
  exec: S9([8, 6, 5, 8, 8, 6, 5, 5, 9]),
  law: S9([7, 8, 5, 8, 6, 6, 6, 8, 6]),
};

const k = (name, stat, level) => ({ name, stat, level });
/* Role starter skills: career skills first (the role's own training), then pickup skills. */
export const ROLE_SKILLS = {
  solo: [k('Sidearm', 'REF', 6), k('Brawling', 'REF', 4), k('Awareness', 'INT', 4), k('Athletics', 'REF', 3), k('Streetwise', 'COOL', 4), k('Intimidate', 'COOL', 4), k('Stealth', 'COOL', 3), k('First Aid', 'TECH', 2)],
  netrunner: [k('Interface', 'INT', 6), k('Electronics', 'TECH', 5), k('Cyberdeck Repair', 'TECH', 3), k('Awareness', 'INT', 4), k('Sidearm', 'REF', 3), k('Stealth', 'COOL', 3), k('Streetwise', 'COOL', 3), k('Education', 'INT', 3)],
  techie: [k('Basic Tech', 'TECH', 6), k('Electronics', 'TECH', 5), k('Weapon Tech', 'TECH', 4), k('Cybertech', 'TECH', 3), k('Education', 'INT', 3), k('Awareness', 'INT', 3), k('Sidearm', 'REF', 3), k('Streetwise', 'COOL', 2)],
  fixer: [k('Streetwise', 'COOL', 6), k('Persuasion', 'COOL', 5), k('Trading', 'COOL', 4), k('Forgery', 'TECH', 3), k('Awareness', 'INT', 4), k('Human Perception', 'EMP', 4), k('Sidearm', 'REF', 3), k('Wardrobe & Style', 'ATTR', 3)],
  medtech: [k('First Aid', 'TECH', 6), k('Medical Tech', 'TECH', 5), k('Diagnose', 'INT', 4), k('Pharmaceuticals', 'TECH', 3), k('Human Perception', 'EMP', 4), k('Awareness', 'INT', 3), k('Sidearm', 'REF', 2), k('Streetwise', 'COOL', 3)],
  rocker: [k('Perform', 'ATTR', 6), k('Persuasion', 'COOL', 4), k('Wardrobe & Style', 'ATTR', 4), k('Streetwise', 'COOL', 4), k('Human Perception', 'EMP', 4), k('Awareness', 'INT', 3), k('Brawling', 'REF', 3), k('Sidearm', 'REF', 2)],
  nomad: [k('Drive', 'REF', 6), k('Motorcycle', 'REF', 4), k('Basic Tech', 'TECH', 4), k('Survival', 'INT', 3), k('Awareness', 'INT', 4), k('Sidearm', 'REF', 4), k('Brawling', 'REF', 3), k('Streetwise', 'COOL', 3)],
  media: [k('Reporting', 'INT', 6), k('Streetwise', 'COOL', 4), k('Human Perception', 'EMP', 4), k('Persuasion', 'COOL', 4), k('Photography', 'TECH', 4), k('Awareness', 'INT', 4), k('Stealth', 'COOL', 3), k('Sidearm', 'REF', 2)],
  exec: [k('Persuasion', 'COOL', 5), k('Etiquette', 'COOL', 5), k('Human Perception', 'EMP', 4), k('Wardrobe & Style', 'ATTR', 4), k('Education', 'INT', 4), k('Awareness', 'INT', 3), k('Sidearm', 'REF', 3), k('Streetwise', 'COOL', 2)],
  law: [k('Sidearm', 'REF', 5), k('Interrogation', 'COOL', 5), k('Awareness', 'INT', 4), k('Athletics', 'REF', 4), k('Brawling', 'REF', 3), k('Streetwise', 'COOL', 4), k('Drive', 'REF', 3), k('First Aid', 'TECH', 2)],
};

/* ---------- starter loadout kits (original names) ---------- */
const ARMOR = {
  jacket: { Head: 10, Torso: 11, 'Right Arm': 10, 'Left Arm': 10, 'Right Leg': 0, 'Left Leg': 0 },
  vest: { Head: 0, Torso: 12, 'Right Arm': 0, 'Left Arm': 0, 'Right Leg': 0, 'Left Leg': 0 },
  suit: { Head: 0, Torso: 7, 'Right Arm': 7, 'Left Arm': 7, 'Right Leg': 7, 'Left Leg': 7 },
  heavy: { Head: 14, Torso: 16, 'Right Arm': 14, 'Left Arm': 14, 'Right Leg': 14, 'Left Leg': 14 },
  leathers: { Head: 4, Torso: 10, 'Right Arm': 10, 'Left Arm': 10, 'Right Leg': 10, 'Left Leg': 10 },
  coat: { Head: 0, Torso: 11, 'Right Arm': 11, 'Left Arm': 11, 'Right Leg': 0, 'Left Leg': 0 },
};
const W = (name, skill, damage, ammo) => ({ name, skill, damage, ammo, ammoMax: ammo });
const KIT = (id, name, blurb, weapon, armor, gear) => ({ id, name, blurb, weapon, armor: { ...ARMOR[armor] }, gear });

export const STREET_KITS = [
  KIT('enforcer', 'Street Enforcer', 'Hits hard and walks away. Heavy sidearm and plated armor.', W('Heavy sidearm', 'Sidearm', '2d6+1', 10), 'heavy', 'Plated armor suit · Med-patch x2 · Zip ties'),
  KIT('ghost', 'Ghost Operator', 'Quiet and quick. Light pistol, soft armor, tools for slipping in.', W('Light pistol', 'Sidearm', '1d6+1', 12), 'leathers', 'Armored leathers · Lockpick set · Burner phone'),
  KIT('patch', 'Tech & Patch', 'Keeps the crew running. Compact pistol plus repair and medical kits.', W('Compact pistol', 'Sidearm', '1d6+2', 8), 'jacket', 'Armored jacket · Tool kit · Med-kit · Flashlight'),
];
export const ROLE_KITS = {
  solo: KIT('role', 'Solo Kit', 'The classic hired gun: heavy sidearm, combat knife, armored jacket.', W('Heavy sidearm', 'Sidearm', '2d6+1', 10), 'jacket', 'Armored jacket · Combat knife (1d6) · Med-patch x2'),
  netrunner: KIT('role', 'Netrunner Kit', 'Deck, cables and a light pistol, just in case.', W('Light pistol', 'Sidearm', '1d6+1', 12), 'jacket', 'Armored jacket · Cyberdeck and cables · Signal jammer'),
  techie: KIT('role', 'Techie Kit', 'Tools for everything, and a compact pistol for trouble.', W('Compact pistol', 'Sidearm', '1d6+2', 8), 'jacket', 'Armored jacket · Tool kit · Spare parts box · Soldering iron'),
  fixer: KIT('role', 'Fixer Kit', 'Sharp clothes, a hidden pistol and cash for deals.', W('Holdout pistol', 'Sidearm', '1d6', 6), 'suit', 'Lined suit jacket · Prepaid credstick · Burner phone x2'),
  medtech: KIT('role', 'Medtech Kit', 'A med-kit that saves lives, and a stun baton for self-defense.', W('Stun baton', 'Melee', '1d6', 0), 'jacket', 'Armored jacket · Med-kit · Trauma bag · Med-patch x4'),
  rocker: KIT('role', 'Rocker Kit', 'Stage gear, loud style and a compact pistol.', W('Compact pistol', 'Sidearm', '1d6+2', 8), 'leathers', 'Armored leathers · Pocket amp · Stage outfit'),
  nomad: KIT('role', 'Nomad Kit', 'Shotgun, riding leathers and a tough road bike.', W('Pump shotgun', 'Shoulder Arms', '4d6', 6), 'leathers', 'Riding leathers · Road bike · Tow cable · Toolkit'),
  media: KIT('role', 'Media Kit', 'Camera, drone and a light pistol for bad neighborhoods.', W('Light pistol', 'Sidearm', '1d6+1', 12), 'coat', 'Armored coat · Camera · Pocket drone · Press badge'),
  exec: KIT('role', 'Exec Kit', 'Tailored armor, a sleek pistol and corporate pull.', W('Sleek pistol', 'Sidearm', '2d6', 10), 'suit', 'Armored suit · Corporate ID · Credstick · Earpiece comm'),
  law: KIT('role', 'Law Enforcer Kit', 'Service pistol, vest and cuffs.', W('Service pistol', 'Sidearm', '2d6+1', 12), 'vest', 'Armored vest · Cuffs · Badge · Radio'),
};
/** The third versatile kit is offered instead of Street Enforcer when the role kit is already the heavy one. */
export function kitsForRole(roleId) {
  const role = ROLE_KITS[roleById(roleId).id];
  const street = role.armor.Torso >= 16 || role.weapon.name === 'Heavy sidearm' ? [STREET_KITS[1], STREET_KITS[2]] : STREET_KITS.slice(0, 2);
  return [role, ...street];
}

/* ---------- original street handles + Street Spark lines ---------- */
export const HANDLES = ['Static', 'Rivet', 'Halo', 'Marrow', 'Nyx', 'Cinder', 'Vector', 'Juno', 'Patch', 'Sable', 'Onyx', 'Drift', 'Echo', 'Lumen', 'Riot', 'Sparrow', 'Knuckles', 'Vesper', 'Zero', 'Torque', 'Mika', 'Ash', 'Proxy', 'Talon', 'Indigo', 'Chrome', 'Fable', 'Rook', 'Sizzle', 'Wren'];
export const SPARKS = {
  background: [
    'Grew up in a stacked housing block where the elevators never worked.',
    'Raised by a road family that never stayed in one city for long.',
    'Former corporate intern who walked out with a borrowed access badge.',
    'Spent years fixing machines in a scrapyard on the edge of the sprawl.',
    'Ran with a street crew until a job went wrong and the crew scattered.',
    'Came to the city on a cargo ship with one bag and a borrowed name.',
  ],
  motivation: [
    'Wants enough money to buy a way out of the sprawl.',
    'Looking for the person who sold out their old crew.',
    'Protects a younger sibling who depends on them.',
    'Chasing a story, a score or a secret worth the risk.',
    'Trying to pay off a debt to a very patient fixer.',
    'Wants to be remembered as a legend on these streets.',
  ],
  ties: [
    'Contact: a noodle-stall owner who hears every rumor.',
    'Rival: a smug courier who always gets there first.',
    'Contact: a retired solo who owes them one favor.',
    'Rival: a corporate fixer who wants them gone.',
    'Contact: a back-alley medic who never asks questions.',
    'Rival: an old friend who now works for the other side.',
  ],
};

const pick = (arr, rng) => arr[Math.min(arr.length - 1, Math.floor(rng() * arr.length))];
export function randomHandle(rng = defaultRng) { return pick(HANDLES, rng); }
export function rollSpark(rng = defaultRng) {
  return `Background: ${pick(SPARKS.background, rng)}\nMotivation: ${pick(SPARKS.motivation, rng)}\n${pick(SPARKS.ties, rng)}`;
}

/* ---------- stat math ---------- */
export const statSum = (stats) => STATS.reduce((n, s) => n + (Number(stats[s]) || 0), 0);
export const pointsLeft = (stats) => STAT_POINTS - statSum(stats);
export function rollStats(rng = defaultRng) {
  const out = {};
  STATS.forEach((s) => { out[s] = Math.max(ROLL_MIN, Math.min(STAT_MAX, rollDie(10, rng))); });
  return out;
}
export function adjustStat(W, stat, delta) {
  if (!STATS.includes(stat)) return W;
  const cur = Number(W.stats[stat]) || STAT_MIN;
  const next = cur + delta;
  if (next < STAT_MIN || next > STAT_MAX) return W;
  if (delta > 0 && pointsLeft(W.stats) <= 0) return W;
  W.stats = { ...W.stats, [stat]: next };
  return W;
}

/* ---------- skill math ---------- */
export const pickupPoints = (stats) => (Number(stats.INT) || 0) + (Number(stats.REF) || 0);
export const skillBudget = (stats) => CAREER_POINTS + pickupPoints(stats);
export const skillSpent = (skills) => skills.reduce((n, s) => n + (Number(s.level) || 0), 0);
export const skillPointsLeft = (W) => skillBudget(W.stats) - skillSpent(W.skills);
export function roleDefaultSkills(roleId) { return ROLE_SKILLS[roleById(roleId).id].map((s) => ({ ...s })); }
export function adjustSkill(W, idx, delta) {
  const s = W.skills[idx]; if (!s) return W;
  const next = (Number(s.level) || 0) + delta;
  if (next < 0 || next > SKILL_MAX) return W;
  if (delta > 0 && skillPointsLeft(W) <= 0) return W;
  W.skills = W.skills.map((x, i) => (i === idx ? { ...x, level: next } : x));
  return W;
}
export function addCustomSkill(W, name, stat = 'INT') {
  const n = String(name || '').trim().slice(0, 60);
  if (!n) return false;
  if (W.skills.some((s) => s.name.toLowerCase() === n.toLowerCase())) return false;
  W.skills = [...W.skills, { name: n, stat: STATS.includes(stat) ? stat : 'INT', level: 0, custom: true }];
  return true;
}

/* ---------- wizard state ---------- */
export function newWizard(source = 'home') {
  const W = {
    open: true, source, step: 1, maxStep: 1, handle: '', roleId: 'solo', color: '#18f0ff',
    statMode: 'recommended', stats: { ...STAT_PRESETS.solo }, rolled: false,
    skills: roleDefaultSkills('solo'), customName: '', customStat: 'INT',
    kitId: 'role', weaponName: '', weaponDamage: '', torsoSP: null, spark: '',
  };
  applyKit(W, 'role');
  return W;
}

export function setRole(W, roleId) {
  const r = roleById(roleId);
  const changed = r.id !== W.roleId;
  W.roleId = r.id;
  if (changed && W.statMode === 'recommended') W.stats = { ...STAT_PRESETS[r.id] };
  if (changed) { W.skills = roleDefaultSkills(r.id); applyKit(W, 'role'); }
  return W;
}
export function setStatMode(W, mode, rng = defaultRng) {
  W.statMode = ['recommended', 'buy', 'roll'].includes(mode) ? mode : 'recommended';
  if (W.statMode === 'recommended') W.stats = { ...STAT_PRESETS[W.roleId] };
  if (W.statMode === 'roll' && !W.rolled) { W.stats = rollStats(rng); W.rolled = true; }
  return W;
}
export function rerollStats(W, rng = defaultRng) { W.stats = rollStats(rng); W.rolled = true; W.statMode = 'roll'; return W; }

export function applyKit(W, kitId) {
  const kits = kitsForRole(W.roleId);
  const kit = kits.find((x) => x.id === kitId) || kits[0];
  W.kitId = kit.id;
  W.weaponName = kit.weapon.name;
  W.weaponDamage = kit.weapon.damage;
  W.torsoSP = kit.armor.Torso;
  return W;
}
export const currentKit = (W) => kitsForRole(W.roleId).find((x) => x.id === W.kitId) || kitsForRole(W.roleId)[0];

/** Quick Random / Auto-Fill: a complete random runner in one tap. */
export function quickRandom(W, rng = defaultRng) {
  W.handle = randomHandle(rng);
  W.roleId = pick(ROLE_IDS, rng);
  W.color = pick(RING_COLORS, rng);
  W.statMode = 'recommended'; W.rolled = false;
  W.stats = { ...STAT_PRESETS[W.roleId] };
  W.skills = roleDefaultSkills(W.roleId);
  applyKit(W, pick(['role', 'enforcer', 'ghost', 'patch'], rng));
  W.spark = rollSpark(rng);
  return W;
}

/** Turn wizard state into a normalized, ready-to-play character. */
export function buildWizardCharacter(W) {
  const role = roleById(W.roleId);
  const kit = currentKit(W);
  const c = blankCharacter(String(W.handle || '').trim() || randomHandle());
  c.role = role.label;
  STATS.forEach((s) => { c.stats[s] = Math.max(1, Math.min(10, Math.trunc(Number(W.stats[s]) || 5))); });
  c.luck = { current: c.stats.LUCK };
  c.special = { name: role.special, level: 3 };
  c.skills = W.skills.filter((s) => s.name).map((s) => ({ id: uid('sk'), name: s.name, stat: s.stat, level: Math.max(0, Math.trunc(Number(s.level) || 0)) }));
  // make sure the weapon's skill exists on the sheet so its Attack roll finds the right stat
  const wSkill = kit.weapon.skill;
  if (wSkill && !c.skills.some((s) => s.name.toLowerCase() === wSkill.toLowerCase())) c.skills.push({ id: uid('sk'), name: wSkill, stat: 'REF', level: 2 });
  const ammo = kit.weapon.ammo;
  c.weapons = [{ id: uid('wp'), name: String(W.weaponName || kit.weapon.name).slice(0, 60), skill: wSkill, damage: String(W.weaponDamage || kit.weapon.damage).slice(0, 30), ammo, ammoMax: ammo }];
  c.sp = { ...kit.armor };
  if (W.torsoSP != null && W.torsoSP !== '') c.sp.Torso = Math.max(0, Math.trunc(Number(W.torsoSP) || 0));
  c.gear = kit.gear;
  const spark = String(W.spark || '').trim();
  c.notes = `Built with the EdgeTable Character Wizard (${kit.name}).` + (spark ? `\n\nStreet Spark:\n${spark}` : '');
  const out = normalizeCharacter(c);
  out.mini = { icon: role.icon, color: /^#[0-9a-f]{6}$/i.test(W.color || '') ? W.color.toLowerCase() : '#18f0ff' };
  return out;
}

/* ---------- rendering ---------- */
const RING_COLORS = ['#18f0ff', '#ff2bd6', '#ffe14d', '#3dffa8', '#ff9a3d', '#ff4d6d', '#9d7bff', '#e8edff'];
const btn = (act, label, extra = '', attrs = '') => `<button type="button" class="btn ${extra}" data-act="${act}" ${attrs}>${label}</button>`;
const pm = (act, i, label, dis = {}) => `<span class="wz-pm"><button type="button" class="btn btn-sm" data-act="${act}" data-v="${i}" data-d="-1" aria-label="Lower ${esc(label)}" ${dis.minus ? 'disabled' : ''}>−</button><button type="button" class="btn btn-sm" data-act="${act}" data-v="${i}" data-d="1" aria-label="Raise ${esc(label)}" ${dis.plus ? 'disabled' : ''}>+</button></span>`;

function stepBar(W) {
  return `<ol class="wz-steps" aria-label="Wizard steps">${WIZARD_STEPS.map((n, i) => {
    const s = i + 1;
    return `<li class="${s === W.step ? 'on' : s < W.step ? 'done' : ''}"><button type="button" data-act="wiz-goto" data-v="${s}" ${s > W.maxStep ? 'disabled' : ''}><b>${s}</b><span>${n}</span></button></li>`;
  }).join('')}</ol>`;
}

function stepRole(W) {
  return `<div class="wz-sec">
    <label class="field"><span>Handle (your street name)</span><span class="wz-handle"><input id="wz-handle" data-wz="handle" maxlength="60" value="${esc(W.handle)}" placeholder="e.g. Static" autocomplete="off">${btn('wiz-handle', 'Random Handle', 'btn-sm', 'id="wz-random-handle"')}</span></label>
  </div>
  <div class="wz-sec"><div class="wz-h">Pick a role <small class="muted">what your runner is good at</small></div>
    <div class="wz-roles" id="wz-roles">${ROLES.map((r) => `<button type="button" class="wz-role ${r.id === W.roleId ? 'on' : ''}" data-act="wiz-role" data-v="${r.id}" aria-pressed="${r.id === W.roleId}"><span class="wz-ric" style="--ring:${esc(W.color)}">${roleIcon(r.icon)}</span><b>${esc(r.label)}</b><small>${esc(r.summary)}</small></button>`).join('')}</div>
  </div>
  <div class="wz-sec"><div class="wz-h">Mini ring color <small class="muted">optional</small></div>
    <div class="swatches" id="wz-colors">${RING_COLORS.map((c) => `<button type="button" class="swatch ${W.color === c ? 'on' : ''}" style="--c:${c}" data-act="wiz-color" data-v="${c}" aria-label="Ring color ${c}"></button>`).join('')}</div>
  </div>`;
}

function derivedStrip(W) {
  const emp = Number(W.stats.EMP) || 0;
  return `<div class="wz-derived" id="wz-derived"><span><small>Humanity</small><b>${emp * 10}</b><i>EMP × 10</i></span><span><small>Luck Pool</small><b>${Number(W.stats.LUCK) || 0}</b><i>= LUCK</i></span><span><small>Wound Track</small><b>40 boxes</b><i>starts unhurt</i></span></div>`;
}

function stepStats(W) {
  const modes = [['recommended', 'Recommended'], ['buy', 'Point Buy'], ['roll', 'Roll Stats']];
  const left = pointsLeft(W.stats);
  const editable = W.statMode === 'buy';
  const note = W.statMode === 'recommended' ? `A balanced ${STAT_POINTS}-point spread picked for a ${esc(roleById(W.roleId).label)}. Switch to Point Buy to tweak it.`
    : W.statMode === 'buy' ? `Spend ${STAT_POINTS} points across the 9 stats. Each stat is ${STAT_MIN}–${STAT_MAX}.`
    : `Each stat is a 1d10 roll, kept between ${ROLL_MIN} and ${STAT_MAX}. Rolled totals can be higher or lower than ${STAT_POINTS}.`;
  return `<div class="wz-pills" role="tablist" id="wz-statmodes">${modes.map(([m, l]) => `<button type="button" role="tab" class="wz-pill ${W.statMode === m ? 'on' : ''}" data-act="wiz-statmode" data-v="${m}" aria-selected="${W.statMode === m}" id="wz-mode-${m}">${l}</button>`).join('')}</div>
  <div class="row wrap wz-noterow"><p class="muted small grow">${note}</p>${W.statMode === 'buy' ? `<span class="wz-pill-count ${left < 0 ? 'bad' : ''}" id="wz-points-left">Points left: ${left}</span>` : ''}${W.statMode === 'roll' ? `<span class="wz-pill-count" id="wz-roll-total">Total: ${statSum(W.stats)}</span>${btn('wiz-reroll', 'Roll 9 Stats', 'btn-sm btn-primary', 'id="wz-reroll"')}` : ''}</div>
  <div class="wz-stats ${editable ? 'edit' : ''}" id="wz-stats">${STATS.map((s) => `<div class="wz-stat" data-stat="${s}"><div class="wz-sn"><b>${s}</b><small>${esc(STAT_INFO[s])}</small></div><span class="wz-val">${W.stats[s]}</span>${editable ? pm('wiz-stat', s, s, { minus: W.stats[s] <= STAT_MIN, plus: W.stats[s] >= STAT_MAX || left <= 0 }) : ''}</div>`).join('')}</div>
  ${derivedStrip(W)}`;
}

function stepSkills(W) {
  const left = skillPointsLeft(W);
  return `<div class="row wrap wz-noterow"><p class="muted small grow">Skill points: <b>${CAREER_POINTS}</b> career + <b>INT + REF</b> (${pickupPoints(W.stats)}) = <b>${skillBudget(W.stats)}</b>. Each skill goes up to ${SKILL_MAX}.</p><span class="wz-pill-count ${left < 0 ? 'bad' : ''}" id="wz-skill-left">Points left: ${left}</span></div>
  <p class="muted small">Your roll is <b>1d10 + Stat + Skill</b>. The Base column shows Stat + Skill.</p>
  <div class="wz-skills" id="wz-skills"><div class="wz-skill wz-skill-head"><span>Skill</span><span>Stat</span><span>Level</span><span>Base</span><span></span></div>
  ${W.skills.map((s, i) => `<div class="wz-skill" data-skill="${esc(s.name)}"><span class="wz-skn">${esc(s.name)}</span><span class="mono">${esc(s.stat)} ${W.stats[s.stat]}</span><span class="wz-val">${s.level}</span><span class="wz-base mono">${(Number(W.stats[s.stat]) || 0) + (Number(s.level) || 0)}</span>${pm('wiz-skill', i, s.name, { minus: s.level <= 0, plus: s.level >= SKILL_MAX || left <= 0 })}</div>`).join('')}</div>
  <div class="row wrap wz-addrow">${btn('wiz-skills-reset', 'Reset to Role Defaults', 'btn-sm btn-ghost', 'id="wz-skills-reset"')}</div>
  <div class="wz-custom"><input id="wz-custom-name" data-wz="customName" maxlength="60" value="${esc(W.customName)}" placeholder="Custom skill name" aria-label="Custom skill name"><select id="wz-custom-stat" data-wz="customStat" aria-label="Custom skill stat">${STATS.map((s) => `<option ${s === W.customStat ? 'selected' : ''}>${s}</option>`).join('')}</select>${btn('wiz-skill-add', '+ Add Custom Skill', 'btn-sm', 'id="wz-skill-add"')}</div>`;
}

function stepGear(W) {
  const kit = currentKit(W);
  return `<p class="muted small">Pick a starter kit. Each kit bundles a weapon, armor and a few useful items.</p>
  <div class="wz-kits" id="wz-kits">${kitsForRole(W.roleId).map((x) => `<button type="button" class="wz-kit ${x.id === W.kitId ? 'on' : ''}" data-act="wiz-kit" data-v="${x.id}" aria-pressed="${x.id === W.kitId}"><b>${esc(x.name)}${x.id === 'role' ? ' <em>recommended</em>' : ''}</b><small>${esc(x.blurb)}</small><span class="wz-kitline mono">${esc(x.weapon.name)} · ${esc(x.weapon.damage)} · torso SP ${x.armor.Torso}</span><span class="wz-kitline muted">${esc(x.gear)}</span></button>`).join('')}</div>
  <div class="wz-sec"><div class="wz-h">Tweak it <small class="muted">optional</small></div>
    <div class="wz-tweak"><label class="field"><span>Weapon</span><input id="wz-weapon-name" data-wz="weaponName" maxlength="60" value="${esc(W.weaponName)}"></label>
    <label class="field"><span>Damage</span><input id="wz-weapon-damage" data-wz="weaponDamage" maxlength="30" value="${esc(W.weaponDamage)}"></label>
    <label class="field"><span>Torso SP</span><input id="wz-torso-sp" data-wz="torsoSP" type="number" inputmode="numeric" min="0" max="30" value="${esc(W.torsoSP)}"></label></div>
    <p class="muted small">Attacks with <b>${esc(kit.weapon.skill)}</b>. Armor SP: armor blocks that much damage on the spot it covers; damage above the SP gets through and marks wounds. SP drops by 1 when it is pierced.</p>
    <div class="wz-armor mono" id="wz-armor">${LOCATIONS.map((l) => `<span>${l.replace('Right ', 'R ').replace('Left ', 'L ')} <b>${l === 'Torso' ? W.torsoSP : kit.armor[l]}</b></span>`).join('')}</div>
  </div>`;
}

function stepReview(W) {
  const role = roleById(W.roleId);
  const kit = currentKit(W);
  const top = W.skills.slice().sort((a, b) => ((W.stats[b.stat] || 0) + b.level) - ((W.stats[a.stat] || 0) + a.level)).slice(0, 4);
  const handle = String(W.handle || '').trim();
  return `<div class="wz-sec"><div class="wz-h">Street Spark <small class="muted">optional story hook</small></div>
    <div class="row wrap">${btn('wiz-spark', 'Roll Street Spark', 'btn-sm btn-primary', 'id="wz-spark"')}</div>
    <textarea id="wz-spark-text" data-wz="spark" rows="3" maxlength="2000" placeholder="Background, motivation, a contact or a rival. Roll one or write your own." aria-label="Street Spark">${esc(W.spark)}</textarea>
  </div>
  <div class="wz-card" id="wz-summary">
    <div class="wz-card-top"><span class="wz-ric big" style="--ring:${esc(W.color)}">${roleIcon(role.icon)}</span><div><b class="wz-card-name" id="wz-sum-handle">${esc(handle || 'Unnamed runner')}</b>${handle ? '' : '<small class="muted"> (a random handle will be picked)</small>'}<div class="muted">${esc(role.label)} · ${esc(role.special)} 3</div></div></div>
    <div class="wz-card-stats mono">${STATS.map((s) => `<span>${s} <b>${W.stats[s]}</b></span>`).join('')}</div>
    <div class="wz-card-row"><small>Top skills</small><span>${top.map((s) => `${esc(s.name)} ${(W.stats[s.stat] || 0) + s.level}`).join(' · ')}</span></div>
    <div class="wz-card-row"><small>Weapon</small><span>${esc(W.weaponName)} (${esc(W.weaponDamage)}, ${esc(kit.weapon.skill)})</span></div>
    <div class="wz-card-row"><small>Armor SP</small><span class="mono">torso ${W.torsoSP} · ${esc(kit.name)}</span></div>
    <div class="wz-card-row"><small>Gear</small><span>${esc(kit.gear)}</span></div>
    <div class="wz-card-row"><small>Humanity / Luck</small><span>${(W.stats.EMP || 0) * 10} / ${W.stats.LUCK}</span></div>
  </div>`;
}

export function renderWizard(W) {
  if (!W || !W.open) return '';
  W.maxStep = Math.max(W.maxStep || 1, W.step);
  const body = [stepRole, stepStats, stepSkills, stepGear, stepReview][W.step - 1](W);
  const last = W.step === WIZARD_STEPS.length;
  return `<div class="wz-back" id="wizard" role="dialog" aria-modal="true" aria-labelledby="wz-title" data-step="${W.step}">
    <div class="wz-panel">
      <header class="wz-head"><div><span class="tut-kicker">Character Builder</span><h2 id="wz-title">Build Your Runner</h2></div><span class="grow"></span>
        ${btn('wiz-random', 'Quick Random', 'btn-sm', 'id="wz-random" title="Auto-fill a complete random runner"')}
        <button type="button" class="iconbtn" data-act="wiz-close" id="wz-close" aria-label="Close wizard">×</button></header>
      ${stepBar(W)}
      <div class="wz-body" id="wz-body">${body}</div>
      <footer class="wz-foot">${btn('wiz-back', 'Back', 'btn-ghost', `id="wz-back" ${W.step === 1 ? 'disabled' : ''}`)}<span class="grow"></span><span class="muted small wz-progress">Step ${W.step} of 5</span>
        ${last ? btn('wiz-save', 'Save Runner', 'btn-yellow', 'id="wz-save"') : btn('wiz-next', 'Next', 'btn-primary', 'id="wz-next"')}</footer>
    </div>
  </div>`;
}
