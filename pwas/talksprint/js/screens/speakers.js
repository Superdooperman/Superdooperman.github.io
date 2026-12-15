// Speakers grid + profile. © 2026 Superdooperman
import { h, btn, topbar, avatar, toast, tl, langName } from '../ui.js';
import * as store from '../store.js';
import * as session from '../session.js';

export function render(app, route) {
  if (route.name === 'speaker' && route.args[0]) return renderProfile(app, route.args[0]);
  const mod = app.mod;
  const all = session.allSpeakers(mod);
  const partner = store.settings().partner;
  return h('div.screen.speakers', null,
    h('header.page-head', null, h('div', null, h('p.eyebrow', null, 'Your conversation partners'), h('h1', null, 'Speakers'))),
    !mod.speakers.length ? h('div.banner', null, 'Built-in speakers are still being prepared.') : null,
    h('div.speaker-grid', null,
      all.map((s) => h('button.speaker-card', { type: 'button', 'data-test': 'speaker-' + s.id, onclick: () => app.go('speaker/' + encodeURIComponent(s.id)) },
        avatar(s, { url: mod.url, size: '192' }),
        h('b', null, s.name), h('small', null, s.persona || (s.custom ? 'Custom' : '')),
        partner === s.id ? h('span.badge.ok', null, 'partner') : null)),
      h('button.speaker-card.create', { type: 'button', 'data-test': 'create-speaker', onclick: () => app.go('creator') },
        h('div.avatar.add', null, '+'), h('b', null, 'Create a speaker'), h('small', null, 'Your own partner'))));
}

function renderProfile(app, id) {
  const mod = app.mod;
  const s = session.speakerById(mod, id);
  if (!s) return h('div.screen', null, topbar('Speaker', { parent: 'speakers' }), h('p.muted', null, 'Speaker not found.'));
  const exprs = s.custom ? (s.expressions || ['neutral']) : ((mod.speakersDoc.expressions && mod.speakersDoc.expressions.length) ? mod.speakersDoc.expressions : Object.keys(s.images || { neutral: 1 }));
  const scen = mod.scenarios.filter((sc) => sc.speakerId === s.id);
  const voice = (mod.tts.voices || []).find((v) => v.key === s.voice);
  const isPartner = store.settings().partner === s.id;
  const partnerBtn = btn(isPartner ? '✓ Your default partner' : 'Use as role-play partner', () => {
    const now = store.settings().partner === s.id;
    store.setSetting('partner', now ? null : s.id);
    store.flush();
    toast(now ? 'Partner reset to scenario default' : s.name + ' is your role-play partner');
    app.rerender();
  }, isPartner ? 'ghost' : 'primary', { 'data-test': 'profile-partner' });
  return h('div.screen.speaker-profile', null,
    topbar(s.name, { parent: 'speakers' }),
    h('div.profile-hero', null, avatar(s, { url: mod.url, size: '512', cls: 'hero' }),
      h('div', null, h('h2', null, s.name, s.nameNative ? h('span.ko.muted', { lang: tl() }, ' ' + s.nameNative) : null),
        h('p', null, [s.age ? s.age + '' : null, s.persona].filter(Boolean).join(' · ')),
        s.style ? h('p.muted.small', null, s.style) : null,
        h('div.badges', null, s.register ? h('span.badge', null, s.register) : null, voice ? h('span.badge', null, '🔊 ' + voice.label) : null))),
    h('h2.section', null, 'Expressions'),
    h('div.expr-row', null, exprs.map((e) => h('figure', null, avatar(s, { url: mod.url, size: '192', expression: e, cls: 'md' }), h('figcaption', null, e)))),
    partnerBtn,
    h('h2.section', null, 'Practice with ' + s.name),
    scen.length ? h('div.set-list', null, scen.map((sc) => h('button.set-row', { type: 'button', onclick: () => app.go('roleplay/' + sc.id) },
      h('span.set-icon', null, '💬'), h('span', null, h('b', null, sc.title), h('small.muted', null, sc.goal || '')),
      session.scenarioPassed(sc.id) ? h('span.badge.ok', null, 'passed') : h('span.chev', null, '›')))) :
      h('p.muted', null, s.custom ? 'Set them as your partner, then open any role-play.' : 'No scenarios with this speaker yet — set them as partner to use them in any role-play.'));
}
