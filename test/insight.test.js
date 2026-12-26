import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readLog, fit, sessions, DAY } from '../public/js/logbook.js';
import { reports } from '../public/js/report.js';
import { family } from '../public/js/catalog.js';
import { sample } from '../public/js/sample.js';
import { week } from '../public/js/week.js';
import { pace, arrival, smooth } from '../public/js/trend.js';
import { check, PAST } from '../public/js/check.js';
import { period, track, yearInLines } from '../public/js/overview.js';
import { holdAthlete, repAthlete } from './help/athlete.js';

const NOW = Date.parse('2026-12-26T12:00:00Z');
const T = [
  { id: 'pl', title: 'Tuck planche', type: 'duration' }, { id: 'pu', title: 'Pull Up', type: 'reps_only' }, { id: 'pa', title: 'Pull Up (Assisted)', type: 'bodyweight_assisted' },
  { id: 'ps', title: 'Push Up', type: 'reps_only' }, { id: 'fl', title: 'Straddle front lever', type: 'duration' }, { id: 'ip', title: 'Incline Push Up', type: 'reps_only' },
  { id: 'bs', title: 'Bulgarian Split Squat', type: 'reps_only' }, { id: 'ls', title: 'Tuck L-sit', type: 'duration' },
];
const set = (ago, o) => ({ workout_id: 'w' + ago, workout_start_time: new Date(NOW - ago * DAY).toISOString(), set_type: 'normal', weight_kg: null, reps: null, duration_seconds: null, rpe: null, ...o });
const often = (n, from, f) => Array.from({ length: n }, (_, i) => set(from - i * 5, f(i)));
const lines = (history, bodyKg = 70) => reports(readLog({ templates: T, history, bodyKg }), { now: NOW, bodyKg });
const sampleLines = () => {
  const s = sample(NOW), weights = s.weights.map((w) => ({ t: Date.parse(w.date + 'T12:00:00Z'), kg: w.weight_kg }));
  return { all: reports(readLog({ templates: s.templates, history: s.history, weights }), { now: NOW, weights }), weights };
};

test('the week picks the line that stalled while it was trained less', () => {
  const w = week(sampleLines().all, NOW);
  assert.equal(w.kind, 'more');
  assert.equal(w.title, 'Give the planche three sessions this week.');
  assert.match(w.why, /has not clearly moved in ten weeks.*2\.\d times a week\. Lately: 1\.\d/);
  assert.match(w.also[0].text, /^Closest mark: full front lever, between .* and .*\.$/);
});

test('something you can do and never tried comes before anything else', () => {
  const hold = week(lines({ pl: often(20, 100, (i) => ({ duration_seconds: 10 + i })) }), NOW);
  assert.equal(hold.title, 'Try your first advanced tuck planche.'); assert.equal(hold.variation, 'adv');
  assert.ok(hold.r.plan.some((b) => b.variation === 'adv'), 'and the session it saves has it');
  assert.equal(week(lines({ pu: often(20, 100, (i) => ({ reps: 9 + Math.floor(i / 3) })) }), NOW).title, 'Hang some weight on your pull-ups.');
  assert.equal(week(lines({ pa: often(18, 90, (i) => ({ reps: 8, weight_kg: 30 - i * 1.5 })) }), NOW).title, 'Try your first pull-up.');
});

test('the session it saves is the one it talks about', () => {
  const names = (w) => w.r.plan.map((b) => b.variation);
  const up = week(lines({ ip: often(20, 100, (i) => ({ reps: 8 + Math.floor(i / 2) })) }), NOW);
  assert.equal(up.title, 'Try your first push-up.'); assert.deepEqual(names(up), ['push', 'incline'], 'a taste of it, then the work');
  const squat = week(lines({ bs: often(20, 100, (i) => ({ reps: 6 + Math.floor(i / 2) })) }), NOW);
  assert.equal(squat.title, 'Try your first pistol squat.'); assert.deepEqual(names(squat), ['pistol', 'split']);
  assert.equal(week(lines({ pu: often(20, 100, (i) => ({ reps: 9 + Math.floor(i / 3) })) }), NOW).r.plan[0].variation, 'weighted');
  const same = week(lines({ ps: often(20, 100, (i) => ({ reps: 8 + Math.floor(i / 2) })) }), NOW);
  assert.match(same.why, /Change nothing/); assert.deepEqual(names(same), ['push'], 'and nothing changes');
  const harder = week(lines({ ps: often(12, 60, (i) => ({ reps: 24 + i })) }), NOW);
  assert.equal(harder.kind, 'harder'); assert.deepEqual(names(harder), ['decline']);
});

test('a mark that is days away is a test to take, not a date', () => {
  const w = week(lines({ ls: often(20, 100, (i) => ({ duration_seconds: 8 + Math.round(i * 0.85) })) }), NOW);
  assert.equal(w.title, 'Go for the L-sit.'); assert.match(w.why, /matter of days/);
  assert.ok(w.r.plan[0].test && w.r.plan[0].variation === 'full' && w.r.plan[0].seconds === 2);
});

