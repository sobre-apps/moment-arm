// What the app knows about calisthenics: the lines it draws, the variations on
// each line with what they load, and how to recognise them in a logbook where
// everybody names things their own way.

import { leverShare, legsShare, movedShare, oneLegShare, twoLegShare, pikeShare } from './body.js';

const STRAIGHT = { hip: 0, knee: 0 };
const TUCK = { hip: 125, knee: 135 };
const FLAT_TUCK = { hip: 90, knee: 100 };
const LEVER_POSES = {
  tuck: { legs: [TUCK] },
  adv: { legs: [FLAT_TUCK] },
  one: { legs: [FLAT_TUCK, STRAIGHT] },
  straddle: { legs: [{ hip: 0, knee: 0, spread: 50 }] },
  half: { legs: [{ hip: 0, knee: 90 }] },
  full: { legs: [STRAIGHT] },
};
const LEVER_NAMES = { tuck: 'Tuck', adv: 'Advanced tuck', one: 'One leg', straddle: 'Straddle', half: 'Half lay', full: 'Full' };

// Not everybody goes through these two: they are only suggested to people who log them.
const SIDE_STEPS = ['one', 'half'];
const lever = (ids) => ids.map((id) => ({
  id, name: LEVER_NAMES[id], pose: LEVER_POSES[id], load: leverShare(LEVER_POSES[id]), basis: 'physics',
  optional: SIDE_STEPS.includes(id),
}));

const M = movedShare();

/**
 * basis says where a load comes from:
 *  physics   computed from the body model
 *  measured  read on a force plate in a published study
 *  rule      a coach's rule of thumb, drawn dotted on the chart
 */
