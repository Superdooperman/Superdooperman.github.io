// Script trainer (Hangul): learn cards -> timed quiz (hear->glyph, glyph->sound, build-a-block),
// reading practice for word lessons. Lessons unlock in order; complete at >= 80%. © 2026 Superdooperman
import { h, btn, topbar, shuffle, toast, debugMode, put, swap } from '../ui.js';
import * as store from '../store.js';
import * as session from '../session.js';
import * as audio from '../audio.js';

const Q_SECONDS = 8;
const PASS = 0.8;

export function render(app, route) {
  const mod = app.mod;
  if (!mod.script) return h('div.screen', null, topbar('Script trainer'), h('div.card.empty', null, h('p', null, 'The script trainer is not available yet.')));
  const lessonId = route.args[0];
  if (!lessonId) return renderList(app);
  const lesson = mod.script.lessons.find((l) => l.id === lessonId);
  if (!lesson) return renderList(app);
  return renderLesson(app, lesson);
}

function renderList(app) {
  const mod = app.mod;
  const p = store.progress();
  const ls = mod.script.lessons;
  const next = session.nextScriptLesson(mod);
  return h('div.screen.hangul-list', null,
    topbar((mod.script.title || 'Script') + ' trainer'),
    mod.script.intro ? h('section.card.intro', null, h('p', null, mod.script.intro)) : null,
    h('ol.lesson-list', null, ls.map((l, i) => {
      const st = p.script[l.id];
      const unlocked = session.lessonUnlocked(mod, l.id);
      const cls = st && st.done ? '.done' : unlocked ? (next && next.id === l.id ? '.current' : '') : '.locked';
      return h('li', null, h('button.lesson' + cls, { type: 'button', disabled: !unlocked, 'data-test': 'lesson-' + l.id, onclick: () => app.go('hangul/' + l.id) },
        h('span.lesson-num', null, st && st.done ? '✓' : unlocked ? String(i + 1) : '🔒'),
        h('span.lesson-text', null, h('b', null, l.title), h('small', null, (l.items || []).length + ' items' + (st && st.best != null ? ' · best ' + Math.round(st.best * 100) + '%' : ''))),
        h('span.chev', { 'aria-hidden': 'true' }, '›')));
    })));
}

