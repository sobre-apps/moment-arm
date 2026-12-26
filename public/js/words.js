// Every number, in the words people use at the bar.

import { variation } from './catalog.js';
import { expectedReps } from './strength.js';

const LB = 0.45359237;
export const kgText = (kg, unit = 'kg') => {
  const v = unit === 'lbs' ? kg / LB : kg;
  const r = unit === 'lbs' ? Math.round(v * 2) / 2 : Math.round(v * 4) / 4;
  return `${Number.isInteger(r) ? r : r.toFixed(r * 2 === Math.round(r * 2) ? 1 : 2)} ${unit === 'lbs' ? 'lb' : 'kg'}`;
};
export const date = (t, year = true) => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', ...(year ? { year: 'numeric' } : {}), timeZone: 'UTC' });
export const shortDate = (t) => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
export const monthYear = (t) => new Date(t).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
export const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
export const percent = (x) => `${Math.round(x * 100)}%`;

/** A set the way people say it: "straddle, 5 s", "+20 kg for 5", "12 reps". */
export function setText(s, fam, unit) {
  const v = variation(fam.id, s.variation);
  const name = v.name.toLowerCase();
  if (fam.kind === 'hold') return `${name}, ${s.seconds} s`;
  if (v.added) return s.kg > 0 ? `+${kgText(s.kg, unit)} for ${s.reps}` : `${plural(s.reps, 'rep')}`;
  if (v.assist) return `−${kgText(s.kg, unit)} for ${s.reps}`;
  const plain = ['pull', 'dip', 'push', 'hspu'].includes(v.id) && v.id === (fam.id === 'push-up' ? 'push' : fam.id);
  return plain ? plural(s.reps, 'rep') : `${name}, ${plural(s.reps, 'rep')}`;
}

/** Where a line stands, as a headline and as a short tag for the list. */
export function levelText(fam, level, fit, bodyKg, unit) {
  if (fam.kind === 'hold') return { big: percent(level), rest: `of ${fam.whole}`, tag: percent(level) };
  const plain = variation(fam.id, { pull: 'pull', dip: 'dip', 'push-up': 'push', hspu: 'hspu', 'one-leg': 'pistol' }[fam.id]);
  const noun = { pull: 'pull-up', dip: 'dip', 'push-up': 'push-up', hspu: 'handstand push-up', 'one-leg': 'pistol' }[fam.id];
  if (level < plain.load) return { big: percent(level / plain.load), rest: `of your first ${noun}`, tag: percent(level / plain.load) };
  if ((fam.id === 'pull' || fam.id === 'dip') && bodyKg) {
    const jump = unit === 'lbs' ? LB : 0.5;
    const kg = Math.round(((level - plain.load) * bodyKg) / jump) * jump;
    if (kg >= 2.5) return { big: `+${kgText(kg, unit)}`, rest: `for one ${noun}`, tag: `+${kgText(kg, unit)}` };
  }
  const n = expectedReps(plain.load, level, fit.perRep);
  if (n > 20) return { big: `${level.toFixed(2)}×`, rest: 'your weight, pressed once', tag: `${level.toFixed(2)}× you` };
  return { big: String(n), rest: n === 1 ? noun : noun + 's', tag: plural(n, 'rep') };
}

/** Names inside a sentence: "front lever", but "L-sit". */
export const inText = (name) => (/^L-/.test(name) ? name : name.charAt(0).toLowerCase() + name.slice(1));

/** What you would call the exercise: "Straddle front lever", "Pike", "L-sit". */
export function exerciseName(fam, id) {
  const v = variation(fam.id, id);
  if (fam.kind === 'hold') return fam.id === 'l-sit' && id === 'full' ? 'L-sit' : `${v.name} ${inText(fam.name)}`;
  if (id === 'weighted') return `Weighted ${inText(fam.name)}`;
  if (id === 'assisted') return `Assisted ${inText(fam.name)}`;
  if (fam.id === 'one-leg') return { squat: 'Bodyweight squat', split: 'Bulgarian split squat', pistol: 'Pistol squat', shrimp: 'Shrimp squat' }[id];
  if (fam.id === 'hspu') return { pike: 'Pike push-up', box: 'Pike push-up, feet raised', hspu: 'Handstand push-up' }[id];
  if (fam.id === 'push-up') return { incline: 'Incline push-up', knee: 'Knee push-up', push: 'Push-up', close: 'Diamond push-up', ring: 'Ring push-up', decline: 'Decline push-up', archer: 'Archer push-up', 'one-arm': 'One-arm push-up' }[id];
  if (id === 'archer') return 'Archer pull-up';
  if (id === 'one-arm') return 'One-arm pull-up';
  return v.name;
}