export const FAMILIES = [
  {
    id: 'front-lever', name: 'Front lever', kind: 'hold', figure: 'hang',
    whole: 'a full front lever', variations: lever(['tuck', 'adv', 'one', 'straddle', 'half', 'full']),
  },
  {
    id: 'planche', name: 'Planche', kind: 'hold', figure: 'press',
    whole: 'a full planche', variations: lever(['tuck', 'adv', 'straddle', 'half', 'full']),
  },
  {
    id: 'back-lever', name: 'Back lever', kind: 'hold', figure: 'skin',
    whole: 'a full back lever', variations: lever(['tuck', 'adv', 'one', 'straddle', 'half', 'full']),
  },
  {
    id: 'l-sit', name: 'L-sit', kind: 'hold', figure: 'sit', whole: 'a full L-sit',
    variations: [
      { id: 'tuck', name: 'Tuck', load: legsShare({ legs: [{ hip: 0, knee: 90 }] }), basis: 'physics', pose: { legs: [{ hip: 0, knee: 90 }] } },
      { id: 'one', name: 'One leg', load: legsShare({ legs: [{ hip: 0, knee: 90 }, STRAIGHT] }), basis: 'physics', optional: true, pose: { legs: [{ hip: 0, knee: 90 }, STRAIGHT] } },
      { id: 'full', name: 'Full', load: 1, basis: 'physics', pose: { legs: [STRAIGHT] } },
    ],
  },
  {
    id: 'pull', name: 'Pull-up', kind: 'reps', figure: 'pull', weight: 1,
    variations: [
      { id: 'assisted', name: 'Assisted', load: M, assist: true, basis: 'physics' },
      { id: 'pull', name: 'Pull-up', load: M, basis: 'physics' },
      { id: 'chin', name: 'Chin-up', load: M, basis: 'physics' },
      { id: 'weighted', name: 'Weighted', load: M, added: true, basis: 'physics' },
      { id: 'archer', name: 'Archer', load: 1.3, basis: 'rule' },
      { id: 'one-arm', name: 'One arm', load: 1.65, basis: 'rule' },
    ],
    marks: [
      { at: M, name: 'First pull-up' },
      { at: M * (1 + 10 / 30), name: '10 pull-ups' },
      { at: M + 0.5, name: '+50% of your weight' },
      { at: 1.65, name: 'One-arm pull-up', basis: 'rule' },
    ],
  },
  {
    id: 'dip', name: 'Dip', kind: 'reps', figure: 'dip', weight: 1,
    variations: [
      { id: 'assisted', name: 'Assisted', load: M, assist: true, basis: 'physics' },
      { id: 'dip', name: 'Dip', load: M, basis: 'physics' },
      { id: 'ring', name: 'Ring dip', load: M, basis: 'physics' },
      { id: 'weighted', name: 'Weighted', load: M, added: true, basis: 'physics' },
    ],
    marks: [
      { at: M, name: 'First dip' },
      { at: M * (1 + 10 / 30), name: '10 dips' },
      { at: M + 0.5, name: '+50% of your weight' },
      { at: M + 1, name: '+100% of your weight' },
    ],
  },
  {
    id: 'push-up', name: 'Push-up', kind: 'reps', figure: 'pushup', weight: 0.8,
    variations: [
      { id: 'incline', name: 'Hands raised', load: 0.48, basis: 'measured' },
      { id: 'knee', name: 'On the knees', load: 0.49, basis: 'measured' },
      { id: 'push', name: 'Push-up', load: 0.64, basis: 'measured' },
      { id: 'close', name: 'Diamond', load: 0.64, basis: 'measured' },
      { id: 'ring', name: 'On rings', load: 0.64, basis: 'measured' },
      { id: 'decline', name: 'Feet raised', load: 0.72, basis: 'measured' },
      { id: 'weighted', name: 'Weighted', load: 0.64, added: true, basis: 'measured' },
      { id: 'archer', name: 'Archer', load: 0.96, basis: 'rule' },
      { id: 'one-arm', name: 'One arm', load: 1.2, basis: 'rule' },
    ],
    marks: [
      { at: 0.64, name: 'First push-up' },
      { at: 0.64 * (1 + 20 / 30), name: '20 push-ups' },
      { at: 1.2, name: 'One-arm push-up', basis: 'rule' },
    ],
  },
  {
    id: 'hspu', name: 'Handstand push-up', kind: 'reps', figure: 'handstand', weight: 1,
    variations: [
      { id: 'pike', name: 'Pike', load: pikeShare({ lean: 35 }), basis: 'physics' },
      { id: 'box', name: 'Pike, feet raised', load: pikeShare({ lean: 10, box: 0.35 }), basis: 'physics' },
      { id: 'hspu', name: 'Handstand push-up', load: M, basis: 'physics' },
      { id: 'weighted', name: 'Weighted', load: M, added: true, basis: 'physics' },
    ],
    marks: [
      { at: M, name: 'First handstand push-up' },
      { at: M * (1 + 10 / 30), name: '10 handstand push-ups' },
    ],
  },
  {
    id: 'one-leg', name: 'Single-leg squat', kind: 'reps', figure: 'pistol', weight: 1,
    variations: [
      { id: 'squat', name: 'Two legs', load: twoLegShare(), basis: 'physics' },
      { id: 'split', name: 'Bulgarian', load: 0.7, basis: 'rule' },
      { id: 'pistol', name: 'Pistol', load: oneLegShare(), basis: 'physics' },
      { id: 'shrimp', name: 'Shrimp', load: oneLegShare(), basis: 'physics' },
    ],
    marks: [
      { at: oneLegShare(), name: 'First pistol' },
      { at: oneLegShare() * (1 + 10 / 30), name: '10 pistols' },
    ],
  },
];

export const family = (id) => FAMILIES.find((f) => f.id === id);
export const variation = (familyId, id) => family(familyId)?.variations.find((v) => v.id === id);

// ---------------------------------------------------------------- recognition

