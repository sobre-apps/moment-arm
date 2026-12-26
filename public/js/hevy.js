// Talks to our own small server, which holds the Hevy tokens in a sealed cookie and
// passes on a short list of requests. Nothing is kept on the way.

import { keep } from './dom.js';
import { recognise } from './catalog.js';
import { toRoutine } from './plan.js';

const say = { 401: 'The connection to Hevy has expired. Connect again.', 403: null, 429: 'Hevy is asking us to slow down. Wait five minutes and try again.' };

const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function call(path, body, tries = 0) {
  const res = await fetch('api' + path, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {});
  // Reading can wait its turn. Writing is never sent twice.
  if (res.status === 429 && !body && tries < 3) { await wait([4000, 12000, 30000][tries]); return call(path, body, tries + 1); }
  // Hevy answers in JSON, except for a new exercise: there it sends back the bare id.
  const text = await res.text();
  let data = text;
  try { data = JSON.parse(text); } catch { /* plain text, keep it */ }
  if (res.ok) return data === '' ? null : data;
  const reason = [data?.message, data?.error].find((x) => typeof x === 'string');
  throw Object.assign(new Error(say[res.status] || reason || `Hevy answered with an error (${res.status}). Try again in a moment.`), { status: res.status });
}

/** Are we connected? Never throws: the page also works without a server. */
export async function connect() {
  try {
    const res = await fetch('api/session');
    if (!res.ok || !/json/.test(res.headers.get('content-type') || '')) return null;
    const s = await res.json();
    return s.connected ? s : null;
  } catch { return null; }
}

async function pages(path, key, size, limit = 40) {
  const first = await call(`${path}?page=1&pageSize=${size}`);
  const rest = [];
  for (let p = 2; p <= Math.min(first.page_count, limit); p++) rest.push(p);
  const more = await pool(rest, 4, (p) => call(`${path}?page=${p}&pageSize=${size}`));
  return [first, ...more].flatMap((x) => x[key] || []);
}

/** Runs jobs a few at a time, in order. */
async function pool(items, width, job) {
  const out = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(width, items.length) }, async () => {
    while (next < items.length) { const i = next++; out[i] = await job(items[i], i); }
  }));
  return out;
}

export async function loadAthlete(session, progress) {
  const [info, templates, weights] = await Promise.all([
    call('/v1/user/info'),
    pages('/v1/exercise_templates', 'exercise_templates', 100),
    pages('/v1/body_measurements', 'body_measurements', 10, 30).catch(() => []),
  ]);
  // Only calisthenics is asked for. The rest of the log never leaves Hevy.
  const overrides = keep.get('overrides', {});
  const wanted = templates.filter((t) => recognise(t.title, t.type) || overrides[t.id]);
  const history = {};
  let done = 0;
  await pool(wanted, 8, async (t) => {
    // An exercise never logged may come back as "not found" rather than as an empty list.
    const r = await call(`/v1/exercise_history/${encodeURIComponent(t.id)}`).catch((e) => { if (e.status === 404) return {}; throw e; });
    history[t.id] = r.exercise_history || [];
    progress?.(`Reading your bodyweight sets from Hevy: ${++done} of ${wanted.length} exercises`);
  });
  return { sample: false, user: info.data || info, templates: wanted, history, weights, library: library(templates) };
}

/** For a variation nobody logged yet: which of the account's exercises to use. */
export function library(templates) {
  const out = {};
  // "Weighted" and "assisted" mean the pull-up first, and the chin-up only if there is nothing else.
  const chin = (t) => /chin/i.test(t.title) ? 1 : 0;
  for (const t of [...templates].sort((a, b) => chin(a) - chin(b))) {
    const r = recognise(t.title, t.type);
    if (r && !r.off) out[`${r.family}/${r.variation}`] ??= t.id;
  }
  return out;
}

const MUSCLE = { planche: 'shoulders', 'l-sit': 'abdominals', 'one-leg': 'quadriceps', 'push-up': 'chest', hspu: 'shoulders', dip: 'chest' };

/** parts: [{ fam, plan }]. missing: [{ fam, v }], exercises the account does not have yet. */
export async function saveRoutine({ parts, title, missing, templateFor, nameOf, athlete }) {
  // The page may have been open for hours: make sure the connection is still good.
  if (!(await connect())) throw new Error(say[401]);
  for (const { fam, v } of missing) {
    const variation = fam.variations.find((x) => x.id === v);
    const r = await call('/v1/exercise_templates', { exercise: {
      title: nameOf(fam, v), equipment_category: 'none',
      exercise_type: fam.kind === 'hold' ? 'duration' : variation.added ? 'bodyweight_reps' : variation.assist ? 'bodyweight_assisted_reps' : 'reps_only',
      muscle_group: MUSCLE[fam.id] || 'lats', other_muscles: [],
    } });
    athlete.library[`${fam.id}/${v}`] = String(r?.id ?? r);
  }
  return call('/v1/routines', toRoutine(parts, templateFor, title, 'From Moment Arm. Stop each set before your form goes.'));
}
