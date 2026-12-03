const CACHE_NAME = 'orotrashi-hub-v3';
const SHELL_ASSETS = [
  './',
  './index.html',
  './css/styles.css?v=3',
  './js/config.js?v=3',
  './js/parasha.js?v=3',
  './js/categorize.js?v=3',
  './js/qr.js?v=3',
  './js/api.js?v=3',
  './js/ui-modals.js?v=3',
  './js/ui-teacher.js?v=3',
  './js/ui-portal.js?v=3',
  './js/app.js?v=3',
  './manifest.json',
  './icons/icon-192.png',
  './icons/icon-512.svg'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL_ASSETS)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // לעולם לא לשמור במטמון קריאות API של גוגל Apps Script
  if (url.hostname.includes('script.google.com') || url.hostname.includes('googleusercontent.com')) {
    return;
  }
  // Network-First: תמיד בודק גרסה חדשה ברשת כדי שהאפליקציה בטלפון תתעדכן אוטומטית!
  event.respondWith(
    fetch(req, { cache: 'no-cache' })
      .then((res) => {
        if (res && res.status === 200 && url.origin === self.location.origin) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, clone)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(req))
  );
});
