// Would the line have been right? Each past session is hidden in turn, then guessed
// from nothing but the sessions before it: same rules, same page, the day before.

import { variation } from './catalog.js';
import { fit as fitAthlete, sessions as toSessions } from './logbook.js';
import { smooth } from './trend.js';
import { expectedHold, expectedReps, effectiveReps, HOLD_CAP, REP_CAP } from './strength.js';

/** Sessions the line needs behind it before it is asked to guess. */
export const PAST = 6;

/** The value a given share of the list stays under. */
const under = (list, share) => [...list].sort((a, b) => a - b)[Math.max(0, Math.ceil(list.length * share) - 1)];
const middle = (list) => under(list, 0.5);

const day = (s) => s.workout || new Date(s.t).toISOString().slice(0, 10);
const done = (s, hold) => (hold ? s.seconds : effectiveReps(s.reps, s.rpe));

/** What the page would have said the day before a session. */
function before(past, fam) {
  const f = fitAthlete(past, fam);
  const ses = toSessions(past, fam, f);
  const level = smooth(ses, ses.at(-1).t);
  return {
    fit: f,
    /** How much of what a position takes was there: 1 = a clean 2 s hold, or one rep. */
    share: (load) => level / (fam.kind === 'hold' ? Math.pow(load, f.steep) : load),
    // Rounded the way "Good for today" is, so the check is about what people would have read.
    guess: (load) => (fam.kind === 'hold' ? Math.floor(expectedHold(load, level, f.steep) + 0.25) : expectedReps(load, level, f.perRep)),
  };
}

/** Best set of the last day this very exercise was done: what Hevy shows as "previous". */
function previous(past, set, fam) {
  const v = variation(fam.id, set.variation);
  const same = past.filter((s) => s.variation === set.variation && (!(v.added || v.assist) || s.kg === set.kg));
  if (!same.length) return null;
  const last = day(same.at(-1));
  return Math.max(...same.filter((s) => day(s) === last).map((s) => done(s, fam.kind === 'hold')));
}

/**
 * ses: the sessions of the line, oldest first. sets: every set on it.
 * Returns null when there is not enough to check.
 *   tries    one per session: { t, guess, real, miss, first }
 *   half     half of the guesses were this close, or closer
 *   most     eight out of ten were
 *   repeat   the same for "same as last time", on the sessions where there was a last time
 *   firsts   the first day of each variation, and the share of what it takes the line saw
 *            the day before, when that variation had never been logged
 */
export function check(ses, sets, fam, { last = 60 } = {}) {
  if (ses.length < PAST + 6) return null;
  const hold = fam.kind === 'hold';
  const cap = hold ? HOLD_CAP : REP_CAP;
  const byDay = new Map();
  for (const s of sets) { const k = day(s); if (!byDay.has(k)) byDay.set(k, []); byDay.get(k).push(s); }
  const days = [...byDay.values()].map((list) => ({ t: Math.min(...list.map((s) => s.t)), list })).sort((a, b) => a.t - b.t);

  const tries = [], firsts = [], known = new Set();
  const from = Math.max(PAST, days.length - last);
  days.forEach(({ t, list }, i) => {
    const fresh = [...new Set(list.map((s) => s.variation))].filter((v) => !known.has(v));
    if (i >= from || (i >= PAST && fresh.length)) {
      const past = days.slice(0, i).flatMap((d) => d.list);
      const page = before(past, fam);
      const best = toSessions(list, fam, page.fit)[0]?.best;
      if (i >= from && best && done(best, hold) <= cap) {
        const guess = page.guess(best.load), real = done(best, hold);
        tries.push({ t, guess, real, miss: real - guess, first: fresh.includes(best.variation), repeat: previous(past, best, fam) });
      }
      for (const id of fresh) {
        const own = list.filter((s) => s.variation === id && done(s, hold) <= cap);
        const top = own.sort((a, b) => b.load - a.load || done(b, hold) - done(a, hold))[0];
        if (top) firsts.push({ t, variation: id, kg: top.kg, share: page.share(top.load), real: done(top, hold) });
      }
    }
    list.forEach((s) => known.add(s.variation));
  });
  if (tries.length < 6) return null;

  const misses = tries.map((x) => Math.abs(x.miss));
  const again = tries.filter((x) => x.repeat !== null);
  return {
    tries, firsts, half: middle(misses), most: under(misses, 0.8),
    lean: middle(tries.map((x) => x.miss)),
    repeat: again.length >= 10 ? {
      sessions: again.length,
      line: again.reduce((s, x) => s + Math.abs(x.miss), 0) / again.length,
      same: again.reduce((s, x) => s + Math.abs(x.real - x.repeat), 0) / again.length,
    } : null,
  };
}
