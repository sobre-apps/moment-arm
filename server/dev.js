// Static files for local work: node server/dev.js [port]
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../public/', import.meta.url));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.png': 'image/png', '.txt': 'text/plain; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };

export async function serveFile(path) {
  const clean = normalize(decodeURIComponent(path)).replace(/^(\.\.[/\\])+/, '');
  const file = join(ROOT, clean.endsWith('/') ? clean + 'index.html' : clean);
  if (!file.startsWith(ROOT)) return null;
  try { return { body: await readFile(file), type: TYPES[extname(file)] || 'application/octet-stream' }; } catch { return null; }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.argv[2] || 8140);
  createServer(async (req, res) => {
    const f = await serveFile(new URL(req.url, 'http://x').pathname);
    if (!f) { res.writeHead(404, { 'content-type': 'application/json' }); res.end('{"error":"not found"}'); return; }
    res.writeHead(200, { 'content-type': f.type, 'cache-control': 'no-store' }); res.end(f.body);
  }).listen(port, '127.0.0.1', () => console.log('http://127.0.0.1:' + port));
}
