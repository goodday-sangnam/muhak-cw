const startPage = new URL('shared-portal.html', self.registration.scope);
const offlinePage = new URL('portal-offline.html', self.registration.scope);
const cacheName = 'muhak-cw-portal-offline-v2';

self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache =>
    cache.add(new Request(offlinePage, { cache: 'reload' }))
  ));
});

self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || event.request.mode !== 'navigate' ||
      url.origin !== startPage.origin || url.pathname !== startPage.pathname) return;

  event.respondWith(fetch(event.request).catch(async () =>
    (await caches.open(cacheName)).match(offlinePage)
  ));
});
