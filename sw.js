const CACHE_NAME = 'kush-v37';
const ASSETS = [
  './',
  './index.html',
  './chanda/',
  './chanda/index.html',
  './admin/',
  './admin/index.html',
  './styles.css',
  './manifest.json',
  './assets/ganesha-icon.png',
  './assets/ganesha-banner.png',
  './assets/upi-qr.png',
  './assets/temple-arch-left.gif',
  './assets/temple-arch-right.gif',
  './js/config.js',
  './js/constants.js',
  './js/festivals.js',
  './js/icons.js',
  './js/events.js',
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

// Network-first with offline cache fallback; regex matches both root (/) and GitHub Pages subpaths (/repo/)
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin) {
    return;
  }

  const isNavigate = event.request.mode === 'navigate';
  const fallback = isNavigate
    ? (/(?:^|\/)admin(?:\/|$)/.test(url.pathname)
      ? './admin/index.html'
      : (/(?:^|\/)chanda(?:\/|$)/.test(url.pathname) ? './chanda/index.html' : './index.html'))
    : event.request;

  event.respondWith(
    fetch(event.request, { cache: 'no-store' })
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
