// Every guess as a dot: on the zero when it was right, to one side when it was off.

import { svg } from './figure.js';

const f1 = (n) => Math.round(n * 10) / 10;

export function missPlot(misses, hold) {
  const reach = Math.min(8, Math.max(3, ...misses.map(Math.abs)));
  const W = 340, step = 9.4, slots = 2 * reach + 1, wide = W / slots;
  const across = Math.max(1, Math.min(3, Math.floor((wide - 3) / step)));
  const bins = new Map();
  for (const m of misses) { const k = Math.max(-reach, Math.min(reach, m)); bins.set(k, (bins.get(k) || 0) + 1); }
  const tall = Math.max(...[...bins.values()].map((n) => Math.ceil(n / across)));
  const base = 8 + tall * step, H = base + 42;
  const x = (k) => (k + reach + 0.5) * wide;
  const dots = [...bins].flatMap(([k, n]) => Array.from({ length: n }, (_, i) => {
    const row = Math.floor(i / across), left = Math.min(across, n - row * across);
    return svg('circle', { cx: f1(x(k) + ((i % across) - (left - 1) / 2) * step), cy: f1(base - 5.5 - row * step), r: 3.8, class: 'm-dot' + (k ? ' m-off' : '') });
  }));
  const right = misses.filter((m) => m === 0).length;
  const label = (k) => (k === 0 ? 'as guessed' : (k > 0 ? '+' : '−') + Math.abs(k));
  const ticks = Array.from({ length: slots }, (_, i) => i - reach).filter((k) => k === 0 || (Math.abs(k) >= 2 && Math.abs(k) % (reach > 5 ? 2 : 1) === 0));
  return svg('svg', { viewBox: `0 0 ${W} ${f1(H)}`, class: 'miss', role: 'img', 'aria-label': `${misses.length} guesses: ${right} right, ${misses.filter((m) => m > 0).length} too low, ${misses.filter((m) => m < 0).length} too high.` },
    svg('line', { x1: 0, x2: W, y1: f1(base), y2: f1(base), class: 'm-base' }), ...dots,
    ...ticks.map((k) => svg('text', { x: f1(x(k)), y: f1(base + 16), class: 'm-text' + (k ? '' : ' m-zero'), 'text-anchor': 'middle' }, label(k))),
    svg('text', { x: 0, y: f1(base + 35), class: 'm-text' }, hold ? 'held less' : 'did less'),
    svg('text', { x: W, y: f1(base + 35), class: 'm-text', 'text-anchor': 'end' }, hold ? 'held more, in seconds' : 'did more, in reps'));
}
