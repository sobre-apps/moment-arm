// On Netlify, the files in public/ are served as they are and this function answers the rest.
import { handle } from '../../server/app.js';

export default async (req) => (await handle(req, process.env)) || new Response('Not found', { status: 404, headers: { 'content-type': 'text/plain' } });

export const config = { path: ['/login', '/logout', '/oauth/callback', '/api/*'] };
