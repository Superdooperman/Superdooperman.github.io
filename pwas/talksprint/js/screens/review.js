// Review (FSRS timed recall) + Learn (new-item intro -> first rating). © 2026 Superdooperman
import { h, btn, topbar, countdown, registerBadge, similarity, asrAvailable, listen, toast, put, swap, tl, langName, jt } from '../ui.js';
import * as store from '../store.js';
import * as srs from '../srs.js';
import * as session from '../session.js';
import * as audio from '../audio.js';
import { micSupported, startRecording } from '../recorder.js';

const LISTEN_S = 8, PRODUCE_S = 12;

export function render(app, route) {
  const mod = app.mod;
  const learnMode = route.name === 'learn';
  const p = store.progress();
  const rom = () => store.settings().romanization;
  const root = h('div.screen.review' + (learnMode ? '.learn' : ''));
  const bar = h('div.progress-bar.slim', null, h('span'));
  const body = h('div.review-body');
  let cleanup = [];
  let started = false, finished = false; // mid-activity tracking for the leave guard
  let keyHandler = null;
  const setKeys = (fn) => { keyHandler = fn; };
  const onKey = (e) => { if (keyHandler && !/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) keyHandler(e); };
  window.addEventListener('keydown', onKey);
  put(root, topbar(learnMode ? 'Learn new chunks' : 'Review', { close: true, parent: 'today' }), bar, body);
  const setProgress = (f) => { bar.firstChild.style.width = Math.round(Math.max(0, Math.min(1, f)) * 100) + '%'; };

  const voiceKeys = (s) => audio.voiceKeys(s.audio);
  const grammarNote = (s) => {
    const g = (s.grammarIds || []).map((id) => mod.grammarById.get(id)).filter(Boolean)[0];
    if (!g) return null;
    const ex = String(g.explanation || '');
    return h('div.gram-note', null, h('b', null, '📐 ', g.title), g.pattern ? h('code', null, g.pattern) : null, h('p', null, ex.length > 220 ? ex.slice(0, 217) + '…' : ex));
  };
  const sentenceBlock = (s, opts = {}) => h('div.sent', null,
    h('div.ko.big', { lang: tl() }, jt(s)),
    rom() && s.romanization ? h('div.rom', null, s.romanization) : null,
    s.pron && s.pron !== s.text ? h('div.pron', null, 'Spoken: ', h('span', { lang: tl() }, '[' + s.pron + ']')) : null,
    opts.hideTranslation ? null : h('div.tr', null, s.translation),
    s.literal ? h('div.lit', null, 'Literally: ', s.literal) : null,
    h('div.badges', null, registerBadge(s.register), s.cefr ? h('span.badge', null, s.cefr) : null),
    s.note ? h('p.note', null, s.note) : null);

  // ------------- review queue -------------
  function runQueue(ids, { stepId, title, isNew }) {
    const queue = ids.slice();
    const total = queue.length;
    const repeats = {};
    let done = 0, again = 0;
    const startedAt = store.now();

    const next = () => {
      setProgress(done / Math.max(1, total));
      const id = queue.shift();
      if (!id) return finishScreen();
      const s = mod.sentenceById.get(id);
      if (!s) return next();
      showCard(id, s);
    };

    const showCard = (id, s) => {
      const card = p.cards[id] || null;
      const mode = srs.modeFor(card, s);
      const limit = mode === 'listen' ? LISTEN_S : PRODUCE_S;
      const keys = voiceKeys(s);
      const voice = keys.length ? keys[(done + (s.id.charCodeAt(s.id.length - 1) || 0)) % keys.length] : null;
      const playIt = () => audio.play(s.audio, { text: s.text, prefer: voice });
      let revealed = false;
      let matched = null; // true/false/null
      const t0 = performance.now();
      const cd = countdown(limit, () => { cd.el.title = 'Time is up — reveal when ready'; });
      cleanup.push(() => cd.stop());

      const front = h('div.card.rv-card', { 'data-test': 'card-front', 'data-mode': mode, 'data-id': id });
      const backSlot = h('div.rv-back');
      const answerRow = h('div.rv-answer');
      const header = h('div.rv-head', null,
        h('span.mode-chip.' + mode, null, mode === 'listen' ? '👂 Listen · recall the meaning' : '🗣️ Say it in ' + langName()),
        cd.el);

      if (mode === 'listen') {
        put(front, header,
          h('button.play-big', { type: 'button', 'data-test': 'play', 'aria-label': 'Play audio', onclick: playIt }, '▶'),
          h('p.muted.center', null, s.register === 'banmal' ? 'Casual speech (반말) — recognize only.' : s.recognizeOnly ? 'You\u2019ll hear this one. Understand it, no need to say it.' : 'What does it mean? Say it to yourself, then reveal.'));
      } else {
        const input = h('input.type-in', { type: 'text', lang: tl(), placeholder: 'Type it in ' + langName() + ' (optional)', autocomplete: 'off', autocapitalize: 'off', spellcheck: false, 'data-test': 'type-in',
          onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); reveal(); } } });
        const heard = h('div.heard');
        put(front, header,
          h('div.prompt-en', null, s.translation),
          s.literal ? h('div.lit', null, 'Literally: ', s.literal) : null,
          h('div.row.produce-tools', null, input,
            asrAvailable() ? h('button.icon-btn.mic', { type: 'button', 'aria-label': 'Say it (speech check)', onclick: async (e) => {
              const b = e.currentTarget; b.classList.add('rec'); heard.textContent = 'Listening…';
              const alts = await listen(mod.tts.fallbackLocale);
              b.classList.remove('rec');
              if (!alts || !alts.length) { heard.textContent = 'Didn’t catch that — say it aloud and reveal.'; return; }
              const best = alts.map((a) => ({ a, s: similarity(a, s.text) })).sort((x, y) => y.s - x.s)[0];
              matched = best.s >= 0.8;
              swap(heard, 'Heard: ', h('span', { lang: tl() }, best.a), matched ? h('span.ok', null, ' ✓ match') : h('span.warn', null, ' — compare below'));
            } }, '🎤') : null),
          heard,
          h('p.muted.small', null, 'Say it aloud first — typing is optional.'));
        cleanup.push(() => {});
        setTimeout(() => { if (!revealed && window.matchMedia('(pointer:fine)').matches) input.focus(); }, 50);
        front._input = input;
      }
      const revealBtn = btn('Reveal', () => reveal(), 'primary big block', { 'data-test': 'reveal' });
      put(answerRow, revealBtn);
      put(front, backSlot);
      swap(body, h('p.counter', null, (title || 'Review') + ' · ' + (done + 1) + ' / ' + Math.max(total, done + 1 + queue.length)), front, answerRow);

      const reveal = () => {
        if (revealed) return;
        revealed = true;
        cd.stop();
        const elapsed = performance.now() - t0;
        const timedOut = cd.expired;
        if (mode === 'produce' && front._input && front._input.value.trim()) {
          matched = similarity(front._input.value, s.text) >= 0.85;
          front._input.classList.add(matched ? 'good' : 'bad');
          front._input.disabled = true;
        }
        put(backSlot, h('hr'), sentenceBlock(s), grammarNote(s),
          h('button.btn.ghost.small', { type: 'button', onclick: playIt }, '🔊 Play again' + (voice ? ' · ' + mod.voiceLabel(voice) : '')));
        if (mode === 'produce') playIt();
        // preview intervals from fsrs.repeat
        const prev = srs.preview(card || srs.newCard());
        const nowMs = store.now();
        let hint = null;
        if (matched === true && !timedOut) hint = srs.Rating.Good;
        else if (matched === false) hint = srs.Rating.Again;
        else if (timedOut) hint = elapsed / 1000 > limit * 2 ? srs.Rating.Again : srs.Rating.Hard;
        const rateBtns = srs.GRADES.map((g) => h('button.rate.r' + g + (hint === g ? '.hint' : ''), { type: 'button', 'data-test': 'rate-' + g, onclick: () => doRate(g) },
          h('b', null, srs.GRADE_LABEL[g]), h('small', null, srs.fmtInterval(prev[g].due - nowMs))));
        swap(answerRow, h('div.rates', null, rateBtns), timedOut ? h('p.muted.small.center', null, '⏱ Over time — slow recall counts as Hard.') : null);
        setKeys((e) => { const g = +e.key; if (g >= 1 && g <= 4) doRate(g); });
        const doRate = (g) => {
          setKeys(null);
          srs.rate(id, g, performance.now() - t0);
          started = true;
          if (isNew) { store.today().newCount = (store.today().newCount || 0) + 1; store.save(); }
          if (g === srs.Rating.Again) {
            again++;
            repeats[id] = (repeats[id] || 0) + 1;
            if (repeats[id] <= 2) queue.push(id); // see it again this session
          }
          done++;
          next();
        };
      };
      setKeys((e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); reveal(); } });
      if (mode === 'listen') playIt();
      cd.start();
    };

    const finishScreen = () => {
      finished = true;
      setProgress(1);
      setKeys(null);
      const dueNow = srs.dueIds().length;
      const reviewed = done;
      swap(body, h('div.card.end-card', { 'data-test': 'review-done' },
        h('div.big-emoji', { 'aria-hidden': 'true' }, reviewed ? '🎉' : '✅'),
        h('h2', null, reviewed ? (isNew ? 'New chunks are in your deck' : 'Review complete') : 'All caught up'),
        h('p.muted', null, reviewed ? `${reviewed} rating${reviewed === 1 ? '' : 's'} · ${again} “again” · ${Math.max(1, Math.round((store.now() - startedAt) / 60000))} min` : 'Nothing is due right now. Spacing is doing its job.'),
        dueNow ? h('p.small', null, dueNow + ' more due') : null,
        h('div.actions', null, btn(app.sprint ? 'Continue sprint →' : 'Done', () => app.finish(stepId), 'primary big', { 'data-test': 'finish' }))));
    };
    next();
  }

  // ------------- learn new (intro steps) -------------
  function runLearn() {
    const day = store.today();
    const items = session.nextNewSentences(mod, 4);
    if (!items.length) {
      swap(body, h('div.card.end-card', null, h('div.big-emoji', null, '🏁'), h('h2', null, 'Every chunk is introduced'), h('p.muted', null, 'Keep reviewing — that is where it sticks.'),
        btn('Done', () => app.finish('new'), 'primary big', { 'data-test': 'finish' })));
      return;
    }
    if ((day.newCount || 0) >= mod.session.newPerDay) toast('Daily new limit reached — bonus block!', 2500);
    let i = 0, sub = 0;
    const total = items.length * 2 + items.length;
    const show = () => {
      setProgress((i * 2 + sub) / total);
      if (i >= items.length) {
        // quick recall check -> first FSRS rating
        return runQueue(items.map((s) => s.id), { stepId: 'new', title: 'Quick recall check', isNew: true });
      }
      const s = items[i];
      const keys = voiceKeys(s);
      const voice = keys.length ? keys[i % keys.length] : null;
      const other = keys.length > 1 ? keys[(i + 1) % keys.length] : voice;
      const playV = (v) => audio.play(s.audio, { text: s.text, prefer: v });
      const unit = mod.units.find((u) => u.id === s.unit);
      if (sub === 0) {
        swap(body, h('p.counter', null, 'New ' + (i + 1) + ' / ' + items.length + (unit ? ' · ' + unit.title : '')),
          h('div.card.intro-card', { 'data-test': 'intro-listen' },
            h('span.mode-chip.listen', null, '1 · Listen'),
            h('button.play-big', { type: 'button', 'data-test': 'play', 'aria-label': 'Play', onclick: () => playV(voice) }, '▶'),
            sentenceBlock(s),
            grammarNote(s),
            keys.length > 1 ? h('button.btn.ghost.small', { type: 'button', onclick: () => playV(other) }, '🔁 Hear another voice · ' + mod.voiceLabel(other)) : null),
          h('div.rv-answer', null, btn('Next: say it', () => { started = true; sub = 1; show(); }, 'primary big block', { 'data-test': 'intro-next' })));
        playV(voice);
      } else {
        let recorder = null, takeUrl = null;
        const recBtn = micSupported() ? btn('⏺ Record (optional)', async () => {
          if (recorder) {
            const blob = await recorder.stop(); recorder = null;
            if (takeUrl) URL.revokeObjectURL(takeUrl);
            takeUrl = URL.createObjectURL(blob);
            recBtn.textContent = '⏺ Record again';
            recBtn.classList.remove('rec');
            const a = h('audio', { controls: true, src: takeUrl, class: 'my-take' });
            swap(take, a);
            return;
          }
          try { recorder = await startRecording(); recBtn.textContent = '⏹ Stop'; recBtn.classList.add('rec'); }
          catch (e) { toast(e.message); }
        }, 'ghost') : null;
        const take = h('div.take');
        cleanup.push(() => { if (recorder) recorder.cancel(); if (takeUrl) URL.revokeObjectURL(takeUrl); });
        swap(body, h('p.counter', null, 'New ' + (i + 1) + ' / ' + items.length),
          h('div.card.intro-card', { 'data-test': 'intro-say' },
            h('span.mode-chip.produce', null, '2 · Say it'),
            h('p.muted', null, 'Repeat it aloud 2–3 times, matching the rhythm. Mouth it big.'),
            h('div.ko.big', { lang: tl() }, jt(s)),
            rom() && s.romanization ? h('div.rom', null, s.romanization) : null,
            h('div.tr', null, s.translation),
            h('div.row.center', null, btn('🔊 Play', () => playV(voice), 'ghost'), recBtn),
            take),
          h('div.rv-answer', null, btn('I said it ✓', () => { if (recorder) recorder.cancel(); recorder = null; i++; sub = 0; show(); }, 'primary big block', { 'data-test': 'intro-next' })));
      }
    };
    show();
  }

  if (!mod.sentences.length) {
    swap(body, h('div.card.empty', null, h('h2', null, 'No sentences yet'), h('p.muted', null, 'Course content is still being prepared.'), btn('Back', () => app.back('today'), 'primary')));
  } else if (learnMode) runLearn();
  else {
    const ids = srs.dueIds(mod.session.reviewCap || 40).filter((id) => mod.sentenceById.has(id));
    runQueue(ids, { stepId: 'review', title: 'Review', isNew: false });
  }

  return {
    el: root,
    // ratings are saved as they are given; leaving keeps them
    inProgress: () => started && !finished,
    savePartial() { store.flush(); },
    destroy() { window.removeEventListener('keydown', onKey); cleanup.forEach((f) => { try { f(); } catch (e) { /* ignore */ } }); cleanup = []; },
  };
}
