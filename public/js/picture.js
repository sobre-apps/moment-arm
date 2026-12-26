// Images to keep or send, one line or a whole year: drawn here, never uploaded.

import { monthYear } from './words.js';

const INK = { back: '#dfe4e2', panel: '#f6f8f7', text: '#1b292e', soft: '#4d5d62', hair: '#bcc6c3', you: '#0c6a4e', load: '#b83420', bar: '#e7a913' };
const W = 1080, H = 1350, M = 72;

/** An empty sheet, a way to write on it, and the signature at the bottom. */
function sheet(canvas) {
  canvas.width = W; canvas.height = H;
  const c = canvas.getContext('2d');
  const text = (s, x, y, font, colour, align = 'left') => { c.font = font; c.fillStyle = colour; c.textAlign = align; c.fillText(s, x, y); return c.measureText(s).width; };
  c.fillStyle = INK.back; c.fillRect(0, 0, W, H);
  c.fillStyle = INK.text; c.fillRect(M, 70, W - 2 * M, 12);
  // the mark: a bar, a body, its centre of mass
  const lx = M, ly = H - 92;
  c.lineCap = 'round'; c.lineJoin = 'round'; c.lineWidth = 9;
  c.strokeStyle = INK.bar; c.beginPath(); c.moveTo(lx + 4, ly - 26); c.lineTo(lx + 88, ly - 26); c.stroke();
  c.strokeStyle = INK.text; c.beginPath(); c.moveTo(lx + 22, ly - 24); c.lineTo(lx + 22, ly + 4); c.lineTo(lx + 78, ly + 4); c.stroke();
  c.fillStyle = INK.load; c.beginPath(); c.arc(lx + 53, ly + 4, 9, 0, 7); c.fill();
  text('Moment Arm for Hevy', lx + 112, ly + 6, "800 46px 'Sofia Bar'", INK.text);
  return { c, text };
}

/** A year of training: every line, from where it stood to where it stands. */
export function drawYear(canvas, y, name) {
  const { c, text } = sheet(canvas);
  text(y.title, M - 6, 286, "800 230px 'Sofia Bar'", INK.you);
  text(name, W - M, 152, "500 34px 'Sofia Sans'", INK.soft, 'right');
  const key = [y.rows.some((r) => /%$/.test(r.to)) && '%: of the full position', y.rows.some((r) => /^\+/.test(r.to)) && '+: plates, for one rep'].filter(Boolean);
  key.forEach((k, i) => text(k, W - M, H - 92 + (i - key.length + 1) * 36, "500 28px 'Sofia Sans'", INK.soft, 'right'));
  const rows = y.rows.slice(0, 7), top = 346, foot = H - 176, gap = 22;
  const each = Math.min(230, (foot - top - gap * (rows.length - 1)) / rows.length);
  rows.forEach((r, i) => {
    const y0 = top + i * (each + gap), base = y0 + each;
    const x = (k) => M + k * (W - 2 * M), v = (k) => base - 5 - k * (each - 30);
    c.beginPath(); r.path.forEach(([a, b], k) => (k ? c.lineTo(x(a), v(b)) : c.moveTo(x(a), v(b))));
    c.strokeStyle = INK.you; c.lineWidth = 8; c.stroke();
    c.lineTo(x(r.path.at(-1)[0]), base); c.lineTo(x(r.path[0][0]), base); c.closePath();
    c.globalAlpha = 0.16; c.fillStyle = INK.you; c.fill(); c.globalAlpha = 1;
    c.strokeStyle = INK.hair; c.lineWidth = 2; c.beginPath(); c.moveTo(M, base); c.lineTo(W - M, base); c.stroke();
    // Words sit where most lines are still low. The halo is for the ones that are not.
    let at = M;
    for (const [s, font, colour, space] of [[r.name, "650 38px 'Sofia Sans'", INK.text, 26], [r.from ? `${r.from} to` : r.since, "600 42px 'Sofia Bar'", INK.soft, 12], [r.to, "800 58px 'Sofia Bar'", INK.you, 0]]) {
      c.font = font; c.textAlign = 'left'; c.strokeStyle = INK.back; c.lineWidth = 12; c.strokeText(s, at, y0 + 42);
      at += text(s, at, y0 + 42, font, colour) + space;
    }
  });
  return canvas;
}

export function draw(canvas, r, headline, name) {
  const { c, text } = sheet(canvas);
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
  return canvas;
}

/** Hands the picture to the phone's share sheet when there is one, or saves it. */
async function hand(paint, fileName, label) {
  await Promise.all(["800 100px 'Sofia Bar'", "600 62px 'Sofia Bar'", "700 30px 'Sofia Sans'", "500 34px 'Sofia Sans'"].map((f) => document.fonts.load(f)));
  const canvas = paint(document.createElement('canvas'));
  const blob = await new Promise((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error('empty'))), 'image/png'));
  const file = new File([blob], fileName, { type: 'image/png' });
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return 'Shared'; } catch (e) { if (e.name === 'AbortError') return label; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = file.name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  return 'Saved';
}

export const picture = (r, headline, name, label) => hand((c) => draw(c, r, headline, name), `${r.fam.id}-${new Date(r.last.t).toISOString().slice(0, 10)}.png`, label);
export const yearPicture = (y, name, label) => hand((c) => drawYear(c, y, name), `moment-arm-${y.title.toLowerCase().replace(/\s+/g, '-')}.png`, label);
