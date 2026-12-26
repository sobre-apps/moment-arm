import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handle, seal, unseal } from '../server/app.js';
import { mockHevy } from './help/mock-hevy.js';
import { connect, library, loadAthlete, saveRoutine } from '../public/js/hevy.js';
import { family } from '../public/js/catalog.js';
import { exerciseName } from '../public/js/words.js';

/** A browser small enough for these tests: it keeps cookies and follows our redirects. */
function visitor(env, origin = 'https://moment-arm.test') {
  const jar = new Map();
  const ask = async (path, init = {}) => {
    const headers = new Headers(init.headers); if (jar.size) headers.set('cookie', [...jar].map(([k, v]) => `${k}=${v}`).join('; '));
    const res = await handle(new Request(origin + path, { ...init, headers }), env);
    for (const c of res?.headers.getSetCookie() || []) {
      const [pair, ...rest] = c.split('; '); const i = pair.indexOf('=');
      assert.ok(rest.includes('HttpOnly') && rest.includes('Secure') && rest.includes('SameSite=Lax'), 'cookie flags: ' + rest.join(' '));
      if (rest.includes('Max-Age=0')) jar.delete(pair.slice(0, i)); else jar.set(pair.slice(0, i), pair.slice(i + 1));
    }
    return res;
  };
  return { ask, jar };
}
async function signedIn(options, extra = {}) {
  const hevy = mockHevy(options); const base = await hevy.listen();
  const env = { HEVY_CLIENT_ID: 'id', HEVY_CLIENT_SECRET: 'secret', HEVY_WEB: base, HEVY_API: base, ...extra };
  const v = visitor(env);
  const out = await v.ask('/login');
  const to = new URL(out.headers.get('location'));
  assert.equal(to.searchParams.get('redirect_uri'), 'https://moment-arm.test/oauth/callback');
  const hop = await fetch(to, { redirect: 'manual' });
  const back = new URL(hop.headers.get('location'));
  return { hevy, env, v, back };
}

test('sign in, read, write, sign out', async () => {
  const { hevy, v, back } = await signedIn();
  try {
    const res = await v.ask(back.pathname + back.search);
    assert.equal(res.headers.get('location'), '/');
    assert.ok(![...v.jar.values()].join('').includes('acc-'), 'the token is not readable in the cookie');
    const s = await (await v.ask('/api/session')).json();
    assert.deepEqual(s, { connected: true, username: 'bar_athlete' });
    const t = await (await v.ask('/api/v1/exercise_templates?page=1&pageSize=100')).json();
    assert.ok(t.exercise_templates.length > 10);
    const routine = { routine: { title: 'x', exercises: [{ exercise_template_id: '1B2B1E7C', sets: [{ type: 'normal', reps: 5, weight_kg: null, duration_seconds: null, distance_meters: null }] }] } };
    const post = (origin) => v.ask('/api/v1/routines', { method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify(routine) });
    assert.equal((await post('https://elsewhere.test')).status, 403, 'another site cannot write');
    assert.equal((await post('https://moment-arm.test')).status, 201);
    assert.equal(hevy.log.routines.length, 1);
    await v.ask('/logout');
    assert.equal(v.jar.size, 0);
    assert.equal((await v.ask('/api/v1/user/info')).status, 401);
  } finally { hevy.server.close(); }
});

test('a forged return is refused', async () => {
  const { hevy, v, back } = await signedIn();
  try {
    const res = await v.ask('/oauth/callback?code=' + back.searchParams.get('code') + '&state=guess');
    assert.equal(res.headers.get('location'), '/?again');
    assert.equal((await (await v.ask('/api/session')).json()).connected, false);
  } finally { hevy.server.close(); }
});

test('the hourly token is renewed once, in one place', async () => {
  const { hevy, v, back } = await signedIn({ life: 600 }); // shorter than the 15 minutes we want in hand
  try {
    await v.ask(back.pathname + back.search);
    const s = await (await v.ask('/api/session')).json();
    assert.equal(s.connected, true); assert.equal(hevy.log.refreshed, 1);
    assert.equal((await v.ask('/api/v1/user/info')).status, 200);
  } finally { hevy.server.close(); }
});

test('only the listed requests go through', async () => {
  const { hevy, v, back } = await signedIn();
  try {
    await v.ask(back.pathname + back.search);
    for (const p of ['/api/v1/workouts', '/api/v1/routines', '/api/v1/exercise_history/../workouts', '/api/v1/pinned_notes', '/api/v1/webhooks']) {
      const res = await v.ask(p); assert.equal(res.status, 404, p);
    }
    assert.equal((await v.ask('/api/v1/user/info', { method: 'DELETE' })).status, 404);
    assert.equal(await handle(new Request('https://moment-arm.test/index.html'), {}), null, 'files are left to the host');
  } finally { hevy.server.close(); }
});

test('a cookie sealed with one client secret is useless with another', async () => {
  const { hevy, env, v, back } = await signedIn();
  try {
    await v.ask(back.pathname + back.search);
    const other = visitor({ ...env, HEVY_CLIENT_SECRET: 'rotated' }); for (const [k, x] of v.jar) other.jar.set(k, x);
    assert.equal((await (await other.ask('/api/session')).json()).connected, false);
    assert.equal((await (await v.ask('/api/session')).json()).connected, true);
  } finally { hevy.server.close(); }
});

test('sealed cookies cannot be read or changed without the key', async () => {
  const box = await seal({ a: 'token' }, 'key one');
  assert.deepEqual(await unseal(box, 'key one'), { a: 'token' });
  assert.equal(await unseal(box, 'key two'), null);
  assert.equal(await unseal(box.slice(0, -3) + 'AAA', 'key one'), null);
});

test('without keys the page still opens, just not connected', async () => {
  const v = visitor({});
  assert.deepEqual(await (await v.ask('/api/session')).json(), { connected: false, ready: false });
  assert.equal((await v.ask('/login')).headers.get('location'), '/?setup');
});

test('the page reads the log and saves a session, creating the exercise it needs', async () => {
  const { hevy, v, back } = await signedIn();
  const real = globalThis.fetch;
  try {
    await v.ask(back.pathname + back.search);
    globalThis.fetch = (to, init = {}) => (typeof to === 'string' && to.startsWith('api')
      ? v.ask('/' + to, { ...init, headers: { ...init.headers, origin: 'https://moment-arm.test' } }) : real(to, init));
    const athlete = await loadAthlete(await connect());
    assert.ok(Object.values(athlete.history).some((sets) => sets.length > 0));
    const fam = family('front-lever');
    await saveRoutine({
      parts: [{ fam, plan: [{ variation: 'half', sets: 3, seconds: 4, rest: 150 }] }], title: 'Front lever, next session',
      missing: [{ fam, v: 'half' }], templateFor: (f, id) => athlete.library[`${f.id}/${id}`], nameOf: exerciseName, athlete,
    });
    assert.equal(hevy.log.templates[0].title, 'Half lay front lever');
    assert.equal(hevy.log.routines[0].exercises[0].exercise_template_id, hevy.log.templates[0].id);
  } finally { globalThis.fetch = real; hevy.server.close(); }
});

test('a variation nobody logged borrows the pull-up before the chin-up', () => {
  const all = library([
    { id: 'c', title: 'Chin Up (Weighted)', type: 'bodyweight_weighted' }, { id: 'p', title: 'Pull Up (Weighted)', type: 'bodyweight_weighted' },
    { id: 'chin', title: 'Chin Up', type: 'reps_only' },
  ]);
  assert.deepEqual(all, { 'pull/weighted': 'p', 'pull/chin': 'chin' });
});
