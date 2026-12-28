// Seven sorties: briefing copy, radio traffic and the beat scripts that drive each fight.
// Scripts are generators. Yield a number to wait that many seconds, or a predicate to wait until it holds.

export const SORTIES = [
  {
    name: 'CISLUNAR SCRAMBLE', place: 'CISLUNAR SPACE', music: 's0', card: 'attract/attract_01_void.jpg',
    brief: () => 'Nachtschwalbe flight inbound from the dark side. Clear a path to Selene.',
    radio: () => ['card_01', 'hale_bark_02', 'cat_launch_03'],
  },
  {
    name: 'SCHRÖDINGER SURFACE', place: 'SCHRÖDINGER BASIN', music: 's1', card: 'attract/attract_02_selene.jpg',
    brief: () => 'Flak towers ring the crater. Stuka-Selene dive on the deck. The guns on the rim own the high air: the higher you fly, the harder they shoot. Stay low, stay mean.',
    radio: () => ['card_02', 'hale_bark_01'],
  },
  {
    name: 'TRENCH RUN', place: 'FESTUNG SELENE', music: 's2', card: 'briefings/brief03_04_sichel.jpg',
    brief: () => 'The Mondsichel guards the core. Thread the trench. Kill the rod.',
    radio: () => ['card_03', 'hale_bark_01'],
  },
  {
    name: 'KESSELGRUBE', place: 'FAR SIDE YARD', music: 's3', card: 'briefings/brief01_01_kesselgrube.jpg',
    brief: () => "Selene was the gun, not the hand. Open the yard. Don't answer a channel that goes quiet.",
    radio: () => ['card_04', 'hale_bark_04', 'hale_brief_01', 'fork_02', 'cat_launch_05'],
  },
  {
    name: 'STABZUG', place: 'MONDSTAB RAIL LINE', music: 's4', card: 'briefings/brief02_01_stabzug.jpg',
    brief: (f) => (f.forkDead ? "Fork's off the board. Stabzug is on the rail. Match speed. Kill the cradle." : 'Stabzug is on the rail. Meteor-iron flatcars, a cradle, AA on the tail. Match speed.'),
    radio: (f) => (f.forkDead ? ['card_05', 'hale_brief_02', 'cat_radio_01'] : ['card_05', 'hale_bark_05']),
  },
  {
    name: 'INSIDE THE STAFF', place: 'THE STAFF', music: 's5', card: 'briefings/brief03_02_mouth.jpg',
    brief: (f) => (f.sichelAlive ? "Mouth looks like a crater. It isn't. If Sichel is on the channel, do not chase him for sport." : "Sichel burned over Selene. If something wide comes up the throat, it isn't him. Shoot it anyway."),
    radio: (f) => ['card_06', 'rabe_radio_01', 'hale_bark_08', 'rabe_radio_02', 'cat_radio_02', f.sichelAlive ? 'hale_brief_03' : 'hale_bark_09'],
  },
  {
    name: 'OUT OF THE WELL', place: 'THE WELL', music: 's6', card: 'briefings/brief03_03_foundry.jpg',
    brief: () => 'That was the match. The Staff is the weapon. Burn with it, or fly.',
    radio: () => ['card_07', 'hale_bark_06', 'rabe_radio_03', 'cat_radio_03'],
  },
];

export const STILLS = {
  hale_brief_01: [
    ['brief01_01_kesselgrube', 'Far side is lighting up a second crater. Kesselgrube.'],
    ['brief01_02_second_rod', "They're loading another rod."],
    ['brief01_03_doors', 'Moonhogs will follow once you open the doors.'],
  ],
  hale_brief_02: [
    ['brief02_01_stabzug', 'Stabzug is on the rail.'],
    ['brief02_02_cradle', 'Meteor-iron flatcars, a cradle.'],
    ['brief02_03_aa_tail', 'AA cars on the tail.'],
    ['brief02_04_geist', "If a twin-engine ghost drops in, that's Geist."],
  ],
  hale_brief_03: [
    ['brief03_01_rod_stayed', "The yard is slag. The rod didn't leave."],
    ['brief03_02_mouth', "Mouth looks like a crater. It isn't."],
    ['brief03_03_foundry', 'You fly in, you kill the foundry, you fly out.'],
    ['brief03_04_sichel', 'If Sichel is on the channel, do not chase him.'],
  ],
};

