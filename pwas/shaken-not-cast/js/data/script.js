// All the words. Keep lines short: they render in a 5x7 pixel font.
const L = (who, text, mood) => ({ who, text, mood });

export const INTRO = [
  L('penny', 'Mr Pattinson. N will see you now. Mind the hat stand. It is armed.'),
  L('n', 'Pattinson. As of this week, you are 007. Congratulations. Do not let it go to your hair.'),
  L('rob', '...yeah. Totally. Thanks. Is it always this bright in here?', 'brood'),
  L('n', 'Problem. The press conference is on Friday and you have no co-star.'),
  L('penny', 'The studio has five candidates. All rival agents. All of them better than you.'),
  L('rob', '...cool. Cool cool cool.', 'sad'),
  L('n', 'Travel. Do the missions. Watch them audition. Then make the casting call.'),
  L('quentin', 'And take these gadgets. Please return them in ONE piece. You never do.', 'annoyed'),
  L('rob', 'I have had the job for three days.'),
  L('quentin', 'And yet I can FEEL it.', 'annoyed'),
];

export const BRIEFINGS = {
  monte: [
    L('quentin', 'Monte Carlo. Dr. Monologue is hosting a card duel. High or low. First to four wins.'),
    L('quentin', 'The trick: his cat hates him. When he peeks at the next card, the cat\'s TAIL gives it away.'),
    L('quentin', 'Tail UP: the next card is HIGHER. Tail DOWN: LOWER. The cat is honest. Mostly. It is a cat.'),
    L('rob', 'So I just... read the cat.'),
    L('quentin', 'Yes. As it says in the briefing. Which is THIS. Right now.', 'annoyed'),
    L('penny', 'Your audition contact is Viva Gambit. Chess champion. Card shark. Does not lose.'),
  ],
  alps: [
    L('penny', 'Swiss Alps. Brim, the man with the bowler hat, has stolen the studio\'s good biscuits.'),
    L('quentin', 'Three lanes. LEFT and RIGHT to switch. Dodge trees, rocks and snowmen. Grab the martinis.'),
    L('quentin', 'Brim throws his hat like a boomerang. It sweeps ACROSS the lanes. Watch where it\'s going.'),
    L('rob', 'I have skied before. Once. In a dream. I think it was a dream.', 'brood'),
    L('quentin', 'At the bottom: ski jump, parachute. Please do not land on the gift shop again.', 'annoyed'),
    L('penny', 'Your audition contact is Dunya Sands. Desert pilot. Champion skier. Very calm.'),
  ],
  london: [
    L('quentin', 'London. Goons in grey cars are tailing you. Lose six of them.'),
    L('quentin', 'Your car has three gadgets: OIL slick, SMOKE screen and EJECT.'),
    L('rob', 'Eject... me?', 'shock'),
    L('quentin', 'Eject my LUGGAGE. Out the back. I was going on holiday after this. I WAS.', 'annoyed'),
    L('quentin', 'Gadgets drop BEHIND you. Let a goon line up on your tail, then let him have it. Gently.'),
    L('penny', 'Your audition contact is Flo Nightshade. Stunt driver. Also makes her own jam.'),
  ],
  lagoon: [
    L('penny', 'Dr. Monologue\'s lair has a lagoon. Of course it does.'),
    L('quentin', 'Swim to the far dock. Searchlights sweep from the boats. If they see you, the ALARM fills up.'),
    L('quentin', 'Hide in the seaweed. Seaweed is your friend. Seaweed does not judge you.'),
    L('quentin', 'And mind Gnasher\'s net. He drops it from his boat. Strong teeth. Weak hobbies.'),
    L('rob', 'Can I hold my breath that long?'),
    L('quentin', 'It is a video game, 007. You can hold it forever.', 'annoyed'),
    L('penny', 'Your audition contact is Marlowe Quill. Dancer. Escape artist. Never once flustered.'),
  ],
  volcano: [
    L('penny', 'Final stop: Dr. Monologue\'s volcano lair. It is erupting. Mildly.'),
    L('quentin', 'Jetpack. HOLD the button to go up. Let go to drop. Little taps to hover.'),
    L('quentin', 'Fly through the gaps in the rock. Do not touch the rock. The rock is made of ow.'),
    L('rob', 'Is the jetpack... safe?'),
    L('quentin', 'It WAS safe until you looked at it.', 'annoyed'),
    L('penny', 'Your audition contact is Zee Starling. Jetpack racer. Roller skater. Arrives sideways.'),
  ],
};

