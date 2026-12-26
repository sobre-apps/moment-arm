// A made-up athlete whose real strength we know, to check what the app reads back.
import { family } from '../../public/js/catalog.js';
import { expectedHold, expectedReps } from '../../public/js/strength.js';

export const DAY = 86400000;
export const START = Date.parse('2025-10-01T17:00:00Z');
export const rng = (seed) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
export const gauss = (r) => Math.sqrt(-2 * Math.log(r() || 1e-9)) * Math.cos(2 * Math.PI * r());

export function holdAthlete({ id = 'front-lever', weeks = 60, from = 0.62, to = 1.02, perWeek = 2, steep = 1, noise = 0.03, seed = 7, truth = null, both = true }) {
  const r = rng(seed); const fam = family(id); const sets = []; const real = truth || ((w) => from + ((to - from) * w) / weeks);
  for (let d = 0; d < weeks * 7; d++) {
    if (r() > perWeek / 7) continue;
    const t = START + d * DAY; const s = real(d / 7) * (1 + noise * gauss(r));
    const ladder = fam.variations.map((v) => ({ v, max: expectedHold(v.load, s, steep) })).filter((x) => x.max >= 2 && x.v.id !== 'half' && x.v.id !== 'one');
    if (!ladder.length) continue;
    const pick = ladder.filter((x) => x.max >= 5).at(-1) || ladder.at(-1);
    // Two days out of three: the hardest one first, then the main one. The third day: the main one alone.
    const list = both && r() < 0.67 ? [ladder.at(-1), pick] : [pick];
    for (const x of new Set(list)) for (let k = 0; k < 3; k++) {
      const tired = x !== list[0] ? 0.85 : 1;
      const seconds = Math.max(1, Math.round(Math.min(x.max, 40) * tired * (1 - 0.12 * k)));
      sets.push({ t, workout: 'w' + d, family: id, variation: x.v.id, load: x.v.load, seconds, rpe: null });
    }
  }
  return { sets, real: (t) => real((t - START) / DAY / 7) };
}

export function repAthlete({ weeks = 40, from = 1.15, to = 1.5, perWeek = 2, perRep = 30, noise = 0.02, seed = 3, bodyKg = 75 }) {
  const r = rng(seed); const fam = family('pull'); const M = fam.variations.find((v) => v.id === 'pull').load; const sets = [];
  const real = (w) => from + ((to - from) * w) / weeks;
  for (let d = 0; d < weeks * 7; d++) {
    if (r() > perWeek / 7) continue;
    const s = real(d / 7) * (1 + noise * gauss(r)); const t = START + d * DAY;
    const heavyLoad = s / (1 + 4 / perRep); const kg = Math.max(0, Math.round(((heavyLoad - M) * bodyKg) / 1.25) * 1.25);
    const heavyDay = kg > 0 && r() < 0.6;
    if (heavyDay) sets.push({ t, workout: 'w' + d, family: 'pull', variation: 'weighted', load: M + kg / bodyKg, kg, reps: expectedReps(M + kg / bodyKg, s, perRep), rpe: null });
    // Long sets come after the heavy ones on heavy days, so they lose two or three reps.
    sets.push({ t, workout: 'w' + d, family: 'pull', variation: 'pull', load: M, kg: 0, reps: Math.min(20, expectedReps(M, s, perRep)) - (heavyDay ? 3 : 0), rpe: null });
  }
  return { sets: sets.filter((s) => s.reps > 0), real: (t) => real((t - START) / DAY / 7) };
}