const REWRITES = [
  [/\b(adv|advanced|advance)\b/g, 'advanced'],
  [/\bfl\b/g, 'front lever'], [/\bbl\b/g, 'back lever'], [/\bpl\b/g, 'planche'],
  [/\bpppu\b/g, 'pseudo planche push up'], [/\bhspu\b/g, 'handstand push up'],
  [/\boap\b/g, 'one arm pull up'], [/\boac\b/g, 'one arm chin up'], [/\bmu\b/g, 'muscle up'],
  [/\b(pull ?ups?|pullups?|tractions?|dominadas?|klimmzuge?|trazion[ei]|barra fixa)\b/g, 'pull up'],
  [/\b(chin ?ups?|chinups?)\b/g, 'chin up'],
  [/\b(push ?ups?|pushups?|press ?ups?|pompes?|flexiones?|flexao|flexoes|piegament[oi]|liegestutze?n?)\b/g, 'push up'],
  [/\b(muscle ?ups?)\b/g, 'muscle up'],
  [/\b(dips|fondos|paralelas|mergulhos?)\b/g, 'dip'],
  [/\b(l ?sits?|lsits?)\b/g, 'l sit'],
  [/\b(single|1) ?(leg|arm)\b/g, 'one $2'], [/\bone leg(ged)?\b/g, 'one leg'], [/\bone arm(ed)?\b/g, 'one arm'],
  [/\b(holds|hold)\b/g, 'hold'],
  [/\b(tucked|groupee?)\b/g, 'tuck'], [/\b(straddled|ecartee?)\b/g, 'straddle'],
  [/\bhalf ?lay\b/g, 'half lay'], [/\bfull ?lay\b/g, 'full'],
  [/\b(assist(ed|ee?)?|counterweight(ed)?)\b/g, 'assisted'],
  [/\b(weighted|leste(e|es)?|lastrad(a|as|o|os))\b/g, 'weighted'],
];

export function normalise(title) {
  let t = String(title).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9+]+/g, ' ').trim();
  for (const [from, to] of REWRITES) t = t.replace(from, to);
  return t.replace(/\s+/g, ' ').trim();
}

const leverVariation = (t) => {
  if (/half lay|half/.test(t)) return 'half';
  if (/one leg/.test(t)) return 'one';
  if (/straddle/.test(t)) return 'straddle';
  if (/advanced|flat tuck|open tuck/.test(t)) return 'adv';
  if (/tuck/.test(t)) return 'tuck';
  return 'full';
};

const off = (reason) => ({ off: reason });
const BAND = 'the band helps by an unknown amount';

/**
 * Which line does this exercise belong to?
 * Returns { family, variation } when it can be placed, { off: reason } when it
 * is calisthenics but cannot honestly be put on a line, null when it is not ours.
 */
