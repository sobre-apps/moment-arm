// The next session, from where the line stands.

import { expectedHold, expectedReps, REP_CAP } from './strength.js';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const nearest = (x, step) => Math.round(x / step) * step;
const LB = 0.45359237;
/** The smallest jumps people can load, in kilos: plates, and help from a machine. */
export const steps = (unit) => (unit === 'lbs' ? { plate: 2.5 * LB, list: 5 * LB, help: 10 * LB } : { plate: 1.25, list: 2.5, help: 5 });

/**
 * Statics: work at about 60 % of what you could hold, for some 45 seconds in all,
 * on the hardest position you can hold for at least 8 seconds. If the next one up
 * is within reach for a moment, taste it first, while fresh.
 */
function holds(fam, level, fit, used) {
  const hardest = Math.max(0, ...fam.variations.filter((v) => used.has(v.id)).map((v) => v.load));
  const ladder = fam.variations
    .filter((v) => used.has(v.id) || (!v.optional && (v.load > hardest || !used.size)))
    .map((v) => ({ v, max: expectedHold(v.load, level, fit.steep) }))
    // One new position at a time, whatever the numbers allow.
    .filter((x, i, list) => !hardest || x.v.load <= hardest * 1.01 || x === list.find((y) => y.v.load > hardest * 1.01));
  let work = ladder[0];
  for (const x of ladder) if (x.max >= 8) work = x;
  const up = ladder.filter((x) => x.v.load > work.v.load * 1.03 && x.max >= 2 && x.max < 8).at(-1);
  const hold = clamp(Math.round(work.max * 0.6), 4, 15);
  const sets = clamp(Math.round((up ? 36 : 45) / hold), 3, 6);
  const blocks = [];
  if (up) blocks.push({ variation: up.v.id, sets: 3, seconds: clamp(Math.round(up.max * 0.6), 2, 5), max: up.max, rest: 150, taste: true });
  blocks.push({ variation: work.v.id, sets, seconds: hold, max: work.max, rest: hold > 9 ? 120 : 150 });
  return blocks;
}

/** The exercise each rep line is named after. */
export const MAIN = { pull: 'pull', dip: 'dip', 'push-up': 'push', hspu: 'hspu', 'one-leg': 'pistol' };

/** One to five clean reps of something new, before the work, when the line says there is at least one in there. */
function taste(fam, level, fit, used) {
  const main = fam.variations.find((v) => v.id === MAIN[fam.id]);
  const hardest = Math.max(0, ...fam.variations.filter((v) => used.has(v.id) && !v.assist).map((v) => v.load));
  const max = expectedReps(main.load, level, fit.perRep);
  if (!used.size || used.has(main.id) || used.has('weighted') || main.load <= hardest * 1.01 || max < 1) return [];
  return [{ variation: main.id, sets: 3, reps: clamp(Math.round(max * 0.6), 1, 5), max, rest: 150, taste: true }];
}

/** With plates or help: sets of 5 with two reps left, at whatever load that takes. */
function loaded(fam, level, fit, bodyKg, unit, used) {
  const step = steps(unit);
  const plain = fam.variations.find((v) => v.id === MAIN[fam.id]);
  const M = plain.load;
  const want = level / (1 + 7 / fit.perRep); // a load good for seven reps
  if (bodyKg && want > M + 2.5 / bodyKg) {
    const kg = nearest(((want - M) * bodyKg) / fam.weight, step.plate);
    return [{ variation: 'weighted', sets: 4, reps: 5, kg, max: expectedReps(M + (kg * fam.weight) / bodyKg, level, fit.perRep), rest: 180 }];
  }
  if (level >= M * (1 + 3 / fit.perRep)) {
    const max = expectedReps(M, level, fit.perRep);
    return [{ variation: plain.id, sets: 4, reps: clamp(max - 2, 2, 8), max, rest: 150 }];
  }
  const kg = bodyKg ? Math.max(step.help, nearest((M - want) * bodyKg, step.help)) : null;
  return [...taste(fam, level, fit, used), { variation: 'assisted', sets: 4, reps: 5, kg, max: kg ? expectedReps(M - kg / bodyKg, level, fit.perRep) : null, rest: 150 }];
}

/**
 * Everything else: the hardest variation you already train and can do for six, two short
 * of failure. From twenty reps on, the next one up takes its place.
 */
function reps(fam, level, fit, bodyKg, unit, used) {
  const ladder = fam.variations.filter((v) => !v.added && !v.assist).map((v) => ({ v, max: expectedReps(v.load, level, fit.perRep) })).sort((a, b) => a.v.load - b.v.load);
  const known = ladder.filter((x) => used.has(x.v.id));
  const from = known.length ? known : ladder.filter((x) => x.v.basis !== 'rule');
  let work = from.filter((x) => x.max >= 6).at(-1) || from[0];
  if (work.max > 12 && used.has('weighted') && bodyKg) return loaded(fam, level, fit, bodyKg, unit, used);
  const up = ladder.find((x) => x.v.load > work.v.load * 1.01 && x.v.basis !== 'rule' && x.max >= 6);
  if (work.max >= REP_CAP && up) work = up;
  return [...taste(fam, level, fit, used).filter((b) => b.variation !== work.v.id), { variation: work.v.id, sets: 4, reps: clamp(work.max - 2, 3, 12), max: work.max, rest: 120 }];
}

