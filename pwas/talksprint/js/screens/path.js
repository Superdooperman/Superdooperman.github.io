// Path: honest framing, 60-day milestone map, units with progress rings. © 2026 Superdooperman
import { h, ring } from '../ui.js';
import * as store from '../store.js';
import * as session from '../session.js';

export function render(app) {
  const mod = app.mod;
  const p = store.progress();
  const ms = session.milestones(mod);
  const days = mod.pathDef.days || 60;
  const today = session.dayNumber();
  const fmtDate = (n) => {
    const d = new Date(store.addDays(p.startDate, n - 1) + 'T12:00:00');
    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  };

  // winding path: nodes alternate left / right, SVG curve behind
  const rowH = 96;
  const nodes = ms.map((m, i) => ({ m, x: i % 2 === 0 ? 28 : 72, y: 50 + i * rowH }));
  const height = Math.max(140, 60 + ms.length * rowH);
  let d = '';
  nodes.forEach((n, i) => {
    if (i === 0) d += `M ${n.x} ${n.y}`;
    else { const pr = nodes[i - 1]; const my = (pr.y + n.y) / 2; d += ` C ${pr.x} ${my}, ${n.x} ${my}, ${n.x} ${n.y}`; }
  });
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', `0 0 100 ${height}`);
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.setAttribute('class', 'path-svg');
  svg.innerHTML = `<path d="${d}" class="path-line" vector-effect="non-scaling-stroke"/>`;

  const map = h('div.path-map', { style: { height: height + 'px' } }, svg,
    nodes.map((n) => h('div.ms.' + n.m.status, { style: { left: n.x + '%', top: n.y + 'px' }, 'data-test': 'ms-' + n.m.id },
      h('div.ms-dot', { 'aria-hidden': 'true' }, n.m.status === 'done' ? '✓' : (n.m.icon || (n.m.status === 'current' ? '★' : '🔒'))),
      h('div.ms-label' + (n.x > 50 ? '.left' : ''), null, h('b', null, n.m.title), h('small', null, 'Day ' + n.m.day + ' · ' + fmtDate(n.m.day) + (n.m.status === 'done' ? ' · done' : n.m.status === 'current' ? ' · next' : ''))))));

  return h('div.screen.path', null,
    h('header.page-head', null, h('div', null, h('p.eyebrow', null, 'Day ' + today + ' of ' + days), h('h1', null, 'Your path'))),
    h('section.card.honest', null,
      h('p', null, h('b', null, 'Hangul + 100–300 survival chunks in 30–60 days → scripted survival conversations.'), ' Real conversation takes much longer; this is the fastest honest start.'),
      h('p.muted.small', null, 'FSI note: Korean is a Category IV language — about 2,200 class hours to professional working proficiency for English speakers. We aim at a first usable conversation, not fluency.'),
      h('div.progress-bar', { title: 'Day ' + today + ' of ' + days }, h('span', { style: { width: Math.min(100, (today / days) * 100) + '%' } }))),
    ms.length ? map : h('p.muted', null, 'Milestones will appear when the course module is ready.'),
    h('h2.section', null, 'Units'),
    h('div.unit-list', null, mod.units.map((u) => {
      const up = session.unitProgress(mod, u.id);
      return h('div.unit-row', { 'data-test': 'unit-' + u.id },
        ring(up.pct, 46, 5, u.icon || ''),
        h('div.unit-text', null, h('b', null, u.title), h('small', null, [u.titleNative, u.goal].filter(Boolean).join(' · ')),
          h('small.muted', null, `${up.intro}/${up.sentences} chunks · ${up.passed}/${up.scenarios} role-plays`)),
        (mod.scenariosByUnit[u.id] || []).length ? h('a.btn.small.ghost', { href: '#/roleplays?unit=' + encodeURIComponent(u.id) }, 'Role-plays') : null);
    })),
    h('footer.foot', null, '© 2026 Superdooperman'));
}
