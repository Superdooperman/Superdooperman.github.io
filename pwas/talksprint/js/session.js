// Daily planner + progress calculations (milestones, units, speakers). © 2026 Superdooperman
import * as store from './store.js';
import * as srs from './srs.js';
import * as writing from './writing.js';

export function scriptLessons(mod) { return mod.script ? mod.script.lessons : []; }

export function scriptDone(mod) {
  const ls = scriptLessons(mod);
  if (!ls.length) return true; // no trainer -> nothing blocking
  const p = store.progress();
  return ls.every((l) => p.script[l.id] && p.script[l.id].done);
}

export function nextScriptLesson(mod) {
  const p = store.progress();
  return scriptLessons(mod).find((l) => !(p.script[l.id] && p.script[l.id].done)) || null;
}

export function lessonUnlocked(mod, lessonId) {
  const p = store.progress();
  const ls = scriptLessons(mod);
  const i = ls.findIndex((l) => l.id === lessonId);
  if (i <= 0) return true;
  return ls.slice(0, i).every((l) => p.script[l.id] && p.script[l.id].done);
}

export function introducedCount() { return Object.keys(store.progress().cards).length; }

export function nextNewSentences(mod, n) {
  const p = store.progress();
  const out = [];
  for (const s of mod.sentencesOrdered) {
    if (p.cards[s.id] || p.introduced[s.id]) continue;
    out.push(s);
    if (out.length >= n) break;
  }
  return out;
}

export function scenarioPassed(id) { const s = store.progress().scenarios[id]; return !!(s && s.passed); }

export function unitProgress(mod, unitId) {
  const p = store.progress();
  const sents = mod.sentencesByUnit[unitId] || [];
  const scens = mod.scenariosByUnit[unitId] || [];
  const intro = sents.filter((s) => p.cards[s.id]).length;
  const passed = scens.filter((s) => scenarioPassed(s.id)).length;
  const total = sents.length + scens.length;
  return { intro, sentences: sents.length, passed, scenarios: scens.length, pct: total ? (intro + passed) / total : 0, done: total > 0 && intro + passed === total };
}

export function currentUnit(mod) {
  for (const u of mod.units) { const up = unitProgress(mod, u.id); if (!up.done && (up.sentences || up.scenarios)) return u; }
  return mod.units[mod.units.length - 1] || null;
}

/** Milestone requirement semantics from the spec; unknown keys are ignored. */
export function milestoneMet(mod, m) {
  const r = m.requires || {};
  if (r.script && !scriptDone(mod)) return false;
  if (Array.isArray(r.units)) for (const u of r.units) { const up = unitProgress(mod, u); if (!up.done) return false; }
  if (typeof r.chunks === 'number' && introducedCount() < r.chunks) return false;
  if (r.writing && !writing.writingDone(mod)) return false;
  if (r.scenariosAll && !(mod.scenarios.length && mod.scenarios.every((s) => scenarioPassed(s.id)))) return false;
  return true;
}

export function milestones(mod) {
  const ms = (mod.pathDef.milestones || []).slice().sort((a, b) => (a.day || 0) - (b.day || 0));
  let currentSet = false;
  return ms.map((m) => {
    const done = milestoneMet(mod, m);
    let status = done ? 'done' : 'locked';
    if (!done && !currentSet) { status = 'current'; currentSet = true; }
    return Object.assign({}, m, { status });
  });
}

export function dayNumber() {
  const p = store.progress();
  return Math.max(1, store.daysBetween(p.startDate, store.dayKey()) + 1);
}

/** All speakers (built-in + custom) in a uniform shape. */
export function allSpeakers(mod) {
  const built = (mod ? mod.speakers : []).map((s) => Object.assign({ builtIn: true }, s));
  const custom = store.getState().customSpeakers.map((c) => Object.assign({ custom: true, id: 'custom:' + c.id }, c, { id: 'custom:' + c.id }));
  return built.concat(custom);
}
export function speakerById(mod, id) {
  if (!id) return null;
  return allSpeakers(mod).find((s) => s.id === id) || null;
}

