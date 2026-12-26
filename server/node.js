// Runs the whole thing on Node: node server/node.js [port] [--mock]
// --mock answers in place of Hevy, with the sample athlete, to try the connected page.
import { createServer } from 'node:http';
import { serveFile } from './dev.js';
import { handle, PAGE_HEADERS } from './app.js';

const port = Number(process.argv.find((a) => /^\d+$/.test(a)) || process.env.PORT || 8141);
const env = { ...process.env };
if (process.argv.includes('--mock')) {
  const { mockHevy } = await import('../test/help/mock-hevy.js');
  const base = await mockHevy({ routineLimit: process.argv.includes('--full') }).listen();
  Object.assign(env, { HEVY_CLIENT_ID: 'id', HEVY_CLIENT_SECRET: 'secret', COOKIE_SECRET: 'only for trying things out', HEVY_WEB: base, HEVY_API: base });
}
createServer(async (req, res) => {
  const url = `http://${req.headers.host}${req.url}`;
  const chunks = []; for await (const c of req) chunks.push(c);
  const body = chunks.length ? Buffer.concat(chunks) : undefined;
  const out = await handle(new Request(url, { method: req.method, headers: req.headers, body }), env);
  if (out) {
    const headers = Object.fromEntries(out.headers); const set = out.headers.getSetCookie(); if (set.length) headers['set-cookie'] = set;
    res.writeHead(out.status, headers); res.end(Buffer.from(await out.arrayBuffer())); return;
  }
  const f = await serveFile(new URL(url).pathname);
  res.writeHead(f ? 200 : 404, { 'content-type': f ? f.type : 'text/plain', ...PAGE_HEADERS }); res.end(f ? f.body : 'Not found');
}).listen(port, '127.0.0.1', () => console.log(`http://127.0.0.1:${port}`));
