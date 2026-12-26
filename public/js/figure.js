// The body as a free-body diagram: bars for limbs, one red arrow for gravity,
// one red line for the moment arm, one green arc for what the shoulders answer.

import { layout, carried, leverTorque, leverShare, TABLES } from './body.js';

const NS = 'http://www.w3.org/2000/svg';
const el = (name, attrs = {}, ...kids) => {
  const n = document.createElementNS(NS, name);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined) continue;
    if (k === 'style') n.style.cssText = v; else n.setAttribute(k, v);
  }
  n.append(...kids.filter((k) => k !== null && k !== undefined));
  return n;
};
export { el as svg };

const lerp = (a, b, t) => a + (b - a) * t;

/** Pose at any point of the ladder: 0 is the first variation, n - 1 the last. */
export function poseAt(variations, x) {
  const i = Math.max(0, Math.min(variations.length - 1, Math.floor(x)));
  const a = variations[i].pose, b = variations[Math.min(i + 1, variations.length - 1)].pose;
  const t = x - i;
  const two = a.legs.length === 2 || b.legs.length === 2;
  const legs = (p) => (two ? [p.legs[0], p.legs[p.legs.length - 1]] : [p.legs[0]]);
  const la = legs(a), lb = legs(b);
  return { legs: la.map((l, k) => ({
    hip: lerp(l.hip, lb[k].hip, t), knee: lerp(l.knee, lb[k].knee, t), spread: lerp(l.spread || 0, lb[k].spread || 0, t),
  })) };
}

const ARM_MASS = 2 * (TABLES.mean.upperArm.m + TABLES.mean.forearm.m + TABLES.mean.hand.m) / 100;

/** Where the hands must be for the body to balance: straight under, or over, its centre of mass. */
export function handsX(pose) {
  return carried(pose).moment / (1 - ARM_MASS * 0.46);
}

const f1 = (n) => Math.round(n * 10) / 10;

/**
 * Draws a level static. style: 'hang' (front lever), 'skin' (back lever), 'press' (planche).
 * Returns an <svg> sized by its viewBox; units are pixels at a width of 720.
 */
