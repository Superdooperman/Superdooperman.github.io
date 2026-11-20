// Save/progress state machine. Pure: storage adapter is injected ({getItem,setItem}).
import { LEVEL_COUNT } from './levels.js';

export const SAVE_KEY = 'shaken-not-cast.save.v1';

export function defaultSettings() {
  return { touch: 'auto', music: true, sfx: true, assist: false, shake: true };
}

export function defaultSave() {
  return {
    v: 1,
    started: false,
    done: Array(LEVEL_COUNT).fill(false),
    fails: Array(LEVEL_COUNT).fill(0),
    assist: Array(LEVEL_COUNT).fill(false),
    castingIntroSeen: false,
    eggs: {},
    endings: {},
    sparkle: false,
    settings: defaultSettings(),
  };
}

export function normalize(raw) {
  const d = defaultSave();
  if (!raw || typeof raw !== 'object') return d;
  const s = { ...d, ...raw, settings: { ...d.settings, ...(raw.settings || {}) } };
  for (const k of ['done', 'fails', 'assist']) {
    const arr = Array.isArray(raw[k]) ? raw[k] : [];
    s[k] = d[k].map((v, i) => (arr[i] === undefined ? v : arr[i]));
  }
  s.eggs = { ...(raw.eggs || {}) };
  s.endings = { ...(raw.endings || {}) };
  if (!['auto', 'on', 'off'].includes(s.settings.touch)) s.settings.touch = 'auto';
  return s;
}

export function loadSave(storage) {
  try {
    const txt = storage && storage.getItem(SAVE_KEY);
    return normalize(txt ? JSON.parse(txt) : null);
  } catch {
    return defaultSave();
  }
}

export function writeSave(storage, s) {
  try { storage && storage.setItem(SAVE_KEY, JSON.stringify(s)); return true; } catch { return false; }
}

// New game: reset mission progress but keep eggs, endings, settings (they are trophies).
export function newGame(s) {
  const d = defaultSave();
  return { ...s, started: true, done: d.done, fails: d.fails, assist: d.assist, castingIntroSeen: false };
}

export const levelsDone = s => s.done.filter(Boolean).length;
export const isUnlocked = (s, i) => (i >= LEVEL_COUNT ? s.done.every(Boolean) : i === 0 || !!s.done[i - 1] || !!s.done[i]);
export const castingUnlocked = s => s.done.every(Boolean);
export function nextLevel(s) {
  const i = s.done.findIndex(d => !d);
  return i === -1 ? LEVEL_COUNT : i;
}

export function completeLevel(s, i) {
  s.done[i] = true;
  s.fails[i] = 0;
  return s;
}

// Returns {fails, offerAssist}. After 2 fails Quentin offers his assist.
export function recordFail(s, i) {
  s.fails[i] = (s.fails[i] || 0) + 1;
  return { fails: s.fails[i], offerAssist: s.fails[i] >= 2 && !assistOn(s, i) };
}

export const assistOn = (s, i) => !!(s.settings.assist || s.assist[i]);
export function setAssist(s, i, on = true) { s.assist[i] = on; return s; }
