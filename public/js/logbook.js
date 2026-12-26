// Turns what Hevy returns into sessions on a line.

import { FAMILIES, family, variation, recognise } from './catalog.js';
import { holdStrength, repStrength, effectiveReps, holdShare, HOLD_CAP, REP_CAP } from './strength.js';

export const DAY = 86400000;

/** Body weight on a date: the last weigh-in before it, or the first one after. */
export function weightAt(weights, t, fallback = null) {
  let before = null, after = null;
  for (const w of weights) {
    if (!(w.kg > 0)) continue;
    if (w.t <= t) { if (!before || w.t > before.t) before = w; }
    else if (!after || w.t < after.t) after = w;
  }
  return (before || after)?.kg ?? fallback;
}

/** Load of one set, in shares of the whole: the full lever, or body weight. */
export function loadOf(fam, v, weightKg, bodyKg) {
  if (fam.kind === 'hold') return v.load;
  if (v.assist) return bodyKg ? v.load - (weightKg || 0) / bodyKg : null;
  if (v.added) return bodyKg ? v.load + ((weightKg || 0) * fam.weight) / bodyKg : null;
  return v.load;
}

/**
 * @param templates [{id, title, type, is_custom}]
 * @param history   {templateId: entries from /v1/exercise_history}
 * @param weights   [{t, kg}]
 * @param overrides {templateId: 'family/variation' | 'off'} the athlete's own corrections
 */
export function readLog({ templates, history, weights = [], bodyKg = null, overrides = {} }) {
  const lines = new Map(FAMILIES.map((f) => [f.id, []]));
  const aside = [];
  const placed = [];
  let guessedWeight = false;

  for (const tpl of templates) {
    const entries = history[tpl.id];
    if (!entries || !entries.length) continue;
    let where = recognise(tpl.title, tpl.type);
    const own = overrides[tpl.id];
    if (own === 'off') where = { off: 'you took it off' };
    else if (own) { const [f, v] = own.split('/'); where = { family: f, variation: v }; }
    if (!where) continue;
    // In French a plank is called "planche". Nobody holds the other kind for a minute.
    if (!own && where.family === 'planche' && where.variation === 'full' && Math.max(...entries.map((e) => e.duration_seconds || 0)) > 35) {
      where = { off: 'holds this long look like planks' };
    }
    if (where.off) { aside.push({ id: tpl.id, title: tpl.title, reason: where.off, sets: entries.length }); continue; }

    const fam = family(where.family);
    const v = variation(where.family, where.variation);
    let used = 0;
    for (const e of entries) {
      if (e.set_type === 'warmup') continue;
      const t = Date.parse(e.workout_start_time);
      if (!Number.isFinite(t)) continue;
      const known = weightAt(weights, t, null);
      const kg = known ?? bodyKg;
      if ((v.added || v.assist) && known === null) guessedWeight = true;
      const load = loadOf(fam, v, e.weight_kg, kg);
      if (!(load > 0)) continue;
      const set = {
        t, workout: e.workout_id, family: fam.id, variation: v.id, title: tpl.title, template: tpl.id,
        load, kg: e.weight_kg || 0, bodyKg: kg, rpe: e.rpe ?? null,
      };
      if (fam.kind === 'hold') {
        // Some people log seconds in the reps box. A static has no reps, so read them as seconds.
        set.seconds = e.duration_seconds || e.reps || 0;
        if (!(set.seconds > 0)) continue;
      } else {
        set.reps = e.reps || 0;
        if (!(set.reps > 0)) continue;
      }
      lines.get(fam.id).push(set);
      used++;
    }
    placed.push({ id: tpl.id, title: tpl.title, type: tpl.type, custom: !!tpl.is_custom, family: fam.id, variation: v.id, sets: used, corrected: !!own });
  }
  for (const sets of lines.values()) sets.sort((a, b) => a.t - b.t);
  return { lines, placed, aside, guessedWeight };
}

/** Strength shown by a set, given how this athlete's ladder and rep rule behave. */
export function strengthOf(set, fam, fit) {
  return fam.kind === 'hold'
    ? holdStrength(set.load, set.seconds, fit.steep)
    : repStrength(set.load, effectiveReps(set.reps, set.rpe), fit.perRep);
}

/** One entry per workout: the best set on the line, and how much work was done. */
export function sessions(sets, fam, fit) {
  const byWorkout = new Map();
  for (const s of sets) {
    const key = s.workout || new Date(s.t).toISOString().slice(0, 10);
    if (!byWorkout.has(key)) byWorkout.set(key, []);
    byWorkout.get(key).push(s);
  }
  const out = [];
  for (const list of byWorkout.values()) {
    // For reps, trust the heavy sets: light back-off sets done tired say little.
    const top = Math.max(...list.map((s) => s.load));
    const pool = fam.kind === 'hold' ? list : list.filter((s) => s.load >= top * 0.9);
    let best = null, value = -1;
    for (const s of pool) { const v = strengthOf(s, fam, fit); if (v !== null && v > value) { value = v; best = s; } }
    if (!best) continue;
    out.push({
      t: Math.min(...list.map((s) => s.t)), best, value, sets: list.length,
      work: list.reduce((sum, s) => sum + (fam.kind === 'hold' ? s.seconds : s.reps), 0),
      capped: fam.kind === 'hold' ? best.seconds > HOLD_CAP : best.reps > REP_CAP,
    });
  }
  return out.sort((a, b) => a.t - b.t);
}

