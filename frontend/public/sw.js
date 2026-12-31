const CACHE_NAME = 'campus-cafe-pwa-v2.4.0-20261206-183519';

// Core static assets for initial offline shell (excluding root/index.html to prevent stale bundles)
const STATIC_ASSETS = [
  '/manifest.webmanifest',
  '/manifest.json',
  '/favicon.svg',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-maskable-192.png',
  '/icons/icon-maskable-512.png',
];

// Install Event: pre-cache application shell & skip waiting immediately
self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(STATIC_ASSETS))
  );
});

// Activate Event: purge legacy caches immediately and claim all active clients
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => {
        return Promise.all(
          keys.map((key) => {
            if (key !== CACHE_NAME) {
              console.log('[SW] Purging outdated cache:', key);
              return caches.delete(key);
            }
          })
        );
      })
      .then(() => self.clients.claim())
      .then(() =>
        self.clients.matchAll({ type: 'window' }).then((clients) => {
          clients.forEach((client) => client.postMessage({ type: 'SW_ACTIVATED', cacheName: CACHE_NAME }));
        })
      )
  );
});

// Message Event: allow client pages to trigger immediate skipWaiting or query SW
self.addEventListener('message', (event) => {
  if (!event.data) return;
  if (event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  } else if (event.data.type === 'GET_VERSION') {
    if (event.ports && event.ports[0]) {
      event.ports[0].postMessage({
        cacheName: CACHE_NAME,
        status: 'active'
      });
    }
  }
});

// Fetch Event: Intelligent Strategy per request type
self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);

  // 0. NEVER intercept or cache version.json or sw.js (always live network!)
  if (
    url.pathname === '/version.json' ||
    url.pathname === '/sw.js' ||
    url.pathname.endsWith('/sw.js')
  ) {
    return;
  }

  // 1. NEVER intercept or cache Firebase Auth, Firestore, or non-GET operations
  if (
    req.method !== 'GET' ||
    url.origin.includes('firestore.googleapis.com') ||
    url.origin.includes('identitytoolkit.googleapis.com') ||
    url.origin.includes('securetoken.googleapis.com') ||
    url.pathname.startsWith('/__/auth')
  ) {
    return;
  }

  // 2. Navigation requests (HTML pages): Strictly Network-First with cache: 'no-store'
  // Ensures Android/mobile PWAs always receive the newest index.html on deploy
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req, { cache: 'no-store' })
        .catch(async () => {
          const cached = await caches.match(req);
          if (cached) return cached;
          return new Response(
            '<!DOCTYPE html><html><body style="font-family:sans-serif;text-align:center;padding:50px;background:#FAF8F2;color:#1B2420;"><h2>Campus Cafe Offline</h2><p>Please reconnect to the campus network to continue.</p></body></html>',
            { headers: { 'Content-Type': 'text/html' } }
          );
        })
    );
    return;
  }

  // 3. Static Assets (JS, CSS, SVGs, Fonts, Images): Cache-First with Background Revalidation
  if (
    url.origin === self.location.origin &&
    (url.pathname.startsWith('/assets/') ||
      url.pathname.endsWith('.js') ||
      url.pathname.endsWith('.css') ||
      url.pathname.endsWith('.svg') ||
      url.pathname.endsWith('.png') ||
      url.pathname.endsWith('.woff2'))
  ) {
    event.respondWith(
      caches.match(req).then((cached) => {
        if (cached) {
          fetch(req)
            .then((fresh) => {
              if (fresh && fresh.status === 200) {
                const contentType = fresh.headers.get('content-type') || '';
                // Never cache HTML responses for JS or CSS files
                if (url.pathname.endsWith('.js') && !contentType.includes('javascript')) {
                  return;
                }
                if (url.pathname.endsWith('.css') && !contentType.includes('text/css')) {
                  return;
                }
                caches.open(CACHE_NAME).then((cache) => cache.put(req, fresh));
              }
            })
            .catch(() => {});
          return cached;
        }
        return fetch(req).then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const contentType = networkResponse.headers.get('content-type') || '';
            // If Firebase rewrote a missing JS/CSS chunk to /index.html (HTML content),
            // DO NOT return HTML as JS/CSS! Return a 404 so module loader fails cleanly and triggers reload.
            if (
              (url.pathname.endsWith('.js') && !contentType.includes('javascript')) ||
              (url.pathname.endsWith('.css') && !contentType.includes('text/css'))
            ) {
              console.warn('[SW] Outdated chunk returned HTML instead of JS/CSS:', url.pathname);
              return new Response('Asset outdated or not found', {
                status: 404,
                statusText: 'Not Found',
                headers: { 'Content-Type': 'text/plain' },
              });
            }
            const clone = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, clone));
          }
          return networkResponse;
        });
      })
    );
    return;
  }

  // 4. Default: Network with cache fallback
  event.respondWith(
    fetch(req).catch(() => caches.match(req))
  );
});