export const CONTROL_HINTS = {
  monte: 'UP = HIGHER   DOWN = LOWER   Watch the cat\'s tail!',
  alps: 'LEFT / RIGHT = switch lanes   Grab martinis!',
  london: 'LEFT / RIGHT = steer   SPACE oil   X smoke   Z eject',
  lagoon: 'ARROWS = swim   Hide in seaweed   Avoid lights + net',
  volcano: 'HOLD SPACE / TAP = thrust   Fly through the gaps',
};
export const TOUCH_HINTS = {
  monte: 'Tap HIGHER or LOWER. Watch the cat\'s tail!',
  alps: 'Tap ◀ ▶ to switch lanes. Grab martinis!',
  london: '◀ ▶ steer. OIL, SMOKE, EJECT drop behind you.',
  lagoon: 'D-pad to swim. Hide in seaweed!',
  volcano: 'HOLD the THRUST button (or the screen) to fly up.',
};

export const MONOLOGUES = [
  'Ah, Mr Pattinson. Allow me to explain my plan, starting with my childhood in—',
  'Cards are like people. Some are high, some are low, and some are—',
  'Do you know why I chose a volcano? When I was a small boy, I had a small—',
  'My cat and I have an understanding. I feed her, and she—',
  'Phase one of my seven-phase plan: brunch. Phase two—',
  'My monologue has an interval, a gift shop and a—',
  'Once I control the world supply of ski wax, nobody will—',
  'You remind me of my old nemesis. He also had hair. He also—',
];
export const ROB_RIGHT = ['...nice.', 'The cat knew.', '...brooding with joy.', 'Yeah. Totally.', 'Good kitty.'];
export const ROB_WRONG = ['...the cat lied.', 'Hm. Moody.', 'That was a test.', '...yeah. No.'];

