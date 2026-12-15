// Graded listening: play all, hidden->shown transcript, tap for translation, questions, coverage.
// © 2026 Superdooperman
import { h, btn, topbar, normalize, ring, avatar, debugMode, put, tl, langName, jt } from '../ui.js';
import * as store from '../store.js';
import * as audio from '../audio.js';
import * as session from '../session.js';

export function render(app, route) {
  const id = route.args[0];
  if (!id) return renderList(app);
  const l = app.mod.listeningById.get(id);
  if (!l) return renderList(app);
  return renderPassage(app, l);
}

function coverage(mod, l) {
  const p = store.progress();
  const known = new Set();
  for (const sid of Object.keys(p.cards)) { const s = mod.sentenceById.get(sid); if (s) known.add(normalize(s.text)); }
  const n = l.lines.length;
  const hit = l.lines.filter((ln) => known.has(normalize(ln.text))).length;
  return n ? hit / n : 0;
}

function renderList(app) {
  const mod = app.mod;
  const p = store.progress();
  const cur = session.currentUnit(mod);
  return h('div.screen.listening-list', null,
    topbar('Listening'),
    h('p.muted', null, 'Short, graded conversations. Listen first without text, then check.'),
    mod.listening.length ? h('div.set-list', null, mod.listening.map((l) => {
      const r = p.listening[l.id];
      const unit = mod.units.find((u) => u.id === l.unit);
      return h('button.set-row' + (cur && cur.id === l.unit ? '.current' : ''), { type: 'button', 'data-test': 'listen-' + l.id, onclick: () => app.go('listening/' + l.id) },
        h('span.set-icon', null, unit ? unit.icon || '🎧' : '🎧'),
        h('span', null, h('b', null, l.title), h('small.muted', null, (unit ? unit.title + ' · ' : '') + 'Level ' + (l.level || 1) + ' · ' + Math.round(coverage(mod, l) * 100) + '% known')),
        r && r.done ? h('span.check', null, '✓') : h('span.chev', null, '›'));
    })) : h('p.muted', null, 'No listening passages yet.'));
}

function renderPassage(app, l) {
  const mod = app.mod;
  const p = store.progress();
  const dbg = debugMode();
  const rom = store.settings().romanization;
  let token = { cancelled: false };
  let showText = false;
  const unit = mod.units.find((u) => u.id === l.unit);
  const cov = coverage(mod, l);
  const root = h('div.screen.listening');

  const lineEls = l.lines.map((ln, i) => {
    const sp = mod.speakerById.get(ln.speakerId);
    const tr = h('div.ln-tr', { hidden: true }, ln.translation || '');
    const el = h('div.ln', { 'data-test': 'line', onclick: () => { tr.hidden = !tr.hidden; audio.play(ln.audio, { text: ln.text }); } },
      sp ? avatar(sp, { url: mod.url, cls: 'xs' }) : h('span.ln-num', null, String(i + 1)),
      h('div.ln-body', null,
        h('small.ln-who', null, sp ? sp.name : 'Speaker ' + (i + 1)),
        h('div.ln-text.ko', { lang: tl() }, jt(ln)),
        rom && ln.romanization ? h('small.rom', null, ln.romanization) : null, tr));
    return el;
  });
  const transcript = h('div.transcript.hidden-text', { 'data-test': 'transcript' }, lineEls);
  const playAll = btn('▶ Play all', async () => {
    token.cancelled = true;
    const tk = token = { cancelled: false };
    playAll.disabled = true;
    await audio.playSequence(l.lines.map((ln) => ({ src: ln.audio, text: ln.text })), (i) => lineEls.forEach((e, k) => e.classList.toggle('playing', k === i)), tk);
    playAll.disabled = false;
  }, 'primary big', { 'data-test': 'play-all' });
  const toggle = btn('Show transcript', () => {
    showText = !showText;
    transcript.classList.toggle('hidden-text', !showText);
    toggle.textContent = showText ? 'Hide transcript' : 'Show transcript';
  }, 'ghost', { 'data-test': 'toggle-transcript' });

  let answered = 0, right = 0;
  const qs = (l.questions || []).map((q, qi) => {
    let done = false;
    const opts = q.options.map((o, k) => h('button.opt.q-opt', { type: 'button', 'data-test': 'q-opt', 'data-ok': dbg ? String(k === q.answer) : null, onclick: (e) => {
      if (done) return; done = true; answered++;
      const ok = k === q.answer; if (ok) right++;
      e.currentTarget.classList.add(ok ? 'right' : 'wrong');
      opts[q.answer] && opts[q.answer].classList.add('right');
      if (answered === l.questions.length) finishRow.hidden = false;
    } }, o));
    return h('div.q', null, h('p', null, h('b', null, (qi + 1) + '. '), q.q), h('div.opts', null, opts));
  });
  let finished = false;
  const finishRow = h('div.actions', { hidden: !!qs.length },
    btn(app.sprint ? 'Continue sprint →' : 'Done', () => {
      finished = true;
      p.listening[l.id] = { done: true, score: qs.length ? right / qs.length : 1, ts: store.now() };
      store.save(true);
      app.finish('listening');
    }, 'primary big', { 'data-test': 'finish' }));

  put(root, topbar(l.title, { close: true, parent: 'listening' }),
    h('div.card.listen-head', null,
      ring(cov, 52, 6, Math.round(cov * 100) + '%'),
      h('div', null, h('b', null, 'You know ' + Math.round(cov * 100) + '% of these lines'), h('small.muted', null, (unit ? unit.title + ' · ' : '') + 'Level ' + (l.level || 1)))),
    h('div.row', null, playAll, toggle),
    h('p.muted.small', null, 'Tip: listen twice before opening the transcript. Tap any line to hear it and see the translation.'),
    transcript,
    qs.length ? h('section.card.questions', null, h('h3', null, 'Check your understanding'), qs) : null,
    finishRow);
  return {
    el: root,
    inProgress: () => !finished && answered > 0,
    savePartial() {
      const prev = p.listening[l.id] || {};
      p.listening[l.id] = Object.assign({}, prev, { done: !!prev.done, partial: { answered, right, of: qs.length, ts: store.now() } });
      store.save(true);
    },
    destroy() { token.cancelled = true; },
  };
}
