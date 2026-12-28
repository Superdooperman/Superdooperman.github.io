// Every recorded line: text, speaker, portrait and the radio queue that plays them.
// Queues run on measured durations, so subtitles stay correct even before audio is unlocked.
import audio from './audio.js';

/** id: [subtitle, seconds] */
export const LINES = {
  cat_launch_01: ["Voidcat's up. Tailhook's still on. Don't ask.", 5.56],
  cat_launch_02: ["Deck looks smaller from up here.", 2.53],
  cat_launch_03: ["One moon. Three problems. Let's go.", 4.02],
  cat_launch_04: ["If I die, tell the fusion ring it was pretty.", 3.87],
  cat_launch_05: ["Tell the deck I'm still ugly enough to launch.", 3.16],
  cat_kill_01: ["Splash. Send the next one.", 2.77],
  cat_kill_02: ["That's a wing you don't get back.", 2.48],
  cat_kill_03: ["Too slow for a dart.", 1.91],
  cat_kill_04: ["Painted him. Next.", 3.06],
  cat_kill_05: ["Fork would've liked that one.", 2.17],
  cat_hurt_01: ["She holds. She always holds.", 3.40],
  cat_hurt_02: ["Shields are a suggestion.", 2.30],
  cat_hurt_03: ["Don't you quit on me, you fat beautiful boat.", 3.47],
  cat_hurt_04: ["Okay. Now I'm insulted.", 2.77],
  cat_hurt_05: ["Hook, I'm leaking pretty.", 1.83],
  cat_boss_01: ["Wide wing. Bad manners.", 3.03],
  cat_boss_02: ["Train doesn't get a vote.", 2.69],
  cat_boss_03: ["Geist. Heard you were rare.", 2.56],
  cat_boss_04: ["You ejected. Rude.", 2.93],
  cat_boss_05: ["Core's a bell. I'm the clapper.", 3.89],
  cat_win_01: ["Pacific stays blue. That's the order.", 3.50],
  cat_win_02: ["Out of the well. Somebody catch me.", 2.98],
  cat_win_03: ["Tell Hale I still got the hook.", 2.27],
  cat_lose_01: ["Rod's still up. Then so am I.", 2.74],
  cat_radio_01: ["She peeled off. That's the job.", 3.50],
  cat_radio_02: ["Save the speech. I'm coming in on the hook anyway.", 3.47],
  cat_radio_03: ["Hook. I'm not done being a problem.", 2.72],
  hale_bark_01: ["Do not let them finish the rod.", 2.61],
  hale_bark_02: ["Three sorties. One moon. Launch.", 4.28],
  hale_bark_03: ["Fork's off the board.", 2.06],
  hale_bark_04: ["That was the gun. Not the hand.", 3.29],
  hale_bark_05: ["Come home on the hook.", 1.96],
  hale_bark_06: ["Cat. Turn around.", 2.59],
  hale_bark_07: ["The Pacific's still blue.", 2.35],
  hale_bark_08: ["Cut him off.", 1.67],
  hale_bark_09: ["Sichel burned over Selene. If something wide comes up the throat, it isn't him. Shoot it anyway.", 7.73],
  hale_brief_01: ["Cat. Selene's dark. That was the gun, not the hand. Far side is lighting up a second crater. Kesselgrube.", 31.37],
  hale_brief_02: ["Fork's off the board. Don't sit on that channel. She peeled a pair so the hogs could line up. Stabzug is on the rail. Match speed. Kill the cradle.", 31.97],
  hale_brief_03: ["The yard is slag. The rod didn't leave. The Staff. Mouth looks like a crater. It isn't. Launch.", 32.00],
  fork_01: ["Starfork, on your left. Try not to hog it.", 3.76],
  fork_02: ["Starfork's fueled. I got your left.", 3.42],
  fork_03: ["Pair on me. I'm peeling.", 2.51],
  fork_04: ["Cat, yard doors are shut. Open them.", 3.89],
  fork_05: ["Tell Hale I—", 3.60],
  mond_01: ["Selene sees you.", 2.80],
  mond_02: ["The rod is already falling.", 2.85],
  mond_03: ["Vacuum does not take prisoners.", 3.32],
  mond_04: ["Turn around. The dark side is ours.", 4.02],
  mond_05: ["Your hook has nothing to catch.", 3.13],
  mond_06: ["Staff does not miss.", 2.14],
  mond_07: ["Little boat. Big grave.", 3.19],
  nacht_01: ["Head-on. Then we turn.", 3.13],
  wurger_01: ["Pair. Now.", 1.99],
  wurger_02: ["He is mine. You take the wingman.", 3.29],
  stuka_01: ["Dive. Dive. The deck is already dead.", 3.76],
  geist_01: ["Rare enough for you?", 2.17],
  geist_02: ["I only come down for the cradle.", 3.21],
  sichel_01: ["You cracked my wing. I kept the name.", 4.00],
  sichel_02: ["Leading edge. Don't blink.", 3.32],
  sichel_03: ["See you in the throat.", 2.80],
  sichel_04: ["The Staff kept a seat for you.", 3.32],
  sichel_05: ["Wide wing. You still can't read it.", 3.24],
  sichel_alt_01: ["Ejected. Rude of me. Still flying.", 3.47],
  sichel_alt_02: ["Second wing. Same pilot. Try to finish it.", 4.18],
  sichel_alt_03: ["If the well closes, I go with it. So do you.", 4.39],
  rabe_01: ["The fortress was a courtesy.", 2.80],
  rabe_02: ["We chose the Moon over the ruins.", 4.34],
  rabe_03: ["That was the match.", 2.90],
  rabe_04: ["Burn with it, or fly.", 4.00],
  rabe_radio_01: ["Pacific Void Command. You broke a battery and a yard. The Staff thanks you for the map.", 8.99],
  rabe_radio_02: ["You are already in the mouth, Captain. We simply haven't closed it.", 7.39],
  rabe_radio_03: ["That was the match. The Staff is the weapon. Burn with it, or fly.", 9.51],
  card_01: ["Sortie one. Dark side.", 3.24],
  card_02: ["Sortie two. Stay low.", 3.19],
  card_03: ["Sortie three. Kill the rod.", 3.47],
  card_04: ["Kesselgrube. The yard is awake.", 3.32],
  card_05: ["Stabzug. Match speed.", 3.24],
  card_06: ["Inside the Staff.", 2.04],
  card_07: ["Out of the well.", 1.59],
};