// ------------------------------------------------------- fitting the athlete

const weightedMedian = (list) => {
  const s = [...list].sort((a, b) => a.x - b.x);
  const half = s.reduce((sum, e) => sum + e.w, 0) / 2;
  let sum = 0;
  for (const e of s) { sum += e.w; if (sum >= half) return e.x; }
  return null;
};

// Two sets can only be compared if the athlete was the same that week.
const NEAR = 7 * DAY;
// What is left of a hold when a harder lever was trained just before.
const TIRED = 0.88;

/** Best set per workout and per key, oldest first. */
function bests(sets, key, value) {
  const m = new Map();
  for (const s of sets) {
    const k = s.workout + '|' + key(s);
    if (!m.has(k) || value(m.get(k)) < value(s)) m.set(k, s);
  }
  return [...m.values()].sort((a, b) => a.t - b.t);
}

/**
 * Only fresh sets tell the truth: a tuck held after ten minutes of straddles is a tired
 * tuck. So the easier set must come from a workout where it was the hardest thing done.
 */
function fresh(all, tolerance) {
  const top = new Map();
  for (const s of all) top.set(s.workout, Math.max(top.get(s.workout) || 0, s.load));
  return all.filter((s) => top.get(s.workout) <= s.load * tolerance);
}

/** Every pair (easier and fresh, harder) trained within a week of each other. */
function switches(harder, easier, ratio) {
  const pairs = [];
  let from = 0; // both lists run from the oldest to the newest
  for (const b of harder) {
    while (from < easier.length && easier[from].t < b.t - NEAR) from++;
    for (let i = from; i < easier.length && easier[i].t <= b.t + NEAR; i++) if (b.load > easier[i].load * ratio) pairs.push([easier[i], b]);
  }
  return pairs;
}

/**
 * Physics says how much heavier each lever is. Bodies disagree a little. Each time
 * two variations were trained in the same days, the logbook says how much longer one
 * can be held than the other, and that corrects the ladder. Starts at 1 (plain
 * physics) and moves only as far as the evidence goes.
 */
export function fitLadder(sets) {
  const all = bests(sets, (s) => s.variation, (s) => s.seconds);
  const seen = [];
  const compare = (a, b, fatigue, w) => {
    const gap = Math.log(b.load / a.load);
    const k = Math.log(holdShare(b.seconds) / holdShare(a.seconds / fatigue)) / gap;
    if (Number.isFinite(k)) seen.push({ x: Math.min(3, Math.max(0, k)), w: gap * w });
  };
  // Same workout: same form of the day, but the easier hold came second and lost some seconds.
  const together = new Map();
  for (const s of all) { if (!together.has(s.workout)) together.set(s.workout, []); together.get(s.workout).push(s); }
  for (const list of together.values()) for (const b of list) for (const a of list) {
    if (b.load > a.load * 1.04 && a.seconds >= 5) compare(a, b, TIRED, 1);
  }
  // Different days: only solid holds, or good days would be compared with ordinary ones.
  for (const [a, b] of switches(all.filter((s) => s.seconds >= 5), fresh(all, 1.03).filter((s) => s.seconds >= 5), 1.04)) {
    if (a.workout !== b.workout) compare(a, b, 1, 0.25);
  }
  if (!seen.length) return { steep: 1, perRep: 30, evidence: 0 };
  const total = seen.reduce((s, e) => s + e.w, 0);
  const trust = total / (total + 0.8);
  const steep = 1 - trust + weightedMedian(seen) * trust;
  return { steep: Math.min(2, Math.max(0.6, steep)), perRep: 30, evidence: seen.length };
}

/**
 * Same idea for reps: a heavy set and a long set in the same days say what one more
 * rep is worth to you. Starts at the usual 1/30 of the load per rep.
 */
export function fitReps(sets) {
  const usable = sets.map((s) => ({ ...s, r: effectiveReps(s.reps, s.rpe) }));
  const worth = (s) => s.load * (1 + s.r / 30);
  const heavy = bests(usable.filter((s) => s.r <= 6), () => 'heavy', worth);
  const long = bests(fresh(usable, 1.03).filter((s) => s.r >= 9 && s.r <= REP_CAP), () => 'long', worth);
  const seen = [];
  for (const [l, h] of switches(heavy, long, 1.06)) {
    // h.load (1 + h.r / c) = l.load (1 + l.r / c)
    const c = (l.load * l.r - h.load * h.r) / (h.load - l.load);
    if (c > 0 && Number.isFinite(c)) seen.push({ x: Math.min(60, Math.max(15, c)), w: 1 });
  }
  if (!seen.length) return { steep: 1, perRep: 30, evidence: 0 };
  const trust = seen.length / (seen.length + 3);
  return { steep: 1, perRep: Math.min(40, Math.max(22, 30 * (1 - trust) + weightedMedian(seen) * trust)), evidence: seen.length };
}

export const fit = (sets, fam) => (fam.kind === 'hold' ? fitLadder(sets) : fitReps(sets));
