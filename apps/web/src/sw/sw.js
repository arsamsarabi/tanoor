// Tanoor's service worker: hand-written, no dependency. Plain JS because it runs outside the app bundle.
// The build (vite.config.ts) copies it to dist/sw.js and substitutes the two placeholders below.
//
// It caches the app shell and, only when the network fails, answers photos from a cache the page filled.
// It never touches /api JSON, auth, non-GET or cross-origin requests, so no session data is ever stored here.

const BUILD_ID = '__BUILD_ID__';
const PRECACHE = __PRECACHE__;
const SHELL = `tanoor-shell-${BUILD_ID}`;
const MEDIA = 'tanoor-media-v1';
const MEDIA_PATH = /^\/api\/media\/[^/]+\/(thumb|display)$/;

self.addEventListener('install', (event) => {
  // No skipWaiting: the new worker waits for old tabs to close, so an open page never loses its lazy chunks.
  event.waitUntil(caches.open(SHELL).then((cache) => cache.addAll(['/', ...PRECACHE])));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(names.filter((n) => n.startsWith('tanoor-shell-') && n !== SHELL).map((n) => caches.delete(n))),
      ),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || request.headers.has('range')) return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    // A page-level visit to an API URL is the API's answer, never the app shell.
    if (url.pathname.startsWith('/api/')) return;
    // The server answers the same index.html for any path, so never cache the response; serve the shell on failure.
    event.respondWith(
      fetch(request).catch(() =>
        caches
          .open(SHELL)
          .then((c) => c.match('/'))
          .then((r) => r || Response.error()),
      ),
    );
  } else if (url.pathname.startsWith('/assets/')) {
    event.respondWith(
      caches.open(SHELL).then(async (cache) => {
        const hit = await cache.match(request);
        if (hit) return hit;
        const res = await fetch(request);
        if (res.status === 200 && res.type === 'basic') await cache.put(request, res.clone());
        return res;
      }),
    );
  } else if (MEDIA_PATH.test(url.pathname)) {
    // Network first. Only a network failure falls back, so a 403/404 online is never masked by a cached copy.
    event.respondWith(
      fetch(request).catch(() =>
        caches
          .open(MEDIA)
          .then((c) => c.match(url.pathname))
          .then((r) => r || Response.error()),
      ),
    );
  }
});
