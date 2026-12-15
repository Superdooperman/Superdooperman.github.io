// Audio playback: module file first, speechSynthesis fallback. © 2026 Superdooperman
import * as store from './store.js';

let current = null;
let currentResolve = null;
let ctx = { mod: null };

export function setModule(mod) { ctx.mod = mod; }

export function stop() {
  if (current) { try { current.pause(); } catch (e) { /* ignore */ } current = null; }
  if (window.speechSynthesis) { try { window.speechSynthesis.cancel(); } catch (e) { /* ignore */ } }
  if (currentResolve) { const r = currentResolve; currentResolve = null; r(false); }
}

/** Pick a path from an audio value ("path" or {voiceKey: path}). prefer: voice key or list of keys. */
export function pick(audio, prefer) {
  if (!audio) return null;
  if (typeof audio === 'string') return audio;
  const prefs = [].concat(prefer || []).filter(Boolean);
  const vp = store.settings().voice;
  if (vp && vp !== 'auto') prefs.push(vp);
  for (const k of prefs) if (audio[k]) return audio[k];
  for (const k of Object.keys(audio)) if (audio[k]) return audio[k];
  return null;
}

export function voiceKeys(audio) {
  if (!audio || typeof audio !== 'object') return [];
  return Object.keys(audio).filter((k) => audio[k]);
}

function rate() { return +store.settings().rate || 1; }

function speak(text, lang) {
  return new Promise((resolve) => {
    const synth = window.speechSynthesis;
    if (!synth || !text || typeof SpeechSynthesisUtterance === 'undefined') return resolve(false);
    try {
      synth.cancel();
      const u = new SpeechSynthesisUtterance(text);
      // no browser voice when the module says so (ilo: fallbackLocale null) - a wrong-language voice is worse than silence
      if (ctx.mod && (ctx.mod.tts.audioAvailable === false || !ctx.mod.tts.fallbackLocale) && !lang) return resolve(false);
      u.lang = lang || ctx.mod.tts.fallbackLocale;
      u.rate = rate();
      const vs = synth.getVoices ? synth.getVoices() : [];
      const v = vs.find((x) => x.lang && x.lang.replace('_', '-').toLowerCase().startsWith(u.lang.toLowerCase().slice(0, 2)));
      if (v) u.voice = v;
      let done = false;
      const fin = (ok) => { if (!done) { done = true; resolve(ok); } };
      u.onend = () => fin(true);
      u.onerror = () => fin(false);
      currentResolve = fin;
      synth.speak(u);
      setTimeout(() => fin(false), Math.max(4000, text.length * 400));
    } catch (e) { resolve(false); }
  });
}

/**
 * Play audio. src: relative module path, an audio object, or null. opts: {text, prefer, lang, absolute}
 * Resolves true when played to the end, false otherwise (never rejects).
 */
export function play(src, opts = {}) {
  stop();
  let path = typeof src === 'string' ? src : pick(src, opts.prefer);
  const url = path ? (opts.absolute ? path : (ctx.mod ? ctx.mod.url(path) : path)) : null;
  if (!url) return speak(opts.text, opts.lang);
  return new Promise((resolve) => {
    const a = new Audio();
    a.preload = 'auto';
    current = a;
    let settled = false;
    const fin = (ok) => { if (settled) return; settled = true; if (current === a) current = null; currentResolve = null; resolve(ok); };
    currentResolve = fin;
    a.addEventListener('ended', () => fin(true));
    a.addEventListener('error', () => {
      if (settled) return;
      // file missing/unplayable -> synthesized fallback
      speak(opts.text, opts.lang).then(fin);
    });
    a.src = url;
    a.playbackRate = rate();
    try { a.preservesPitch = true; } catch (e) { /* ignore */ }
    const p = a.play();
    if (p && p.catch) p.catch((err) => {
      if (settled) return;
      if (err && err.name === 'NotAllowedError') fin(false); // autoplay blocked: user can tap replay
      else if (err && err.name !== 'AbortError') speak(opts.text, opts.lang).then(fin);
    });
  });
}

/** Play a list in sequence; onIndex(i) is called before each item. Returns a cancel fn via token. */
export async function playSequence(items, onIndex, token = {}) {
  for (let i = 0; i < items.length; i++) {
    if (token.cancelled) return false;
    onIndex && onIndex(i);
    await play(items[i].src, { text: items[i].text, prefer: items[i].prefer });
    if (token.cancelled) return false;
    await new Promise((r) => setTimeout(r, 350));
  }
  onIndex && onIndex(-1);
  return true;
}

export async function fetchArrayBuffer(path) {
  const url = ctx.mod ? ctx.mod.url(path) : path;
  const r = await fetch(url);
  if (!r.ok) throw new Error('audio ' + r.status);
  return r.arrayBuffer();
}

export function hasTTS() { return !!window.speechSynthesis; }
