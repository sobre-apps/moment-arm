// The whole server: sign in with Hevy, and pass on a short list of requests.
// Written against web standards only (Request, Response, crypto), so it runs on
// Node, Deno, Cloudflare and the like. It has no database and writes no logs:
// the tokens live in the visitor's own browser, sealed with a key only we hold.

const WEB = 'https://hevy.com';
const API = 'https://api.hevyapp.com';
const PART = 3600; // characters per cookie, browsers stop at about 4096

const b64 = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

async function sealKey(secret) {
  const raw = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret));
  return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
}
export async function seal(value, secret) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = new TextEncoder().encode(JSON.stringify(value));
  const box = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await sealKey(secret), data));
  return `${b64(iv)}.${b64(box)}`;
}
export async function unseal(text, secret) {
  try {
    const [iv, box] = text.split('.').map(unb64);
    return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, await sealKey(secret), box)));
  } catch { return null; }
}

const cookies = (req) => Object.fromEntries((req.headers.get('cookie') || '').split(/;\s*/).filter(Boolean).map((c) => { const i = c.indexOf('='); return [c.slice(0, i), c.slice(i + 1)]; }));
const cookie = (name, value, age, secure) => `${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${secure ? '; Secure' : ''}`;

const SAFE = {
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'cache-control': 'no-store',
};
export const PAGE_HEADERS = {
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'permissions-policy': 'camera=(), microphone=(), geolocation=()',
  'content-security-policy': "default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' data:; manifest-src 'self'; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
};
const json = (body, status = 200, headers = []) => {
  const h = new Headers({ ...SAFE, 'content-type': 'application/json; charset=utf-8' });
  for (const c of headers) h.append('set-cookie', c);
  return new Response(JSON.stringify(body), { status, headers: h });
};
const go = (to, set = []) => {
  const h = new Headers({ ...SAFE, location: to });
  for (const c of set) h.append('set-cookie', c);
  return new Response(null, { status: 302, headers: h });
};

// What the page may ask for, and nothing else.
const READ = [/^\/v1\/user\/info$/, /^\/v1\/exercise_templates$/, /^\/v1\/body_measurements$/, /^\/v1\/exercise_history\/[A-Za-z0-9-]{1,64}$/];
const WRITE = [/^\/v1\/routines$/, /^\/v1\/exercise_templates$/];

/**
 * env: HEVY_CLIENT_ID, HEVY_CLIENT_SECRET, and if you want a key of its own for the
 *      cookies, COOKIE_SECRET. For tests, HEVY_WEB and HEVY_API.
 * Returns null when the address is not ours (the host then serves a file).
 */