export function drawLever(pose, { style = 'hang', bodyKg = null, heightM = 1.75, label = '' } = {}) {
  const W = 720, H = style === 'press' ? 372 : 372;
  const S = 560; // pixels for one stature
  const face = style === 'hang' ? -1 : 1; // which way the front of the body points on screen
  const { joints, arm } = layout(pose);
  const c = carried(pose);
  const hx = handsX(pose);
  const rise = Math.sqrt(Math.max(0.02, arm * arm - hx * hx));
  const barX = 322;
  const barY = style === 'press' ? 338 : 26;
  const sx = barX - hx * S;
  const sy = style === 'press' ? barY - rise * S : barY + rise * S;
  const X = (x) => sx + x * S, Y = (y) => sy + y * face * S;
  const limb = (x1, y1, x2, y2, w, cls) => el('line', { x1: f1(x1), y1: f1(y1), x2: f1(x2), y2: f1(y2), 'stroke-width': w, class: cls });
  const g = el('g');

  // the bar, or the floor
  if (style === 'press') {
    g.append(el('line', { x1: 40, y1: barY + 12, x2: W - 40, y2: barY + 12, class: 'fig-floor' }));
    for (let x = 52; x < W - 40; x += 18) g.append(el('line', { x1: x, y1: barY + 14, x2: x - 9, y2: barY + 24, class: 'fig-hatch' }));
  } else {
    g.append(el('line', { x1: barX - 64, y1: barY, x2: barX + 64, y2: barY, class: 'fig-bar' }));
  }

  // far leg first, then trunk, near leg, arms
  const legs = joints.length === 2 ? joints : [joints[0], joints[0]];
  const leg = (j, side) => {
    const lift = Math.sin((j.spread * Math.PI) / 180) * 0.085 * side; // seen slightly from above, so a straddle reads as one
    const at = ([x, y], k) => [X(x), Y(y) + lift * k * S];
    const hip = at(j.hip, 0), knee = at(j.knee, 0.5), ankle = at(j.ankle, 1), toe = at(j.toe, 1.12);
    const cls = side < 0 ? 'fig-far' : 'fig-body';
    return el('g', {}, limb(...ankle, ...toe, 9, cls), limb(...knee, ...ankle, 15, cls), limb(...hip, ...knee, 21, cls),
      el('circle', { cx: f1(knee[0]), cy: f1(knee[1]), r: 4, class: 'fig-joint' }));
  };
  g.append(leg(legs[0], -1));
  g.append(limb(X(0), Y(0), X(joints[0].hip[0]), Y(0), 30, 'fig-body'));
  g.append(leg(legs[1], 1));
  g.append(el('circle', { cx: f1(X(joints[0].hip[0])), cy: f1(Y(0)), r: 5, class: 'fig-joint' }));
  g.append(limb(X(0), Y(0), barX, barY, 12, 'fig-arm'));
  if (style !== 'press') g.append(el('circle', { cx: barX, cy: barY, r: 11, class: 'fig-grip' }));
  else g.append(el('circle', { cx: barX, cy: barY + 3, r: 8, class: 'fig-body-dot' }));
  g.append(el('circle', { cx: f1(X(0)), cy: f1(Y(0)), r: 7, class: 'fig-joint' }));

  // moment arm, from the shoulder to the centre of what it carries
  const cx = X(c.x), cy = Y(0);
  const dimY = style === 'press' ? cy - 66 : cy + 74;
  const dir = style === 'press' ? -1 : 1;
  g.append(
    el('line', { x1: f1(X(0)), y1: f1(cy + dir * 20), x2: f1(X(0)), y2: f1(dimY + dir * 8), class: 'fig-guide' }),
    el('line', { x1: f1(cx), y1: f1(cy + dir * 20), x2: f1(cx), y2: f1(dimY + dir * 8), class: 'fig-guide' }),
    el('line', { x1: f1(X(0) + 9), y1: f1(dimY), x2: f1(cx - 9), y2: f1(dimY), class: 'fig-dim' }),
    el('path', { d: `M${f1(X(0))} ${f1(dimY)}l11 -5v10z M${f1(cx)} ${f1(dimY)}l-11 -5v10z`, class: 'fig-dimhead' }),
    el('text', { x: f1((X(0) + cx) / 2), y: f1(dimY + (dir > 0 ? 24 : -12)), class: 'fig-dimtext' }, `${Math.round(c.x * heightM * 100)} cm`),
  );
  // centre of mass, the usual quartered disc
  const r = 11;
  g.append(el('g', { transform: `translate(${f1(cx)} ${f1(cy)})` },
    el('circle', { r, class: 'fig-com-bg' }),
    el('path', { d: `M0 0V${-r}A${r} ${r} 0 0 1 ${r} 0Z M0 0V${r}A${r} ${r} 0 0 1 ${-r} 0Z`, class: 'fig-com' }),
    el('circle', { r, class: 'fig-com-ring' })));

  // weight
  const wTop = style === 'press' ? cy + 24 : dimY + 40, wLen = 46;
  g.append(
    el('line', { x1: f1(cx), y1: f1(wTop), x2: f1(cx), y2: f1(wTop + wLen - 12), class: 'fig-weight' }),
    el('path', { d: `M${f1(cx)} ${f1(wTop + wLen)}l-8 -15h16z`, class: 'fig-dimhead' }),
  );
  if (bodyKg && style !== 'press') g.append(el('text', { x: f1(cx + 14), y: f1(wTop + wLen - 12), class: 'fig-note', 'text-anchor': 'start' }, `${Math.round(c.share * bodyKg)} kg`));

  // what the shoulders answer
  const R = 44, sxs = X(0);
  const up = style === 'press' ? 1 : -1;
  const a0 = style === 'press' ? 200 : 160, a1 = style === 'press' ? 95 : 265;
  const pt = (deg) => [sxs + R * Math.cos((deg * Math.PI) / 180), cy + R * Math.sin((deg * Math.PI) / 180)];
  const [ax, ay] = pt(a0), [bx, by] = pt(a1);
  g.append(el('path', { d: `M${f1(ax)} ${f1(ay)}A${R} ${R} 0 0 ${style === 'press' ? 0 : 1} ${f1(bx)} ${f1(by)}`, class: 'fig-torque' }));
  const tip = (deg, sense) => {
    const [x, y] = pt(deg); const t = ((deg + 90 * sense) * Math.PI) / 180;
    const p = (l, off) => `${f1(x + l * Math.cos(t) + off * Math.cos(t + Math.PI / 2))} ${f1(y + l * Math.sin(t) + off * Math.sin(t + Math.PI / 2))}`;
    return el('path', { d: `M${p(13, 0)}L${p(-3, 8)}L${p(-3, -8)}Z`, class: 'fig-torquehead' });
  };
  g.append(tip(a1, style === 'press' ? -1 : 1));
  if (bodyKg) g.append(el('text', { x: f1(sxs - 54), y: f1(cy - up * -34 - (up < 0 ? 10 : -22)), class: 'fig-note fig-note-you', 'text-anchor': 'end' }, `${Math.round(leverTorque(pose, bodyKg, heightM))} N·m`));

  const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, class: 'figure', role: 'img', 'aria-label': `${label}: ${Math.round(leverShare(pose) * 100)}% of the full lever` }, g);
  svg.feet = { x: X(legs[1].toe[0]), y: Y(legs[1].toe[1]) };
  return svg;
}