const N = 'nachtschwalbe';
const W = 'wuerger';
const S = 'stuka';
const G = 'silbergeist';

function* cislunar(g) {
  g.objective('Break the Nachtschwalbe flight');
  g.waves(6);
  g.wingman('starfork', { lane: [-30, 3, -34], name: 'FORK' });
  g.wingman('starfork', { lane: [36, 9, -58], name: 'STARFORK 2' });
  g.wave([[N, -70, 18, 330], [N, 30, -6, 390], [N, 105, 34, 450]]);
  yield 0.6;
  g.vox('fork_01');
  g.vox('nacht_01');
  yield g.clear(0, 40);
  g.wave([[W, -20, 30, 520], [N, 150, -20, 560], [N, -160, 10, 560]]);
  yield g.clear(1, 32);
  g.wave([[W, -130, 20, 560], [W, 130, 26, 580], [N, 0, 60, 620]]);
  g.vox('wurger_01');
  yield g.clear(1, 36);
  g.wave([[N, -120, 0, 540], [N, -60, 26, 580], [N, 0, 46, 620], [N, 60, 26, 580], [N, 120, 0, 540]]);
  g.bark('mond');
  yield g.clear(1, 40);
  g.banner('SILBERGEIST INBOUND', 'red');
  g.wave([[G, 80, 90, 700], [W, -90, 10, 600]]);
  yield g.clear(0, 45);
  g.wave([[W, -110, -10, 560], [W, 110, 30, 580], [N, 0, 50, 600], [N, -190, 40, 640], [N, 190, -30, 640]]);
  g.bark('mond');
  yield g.clear(0);
}

function* schrodinger(g) {
  g.objective('Silence the flak towers');
  g.waves(5);
  g.wingman('starfork', { lane: [-34, 8, -40], name: 'FORK' });
  g.towers([[120, 560], [-330, 260], [430, 20], [-620, -420], [260, -640], [-120, -1050]]);
  g.track('TOWERS', 'tower');
  g.wave([[N, -60, 40, 420], [N, 70, 52, 470]]);
  yield 4.5;
  g.siren();
  g.wave([[S, -120, 190, 560, { dive: true }], [S, 110, 210, 600, { dive: true }]], false);
  g.vox('stuka_01');
  yield g.clear(1, 34);
  g.wave([[N, 130, 40, 540], [N, -130, 60, 560], [W, 0, 80, 600]]);
  yield g.clear(1, 34);
  g.siren();
  g.wave([[S, -150, 200, 560, { dive: true }], [S, 0, 230, 620, { dive: true }], [S, 150, 200, 560, { dive: true }]]);
  yield g.clear(1, 34);
  g.banner('SILBERGEIST INBOUND', 'red');
  g.wave([[G, -90, 110, 700], [N, 110, 50, 560], [N, 160, 70, 590]]);
  g.bark('mond');
  yield g.clear(1, 38);
  g.siren();
  g.wave([[W, -80, 60, 560], [W, 90, 70, 580], [S, 0, 220, 600, { dive: true }]]);
  yield () => g.count('tower') === 0 && g.hostiles() === 0;
}

