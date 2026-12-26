// Writes public/_headers from the same list the server uses, for hosts that serve public/ themselves.
import { writeFile } from 'node:fs/promises';
import { PAGE_HEADERS } from '../server/app.js';

const block = (path, headers) => [path, ...Object.entries(headers).map(([k, v]) => `  ${k}: ${v}`)].join('\n');
await writeFile(new URL('../public/_headers', import.meta.url), [
  block('/*', PAGE_HEADERS),
  block('/fonts/*', { 'cache-control': 'public, max-age=31536000, immutable' }),
].join('\n\n') + '\n');
