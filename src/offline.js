const prefix = `reviz:${self.registration.scope}:`;
const current = prefix + version;
const index = new URL('index.html', self.registration.scope).href;
const source = new Set(files.map(file => new URL(file, self.registration.scope).href));

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(current);
    await cache.addAll([...source].map(url => new Request(url, { cache: 'reload' })));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(name => name.startsWith(prefix) && name !== current).map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  const scope = new URL(self.registration.scope);
  const home = request.mode === 'navigate' && url.origin === scope.origin &&
    (url.pathname === scope.pathname || url.pathname === new URL(index).pathname);
  if (!home && !source.has(url.href)) return;

  event.respondWith((async () => {
    const cache = await caches.open(current);
    return await cache.match(home ? index : request) ?? fetch(request);
  })());
});
