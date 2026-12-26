// The proof behind the week's one thing, small enough to sit next to it.

import { svg } from './figure.js';
import { DAY } from './logbook.js';
import { variation } from './catalog.js';
import { HOLD_CAP, REP_CAP } from './strength.js';
import { exerciseName, date } from './words.js';

const f1 = (n) => Math.round(n * 10) / 10;
const num = (x) => (x < 10 ? String(Math.round(x * 10) / 10) : String(Math.round(x)));
const month = (t) => new Date(t).toLocaleDateString('en-GB', { month: 'short', timeZone: 'UTC' });
const W = 420, H = 236, L = 4, R = 4, T = 44, B = 26;

/** w: what week.js picked. Returns a drawing, or null when a drawing would add nothing. */
export function evidence(w, now) {
  const r = w.r;
  if (!r || r.sessions.length < 5) return null;
  const l = w.kind === 'more' ? r.lesson : null;
  const first = r.sessions[0].t;
  const t0 = Math.max(first, Math.min(now - 300 * DAY, l ? l.best.start - 28 * DAY : Infinity));
  let target = w.kind === 'try' && w.variation ? { at: Math.pow(variation(r.fam.id, w.variation).load, r.fit.steep), name: exerciseName(r.fam, w.variation) }
    : w.kind === 'keep' && r.next ? { at: r.next.at, name: r.next.variation ? exerciseName(r.fam, r.next.variation) : r.next.name, rule: r.next.rule } : null;
  // Past the cap the line stands still, so show what was logged instead, and where the cap is.
  const hold = r.fam.kind === 'hold', raw = w.kind === 'harder';
  if (raw) target = { at: hold ? HOLD_CAP : REP_CAP, name: hold ? `${HOLD_CAP} s: endurance from here` : `${REP_CAP} reps: endurance from here` };
  const ahead = w.kind === 'keep' ? r.ahead : null;
  const t1 = ahead ? now + Math.min(ahead.late - now, (now - t0) * 0.45) : now + (now - t0) * 0.015;
  const logged = r.sessions.map((s) => ({ t: s.t, value: hold ? s.best.seconds : s.best.reps }));
  const line = (raw ? logged : r.line).filter((p) => p.t >= t0), dots = raw ? line : r.points.filter((p) => p.best && p.t >= t0);
  if (line.length < 2) return null;
  const values = [...line.map((p) => p.value), ...dots.map((p) => p.value), ...(target ? [target.at] : [])];
  const low = Math.min(...values), high = Math.max(...values), pad = (high - low) * 0.06 + 0.004;
  const x = (t) => L + ((t - t0) / (t1 - t0)) * (W - L - R), y = (v) => T + (1 - (v - low + pad) / (high - low + 2 * pad)) * (H - T - B);

  const kids = [];
  const band = (s, label, cls) => {
    const a = Math.max(x(s.start), L), b = x(s.end), mid = (a + b) / 2;
    const anchor = b > W - 60 ? 'end' : a < 60 ? 'start' : 'middle';
    kids.push(svg('rect', { x: f1(a), y: T - 12, width: f1(b - a), height: H - T - B + 12, rx: 3, class: 'e-band ' + cls }),
      svg('text', { x: f1(anchor === 'end' ? Math.min(b, W - R) : anchor === 'start' ? a : mid), y: 25, class: 'e-big ' + cls, 'text-anchor': anchor }, label));
  };
  if (l?.best) {
    const often = l.sessions >= 1.3, of = (s) => (often ? `${num(s.perWeek)} a week` : `${num(s.work)} ${hold ? 's' : 'reps'} a week`);
    band(l.best, of(l.best), 'e-then'); band(l.last, of(l.last), 'e-now');
  }
  if (w.kind === 'back') {
    const a = x(r.last.t);
    kids.push(svg('rect', { x: f1(a), y: T - 12, width: f1(x(now) - a), height: H - T - B + 12, rx: 3, class: 'e-band e-now' }),
      svg('text', { x: W - R, y: 25, class: 'e-big e-now', 'text-anchor': 'end' }, `${Math.round((now - r.last.t) / DAY / 7)} weeks off`));
  }
  const d = new Date(t0); d.setUTCDate(1); d.setUTCHours(0, 0, 0, 0); d.setUTCMonth(d.getUTCMonth() + 1);
  const months = []; while (d.getTime() < t1) { months.push(d.getTime()); d.setUTCMonth(d.getUTCMonth() + 1); }
  const step = Math.max(1, Math.ceil(months.length / 6));
  for (const t of months.filter((_, i) => i % step === 0)) {
    const jan = new Date(t).getUTCMonth() === 0;
    if (x(t) > W - 14) continue;
    kids.push(svg('text', { x: f1(Math.max(x(t), 14)), y: H - 7, class: 'c-tick', 'text-anchor': 'middle' }, jan ? String(new Date(t).getUTCFullYear()) : month(t)));
  }
  kids.push(svg('line', { x1: L, x2: W - R, y1: H - B, y2: H - B, class: 'c-base' }));
  if (target) kids.push(svg('line', { x1: L, x2: W - R, y1: f1(y(target.at)), y2: f1(y(target.at)), class: 'c-mark' + (target.rule ? ' c-rule' : '') }),
    svg('text', { x: L, y: f1(y(target.at) - 7), class: 'c-label' }, target.name));
  if (ahead) {
    const x0 = x(ahead.from.t), y0 = y(ahead.from.value), yt = y(ahead.target);
    const clip = (t) => (t <= t1 ? [x(t), yt] : [x(t1), y0 + ((yt - y0) * (t1 - ahead.from.t)) / (t - ahead.from.t)]);
    const [ex, ey] = clip(ahead.early), [lx, ly] = clip(ahead.late), [mx, my] = clip(ahead.likely);
    const corner = ahead.late > t1 ? ` L${f1(x(t1))} ${f1(yt)}` : '';
    kids.push(svg('path', { d: `M${f1(x0)} ${f1(y0)} L${f1(ex)} ${f1(ey)}${corner} L${f1(lx)} ${f1(ly)}Z`, class: 'c-ahead' }), svg('path', { d: `M${f1(x0)} ${f1(y0)} L${f1(mx)} ${f1(my)}`, class: 'c-aheadline' }));
  }
  kids.push(...dots.map((p) => svg('circle', { cx: f1(x(p.t)), cy: f1(y(p.value)), r: 2.3, class: 'e-dot' })));
  kids.push(svg('path', { d: 'M' + line.map((p) => `${f1(x(p.t))} ${f1(y(p.value))}`).join('L'), class: 'c-line' }));
  const says = l?.best ? `The line from ${date(t0)}: it climbed in the best six weeks and is level in the last six.` : `The line from ${date(t0)} to ${date(r.last.t)}.`;
  return svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'evidence', role: 'img', 'aria-label': `${r.fam.name}. ${says}` }, ...kids);
}
