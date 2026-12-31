// Every live story line, exactly as docs/round3-story.md section 3 prints it (test/story.test.mjs holds the two
// together). Data only: js/story.js says when a line is spoken, js/zones.js and js/run.js say where.
// N in a clue is a floor number, filled in from tonight's rooms. Font-safe characters only (js/font.js).

/** The neighbors: the plate over a bubble, and their row in art/npc16 (js/npc16.js). */
export const PEOPLE = Object.freeze({
  pell: Object.freeze({ name: 'MRS. PELL', art: 'pell' }),
  tock: Object.freeze({ name: 'TOCK', art: 'tock' }),
  ada: Object.freeze({ name: 'ADA', art: 'ada' }),
  peck: Object.freeze({ name: 'FARMER PECK', art: 'peck' }),
  odell: Object.freeze({ name: 'CAPTAIN ODELL', art: 'odell' }),
});

export const HUB = Object.freeze({
  lines: Object.freeze({
    pell: ['THEY BRICKED UP OUR MOON TOWER, DEAR. IT STILL HUMS.'],
    pellFirst: ['PRESS UP BESIDE IT. THEN GO AND BE THE NIGHT.'],
    tock: ['THEY ALWAYS STOP UNDER THE BIG LAMP.', 'HOOK IT. HOLD TIGHT. I NEVER SAW A THING.'],
    ada: ['SOMETHING SHINY UP THERE. TOO HIGH TO JUMP.', "BUT YOU'RE A LARK. LARKS GO STRAIGHT UP."],
    peck: ['EH? BOOTS AT THE GATE. TWO PAIR.', 'THEY NAILED MY COOP SHUT. BOARDS ARE ROTTEN, MIND.'],
    odellFirst: ["GATE'S SHUT WHILE THE TOWER'S DARK. I LOGGED IT."],
    odellDocks: ["THE DOCKS NEXT, IF YOU LIKE. MY FERRY'S CHAINED."],
  }),
  /** Tonight's clue from each of them, when tonight has one. */
  clues: Object.freeze({
    pell: 'FLOOR N HUMS TONIGHT, DEAR. LISTEN FOR IT.',
    peck: 'HEAVY BOOTS, FLOOR N. GET BEHIND THEM.',
    odell: 'DRONES ON FLOOR N. THEY TURN, THEN YOU GO.',
    ada: 'FLOOR N HAS A TALL BIT. I SAW IT SPARKLE.',
    tock: 'LOOSE BOLTS ON FLOOR N. RIGHT OVER THEIR HEADS.',
  }),
  enter: 'THE LAST WARM ROOF IN GLOAMPORT.', locked: 'NOT YET. WAKE THE TOWER FIRST.', tower: "THERE. THAT'S OUR MOON.", moonEnd: 'IT GOES. IT ALWAYS COMES BACK.',
  plaque: 'MOON TOWER 9. KEPT BY THE LARKS. SEALED BY ORDER.',
  chat: Object.freeze(['COLD LAMPS, COLD TEA.', 'AT LEAST NOTHING SNEAKS UP ON US.']),
});

export const TOWER = Object.freeze({
  chats: Object.freeze([
    ['EVER MISS THE STARS?', 'THE WHAT?'],
    ['MY KID SLEEPS WITH A BLINDFOLD.', 'MINE STOPPED SLEEPING.'],
    ['IS THAT BOLT LOOSE?', "IT'S ALWAYS BEEN LOOSE. STAND THERE."],
    ['THEY SAY BATGUY EATS THE LAMPS.', 'HE NEVER ATE MINE.'],
    ['WHO PAYS FOR ALL THIS LIGHT?', 'WE DO. READ YOUR SLIP.'],
    ['THE HARBOR BELL USED TO RING AT DAWN.', "WHAT'S DAWN? IT'S ALWAYS NOON."],
  ]),
  /** What she thinks when a set-piece room opens, by chunk kind (gen/chunks.js). */
  chunks: Object.freeze({ ambush: 'HE STOPS IN THE SAME PLACE EVERY TIME.', launch: 'NO RUNGS. JUST SKY.', tower: "IT'S STILL HUMMING UNDER THE BRICKS.", encounter: 'THREE KINDS OF EYES. ONE KIND OF DARK.', loft: 'THAT ONLY LOOKS SHUT.' }),
  relit: 'THE NIGHT IS OURS.',
  plaques: Object.freeze(["HARBORMASTER'S RULE 1: IF IT HUMS, CONFISCATE IT.", 'LAMP HOURS: ALL OF THEM.', 'LOST PROPERTY. FOURTH FLOOR. DO NOT ASK.']),
  radio: 'WKUK. SOMEBODY PUT A LAMP OUT AND FOLKS SLEPT. MORE AT NEVER.',
  radioUnmasked: 'WKUK. IT WAS NEVER BATGUY. APOLOGIES TO THE LARK.',
});

