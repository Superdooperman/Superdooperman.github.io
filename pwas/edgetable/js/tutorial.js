/* EdgeTable tutorial mode + beginner hints. © 2026 Superdooperman
 * "First Night in the Sprawl": a 6-step interactive gig led by Vex, a street fixer.
 * Everything here is original text written for EdgeTable (no book content). Pure state + text;
 * app.js wires it to the real UI. */
import { blankCharacter, normalizeCharacter, uid } from './rules.js';

export const TUTORIAL_TITLE = 'First Night in the Sprawl';
export const TOTAL_STEPS = 6;

/* ---------- starter runners (pre-seeded with Luck, a sidearm, an armored jacket and a med-patch) ---------- */
export const STARTERS = {
  kestrel: {
    id: 'kestrel', handle: 'Kestrel', role: 'Street Solo', tagline: 'Fast hands, steady nerve. Solves problems up close.',
    icon: 'solo', stats: { INT: 5, REF: 8, TECH: 4, COOL: 7, ATTR: 5, LUCK: 6, MA: 6, BODY: 7, EMP: 5 }, luck: 6,
    special: { name: 'Combat Sense', level: 4 },
    skills: [
      { name: 'Sidearm', stat: 'REF', level: 6 },
      { name: 'Streetwise', stat: 'COOL', level: 5 },
      { name: 'Brawling', stat: 'REF', level: 4 },
      { name: 'Awareness', stat: 'INT', level: 4 },
      { name: 'Athletics', stat: 'REF', level: 3 },
    ],
    talk: 'Streetwise',
    weapons: [{ name: 'Heavy sidearm', skill: 'Sidearm', damage: '2d6+1', ammo: 10, ammoMax: 10 }],
    sp: { Head: 10, Torso: 11, 'Right Arm': 10, 'Left Arm': 10, 'Right Leg': 0, 'Left Leg': 0 },
    gear: 'Armored jacket (SP 11 torso) · Med-patch x2 · Prepaid credstick',
  },
  glitch: {
    id: 'glitch', handle: 'Glitch', role: 'Netrunner', tagline: 'Reads locks and cameras like sheet music. Carries a light pistol, just in case.',
    icon: 'netrunner', stats: { INT: 8, REF: 6, TECH: 7, COOL: 6, ATTR: 5, LUCK: 5, MA: 5, BODY: 5, EMP: 6 }, luck: 5,
    special: { name: 'Interface', level: 5 },
    skills: [
      { name: 'Electronics', stat: 'TECH', level: 6 },
      { name: 'Streetwise', stat: 'COOL', level: 4 },
      { name: 'Sidearm', stat: 'REF', level: 3 },
      { name: 'Awareness', stat: 'INT', level: 5 },
      { name: 'Stealth', stat: 'COOL', level: 4 },
    ],
    talk: 'Electronics',
    weapons: [{ name: 'Light pistol', skill: 'Sidearm', damage: '1d6+1', ammo: 12, ammoMax: 12 }],
    sp: { Head: 0, Torso: 11, 'Right Arm': 10, 'Left Arm': 10, 'Right Leg': 0, 'Left Leg': 0 },
    gear: 'Armored jacket (SP 11 torso) · Med-patch x2 · Deck and cables',
  },
};
export const STARTER_IDS = Object.keys(STARTERS);

/** Build a fresh, complete starter character (new ids every time). */
export function makeStarter(id) {
  const s = STARTERS[id] || STARTERS.kestrel;
  const c = blankCharacter(s.handle);
  c.role = s.role;
  c.stats = { ...c.stats, ...s.stats };
  c.luck = { current: s.luck };
  c.special = { ...s.special };
  c.skills = s.skills.map((k) => ({ id: uid('sk'), ...k }));
  c.weapons = s.weapons.map((w) => ({ id: uid('wp'), ...w }));
  c.sp = { ...c.sp, ...s.sp };
  c.gear = s.gear;
  c.notes = 'Starter runner from the EdgeTable tutorial: First Night in the Sprawl.';
  const out = normalizeCharacter(c);
  out.tutorialStarter = s.id;
  return out;
}

/* ---------- tutorial state ---------- */
export function newTutorial() {
  return {
    active: true, step: 1, phase: 'pick', starterId: null, charId: null, gm: 0, practice: false,
    reply: '', luckSpent: 0, moved: false, measured: false,
    attack: null, hit: null, damage: null, armorNote: '', skipped: [], kept: false,
  };
}

export function goToStep(T, step) {
  T.step = Math.max(1, Math.min(TOTAL_STEPS, step));
  T.reply = '';
  T.phase = T.step === 1 ? (T.starterId ? 'review' : 'pick') : 'act';
  return T;
}

export function skipStep(T) {
  if (T.gm) { if (T.gm < 3) { T.gm += 1; T.reply = ''; } return T; }
  if (T.step >= TOTAL_STEPS) return T;
  T.skipped.push(T.step);
  return goToStep(T, T.step + 1);
}

