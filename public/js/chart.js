// One set of dots, two ways to look at it: one line, or the way Hevy files it.

import { svg } from './figure.js';
import { DAY } from './logbook.js';

const f1 = (n) => Math.round(n * 10) / 10;
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

function months(t0, t1, max) {
  const out = [];
  const d = new Date(t0); d.setUTCDate(1); d.setUTCHours(0, 0, 0, 0); d.setUTCMonth(d.getUTCMonth() + 1);
  while (d.getTime() < t1) { out.push(d.getTime()); d.setUTCMonth(d.getUTCMonth() + 1); }
  const step = [1, 2, 3, 6, 12].find((s) => out.length / s <= max) || 24;
  return out.filter((t) => { const m = new Date(t).getUTCMonth(); return step >= 12 ? m === 0 : m % step === 0; });
}
const monthName = (t) => new Date(t).toLocaleDateString('en-GB', { month: 'short', timeZone: 'UTC' });

/**
 * model: {
 *   points: [{ t, value, raw, panel, shade, best, text }]
 *   line:   [{ t, value }]           smoothed strength
 *   marks:  [{ at, name, owned, rule }]
 *   ahead:  { from, target, early, likely, late } | null
 *   panels: [{ title, unit, best }]  one per exercise, in the order they were first trained
 *   format: (value) => string
 * }
 */
