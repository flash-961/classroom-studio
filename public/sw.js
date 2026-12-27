/* Service worker: keeps the app shell and files the user opened/downloaded
   available when they return without an internet connection. */
const SHELL = 'cs-shell-v1';
const FILES = 'cs-files-v1';
const APP_SHELL = [
  '/', '/index.html', '/css/style.css',
  '/js/dom.js', '/js/api.js', '/js/icons.js', '/js/offline.js', '/js/app.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(SHELL).then(c => Promise.allSettled(APP_SHELL.map(u => c.add(u)))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k => k !== SHELL && k !== FILES).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'clear-file-cache') {
    event.waitUntil(caches.open(FILES).then(c => c.keys()).then(keys => Promise.all(keys.map(k => c.delete(k)))));
  }
});

async function networkFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  try {
    const res = await fetch(request);
    if (res && res.ok) cache.put(request, res.clone()).catch(() => {});
    return res;
  } catch {
    const cached = await cache.match(request);
    if (cached) return cached;
    return new Response('Offline - this item has not been saved for offline use.', { status: 503, headers: { 'Content-Type': 'text/plain' } });
  }
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // User files: keep opened/downloaded files available offline.
  if (/^\/api\/files\/[^/]+\/(download|view|thumb|text)$/.test(url.pathname)) {
    event.respondWith(networkFirst(req, FILES));
    return;
  }
  // App shell & assets: fresh when online, cached when offline.
  if (req.mode === 'navigate') {
    event.respondWith(networkFirst('/', SHELL));
    return;
  }
  if (/^\/(css|js)\//.test(url.pathname) || url.pathname === '/api/public-settings') {
    event.respondWith(networkFirst(req, SHELL));
  }
});