/** Plain-English reaction to a real skill check. r: { total, dv, crit, fumble, luck, parts, dice } */
export function reactToCheck(r) {
  const bits = [];
  const dice = (r.dice || []).map((d) => d.v);
  if (r.fumble) bits.push('A natural 1 on your first die: a fumble. It subtracts and you roll again, so fumbles can sting.');
  else if (r.crit) bits.push('A natural 10! That explodes: roll again and add it.');
  if (r.total >= r.dv) bits.push(r.total + ' beats Difficulty ' + r.dv + '. Nice work.');
  else bits.push(r.total + ' is under Difficulty ' + r.dv + '. It happens: the story just takes a twist, and that is fine.');
  const luck = r.luck ? ' + Luck ' + r.luck : '';
  if (r.luck && !r.parts) bits.push('Your Luck added +' + r.luck + '.');
  const how = r.parts ? ' That was ' + r.parts + ' + 1d10' + (dice.length ? ' (' + dice.join(', ') + ')' : '') + luck + '.' : '';
  return bits.join(' ') + how + ' Rule of thumb: a first 10 explodes, a first 1 fumbles.';
}

/* ---------- coach banner content ---------- */
const STEP_NAMES = ['Pick your runner', 'Your first skill check', 'Spend Luck', 'Move on the map', 'One firefight turn', 'Ready to play'];

/**
 * What the coach banner shows and which real control glows.
 * ctx: { mobile, onSheet, onDice, onMap, onRoom }
 */
export function coachView(T, ctx = {}) {
  if (T.gm) return gmView(T, ctx);
  const mobile = !!ctx.mobile;
  const starter = STARTERS[T.starterId] || STARTERS.kestrel;
  const v = { step: T.step, total: TOTAL_STEPS, name: STEP_NAMES[T.step - 1], cue: '', reply: T.reply || '', target: null, buttons: [], skip: T.step < TOTAL_STEPS, progress: 'Step ' + T.step + ' of ' + TOTAL_STEPS };
  const skIdx = ctx.skillIndex;
  switch (T.step) {
    case 1:
      if (T.phase === 'pick') {
        v.cue = "Hey, I'm Vex, your fixer. Pick a runner for tonight's gig, or just tap Use Kestrel.";
        v.buttons = [
          ...STARTER_IDS.map((id) => ({ act: 'tut-pick', v: id, label: STARTERS[id].handle + ' · ' + STARTERS[id].role, title: STARTERS[id].tagline })),
          { act: 'tut-pick', v: 'kestrel', label: 'Use Kestrel', primary: true, quick: true },
        ];
      } else {
        v.cue = starter.handle + "'s sheet is loaded. Stats are raw ability (5 is average, 8 is great); skills add training. Luck, a sidearm, an armored jacket and a med-patch are already packed.";
        v.target = '#p-sheet .stats';
        v.buttons = [{ act: 'tut-next', label: 'Got it, next', primary: true }];
      }
      break;
    case 2:
      if (T.phase === 'act') {
        v.cue = "A locked service door and a nervous bouncer. Get past: tap the glowing dice by " + starter.handle + "'s " + starter.talk + " skill. Difficulty 15 is average.";
        if (mobile && !ctx.onSheet) v.target = '#tab-sheet';
        else v.target = skIdx != null ? '#p-sheet [data-act="roll-skill"][data-v="' + skIdx + '"]' : '#btn-roll-check';
      } else {
        v.cue = 'Every check works the same way: Stat + Skill + 1d10, compared to the Difficulty.';
        v.buttons = [{ act: 'tut-next', label: 'Next', primary: true }];
      }
      break;
    case 3:
      if (T.phase === 'act') {
        v.cue = 'The bouncer calls for backup. Spend 1 Luck before you roll: each point spent beforehand adds +1 to that check.';
        v.target = mobile && !ctx.onSheet ? '#tab-sheet' : '#btn-luck-spend';
      } else if (T.phase === 'roll') {
        v.cue = 'Luck is loaded (+' + (T.luckSpent || 1) + '). Now roll: ' + (mobile ? 'open Dice and tap ' : 'tap ') + 'Roll check.';
        v.target = mobile && !ctx.onDice ? '#tab-dice' : '#btn-roll-check';
      } else {
        v.cue = 'That is Luck: a small pool you spend before a roll to tip the odds. It refills between sessions.';
        v.buttons = [{ act: 'tut-next', label: 'Next', primary: true }];
      }
      break;
    case 4:
      if (!T.moved) {
        if (!ctx.onMap) {
          v.cue = 'Trouble in Neon Alley. Open the Map' + (mobile ? ' tab' : ' (Map at the top)') + ' to see your mini and the street guard.';
          v.target = mobile ? '#tab-map' : '#desk-map';
        } else {
          v.cue = "Drag " + starter.handle + "'s mini (the cyan ring) behind cover, like a crate or a corner. Drop it anywhere new.";
          v.target = '#map-stage';
        }
      } else {
        v.cue = T.measured
          ? 'Good move, and you measured the range. Distance decides how hard a shot is.'
          : 'Good move. Curious about the distance to the guard? Tap Ruler, then drag from your mini to the guard (optional).';
        if (ctx.onMap && !T.measured) v.target = '#map-tool-ruler';
        v.buttons = [{ act: 'tut-next', label: 'Next', primary: true }];
      }
      break;
    case 5: {
      const w = starter.weapons[0];
      if (T.phase === 'act') {
        v.cue = 'The guard draws. Your turn: tap Attack on ' + starter.handle + "'s " + w.name + ' to roll to hit.';
        v.target = mobile && !ctx.onSheet ? '#tab-sheet' : '#p-sheet [data-act="weapon-attack"][data-v="0"]';
      } else if (T.phase === 'hit') {
        v.cue = 'Now see where it lands: tap Hit location.';
        v.target = mobile && !ctx.onDice ? '#tab-dice' : '#btn-roll-hit';
      } else if (T.phase === 'damage') {
        v.cue = (T.hit ? 'It hits the ' + T.hit + '. ' : '') + 'Roll damage: tap Damage on the ' + w.name + '.';
        v.target = mobile && !ctx.onSheet ? '#tab-sheet' : '#p-sheet [data-act="weapon-dmg"]';
      } else if (T.phase === 'wound') {
        v.cue = (T.armorNote ? T.armorNote + ' ' : '') + 'Now mark the hit: tap +1 on the Wound Track. Cinematic mode keeps it forgiving.';
        v.target = mobile && !ctx.onSheet ? '#tab-sheet' : '#p-sheet [data-act="wound-inc"]';
      } else {
        v.cue = 'That is a firefight turn: attack, hit location, damage, then armor and wounds.';
        v.buttons = [{ act: 'tut-next', label: 'Finish the gig', primary: true }];
      }
      break;
    }
    case 6:
      v.cue = "Gig done. You rolled a check, spent Luck, moved a mini and ran a firefight turn. You're ready for a real table.";
      v.buttons = [
        { act: 'tut-keep', label: 'Keep ' + starter.handle, primary: true },
        { act: 'wiz-open', label: 'Build Your Own Runner', v: 'tutorial' },
        { act: 'tut-gm', label: 'GM Quick-Start (3 steps)' },
        { act: 'tut-home', label: 'Back to Home' },
      ];
      v.skip = false;
      break;
    default:
  }
  return v;
}