export function makeChart(root, model, { onHover, joined = true } = {}) {
  let view = joined ? 1 : 0, frame = 0, geometry = null; // view: 1 = one line, 0 = Hevy's graphs

  function measure() {
    const W = Math.max(300, root.clientWidth);
    const small = W < 560;
    const H = small ? 350 : 430;
    const L = 12, R = 12, T = 26, B = 30;
    const { points, marks, line, ahead } = model;
    const t0 = points[0].t, tLast = points.at(-1).t;
    const span = Math.max(tLast - t0, 30 * DAY);
    const tEnd = ahead ? Math.min(ahead.late, tLast + span * (small ? 0.4 : 0.32)) + span * 0.02 : tLast + span * 0.03;
    const values = points.filter((p) => p.best).map((p) => p.value);
    const top = Math.max(...values, ...line.map((p) => p.value));
    const nextMark = marks.find((m) => m.at > (line.at(-1)?.value ?? top));
    const hi = Math.max(top, nextMark ? nextMark.at : top, ahead ? ahead.target : top) * 1.045;
    const low = Math.min(...values);
    const under = marks.filter((m) => m.at <= low).at(-1);
    const lo = Math.min(low, under && under.at > low * 0.85 ? under.at : low) * 0.955;
    const x = (t) => L + ((t - t0) / (tEnd - t0)) * (W - L - R);
    const y = (v) => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);

    const n = model.panels.length;
    const cols = n <= 3 ? n : small ? 2 : Math.min(n, 4);
    const rows = Math.ceil(n / cols);
    const gap = small ? 14 : 24;
    const pw = (W - 2 * L - gap * (cols - 1)) / cols, ph = (H - 8 - (rows - 1) * 18) / rows;
    const panels = model.panels.map((p, i) => {
      const own = points.filter((q) => q.panel === i);
      const px = L + (i % cols) * (pw + gap), py = 6 + Math.floor(i / cols) * (ph + 18);
      const a = own[0]?.t ?? 0, b = own.at(-1)?.t ?? 1;
      const max = Math.max(1, ...own.map((q) => q.raw));
      const top2 = py + 46, bot = py + ph - 24;
      return {
        ...p, px, py, pw, ph, top: top2, bot, max, a, b, own,
        x: (t) => px + 7 + (b > a ? (t - a) / (b - a) : 0.5) * (pw - 14),
        y: (v) => bot - (v / (max * 1.08)) * (bot - top2),
      };
    });
    return { W, H, L, R, T, B, x, y, t0, tLast, tEnd, lo, hi, panels, small };
  }

  const place = (p, k) => {
    const g = geometry, q = g.panels[p.panel];
    const ax = q.x(p.t), ay = q.y(p.raw), bx = g.x(p.t), by = g.y(p.value);
    return [ax + (bx - ax) * k, ay + (by - ay) * k];
  };

  let dots = [], one, over, many, chart; // over: the line and its labels, drawn above the dots

  function build() {
    geometry = measure();
    const g = geometry;
    const { points, marks, line, ahead } = model;
    chart = svg('svg', { viewBox: `0 0 ${g.W} ${g.H}`, width: g.W, height: g.H, class: 'chart', role: 'img', 'aria-label': model.summary });

    // ------------------------------------------------ one line
    one = svg('g', { class: 'one' });
    over = svg('g', { class: 'over' });
    for (const t of months(g.t0, g.tEnd, g.small ? 6 : 12)) {
      const jan = new Date(t).getUTCMonth() === 0;
      one.append(
        svg('line', { x1: f1(g.x(t)), y1: g.T, x2: f1(g.x(t)), y2: g.H - g.B, class: jan ? 'c-year' : 'c-month' }),
        svg('text', { x: f1(g.x(t)), y: g.H - 10, class: 'c-tick', 'text-anchor': g.x(t) > g.W - 24 ? 'end' : 'middle' }, jan ? String(new Date(t).getUTCFullYear()) : monthName(t)),
      );
    }
    const early = line[Math.floor(line.length * 0.22)]?.value ?? 0;
    let lastY = Infinity;
    for (const m of marks) {
      if (m.at < g.lo || m.at > g.hi) continue;
      const y = g.y(m.at);
      one.append(svg('line', { x1: g.L, y1: f1(y), x2: g.W - g.R, y2: f1(y), class: 'c-mark' + (m.rule ? ' c-rule' : '') }));
      if (lastY - y < 15) continue; // labels never sit on each other
      lastY = y;
      const left = m.at > early * 1.02;
      over.append(svg('text', { x: left ? g.L : g.W - g.R, y: f1(y - 6), class: 'c-label', 'text-anchor': left ? 'start' : 'end' }, m.name));
    }
    if (ahead) {
      const x0 = g.x(ahead.from.t), y0 = g.y(ahead.from.value), yt = g.y(ahead.target);
      const clip = (t) => {
        if (t <= g.tEnd) return [g.x(t), yt];
        const k = (g.tEnd - ahead.from.t) / (t - ahead.from.t);
        return [g.x(g.tEnd), y0 + (yt - y0) * k];
      };
      const [ex, ey] = clip(ahead.early), [lx, ly] = clip(ahead.late), [mx, my] = clip(ahead.likely);
      const corner = ahead.late > g.tEnd ? ` L${f1(g.x(g.tEnd))} ${f1(yt)}` : '';
      one.append(
        svg('path', { d: `M${f1(x0)} ${f1(y0)} L${f1(ex)} ${f1(ey)}${corner} L${f1(lx)} ${f1(ly)}Z`, class: 'c-ahead' }),
        svg('path', { d: `M${f1(x0)} ${f1(y0)} L${f1(mx)} ${f1(my)}`, class: 'c-aheadline' }),
      );
    }
    const track = 'M' + line.map((p) => `${f1(g.x(p.t))} ${f1(g.y(p.value))}`).join('L');
    over.prepend(svg('path', { d: track, class: 'c-linehalo' }), svg('path', { d: track, class: 'c-line' }));

    // ------------------------------------------------ Hevy's graphs
    many = svg('g', { class: 'many' });
    for (const p of g.panels) {
      const wide = Math.floor(p.pw / 6.6);
      const title = p.title.length > wide ? p.title.slice(0, wide - 1).trimEnd() + '…' : p.title;
      many.append(
        svg('text', { x: f1(p.px), y: f1(p.py + 14), class: 'c-ptitle' }, title),
        svg('text', { x: f1(p.px), y: f1(p.py + 32), class: 'c-pbest' }, `Best ${p.best}`),
        svg('line', { x1: f1(p.px), y1: f1(p.bot), x2: f1(p.px + p.pw), y2: f1(p.bot), class: 'c-base' }),
        svg('text', { x: f1(p.px), y: f1(p.bot + 16), class: 'c-tick' }, monthName(p.a) + ' ' + new Date(p.a).getUTCFullYear()),
      );
      const best = new Map();
      for (const q of p.own) if (!best.has(q.t) || best.get(q.t) < q.raw) best.set(q.t, q.raw);
      const pts = [...best].sort((a, b) => a[0] - b[0]);
      if (pts.length > 1) many.append(svg('path', { d: 'M' + pts.map(([t, v]) => `${f1(p.x(t))} ${f1(p.y(v))}`).join('L'), class: 'c-hevy' }));
    }

    const cloud = svg('g');
    dots = points.map((p) => {
      const c = svg('circle', { r: (p.best ? 4 : 2.6) * (g.small ? 0.8 : 1), class: 'c-dot' + (p.best ? '' : ' c-minor'), style: `--s:${Math.round(p.shade * 100)}%` });
      cloud.append(c);
      return c;
    });
    chart.append(one, many, cloud, over);
    root.querySelector('svg.chart')?.remove(); // keep whatever else lives in here, such as the tooltip
    root.prepend(chart);
    draw(view);
  }

  function draw(k) {
    for (const layer of [one, over]) layer.setAttribute('opacity', Math.max(0, k * 1.6 - 0.6));
    many.setAttribute('opacity', Math.max(0, 1 - k * 1.8));
    model.points.forEach((p, i) => {
      const lag = (i / model.points.length) * 0.35;
      const local = still() ? k : ease(Math.min(1, Math.max(0, (k - lag * (1 - k)) )));
      const [x, y] = place(p, k === 0 || k === 1 ? k : local);
      dots[i].setAttribute('cx', f1(x)); dots[i].setAttribute('cy', f1(y));
    });
  }

  function show(together, length = 1000) {
    cancelAnimationFrame(frame);
    const from = view, to = together ? 1 : 0;
    if (from === to) return;
    if (still()) { view = to; draw(view); return; }
    const start = performance.now();
    const step = (now) => {
      const t = Math.min(1, (now - start) / length);
      view = from + (to - from) * t;
      draw(view);
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
  }

  function nearest(ev) {
    const box = chart.getBoundingClientRect();
    const mx = ((ev.clientX - box.left) / box.width) * geometry.W, my = ((ev.clientY - box.top) / box.height) * geometry.H;
    let found = null, d2 = 30 * 30;
    model.points.forEach((p, i) => {
      const [x, y] = place(p, view);
      const d = (x - mx) ** 2 + (y - my) ** 2 + (p.best ? 0 : 40);
      if (d < d2) { d2 = d; found = { p, i, x: (x / geometry.W) * box.width, y: (y / geometry.H) * box.height }; }
    });
    return found;
  }
  let lit = -1;
  const light = (hit) => {
    if (lit >= 0) dots[lit]?.classList.remove('c-lit');
    lit = hit ? hit.i : -1;
    if (hit) dots[hit.i].classList.add('c-lit');
    onHover?.(hit);
  };
  root.addEventListener('pointermove', (e) => light(nearest(e)));
  root.addEventListener('pointerdown', (e) => light(nearest(e)));
  root.addEventListener('pointerleave', () => light(null));

  let width = 0;
  const watch = new ResizeObserver(() => {
    if (Math.abs(root.clientWidth - width) < 2) return;
    width = root.clientWidth; cancelAnimationFrame(frame); view = Math.round(view); build();
  });
  width = root.clientWidth;
  build();
  watch.observe(root);
  return { show, destroy() { watch.disconnect(); cancelAnimationFrame(frame); } };
}
