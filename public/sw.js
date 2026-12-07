const STATIC_CACHE = '4movie-static-v2';
const POSTER_CACHE = '4movie-posters-v2';
const MAX_POSTER_ENTRIES = 150;

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k !== STATIC_CACHE && k !== POSTER_CACHE)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

async function trimPosterCache() {
  try {
    const cache = await caches.open(POSTER_CACHE);
    const keys = await cache.keys();
    if (keys.length > MAX_POSTER_ENTRIES) {
      await Promise.all(keys.slice(0, keys.length - MAX_POSTER_ENTRIES).map((k) => cache.delete(k)));
    }
  } catch {}
}

async function cacheFirst(req, cacheName) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(req);
  if (hit) return hit;
  const net = await fetch(req);
  if (net && (net.ok || net.type === 'opaque')) {
    cache.put(req, net.clone()).catch(() => {});
  }
  return net;
}

async function staleWhileRevalidate(req, cacheName, event, trimPosters = false) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(req);
  const fetchPromise = fetch(req)
    .then((net) => {
      if (net && (net.ok || net.type === 'opaque')) {
        cache.put(req, net.clone()).catch(() => {});
        if (trimPosters) event.waitUntil(trimPosterCache());
      }
      return net;
    })
    .catch(() => cached);
  return cached || fetchPromise;
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || req.headers.has('range')) return;
  // Never intercept HTML page navigations or RSC payloads so deployments never go stale
  if (req.mode === 'navigate') return;

  let url;
  try {
    url = new URL(req.url);
  } catch {
    return;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return;
  if (url.searchParams.has('_rsc')) return;

  // Never intercept API routes, proxy workers, or media streams
  if (
    url.pathname.startsWith('/api/') ||
    url.hostname.endsWith('.workers.dev') ||
    /\.(m3u8|ts|mp4|mkv|webm|vtt|srt)($|\?)/i.test(url.pathname)
  ) {
    return;
  }

  if (url.origin === self.location.origin) {
    if (url.pathname.startsWith('/_next/static/')) {
      event.respondWith(cacheFirst(req, STATIC_CACHE));
      return;
    }
    if (/^\/(fonts\/|icon-|apple-touch-icon|manifest\.json|sw\.js)/.test(url.pathname) && url.pathname !== '/sw.js') {
      event.respondWith(staleWhileRevalidate(req, STATIC_CACHE, event, false));
    }
    return;
  }

  if (url.hostname === 'image.tmdb.org' && url.pathname.startsWith('/t/p/')) {
    event.respondWith(staleWhileRevalidate(req, POSTER_CACHE, event, true));
  }
});
