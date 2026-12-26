import { test } from 'node:test';
import assert from 'node:assert/strict';
import { family, FAMILIES } from '../public/js/catalog.js';
import { holdStrength, expectedHold, holdShare, repStrength, expectedReps } from '../public/js/strength.js';
import { sessions, fitLadder, fitReps, weightAt, readLog } from '../public/js/logbook.js';
import { line, smooth, pace, arrival, lesson } from '../public/js/trend.js';
import { nextSession, toRoutine, sessionName, goodFor } from '../public/js/plan.js';
import { kgText } from '../public/js/words.js';
import { holdAthlete, repAthlete, START, DAY } from './help/athlete.js';

const FL = family('front-lever');
const PULL = family('pull');

test('a hold converts to other variations and back', () => {
  for (const v of FL.variations) for (const s of [3, 6, 12, 20, 28]) {
    const back = expectedHold(v.load, holdStrength(v.load, s));
    assert.ok(Math.abs(back - s) < 0.05, `${v.id} ${s}s came back as ${back}`);
  }
  assert.ok(holdShare(2) === 1 && holdShare(30) > 0.69 && holdShare(60) === holdShare(30));
});

test('reps convert to other loads and back', () => {
  for (const load of [0.64, 0.958, 1.2]) for (const r of [1, 3, 5, 8, 12]) {
    assert.equal(expectedReps(load, repStrength(load, r)), r === 1 ? 1 : r);
  }
  assert.equal(expectedReps(1.2, 1.1), 0);
});

test('Hevy shows a restart at each new variation, the line does not', () => {
  const { sets, real } = holdAthlete({});
  const used = [...new Set(sets.map((s) => s.variation))];
  assert.ok(used.length >= 4, 'the athlete went through ' + used.join(', '));
  // Broken view: the first holds of a new variation are far shorter than the last ones of the easier one.
  let restarts = 0;
  for (let i = 1; i < used.length; i++) {
    const last = Math.max(...sets.filter((s) => s.variation === used[i - 1]).map((s) => s.seconds));
    const first = sets.find((s) => s.variation === used[i]).seconds;
    if (first < last / 3) restarts++;
  }
  assert.ok(restarts >= 3, restarts + ' restarts');
  const ses = sessions(sets, FL, fitLadder(sets));
  const l = line(ses);
  let drops = 0, err = 0;
  l.forEach((p, i) => { if (i && p.value < l[i - 1].value - 0.01) drops++; err += (p.value - real(p.t)) ** 2; });
  assert.equal(drops, 0, 'the joined line went down ' + drops + ' times');
  assert.ok(Math.sqrt(err / l.length) < 0.025, 'error ' + Math.sqrt(err / l.length).toFixed(3));
});

test('a steeper body is recognised from its own switches', () => {
  for (const steep of [1, 1.4]) {
    const { sets } = holdAthlete({ steep, seed: 11, from: 0.6, to: 1.0 });
    const f = fitLadder(sets);
    assert.ok(Math.abs(f.steep - steep) < 0.2, `${steep} read as ${f.steep.toFixed(2)} from ${f.evidence} switches`);
  }
});

test('an athlete who gains fewer reps per kilo is recognised too', () => {
  for (const perRep of [24, 30, 38]) {
    const { sets } = repAthlete({ perRep });
    const f = fitReps(sets);
    assert.ok(Math.abs(f.perRep - perRep) < 5, `${perRep} read as ${f.perRep.toFixed(1)} from ${f.evidence}`);
  }
});

test('the date window catches the real date about as often as it says', () => {
  let caught = 0, asked = 0;
  for (let seed = 1; seed <= 120; seed++) {
    const gain = 0.004 + (seed % 7) * 0.0015; // share of a full lever per week
    const { sets } = holdAthlete({ seed: seed * 31, weeks: 26, from: 0.7, to: 0.7 + gain * 26, perWeek: 2.5, noise: 0.03 });
    const ses = sessions(sets, FL, { steep: 1, perRep: 30 });
    if (ses.length < 10) continue;
    const now = ses.at(-1).t; const level = smooth(ses, now);
    const target = 0.7 + gain * 26 + 0.06;
    const a = arrival(level, target, pace(ses, now), now);
    if (!a || a.flat || a.far || a.reached) continue;
    asked++;
    const truth = START + (26 * 7 + 0.06 / gain * 7) * DAY;
    if (truth >= a.early && truth <= a.late) caught++;
  }
  assert.ok(asked >= 60, 'asked ' + asked);
  assert.ok(caught / asked > 0.7 && caught / asked < 0.92, `an 80 % range caught ${caught} of ${asked}`);
});

