const CACHE_NAME = 'swordnex-eduos-v5-shell';
const SHELL_URLS = ['/manifest.webmanifest', '/favicon.svg'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))).then(() =>
      caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL_URLS)),
    ),
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'PURGE_USER_CACHE') {
    event.waitUntil(
      caches.keys().then((keys) => Promise.all(keys.map((k) => caches.delete(k)))),
    );
  }
});

self.addEventListener('fetch', (event) => {
  const url = event.request.url;
  if (
    event.request.method !== 'GET' ||
    url.includes('/api/') ||
    url.includes('/ws') ||
    url.includes('/dashboard') ||
    url.includes('/swordnex-hq') ||
    event.request.headers.has('authorization')
  ) {
    return;
  }
  event.respondWith(
    fetch(event.request).catch(() => caches.match(event.request)),
  );
});