export const AUDITIONS = {
  viva: {
    title: 'VIVA GAMBIT', skill: 'Chess & cards', scores: [['SKILL', 5], ['WIT', 5], ['STUNTS', 3]], robLine: 'ROB: holding cards right way up: PENDING',
    lines: [
      L('viva', 'Excuse me, Doctor. Mind if I play a hand?', 'smug'),
      L('mono', 'A challenger! Allow me to explain the rules, which I invented, in—'),
      L('viva', 'Checkmate.', 'happy'),
      L('mono', 'This is CARDS.', 'shock'),
      L('viva', 'And yet. Checkmate.', 'smug'),
      L('rob', '...she is very good. I am going to write that down.', 'brood'),
      L('viva', 'You held your cards upside down all game, Rob. I noticed. The cat noticed.'),
    ],
  },
  dunya: {
    title: 'DUNYA SANDS', skill: 'Pilot & skier', scores: [['SKILL', 5], ['WIT', 4], ['STUNTS', 5]], robLine: 'ROB\'S LANDING: technically a landing',
    lines: [
      L('dunya', 'Snow is just cold sand.', 'smug'),
      L('rob', 'That is... not how snow works.'),
      L('dunya', 'I flew cargo over the dunes for six years. A mountain is a dune with ambition.'),
      L('brim', 'Give... me... back... my hat.', 'annoyed'),
      L('dunya', 'It is on the summit. Next to your dignity.', 'happy'),
      L('rob', 'Could you teach me to stop? On skis. Or generally.', 'sad'),
    ],
  },
  flo: {
    title: 'FLO NIGHTSHADE', skill: 'Stunt driver & jam', scores: [['SKILL', 5], ['WIT', 4], ['JAM', 5]], robLine: 'ROB\'S PARKING: we do not discuss it',
    lines: [
      L('flo', 'You drive like a man reading a poem, Rob.', 'happy'),
      L('rob', 'Is that... good?'),
      L('flo', 'No. Here. Strawberry jam. Made it at a red light.', 'smug'),
      L('quentin', 'She brought her car back in ONE piece. ONE! Are you seeing this, 007?', 'shock'),
      L('flo', 'It is a handbrake turn, love. Not a personality.'),
      L('rob', '...can I keep the jam?', 'brood'),
    ],
  },
  marlowe: {
    title: 'MARLOWE QUILL', skill: 'Dancer & escapologist', scores: [['SKILL', 5], ['CALM', 5], ['STUNTS', 4]], robLine: 'ROB\'S CALM: chart not found',
    lines: [
      L('gnasher', 'Got you! In my best net!', 'happy'),
      L('marlowe', 'Knots are just suggestions.'),
      L('gnasher', '...that WAS my best net.', 'sad'),
      L('marlowe', 'It was lovely. Truly. Very... nettish.', 'happy'),
      L('rob', 'How are you so calm?'),
      L('marlowe', 'I breathe. Try it. You have been holding your breath since Monte Carlo.'),
      L('rob', '...the game said I could.', 'brood'),
    ],
  },
  zee: {
    title: 'ZEE STARLING', skill: 'Jetpack racer & skater', scores: [['SKILL', 5], ['WIT', 4], ['STUNTS', 5]], robLine: 'ROB\'S JETPACK LICENCE: revoked, then un-revoked out of pity',
    lines: [
      L('zee', 'ROB! Huge fan! You flew like a shopping trolley!', 'happy'),
      L('rob', '...thanks?'),
      L('zee', 'Jetpacks are easy. Lean into it. Never look down. Or up. Or at the volcano.'),
      L('mono', 'No, Miss Starling, I expect you to—'),
      L('zee', 'Gotta skate!', 'happy'),
      L('mono', '...nobody EVER lets me finish.', 'sad'),
    ],
  },
};

export const CASTING_INTRO = [
  L('n', 'Well, 007. Five auditions. Five rival agents. All better than you.'),
  L('rob', '...yeah. Totally.', 'brood'),
  L('penny', 'The press conference starts in four minutes. The headshots are on the desk.'),
  L('n', 'Choose your co-star. Choose wisely. Choose before the cat sits on them.'),
];

