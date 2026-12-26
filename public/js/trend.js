// The line itself, where it is heading, and what moved it.

import { DAY } from './logbook.js';

const WEEK = 7 * DAY;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

/** Local straight-line smoothing: at each date, nearby sessions weigh more. */
export function smooth(points, at, spanDays = 45) {
  if (!points.length) return null;
  const near = points.map((p) => Math.abs(p.t - at)).sort((a, b) => a - b);
  const h = Math.max(spanDays * DAY, (near[Math.min(4, near.length - 1)] || 0) * 1.15, DAY);
  let sw = 0, sx = 0, sy = 0, sxx = 0, sxy = 0;
  for (const p of points) {
    const d = Math.abs(p.t - at) / h;
    if (d >= 1) continue;
    const w = (1 - d ** 3) ** 3;
    const x = (p.t - at) / WEEK;
    sw += w; sx += w * x; sy += w * p.value; sxx += w * x * x; sxy += w * x * p.value;
  }
  if (!sw) return null;
  const det = sw * sxx - sx * sx;
  // Too few dates to draw a slope: use the average.
  if (det < 1e-6 * sw * sw || points.length < 4) return sy / sw;
  return (sxx * sy - sx * sxy) / det;
}

/** The smoothed line, one value every few days between the first and last session. */
export function line(points, stepDays = 4) {
  if (points.length < 2) return points.map((p) => ({ t: p.t, value: p.value }));
  const out = [];
  const a = points[0].t, b = points.at(-1).t;
  const n = Math.max(1, Math.round((b - a) / (stepDays * DAY)));
  for (let i = 0; i <= n; i++) { const t = a + ((b - a) * i) / n; out.push({ t, value: smooth(points, t) }); }
  return out;
}

const slopes = (pts) => {
  const s = [];
  for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
    const dt = (pts[j].t - pts[i].t) / WEEK;
    if (dt > 0.9) s.push((pts[j].value - pts[i].value) / dt);
  }
  return s.sort((a, b) => a - b);
};
const at = (sorted, q) => sorted.length ? sorted[clamp(Math.round(q * (sorted.length - 1)), 0, sorted.length - 1)] : null;

// A small fixed random generator, so the same logbook always gives the same answer.
const rng = (seed) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };

/**
 * Gain per week over the last ten weeks. The log is redrawn a few hundred times with
 * some sessions counted twice and others left out: where those versions disagree is
 * how unsure we are, both of the pace and of where the athlete stands today.
 */
export function pace(points, now, weeks = 10) {
  const recent = points.filter((p) => p.t >= now - weeks * WEEK && p.t <= now);
  if (recent.length < 5 || recent.at(-1).t - recent[0].t < 21 * DAY) return null;
  const next = rng(recent.length * 7919 + Math.round(recent.at(-1).value * 1e4));
  const versions = [];
  for (let k = 0; k < 400; k++) {
    const pick = Array.from({ length: recent.length }, () => recent[Math.floor(next() * recent.length)]).sort((a, b) => a.t - b.t);
    const s = slopes(pick);
    if (s.length < 3) continue;
    const slope = at(s, 0.5);
    const today = pick.map((p) => p.value + (slope * (now - p.t)) / WEEK).sort((a, b) => a - b);
    versions.push({ slope, today: at(today, 0.5) });
  }
  const sorted = versions.map((v) => v.slope).sort((a, b) => a - b);
  return { perWeek: at(slopes(recent), 0.5), low: at(sorted, 0.1), high: at(sorted, 0.9), sessions: recent.length, versions };
}

/**
 * When the line should cross a mark: from the 10th to the 90th of every 100 versions.
 * Null when there is not enough to go on; { flat: true } when the last weeks do not
 * clearly go up; { soon: true } with the dates when it is a matter of days.
 */
export function arrival(level, target, speed, now) {
  if (level >= target) return { reached: true };
  if (!speed) return null;
  if (!(speed.low > 0)) return { flat: true };
  const dates = speed.versions
    .map((v) => (v.today >= target ? now : v.slope > 0 ? now + ((target - v.today) / v.slope) * WEEK : Infinity))
    .sort((a, b) => a - b);
  const early = Math.max(now + 3 * DAY, at(dates, 0.1)), likely = at(dates, 0.5), late = at(dates, 0.9);
  if (likely - now > 400 * DAY) return { far: true };
  // Most versions are already there, or a few days short of it.
  if (late < now + 10 * DAY) return { early, likely: early + 2 * DAY, late: Math.max(late, early + 5 * DAY), soon: true };
  return { early, likely: Math.max(likely, early), late: Math.min(Math.max(late, early + 2 * DAY), now + 900 * DAY) };
}

/** Training dose and gain in every six-week stretch of the log. */
export function stretches(ses, weeks = 6) {
  const out = [];
  if (ses.length < 6) return out;
  const first = ses[0].t, last = ses.at(-1).t;
  for (let end = last; end - weeks * WEEK >= first - DAY; end -= WEEK) {
    const start = end - weeks * WEEK;
    const inside = ses.filter((s) => s.t > start && s.t <= end);
    if (inside.length < 5 || inside.at(-1).t - inside[0].t < 21 * DAY) continue;
    const gain = at(slopes(inside), 0.5) * weeks;
    out.push({
      start, end, gain, sessions: inside.length,
      perWeek: inside.length / weeks,
      work: inside.reduce((s, x) => s + x.work, 0) / weeks,
    });
  }
  return out; // newest first
}

/**
 * Compare the last six weeks with the best six weeks of the log.
 * Only speaks when the difference is big enough to be worth acting on.
 */
export function lesson(ses, now) {
  const all = stretches(ses);
  if (all.length < 8) return null;
  const last = all[0];
  if (now - last.end > 21 * DAY) return null;
  const older = all.filter((s) => s.end < last.start + 7 * DAY);
  if (!older.length) return null;
  const best = older.reduce((a, b) => (b.gain > a.gain ? b : a));
  if (best.gain <= 0.01 || best.gain < last.gain * 1.25) return { last, best: null };
  const more = (a, b) => (b > 0 ? a / b : 1);
  const more1 = more(best.perWeek, last.perWeek), more2 = more(best.work, last.work);
  // Same dose then and now: the log does not say why, so neither do we.
  if (more1 < 1.3 && more2 < 1.3) return { last, best: null };
  return { last, best, sessions: more1, work: more2 };
}
