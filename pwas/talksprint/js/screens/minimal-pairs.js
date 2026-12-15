// Minimal-pair drill (high-variability phonetic training) + sound-change mini lessons.
// © 2026 Superdooperman
import { h, btn, topbar, shuffle, ring, debugMode, put, swap, tl, langName } from '../ui.js';
import * as store from '../store.js';
import * as audio from '../audio.js';

const TRIALS = 10;

export function render(app, route) {
  if (route.name === 'soundchanges') return renderSoundChanges(app);
  const arg = route.args[0];
  if (!arg) return renderList(app);
  return renderDrill(app, arg);
}

function accuracy(contrast) {
  const r = store.progress().pairs[contrast];
  return r && r.n ? r.correct / r.n : null;
}

function renderList(app) {
  const mod = app.mod;
  const sets = mod.phonology.minimalSets;
  const contrasts = [...new Set(sets.map((s) => s.contrast))];
  const labels = mod.phonology.classLabels || {};
  return h('div.screen.pairs-list', null,
    topbar('Sound drills'),
    h('p.muted', null, 'Hear the difference before you can say it. Each trial uses a random voice — more voices train your ear faster.'),
    contrasts.length ? h('section.card', null, h('h3', null, 'Accuracy by contrast'),
      h('div.acc-grid', null, contrasts.map((c) => { const a = accuracy(c); return h('div.acc', { 'data-test': 'acc-' + c }, ring(a || 0, 46, 5, a == null ? '–' : Math.round(a * 100)), h('small', null, c.replace(/-/g, ' '))); }))) : null,
    btn('▶ Mixed drill (10)', () => app.go('pairs/today'), 'primary big block', { 'data-test': 'mixed-drill', disabled: !sets.length }),
    h('div.set-list', null, sets.map((s) => {
      const r = store.progress().pairTrials[s.id];
      return h('button.set-row', { type: 'button', 'data-test': 'set-' + s.id, onclick: () => app.go('pairs/' + s.id) },
        h('span.ko.set-label', { lang: tl() }, s.label || (s.items || []).map((i) => i.text).join(' · ')),
        h('span', null, h('small', null, (s.items || []).map((i) => labels[i.class] || i.class).filter(Boolean).join(' / ')), h('small.muted', null, 'Level ' + (s.level || 1) + (r && r.n ? ' · ' + Math.round(r.correct / r.n * 100) + '%' : ''))),
        h('span.chev', null, '›'));
    })),
    mod.phonology.soundChangeRules.length ? btn('🔀 Sound changes', () => app.go('soundchanges'), 'ghost block', { 'data-test': 'go-soundchanges' }) : null);
}

