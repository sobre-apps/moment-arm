// Everything the page says about one line, worked out away from the page.

import { FAMILIES, family, variation } from './catalog.js';
import { fit as fitAthlete, sessions as toSessions, strengthOf, weightAt, DAY } from './logbook.js';
import { line as smoothLine, smooth, pace, arrival, lesson } from './trend.js';
import { holdShare } from './strength.js';
import { nextSession, goodFor, withAttempt } from './plan.js';
import { setText, kgText, shortDate } from './words.js';

/** The rungs drawn across the chart. */
export function marksOf(fam, fit, used, level) {
  if (fam.kind === 'reps') return fam.marks.map((m) => ({ at: m.at, name: m.name, rule: m.basis === 'rule' }));
  const marks = fam.variations
    .filter((v) => used.has(v.id) || !v.optional)
    .map((v) => ({ at: Math.pow(v.load, fit.steep), name: v.name, variation: v.id }));
  if (level > 0.985) for (const s of [5, 10, 20]) marks.push({ at: 1 / holdShare(s), name: `Full for ${s} s` });
  return marks;
}

export function report(id, log, { now, weights = [], bodyKg = null, unit = 'kg' }) {
  const fam = family(id);
  const sets = log.lines.get(id);
  if (!sets.length) return { fam, empty: true };
  const fit = fitAthlete(sets, fam);
  const ses = toSessions(sets, fam, fit);
  const last = ses.at(-1);
  const line = smoothLine(ses);
  const level = Math.max(0.05, smooth(ses, last.t));
  const kg = weightAt(weights, now, bodyKg);
  const used = new Set(sets.map((s) => s.variation));
  const marks = marksOf(fam, fit, used, level);
  const next = marks.find((m) => m.at > level * 1.004) || null;
  const speed = pace(ses, now);
  const stale = now - last.t > 28 * DAY;
  const eta = next && !stale ? arrival(level, next.at, speed, now) : null;
  const capped = ses.slice(-4).filter((s) => s.capped).length >= 3;
  const session = nextSession(fam, level, fit, kg, used, unit);
  const plan = eta?.soon ? withAttempt(session, fam, next, kg, unit) : session;

  // One dot per workout and exercise.
  const panels = [];
  const loads = fam.variations.map((v) => v.id);
  const byKey = new Map();
  const bestSet = new Set(ses.map((s) => s.best));
  for (const s of sets) {
    const key = (s.workout || s.t) + '|' + s.template;
    const value = strengthOf(s, fam, fit);
    if (!byKey.has(key) || byKey.get(key).value < value) byKey.set(key, { s, value });
  }
  const points = [];
  for (const { s, value } of byKey.values()) {
    let p = panels.findIndex((x) => x.template === s.template);
    if (p < 0) { p = panels.length; panels.push({ template: s.template, title: s.title, first: s.t, variation: s.variation }); }
    panels[p].first = Math.min(panels[p].first, s.t);
    const v = variation(id, s.variation);
    points.push({
      t: s.t, value, panel: p, best: bestSet.has(s), variation: s.variation,
      raw: fam.kind === 'hold' ? s.seconds : v.added || v.assist ? s.kg : s.reps,
      shade: (loads.indexOf(s.variation) + 1) / loads.length,
      text: `${shortDate(s.t)}: ${setText(s, fam, unit)}`,
    });
  }
  // Hevy's graphs, in the order the exercises were first trained.
  const order = panels.map((p, i) => ({ p, i })).sort((a, b) => a.p.first - b.p.first);
  const rank = new Map(order.map(({ i }, k) => [i, k]));
  for (const pt of points) pt.panel = rank.get(pt.panel);
  const sorted = order.map(({ p }) => p);
  for (const [k, p] of sorted.entries()) {
    const own = points.filter((q) => q.panel === k);
    const best = Math.max(...own.map((q) => q.raw));
    const v = variation(id, p.variation);
    p.best = fam.kind === 'hold' ? `${best} s` : v.added || v.assist ? kgText(best, unit) : `${best} reps`;
    p.start = own.reduce((a, b) => (b.t < a.t ? b : a)).raw;
  }
  points.sort((a, b) => a.t - b.t);

  const firsts = fam.kind === 'hold'
    ? fam.variations.filter((v) => used.has(v.id)).map((v) => ({ variation: v, t: sets.find((s) => s.variation === v.id && s.seconds >= 2)?.t })).filter((f) => f.t)
    : [];

  return {
    fam, sets, fit, sessions: ses, last, line, level, kg, used, marks, next, speed, stale, eta, capped, points, panels: sorted, firsts,
    lesson: lesson(ses, now), plan, today: goodFor(fam, level, fit, kg, used, unit),
    ahead: eta && eta.likely ? { from: { t: last.t, value: level }, target: next.at, ...eta } : null,
  };
}

export const reports = (log, options) => FAMILIES.map((f) => report(f.id, log, options));