test('no date is promised on a flat or thin log', () => {
  const flat = holdAthlete({ from: 0.8, to: 0.8, weeks: 20, seed: 5 });
  const ses = sessions(flat.sets, FL, { steep: 1 });
  const now = ses.at(-1).t;
  const a = arrival(smooth(ses, now), 1, pace(ses, now), now);
  assert.ok(!a || a.flat || a.far, JSON.stringify(a));
  assert.equal(pace(ses.slice(0, 3), now), null);
});

test('the lesson points at the stretch that worked', () => {
  // Three sessions a week while it went up, one a week since.
  const up = holdAthlete({ weeks: 20, from: 0.65, to: 0.86, perWeek: 3.4, seed: 21 });
  const flat = holdAthlete({ weeks: 16, from: 0.86, to: 0.865, perWeek: 1.4, seed: 22 });
  const shift = 20 * 7 * DAY;
  const sets = [...up.sets, ...flat.sets.map((s) => ({ ...s, t: s.t + shift, workout: 'b' + s.workout }))];
  const ses = sessions(sets, FL, { steep: 1 });
  const l = lesson(ses, ses.at(-1).t);
  assert.ok(l && l.best, 'found a better stretch');
  assert.ok(l.sessions > 1.5, 'sessions x' + l.sessions.toFixed(2));
  assert.ok(l.best.end < l.last.start + 8 * DAY);
});

test('plans stay inside what the athlete can do', () => {
  for (const fam of FAMILIES) for (let level = 0.35; level < 2.2; level += 0.07) {
    const blocks = nextSession(fam, level, { steep: 1, perRep: 30 }, 75);
    assert.ok(blocks.length >= 1);
    for (const b of blocks) {
      assert.ok(fam.variations.some((v) => v.id === b.variation), fam.id + ' ' + b.variation);
      assert.ok(b.sets >= 3 && b.sets <= 6);
      if (fam.kind === 'hold') assert.ok(b.seconds >= 2 && b.seconds <= 15 && Number.isInteger(b.seconds));
      else assert.ok(Number.isInteger(b.reps) && b.reps >= 2 && b.reps <= 12, `${fam.id} ${level} ${JSON.stringify(b)}`);
    }
  }
});

test('a plan becomes a routine Hevy accepts', () => {
  const plan = nextSession(PULL, 1.4, { perRep: 30 }, 75);
  const body = toRoutine([{ fam: PULL, plan }], (f, v) => f.id + '-' + v, 'Pull-up, next session', 'n');
  const ex = body.routine.exercises[0];
  assert.equal(ex.exercise_template_id, 'pull-weighted');
  assert.ok(ex.sets.every((s) => s.type === 'normal' && Number.isInteger(s.reps) && s.weight_kg > 0 && s.duration_seconds === null));
});

test('several lines make one session, statics first', () => {
  const lever = nextSession(FL, 0.95, { steep: 1 }, 75, new Set(['adv', 'straddle'])), pull = nextSession(PULL, 1.4, { perRep: 30 }, 75);
  const body = toRoutine([{ fam: PULL, plan: pull }, { fam: FL, plan: lever }], (f, v) => f.id + '-' + v, 't', '');
  assert.deepEqual(body.routine.exercises.map((e) => e.exercise_template_id), ['front-lever-straddle', 'front-lever-adv', 'pull-weighted']);
  assert.equal(sessionName([PULL, FL]), 'Pull day');
  assert.equal(sessionName([family('dip'), family('planche')]), 'Push day');
  assert.equal(sessionName([PULL, family('dip')]), 'Calisthenics session');
  assert.equal(sessionName([FL]), 'Front lever, next session');
});

test('people who train in pounds get plates that exist', () => {
  for (let level = 1.05; level < 2.1; level += 0.05) {
    const [b] = nextSession(PULL, level, { perRep: 30 }, 80, new Set(), 'lbs');
    if (b.kg) { const lb = parseFloat(kgText(b.kg, 'lbs')); assert.ok(Math.abs(lb / 2.5 - Math.round(lb / 2.5)) < 1e-9, kgText(b.kg, 'lbs')); }
    for (const x of goodFor(PULL, level, { perRep: 30 }, 80, new Set(), 'lbs')) if (x.kg) { const lb = parseFloat(kgText(x.kg, 'lbs')); assert.ok(lb % 5 === 0, kgText(x.kg, 'lbs')); }
  }
});

test('a French plank is not a planche', () => {
  const e = (sec) => ({ workout_id: 'w', workout_start_time: new Date(START).toISOString(), set_type: 'normal', duration_seconds: sec });
  const read = (sec) => readLog({ templates: [{ id: 'x', title: 'Planche', type: 'duration' }], history: { x: [e(sec)] } });
  assert.equal(read(60).aside.length, 1); assert.equal(read(4).lines.get('planche').length, 1);
});

