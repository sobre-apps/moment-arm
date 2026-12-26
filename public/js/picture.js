// The line as an image to keep or send: drawn here, never uploaded.

import { monthYear } from './words.js';

const INK = { back: '#dfe4e2', panel: '#f6f8f7', text: '#1b292e', soft: '#4d5d62', hair: '#bcc6c3', you: '#0c6a4e', load: '#b83420', bar: '#e7a913' };
const W = 1080, H = 1350, M = 72;

export function draw(canvas, r, headline, name) {
  canvas.width = W; canvas.height = H;
  const c = canvas.getContext('2d');
  const text = (s, x, y, font, colour, align = 'left') => { c.font = font; c.fillStyle = colour; c.textAlign = align; c.fillText(s, x, y); return c.measureText(s).width; };
  c.fillStyle = INK.back; c.fillRect(0, 0, W, H);

  c.fillStyle = INK.text; c.fillRect(M, 70, W - 2 * M, 12);
  text(r.fam.name, M, 152, "650 44px 'Sofia Sans'", INK.text);
  const big = headline.big.length > 6 ? 230 : 290;
  const w = text(headline.big, M - 8, 152 + big * 0.86, `800 ${big}px 'Sofia Bar'`, INK.you);
  const after = M + w + 14, room = W - M - after;
  c.font = "600 62px 'Sofia Bar'";
  if (c.measureText(headline.rest).width < room) text(headline.rest, after, 152 + big * 0.86, "600 62px 'Sofia Bar'", INK.text);
  else text(headline.rest, M, 152 + big * 0.86 + 76, "600 62px 'Sofia Bar'", INK.text);

  const top = 560, bottom = H - 230, left = M, right = W - M;
  c.fillStyle = INK.panel; c.beginPath(); c.roundRect(left, top, right - left, bottom - top, 12); c.fill();
  const t0 = r.points[0].t, t1 = r.last.t + (r.last.t - t0) * 0.04 + 1;
  const best = r.points.filter((p) => p.best), all = [...best.map((p) => p.value), ...r.line.map((p) => p.value)];
  const next = r.next ? r.next.at : 0;
  const hi = Math.max(...all, next) * 1.05, lo = Math.min(...all) * 0.95;
  const x = (t) => left + 36 + ((t - t0) / (t1 - t0)) * (right - left - 72), y = (v) => bottom - 34 - ((v - lo) / (hi - lo)) * (bottom - top - 90);
  c.save(); c.beginPath(); c.rect(left, top, right - left, bottom - top); c.clip();
  const early = r.line[Math.floor(r.line.length * 0.3)]?.value ?? 0;
  let lastY = Infinity;
  for (const m of r.marks) {
    if (m.at < lo || m.at > hi) continue;
    const py = y(m.at);
    c.strokeStyle = INK.load; c.lineWidth = 2.5; c.setLineDash(m.rule ? [2, 12] : []); c.lineCap = 'round';
    c.beginPath(); c.moveTo(left + 28, py); c.lineTo(right - 28, py); c.stroke(); c.setLineDash([]);
    if (lastY - py < 36) continue;
    lastY = py;
    const start = m.at > early * 1.02;
    text(m.name, start ? left + 30 : right - 30, py - 12, "700 30px 'Sofia Sans'", INK.load, start ? 'left' : 'right');
  }
  for (const p of best) { c.beginPath(); c.arc(x(p.t), y(p.value), 6.5, 0, 7); c.fillStyle = INK.panel; c.fill(); c.globalAlpha = 0.25 + 0.6 * p.shade; c.fillStyle = INK.you; c.fill(); c.globalAlpha = 1; c.strokeStyle = INK.you; c.lineWidth = 2; c.stroke(); }
  for (const [width, colour, alpha] of [[17, INK.panel, 0.7], [10, INK.you, 1]]) {
    c.globalAlpha = alpha; c.strokeStyle = colour; c.lineWidth = width; c.lineJoin = 'round'; c.beginPath();
    r.line.forEach((p, i) => (i ? c.lineTo(x(p.t), y(p.value)) : c.moveTo(x(p.t), y(p.value)))); c.stroke(); c.globalAlpha = 1;
  }
  c.restore();

  text(`${monthYear(t0)} to ${monthYear(r.last.t)}`, M, bottom + 58, "500 34px 'Sofia Sans'", INK.soft);
  text(name, W - M, bottom + 58, "500 34px 'Sofia Sans'", INK.soft, 'right');
  // the mark: a bar, a body, its centre of mass
  const lx = M, ly = H - 92;
  c.lineCap = 'round'; c.lineJoin = 'round'; c.lineWidth = 9;
  c.strokeStyle = INK.bar; c.beginPath(); c.moveTo(lx + 4, ly - 26); c.lineTo(lx + 88, ly - 26); c.stroke();
  c.strokeStyle = INK.text; c.beginPath(); c.moveTo(lx + 22, ly - 24); c.lineTo(lx + 22, ly + 4); c.lineTo(lx + 78, ly + 4); c.stroke();
  c.fillStyle = INK.load; c.beginPath(); c.arc(lx + 53, ly + 4, 9, 0, 7); c.fill();
  text('Moment Arm for Hevy', lx + 112, ly + 6, "800 46px 'Sofia Bar'", INK.text);
  return canvas;
}

/** Hands the picture to the phone's share sheet when there is one, or saves it. */
export async function picture(r, headline, name) {
  await Promise.all(["800 100px 'Sofia Bar'", "600 62px 'Sofia Bar'", "700 30px 'Sofia Sans'", "500 34px 'Sofia Sans'"].map((f) => document.fonts.load(f)));
  const canvas = draw(document.createElement('canvas'), r, headline, name);
  const blob = await new Promise((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error('empty'))), 'image/png'));
  const file = new File([blob], `${r.fam.id}-${new Date(r.last.t).toISOString().slice(0, 10)}.png`, { type: 'image/png' });
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return 'Shared'; } catch (e) { if (e.name === 'AbortError') return 'Save as a picture'; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = file.name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  return 'Saved';
}
