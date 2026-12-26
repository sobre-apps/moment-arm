// One thing to do this week, picked from every line by rules anyone can read:
//   1. something you can do and never tried
//   2. a line that slowed down while you trained it less than in its best weeks
//   3. a line whose sets have become too easy to say anything
//   4. the mark that is closest in time
//   5. a line you left

import { variation } from './catalog.js';
import { date, inText, exerciseName, kgText, plural } from './words.js';

const COUNT = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven'];
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const num = (x) => (x < 10 ? String(Math.round(x * 10) / 10) : String(Math.round(x)));

/** "the front lever", "pull-ups": the line as the object of a sentence. */
export const lineName = (fam) => (fam.kind === 'hold' ? 'the ' + inText(fam.name) : fam.id === 'one-leg' ? 'single-leg squats' : inText(fam.name) + 's');
const when = (t, now) => date(t, new Date(t).getUTCFullYear() !== new Date(now).getUTCFullYear());
const span = (a, b, now) => `${when(a, now)} to ${when(b, now)}`;
const year = (t) => new Date(t).getUTCFullYear();
/** "between 20 January and 22 April 2027" */
const range = (a, b) => `between ${date(a, year(a) !== year(b))} and ${date(b)}`;
const upper = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/** The next mark inside a sentence: "full front lever", "L-sit for 5 s", "10 pull-ups". */
function markName(r) {
  const { fam, next } = r;
  if (fam.kind !== 'hold') return inText(next.name);
  const name = inText(exerciseName(fam, next.variation || 'full'));
  return next.variation ? name : `${name} ${next.name.replace(/^Full /, '')}`;
}

/** The next step up that the line says you can do, and the log has never seen. One step at a time. */
function untried(r, unit) {
  const load = (id) => variation(r.fam.id, id).load;
  const hardest = Math.max(...[...r.used].map(load));
  const plan = (r.plan || []).find((b) => b.variation === 'weighted' && b.kg);
  if (plan && !r.used.has('weighted') && !r.used.has('assisted')) return { kg: plan.kg, reps: plan.reps };
  const row = r.today
    .filter((x) => !r.used.has(x.variation) && !x.kg && (load(x.variation) > hardest * 1.01 || (r.used.size === 1 && r.used.has('assisted'))))
    .filter((x) => (x.seconds !== undefined ? x.seconds >= 3 : x.reps >= 1))
    .sort((a, b) => load(a.variation) - load(b.variation))[0];
  return row ? { ...row, unit } : null;
}

/** Is the last stretch clearly going up? */
const rising = (r) => !!(r.speed && r.speed.low > 0);

