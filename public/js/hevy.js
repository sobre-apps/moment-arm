// Talks to our own small server, which holds the Hevy tokens in a sealed cookie and
// passes on a short list of requests. Nothing is kept on the way.

import { keep } from './dom.js';
import { recognise } from './catalog.js';
import { toRoutine } from './plan.js';

const say = { 401: 'The connection to Hevy has expired. Connect again.', 403: null, 429: 'Hevy is asking us to slow down. Wait five minutes and try again.' };

async function call(path, body) {
  const res = await fetch('api' + path, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {});
  if (res.ok) return res.status === 204 ? null : res.json();
  const detail = await res.json().catch(() => ({}));
  throw Object.assign(new Error(say[res.status] || detail.message || detail.error || `Hevy answered with an error (${res.status}). Try again in a moment.`), { status: res.status });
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
  await pool(wanted, 5, async (t) => {
    const r = await call(`/v1/exercise_history/${encodeURIComponent(t.id)}`);
    history[t.id] = r.exercise_history || [];
    progress?.(`Reading your bodyweight sets from Hevy: ${++done} of ${wanted.length} exercises`);
  });
  const library = {};
  for (const t of templates) {
    const r = recognise(t.title, t.type);
    if (r && !r.off) library[`${r.family}/${r.variation}`] ??= t.id;
  }
  return { sample: false, user: info.data || info, templates: wanted, history, weights, library };
}

export async function saveRoutine({ plan, title, family, missing, templateFor, nameOf, athlete }) {
  // The page may have been open for hours: make sure the connection is still good.
  if (!(await connect())) throw new Error(say[401]);
  const made = {};
  for (const v of missing) {
    const r = await call('/v1/exercise_templates', { exercise: {
      title: nameOf(v), exercise_type: family.kind === 'hold' ? 'duration' : 'reps_only', equipment_category: 'none',
      muscle_group: { planche: 'shoulders', 'l-sit': 'abdominals', 'one-leg': 'quadriceps', 'push-up': 'chest', hspu: 'shoulders', dip: 'chest' }[family.id] || 'lats', other_muscles: [],
    } });
    made[v] = typeof r === 'string' || typeof r === 'number' ? String(r) : r.id;
    athlete.library[`${family.id}/${v}`] = made[v];
  }
  const body = toRoutine(plan, (v) => made[v] || templateFor(v), title, 'From Moment Arm. Stop each set before your form goes.');
  return call('/v1/routines', body);
}
