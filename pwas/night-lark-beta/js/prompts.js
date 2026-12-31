// Tutorial prompt text: the room writes {A} and {B}; each device shows its own button names.
// Two layouts (nl-lark): 'compact' (the beta default) and 'classic' (?controls=classic).
//
// Compact (4 buttons and Lark):
//   {A} Jump: Z, pad A, touch A.          {B} Grapple: X, pad B, touch B.
//   {Y} Zip (zip in / yank): hold Grapple on the line (SWING.yankHold): HOLD X, pad and touch HOLD B.
//   {P} the warp-pull, once earned: jump, hold Grapple to aim, let go: Z THEN HOLD X, A THEN HOLD B
//       (held on the ground it is an ordinary aimed shot, so the prompt says to jump first).
//   {D} Dash (and the dash-strike): Q, pad LB, touch DASH.   {I} Item: E, pad RB, touch ITEM.
//   {L} Lark moves (Finisher, Launch; Down + it plans a Swoosh): SHIFT, pad LT, touch LARK.                {U} Use: UP on every device.
// Classic (feel pass 1): {P} PULL is C / pad X / touch PULL; {Y} ZIP is V (K on J/K/L) / pad RB /
// touch ZIP; strike F / pad LT; smoke SHIFT (select) / pad SELECT; use E.
import { SETTINGS } from './config.js';

export const BUTTON_NAMES_COMPACT = Object.freeze({
  key: { A: 'Z', B: 'X', P: 'Z THEN HOLD X', Y: 'HOLD X', D: 'Q', I: 'E', L: 'SHIFT', U: 'UP' },
  touch: { A: 'A', B: 'B', P: 'A THEN HOLD B', Y: 'HOLD B', D: 'DASH', I: 'ITEM', L: 'LARK', U: 'UP' },
  pad: { A: 'A', B: 'B', P: 'A THEN HOLD B', Y: 'HOLD B', D: 'LB', I: 'RB', L: 'LT', U: 'UP' },
});
export const BUTTON_NAMES_CLASSIC = Object.freeze({
  key: { A: 'Z', B: 'X', P: 'C', Y: 'V', D: 'Q', I: 'SHIFT', L: 'SHIFT', U: 'E' },
  touch: { A: 'A', B: 'B', P: 'PULL', Y: 'ZIP', D: 'SWIPE', I: 'SELECT', L: 'LARK', U: 'SELECT' },
  pad: { A: 'A', B: 'B', P: 'X', Y: 'RB', D: 'LB', I: 'SELECT', L: 'LT', U: 'SELECT' },
});
/** The default layout's names (compact). */
export const BUTTON_NAMES = BUTTON_NAMES_COMPACT;

const layoutNow = (layout) => ((layout ?? SETTINGS.controlsLayout) === 'classic' ? 'classic' : 'compact');
export const buttonNames = (layout) => (layoutNow(layout) === 'classic' ? BUTTON_NAMES_CLASSIC : BUTTON_NAMES_COMPACT);

export function promptText(text, device = 'key', layout) {
  const names = buttonNames(layout);
  const n = names[device] || names.key;
  return String(text).replace(/\{([ABPYDILU])\}/g, (m, k) => n[k] ?? m);
}

/** The controls / help screen rows for a layout and device: [action, buttons]. Every string is
 *  drawable with font.js (no brackets, no equals). */
export function controlsRows(layout, device = 'key') {
  const lay = layoutNow(layout);
  if (lay === 'classic') {
    const key = [['JUMP', 'Z / SPACE'], ['SWING', 'X / J'], ['PULL', 'C / L'], ['ZIP', 'V / K'], ['DASH', 'Q'], ['STRIKE', 'F'],
      ['USE', 'E'], ['SMOKE', 'SHIFT'], ['B MODE', 'G'], ['PAUSE', 'ENTER / ESC']];
    const pad = [['JUMP', 'A'], ['SWING', 'B'], ['PULL', 'X'], ['ZIP', 'RB'], ['DASH', 'LB'], ['STRIKE', 'LT'],
      ['SNAP REEL', 'RT'], ['SMOKE', 'SELECT'], ['B MODE', 'Y'], ['PAUSE', 'START']];
    const touch = [['JUMP', 'A'], ['SWING', 'B'], ['PULL', 'PULL'], ['ZIP', 'ZIP'], ['DASH', 'SWIPE'], ['AIM', 'TAP A POINT'],
      ['SMOKE', 'SELECT'], ['PAUSE', 'START']];
    return device === 'pad' ? pad : device === 'touch' ? touch : key;
  }
  const n = BUTTON_NAMES_COMPACT[device] || BUTTON_NAMES_COMPACT.key;
  if (device === 'key') {
    return [['JUMP', 'Z / SPACE'], ['GRAPPLE', 'X / J'], ['ZIP', 'HOLD X / J ON THE LINE'], ['DASH', 'Q / L'], ['ITEM', 'E / I'],
      ['LARK MOVES', 'SHIFT / F'], ['USE', 'UP NEAR IT'], ['PAUSE', 'ENTER / ESC']];
  }
  return [['JUMP', n.A], ['GRAPPLE', n.B], ['ZIP', `${n.Y} ON THE LINE`], ['DASH', device === 'touch' ? 'DASH / SWIPE' : n.D], ['ITEM', n.I],
    ['LARK MOVES', n.L], ['USE', 'UP NEAR IT'], ['PAUSE', 'START'], ...(device === 'pad' ? [['SNAP REEL', 'RT']] : [])];
}

