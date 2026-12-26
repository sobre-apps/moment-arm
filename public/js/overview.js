// Every line at a glance: a small graph for the list, and a year to keep.

import { svg } from './figure.js';
import { DAY, weightAt } from './logbook.js';
import { smooth } from './trend.js';
import { levelText } from './words.js';

const f1 = (n) => Math.round(n * 10) / 10;

/** Where a line is headed: the full position, or the last mark on it. */
export const goalOf = (fam) => (fam.kind === 'hold' ? 1 : fam.marks.at(-1).at);

/** The part of a line between two dates, as [0..1, 0..1] points: left to right, floor to ceiling. */
export function track(r, t0, t1, floor, ceiling, steps = 60) {
  const a = Math.max(t0, r.sessions[0].t), b = Math.min(t1, r.last.t);
  if (b < a) return [];
  const n = b === a ? 0 : Math.max(1, Math.round((steps * (b - a)) / (t1 - t0)));
  const k = (v) => Math.min(1, Math.max(0, (v - floor) / (ceiling - floor)));
  return Array.from({ length: n + 1 }, (_, i) => { const t = n ? a + ((b - a) * i) / n : a; return [(t - t0) / (t1 - t0), k(smooth(r.sessions, t))]; });
}

/** Last twelve months, or less when the log is younger. The same dates for every line. */
export function period(reports, now) {
  const first = Math.min(...reports.map((r) => r.sessions[0].t));
  return [Math.min(Math.max(now - 365 * DAY, first), now - 28 * DAY), now];
}

const W = 230, H = 34;
/** A line in the list. Its ceiling is the goal; the red hair is where the goal sits. */
export function spark(r, [t0, t1]) {
  const values = r.line.filter((p) => p.t >= t0).map((p) => p.value);
  const low = Math.min(...values, r.level), top = Math.max(goalOf(r.fam), ...values, r.level);
  const floor = low - (top - low) * 0.18 - 0.02;
  const pts = track(r, t0, t1, floor, top).map(([x, y]) => [f1(3 + x * (W - 8)), f1(H - 3 - y * (H - 8))]);
  const goal = f1(H - 3 - ((goalOf(r.fam) - floor) / (top - floor)) * (H - 8));
  const path = pts.length > 1 ? 'M' + pts.map((p) => p.join(' ')).join('L') : '';
  const [ex, ey] = pts.at(-1) || [3, H - 3];
  return svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'spark', preserveAspectRatio: 'none', 'aria-hidden': 'true' },
    svg('line', { x1: 0, x2: W, y1: goal, y2: goal, class: 's-goal' }),
    path ? svg('path', { d: `${path}L${ex} ${H}L${pts[0][0]} ${H}Z`, class: 's-under' }) : null,
    path ? svg('path', { d: path, class: 's-line' }) : null,
    svg('path', { d: `M${ex} ${ey}h.01`, class: 's-now' })); // a dot that stays round when the graph is stretched
}

/** In January and February people still look back at the year that ended. */
export function yearOf(now) { const d = new Date(now); return d.getUTCMonth() < 2 ? d.getUTCFullYear() - 1 : d.getUTCFullYear(); }

/** One calendar year of every line: { year, title, rows: [{ name, from, since, to, path }] }, or null when there is little to show. */
export function yearInLines(reports, { now, weights = [], bodyKg = null, unit = 'kg' }) {
  const y = yearOf(now), t0 = Date.UTC(y, 0, 1), t1 = Math.min(Date.UTC(y + 1, 0, 1), Math.max(now, t0 + DAY));
  const tag = (r, v, t) => levelText(r.fam, v, r.fit, weightAt(weights, t, bodyKg), unit).tag;
  const rows = [];
  for (const r of reports) {
    const inside = r.sessions.filter((s) => s.t >= t0 && s.t < t1);
    if (inside.length < 5) continue;
    const before = r.sessions[0].t < t0 + 21 * DAY; // already on this line when the year began
    const a = Math.max(t0, r.sessions[0].t), b = inside.at(-1).t;
    const va = smooth(r.sessions, a), vb = smooth(r.sessions, b);
    const values = r.line.filter((p) => p.t >= a && p.t <= b).map((p) => p.value).concat(va, vb);
    const low = Math.min(...values), high = Math.max(...values), pad = Math.max((high - low) * 0.12, high * 0.02);
    rows.push({ name: r.fam.name, gain: vb / va - 1, from: before ? tag(r, va, a) : null, since: `since ${new Date(a).toLocaleDateString('en-GB', { month: 'long', timeZone: 'UTC' })}`, to: tag(r, vb, b), path: track({ ...r, last: { t: b } }, t0, t1, low - pad, high + pad, 90) });
  }
  if (!rows.length) return null;
  return { year: y, title: String(y), rows: rows.sort((a, b) => b.gain - a.gain) };
}
