// Grammar notes list (short, example-driven). © 2026 Superdooperman
import { h, topbar, registerBadge, jt } from '../ui.js';
import * as store from '../store.js';
import * as audio from '../audio.js';

export function render(app) {
  const mod = app.mod;
  const p = store.progress();
  const rom = store.settings().romanization;
  const regs = (mod.register.values || []).slice().sort((a, b) => (a.teachOrder || 0) - (b.teachOrder || 0));

  const item = (g) => {
    const exs = (g.exampleIds || []).map((id) => mod.sentenceById.get(id)).filter(Boolean);
    const seen = exs.some((s) => p.cards[s.id]);
    return h('details.card.gram', { 'data-test': 'gram-' + g.id },
      h('summary', null, h('span', null, h('b', null, g.title), h('small', null, [g.pattern, g.cefr].filter(Boolean).join(' · '))), seen ? h('span.badge.ok', null, 'seen') : null),
      h('p', null, g.explanation || ''),
      g.register ? registerBadge(g.register) : null,
      exs.length ? h('ul.examples', null, exs.map((s) => h('li', null,
        h('button.play-mini', { type: 'button', 'aria-label': 'Play', onclick: () => audio.play(s.audio, { text: s.text }) }, '▶'),
        h('span', null, h('span.ko', null, jt(s)), rom && s.romanization ? h('small.rom', null, s.romanization) : null, h('small', null, s.translation))))) : null);
  };

  return h('div.screen.grammar', null,
    topbar('Grammar notes'),
    regs.length ? h('section.card', null, h('h3', null, 'Speech levels'), h('ul.reg-list', null, regs.map((r) => h('li', null, registerBadge(r.id), h('span', null, ' ', r.label, ' — ', r.usage || '', r.mode === 'recognize' ? ' (recognize only)' : ''))))) : null,
    mod.grammar.length ? mod.grammar.map(item) : h('p.muted', null, 'No grammar notes yet.'));
}