function* trench(g) {
  g.objective('Thread the trench');
  g.waves(4);
  const s0 = g.s();
  g.wallGuns([[330, -1, -18], [430, 1, 16], [620, -1, 22], [700, 1, -20], [900, 1, 8], [980, -1, -24], [1240, -1, 14], [1310, 1, -12], [1560, 1, 24], [1640, -1, -6], [1940, -1, 18], [2010, 1, -20], [2360, 1, 12], [2440, -1, -16], [2840, -1, 20], [2920, 1, -8], [3340, 1, 18], [3420, -1, -18], [3800, -1, 6], [3880, 1, -22]]);
  g.wave([[N, -14, 14, 330], [N, 16, 2, 390]]);
  yield g.clear(0, 14);
  g.pylon(560, -10, 10);
  g.wave([[W, 0, 18, 480], [N, -20, -8, 520]]);
  yield g.clear(0, 16);
  g.pylon(700, 12, -8);
  g.wave([[N, -18, 6, 460], [N, 18, 20, 500], [W, 0, -10, 560]]);
  yield g.clear(1, 18);
  g.wave([[N, -22, 22, 460], [N, 22, 22, 460], [N, 0, -14, 500]]);
  yield () => g.s() - s0 > 3300 || (g.s() - s0 > 2600 && g.hostiles() === 0);
  yield 1.5;
  g.banner('BOSS INBOUND: MONDSICHEL', 'red');
  g.objective('Bring down the Mondsichel');
  g.music('boss');
  g.sichelBoss();
  g.vox('cat_boss_01');
  g.vox('sichel_02');
  yield () => g.flag('ejecting');
  g.objective('Finish him, or let him go');
  yield () => g.flag('ejectDone');
  yield 2.6;
}

function* kesselgrube(g, f) {
  g.objective('Open the yard: destroy the door guns');
  g.waves(5);
  if (!f.forkDead) {
    g.wingman('starfork', { lane: [-32, 6, -36], name: 'FORK', id: 'fork' });
    g.vox('fork_04');
  }
  g.wingman('moonhog', { lane: [74, 40, -210], name: 'MOONHOG 1' });
  g.wingman('moonhog', { lane: [116, 54, -270], name: 'MOONHOG 2' });
  g.towers([[-170, 420], [210, 180], [-300, -420], [300, -520], [0, -900]]);
  g.track('DOOR GUNS', 'tower');
  g.wave([[N, -80, 30, 430], [W, 60, 44, 500]]);
  yield 5;
  g.siren();
  g.wave([[S, 100, 200, 560, { dive: true }], [S, -110, 210, 600, { dive: true }]], false);
  yield g.clear(1, 30);
  g.wave([[W, -100, 60, 560], [N, 100, 40, 540], [N, 150, 60, 580]]);
  g.bark('mond');
  yield g.clear(1, 32);
  if (!f.forkDead) {
    g.music('rescue');
    g.peel();
    g.waveMark();
    g.vox('fork_03');
    g.vox('wurger_02');
    yield () => g.flag('peelDone');
    yield 2;
    g.objective('Open the yard: destroy the door guns');
  }
  g.siren();
  g.wave([[W, -120, 50, 560], [W, 120, 60, 580], [S, 0, 220, 600, { dive: true }]]);
  yield g.clear(1, 34);
  g.wave([[N, -120, 40, 540], [N, 120, 44, 540], [W, 0, 90, 600]]);
  yield () => g.count('tower') === 0 && g.hostiles() === 0;
  yield 1;
  g.objective('Blast the yard doors');
  g.doors();
  g.banner('GUNS DOWN: BLAST THE DOORS', 'amber');
  g.vox('fork_04');
  yield () => g.flag('doorsDown');
  g.objective('Fly through');
  yield () => g.flag('through');
}

function* stabzug(g, f) {
  g.objective('Kill the shield emitters');
  g.waves(3);
  if (!f.forkDead) g.wingman('starfork', { lane: [-30, 7, -30], name: 'FORK', id: 'fork' });
  g.train();
  g.banner('MATCH SPEED: KILL THE EMITTERS', 'amber');
  g.vox('cat_boss_02');
  g.wave([[N, -34, 26, 420], [N, 34, 32, 470]]);
  yield 9;
  g.wave([[G, 24, 30, 620], [W, -30, 24, 520]]);
  g.vox('cat_boss_03');
  g.vox('geist_01');
  yield () => g.flag('cradle');
  g.objective('Destroy the Eisenwurm and its cradle');
  yield 5;
  g.wave([[N, -36, 24, 480], [W, 36, 30, 520]], false);
  yield 16;
  if (!g.flag('trainDead')) {
    g.wave([[G, -26, 34, 640]]);
    g.vox('geist_02');
  }
  let next = g.time() + 24;
  while (!g.flag('trainDead')) {
    yield () => g.flag('trainDead') || g.time() > next;
    if (g.flag('trainDead')) break;
    g.wave([[N, -34, 26, 480], [N, 34, 20, 520]], false);
    next = g.time() + 26;
  }
  yield 3.5;
}