export async function handle(req, env) {
  const url = new URL(req.url);
  const path = url.pathname;
  const secure = url.protocol === 'https:' || req.headers.get('x-forwarded-proto') === 'https';
  const origin = `${secure ? 'https:' : url.protocol}//${url.host}`;
  const web = env.HEVY_WEB || WEB, api = env.HEVY_API || API;
  const ready = env.HEVY_CLIENT_ID && env.HEVY_CLIENT_SECRET;
  // One secret less to look after: the cookie key comes from the client secret by default.
  // Changing the client secret then signs everybody out, which is what one would want.
  const cookieKey = env.COOKIE_SECRET || `moment-arm cookies:${env.HEVY_CLIENT_SECRET}`;
  const jar = cookies(req);

  const read = async () => {
    let text = '';
    for (let i = 0; jar['ma_s' + i]; i++) text += jar['ma_s' + i];
    return text && ready ? unseal(text, cookieKey) : null;
  };
  const write = async (session) => {
    const text = await seal(session, cookieKey);
    const parts = text.match(new RegExp(`.{1,${PART}}`, 'g'));
    const out = parts.map((p, i) => cookie('ma_s' + i, p, 30 * 86400, secure));
    for (let i = parts.length; jar['ma_s' + i]; i++) out.push(cookie('ma_s' + i, '', 0, secure));
    return out;
  };
  const forget = () => Object.keys(jar).filter((k) => /^ma_s\d+$/.test(k)).map((k) => cookie(k, '', 0, secure));

  const tokens = async (fields) => {
    const res = await fetch(`${web}/api/token`, {
      method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' },
      body: new URLSearchParams({ ...fields, client_id: env.HEVY_CLIENT_ID, client_secret: env.HEVY_CLIENT_SECRET }),
    });
    if (!res.ok) return null;
    const t = await res.json().catch(() => null);
    return t?.access_token ? { a: t.access_token, r: t.refresh_token, e: Date.now() + (t.expires_in || 3600) * 1000, n: t.username } : null;
  };

  if (path === '/login' && req.method === 'GET') {
    if (!ready) return go('/?setup');
    const state = b64(crypto.getRandomValues(new Uint8Array(24)));
    const to = new URL(`${web}/oauth/authorize`);
    to.search = new URLSearchParams({ client_id: env.HEVY_CLIENT_ID, redirect_uri: `${origin}/oauth/callback`, state });
    return go(to.toString(), [cookie('ma_state', state, 600, secure)]);
  }

  if (path === '/oauth/callback' && req.method === 'GET') {
    const done = cookie('ma_state', '', 0, secure);
    if (url.searchParams.get('error')) return go('/?declined', [done]);
    const state = url.searchParams.get('state'), code = url.searchParams.get('code');
    if (!ready || !code || !state || state !== jar.ma_state) return go('/?again', [done]);
    const session = await tokens({ grant_type: 'authorization_code', code });
    return session ? go('/', [done, ...(await write(session))]) : go('/?again', [done]);
  }

  if (path === '/logout') return go('/', forget());

  if (path === '/api/session' && req.method === 'GET') {
    let session = await read();
    if (!session) return json({ connected: false, ready: !!ready });
    if (session.e - Date.now() < 15 * 60000) {
      // A refresh token works once, so this is the only place that uses it.
      const fresh = session.r ? await tokens({ grant_type: 'refresh_token', refresh_token: session.r }) : null;
      if (!fresh) return json({ connected: false, ready: true }, 200, forget());
      session = { ...fresh, n: session.n };
      return json({ connected: true, username: session.n }, 200, await write(session));
    }
    return json({ connected: true, username: session.n });
  }

  if (path.startsWith('/api/')) {
    const wanted = path.slice(4);
    const list = req.method === 'GET' ? READ : req.method === 'POST' ? WRITE : [];
    if (!list.some((re) => re.test(wanted))) return json({ error: 'not found' }, 404);
    const session = await read();
    if (!session || session.e < Date.now()) return json({ error: 'not connected' }, 401);
    const to = new URL(api + wanted);
    const init = { method: req.method, headers: { authorization: `Bearer ${session.a}`, accept: 'application/json' } };
    if (req.method === 'POST') {
      // Only our own page may write, and only small JSON.
      if (req.headers.get('origin') !== origin || !/^application\/json/.test(req.headers.get('content-type') || '')) return json({ error: 'refused' }, 403);
      const body = await req.text();
      if (body.length > 65536) return json({ error: 'too large' }, 413);
      init.body = body; init.headers['content-type'] = 'application/json';
    } else {
      for (const k of ['page', 'pageSize']) { const v = url.searchParams.get(k); if (/^\d{1,4}$/.test(v || '')) to.searchParams.set(k, v); }
    }
    let res;
    try { res = await fetch(to, init); } catch { return json({ error: 'Hevy could not be reached' }, 502); }
    const text = await res.text();
    const isJson = /json/.test(res.headers.get('content-type') || '');
    return new Response(text || '{}', { status: res.status, headers: { ...SAFE, 'content-type': isJson || !text ? 'application/json; charset=utf-8' : 'text/plain; charset=utf-8' } });
  }
  return null;
}
