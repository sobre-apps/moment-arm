// Entry point for Deno Deploy. Locally: deno run -NRE main.js
import { handle, PAGE_HEADERS } from './server/app.js';

const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', svg: 'image/svg+xml', woff2: 'font/woff2', png: 'image/png', txt: 'text/plain; charset=utf-8', webmanifest: 'application/manifest+json' };
const ROOT = new URL('./public/', import.meta.url);

async function file(req) {
  let path = decodeURIComponent(new URL(req.url).pathname);
  if (path.endsWith('/')) path += 'index.html';
  const at = new URL('.' + path, ROOT);
  if (!at.href.startsWith(ROOT.href) || (req.method !== 'GET' && req.method !== 'HEAD')) return new Response('Not found', { status: 404 });
  try {
    const body = await Deno.readFile(at);
    const type = TYPES[path.split('.').pop()] || 'application/octet-stream';
    const age = type === 'font/woff2' ? 'public, max-age=31536000' : 'public, max-age=300';
    return new Response(req.method === 'HEAD' ? null : body, { headers: { 'content-type': type, 'cache-control': age, ...PAGE_HEADERS } });
  } catch {
    return new Response('Not found', { status: 404, headers: { 'content-type': 'text/plain' } });
  }
}

const env = Object.fromEntries(['HEVY_CLIENT_ID', 'HEVY_CLIENT_SECRET', 'COOKIE_SECRET', 'HEVY_WEB', 'HEVY_API'].map((k) => [k, Deno.env.get(k)]));
Deno.serve(async (req) => (await handle(req, env)) || file(req));
