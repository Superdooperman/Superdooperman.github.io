// Static rules data. Source and rationale for every number: docs/rules.md
export const SPECIES = ['shrimp', 'cod', 'lobster', 'swordfish', 'oyster'];
export const HARBOR = ['crab', 'club', 'research', 'barge', 'inuit'];
// Order matters: this is also the loop the solo Captain's wharf token follows.
export const WHARF = ['casino', 'bank', 'salvage', 'bait', 'canning', 'smokehouse', 'pub', 'buffet'];
export const SECTIONS = [...SPECIES, ...HARBOR, ...WHARF];

export const NAMES = {
  shrimp: 'Shrimp', cod: 'Cod', lobster: 'Lobster', swordfish: 'Swordfish', oyster: 'Oyster',
  crab: 'King Crab', club: "Captain's Club", research: 'Research Vessel', barge: 'Barge', inuit: 'Inuit',
  casino: 'Casino', bank: "Ama's Bank & Trust", salvage: 'Salvage Yard', bait: 'Bait Shop',
  canning: 'Ridback Canning Co.', smokehouse: 'Smokehouse', pub: "Fisherman's Pub", buffet: 'Seafood Buffet',
  coins: '3 Coins', harbor: 'Harbor', wharf: 'Wharf', market: 'Market',
};

// Box codes: '-' plain, L license, B boat, ? license-or-boat, F personal fishing, * building completes
const SEA = ['-', 'L', 'B', '-', '?', '-', 'B', '-', '?', '-', '-', '?'];
export const TRACKS = {
  shrimp: SEA, cod: SEA, lobster: SEA, swordfish: SEA, oyster: SEA,
  crab: ['-', '-', '-', '-', 'L', '-', 'B', '-', 'B', '-', 'B'],
  club: ['-', 'F', '-', '-', 'F', '-', '-', 'F'],
  research: ['B', 'B'],
  barge: ['-', '-', 'B'],
  inuit: ['B', '-', 'B'],
  casino: ['-', '*'], bank: ['*', '*', '*'], salvage: ['-', '*'], bait: ['-', '*'],
  canning: ['*'], smokehouse: ['-', '*'], pub: ['-', '-', '-', '*'], buffet: ['*'],
};

// Types that launch boats, with how many hulls the sheet has, VP each and fish capacity.
export const BOATS = {
  shrimp: { n: 3, vp: 2, cap: 4 }, cod: { n: 3, vp: 1, cap: 4 }, lobster: { n: 3, vp: 1, cap: 4 },
  swordfish: { n: 3, vp: 2, cap: 4 }, oyster: { n: 3, vp: 1, cap: 6 },
  crab: { n: 3, vp: 3, cap: 4 }, research: { n: 2, vp: 1, cap: 0 },
  barge: { n: 1, vp: 0, cap: 10 }, inuit: { n: 2, vp: 0, cap: 4 },
};
export const BOAT_TYPES = Object.keys(BOATS);
export const OYSTER_CAP = [6, 6, 8, 10]; // index = oyster licenses held

export const LICENSE3_VP = { shrimp: 5, cod: 6, lobster: 7, swordfish: 4, oyster: 3 };
export const CRAB_LICENSE_VP = 5;
export const SECOND_LICENSE_COINS = 2;

export const CRAB_BONUS = {
  building: '2 VP per finished building',
  fish: '1 VP per 6 fish',
  license: '1 VP per license',
  coins: '1 VP per 10 coins',
};
export const CRAB_BONUS_MAX = 10;

export const BUILDING_VP = { casino: 2, salvage: 2, bait: 2, canning: 1, smokehouse: 3, pub: 10, buffet: 0 };
export const BANK_BOX_VP = 2;
export const BUFFET_VP = [0, 1, 3, 6, 10, 15];
export const SALVAGE_USES = 3;

export const MARKET = [[40, 7], [30, 6], [20, 5], [12, 4], [5, 3], [0, 2]];
export const marketCoins = (fish) => MARKET.find(([min]) => fish >= min)[1];

export const INCOME_CAP = 10;
export const COIN_MAX = 118;
export const STARS = [
  3, 6, 9, 12, 15, 18,
  22, 26, 30, 34, 38,
  43, 48, 53, 58,
  63, 68, 73, 78,
  83, 88, 93, 98,
  103, 108, 113, 118,
];

export const BOAT_DIE = ['shrimp', 'cod', 'lobster', 'swordfish', 'oyster', 'coins'];
export const TOWN_DIE = ['harbor', 'harbor', 'wharf', 'wharf', 'market', 'market'];

// Solo prepares its pools as a 2-player game does.
export const poolSize = (players) => Math.max(2, players) + 1;
export const boatPool = (players) => Array(poolSize(players)).fill('boat');
export const townPool = (players) => [...Array(poolSize(players) - 1).fill('town'), 'boat'];
export const roundsFor = (players) => (players === 1 ? 8 : 10);

export const SOLO_RANKS = [[85, 'Salty Captain'], [75, 'O Captain! My Captain'], [65, 'Mate'], [50, 'Deckhand'], [0, 'Greenhorn']];
export const soloRank = (vp) => SOLO_RANKS.find(([min]) => vp >= min)[1];
