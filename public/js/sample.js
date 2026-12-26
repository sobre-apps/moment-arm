// A made-up athlete, in exactly the shape the Hevy API returns, so the page shown
// before you connect runs the same code as your own log.

import { family, variation } from './catalog.js';
import { expectedHold, expectedReps } from './strength.js';
import { DAY } from './logbook.js';

const TEMPLATES = [
  ['s-fl-1', 'Tuck front lever', 'duration', true, 'front-lever', 'tuck'],
  ['s-fl-2', 'Adv tuck FL', 'duration', true, 'front-lever', 'adv'],
  ['s-fl-3', 'Straddle front lever', 'duration', true, 'front-lever', 'straddle'],
  ['s-pl-1', 'Tuck planche', 'duration', true, 'planche', 'tuck'],
  ['s-pl-2', 'Adv tuck planche', 'duration', true, 'planche', 'adv'],
  ['s-ls-1', 'Tuck L-sit', 'duration', true, 'l-sit', 'tuck'],
  ['s-ls-2', 'L-Sit Hold', 'duration', false, 'l-sit', 'full'],
  ['1B2B1E7C', 'Pull Up', 'reps_only', false, 'pull', 'pull'],
  ['s-pu-w', 'Pull Up (Weighted)', 'bodyweight_weighted', false, 'pull', 'weighted'],
  ['6FCD7755', 'Chest Dip', 'reps_only', false, 'dip', 'dip'],
  ['s-di-w', 'Chest Dip (Weighted)', 'bodyweight_weighted', false, 'dip', 'weighted'],
  ['392887AA', 'Push Up', 'reps_only', false, 'push-up', 'push'],
  ['C43825EA', 'Decline Push Up', 'reps_only', false, 'push-up', 'decline'],
  ['0EFE8162', 'Pike Pushup', 'reps_only', false, 'hspu', 'pike'],
  ['s-hs-0', 'Elevated pike push-up', 'reps_only', true, 'hspu', 'box'],
  ['s-hs-1', 'Handstand Push Up', 'reps_only', false, 'hspu', 'hspu'],
  ['s-mu', 'Muscle Up', 'reps_only', false, null, null],
  ['s-band', 'Pull Up (Band)', 'reps_only', false, null, null],
  ['s-flr', 'Front Lever Raise', 'reps_only', false, null, null],
];

// Strength over the months, as [week, value] corners, and sessions per week.
const STORY = {
  'front-lever': { curve: [[0, 0.655], [14, 0.70], [26, 0.80], [40, 0.875], [58, 0.955]], pace: [[0, 1.6], [14, 2.6], [40, 2.2]], seed: 11 },
  planche: { curve: [[0, 0.62], [10, 0.66], [30, 0.80], [40, 0.815], [58, 0.82]], pace: [[0, 2], [10, 2.9], [34, 1.2]], seed: 5 },
  'l-sit': { curve: [[8, 0.80], [30, 0.98], [58, 1.12]], pace: [[8, 1.5]], seed: 23 },
  pull: { curve: [[0, 1.17], [20, 1.30], [58, 1.50]], pace: [[0, 1.8]], seed: 41 },
  dip: { curve: [[0, 1.28], [30, 1.48], [58, 1.66]], pace: [[0, 1.5]], seed: 57 },
  'push-up': { curve: [[0, 0.86], [58, 1.12]], pace: [[0, 0.9]], seed: 71 },
  hspu: { curve: [[16, 0.60], [40, 0.92], [58, 1.12]], pace: [[16, 1.1]], seed: 83 },
};
const WEEKS = 58;

const along = (corners, w, step) => {
  if (w <= corners[0][0]) return corners[0][1];
  for (let i = 1; i < corners.length; i++) {
    const [a, va] = corners[i - 1], [b, vb] = corners[i];
    if (w < b) return step ? va : va + ((vb - va) * (w - a)) / (b - a);
  }
  return corners.at(-1)[1];
};
const rng = (seed) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const gauss = (r) => Math.sqrt(-2 * Math.log(r() || 1e-9)) * Math.cos(2 * Math.PI * r());

