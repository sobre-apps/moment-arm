import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readLog, DAY } from '../public/js/logbook.js';
import { reports } from '../public/js/report.js';
import { sample } from '../public/js/sample.js';
import { levelText, setText } from '../public/js/words.js';
import { FAMILIES } from '../public/js/catalog.js';

const NOW = Date.parse('2026-12-26T02:00:00Z');
const templates = [
  { id: 'fl', title: 'Tuck front lever', type: 'duration', is_custom: true }, { id: 'fl2', title: 'Front lever', type: 'duration', is_custom: true },
  { id: 'pu', title: 'Pull Up', type: 'reps_only' }, { id: 'pw', title: 'Pull Up (Weighted)', type: 'bodyweight_reps' }, { id: 'pa', title: 'Pull Up (Assisted)', type: 'bodyweight_assisted_reps' },
  { id: 'ps', title: 'Push Up', type: 'reps_only' }, { id: 'hs', title: 'Handstand Push Up', type: 'reps_only' }, { id: 'pi', title: 'Pistol Squat', type: 'reps_only' }, { id: 'ls', title: 'L-Sit Hold', type: 'duration' },
];
const set = (ago, o) => ({ workout_id: 'w' + ago, workout_start_time: new Date(NOW - ago * DAY).toISOString(), set_type: 'normal', weight_kg: null, reps: null, duration_seconds: null, rpe: null, ...o });
function all(history, weights = [], bodyKg = null) {
  const log = readLog({ templates, history, weights, bodyKg });
  return reports(log, { now: NOW, weights, bodyKg }).filter((r) => !r.empty);
}
const sane = (r) => {
  assert.ok(Number.isFinite(r.level) && r.level > 0, r.fam.id);
  const t = levelText(r.fam, r.level, r.fit, r.kg, 'kg');
  assert.ok(!/NaN|undefined|Infinity/.test(JSON.stringify(t)), JSON.stringify(t));
  assert.ok(!/NaN|undefined/.test(setText(r.last.best, r.fam, 'lbs')));
  assert.ok(r.plan.length && r.points.length && r.line.every((p) => Number.isFinite(p.value)));
  assert.ok(r.points.every((p) => p.panel >= 0 && Number.isFinite(p.raw) && Number.isFinite(p.value)));
};

test('a single set on the very first day is enough to open the page', () => {
  for (const h of [
    { fl: [set(1, { duration_seconds: 4 })] }, { pu: [set(1, { reps: 1 })] }, { pw: [set(1, { reps: 3, weight_kg: 10 })] }, { ps: [set(1, { reps: 60 })] },
    { hs: [set(1, { reps: 2 })] }, { pi: [set(1, { reps: 3 })] }, { ls: [set(1, { duration_seconds: 45 })] }, { fl2: [set(1, { duration_seconds: 1 })] },
  ]) all(h, [], 70).forEach(sane);
});

test('no body weight anywhere: plain reps still work, plates are set aside', () => {
  const r = all({ pu: [set(3, { reps: 8 })], pw: [set(3, { reps: 5, weight_kg: 20 })] });
  assert.equal(r.length, 1); sane(r[0]);
  assert.equal(r[0].sets.length, 1);
});

test('heavy help, odd values and doubles do not break a line', () => {
  const h = { pa: [set(9, { reps: 6, weight_kg: 90 }), set(8, { reps: 6, weight_kg: 40 }), set(8, { reps: 0 })], pu: [set(2, { reps: 2 }), set(2, { reps: 2 }), set(2, { reps: null })], fl: [set(2, { duration_seconds: 0 }), set(2, { duration_seconds: 7200 })] };
  all(h, [{ t: NOW - 400 * DAY, kg: 80 }]).forEach(sane);
});

test('long breaks: the page says when, not a date in the future', () => {
  const h = { fl: Array.from({ length: 14 }, (_, i) => set(200 - i * 4, { duration_seconds: 6 + Math.floor(i / 2) })) };
  const [r] = all(h, [], 70); sane(r);
  assert.ok(r.stale); assert.equal(r.eta, null);
});

test('the sample athlete shows every kind of page', () => {
  const s = sample(NOW); const weights = s.weights.map((w) => ({ t: Date.parse(w.date), kg: w.weight_kg }));
  const log = readLog({ templates: s.templates, history: s.history, weights });
  const list = reports(log, { now: NOW, weights }).filter((r) => !r.empty);
  list.forEach(sane);
  assert.equal(list.length, FAMILIES.length - 2);
  assert.ok(list.find((r) => r.fam.id === 'front-lever').eta.likely > NOW, 'a date for the front lever');
  assert.ok(list.find((r) => r.fam.id === 'planche').lesson.best, 'a lesson for the planche');
  assert.ok(s.templates.length === new Set(s.templates.map((t) => t.id)).size);
});