export function nextSession(fam, level, fit, bodyKg, used = new Set(), unit = 'kg') {
  if (!(level > 0)) return null;
  if (fam.kind === 'hold') return holds(fam, level, fit, used);
  if (fam.id === 'pull' || fam.id === 'dip') return loaded(fam, level, fit, bodyKg, unit, used);
  return reps(fam, level, fit, bodyKg, unit, used);
}

/** The next mark itself, as a set to try. For the day the line says it is a matter of days. */
function attempt(fam, mark, bodyKg, unit) {
  const first = { sets: 3, rest: 180, taste: true, test: true };
  if (fam.kind === 'hold') return { ...first, variation: mark.variation || 'full', ...(mark.variation ? { seconds: 2 } : { sets: 1, seconds: Number(mark.name.match(/\d+/)[0]) }) };
  const count = mark.name.match(/^(\d+) /), plates = mark.name.match(/^\+(\d+)%/);
  if (/^First/.test(mark.name)) return { ...first, variation: MAIN[fam.id], reps: 1 };
  if (count) return { ...first, variation: MAIN[fam.id], sets: 1, reps: Number(count[1]) };
  if (plates && bodyKg) return { ...first, variation: 'weighted', sets: 1, reps: 1, kg: nearest((plates[1] / 100) * bodyKg, steps(unit).plate) };
  return null;
}
/** The session, opened by an attempt at the next mark. */
export function withAttempt(plan, fam, mark, bodyKg, unit = 'kg') {
  const a = plan && attempt(fam, mark, bodyKg, unit);
  return a ? [a, ...plan.filter((b) => !b.taste)] : plan;
}

const GROUPS = { pull: ['front-lever', 'back-lever', 'pull'], push: ['planche', 'hspu', 'dip', 'push-up'] };

/** Name of a session made of these lines. */
export function sessionName(families) {
  if (families.length === 1) return `${families[0].name}, next session`;
  for (const [name, ids] of Object.entries(GROUPS)) if (families.every((f) => ids.includes(f.id))) return name === 'pull' ? 'Pull day' : 'Push day';
  return 'Calisthenics session';
}
/** Statics first, while fresh. Then the heavy work. Then the rest. */
export const inOrder = (parts) => {
  const rank = (p) => (p.fam.kind === 'hold' ? 0 : p.plan[0].kg ? 1 : 2);
  return [...parts].sort((a, b) => rank(a) - rank(b));
};

/** A session, as the body of POST /v1/routines. templateOf(fam, variation) gives Hevy's id. */
export function toRoutine(parts, templateOf, title, notes) {
  return {
    routine: {
      title, folder_id: null, notes,
      exercises: inOrder(parts).flatMap(({ fam, plan }) => plan.map((b) => ({
        exercise_template_id: templateOf(fam, b.variation), superset_id: null, rest_seconds: b.rest,
        pinned_notes: [],
        sets: Array.from({ length: b.sets }, () => ({
          type: 'normal', weight_kg: b.kg ? Math.round(b.kg * 100) / 100 : null, reps: b.reps ?? null, distance_meters: null,
          duration_seconds: b.seconds ?? null, custom_metric: null,
        })),
      }))),
    },
  };
}

/**
 * What the line says you could do today, across the ladder. A short list worth testing.
 * Holds: seconds per variation. Reps: a few loads from heavy to light.
 */
export function goodFor(fam, level, fit, bodyKg, used = new Set(), unit = 'kg') {
  if (fam.kind === 'hold') {
    return fam.variations.filter((v) => !v.optional || used.has(v.id)).map((v) => {
      const s = expectedHold(v.load, level, fit.steep);
      return { variation: v.id, seconds: s >= 30 ? 30 : Math.floor(s + 0.25), more: s >= 30 };
    });
  }
  const out = [];
  const plain = fam.variations.find((v) => v.id === MAIN[fam.id]);
  if ((fam.id === 'pull' || fam.id === 'dip') && bodyKg && level > plain.load + 5 / bodyKg) {
    const top = (level - plain.load) * bodyKg;
    for (const k of [1, 0.75, 0.5, 0.25]) {
      const kg = Math.floor((top * k) / steps(unit).list) * steps(unit).list;
      const reps = expectedReps(plain.load + kg / bodyKg, level, fit.perRep);
      if (kg > 0 && reps >= 1 && reps <= 20 && !out.some((o) => o.kg === kg)) out.push({ variation: 'weighted', kg, reps });
    }
  }
  const list = fam.id === 'pull' || fam.id === 'dip' ? [plain] : fam.variations.filter((v) => !v.added && !v.assist && v.basis !== 'rule' && (used.has(v.id) || v.id === plain.id));
  for (const v of [...list].sort((a, b) => b.load - a.load)) {
    const reps = expectedReps(v.load, level, fit.perRep);
    out.push({ variation: v.id, reps: Math.min(20, reps), more: reps > 20 });
  }
  return out;
}