function options(r, now, unit) {
  const out = [];
  const the = lineName(r.fam), hold = r.fam.kind === 'hold';
  if (r.stale) {
    if (r.sessions.length >= 5) out.push({
      kind: 'back', r, rank: 5, score: r.last.t, title: `Come back to ${the}.`,
      why: `You last trained ${hold ? 'it' : 'them'} on ${when(r.last.t, now)}. Two or three sessions will say where you stand again.`,
      also: `Resting since ${when(r.last.t, now)}: ${the.replace(/^the /, '')}.`,
    });
    return out;
  }
  const first = untried(r, unit);
  if (first?.kg && !first.variation) {
    out.push({
      kind: 'try', r, rank: 1, score: 1, title: `Hang some weight on your ${inText(r.fam.name)}s.`,
      why: `Your log has never seen a plate on ${the}. The line says you are ready for +${kgText(first.kg, unit)} for ${first.reps}, with two left in the tank.`,
      also: `Worth a try: ${inText(r.fam.name)}s at +${kgText(first.kg, unit)}.`,
    });
  } else if (first) {
    const name = inText(exerciseName(r.fam, first.variation));
    const good = first.seconds !== undefined ? `about ${first.seconds} s of it` : first.reps === 1 ? 'one' : `about ${first.reps}`;
    out.push({
      kind: 'try', r, variation: first.variation, rank: 1, score: variation(r.fam.id, first.variation).load, title: `Try your first ${name}.`,
      why: `The line says you are good for ${good}, and your log has never seen one. Go for it fresh, at the start of a session.`,
      also: `Worth a try: a first ${name}.`,
    });
  }
  const l = r.lesson;
  if (l?.best) {
    const often = l.sessions >= 1.3;
    const target = clamp(Math.round(l.best.perWeek), Math.ceil(l.last.perWeek + 0.4), 4);
    const it = hold ? 'it' : 'them', slow = rising(r)
      ? `${hold ? 'It still goes' : 'They still go'} up, but more slowly than before.`
      : `${hold ? 'It has' : 'They have'} not clearly moved in ten weeks.`;
    const dose = often
      ? `you trained ${it} ${num(l.best.perWeek)} times a week. Lately: ${num(l.last.perWeek)}.`
      : hold ? `you held it for ${num(l.best.work)} s a week. Lately: ${num(l.last.work)} s.` : `you did ${num(l.best.work)} reps a week. Lately: ${num(l.last.work)}.`;
    out.push({
      kind: 'more', r, rank: 2, score: (l.best.gain - l.last.gain) / r.level,
      title: often ? `Give ${the} ${COUNT[target] || target} sessions this week.` : hold ? `Hold ${the} for longer this week.` : `Do more ${the} this week.`,
      why: `${slow} In your best six weeks, ${span(l.best.start, l.best.end, now)}, ${dose}`,
      also: `Slower than before: ${the.replace(/^the /, '')}, trained less than in ${hold ? 'its' : 'their'} best weeks.`,
    });
  }
  if (r.capped) out.push({
    kind: 'harder', r, rank: 3, score: r.level, title: hold ? `Lengthen your ${inText(r.fam.name)}.` : `Make your ${inText(r.fam.name)}s harder.`,
    why: hold ? 'Your holds are past 30 seconds. They build endurance now, and no longer show whether you get stronger.' : 'Your sets are past 20 reps. They build endurance now, and no longer show whether you get stronger.',
    also: `Too easy to say much: ${the.replace(/^the /, '')}.`,
  });
  if (r.eta?.likely && r.next) {
    const mark = markName(r);
    if (r.eta.soon) {
      out.push({
        kind: 'keep', r, rank: 4, score: -r.eta.likely, title: `Go for ${hold ? 'the ' : /^first/.test(mark) ? 'your ' : /^one-arm/.test(mark) ? 'a ' : ''}${mark}.`,
        why: 'It is a matter of days, at the pace of the last ten weeks. Test it fresh, at the start of a session.', also: `Closest mark: ${mark}, any day now.`,
      });
    } else {
      const dates = r.eta.late - r.eta.early > 365 * 86400000 ? `not before ${date(r.eta.early)}` : range(r.eta.early, r.eta.late);
      out.push({
        kind: 'keep', r, rank: 4, score: -r.eta.likely, title: `Stay on ${the}.`,
        why: `The next mark is closest here: ${mark}, ${dates}, at the pace of the last ten weeks. Change nothing.`,
        also: `Closest mark: ${mark}, ${dates}.`,
      });
    }
  }
  return out;
}

/**
 * reports: what report.js says about every line.
 * Returns { title, why, r, kind, variation, also: [{ r, text }] }. Always has something true to say.
 */
export function week(reports, now, unit = 'kg') {
  const live = reports.filter((r) => !r.empty);
  const list = live.flatMap((r) => options(r, now, unit)).sort((a, b) => a.rank - b.rank || b.score - a.score);
  const first = list[0];
  if (!first) {
    const near = [...live].sort((a, b) => b.sessions.length - a.sessions.length)[0];
    const n = near ? near.sessions.length : 0;
    return {
      kind: 'wait', r: near || null, also: [], title: n < 5 ? 'Keep logging.' : 'Keep going.',
      why: n < 5
        ? `${plural(n, 'session')} on ${near ? lineName(near.fam) : 'your lines'} so far. Five over three weeks is the least it takes to see a pace, and to choose for you.`
        : 'Nothing in the log stands out this week: no line has clearly slowed down because of how you train it, and no mark is close enough to put a date on.',
    };
  }
  const seen = new Set([first.r.fam.id]), kinds = new Set([first.kind]), also = [];
  // One of each kind, the closest mark before the rest: a short list, not a report.
  for (const o of [...list].sort((a, b) => (b.kind === 'keep') - (a.kind === 'keep') || a.rank - b.rank || b.score - a.score)) {
    if (also.length === 2 || seen.has(o.r.fam.id) || kinds.has(o.kind)) continue;
    seen.add(o.r.fam.id); kinds.add(o.kind); also.push({ r: o.r, text: upper(o.also) });
  }
  return { kind: first.kind, r: first.r, variation: first.variation, title: first.title, why: first.why, also };
}
