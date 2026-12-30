// Shared KUSH Scoped Service Worker Core (used by /home/sw.js, /chanda/sw.js, /admin/sw.js)
const CFG = self.__KUSH_SW_CONFIG__ || { app: 'home', cache: 'kush-home-v72' };
const CACHE_NAME = CFG.cache;

const COMMON_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  '../styles.css',
  '../assets/ganesha-icon.png',
  '../assets/ganesha-banner.webp',
  '../js/config.js',
  '../js/constants.js',
  '../js/i18n.js',
  '../js/festivals.js',
  '../js/icons.js',
  '../js/install.js',
  '../js/events.js',
  '../js/telugu-calendar.js',
  '../js/db.js',
  '../js/sync.js',
  '../vendor/supabase.min.js'
];

const APP_EXTRA_ASSETS = CFG.app === 'home'
  ? [
      '../assets/icon-home-192.png',
      '../assets/icon-home-512.png',
      '../js/public-calendar.js'
    ]
  : CFG.app === 'chanda'
    ? [
        '../assets/icon-chanda-192.png',
        '../assets/icon-chanda-512.png',
        '../assets/upi-qr.png',
        '../js/app.js'
      ]
    : [
        '../assets/icon-admin-192.png',
        '../assets/icon-admin-512.png',
        '../assets/upi-qr.png',
        '../js/excel.js',
        '../js/app.js',
        '../vendor/xlsx.full.min.js'
      ];

const ASSETS = [...COMMON_ASSETS, ...APP_EXTRA_ASSETS];
const SCOPE_PREFIX = `kush-${CFG.app}-`;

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
      .then((keys) => Promise.all(
        keys
          .filter((k) => k !== CACHE_NAME && (k.startsWith(SCOPE_PREFIX) || /^kush-v\d+$/.test(k)))
          .map((k) => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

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

  const fallback = isNavigate ? './index.html' : event.request;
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
