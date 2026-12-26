// From a set in a logbook to one number that survives a change of variation.
//
// Holds: a hold of t seconds uses a known share of your maximum (Rohmert's
// endurance curve). Divide the load of the position by that share and you get
// the heaviest lever you could hold for a moment, in % of the full lever.
//
// Reps: the usual rep-max rule (Epley) on the kilos that really move,
// divided by body weight.

/** Longest hold that still tells us about strength rather than endurance. */
export const HOLD_CAP = 30;
/** Most reps that still tell us about strength. */
export const REP_CAP = 20;

/** Rohmert's curve, in seconds, valid from 40 to 100 % of maximum. */
export function rohmertSeconds(share) {
  const f = share;
  return 60 * (-1.5 + 2.1 / f - 0.6 / (f * f) + 0.1 / (f * f * f));
}

// Rohmert gives 6 s at 100 %. Nobody holds a true maximum for 6 s, and a clean
// 2 s is what counts as "having" a static, so the curve is moved 4 s to the left.
const SHIFT = 4;

/** Seconds you can hold a position that takes this share of your maximum. */
export function holdSeconds(share) {
  if (share > 1) return 0;
  return rohmertSeconds(Math.max(share, 0.4)) - SHIFT;
}

/** Share of your maximum that a hold of t seconds, taken close to failure, uses. */
export function holdShare(seconds) {
  const t = Math.min(Math.max(seconds, 0), HOLD_CAP);
  if (t <= 2) return 1;
  let lo = 0.4, hi = 1;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (holdSeconds(mid) > t) lo = mid; else hi = mid;
  }
  return (lo + hi) / 2;
}

/**
 * What a hold is worth, in shares of the full position (1 = a clean 2 s hold of it).
 * steep: how much steeper than plain physics this athlete's ladder is (1 = physics).
 */
export function holdStrength(load, seconds, steep = 1) {
  if (!(seconds > 0) || !(load > 0)) return null;
  return Math.pow(load, steep) / holdShare(seconds);
}

/** Longest hold to expect in a position, given a strength. */
export function expectedHold(load, strength, steep = 1) {
  const share = Math.pow(load, steep) / strength;
  if (share > 1) return 0;
  return Math.min(60, Math.max(0, holdSeconds(share)));
}

/** How many times one rep a set of r is worth. perRep: 30 is the usual rule. */
export function repFactor(reps, perRep = 30) {
  const r = Math.min(Math.max(reps, 0), REP_CAP);
  if (r <= 0) return 0;
  return r <= 1 ? 1 : 1 + r / perRep;
}

/** Best single, in multiples of body weight. */
export function repStrength(load, reps, perRep = 30) {
  if (!(reps > 0) || !(load > 0)) return null;
  return load * repFactor(reps, perRep);
}

/** Reps to expect at a load, given a best single (both in body weights). */
export function expectedReps(load, strength, perRep = 30) {
  if (strength < load) return 0;
  return Math.max(1, Math.floor((strength / load - 1) * perRep + 1e-6));
}

/** Reps left in the tank count as reps you had: RPE 8 is two in reserve. */
export function effectiveReps(reps, rpe) {
  return typeof rpe === 'number' && rpe >= 6 && rpe <= 10 ? reps + (10 - rpe) : reps;
}