export function sample(now = Date.now()) {
  const today = Math.floor(now / DAY) * DAY;
  const start = today - WEEKS * 7 * DAY + 17.5 * 3600000;
  const history = Object.fromEntries(TEMPLATES.map((t) => [t[0], []]));
  const idOf = (f, v) => TEMPLATES.find((t) => t[4] === f && t[5] === v)?.[0];
  const kgAt = (w) => 71.5 + 2.6 * (w / WEEKS) + 0.4 * Math.sin(w / 3);
  const put = (id, day, o) => history[id].push({
    workout_id: 'sample-' + day, workout_title: 'Training', workout_start_time: new Date(start + day * DAY).toISOString(),
    workout_end_time: new Date(start + day * DAY + 4500000).toISOString(), exercise_template_id: id,
    weight_kg: null, reps: null, distance_meters: null, duration_seconds: null, rpe: null, custom_metric: null, set_type: 'normal', ...o,
  });

  for (const [id, s] of Object.entries(STORY)) {
    const r = rng(s.seed); const fam = family(id); let due = s.curve[0][0] * 7 + 1;
    while (due < WEEKS * 7) {
      const day = Math.floor(due), w = due / 7;
      due += (7 / along(s.pace, w, true)) * (0.7 + 0.6 * r());
      const strong = along(s.curve, w) * (1 + 0.022 * gauss(r));
      if (fam.kind === 'hold') {
        const can = fam.variations.filter((v) => idOf(id, v.id)).map((v) => ({ v, max: expectedHold(v.load, strong) })).filter((x) => x.max >= 2);
        if (!can.length) continue;
        const hard = can.at(-1), main = can.filter((x) => x.max >= 6).at(-1) || hard;
        for (const x of new Set([hard, main])) for (let k = 0; k < (x === main ? 4 : 2); k++) {
          const tired = x !== hard ? 0.88 : 1; // the easier hold comes second
          put(idOf(id, x.v.id), day, { duration_seconds: Math.max(2, Math.round(Math.min(x.max, 34) * tired * (1 - 0.13 * k))) });
        }
      } else {
        const kg = kgAt(w);
        if (idOf(id, 'weighted')) {
          const M = variation(id, id).load;
          const plates = Math.floor((((strong / (1 + 5 / 30)) - M) * kg) / 1.25) * 1.25;
          if (plates >= 5) for (let k = 0; k < 3; k++) put(idOf(id, 'weighted'), day, { weight_kg: plates, reps: Math.max(1, expectedReps(M + plates / kg, strong) - k) });
          const n = Math.min(20, expectedReps(M, strong));
          for (let k = 0; k < 2; k++) if (n - k > 0) put(idOf(id, id), day, { reps: Math.max(1, n - (plates >= 5 ? 2 : 0) - k) });
        } else {
          const can = fam.variations.filter((v) => idOf(id, v.id)).map((v) => ({ v, n: expectedReps(v.load, strong) })).filter((x) => x.n >= 1);
          const x = can.filter((c) => c.n >= 3).at(-1) || can[0];
          if (x) for (let k = 0; k < 3; k++) put(idOf(id, x.v.id), day, { reps: Math.max(1, Math.min(24, x.n) - k) });
        }
      }
    }
  }
  const r = rng(99);
  for (let day = 230; day < WEEKS * 7; day += 9 + Math.floor(r() * 6)) for (let k = 0; k < 3; k++) put('s-mu', day, { reps: 1 + Math.floor((day - 230) / 70) });
  for (let day = 5; day < 90; day += 11) for (let k = 0; k < 3; k++) put('s-band', day, { reps: 8 });
  for (let day = 120; day < WEEKS * 7; day += 16) for (let k = 0; k < 3; k++) put('s-flr', day, { reps: 5 });

  const weights = [];
  for (let w = 0; w < WEEKS; w += 2) weights.push({ date: new Date(start + w * 7 * DAY).toISOString().slice(0, 10), weight_kg: Math.round(kgAt(w) * 10) / 10 });
  return {
    sample: true,
    user: { username: 'sample', name: 'Sample athlete', weight_unit: 'kg' },
    templates: TEMPLATES.map(([id, title, type, is_custom]) => ({ id, title, type, is_custom })),
    history, weights,
  };
}