function* staff(g, f) {
  g.objective('Fly the throat');
  g.waves(3);
  g.wallGuns([[320, -1, 0], [470, 1, 0], [680, -1, 0], [840, 1, 0], [1100, 1, 0], [1260, -1, 0], [1600, -1, 0], [1760, 1, 0], [2150, 1, 0], [2300, -1, 0]]);
  g.wave([[N, -16, 12, 340], [W, 16, -6, 420]]);
  g.vox('rabe_02');
  yield g.clear(0, 15);
  g.pylon(620, 0, 0);
  g.wave([[N, -20, 10, 460], [N, 20, 10, 460], [W, 0, -16, 520]]);
  yield g.clear(0, 17);
  g.banner('CLEAR THE DRONES', 'amber');
  g.objective(f.sichelAlive ? 'Drive Sichel out of the throat' : 'Shoot the wide wing');
  g.throatWing(f.sichelAlive);
  if (f.sichelAlive) {
    g.vox(['cat_boss_04', 'sichel_03', 'sichel_alt_01', 'sichel_alt_02']);
  } else g.vox('sichel_05');
  yield () => g.flag('wingGone');
  yield 1.5;
  g.openChamber();
  g.objective('Reach the foundry');
  yield () => g.flag('inChamber');
  g.waveMark();
  g.banner('FOUNDRY CORE', 'red');
  g.objective('Break the five emitters');
  g.core();
  g.vox('cat_boss_05');
  g.vox(g.flags.sichelAlive ? 'sichel_04' : 'rabe_01');
  yield () => g.flag('coreOpen');
  g.objective('Destroy the foundry core');
  yield () => g.flag('coreDead');
  g.vox('rabe_03');
  yield 5;
}

function* well(g) {
  g.objective('Get out of the well');
  g.waves(4);
  g.escape();
  g.vox('rabe_04');
  g.banner('THE WELL IS CLOSING', 'red');
  g.wallGuns([[380, -1, 0], [560, 1, 0], [960, 1, 0], [1500, -1, 0], [2100, 1, 0], [2900, -1, 0], [3700, 1, 0], [4600, -1, 0]]);
  g.debris(9, 260);
  g.wave([[N, -16, 14, 380], [W, 18, -4, 440]]);
  yield 8;
  g.pylon(640, -16, 0);
  g.pylon(640, 16, 0);
  yield 2;
  g.shock();
  yield 5;
  if (g.flags.sichelAlive) {
    g.lastSichel();
    g.vox('sichel_alt_03');
  }
  g.wave([[N, 20, 10, 460], [N, -20, -10, 500]]);
  yield 7;
  g.banner('FALLING PANELS', 'amber');
  g.debris(10, 420);
  yield 6;
  g.shock();
  yield 3;
  g.wave([[W, -18, 12, 460], [W, 18, 12, 460], [N, 0, -16, 520]]);
  yield 9;
  g.banner('MOUTH COLLAPSING', 'red');
  g.debris(12, 420);
  g.pylon(700, 0, 18);
  g.pylon(760, 0, -18);
  yield 7;
  g.shock();
  g.wave([[N, -20, 12, 460], [N, 20, 12, 460]]);
  yield 9;
  g.debris(8, 380);
  yield 5;
  g.breakout();
  g.vox('cat_win_02');
  yield () => g.flag('out');
}

export const SCRIPTS = [cislunar, schrodinger, trench, kesselgrube, stabzug, staff, well];