test('no range of dates ever runs backwards', () => {
  let seen = 0;
  for (let seed = 1; seed <= 60; seed++) for (const { sets } of [holdAthlete({ seed, to: 0.8 + seed / 200 })]) {
    const fam = family('front-lever'), f = fit(sets, fam), ses = sessions(sets, fam, f);
    for (let k = 14; k < ses.length; k += 3) {
      const cut = ses.slice(0, k), now = cut.at(-1).t + DAY, level = smooth(cut, cut.at(-1).t);
      for (const up of [1.002, 1.01, 1.05]) {
        const a = arrival(level, level * up, pace(cut, now), now);
        if (!a?.likely) continue;
        seen++; assert.ok(a.early > now && a.early <= a.likely && a.likely <= a.late, JSON.stringify([a.early - now, a.likely - now, a.late - now]));
      }
    }
  }
  assert.ok(seen > 300, String(seen));
});

test('too easy, left behind, close to a mark, or too early to say', () => {
  assert.equal(week(lines({ ps: often(12, 60, (i) => ({ reps: 24 + i })) }), NOW).kind, 'harder');
  assert.equal(week(lines({ pl: often(12, 200, (i) => ({ duration_seconds: 4 + Math.floor(i / 4) })) }), NOW).kind, 'back');
  const keep = week(lines({ fl: often(24, 120, (i) => ({ duration_seconds: 2 + Math.round(i * 0.2) })) }), NOW);
  assert.equal(keep.kind, 'keep'); assert.match(keep.why, /full front lever, between/);
  const wait = week(lines({ pl: [set(3, { duration_seconds: 5 })] }), NOW);
  assert.equal(wait.kind, 'wait'); assert.match(wait.why, /^1 session on the planche/);
});

test('every line alone gets a sentence without holes', () => {
  for (const r of sampleLines().all) for (const unit of ['kg', 'lbs']) {
    const w = week([r], NOW, unit);
    assert.ok(w.title && w.why && !/undefined|NaN|null|Infinity|One-arm/.test(w.title + w.why + JSON.stringify(w.also.map((a) => a.text))), JSON.stringify([w.title, w.why]));
  }
});

test('the check guesses athletes whose strength is known', () => {
  const fam = family('front-lever'); const shares = [];
  for (let seed = 1; seed <= 12; seed++) {
    const { sets } = holdAthlete({ seed, steep: seed % 2 ? 1 : 1.25 });
    const c = check(sessions(sets, fam, fit(sets, fam)), sets, fam);
    assert.ok(c.half <= 2 && c.most <= 4, `seed ${seed}: ${c.half} s, ${c.most} s`);
    assert.ok(Math.abs(c.lean) <= 1, 'it leans to neither side');
    shares.push(...c.firsts.map((f) => f.share));
  }
  // Before a variation is ever logged, the line already knows how close it is.
  assert.ok(shares.length > 20 && shares.every((s) => s > 0.88 && s < 1.12), shares.map((s) => s.toFixed(2)).join(' '));
  const pull = family('pull'), a = repAthlete({}).sets;
  const c = check(sessions(a, pull, fit(a, pull)), a, pull);
  assert.ok(c.half <= 1 && c.most <= 2);
});

test('a guess never sees the day it is about, nor the days after', () => {
  const fam = family('front-lever'), { sets } = holdAthlete({ seed: 5 });
  const run = (list) => check(sessions(list, fam, fit(list, fam)), list, fam, { last: 1e9 }).tries;
  const whole = run(sets), cut = sets[Math.floor(sets.length * 0.6)].t;
  const early = run(sets.filter((s) => s.t < cut));
  assert.ok(early.length > 20);
  assert.deepEqual(whole.slice(0, early.length), early);
  // Making one day absurd changes nothing before it, nor its own guess.
  const day = whole[30].t, odd = run(sets.map((s) => (s.t === day ? { ...s, seconds: 29 } : s)));
  assert.deepEqual(odd.slice(0, 30), whole.slice(0, 30));
});

test('too few sessions: no check rather than a bad one', () => {
  const fam = family('front-lever'), { sets } = holdAthlete({ seed: 2 });
  const days = [...new Set(sets.map((s) => s.workout))].slice(0, PAST + 5), few = sets.filter((s) => days.includes(s.workout));
  assert.equal(check(sessions(few, fam, fit(few, fam)), few, fam), null);
});

test('small graphs stay inside their box, the year is the one people look back on', () => {
  const { all, weights } = sampleLines(); const live = all.filter((r) => !r.empty);
  const [t0, t1] = period(live, NOW);
  assert.ok(t1 - t0 <= 366 * DAY);
  for (const r of live) for (const [x, y] of track(r, t0, t1, 0.4, 2)) assert.ok(x >= 0 && x <= 1 && y >= 0 && y <= 1);
  const y = yearInLines(live, { now: NOW, weights });
  assert.equal(y.year, 2026); assert.equal(y.rows.length, live.length);
  assert.equal(y.rows.find((r) => r.name === 'Handstand push-up').from, null, 'it started in March');
  assert.match(y.rows.find((r) => r.name === 'Front lever').from, /^6\d%$/);
  assert.equal(yearInLines(live, { now: Date.parse('2027-01-20T12:00:00Z'), weights }).year, 2026);
});