function renderLesson(app, lesson) {
  const mod = app.mod;
  const p = store.progress();
  const dbg = debugMode();
  const items = (lesson.items || []).map((id) => mod.scriptItemById.get(id)).filter(Boolean);
  const allItems = [...mod.scriptItemById.values()];
  const root = h('div.screen.hangul');
  const bar = h('div.progress-bar.slim', null, h('span'));
  const body = h('div.hg-body');
  const setProgress = (f) => { bar.firstChild.style.width = Math.round(f * 100) + '%'; };
  put(root, topbar(lesson.title, { close: true, onBack: () => app.go('hangul') }), bar, body);
  let timers = [];
  const later = (fn, ms) => { const t = setTimeout(fn, ms); timers.push(t); return t; };
  const play = (it) => audio.play(it.audio, { text: it.kind === 'word' || it.kind === 'syllable' ? it.glyph : (it.name || it.glyph) });

  if (!session.lessonUnlocked(mod, lesson.id)) {
    put(body, h('div.card.empty', null, h('h2', null, '🔒 Locked'), h('p.muted', null, 'Finish the previous lessons first.'), btn('Back to lessons', () => app.go('hangul'), 'primary')));
    return root;
  }
  if (!items.length) { put(body, h('div.card.empty', null, h('p', null, 'This lesson has no items yet.'))); return root; }

  const wordLesson = items.every((it) => it.kind === 'word');
  const BIG = 10, QUIZ_MAX = 12;
  const bigLesson = items.length > BIG;

  // ---- learn: overview grid for big lessons (e.g. 30 syllable blocks) ----
  const overview = () => {
    setProgress(0.2);
    swap(body, h('p.counter', null, items.length + ' items · tap any block to hear it'),
      lesson.tip ? h('p.note', null, '📝 ', lesson.tip) : null,
      h('div.card', { 'data-test': 'learn-grid' }, h('div.glyph-grid', null, items.map((it) => h('button.gg', { type: 'button', lang: 'ko', onclick: () => play(it) },
        h('span.gg-g', null, it.glyph), h('small', null, it.rr || ''))))),
      h('div.rv-answer', null, btn('Start quiz →', quiz, 'primary big block', { 'data-test': 'start-quiz' })));
  };

  // ---- learn cards ----
  let li = 0;
  const learn = () => {
    setProgress(li / items.length * 0.4);
    const it = items[li];
    const card = h('div.card.glyph-card', { 'data-test': 'learn-card' },
      h('button.glyph', { type: 'button', lang: 'ko', 'aria-label': 'Hear ' + it.glyph, onclick: () => play(it) }, it.glyph),
      h('div.glyph-meta', null,
        h('span.badge', null, it.kind),
        it.name ? h('span.ko', { lang: 'ko' }, it.name) : null,
        h('b.rr', null, it.rr || '')),
      it.hint ? h('p', null, it.hint) : null,
      it.mnemonic ? h('p.mnemonic', null, '💡 ', it.mnemonic) : null,
      it.parts ? h('p.parts', null, 'Parts: ', it.parts.map((x) => h('span.jamo', { lang: 'ko' }, x))) : null,
      (it.meaning && !it.example) ? h('p', null, h('b', null, it.meaning)) : null,
      it.example ? h('button.example', { type: 'button', onclick: () => audio.play(it.example.audio || null, { text: it.example.text }) },
        h('span.ko', { lang: 'ko' }, it.example.text), h('small', null, [it.example.rr, it.example.meaning].filter(Boolean).join(' · ')), ' 🔊') : null,
      h('p.muted.small.center', null, 'Tap the letter to hear it'));
    swap(body, h('p.counter', null, 'Learn ' + (li + 1) + ' / ' + items.length), card,
      lesson.tip && li === 0 ? h('p.note', null, '📝 ', lesson.tip) : null,
      h('div.row.spread', null,
        btn('‹ Prev', () => { if (li > 0) { li--; learn(); } }, 'ghost', { disabled: li === 0 }),
        li < items.length - 1 ? btn('Next ›', () => { li++; learn(); }, 'primary', { 'data-test': 'learn-next' }) : btn('Start quiz →', quiz, 'primary', { 'data-test': 'start-quiz' })));
    play(it);
  };

  // ---- quiz ----
  const pool = (it, field) => {
    const same = allItems.filter((x) => x.kind === it.kind && x.id !== it.id && x[field] && x[field] !== it[field]);
    const fromLesson = same.filter((x) => items.includes(x));
    const others = shuffle(same.filter((x) => !items.includes(x)));
    const any = shuffle(allItems.filter((x) => x.id !== it.id && x[field] && x[field] !== it[field]));
    const out = [];
    for (const x of [...shuffle(fromLesson), ...others, ...any]) { if (out.length >= 3) break; if (!out.some((o) => o[field] === x[field])) out.push(x); }
    return out;
  };

  const buildQuestions = () => {
    const qs = [];
    items.forEach((it, i) => {
      if (it.kind === 'word') { qs.push({ type: 'read', it }); return; }
      if (Array.isArray(it.parts) && it.parts.length >= 2) qs.push({ type: 'build', it });
      else qs.push({ type: i % 2 === 0 ? 'hear' : 'see', it });
    });
    if (!wordLesson && qs.length < 6) items.filter((it) => it.kind !== 'word').forEach((it, i) => qs.push({ type: i % 2 === 0 ? 'see' : 'hear', it }));
    return shuffle(qs).slice(0, QUIZ_MAX);
  };

  let qs = [], qi = 0, score = 0;
  function quiz() {
    qs = buildQuestions(); qi = 0; score = 0;
    ask();
  }

  const timerBar = () => {
    const el = h('div.timer-bar', { 'data-test': 'timer' }, h('span'));
    const fill = el.firstChild;
    fill.style.setProperty('animation-duration', Q_SECONDS + 's', 'important'); // informative, keep even with reduced motion
    return el;
  };

  function ask() {
    setProgress(0.4 + 0.6 * qi / qs.length);
    if (qi >= qs.length) return result();
    const q = qs[qi];
    const it = q.it;
    const t0 = performance.now();
    let answered = false;
    const tb = timerBar();
    const slow = () => (performance.now() - t0) / 1000 > Q_SECONDS;
    const nextBtn = h('div.rv-answer');
    const done = (ok, extra) => {
      if (answered) return; answered = true;
      tb.classList.add('stop');
      const pts = ok ? (slow() ? 0.5 : 1) : 0;
      score += pts;
      play(it);
      if (ok && !extra) later(() => { qi++; ask(); }, 750);
      else swap(nextBtn, btn('Next →', () => { qi++; ask(); }, 'primary big block', { 'data-test': 'q-next' }));
    };
    const counter = h('p.counter', null, 'Quiz ' + (qi + 1) + ' / ' + qs.length);

    if (q.type === 'hear' || q.type === 'see') {
      const field = q.type === 'hear' ? 'glyph' : 'rr';
      const opts = shuffle([it, ...pool(it, field)]);
      const optBtns = opts.map((o) => h('button.opt' + (q.type === 'hear' ? '.glyph-opt' : ''), {
        type: 'button', lang: q.type === 'hear' ? 'ko' : 'en', 'data-test': 'opt', 'data-ok': dbg ? String(o === it) : null,
        onclick: (e) => {
          if (answered) return;
          const ok = o === it || o[field] === it[field];
          e.currentTarget.classList.add(ok ? 'right' : 'wrong');
          if (!ok) optBtns.find((b, k) => opts[k] === it).classList.add('right');
          done(ok, !ok);
        },
      }, o[field]));
      const prompt = q.type === 'hear'
        ? h('div.q-prompt', null, h('button.play-big', { type: 'button', 'aria-label': 'Play again', 'data-test': 'play', onclick: () => play(it) }, '▶'), h('p', null, 'Which one did you hear?'))
        : h('div.q-prompt', null, h('div.glyph.static', { lang: 'ko' }, it.glyph), h('p', null, 'How does it sound?'));
      swap(body, counter, h('div.card.quiz-card', { 'data-test': 'quiz-' + q.type }, tb, prompt, h('div.opts.grid2', null, optBtns)), nextBtn);
      if (q.type === 'hear') play(it);
    } else if (q.type === 'build') {
      const parts = it.parts;
      const extra = shuffle(allItems.filter((x) => (x.kind === 'consonant' || x.kind === 'vowel') && !parts.includes(x.glyph)).map((x) => x.glyph)).slice(0, 2);
      const tiles = shuffle([...parts.map((g, k) => ({ g, k })), ...extra.map((g) => ({ g, k: -1 }))]);
      const picked = [];
      const slots = h('div.slots', null, parts.map(() => h('span.slot')));
      const tileBtns = tiles.map((t) => h('button.tile-jamo', { type: 'button', lang: 'ko', 'data-test': 'jamo', 'data-k': dbg ? String(t.k) : null, onclick: (e) => {
        if (answered) return;
        e.currentTarget.disabled = true;
        picked.push(t.g);
        slots.children[picked.length - 1].textContent = t.g;
        if (picked.length === parts.length) {
          const ok = picked.join('') === parts.join('');
          slots.classList.add(ok ? 'right' : 'wrong');
          if (!ok) slots.after(h('p.center.answer', { lang: 'ko' }, 'Answer: ' + parts.join(' + ') + ' = ' + it.glyph));
          done(ok, !ok);
        }
      } }, t.g));
      swap(body, counter, h('div.card.quiz-card', { 'data-test': 'quiz-build' }, tb,
        h('div.q-prompt', null, h('button.play-big', { type: 'button', 'aria-label': 'Play', onclick: () => play(it) }, '▶'), h('p', null, 'Build the block for “', h('b', null, it.rr), '”')),
        slots, h('div.opts.jamo-row', null, tileBtns),
        btn('Clear', () => { if (answered) return; picked.length = 0; [...slots.children].forEach((s) => (s.textContent = '')); tileBtns.forEach((b) => (b.disabled = false)); }, 'ghost small')), nextBtn);
      play(it);
    } else { // read
      const reveal = h('div.read-reveal');
      const grade = h('div.row.spread');
      swap(body, counter, h('div.card.quiz-card', { 'data-test': 'quiz-read' }, tb,
        h('div.glyph.static.word', { lang: 'ko' }, it.glyph),
        h('p.center', null, 'Read it aloud, then reveal.'), reveal), nextBtn);
      swap(nextBtn, btn('Reveal', () => {
        tb.classList.add('stop');
        const meaning = it.meaning || (it.example && it.example.meaning) || it.hint;
        swap(reveal, h('b.rr', null, it.rr || ''), meaning ? h('p', null, meaning) : null);
        play(it);
        swap(grade, 
          btn('Missed it', () => { qi++; ask(); }, 'ghost', { 'data-test': 'read-miss' }),
          btn('I read it ✓', () => { score += slow() ? 0.75 : 1; qi++; ask(); }, 'primary', { 'data-test': 'read-ok' }));
        swap(nextBtn, grade);
      }, 'primary big block', { 'data-test': 'reveal' }));
    }
  }

  function result() {
    setProgress(1);
    const pct = qs.length ? score / qs.length : 0;
    const pass = pct >= PASS;
    const prev = p.script[lesson.id] || {};
    p.script[lesson.id] = { done: !!(prev.done || pass), best: Math.max(prev.best || 0, pct), ts: store.now(), tries: (prev.tries || 0) + 1 };
    store.save(true);
    if (pass) store.markStep('hangul');
    const nextLesson = session.nextScriptLesson(mod);
    swap(body, h('div.card.end-card', { 'data-test': 'lesson-result', 'data-pass': String(pass) },
      h('div.big-emoji', { 'aria-hidden': 'true' }, pass ? '🎉' : '💪'),
      h('h2', null, pass ? 'Lesson complete' : 'Almost — try again'),
      h('p.score', null, Math.round(pct * 100) + '%'),
      h('p.muted', null, pass ? (session.scriptDone(mod) ? 'You can read Hangul! Listening and role-plays are now in your plan.' : 'Next lesson unlocked.') : 'You need 80% to unlock the next lesson. Speed matters a little: slow answers count half.'),
      h('div.actions.col', null,
        pass && app.sprint ? btn('Continue sprint →', () => app.finish('hangul'), 'primary big', { 'data-test': 'finish' }) : null,
        pass && !app.sprint && nextLesson ? btn('Next lesson →', () => app.go('hangul/' + nextLesson.id), 'primary big', { 'data-test': 'next-lesson' }) : null,
        !pass ? btn('Retry quiz', quiz, 'primary big', { 'data-test': 'retry' }) : null,
        btn('All lessons', () => app.go('hangul'), 'ghost', { 'data-test': 'all-lessons' }))));
    if (pass) toast('Saved ✓');
  }

  if (wordLesson) quiz(); else if (bigLesson) overview(); else learn();
  return { el: root, destroy() { timers.forEach(clearTimeout); } };
}
