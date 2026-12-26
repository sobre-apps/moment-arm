// The body you can move: drag the feet, or use the slider, and watch the load.

import { h } from './dom.js';
import { drawLever, drawSit, poseAt } from './figure.js';
import { leverShare, legsShare, leverTorque, carried } from './body.js';

const STYLE = { 'front-lever': 'hang', 'back-lever': 'skin', planche: 'press' };

/**
 * fam: a hold family. start: id of the variation shown first.
 * Returns the element; el.go(id) moves to a variation.
 */
export function leverPanel({ fam, start, bodyKg = 75, heightM = 1.75, onHeight = null, compact = false }) {
  const rungs = fam.variations.filter((v) => !v.optional);
  let x = Math.max(0, rungs.findIndex((v) => v.id === start));
  const sit = fam.id === 'l-sit';
  const stage = h('div.stage');
  const big = h('strong');
  const name = h('span');
  const small = h('p.panel-note');
  const slider = h('input', { type: 'range', min: 0, max: (rungs.length - 1) * 100, step: 1, value: x * 100, 'aria-label': `How far the legs are, from ${rungs[0].name.toLowerCase()} to full` });
  const chips = rungs.map((v, i) => h('button.chip', { type: 'button', onclick: () => glide(i) }, v.name));

  function describe() {
    const pose = poseAt(rungs, x);
    const share = sit ? legsShare(pose) : leverShare(pose);
    const i = Math.round(x), near = Math.abs(x - i) < 0.04;
    const label = near ? rungs[i].name : `Between ${rungs[Math.floor(x)].name.toLowerCase()} and ${rungs[Math.ceil(x)].name.toLowerCase()}`;
    stage.replaceChildren(sit ? drawSit(pose, { label, share, bodyKg, heightM }) : drawLever(pose, { style: STYLE[fam.id], bodyKg, heightM, label }));
    big.textContent = `${Math.round(share * 100)}%`;
    name.textContent = ` of ${fam.whole}`;
    chips.forEach((c, k) => c.setAttribute('aria-pressed', String(near && k === i)));
    slider.setAttribute('aria-valuetext', `${label}, ${Math.round(share * 100)}% of ${fam.whole}`);
    if (!sit) {
      const arm = Math.round(carried(pose).x * heightM * 100);
      const plate = Math.round(leverTorque(pose, bodyKg, heightM) / 9.81 / 0.7);
      small.textContent = compact
        ? `${label}: your weight hangs ${arm} cm from your shoulders.`
        : `${label}: ${Math.round(carried(pose).share * bodyKg)} kg of you, ${arm} cm from the shoulders. Like holding ${plate} kg out at arm’s length.`;
    } else {
      small.textContent = `${label}: your hips hold the legs out in front. The straighter they are, the further their weight.`;
    }
  }
  let anim = 0;
  function glide(to) {
    cancelAnimationFrame(anim);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { x = to; slider.value = x * 100; describe(); return; }
    const from = x, t0 = performance.now(), length = 350 + 250 * Math.abs(to - from);
    const step = (now) => {
      const t = Math.min(1, (now - t0) / length), k = t * t * (3 - 2 * t);
      x = from + (to - from) * k; slider.value = x * 100; describe();
      if (t < 1) anim = requestAnimationFrame(step);
    };
    anim = requestAnimationFrame(step);
  }
  slider.addEventListener('input', () => { cancelAnimationFrame(anim); x = slider.value / 100; describe(); });

  // Dragging the feet away from the body is the same thing as the slider.
  let grip = null;
  stage.addEventListener('pointerdown', (e) => { grip = { at: e.clientX, x, w: stage.clientWidth }; stage.setPointerCapture(e.pointerId); cancelAnimationFrame(anim); });
  stage.addEventListener('pointermove', (e) => {
    if (!grip) return;
    x = Math.min(rungs.length - 1, Math.max(0, grip.x + ((e.clientX - grip.at) / grip.w) * 5.2));
    slider.value = x * 100; describe();
  });
  for (const ev of ['pointerup', 'pointercancel']) stage.addEventListener(ev, () => { grip = null; });

  const height = onHeight
    ? h('label.height', 'Your height ', h('input', { type: 'number', min: 120, max: 220, step: 1, value: Math.round(heightM * 100), inputMode: 'numeric', onchange: (e) => {
      const cm = Math.min(220, Math.max(120, Number(e.target.value) || 175)); e.target.value = cm; heightM = cm / 100; onHeight(heightM); describe();
    } }), ' cm')
    : null;

  describe();
  const root = h('div.lever-panel' + (compact ? '.compact' : ''),
    stage,
    h('div.lever-read', h('p.lever-big', big, name), small, slider, h('div.chips', { role: 'group', 'aria-label': 'Variations' }, chips), height));
  root.go = (id) => glide(Math.max(0, rungs.findIndex((v) => v.id === id)));
  return root;
}
