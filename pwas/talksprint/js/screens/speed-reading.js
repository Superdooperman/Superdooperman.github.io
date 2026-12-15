// Speed reading (#/write/speed): flash real words / short chunks (1–2 word sentences + script word items)
// for a limited time that shrinks with your streak. Self-check aloud or pick the meaning. © 2026 Superdooperman
import { h, btn, topbar, swap, put, shuffle, debugMode, tl, langName } from '../ui.js';
import * as store from '../store.js';
import * as audio from '../audio.js';
import * as writing from '../writing.js';

const ROUNDS = 10;
const START = 2.5, MIN = 0.9, SPEEDUP = 0.88;

export function pool(mod) {
  const out = [];
  const seen = new Set();
  const add = (x) => { if (!x.text || seen.has(x.text) || !x.meaning) return; seen.add(x.text); out.push(x); };
  for (const s of mod.sentences) {
    const core = s.text.replace(/[.,!?~…"“”]/g, '').trim();
    const words = core.split(/\s+/).filter(Boolean);
    if (words.length >= 1 && words.length <= 2 && s.register !== 'banmal') add({ id: s.id, text: core, rr: s.romanization, meaning: s.translation, audio: s.audio, words: words.length });
  }
  if (mod.script) for (const it of mod.scriptItemById.values()) if (it.kind === 'word') add({ id: it.id, text: it.glyph, rr: it.rr, meaning: it.meaning, audio: it.audio, words: 1 });
  return out;
}

export function render(app) {
  const mod = app.mod;
  const items = pool(mod);
  const dbg = debugMode();
  const root = h('div.screen.speed');
  const body = h('div');
  put(root, topbar('Speed reading', { parent: 'write' }), body);
  let live = null; // running round: {save()} -> records the partial result
  if (items.length < 4) { put(body, h('div.card.empty', null, h('p', null, 'Not enough words available yet.'))); return root; }
  let mode = 'meaning';
  let timers = [];
  const later = (fn, ms) => { const t = setTimeout(fn, ms); timers.push(t); return t; };
  const clear = () => { timers.forEach(clearTimeout); timers = []; };

  const intro = () => {
    clear();
    const seg = h('div.seg', { role: 'group', 'aria-label': 'Mode' },
      h('button' + (mode === 'meaning' ? '.sel' : ''), { type: 'button', 'data-test': 'speed-mode-meaning', onclick: () => { mode = 'meaning'; intro(); } }, 'Pick the meaning'),
      h('button' + (mode === 'aloud' ? '.sel' : ''), { type: 'button', 'data-test': 'speed-mode-aloud', onclick: () => { mode = 'aloud'; intro(); } }, 'Read it aloud'));
    const last = writing.W().speed.slice(-1)[0];
    swap(body, h('div.card.speed-intro', null,
      h('h2', null, '⚡ Flash reading'),
      h('p', null, 'Real words and short chunks flash for ', h('b', null, START + 's'), ' — faster as your streak grows. Read the whole block at a glance instead of letter by letter.'),
      seg,
      last ? h('p.muted.small', null, `Last run: ${last.correct}/${last.rounds} · ${last.wpm} words/min`) : null,
      btn('Start', run, 'primary big block', { 'data-test': 'speed-start' })));
  };

  function run() {
    const deck = shuffle(items).slice(0, ROUNDS);
    let i = 0, correct = 0, streak = 0, best = 0, words = 0;
    const t0 = store.now();
    const scoreEl = h('span.badge', { 'data-test': 'speed-score' }, '0');
    let saved = false;
    const end = (silent) => {
      clear();
      live = null;
      audio.stop();
      const mins = Math.max(1 / 60, (store.now() - t0) / 60000);
      const res = { mode, rounds: i, correct, bestStreak: best, wpm: Math.round(words / mins), seconds: Math.round((store.now() - t0) / 1000) };
      if (i > 0 && !saved) { saved = true; writing.recordSpeed(res); }
      if (silent === true) return;
      swap(body, h('div.card.end-card', { 'data-test': 'speed-result' },
        h('div.big-emoji', { 'aria-hidden': 'true' }, '⚡'),
        h('h2', null, 'Speed reading done'),
        h('p.score', null, correct + ' / ' + i),
        h('p.muted', null, `${res.wpm} words/min · best streak ${best}`),
        h('div.actions', null, btn('Again', intro, 'primary', { 'data-test': 'speed-again' }), btn('Writing hub', () => app.go('write'), 'ghost'))));
    };
    const next = () => {
      clear();
      if (i >= deck.length) return end();
      const it = deck[i];
      const secs = Math.max(MIN, START * Math.pow(SPEEDUP, streak));
      const word = h('div.speed-word', { lang: tl(), 'data-test': 'speed-word' }, it.text);
      const bar = h('div.timer-bar', { 'data-test': 'speed-timer' }, h('span'));
      bar.firstChild.style.setProperty('animation-duration', secs + 's', 'important');
      const area = h('div.speed-area');
      let answered = false;
      const reveal = h('div.read-reveal');
      const advance = (ok) => {
        if (answered) return; answered = true;
        bar.classList.add('stop');
        i++;
        if (ok) { correct++; streak++; best = Math.max(best, streak); words += it.words || 1; } else streak = 0;
        scoreEl.textContent = String(correct);
        later(next, ok ? 650 : 1300);
      };
      const hide = () => { if (!answered) word.classList.add('masked'); };
      later(hide, secs * 1000);
      if (mode === 'meaning') {
        const opts = shuffle([it, ...shuffle(items.filter((x) => x !== it && x.meaning !== it.meaning)).slice(0, 3)]);
        const btns = opts.map((o) => h('button.opt', { type: 'button', 'data-test': 'speed-opt', 'data-ok': dbg ? String(o === it) : null, onclick: (e) => {
          if (answered) return;
          const ok = o === it;
          e.currentTarget.classList.add(ok ? 'right' : 'wrong');
          if (!ok) btns[opts.indexOf(it)].classList.add('right');
          word.classList.remove('masked');
          swap(reveal, h('b.rr', null, it.rr || ''));
          audio.play(it.audio, { text: it.text });
          advance(ok);
        } }, o.meaning));
        swap(area, h('div.opts', null, btns), reveal);
      } else {
        const grade = h('div.row.spread');
        swap(area, reveal, h('div.rv-answer', null, btn('🗣️ Read it aloud — reveal', () => {
          word.classList.remove('masked');
          bar.classList.add('stop');
          clearTimeout(timers[0]);
          swap(reveal, h('b.rr', null, it.rr || ''), h('p', null, it.meaning));
          audio.play(it.audio, { text: it.text });
          swap(area, reveal, grade);
          swap(grade, btn('Missed', () => advance(false), 'ghost', { 'data-test': 'speed-miss' }), btn('Got it ✓', () => advance(true), 'primary', { 'data-test': 'speed-got' }));
        }, 'primary big block', { 'data-test': 'speed-reveal' })));
      }
      swap(body, h('div.card.speed-card', { 'data-test': 'speed-card' },
        h('div.row.spread', null, h('p.counter', null, (i + 1) + ' / ' + deck.length + ' · ' + secs.toFixed(1) + 's'), h('span', null, '✓ ', scoreEl)),
        bar, word, area),
      h('div.row.center', null, btn('End', end, 'ghost small', { 'data-test': 'speed-end' })));
    };
    live = { i: () => i, end };
    next();
  }

  intro();
  return { el: root, inProgress: () => !!live && live.i() > 0, savePartial() { if (live) live.end(true); }, destroy() { clear(); } };
}
