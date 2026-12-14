import { createReadStream, existsSync, statSync } from 'node:fs';
import { extname, resolve, sep } from 'node:path';
import { roomServer } from '../server/http.ts';

const port = Number(process.env.PORT || 4173);
const host = process.env.HOST || '127.0.0.1';
const prefix = (process.env.PREVIEW_PREFIX || '').replace(/\/$/, '');
const root = resolve('dist');
const media: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json',
};
if (!existsSync(resolve(root, 'index.html'))) throw new Error('Run pnpm build or use the dist folder shipped in the release.');
roomServer(process.env.DATABASE_PATH || 'rooms.sqlite', ['http://localhost:' + port, 'http://' + host + ':' + port],
  (request, response) => {
    const url = new URL(request.url || '/', 'http://localhost');
    if (!['GET', 'HEAD'].includes(request.method || '')) return false;
    if (prefix && url.pathname === prefix) { response.writeHead(302, { Location: prefix + '/' }).end(); return true; }
    if (prefix && !url.pathname.startsWith(prefix + '/')) return false;
    const path = url.pathname.slice(prefix.length).replace(/^\/+/, '') || 'index.html';
    const file = resolve(root, path);
    if (!file.startsWith(root + sep) || !existsSync(file) || !statSync(file).isFile()) return false;
    response.writeHead(200, { 'Content-Type': media[extname(file)] || 'application/octet-stream' });
    if (request.method === 'HEAD') response.end();
    else createReadStream(file).pipe(response);
    return true;
  },
).listen(port, host, () => console.log('Open http://' + host + ':' + port + prefix + '/ to play Regalia.'));


