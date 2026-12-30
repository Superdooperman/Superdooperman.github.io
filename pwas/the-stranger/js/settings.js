// Persistent player settings.
const KEY = 'drifter-western-settings';

const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
/** First guess for a new player: phones start lower, and small-memory phones lower still. */
function guess() {
  if (!coarse) return 'high';
  return (navigator.deviceMemory || 4) >= 6 && (navigator.hardwareConcurrency || 4) >= 8 ? 'medium' : 'low';
}
const DEFAULTS = { music: 0.7, sfx: 0.85, quality: guess(), face: 'bearded', sensitivity: 1, invert: false, haptics: true, grain: true };

function load() {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || '{}') };
  } catch {
    return { ...DEFAULTS };
  }
}

const settings = load();
const listeners = new Set();
export default settings;
export const isMobile = coarse;

export function setSetting(key, value) {
  settings[key] = value;
  try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* private mode */ }
  for (const f of listeners) f(key, value);
}
export const onSetting = (f) => listeners.add(f);

export function rumble(pattern) {
  if (settings.haptics && navigator.vibrate && navigator.userActivation?.hasBeenActive) navigator.vibrate(pattern);
}