export function recognise(title, type = '') {
  const t = normalise(title);
  const has = (re) => re.test(t);
  const band = has(/\bbands?\b|\belastique\b|\bbanded\b/);
  const slow = has(/\b(negatives?|eccentrics?|lowering)\b/);
  const timed = /duration/.test(type);
  // Listed as bodyweight_weighted, created as bodyweight_reps: both may carry plates.
  const plates = /^(bodyweight_weighted|bodyweight_reps|weight_reps)$/.test(type);

  for (const [re, id] of [[/front lever/, 'front-lever'], [/back lever/, 'back-lever']]) {
    if (!has(re)) continue;
    if (band) return off(BAND);
    if (slow) return off('negatives are not holds');
    if (has(/\b(raises?|pulls?|pull up|rows?|press|swings?|touch|kicks?|ice cream|pulses?)\b/)) return off('moving lever work, not a hold');
    return { family: id, variation: leverVariation(t) };
  }
  if (has(/planche/)) {
    if (has(/pseudo/)) return off('the lean is not in the logbook');
    if (has(/elbow/)) return off('elbows carry the body');
    if (band) return off(BAND);
    if (has(/\b(push up|press|raises?|swings?|negatives?|eccentrics?)\b/)) return off('moving planche work, not a hold');
    if (has(/\blean/)) return off('the lean is not in the logbook');
    return { family: 'planche', variation: leverVariation(t) === 'one' ? 'half' : leverVariation(t) };
  }
  if (has(/muscle up/)) return off('a muscle-up is speed as much as strength');
  if (has(/\bl sit\b/) && !has(/pull up|chin up|climb|press|handstand/)) {
    return { family: 'l-sit', variation: has(/tuck/) ? 'tuck' : has(/one leg/) ? 'one' : 'full' };
  }
  if (has(/pull up|chin up/)) {
    if (timed || has(/\b(hold|hang|flexed arm)\b/)) return off('a hold at the bar, not reps');
    if (band) return off(BAND);
    if (slow) return off('negatives are easier than reps');
    if (has(/\b(kipping|butterfly|jumping)\b/)) return off('momentum does part of the work');
    if (has(/\b(scap|scapular|scapula|australian|australiennes?|machine|sternum)\b/)) return off('not a full pull-up');
    if (has(/one arm/)) return has(/assisted/) ? off('help for the second arm is unknown') : { family: 'pull', variation: 'one-arm' };
    if (has(/archer|typewriter/)) return { family: 'pull', variation: 'archer' };
    if (has(/assisted/) || /assisted/.test(type)) return { family: 'pull', variation: 'assisted' };
    if (has(/weighted|\+/) || plates) return { family: 'pull', variation: 'weighted' };
    return { family: 'pull', variation: has(/chin up/) ? 'chin' : 'pull' };
  }
  if (has(/\bdip\b/)) {
    if (has(/\b(bench|floor|chair|korean|russian|machine|seated)\b/)) return off('not a parallel-bar dip');
    if (timed) return off('a hold, not reps');
    if (band) return off(BAND);
    if (slow) return off('negatives are easier than reps');
    if (has(/assisted/) || /assisted/.test(type)) return { family: 'dip', variation: 'assisted' };
    if (has(/weighted|\+/) || plates) return { family: 'dip', variation: 'weighted' };
    return { family: 'dip', variation: has(/\brings?\b/) ? 'ring' : 'dip' };
  }
  if (has(/handstand push up|pike push up|pike press|\bpike\b.*push/)) {
    if (slow) return off('negatives are easier than reps');
    if (has(/pike/)) return { family: 'hspu', variation: has(/elevated|raised|feet|box|bench|decline/) ? 'box' : 'pike' };
    return { family: 'hspu', variation: has(/weighted/) || plates ? 'weighted' : 'hspu' };
  }
  if (has(/push up/)) {
    if (timed || has(/\b(plank|hold|renegade|burpee|scap|scapular)\b/)) return off('not a full push-up');
    if (band) return off(BAND);
    if (has(/\b(clap|clapping|plyo|plyometric|explosive)\b/)) return off('speed work');
    if (has(/one arm/)) return { family: 'push-up', variation: 'one-arm' };
    if (has(/archer|typewriter/)) return { family: 'push-up', variation: 'archer' };
    if (has(/\b(knees?|kneeling|genoux)\b/)) return { family: 'push-up', variation: 'knee' };
    if (has(/\b(incline|hands elevated|hands raised|wall)\b/)) return has(/wall/) ? off('too light to say much') : { family: 'push-up', variation: 'incline' };
    if (has(/\b(decline|feet elevated|feet raised)\b/)) return { family: 'push-up', variation: 'decline' };
    if (has(/weighted/) || plates) return { family: 'push-up', variation: 'weighted' };
    if (has(/\b(diamond|close|triangle)\b/)) return { family: 'push-up', variation: 'close' };
    if (has(/\brings?\b/)) return { family: 'push-up', variation: 'ring' };
    return { family: 'push-up', variation: 'push' };
  }
  if (has(/pistol|shrimp/)) {
    if (has(/assisted|box|band|trx/)) return off('the help is not in the logbook');
    return { family: 'one-leg', variation: has(/shrimp/) ? 'shrimp' : 'pistol' };
  }
  if (has(/bulgarian/) && (type === 'reps_only' || has(/bodyweight/))) return { family: 'one-leg', variation: 'split' };
  if (has(/^(bodyweight squat|squat bodyweight|air squat)$/)) return { family: 'one-leg', variation: 'squat' };
  return null;
}
