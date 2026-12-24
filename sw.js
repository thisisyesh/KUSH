const CACHE_NAME = 'kush-v66';
const ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './chanda/',
  './chanda/index.html',
  './chanda/manifest.json',
  './admin/',
  './admin/index.html',
  './admin/manifest.json',
  './styles.css',
  './assets/icon-192.png',
  './assets/icon-512.png',
  './assets/ganesha-icon.png',
  './assets/ganesha-banner.webp',
  './assets/ganesha-banner.png',
  './assets/upi-qr.png',
  './js/config.js',
  './js/constants.js',
  './js/i18n.js',
  './js/festivals.js',
  './js/icons.js',
  './js/install.js',
  './js/events.js',
  './js/telugu-calendar.js',
  './js/public-calendar.js',
  './js/db.js',
  './js/sync.js',
  './js/excel.js',
  './js/app.js',
  './vendor/xlsx.full.min.js',
  './vendor/supabase.min.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      Promise.allSettled(ASSETS.map((url) => cache.add(new Request(url, { cache: 'reload' }))))
    )
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Fast tiered caching: Cache-First for immutable assets/vendor, Stale-While-Revalidate for JS/CSS, Network-First for HTML
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin) {
    return;
  }

  const isNavigate = event.request.mode === 'navigate';
  if (!isNavigate && (url.pathname.includes('/assets/') || url.pathname.includes('/vendor/'))) {
    event.respondWith(
      caches.match(event.request, { ignoreSearch: true }).then((cached) => {
        if (cached) return cached;
        return fetch(event.request).then((res) => {
          if (res && res.status === 200) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
          }
          return res;
        });
      })
    );
    return;
  }

  if (!isNavigate && (url.pathname.includes('/js/') || url.pathname.endsWith('.css'))) {
    event.respondWith(
      caches.match(event.request).then((cached) => {
        const net = fetch(event.request)
          .then((res) => {
            if (res && res.status === 200) {
              const copy = res.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
            }
            return res;
          })
          .catch(() => cached);
        return cached || net;
      })
    );
    return;
  }

  const fallback = isNavigate
    ? (/(?:^|\/)admin(?:\/|$)/.test(url.pathname)
      ? './admin/index.html'
      : (/(?:^|\/)chanda(?:\/|$)/.test(url.pathname) ? './chanda/index.html' : './index.html'))
    : event.request;

  event.respondWith(
    fetch(event.request)
      .then((res) => {
        if (res && res.status === 200) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(isNavigate ? fallback : event.request, copy);
          });
        }
        return res;
      })
      .catch(() => caches.match(fallback, { ignoreSearch: true }))
  );
});