export const GM_STEPS = 3;
function gmView(T, ctx) {
  const mobile = !!ctx.mobile;
  const v = { step: T.gm, total: GM_STEPS, name: 'GM Quick-Start', cue: '', reply: T.reply || '', target: null, buttons: [], skip: T.gm < GM_STEPS, progress: 'GM step ' + T.gm + ' of ' + GM_STEPS, gm: true };
  if (T.gm === 1) {
    if (!T.practice) {
      v.cue = 'Running a game? A GM starts here: type a name and tap Create room as GM. This tour uses a practice table that stays on your device.';
      v.target = '#btn-create';
      v.buttons = [{ act: 'tut-gm-practice', label: 'Open the practice table', primary: true }];
    } else {
      v.cue = 'Your practice table is open, with a practice room code. Next: invite your players.';
      v.buttons = [{ act: 'tut-gm-next', label: 'Next', primary: true }];
    }
  } else if (T.gm === 2) {
    v.cue = 'Share the 5-letter code or the invite link so friends join. Tap Copy invite' + (mobile ? ' in the Room tab' : ' in the Room panel') + '.';
    v.target = mobile && !ctx.onRoom ? '#tab-room' : '#btn-copy-invite';
    v.buttons = [{ act: 'tut-gm-next', label: 'Next', primary: false }];
  } else {
    v.cue = 'Frame the scene: type a title under Scene and tap Broadcast scene. Spotlight marks who acted; handouts share your notes with players.';
    v.target = mobile && !ctx.onTable ? '#tab-table' : '#btn-scene-send';
    v.buttons = [{ act: 'tut-home', label: T.reply ? 'Finish · Back to Home' : 'Finish tour', primary: true }];
  }
  return v;
}

/* ---------- beginner hints (one short line each) ---------- */
export const HINTS = {
  dice: 'Roll 1d10 + Stat + Skill vs. Difficulty (15 = Average).',
  luck: 'Spend before a roll for +1 per point.',
  armor: 'Blocks that much damage; drops by 1 when pierced.',
  wounds: 'Check boxes as you take damage.',
  room: 'Share this 5-letter code or invite link so friends join your private table.',
  map: 'Drag your mini to move. Use the Ruler to check distance.',
};
const escHint = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export function hintHTML(on, key) {
  if (!on || !HINTS[key]) return '';
  return '<p class="bhint" data-hint="' + key + '"><span aria-hidden="true">?</span> ' + escHint(HINTS[key]) + '</p>';
}