/** L-sit: same bookkeeping, with the hip as the joint that works. */
export function drawSit(pose, { label = '', share = 1, bodyKg = null, heightM = 1.75 } = {}) {
  const W = 720, H = 372, S = 520;
  const { joints } = layout(pose);
  const T = TABLES.mean.trunk.L / TABLES.mean.stature;
  const hx = 230, hy = 232;
  const g = el('g');
  g.append(el('line', { x1: 40, y1: 346, x2: W - 40, y2: 346, class: 'fig-floor' }));
  for (let x = 52; x < W - 40; x += 18) g.append(el('line', { x1: x, y1: 348, x2: x - 9, y2: 358, class: 'fig-hatch' }));
  const limb = (a, b, w, cls) => el('line', { x1: f1(a[0]), y1: f1(a[1]), x2: f1(b[0]), y2: f1(b[1]), 'stroke-width': w, class: cls });
  const legs = joints.length === 2 ? joints : [joints[0], joints[0]];
  const at = ([x, y]) => [hx + (x - T) * S, hy - y * S];
  legs.forEach((j, i) => {
    const cls = i ? 'fig-body' : 'fig-far';
    g.append(limb(at(j.ankle), at(j.toe), 9, cls), limb(at(j.knee), at(j.ankle), 15, cls), limb([hx, hy], at(j.knee), 21, cls));
  });
  const shoulder = [hx - 14, hy - T * S];
  g.append(limb([hx, hy], shoulder, 30, 'fig-body'));
  g.append(limb(shoulder, [hx - 4, 338], 12, 'fig-arm'));
  g.append(el('circle', { cx: hx, cy: hy, r: 7, class: 'fig-joint' }));

  // moment arm of the two legs, measured from the hip
  const own = layout(pose).parts.filter((p) => ['thigh', 'shank', 'foot'].includes(p.name));
  const m = own.reduce((t, p) => t + p.m, 0);
  const gx = own.reduce((t, p) => t + p.m * p.x, 0) / m - T, gy = own.reduce((t, p) => t + p.m * p.y, 0) / m;
  const cx = hx + gx * S, cy = hy - gy * S, dimY = hy - 74, r = 11;
  g.append(
    el('line', { x1: hx, y1: hy - 20, x2: hx, y2: dimY - 8, class: 'fig-guide' }),
    el('line', { x1: f1(cx), y1: f1(cy - 18), x2: f1(cx), y2: dimY - 8, class: 'fig-guide' }),
    el('line', { x1: hx + 9, y1: dimY, x2: f1(cx - 9), y2: dimY, class: 'fig-dim' }),
    el('path', { d: `M${hx} ${dimY}l11 -5v10z M${f1(cx)} ${dimY}l-11 -5v10z`, class: 'fig-dimhead' }),
    el('text', { x: f1((hx + cx) / 2), y: dimY - 12, class: 'fig-dimtext' }, `${Math.round(gx * heightM * 100)} cm`),
    el('g', { transform: `translate(${f1(cx)} ${f1(cy)})` },
      el('circle', { r, class: 'fig-com-bg' }), el('path', { d: `M0 0V${-r}A${r} ${r} 0 0 1 ${r} 0Z M0 0V${r}A${r} ${r} 0 0 1 ${-r} 0Z`, class: 'fig-com' }), el('circle', { r, class: 'fig-com-ring' })),
    el('line', { x1: f1(cx), y1: f1(cy + 24), x2: f1(cx), y2: f1(cy + 58), class: 'fig-weight' }),
    el('path', { d: `M${f1(cx)} ${f1(cy + 70)}l-8 -15h16z`, class: 'fig-dimhead' }),
  );
  if (bodyKg) g.append(el('text', { x: f1(cx + 16), y: f1(cy + 62), class: 'fig-note', 'text-anchor': 'start' }, `${Math.round((m / 100) * bodyKg)} kg`));
  return el('svg', { viewBox: `0 0 ${W} ${H}`, class: 'figure', role: 'img', 'aria-label': `${label}: ${Math.round(share * 100)}% of the full L-sit` }, g);
}
