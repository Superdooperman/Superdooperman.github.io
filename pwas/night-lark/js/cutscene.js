// The cutscenes (docs/round3-story.md 5): what each shot says, how long it runs, and the little machine that plays
// them. No drawing here (cutscene-draw.js), no DOM: game.js steps it and tests drive it.
//
// A (or a tap) goes to the next shot, START leaves the scene. A scene plays once by itself (save.scenes) and is
// then a row on the title's STORY page. Nothing in the sim ever runs under one.

/** sfx: [second, sound]. who: a speaker's name over the line. look: how the line is lettered. */
export const SCENES = Object.freeze({
  intro: { title: 'THEY SOLD US THE NIGHT', shots: [
    { id: 'river', len: 5, text: 'GLOAMPORT WORKED NIGHTS.', sfx: [[0.3, 'shards']] },
    { id: 'crown', len: 4, text: 'THE TOWERS KEPT THE MOON FOR US.', sfx: [[0.1, 'moonset']] },
    { id: 'bricks', len: 4, text: 'THEN THE COMPANY CAME.', sfx: [[0.1, 'latch'], [1, 'latch'], [1.9, 'latch'], [2.8, 'latch']] },
    { id: 'floods', len: 5, text: 'THEY SOLD US LIGHT. BY THE HOUR.', sfx: [[0.6, 'clang'], [1.2, 'clang'], [1.8, 'clang'], [2.4, 'clang'], [3, 'clang']] },
    { id: 'taking', len: 4.5, text: 'AND THEY KEPT THE CHANGE.', sfx: [[0.1, 'shards'], [1.5, 'snap'], [3.2, 'select']] },
    { id: 'perch', len: 6, text: '' },
    { id: 'line', len: 3, text: 'SO TAKE IT BACK.', sfx: [[0.15, 'attach'], [0.5, 'zip']] },
    { id: 'swing', len: 4, text: '', sfx: [[0.1, 'creak'], [2.55, 'moonrise']] },
  ] },
  south: { title: 'THE VIEW FROM UP THERE', shots: [
    { id: 'roof', len: 4.5, text: 'FOR ONE NIGHT, ONE STREET SLEPT.', sfx: [[0.3, 'shards'], [1.7, 'shards']] },
    { id: 'look', len: 5, text: 'THEN LOOK SOUTH.' },
    { id: 'chained', len: 4.5, text: "CAPTAIN ODELL HASN'T SAILED IN TWO YEARS.", sfx: [[0.4, 'creak'], [2.4, 'creak']] },
    { id: 'bigcold', len: 5, text: 'SOMEBODY OUT THERE KNOWS HER KNOTS.', sfx: [[0.5, 'windup']] },
    { id: 'hood', len: 4, text: 'GOOD.', look: 'wren', sfx: [[0.9, 'swing']] },
    { id: 'drop', len: 4.5, text: '', card: ['ZONE 2', 'THE COLDWATER DOCKS'], sfx: [[0.5, 'launch'], [1.7, 'bell']] },
  ] },
  first: { title: 'THE FIRST LAMP', shots: [
    { id: 'unbrick', len: 4, text: '', sfx: [[0.2, 'crack'], [1.1, 'crash'], [2, 'crash'], [2.8, 'moonrise']] },
    { id: 'dies', len: 4, text: '', sfx: [[0.3, 'zap'], [0.9, 'zap'], [2.6, 'snuff']] },
    { id: 'dark', len: 5, text: 'OH. THERE IT IS.', look: 'wren' },
    { id: 'wall', len: 5, who: 'THE GASLIGHTER', text: 'THEY WERE AFRAID, WREN.' },
    { id: 'close', len: 4.5, who: 'WREN', text: 'SO WALK THEM HOME. THAT WAS THE JOB.', look: 'wren' },
    { id: 'goes', len: 5.5, text: '', sfx: [[1, 'latch'], [2.2, 'step'], [2.8, 'step'], [3.4, 'step'], [4, 'bell']] },
    { id: 'herring', len: 5, text: 'THE HERRING ROSE AT MIDNIGHT.', sfx: [[0.6, 'shards'], [2.4, 'shards']] },
    { id: 'sails', len: 5.5, text: 'THE FERRY KNEW THE WAY.', sfx: [[0.3, 'bell']] },
    { id: 'map', len: 3.5, text: 'TWO DOWN.', sfx: [[1.4, 'latch']] },
  ] },
});
export const SCENE_IDS = Object.freeze(Object.keys(SCENES));
/** The night card of each story night (it follows cleared nights and comes round again), and of each docks level. */
export const NIGHT_CARDS = Object.freeze({
  1: { id: 'neighbors', text: 'SOMEBODY HAS TO.' },
  2: { id: 'stair', text: "THEY'VE STARTED LOOKING UP." },
  3: { id: 'bell', text: 'IT USED TO RING AT DAWN.' },
  4: { id: 'logbook', text: 'NO CROSSINGS TONIGHT.' },
  5: { id: 'chimney', text: 'SHE STILL CHECKS THE WIND.' },
  '2-1': { id: 'cargo', text: 'COLDWATER QUAY.' },
  '2-2': { id: 'ropewalk', text: 'THE ROPEWALK.' },
  '2-3': { id: 'gasworks', text: 'THE GASWORKS.' },
  '2-4': { id: 'breakwater', text: 'THE BREAKWATER LIGHT.' },
});
export const nightCard = (level, clears = 0) => NIGHT_CARDS[level] || NIGHT_CARDS[(clears % 5) + 1];

/** A press this soon after a cut is the last press still ringing: ignored. */
export const CUT_GUARD = 0.15;
/** How far into a shot a reduced-motion still is taken (share of its length): late, when the shot has said its thing. */
export const STILL_AT = 0.8;

export const startCut = (id) => ({ id, i: 0, t: 0, time: 0, len: SCENES[id].shots.reduce((s, q) => s + q.len, 0) });
export const shotOf = (cut) => SCENES[cut.id].shots[cut.i];
/** One step. P: { next, skip }. Returns true when the scene is over; sounds go into sfx. */
export function stepCut(cut, dt, P, sfx = []) {
  const s = shotOf(cut); const t0 = cut.t; cut.t += dt; cut.time += dt;
  for (const [at, name] of s.sfx || []) if (at >= t0 && at < cut.t) sfx.push(name);
  if (cut.time > CUT_GUARD && P.skip) return true;
  if (cut.t < s.len && !(P.next && t0 >= CUT_GUARD)) return false;
  cut.i += 1; cut.t = 0;
  return cut.i >= SCENES[cut.id].shots.length;
}
/** Everything the scenes and cards can say (the font test). */
export const cutStrings = () => [...Object.values(SCENES).flatMap((s) => [s.title, ...s.shots.flatMap((q) => [q.text, q.who || '', ...(q.card || [])])]),
  ...Object.values(NIGHT_CARDS).map((c) => c.text), 'STORY', 'UNMASKED', 'NOTHING TO TELL YET', 'NEXT', 'SKIP', 'TAP: NEXT  START: SKIP'];
