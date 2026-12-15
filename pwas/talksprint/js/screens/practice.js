// Practice hub: free-choice entry to every mode. © 2026 Superdooperman
import { h, btn } from '../ui.js';
import * as srs from '../srs.js';
import * as session from '../session.js';
import * as store from '../store.js';
import { registry } from '../conversation-provider.js';
import * as writing from '../writing.js';

export function render(app) {
  const mod = app.mod;
  const due = srs.dueIds().length;
  const p = store.progress();
  const lessons = session.scriptLessons(mod);
  const lessonsDone = lessons.filter((l) => p.script[l.id] && p.script[l.id].done).length;
  const passed = mod.scenarios.filter((s) => session.scenarioPassed(s.id)).length;
  const newAvail = session.nextNewSentences(mod, 1).length;

  const tile = (icon, title, sub, route, test, disabled) => h('button.tile', { type: 'button', 'data-test': test, disabled: !!disabled, onclick: () => app.go(route) },
    h('span.tile-icon', { 'aria-hidden': 'true' }, icon), h('b', null, title), h('small', null, sub));

  const ai = registry.find((x) => x.id === 'realtime');
  const aiReady = ai && ai.available();

  return h('div.screen.practice', null,
    h('header.page-head', null, h('div', null, h('p.eyebrow', null, 'Free practice'), h('h1', null, 'Practice'))),
    h('div.tiles', null,
      tile('🔁', 'Review now', due ? due + ' due' : 'Nothing due', 'review', 'pr-review'),
      tile('✨', 'Learn new', newAvail ? 'Next 4 chunks' : 'All introduced', 'learn', 'pr-learn', !newAvail),
      mod.script ? tile(mod.scriptIcon || '가', (mod.script.title || 'Script') + ' trainer', lessonsDone + '/' + lessons.length + ' lessons', 'hangul', 'pr-hangul') : null,
      writing.available(mod) ? tile('✍️', 'Writing', writing.passedCount(mod) + '/' + writing.allJamo(mod).length + ' letters' + (writing.dueGlyphs().length ? ' · ' + writing.dueGlyphs().length + ' due' : ''), 'write', 'pr-write') : null,
      tile('⚡', 'Speed reading', 'Flash-read words', 'write/speed', 'pr-speed', !mod.sentences.length && !mod.script),
      tile('👂', 'Sound drills', mod.phonology.minimalSets.length + ' contrasts', 'pairs', 'pr-pairs', !mod.phonology.minimalSets.length),
      tile('🎙️', 'Shadowing', 'Record & compare', 'shadowing', 'pr-shadow', !mod.sentences.length),
      tile('🎧', 'Listening', mod.listening.length + ' passages', 'listening', 'pr-listening', !mod.listening.length),
      tile('💬', 'Role-plays', passed + '/' + mod.scenarios.length + ' passed', 'roleplays', 'pr-roleplays', !mod.scenarios.length),
      tile('📐', 'Grammar notes', mod.grammar.length + ' patterns', 'grammar', 'pr-grammar', !mod.grammar.length),
      tile('🔀', 'Sound changes', mod.phonology.soundChangeRules.length + ' rules', 'soundchanges', 'pr-soundchanges', !mod.phonology.soundChangeRules.length)),
    h('section.card.ai-card' + (aiReady ? '' : '.disabled'), { 'data-test': 'ai-partner' },
      h('div.ai-head', null, h('span.tile-icon', { 'aria-hidden': 'true' }, '🤖'), h('div', null, h('b', null, 'Live AI partner'), h('small', null, aiReady ? 'Configured' : 'Coming soon (needs setup)'))),
      h('p.muted.small', null, 'Free-form voice conversation with an AI partner who stays in your scenario. Needs your own token server — no keys ever live in the app.'),
      h('div.row', null,
        btn('Start', null, 'primary', { disabled: true }),
        h('a.btn.ghost', { href: 'docs/AI-PARTNER.md', target: '_blank', rel: 'noopener' }, 'Setup notes'))),
    h('footer.foot', null, '© 2026 Superdooperman'));
}
