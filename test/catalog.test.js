import { test } from 'node:test';
import assert from 'node:assert/strict';
import { recognise, FAMILIES } from '../public/js/catalog.js';

const place = (t, type) => {
  const r = recognise(t, type);
  return r === null ? 'none' : r.off ? 'off' : `${r.family}/${r.variation}`;
};

test('Hevy built-in exercises land where a calisthenics athlete expects', () => {
  const cases = [
    ['Pull Up', 'reps_only', 'pull/pull'], ['Chin Up', 'reps_only', 'pull/chin'],
    ['Pull Up (Weighted)', 'bodyweight_weighted', 'pull/weighted'], ['Pull Up (Assisted)', 'bodyweight_assisted', 'pull/assisted'],
    ['Pull Up (Band)', 'reps_only', 'off'], ['Kipping Pull Up', 'reps_only', 'off'], ['Scapular Pull Ups', 'reps_only', 'off'],
    ['Negative Pull Up', 'reps_only', 'off'], ['Wide Pull Up', 'reps_only', 'pull/pull'], ['Sternum Pull up (Gironda)', 'reps_only', 'off'],
    ['Chin Up (Weighted)', 'bodyweight_weighted', 'pull/weighted'], ['Muscle Up', 'reps_only', 'off'],
    ['Chest Dip', 'reps_only', 'dip/dip'], ['Triceps Dip', 'reps_only', 'dip/dip'], ['Chest Dip (Weighted)', 'bodyweight_weighted', 'dip/weighted'],
    ['Triceps Dip (Assisted)', 'bodyweight_assisted', 'dip/assisted'], ['Ring Dips', 'reps_only', 'dip/ring'], ['Bench Dip', 'reps_only', 'off'],
    ['Push Up', 'reps_only', 'push-up/push'], ['Kneeling Push Up', 'reps_only', 'push-up/knee'], ['Incline Push Ups', 'reps_only', 'push-up/incline'],
    ['Decline Push Up', 'reps_only', 'push-up/decline'], ['Diamond Push Up', 'reps_only', 'push-up/close'], ['One-Arm Push-Up', 'reps_only', 'push-up/one-arm'],
    ['Push Up (Weighted)', 'bodyweight_weighted', 'push-up/weighted'], ['Clap Push Ups', 'reps_only', 'off'], ['Plank Pushup', 'reps_only', 'off'],
    ['Pike Pushup', 'reps_only', 'hspu/pike'], ['Handstand Push Up', 'reps_only', 'hspu/hspu'],
    ['Front Lever Hold', 'duration', 'front-lever/full'], ['Front Lever Raise', 'reps_only', 'off'], ['L-Sit Hold', 'duration', 'l-sit/full'],
    ['Pistol Squat', 'reps_only', 'one-leg/pistol'], ['Assisted Pistol Squats', 'reps_only', 'off'], ['Squat (Bodyweight)', 'reps_only', 'one-leg/squat'],
  ];
  for (const [t, type, want] of cases) assert.equal(place(t, type), want, t);
});

test('custom names people really use', () => {
  const cases = [
    ['Tuck front lever', 'front-lever/tuck'], ['Adv tuck FL', 'front-lever/adv'], ['Adv. Tuck Front Lever Hold', 'front-lever/adv'],
    ['Advanced tucked front lever', 'front-lever/adv'], ['FL - straddle', 'front-lever/straddle'], ['Single leg front lever', 'front-lever/one'],
    ['1 leg FL', 'front-lever/one'], ['Half lay front lever', 'front-lever/half'], ['Full front lever', 'front-lever/full'], ['Front lever', 'front-lever/full'],
    ['Band front lever', 'off'], ['Tuck front lever rows', 'off'], ['Front lever pull-ups', 'off'], ['FL negatives', 'off'],
    ['Tuck planche', 'planche/tuck'], ['PL adv tuck', 'planche/adv'], ['Straddle Planche hold', 'planche/straddle'], ['Planche', 'planche/full'],
    ['Planche leans', 'off'], ['Tuck planche push-ups', 'off'], ['PPPU', 'off'], ['Pseudo planche push up', 'off'], ['Elbow planche', 'off'],
    ['Back lever tuck', 'back-lever/tuck'], ['BL', 'back-lever/full'], ['Tuck L-sit', 'l-sit/tuck'], ['One leg L sit', 'l-sit/one'], ['L-sit pull up', 'pull/pull'],
    ['OAP', 'pull/one-arm'], ['One arm chin-up', 'pull/one-arm'], ['Archer pull ups', 'pull/archer'], ['HSPU', 'hspu/hspu'], ['Elevated pike push-up', 'hspu/box'],
    ['Tractions', 'pull/pull'], ['Tractions lestées', 'pull/weighted'], ['Pompes diamant', 'push-up/push'], ['Dominadas', 'pull/pull'], ['Fondos', 'dip/dip'],
    ['Shrimp squat', 'one-leg/shrimp'], ['Front lever groupé', 'front-lever/tuck'],
  ];
  for (const [t, want] of cases) assert.equal(place(t, want.startsWith('front') || want.startsWith('pl') || want.startsWith('back') || want.startsWith('l-') ? 'duration' : 'reps_only'), want, t);
});

test('gym exercises are left alone', () => {
  for (const t of ['Bench Press (Barbell)', 'Squat (Barbell)', 'Lat Pulldown (Cable)', 'Plank', 'Deadlift (Barbell)', 'Hanging Leg Raise', 'Leg Press (Machine)', 'Face Pull', 'Overhead Press (Barbell)', 'Bulgarian Split Squat']) {
    assert.equal(place(t, 'weight_reps'), 'none', t);
  }
});

test('every ladder gets heavier as it goes, and the full lever is 1', () => {
  for (const f of FAMILIES.filter((x) => x.kind === 'hold')) {
    const loads = f.variations.map((v) => v.load);
    assert.deepEqual([...loads].sort((a, b) => a - b), loads, f.id);
    assert.equal(loads.at(-1), 1);
  }
});

test('an exercise that carries plates is weighted, whatever name Hevy gives its type', () => {
  for (const type of ['bodyweight_weighted', 'bodyweight_reps', 'weight_reps']) {
    assert.equal(place('Pull ups', type), 'pull/weighted'); assert.equal(place('HSPU', type), 'hspu/weighted'); assert.equal(place('Dips', type), 'dip/weighted');
  }
  for (const type of ['bodyweight_assisted', 'bodyweight_assisted_reps']) assert.equal(place('Pull ups', type), 'pull/assisted');
});