/** The Lark Mode lines on the controls screen (compact). */
export function larkHelpLines(device = 'key', layout) {
  const t = (s) => promptText(s, device, layout);
  return [
    t('LARK MODE: DOWN + {L}. TIME NEARLY STOPS.'),
    t('AIM, THEN {B}: TAG UP TO 3 POINTS.'),
    t('RINGS, GRIPS, SET PIECES, A GUARD LAST.'),
    t('TAP {L} AGAIN: SWOOSH. SHE RUNS THE CHAIN.'),
    t('{D}: CANCEL, MOST OF THE METER COMES BACK.'),
    t('A DIVE STAGGERS HIM. TIE-LINE: TIE + BLAST.'),
    t('HOLD {B} IN THE AIR: WARP-PULL, ONCE EARNED.'),
    t('{A} AGAIN IN THE AIR: FEATHER STEP, FROM THE ROOST.'),
  ];
}

/** nl-lark r5: every move, for the controls page's MOVES panel: [move, how] per layout and device.
 *  Includes the r4 double rope / taut line and tightrope, r5 hold-to-run, sneak, Soft Soles and
 *  the mini towers. No new buttons: each is a hold, a direction or a context of the five. */
export function movesRows(layout, device = 'key') {
  const lay = layoutNow(layout);
  const n = buttonNames(lay)[device] || buttonNames(lay).key;
  const dash = lay === 'classic' && device === 'touch' ? null : n.D; // classic touch dashes by swipe: nothing to hold
  const rows = [
    ['RUN', dash ? `HOLD ${dash} + DIRECTION` : 'CLASSIC TOUCH: COMPACT ONLY'],
    ['DASH / STRIKE', `TAP ${n.D}`],
    ['SNEAK', 'HOLD DOWN: QUIET STEPS'],
    ['DROP THROUGH', `DOWN + ${n.A} ON WOOD`],
    ['SWING', `${n.B} AT A POINT`],
    ['ZIP / YANK', `${n.Y} ON THE LINE`],
    ['ZIP THROUGH', 'DROPS A GUARD. SMASHES BOARDS. A JUMP BACK'], // round 4
    ['DOUBLE ROPE', `UP + ${n.B} WHILE SWINGING`],
    ['ROPE DROP', `DOWN + ${n.B}: LET GO, FALL STRAIGHT`], // r7: quick disconnect, no fling
    ['TAUT LINE', `HANG UNSEEN. ${n.A}: DROP`],
    ['SHIMMY', 'LEFT / RIGHT ON THE LINE'],
    ['TIGHTROPE', 'UP FROM THE HANG'],
    ['OFF THE LINE', `${n.B}${lay === 'classic' ? ` OR ${n.Y}` : ''}. DOWN: HANG`],
    ['TAKEDOWN', 'DROP ONTO A HEAD'],
    ['RELIGHT TOWER', `${n.U} NEAR IT: MOONRISE, THEN A SAFE POCKET`],
    ['MOONRISE', 'UNSEEN. TOUCH A GUARD TO DROP HIM'],
    ['SOFT SOLES', 'POWER-UP: RINGS HALF SIZE'],
  ];
  if (lay === 'compact') rows.splice(3, 0, // round 3: the Lark button's three moves
    ['FINISHER', `${n.L} NEAR A STUNNED OR UNAWARE GUARD`],
    ['LAUNCH', `UP + ${n.L}, OR ${n.L} WITH NO TARGET`],
    ['LARK MODE', `DOWN + ${n.L}: STOP TIME, PLAN, SWOOSH`]);
  return rows;
}

/** The sound-ring line under the MOVES panel (what the rings mean). */
export const RINGS_HELP = Object.freeze(['RINGS: WHAT GUARDS HEAR.', 'RUN > WALK > SNEAK. LANDINGS LOUDEST.', '?: SUSPICIOUS  !: ALERTED']);
