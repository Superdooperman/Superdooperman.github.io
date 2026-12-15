// Branching role-plays driven by the ConversationProvider interface (ScriptedProvider offline).
// © 2026 Superdooperman
import { h, btn, topbar, avatar, setAvatar, shuffle, toast, asrAvailable, listen, debugMode, put, swap, tl, langName, jt } from '../ui.js';
import * as store from '../store.js';
import * as audio from '../audio.js';
import * as session from '../session.js';
import { getProvider } from '../conversation-provider.js';
import { composeExpressionImage } from './creator.js';

export function render(app, route) {
  if (route.name === 'roleplays') return renderList(app, route);
  const sc = app.mod.scenarioById.get(route.args[0]);
  if (!sc) return renderList(app, route);
  return renderRun(app, sc);
}

function renderList(app, route) {
  const mod = app.mod;
  const unitFilter = route.params.get('unit');
  const units = mod.units.filter((u) => (mod.scenariosByUnit[u.id] || []).length && (!unitFilter || u.id === unitFilter));
  const orphan = mod.scenarios.filter((s) => !mod.unitIndex.hasOwnProperty(s.unit));
  const row = (s) => {
    const sp = mod.speakerById.get(s.speakerId);
    const passed = session.scenarioPassed(s.id);
    return h('button.set-row', { type: 'button', 'data-test': 'scenario-' + s.id, onclick: () => app.go('roleplay/' + s.id) },
      sp ? avatar(sp, { url: mod.url, cls: 'sm' }) : h('span.set-icon', null, '💬'),
      h('span', null, h('b', null, s.title), h('small.muted', null, s.goal || '')),
      passed ? h('span.badge.ok', null, 'passed') : h('span.chev', null, '›'));
  };
  return h('div.screen.roleplays', null,
    topbar('Role-plays'),
    unitFilter ? h('p', null, h('a', { href: '#/roleplays' }, '← all units')) : h('p.muted', null, 'Scripted survival conversations. Pick replies, speak or type them.'),
    units.map((u) => h('section', null, h('h2.section', null, (u.icon || '') + ' ' + u.title), h('div.set-list', null, (mod.scenariosByUnit[u.id] || []).map(row)))),
    orphan.length ? h('section', null, h('h2.section', null, 'More'), h('div.set-list', null, orphan.map(row))) : null,
    !mod.scenarios.length ? h('p.muted', null, 'No role-plays yet.') : null);
}