/** Zone 2, by level id (js/zones.js). */
export const DOCKS = Object.freeze({
  '2-1': Object.freeze({ who: 'odell', lines: ['CHAINED, AND FOR WHAT? TOO DARK TO SAIL, THEY SAY.', "IT HASN'T BEEN DARK IN TWO YEARS.", 'THAT CARGO HANGS ON MY OLD ROPE. PULL IT.'],
    chat: ["THE HERRING WON'T RISE.", 'WOULD YOU, UNDER THAT?'], plaque: 'COLDWATER QUAY. NO FOG WITHOUT A PERMIT.', tower: "LOOK. THE MOON'S ON THE WATER.",
    radio: "WKUK FROM A ROWBOAT. IT'S BRIGHT OUT HERE AND WE HATE IT." }),
  '2-2': Object.freeze({ who: 'ada', lines: ['I FOLLOWED MY KITE STRING. THEY MAKE THE DRONES HERE.', 'THEY LOOK DOWN. NOBODY LOOKS UP. GO UP.'],
    chat: ['IT BLINKED AT ME.', "IT'S A DRONE. SAY SORRY."], plaque: 'THE ROPEWALK. 300 YARDS OF GOOD HEMP. EST. BEFORE LAMPS.', tower: 'FLY HOME, LITTLE BEETLES.' }),
  '2-3': Object.freeze({ who: 'tock', lines: ['HEAR IT? NO. THEY TOOK THE ROPE OFF MY FOG BELL.', 'BRING HER DOWN. EVERY EAR IN THE YARD WILL RING.'],
    chat: ["SHIELD'S HEAVY.", "THEN DON'T LET ANYBODY BEHIND YOU."], plaque: 'GASWORKS. COLD LIGHT, WARM PROFITS.', tower: "SLEEP, ALL OF YOU. IT'S LATE." }),
  '2-4': Object.freeze({ who: 'pell', lines: ['THIS WAS THE FIRST ONE, DEAR. YOUR GRANDMOTHER LIT IT.', "HE'S UP THERE WITH HIS LOUDHAILER. HE USED TO SING."],
    chat: ['IF THE BIG ONE GOES OUT, WE ALL GO HOME.', "DON'T SAY THAT SO HOPEFULLY."], plaque: 'MOON TOWER 1. LIT BY THE LARKS. FOR EVERYBODY.', tower: 'FIRST LAMP. FIRST NIGHT. OURS.',
    hailer: ['LITTLE LARK. I KNOW THAT ROPE. I TAUGHT YOU THAT KNOT.', 'THEY PAID US TO STOP BEING AFRAID. IS THAT SO WICKED?'], hailerTower: '...YOU LIT IT. I HAD FORGOTTEN THE COLOR.' }),
});

/** The start and end card of every level (docs/round3-story.md 3.4). */
export const CARDS = Object.freeze({
  1: Object.freeze({ start: "TONIGHT: THE HARBORMASTER'S TOWER.", end: 'LAMPS OUT. LARK OUT.' }),
  '2-1': Object.freeze({ start: 'OPEN THE QUAY.', end: "THE FERRY'S CHAIN IS IN THE HARBOR." }),
  '2-2': Object.freeze({ start: 'GROUND THE DRONES.', end: 'ADA HAS 300 YARDS OF STRING.' }),
  '2-3': Object.freeze({ start: 'RING THE FOG BELL.', end: "HALF THE COMPANY'S LAMPS WENT DIM." }),
  '2-4': Object.freeze({ start: 'RELIGHT THE FIRST TOWER.', end: 'THE FOG CAME IN. THE NIGHT IS OURS.' }),
});

/** Every line, flat (the font test, the doc test). */
export function storyStrings() {
  const out = [];
  const walk = (v) => { if (typeof v === 'string') out.push(v); else if (v && typeof v === 'object') Object.values(v).forEach(walk); };
  [HUB.lines, HUB.clues, HUB.enter, HUB.locked, HUB.tower, HUB.moonEnd, HUB.plaque, HUB.chat, TOWER, CARDS].forEach(walk);
  for (const d of Object.values(DOCKS)) { const { who, ...rest } = d; void who; walk(rest); }
  return out;
}
