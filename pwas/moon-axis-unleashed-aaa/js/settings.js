// Persistent player settings.
const KEY = 'moon-axis-aaa-settings';

const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
const DEFAULTS = { music: 0.6, sfx: 0.8, voice: 1, quality: coarse ? 'medium' : 'high', bloom: true, invert: false, sensitivity: 1, haptics: true };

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

export function setSetting(key, value) {
  settings[key] = value;
  try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* private mode */ }
  for (const f of listeners) f(key, value);
}

export const onSetting = (f) => listeners.add(f);

export function rumble(pattern) {
  if (settings.haptics && navigator.vibrate && navigator.userActivation?.hasBeenActive) navigator.vibrate(pattern);
}
