import { createHash } from 'node:crypto';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const assets = (await readdir('dist/assets')).map(file => 'assets/' + file);
const files = ['index.html', 'manifest.webmanifest', 'icon.svg', 'icon-192.png', 'icon-512.png', 'icon-maskable.png', ...assets];
const digest = createHash('sha256');
for (const file of files) digest.update(await readFile(join('dist', file)));
const build = digest.digest('hex').slice(0, 14);
await writeFile('dist/.nojekyll', '');
await writeFile('dist/sw.js', `
const prefix = 'regalia-' + new URL(self.registration.scope).pathname + '-';
const cacheName = prefix + '${build}';
const assets = new Set(${JSON.stringify(files)}.map(file => new URL(file, self.registration.scope).href));
const index = new URL('index.html', self.registration.scope).href;
self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName)
    .then(cache => cache.addAll([...assets]))
    .then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys()
    .then(list => Promise.all(list.filter(key => key.startsWith(prefix) && key !== cacheName).map(key => caches.delete(key))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== location.origin || !url.href.startsWith(self.registration.scope) || url.pathname.includes('/api/')) return;
  if (event.request.mode === 'navigate') {
    event.respondWith(fetch(event.request).catch(() => caches.open(cacheName).then(cache => cache.match(index))));
    return;
  }
  if (!assets.has(url.href)) return;
  // Module loads and the precache can use different Origin headers for the
  // same public, build-specific file on a hosting provider.
  event.respondWith(caches.open(cacheName).then(async cache => (await cache.match(url.href, { ignoreVary: true })) || fetch(event.request)));
});
`);