function renderDrill(app, setArg) {
  const mod = app.mod;
  const p = store.progress();
  const dbg = debugMode();
  const sets = mod.phonology.minimalSets.filter((s) => (s.items || []).length >= 2);
  let pickSets;
  if (setArg === 'today' || setArg === 'mix') {
    // weakest + lowest-level contrasts first, a mix of a few sets
    const scored = sets.map((s) => ({ s, a: accuracy(s.contrast) ?? 0.5, lvl: s.level || 1 }));
    scored.sort((x, y) => x.lvl - y.lvl || x.a - y.a);
    const maxLvl = Math.min(...scored.map((x) => x.lvl)) + (Object.keys(p.pairs).length > 2 ? 1 : 0);
    pickSets = shuffle(scored.filter((x) => x.lvl <= maxLvl).map((x) => x.s)).slice(0, 4);
    if (!pickSets.length) pickSets = sets.slice(0, 3);
  } else {
    pickSets = sets.filter((s) => s.id === setArg);
  }
  const root = h('div.screen.pairs');
  const bar = h('div.progress-bar.slim', null, h('span'));
  const body = h('div');
  put(root, topbar(setArg === 'today' ? 'Sound drill' : 'Sound drill · ' + ((pickSets[0] && pickSets[0].label) || ''), { close: true, parent: 'pairs' }), bar, body);
  if (!pickSets.length) { put(body, h('div.card.empty', null, h('p', null, 'No minimal pairs available yet.'))); return root; }

  const labels = mod.phonology.classLabels || {};
  const trials = [];
  for (let i = 0; i < TRIALS; i++) {
    const set = pickSets[i % pickSets.length];
    const items = set.items.slice(0, 3);
    const target = items[Math.floor(Math.random() * items.length)];
    const voices = audio.voiceKeys(target.audio);
    const voice = voices.length ? voices[Math.floor(Math.random() * voices.length)] : null;
    trials.push({ set, items, target, voice });
  }
  let ti = 0, correct = 0;
  const perContrast = {};

  const ask = () => {
    bar.firstChild.style.width = (ti / TRIALS * 100) + '%';
    if (ti >= TRIALS) return end();
    const t = trials[ti];
    let answered = false;
    const playT = () => audio.play(t.target.audio, { prefer: t.voice, text: t.target.text });
    const fb = h('div.pair-fb');
    const nextRow = h('div.rv-answer');
    const opts = t.items.map((it) => h('button.opt.pair-opt', { type: 'button', lang: tl(), 'data-test': 'pair-opt', 'data-ok': dbg ? String(it === t.target) : null, onclick: (e) => {
      if (answered) return; answered = true;
      const ok = it === t.target;
      if (ok) correct++;
      const c = t.set.contrast || t.set.id;
      perContrast[c] = perContrast[c] || { n: 0, correct: 0 };
      perContrast[c].n++; if (ok) perContrast[c].correct++;
      e.currentTarget.classList.add(ok ? 'right' : 'wrong');
      opts.forEach((b, k) => { if (t.items[k] === t.target) b.classList.add('right'); });
      swap(fb, 
        h('p', null, ok ? '✓ Yes — ' : '✗ It was ', h('b', { lang: tl() }, t.target.text), ' (' + (labels[t.target.class] || t.target.class || '') + ')', t.voice ? ' · voice: ' + mod.voiceLabel(t.voice) : ''),
        h('div.row.wrap.center', null, t.items.map((x) => btn('🔊 ' + x.text + (x.gloss ? ' · ' + x.gloss : ''), () => audio.play(x.audio, { prefer: t.voice, text: x.text }), 'ghost small'))));
      swap(nextRow, btn(ti < TRIALS - 1 ? 'Next →' : 'See results', () => { ti++; ask(); }, 'primary big block', { 'data-test': 'pair-next' }));
    } },
      h('span.ko.big', null, it.text), h('small', null, [it.rr, it.gloss].filter(Boolean).join(' · '))));
    swap(body, h('p.counter', null, 'Trial ' + (ti + 1) + ' / ' + TRIALS + ' · ' + (t.set.label || '')),
      h('div.card.quiz-card', { 'data-test': 'pair-trial' },
        h('div.q-prompt', null, h('button.play-big', { type: 'button', 'aria-label': 'Play', 'data-test': 'play', onclick: playT }, '▶'), h('p', null, 'Which word did you hear?')),
        h('div.opts' + (t.items.length === 2 ? '.grid2' : '.grid3'), null, opts), fb),
      nextRow);
    playT();
  };

  // commit trial results into progress (also used for partial saves when leaving mid-drill)
  let committed = {};
  const commit = () => {
    for (const [c, r] of Object.entries(perContrast)) {
      const was = committed[c] || { n: 0, correct: 0 };
      const dn = r.n - was.n, dc = r.correct - was.correct;
      if (!dn) continue;
      const cur = p.pairs[c] || { n: 0, correct: 0 };
      p.pairs[c] = { n: cur.n + dn, correct: cur.correct + dc };
      for (const s of pickSets) {
        if ((s.contrast || s.id) !== c) continue;
        const ct = p.pairTrials[s.id] || { n: 0, correct: 0 };
        p.pairTrials[s.id] = { n: ct.n + dn, correct: ct.correct + dc };
      }
    }
    committed = JSON.parse(JSON.stringify(perContrast));
    store.save(true);
  };
  let ended = false;
  const end = () => {
    ended = true;
    commit();
    const pct = correct / TRIALS;
    swap(body, h('div.card.end-card', { 'data-test': 'pairs-done' },
      h('div.big-emoji', null, pct >= 0.8 ? '👂✨' : '👂'),
      h('h2', null, correct + ' / ' + TRIALS + ' correct'),
      h('div.acc-grid', null, Object.entries(perContrast).map(([c, r]) => h('div.acc', null, ring(r.correct / r.n, 46, 5, Math.round(r.correct / r.n * 100)), h('small', null, c.replace(/-/g, ' '))))),
      h('p.muted', null, 'Ear training compounds: these contrasts get easier with many voices and short daily doses.'),
      h('div.actions', null, btn('Again', () => app.go('pairs/' + setArg + '?r=' + Date.now()), 'ghost'), btn(app.sprint ? 'Continue sprint →' : 'Done', () => app.finish('pairs'), 'primary', { 'data-test': 'finish' }))));
  };
  ask();
  return { el: root, inProgress: () => !ended && Object.keys(perContrast).length > 0, savePartial: commit };
}

function renderSoundChanges(app) {
  const mod = app.mod;
  const rom = store.settings().romanization;
  const rules = mod.phonology.soundChangeRules;
  return h('div.screen.soundchanges', null,
    topbar('Sound changes'),
    h('p.muted', null, langName() + ' is not always pronounced the way it is spelled. These rules explain the gap.'),
    rules.length ? rules.map((r) => h('details.card.rule', { 'data-test': 'rule-' + r.id },
      h('summary', null, h('b', null, r.title || r.id)),
      h('p', null, r.description || ''),
      h('ul.examples', null, (r.examples || []).map((e) => h('li', null,
        h('button.play-mini', { type: 'button', 'aria-label': 'Play', onclick: () => audio.play(e.audio || null, { text: e.written }) }, '▶'),
        h('span', null, h('span.ko', { lang: tl() }, e.written), ' → ', h('span.ko.spoken', { lang: tl() }, '[' + e.spoken + ']'),
          rom && e.rr ? h('small.rom', null, e.rr) : null, e.gloss ? h('small', null, e.gloss) : null)))))) : h('p.muted', null, 'No sound-change rules yet.'));
}
