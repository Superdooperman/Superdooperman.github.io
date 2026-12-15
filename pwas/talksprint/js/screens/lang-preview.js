// Preview page for a language that is not ready yet (#/lang/<code>). © 2026 Superdooperman
import { h, btn, topbar, toast } from '../ui.js';

export function render(app, route) {
  const code = route.args[0];
  const l = app.index.find((x) => x.code === code);
  if (!l) return h('div.screen.lang-preview', null, topbar('Language', { parent: 'today' }), h('div.card.empty', null, h('p', null, 'Language not found.')));
  const ready = l.status === 'ready';
  const active = app.mod && app.mod.code === l.code;
  return h('div.screen.lang-preview', { 'data-test': 'lang-preview', 'data-lang': l.code },
    topbar(l.name, { parent: 'today' }),
    h('div.lp-hero', null,
      h('div.lp-flag', { 'aria-hidden': 'true' }, l.flag || '🌐'),
      h('h1', null, l.name),
      l.endonym && l.endonym !== l.name ? h('p.lp-endonym', { lang: l.code }, l.endonym) : null,
      h('span.badge' + (ready ? '.ok' : '.soon'), null, ready ? (active ? 'Active' : 'Ready') : 'Coming soon')),
    h('section.card', null,
      h('h3', null, 'What’s coming'),
      h('p.muted.small', null, 'The same evidence-based loop you know, built for ' + l.name + ':'),
      h('ul.checks', null,
        h('li', null, 'Sounds & spelling basics'),
        h('li', null, 'Survival chunks with native-speed audio and spaced, timed recall'),
        h('li', null, 'Sound drills, listening and shadowing'),
        h('li', null, 'Scripted role-plays for everyday situations'),
        h('li', null, 'A 60-day path with honest milestones'))),
    ready && !active ? btn('Switch to ' + l.name, async () => {
      if (await app.switchLanguage(l.code)) app.go('today', { replace: true }); else toast('Could not load ' + l.name);
    }, 'primary big block', { 'data-test': 'lp-switch' }) : null,
    !ready ? h('p.muted.small.center', null, 'Your current progress is unaffected. Check back after an update.') : null);
}
