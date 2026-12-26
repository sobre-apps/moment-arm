// Writes public/_headers from the same list the server uses, for hosts that serve public/ themselves.
import { writeFile } from 'node:fs/promises';
import { PAGE_HEADERS } from '../server/app.js';

// Netlify's free plan puts a small badge in the corner of the page. It comes from our own
// address and sends nothing, but it needs its inline styles and one short inline script,
// so it gets those two and nothing more. If Netlify changes that script, update the hash.
const BADGE = "'sha256-BkKP2XO6WOEc3kXOiLr2ZoY83hamalKjPY9xBcbXVuw='";
const page = {
  ...PAGE_HEADERS,
  'content-security-policy': PAGE_HEADERS['content-security-policy']
    .replace("style-src 'self'", "style-src 'self' 'unsafe-inline'")
    .replace("script-src 'self'", `script-src 'self' ${BADGE}`),
};

const block = (path, headers) => [path, ...Object.entries(headers).map(([k, v]) => `  ${k}: ${v}`)].join('\n');
await writeFile(new URL('../public/_headers', import.meta.url), [
  block('/*', page),
  block('/fonts/*', { 'cache-control': 'public, max-age=31536000, immutable' }),
].join('\n\n') + '\n');
