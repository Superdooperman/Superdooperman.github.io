// First run: language, daily goal, romanization, honest promise. © 2026 Superdooperman
import { h, btn, toast, swap } from '../ui.js';
import * as store from '../store.js';

export function render(app) {
  const s = store.settings();
  const st = { step: 0, lang: s.lang || null, goal: s.goal || 15, rom: s.romanization !== false };
  const root = h('div.screen.onboarding');
  const en = () => app.index.find((l) => l.code === st.lang) || { name: 'the' };
  const rs = () => en().romanizationSample || null; // only languages with a romanization ask the question

  const draw = () => {
    const dots = h('div.dots', null, [0, 1, 2, 3].map((i) => h('span' + (i === st.step ? '.on' : ''))));
    let body;
    if (st.step === 0) {
      body = [
        h('div.hero', null, h('img.hero-art', { src: 'img/boxart-hero.webp', alt: 'TalkSprint box art', width: 720, height: 556, decoding: 'async', 'data-test': 'hero-art' }), h('h1', null, 'TalkSprint'), h('p.lead', null, 'Your fastest honest route to a first real conversation.')),
        h('h2.section', null, 'What do you want to speak?'),
        h('div.lang-list', null, app.index.length ? app.index.map((l) => {
          const ready = l.status === 'ready';
          return h('button.lang-card' + (st.lang === l.code ? '.sel' : '') + (ready ? '' : '.soon'), {
            type: 'button', disabled: !ready, 'data-test': 'lang-' + l.code, 'aria-pressed': st.lang === l.code ? 'true' : 'false',
            onclick: () => { st.lang = l.code; draw(); },
          }, h('span.flag', null, l.flag || '🌐'), h('span.lc-text', null, h('b', null, l.name, l.beta ? h('span.badge.beta', null, 'Beta') : null), h('small', null, l.endonym)), ready ? null : h('span.badge.soon', null, 'Coming soon'));
        }) : h('p.muted', null, 'Could not load the language list.')),
        h('div.actions', null, btn('Continue', () => { if (st.lang) { st.step = 1; draw(); } else toast('Pick a language first'); }, 'primary big', { 'data-test': 'ob-next', disabled: !st.lang })),
      ];
    } else if (st.step === 1) {
      body = [
        h('h2.section', null, 'Daily goal'),
        h('p.muted', null, 'Short and daily beats long and rare. You can change this any time.'),
        h('div.choice-grid', null, [10, 15, 20, 30].map((g) => h('button.choice' + (st.goal === g ? '.sel' : ''), { type: 'button', 'data-test': 'goal-' + g, onclick: () => { st.goal = g; draw(); } },
          h('b', null, g + ' min'), h('small', null, { 10: 'Light', 15: 'Steady', 20: 'Recommended', 30: 'Intense' }[g])))),
        h('div.actions', null, btn('Back', () => { st.step = 0; draw(); }, 'ghost'), btn('Continue', () => { st.step = rs() ? 2 : 3; draw(); }, 'primary', { 'data-test': 'ob-next' })),
      ];
    } else if (st.step === 2 && rs()) {
      body = [
        h('h2.section', null, 'Romanization'),
        h('p.muted', null, 'Show ' + (rs().label || 'Latin-letter spelling') + ' (e.g. “' + rs().rom + '”) under ' + en().name + ' text? Helpful on day one; you can turn it off later.'),
        h('div.choice-grid.two', null,
          h('button.choice' + (st.rom ? '.sel' : ''), { type: 'button', 'data-test': 'rom-on', onclick: () => { st.rom = true; draw(); } }, h('b', null, 'Show it'), h('small', null, rs().text + ' · ' + rs().rom)),
          h('button.choice' + (!st.rom ? '.sel' : ''), { type: 'button', 'data-test': 'rom-off', onclick: () => { st.rom = false; draw(); } }, h('b', null, 'Hide it'), h('small', null, rs().text))),
        h('div.actions', null, btn('Back', () => { st.step = 1; draw(); }, 'ghost'), btn('Continue', () => { st.step = 3; draw(); }, 'primary', { 'data-test': 'ob-next' })),
      ];
    } else {
      body = [
        h('h2.section', null, 'Our honest promise'),
        h('div.card.promise', null,
          h('ul.checks', null,
            h('li', null, h('b', null, 'Week 1: '), en().week1 || 'the sounds and spelling, in short daily lessons.'),
            h('li', null, h('b', null, 'Days 7–60: '), '100–300 survival chunks with spaced, timed recall — you hear, then you say.'),
            h('li', null, h('b', null, 'Then: '), 'scripted survival conversations — café, directions, introductions, shopping.')),
          h('p.muted', null, 'Real fluency takes much longer' + (en().hard ? ' (' + en().name + ' is one of the hardest languages for English speakers)' : '') + '. This is the fastest honest start: ~' + st.goal + ' minutes a day, every day.')),
        h('div.actions', null, btn('Back', () => { st.step = rs() ? 2 : 1; draw(); }, 'ghost'), btn('Let’s start', finish, 'primary big', { 'data-test': 'ob-start' })),
      ];
    }
    swap(root, dots, ...body);
  };

  const finish = async () => {
    const ok = await app.switchLanguage(st.lang);
    if (!ok) { toast('That language is not ready yet'); return; }
    store.setSetting('goal', st.goal);
    store.setSetting('romanization', st.rom);
    store.setSetting('onboarded', true);
    store.flush();
    app.go('today', { replace: true });
  };

  draw();
  return root;
}
