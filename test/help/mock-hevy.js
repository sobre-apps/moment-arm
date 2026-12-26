// A stand-in for hevy.com and api.hevyapp.com, following their published reference.
import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { sample } from '../../public/js/sample.js';

export function mockHevy({ now = Date.now(), life = 3600, routineLimit = false, athlete = sample(now) } = {}) {
  const log = { requests: [], routines: [], templates: [], refreshed: 0 };
  const codes = new Set(), access = new Map(), refresh = new Set();
  const page = (list, q, key, max) => {
    const size = Number(q.get('pageSize') || max), n = Number(q.get('page') || 1);
    if (size > max || size < 1 || n < 1) return [400, { error: 'Invalid page size' }];
    const count = Math.max(1, Math.ceil(list.length / size));
    return [200, { page: n, page_count: count, [key]: list.slice((n - 1) * size, n * size) }];
  };
  const grant = () => {
    const a = 'acc-' + randomUUID(), r = 'ref-' + randomUUID();
    access.set(a, Date.now() + life * 1000); refresh.add(r);
    return { access_token: a, token_type: 'Bearer', expires_in: life, refresh_token: r };
  };
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://mock');
    let body = ''; for await (const c of req) body += c;
    log.requests.push(req.method + ' ' + url.pathname);
    const send = (status, data) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(data === undefined ? '' : JSON.stringify(data)); };

    if (url.pathname === '/oauth/authorize') {
      const back = new URL(url.searchParams.get('redirect_uri')); const code = randomUUID(); codes.add(code);
      back.searchParams.set('code', code); back.searchParams.set('state', url.searchParams.get('state'));
      res.writeHead(302, { location: back.toString() }); res.end(); return;
    }
    if (url.pathname === '/api/token') {
      const f = new URLSearchParams(body);
      if (f.get('client_id') !== 'id' || f.get('client_secret') !== 'secret') return send(401, { error: 'invalid_client' });
      if (f.get('grant_type') === 'authorization_code') {
        if (!codes.delete(f.get('code'))) return send(400, { error: 'invalid_grant' });
        return send(200, { ...grant(), user_id: 'u1', username: 'bar_athlete', profile_pic: null });
      }
      if (!refresh.delete(f.get('refresh_token'))) return send(400, { error: 'invalid_grant' });
      log.refreshed++; return send(200, grant());
    }
    const token = (req.headers.authorization || '').replace('Bearer ', '');
    if (!(access.get(token) > Date.now())) return send(401, { error: 'Unauthorized' });
    if (url.pathname === '/v1/user/info') return send(200, { data: { id: 'u1', username: 'bar_athlete', name: 'Bar Athlete', url: 'https://hevy.com/user/bar_athlete', weight_unit: 'kg', distance_unit: 'kilometers', is_pro: false } });
    const library = [...athlete.templates, { id: '79D0BB3A', title: 'Bench Press (Barbell)', type: 'weight_reps', is_custom: false }, ...log.templates];
    if (url.pathname === '/v1/exercise_templates' && req.method === 'GET') return send(...page(library, url.searchParams, 'exercise_templates', 100));
    if (url.pathname === '/v1/body_measurements') return send(...page(athlete.weights, url.searchParams, 'body_measurements', 10));
    const h = url.pathname.match(/^\/v1\/exercise_history\/(.+)$/);
    if (h) return send(200, { exercise_history: athlete.history[h[1]] || [] });
    if (url.pathname === '/v1/routines' && req.method === 'POST') {
      if (routineLimit) return send(403, { error: 'routine_limit_exceeded', message: 'Routine limit exceeded. Free accounts can have up to 4 routines.' });
      const r = JSON.parse(body).routine;
      const ok = r && typeof r.title === 'string' && Array.isArray(r.exercises) && r.exercises.every((e) => library.some((t) => t.id === e.exercise_template_id)
        && Array.isArray(e.sets) && e.sets.every((s) => ['warmup', 'normal', 'failure', 'dropset'].includes(s.type)
          && [s.reps, s.duration_seconds, s.distance_meters].every((v) => v === null || Number.isInteger(v)) && (s.weight_kg === null || typeof s.weight_kg === 'number')));
      if (!ok) return send(400, { error: 'Invalid request body' });
      log.routines.push(r); return send(201, { routine: [{ id: randomUUID(), ...r }] });
    }
    if (url.pathname === '/v1/exercise_templates' && req.method === 'POST') {
      const e = JSON.parse(body).exercise; const id = randomUUID();
      if (!e?.title || !['weight_reps', 'reps_only', 'bodyweight_reps', 'bodyweight_assisted_reps', 'duration', 'weight_duration', 'distance_duration', 'short_distance_weight'].includes(e.exercise_type)) return send(400, { error: { issues: [{ code: 'invalid_enum_value' }], name: 'ZodError' } });
      // As seen on 26 December 2026: the answer is the bare id, and the type comes back under another name.
      const type = { bodyweight_reps: 'bodyweight_weighted', bodyweight_assisted_reps: 'bodyweight_assisted' }[e.exercise_type] || e.exercise_type;
      log.templates.push({ id, title: e.title, type, is_custom: true });
      res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' }); res.end(id); return;
    }
    return send(404, { error: 'not found' });
  });
  return { server, log, listen: () => new Promise((ok) => server.listen(0, '127.0.0.1', () => ok(`http://127.0.0.1:${server.address().port}`))) };
}