test('body weight is read at the date of the set', () => {
  const w = [{ t: 100, kg: 70 }, { t: 200, kg: 75 }];
  assert.equal(weightAt(w, 50), 70); assert.equal(weightAt(w, 150), 70); assert.equal(weightAt(w, 250), 75); assert.equal(weightAt([], 5, 80), 80);
});

test('reading a Hevy history end to end', () => {
  const entry = (day, o) => ({ workout_id: 'w' + day, workout_start_time: new Date(START + day * DAY).toISOString(), set_type: 'normal', weight_kg: null, reps: null, duration_seconds: null, rpe: null, ...o });
  const log = readLog({
    templates: [
      { id: 'A', title: 'Tuck front lever', type: 'duration', is_custom: true }, { id: 'B', title: 'Pull Up (Weighted)', type: 'bodyweight_weighted' },
      { id: 'C', title: 'Pull Up (Band)', type: 'reps_only' }, { id: 'D', title: 'Bench Press (Barbell)', type: 'weight_reps' }, { id: 'E', title: 'Morning statics', type: 'duration', is_custom: true },
      { id: 'F', title: 'Pull Up (Assisted)', type: 'bodyweight_assisted' },
    ],
    history: {
      A: [entry(1, { duration_seconds: 12 }), entry(1, { duration_seconds: 5, set_type: 'warmup' }), entry(8, { reps: 15 })],
      B: [entry(1, { weight_kg: 20, reps: 5 })], C: [entry(2, { reps: 8 })], D: [entry(2, { weight_kg: 80, reps: 5 })], E: [entry(3, { duration_seconds: 6 })],
      F: [entry(2, { weight_kg: 25, reps: 6 })],
    },
    weights: [{ t: START, kg: 80 }],
    overrides: { E: 'planche/tuck' },
  });
  assert.equal(log.lines.get('front-lever').length, 2, 'warm-up left out, seconds typed as reps kept');
  const heavy = log.lines.get('pull').find((s) => s.variation === 'weighted'), helped = log.lines.get('pull').find((s) => s.variation === 'assisted');
  assert.ok(Math.abs(heavy.load - (heavy.kg / 80 + 0.958)) < 0.002);
  assert.ok(helped.load > 0.6 && helped.load < 0.7);
  assert.equal(log.lines.get('planche').length, 1);
  assert.deepEqual(log.aside.map((a) => a.title), ['Pull Up (Band)']);
  assert.ok(!log.placed.some((p) => /Bench/.test(p.title)));
});

test('a history written the way the live Hevy API writes it is read correctly', () => {
  // Same fields, order, time format and unrounded pounds as real answers. The numbers are ours.
  const set = (id, day, over) => ({
    workout_id: `w${day}`, workout_title: 'Pull', workout_start_time: `2026-12-${day}T18:14:51+00:00`, workout_end_time: `2026-12-${day}T19:09:45+00:00`,
    exercise_template_id: id, weight_kg: null, reps: null, distance_meters: null, duration_seconds: null, rpe: null, custom_metric: null, set_type: 'normal', ...over,
  });
  const templates = [
    { id: 'W', title: 'Pull Up (Weighted)', type: 'bodyweight_weighted' },
    { id: 'A', title: 'Pull Up (Assisted)', type: 'bodyweight_assisted' },
    { id: 'R', title: 'Pull Up', type: 'reps_only' },
    { id: 'H', title: 'Front Lever Hold', type: 'duration' },
  ];
  const history = {
    W: [set('W', '19', { weight_kg: 11.33981, reps: 5, rpe: 9 }), set('W', '19', { weight_kg: 4.5359237, reps: 8, set_type: 'warmup' }), set('W', '12', { weight_kg: 9.07184, reps: 5 })],
    A: [set('A', '12', { weight_kg: 20.41168092460379, reps: 8 })],
    R: [set('R', '12', { reps: 9 })],
    H: [set('H', '19', { duration_seconds: 7 })],
  };
  const { lines, placed, aside } = readLog({ templates, history, weights: [{ t: Date.parse('2026-12-01'), kg: 70 }] });
  const pull = lines.get('pull');
  assert.deepEqual(placed.map((p) => p.variation), ['weighted', 'assisted', 'pull', 'full']);
  assert.equal(aside.length, 0);
  assert.equal(pull.length, 4, 'the warm-up is left out');
  assert.equal(new Date(pull.at(-1).t).toISOString(), '2026-12-19T18:14:51.000Z');
  assert.equal(pull.at(-1).rpe, 9);
  // Added weight makes it harder, help makes it easier.
  const of = (v) => pull.find((x) => x.variation === v).load;
  assert.ok(of('weighted') > of('pull') && of('pull') > of('assisted'));
  assert.ok(Math.abs(of('pull') - of('assisted') - 20.41168092460379 / 70) < 1e-9);
  assert.deepEqual(lines.get('front-lever').map((x) => x.seconds), [7]);
});
