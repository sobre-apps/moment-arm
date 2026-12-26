// Writes public/_headers from the same list the server uses, for hosts that serve public/ themselves.
import { writeFile } from 'node:fs/promises';
import { PAGE_HEADERS } from '../server/app.js';

// Netlify's free plan puts a small badge in the corner of the page. It comes from our own
// address and sends nothing, but it needs its inline styles to show, so it gets them.
const page = { ...PAGE_HEADERS, 'content-security-policy': PAGE_HEADERS['content-security-policy'].replace("style-src 'self'", "style-src 'self' 'unsafe-inline'") };

const block = (path, headers) => [path, ...Object.entries(headers).map(([k, v]) => `  ${k}: ${v}`)].join('\n');
await writeFile(new URL('../public/_headers', import.meta.url), [
  block('/*', page),
  block('/fonts/*', { 'cache-control': 'public, max-age=31536000, immutable' }),
].join('\n\n') + '\n');
