// Today: start sprint, plan list, stats strip. © 2026 Superdooperman
import { h, btn, fmtMin, ring, tl, langName } from '../ui.js';
import * as store from '../store.js';
import * as srs from '../srs.js';
import * as session from '../session.js';
import { openLanguagePicker } from '../lang-picker.js';

export function render(app) {
  const mod = app.mod;
  const steps = session.plan(mod);
  const st = srs.stats();
  const p = store.progress();
  const day = store.today();
  const streak = store.streak();
  const goalMs = (store.settings().goal || 15) * 60000;
  const doneRatio = session.planDoneRatio(steps);
  const allDone = steps.every((s) => s.done);
  const estMin = steps.filter((s) => !s.done).reduce((a, s) => a + (s.minutes || 0), 0);
  const hour = new Date(store.now()).getHours();
  const greet = hour < 5 ? 'Late session' : hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const lang = mod.meta.lang || {};

  const stat = (label, value, test) => h('div.stat', { 'data-test': test }, h('b', null, value), h('small', null, label));

  const root = h('div.screen.today',
    null,
    h('header.page-head', null,
      h('div', null,
        h('div.today-top', null,
          h('button.lang-chip', { type: 'button', 'data-test': 'lang-chip', 'aria-haspopup': 'dialog', 'aria-label': 'Language: ' + (lang.name || mod.entry.name) + '. Change language', onclick: () => openLanguagePicker(app) },
            h('span.flag', { 'aria-hidden': 'true' }, mod.entry.flag || '🌐'), h('span', null, lang.name || mod.entry.name), h('span.chip-caret', { 'aria-hidden': 'true' }, '▾')),
          h('span.eyebrow', null, 'Day ' + session.dayNumber())),
        h('h1', null, greet + '!')),
      h('div.goal-ring', { title: 'Minutes today vs goal' }, ring(Math.min(1, day.ms / goalMs), 56, 6, Math.round(day.ms / 60000) + '′'))),
    mod.missing.length && !mod.sentences.length ? h('div.banner', null, '📦 Course content is still being prepared (' + mod.missing.length + ' file' + (mod.missing.length > 1 ? 's' : '') + ' missing). Features unlock automatically as it arrives.') : null,
    h('section.sprint-card', null,
      h('div.sprint-top', null,
        h('div', null, h('h2', null, allDone ? 'Sprint complete 🎉' : 'Today’s sprint'), h('p', null, allDone ? 'Come back tomorrow — spacing is what makes it stick.' : `≈ ${Math.max(estMin, 1)} min · ${steps.filter((s) => !s.done).length} steps left`)),
        ring(doneRatio, 48, 5, Math.round(doneRatio * 100) + '%')),
      btn(allDone ? 'Extra review' : '▶  Start today’s sprint', () => (allDone ? app.go('practice') : app.startSprint()), 'primary big block', { 'data-test': 'start-sprint' })),
    h('div.stats', null,
      stat('day streak', '🔥 ' + streak, 'stat-streak'),
      stat('today / total', fmtMin(day.ms) + ' / ' + fmtMin(p.minutesTotalMs || 0), 'stat-min'),
      stat('learned', String(st.learned), 'stat-learned'),
      stat('retention', st.retention == null ? '—' : Math.round(st.retention * 100) + '%', 'stat-ret'),
      stat('due', String(st.due), 'stat-due')),
    h('h2.section', null, 'Plan'),
    h('ol.plan', null, steps.map((s, i) => h('li', null,
      h('button.plan-step' + (s.done ? '.done' : ''), { type: 'button', 'data-test': 'step-' + s.id, onclick: () => app.go(s.route) },
        h('span.step-icon', { 'aria-hidden': 'true' }, s.icon),
        h('span.step-text', null, h('b', null, (i + 1) + '. ' + s.title), h('small', null, s.sub)),
        h('span.step-meta', null, s.done ? h('span.check', { 'aria-label': 'done' }, '✓') : h('small', null, s.minutes ? s.minutes + ' min' : ''))),
    ))),
    !session.scriptDone(mod) ? h('p.note', null, ((mod.script && mod.script.title) || 'Script') + ' first: listening and role-plays join your plan once those lessons are complete.') : null,
    mod.meta.status === 'beta' ? h('p.note.beta', { 'data-test': 'beta-banner' }, 'Beta: this course still needs native-speaker review, and its audio is one synthetic voice.') : null,
    h('footer.foot', null, '© 2026 Superdooperman'),
  );
  return root;
}