function renderRun(app, sc) {
  const mod = app.mod;
  const p = store.progress();
  const dbg = debugMode();
  const rom = store.settings().romanization;
  const provider = getProvider('scripted');
  let alive = true;
  let overrideId = null;
  const partnerId = () => overrideId || store.settings().partner || sc.speakerId;
  const partner = () => session.speakerById(mod, partnerId()) || session.speakerById(mod, sc.speakerId) || { id: 'x', name: 'Partner', color: '#1FA39A' };
  let expression = 'neutral';
  let mistakes = 0;
  let nodeMistake = false;

  const av = avatar(partner(), { url: mod.url, size: '512', cls: 'hero', expression });
  const nameEl = h('b.partner-name');
  const setExpr = async (e) => {
    expression = e;
    const sp = partner();
    if (sp.custom && sp.recipe && !(sp.exprImages && sp.exprImages[e])) {
      try { const url = await composeExpressionImage(mod, sp, e); if (url) { sp.exprImages = Object.assign({}, sp.exprImages, { [e]: url }); } } catch (err) { /* badge fallback */ }
      if (!alive || expression !== e) return;
    }
    setAvatar(av, sp, e, '512', mod.url);
  };
  const refreshPartner = () => { const sp = partner(); nameEl.textContent = sp.name + (sp.persona ? ' · ' + sp.persona : ''); setExpr(expression); };

  const opts = session.allSpeakers(mod);
  const sel = h('select.partner-select', { 'data-test': 'partner-select', 'aria-label': 'Partner', onchange: (e) => { overrideId = e.target.value || null; refreshPartner(); } },
    h('option', { value: '' }, 'Default partner'),
    opts.map((s) => h('option', { value: s.id }, s.name + (s.custom ? ' (custom)' : ''))));
  const defaultPartner = store.settings().partner;
  if (defaultPartner && opts.some((o) => o.id === defaultPartner)) sel.value = defaultPartner;

  // Layout: full-height flex column — [frozen header] [chat: the only thing that scrolls] [reply area].
  const log = h('div.chat', { 'data-test': 'rp-chat', 'data-scroll-root': '' });
  const choicesEl = h('div.choices', { 'data-test': 'choices' });
  const tools = h('div.rp-tools');
  const root = h('div.screen.roleplay.rp-run');

  // Tap the face to enlarge: "big view" = edge-to-edge photo, remembered in settings.
  let big = !!store.settings().roleplayBigPhoto;
  const collapseBtn = h('button.icon-btn.rp-collapse', { type: 'button', 'aria-label': 'Collapse photo', title: 'Collapse photo', 'data-test': 'rp-collapse', onclick: () => setBig(false) }, '⌄');
  av.classList.add('rp-photo');
  av.dataset.test = 'rp-photo';
  av.setAttribute('role', 'button');
  av.tabIndex = 0;
  av.addEventListener('click', () => setBig(!big));
  av.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setBig(!big); } });
  const header = h('div.rp-header', { 'data-test': 'rp-header' },
    topbar(sc.title, { close: true, parent: 'roleplays', closeLabel: 'Close role-play', right: collapseBtn }),
    h('div.rp-stage', null, av, h('div.rp-meta', null, nameEl, h('small.muted', null, '🎯 ', sc.goal || ''), sc.setting ? h('small.muted', null, '📍 ', sc.setting) : null, h('label.partner-pick', null, 'Partner ', sel))));
  const setBig = (v) => {
    big = !!v;
    header.classList.toggle('big', big);
    root.classList.toggle('rp-big', big);
    root.dataset.photo = big ? 'big' : 'compact';
    av.setAttribute('aria-label', big ? 'Shrink photo' : 'Enlarge photo');
    av.setAttribute('aria-pressed', big ? 'true' : 'false');
    collapseBtn.classList.toggle('off', !big);
    collapseBtn.tabIndex = big ? 0 : -1;
    collapseBtn.setAttribute('aria-hidden', big ? 'false' : 'true');
    if (store.settings().roleplayBigPhoto !== big) { store.setSetting('roleplayBigPhoto', big); store.flush(); }
    keepBottom();
  };
  put(root, header, log, h('div.rp-reply', { 'data-test': 'rp-reply' }, choicesEl, tools));
  refreshPartner();

  const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const scrollDown = () => requestAnimationFrame(() => { log.scrollTo({ top: log.scrollHeight, behavior: reduced() ? 'auto' : 'smooth' }); });
  // after the header changes size, keep the newest bubbles in view (during and after the transition)
  const keepBottom = () => { const t0 = performance.now(); const step = () => { if (!alive) return; log.scrollTop = log.scrollHeight; if (performance.now() - t0 < 400) requestAnimationFrame(step); }; requestAnimationFrame(step); };
  setBig(big);
  const bubble = (who, line, extra) => {
    const tr = h('div.b-tr', { hidden: true }, line.translation || '');
    const b = h('div.bubble.' + who, { 'data-test': 'bubble-' + who },
      h('div.b-text', { lang: tl(), onclick: () => playLine(line, who) }, jt(line)),
      rom && line.romanization ? h('small.rom', null, line.romanization) : null,
      tr,
      h('div.b-actions', null,
        h('button.mini', { type: 'button', onclick: () => playLine(line, who), 'aria-label': 'Replay' }, '🔊'),
        line.translation ? h('button.mini', { type: 'button', 'data-test': 'en-toggle', onclick: () => { tr.hidden = !tr.hidden; } }, 'EN') : null),
      extra || null);
    put(log, b); scrollDown();
    return b;
  };
  const sysNote = (text, cls) => { put(log, h('div.sys' + (cls ? '.' + cls : ''), { 'data-test': 'feedback' }, text)); scrollDown(); };
  const playLine = (line, who) => {
    const prefer = who === 'them' ? [partner().voice, sc.speakerId] : [];
    return audio.play(line.audio, { text: line.text, prefer });
  };

  const choicesFor = (out) => shuffle(out.choices || []);

  const showNode = async (out) => {
    if (!alive) return;
    swap(choicesEl, ); swap(tools, );
    if (out.reply) {
      setExpr((out.node && out.node.expression) || 'neutral');
      bubble('them', out.reply);
      const played = playLine(out.reply, 'them');
      if (out.done) { await Promise.race([played, new Promise((r) => setTimeout(r, 1200))]); return endCard(); }
      Promise.race([played, new Promise((r) => setTimeout(r, 2500))]).then(() => { if (alive && expression !== 'surprised') setExpr('thinking'); });
    } else if (out.done) return endCard();
    nodeMistake = false;
    const cs = choicesFor(out);
    const btns = cs.map((c) => h('button.choice-btn', { type: 'button', lang: tl(), 'data-test': 'choice', 'data-ok': dbg ? String(!!c.ok) : null, onclick: (e) => answer(c.text, e.currentTarget, c) },
      h('span.c-text', null, jt(c)), rom && c.romanization ? h('small.rom', null, c.romanization) : null, c.translation ? h('small.c-tr', null, c.translation) : null));
    swap(choicesEl, ...btns);
    const typeBox = h('form.type-row', { hidden: true, onsubmit: (e) => { e.preventDefault(); const v = typeBox.querySelector('input').value.trim(); if (v) answer(v, null, null); } },
      h('input.type-in', { type: 'text', lang: tl(), placeholder: 'Type your reply in ' + langName(), 'data-test': 'rp-type-in', autocomplete: 'off' }), btn('Send', null, 'primary', { type: 'submit' }));
    swap(tools, 
      h('div.row.center.wrap', null,
        btn('💡 Hint', () => {
          const okC = cs.find((c) => c.ok); if (!okC) return;
          const b = btns[cs.indexOf(okC)];
          b.classList.add('hinted');
          const first = okC.text.split(/\s+/)[0];
          const t = b.querySelector('.c-text');
          swap(t, h('mark', null, first), okC.text.slice(first.length));
        }, 'ghost small', { 'data-test': 'hint' }),
        asrAvailable() ? btn('🎤 Speak', async (e) => {
          const b = e.currentTarget; b.classList.add('rec');
          const alts = await listen(mod.tts.fallbackLocale);
          b.classList.remove('rec');
          if (!alts || !alts.length) { toast('Didn’t catch that — try again or tap a reply'); return; }
          // pick the alternative that best matches any choice
          let best = alts[0], bestScore = -1;
          for (const a of alts) { const m = provider.match(a); if (m.score > bestScore) { bestScore = m.score; best = a; } }
          answer(best, null, null, true);
        }, 'ghost small', { 'data-test': 'speak' }) : null,
        btn('⌨️ Type', () => { typeBox.hidden = !typeBox.hidden; if (!typeBox.hidden) typeBox.querySelector('input').focus(); }, 'ghost small', { 'data-test': 'type' })),
      typeBox);
  };

  let busy = false;
  let turns = 0, ended = false, partialSaved = false;
  const answer = async (text, btnEl, choice, spoken) => {
    if (busy || !alive) return;
    busy = true;
    turns++;
    const res = await provider.sendText(text);
    const said = res.choice ? res.choice : { text };
    if (!res.ok) {
      mistakes++; nodeMistake = true;
      if (btnEl) { btnEl.classList.add('wrong'); btnEl.disabled = true; }
      bubble('me.wrongline', said, spoken || !choice ? h('small.heard', null, (spoken ? 'Heard: ' : 'You typed: ') + text) : null);
      sysNote('✗ ' + (res.feedback || 'Not quite.'), 'bad');
      setExpr('surprised');
      busy = false;
      return;
    }
    if (btnEl) btnEl.classList.add('right');
    bubble('me', said, spoken || !choice ? h('small.heard', null, (spoken ? 'Heard: ' : 'Matched: ') + text) : null);
    setExpr(nodeMistake ? 'encourage' : 'smile');
    choicesEl.querySelectorAll('button').forEach((b) => (b.disabled = true));
    swap(tools, );
    if (said.audio) await Promise.race([playLine(said, 'me'), new Promise((r) => setTimeout(r, 4000))]);
    else await new Promise((r) => setTimeout(r, 500));
    busy = false;
    if (!alive) return;
    if (res.done && !res.reply) return endCard();
    showNode(res);
  };

  const endCard = () => {
    if (!alive) return;
    ended = true;
    setExpr('encourage');
    swap(choicesEl, ); swap(tools, );
    const prev = p.scenarios[sc.id] || { runs: 0 };
    p.scenarios[sc.id] = { passed: true, mistakes: prev.passed ? Math.min(prev.mistakes ?? mistakes, mistakes) : mistakes, ts: store.now(), runs: (prev.runs || 0) + 1, lastMistakes: mistakes };
    store.save(true);
    store.markStep('roleplay');
    const keyIds = (sc.keySentenceIds || []).filter((id) => mod.sentenceById.has(id));
    const fresh = keyIds.filter((id) => !p.cards[id]);
    const addBtn = keyIds.length ? btn(fresh.length ? `➕ Add ${fresh.length} key sentence${fresh.length > 1 ? 's' : ''} to review` : '✓ Key sentences already in review', () => {
      const n = session.introduce(keyIds);
      toast(n ? n + ' added to your review deck' : 'Already in your deck');
      addBtn.disabled = true; addBtn.textContent = '✓ Added to review';
    }, 'ghost block', { 'data-test': 'add-key', disabled: !fresh.length }) : null;
    put(log, h('div.card.end-card.rp-end', { 'data-test': 'rp-end' },
      h('span.badge.ok.big', { 'data-test': 'passed-badge' }, '✓ Passed'),
      h('h2', null, mistakes ? 'You made it!' : 'Flawless! 🎉'),
      h('p.muted', null, sc.goal || ''),
      h('ul.checks', null, (sc.successCriteria || []).map((c) => h('li', null, c))),
      h('p', null, mistakes ? mistakes + ' mistake' + (mistakes > 1 ? 's' : '') + ' — fixing them is exactly how it sticks.' : 'No mistakes.'),
      addBtn,
      h('div.actions', null,
        btn('Replay', () => app.go('roleplay/' + sc.id + '?r=' + Date.now()), 'ghost'),
        btn(app.sprint ? 'Continue sprint →' : 'Done', () => app.finish('roleplay'), 'primary', { 'data-test': 'finish' }))));
    scrollDown();
  };

  provider.start({ scenario: sc, speaker: partner(), lang: mod.code }).then(showNode);
  return {
    el: root,
    // a started, unfinished conversation asks before leaving and keeps the attempt (never un-passes)
    inProgress: () => !ended && turns > 0,
    savePartial() {
      if (partialSaved || ended) return;
      partialSaved = true;
      const prev = p.scenarios[sc.id] || {};
      p.scenarios[sc.id] = Object.assign({}, prev, { passed: !!prev.passed, attempts: (prev.attempts || 0) + 1, partial: { turns, mistakes, ts: store.now() } });
      store.save(true);
    },
    destroy() { alive = false; provider.stop(); },
  };
}
