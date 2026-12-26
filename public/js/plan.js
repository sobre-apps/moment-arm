// The next session, from where the line stands.

import { expectedHold, expectedReps } from './strength.js';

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
    .map((v) => ({ v, max: expectedHold(v.load, level, fit.steep) }));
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

/** Pull-ups, dips: sets of 5 or 6 with two reps left, at whatever load that takes. */
function loaded(fam, level, fit, bodyKg, unit) {
  const step = steps(unit);
  const plain = fam.variations.find((v) => v.id === (fam.id === 'pull' ? 'pull' : fam.id));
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
  return [{ variation: 'assisted', sets: 4, reps: 5, kg, max: kg ? expectedReps(M - kg / bodyKg, level, fit.perRep) : null, rest: 150 }];
}

/** Everything else: the hardest variation you can do for six, two short of failure. */
function reps(fam, level, fit) {
  const plain = fam.variations.filter((v) => !v.added && !v.assist && v.basis !== 'rule');
  let work = { v: plain[0], max: expectedReps(plain[0].load, level, fit.perRep) };
  for (const v of plain) {
    const max = expectedReps(v.load, level, fit.perRep);
    if (max >= 6 && v.load >= work.v.load && !(v.load === work.v.load && work.max >= 6)) work = { v, max };
  }
  return [{ variation: work.v.id, sets: 4, reps: clamp(work.max - 2, 3, 12), max: work.max, rest: 120 }];
}

export function nextSession(fam, level, fit, bodyKg, used = new Set(), unit = 'kg') {
  if (!(level > 0)) return null;
  if (fam.kind === 'hold') return holds(fam, level, fit, used);
  if (fam.id === 'pull' || fam.id === 'dip') return loaded(fam, level, fit, bodyKg, unit);
  return reps(fam, level, fit);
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
  const plain = fam.variations.find((v) => v.id === { pull: 'pull', dip: 'dip', 'push-up': 'push', hspu: 'hspu', 'one-leg': 'pistol' }[fam.id]);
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