/** Today's plan (the evidence-based loop). */
export function plan(mod) {
  const p = store.progress();
  const day = store.today();
  const steps = [];
  const due = srs.dueIds().length;
  const cap = mod.session.reviewCap || 40;
  const newLeft = Math.max(0, (mod.session.newPerDay || 8) - (day.newCount || 0));
  const newAvail = nextNewSentences(mod, 5).length;
  const hangulFirst = !scriptDone(mod);
  const unit = currentUnit(mod);

  steps.push({ id: 'review', icon: '🔁', title: 'Review due', sub: due ? `${Math.min(due, cap)} card${due === 1 ? '' : 's'} due` : 'All caught up', minutes: due ? Math.max(1, Math.ceil(Math.min(due, cap) * 10 / 60)) : 0, route: 'review', done: !!day.steps.review || due === 0 });
  if (newAvail) steps.push({ id: 'new', icon: '✨', title: 'New chunks', sub: newLeft ? `${Math.min(4, newLeft, newAvail)} new · ${unit ? unit.title : ''}` : 'Daily new limit reached', minutes: 5, route: 'learn', done: !!day.steps.new || newLeft === 0 });
  if (hangulFirst) {
    const l = nextScriptLesson(mod);
    if (l) steps.push({ id: 'hangul', icon: mod.scriptIcon || '가', title: (mod.script.title || 'Script') + ' lesson', sub: l.title, minutes: 5, route: 'hangul/' + l.id, done: !!day.steps.hangul });
  } else {
    const lst = pickListening(mod, unit);
    if (lst) steps.push({ id: 'listening', icon: '🎧', title: 'Listening', sub: lst.title, minutes: 3, route: 'listening/' + lst.id, done: !!day.steps.listening });
  }
  if (writing.available(mod)) {
    // before Hangul is complete: a short daily writing step; afterwards only when writing cards are due
    const wDue = writing.dueGlyphs().length;
    if (hangulFirst || wDue) {
      const set = writing.todaysSet(mod, 3);
      if (set.length) steps.push({ id: 'write', icon: '✍️', title: writing.title(mod), sub: (wDue ? wDue + ' due · ' : '') + set.join(' '), minutes: 3, route: 'write/session', done: !!day.steps.write });
    }
  }
  if (Object.keys(p.cards).length || mod.sentences.length) steps.push({ id: 'shadowing', icon: '🎙️', title: 'Shadowing', sub: '2–3 lines you just learned', minutes: 3, route: 'shadowing', done: !!day.steps.shadowing });
  if (!hangulFirst) {
    const sc = pickScenario(mod, unit);
    if (sc) steps.push({ id: 'roleplay', icon: '💬', title: 'Role-play', sub: sc.title, minutes: 4, route: 'roleplay/' + sc.id, done: !!day.steps.roleplay });
  }
  if (mod.phonology.minimalSets.length) steps.push({ id: 'pairs', icon: '👂', title: 'Sound drill', sub: '10 minimal pairs', minutes: 2, route: 'pairs/today', done: !!day.steps.pairs });
  return steps;
}

export function pickListening(mod, unit) {
  const p = store.progress();
  const ls = mod.listening;
  if (!ls.length) return null;
  const inUnit = unit ? ls.filter((l) => l.unit === unit.id) : [];
  const cands = (inUnit.length ? inUnit : ls);
  return cands.find((l) => !(p.listening[l.id] && p.listening[l.id].done)) || cands[0];
}

export function pickScenario(mod, unit) {
  if (!mod.scenarios.length) return null;
  // earliest unpassed scenario at or before the current unit, else the current unit's first
  const ui = unit ? mod.unitIndex[unit.id] ?? 0 : 0;
  const open = mod.scenarios.filter((s) => !scenarioPassed(s.id) && (mod.unitIndex[s.unit] ?? 0) <= ui);
  if (open.length) return open[0];
  const inUnit = unit ? mod.scenarios.filter((s) => s.unit === unit.id) : [];
  return inUnit[0] || mod.scenarios.find((s) => !scenarioPassed(s.id)) || mod.scenarios[0];
}

export function planDoneRatio(steps) {
  if (!steps.length) return 0;
  return steps.filter((s) => s.done).length / steps.length;
}

/** Mark a sentence as introduced (enters the deck as a fresh card, due now). */
export function introduce(ids) {
  const p = store.progress();
  let n = 0;
  for (const id of ids) {
    if (p.cards[id]) continue;
    p.cards[id] = srs.newCard();
    p.introduced[id] = store.now();
    n++;
  }
  if (n) store.save();
  return n;
}