export const ENDINGS_TEXT = {
  viva: {
    lines: [
      L('penny', 'Viva Gambit it is.'),
      L('viva', 'Excellent. I have rewritten the third act. It is chess now.', 'smug'),
      L('rob', '...the whole act?', 'shock'),
      L('viva', 'Check. Mate. Credits.', 'happy'),
    ],
    caption: 'Bond 26 becomes a four-hour chess thriller. Critics call it "tense". Rob has not won one game on set. He has never been happier.',
  },
  dunya: {
    lines: [
      L('penny', 'Dunya Sands it is.'),
      L('dunya', 'I will do my own stunts. And yours. And the stunt team\'s.', 'smug'),
      L('rob', '...can we film somewhere warmer?'),
      L('dunya', 'Snow. Sand. Same thing.', 'happy'),
    ],
    caption: 'Every scene is shot on a slope. The film is a hit at ski resorts and, mysteriously, in the desert. Rob learns to stop. Mostly.',
  },
  flo: {
    lines: [
      L('penny', 'Flo Nightshade it is.'),
      L('flo', 'Right. I drive. You sit there and brood. You are good at that.', 'happy'),
      L('rob', '...I AM good at that.', 'smug'),
      L('quentin', 'She brought the car back. With JAM. For ME.', 'happy'),
    ],
    caption: 'Flo does every car chase in one take. Quentin cries happy tears. The premiere after-party serves 400 jars of homemade jam.',
  },
  marlowe: {
    lines: [
      L('penny', 'Marlowe Quill it is.'),
      L('marlowe', 'Lovely. I will be calm. You will be... whatever that is.'),
      L('rob', 'Brooding.', 'brood'),
      L('marlowe', 'Breathe in. Breathe out. Good. Now help me escape this contract meeting.', 'happy'),
    ],
    caption: 'Marlowe escapes every trap, then teaches the villain yoga. Dr. Monologue finally finishes a sentence. It was "Namaste."',
  },
  zee: {
    lines: [
      L('penny', 'Zee Starling it is.'),
      L('zee', 'YES! We are going to skate through SO many explosions! Safe ones!', 'happy'),
      L('rob', '...can I get a helmet?', 'sad'),
      L('zee', 'You can get TWO!', 'happy'),
    ],
    caption: 'The film is 90% jetpack, 10% roller skating. Rob wears two helmets throughout. The poster is written in the sky.',
  },
  ensemble: {
    lines: [
      L('n', 'All five?'),
      L('penny', 'All five.'),
      L('rob', 'It\'s an ensemble. A team. That\'s... new for this franchise, right?', 'smug'),
      L('viva', 'I will plan it.'), L('dunya', 'I will fly it.'), L('flo', 'I will drive it.'),
      L('marlowe', 'I will escape it.'), L('zee', 'I will SKATE it!', 'happy'),
      L('rob', '...and I will brood. Supportively.', 'brood'),
    ],
    caption: 'Bond 26 becomes a heist film in which Rob is the sixth-best agent in his own movie. He calls it "freeing". Box office: enormous.',
  },
  cat: {
    lines: [
      L('penny', 'The cat.'),
      L('n', '...The cat.'),
      L('rob', 'Look at her. She is the only one who was honest with me this whole time.'),
      L('mono', 'That is MY cat! I expect you to give her—', 'shock'),
      L('cat', 'Mrow.'),
    ],
    caption: 'The cat gets top billing, a trailer and a fish-based contract. Reviews call her "unbothered". Dr. Monologue is her agent now. He finally has an audience.',
  },
};

export const FAILS = {
  monte: 'Dr. Monologue wins. He begins a victory monologue. It is long.',
  alps: 'Rob has become a snowman. A moody one.',
  london: 'The goons caught up. They would like a selfie.',
  lagoon: 'SPOTTED! Gnasher fishes Rob out. He was very polite about it.',
  volcano: 'Rob bonked a rock. The rock is fine.',
};
export const WINS = {
  monte: 'The cat winks. Dr. Monologue sulks. Mission complete!',
  alps: 'Parachute open. Gift shop: spared. Mission complete!',
  london: 'Six goons shaken. One suitcase lost. Mission complete!',
  lagoon: 'Ashore! Nobody saw a thing. Mission complete!',
  volcano: 'Out of the volcano. Hair: intact. Mission complete!',
};
export const ASSIST_LINE = 'Quentin: "Fine. FINE. Q\'s Assist: slower, gentler, easier. Tell no one."';

export const CREDITS = [
  ['SHAKEN, NOT CAST', 'title'],
  ['A Superdooperman game', 'big'],
  ['', ''],
  ['Art direction: Pappag', ''],
  ['Built by Superdooperman with Claude & Grok', ''],
  ['Music: Brook', ''],
  ['', ''],
  ['Starring', 'head'],
  ['Rob as 007, brooding', ''],
  ['Viva Gambit, Dunya Sands, Flo Nightshade', ''],
  ['Marlowe Quill, Zee Starling', ''],
  ['Quentin, N, Penny Moneyfeather', ''],
  ['Dr. Monologue (interrupted)', ''],
  ['Brim, Gnasher, and The Cat', ''],
  ['', ''],
  ['An unofficial, affectionate fan parody.', 'small'],
  ['Not affiliated with any film studio.', 'small'],
  ['All candidates are original characters.', 'small'],
  ['No cats were cast in the making of this game.', 'small'],
  ['...except one.', 'small'],
  ['', ''],
  ['Thanks for playing!', 'big'],
];