const SPEAKERS = {
  cat: ['CAT', 'cat', 'VOIDCAT LEAD', 'ally'],
  hale: ['HALE', 'hale', 'PACIFIC VOID COMMAND', 'ally'],
  fork: ['FORK', 'fork', 'STARFORK', 'ally'],
  rabe: ['RABE', 'rabe', 'MONDSTAB STAFF', 'axis'],
  sichel: ['SICHEL', 'sichel', 'MONDSICHEL', 'axis'],
  geist: ['GEIST', 'geist', 'SILBERGEIST', 'axis'],
  mond: ['MONDSTAB', 'mond', 'OPEN CHANNEL', 'axis'],
  nacht: ['MONDSTAB', 'mond', 'NACHTSCHWALBE', 'axis'],
  wurger: ['MONDSTAB', 'mond', 'WÜRGER', 'axis'],
  stuka: ['MONDSTAB', 'mond', 'STUKA-SELENE', 'axis'],
  card: ['PVC', null, 'FLIGHT CONTROL', 'ally'],
};
const CLOSE = /^(cat_hurt_|cat_kill_|fork_03|fork_05|sichel_|geist_|mond_|nacht_|wurger_|stuka_)/;

export function describe(id) {
  const [name, port, unit, side] = SPEAKERS[id.split('_')[0]];
  const file = port ? `port_${port}${CLOSE.test(id) ? '_close' : ''}` : null;
  return {
    id, name, unit, side, text: LINES[id][0], duration: LINES[id][1],
    portrait: file ? `./img/portraits/radio/${file}.webp` : null,
    fallback: file ? `./img/portraits/${file}.png` : null,
  };
}

const flags = { forkDead: false, sichelAlive: true };
const BANKS = {
  cat_kill: ['cat_kill_01', 'cat_kill_02', 'cat_kill_03', 'cat_kill_04', 'cat_kill_05'],
  cat_launch: ['cat_launch_01', 'cat_launch_02', 'cat_launch_03', 'cat_launch_04', 'cat_launch_05'],
  mond: ['mond_01', 'mond_02', 'mond_03', 'mond_04', 'mond_05', 'mond_06', 'mond_07'],
};

/** Story gates carried over from the original campaign. */
function allowed(id) {
  if (!LINES[id]) return false;
  if (id.startsWith('sichel_alt') && !flags.sichelAlive) return false;
  if ((id === 'cat_kill_05' || id === 'hale_brief_02' || id === 'cat_radio_01') && !flags.forkDead) return false;
  if (id.startsWith('fork_') && id !== 'fork_05' && flags.forkDead) return false;
  if (id === 'hale_bark_09' && flags.sichelAlive) return false;
  if (id === 'hale_brief_03' && !flags.sichelAlive) return false;
  return true;
}

const GAP = 0.28;
let queue = [];
let current = null;
let left = 0;
let barkCd = 0;
let source = null;
let last = null;

const vox = {
  onLine: null,
  onIdle: null,
  get lastId() { return last; },
  get busy() { return !!current || queue.length > 0; },
  flags,
  setFlags(f) { Object.assign(flags, f); },
  preload: () => audio.preloadVoice(Object.keys(LINES).map((id) => `./vox/${id}.mp3`)),

  /** Queue one line, or a list, behind whatever is already on the channel. */
  say(ids, { force = false } = {}) {
    for (const id of [].concat(ids)) if (force ? LINES[id] : allowed(id)) queue.push(id);
    if (!current) next();
  },
  /** Cut the channel and speak now. */
  interrupt(id, { force = false } = {}) {
    if (!(force ? LINES[id] : allowed(id))) return false;
    stop();
    queue = [];
    start(id);
    return true;
  },
  /** Flavour chatter: dropped unless the channel is clear. */
  bark(bank) {
    if (barkCd > 0 || vox.busy) return;
    const ids = (BANKS[bank] || [].concat(bank)).filter(allowed);
    if (!ids.length) return;
    barkCd = 5;
    start(ids[(Math.random() * ids.length) | 0]);
  },
  update(dt) {
    barkCd = Math.max(0, barkCd - dt);
    if (!current) return;
    left -= dt;
    if (left <= 0) {
      current = null;
      next();
    }
  },
  clear() {
    queue = [];
    stop();
    current = null;
    vox.onLine?.(null);
  },
};

function stop() {
  try { source?.stop(); } catch { /* already ended */ }
  source = null;
}

function start(id) {
  current = last = id;
  left = LINES[id][1] + GAP;
  source = audio.playVoice(`./vox/${id}.mp3`, (s) => { if (current === id) source = s; else try { s.stop(); } catch { /* ended */ } });
  audio.duck(LINES[id][1]);
  vox.onLine?.(describe(id));
}

function next() {
  const id = queue.shift();
  if (id) start(id);
  else {
    vox.onLine?.(null);
    vox.onIdle?.();
  }
}

export default vox;
