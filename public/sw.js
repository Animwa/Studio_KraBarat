const CACHE_NAME = 'os-studio-shell-v5';
const STATIC_ASSETS = [
  '/offline.html',
  '/manifest.json',
  '/icon/logoos-192.png',
  '/icon/logoos-512.png',
  '/icon/logoos-maskable-512.png',
  '/icon/apple-touch-icon.png',
];

function isDevHost(hostname) {
  return (
    hostname === 'localhost' ||
    hostname === '127.0.0.1' ||
    hostname.endsWith('.local')
  );
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      for (const asset of STATIC_ASSETS) {
        try {
          await cache.add(asset);
        } catch {
          // Abaikan aset opsional agar instalasi SW tetap berhasil
        }
      }
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  if (
    url.origin !== self.location.origin ||
    url.pathname.startsWith('/api/') ||
    url.pathname.startsWith('/@vite') ||
    url.pathname.startsWith('/src/') ||
    url.pathname.includes('node_modules') ||
    url.hostname.endsWith('script.google.com') ||
    url.hostname.endsWith('script.googleusercontent.com') ||
    url.searchParams.has('action') ||
    req.headers.has('authorization') ||
    req.headers.has('x-access-token') ||
    req.headers.has('x-admin-token')
  ) {
    return;
  }

  if (isDevHost(url.hostname) && (req.mode === 'navigate' || req.destination === 'script')) {
    return;
  }

  if (req.mode === 'navigate') {
    event.respondWith(fetch(req).catch(() => caches.match('/offline.html')));
    return;
  }

  const isCacheableStatic =
    url.pathname.startsWith('/icon/') ||
    url.pathname === '/manifest.json' ||
    url.pathname === '/offline.html';

  if (isCacheableStatic) {
    event.respondWith(
      caches.match(req).then(
        (cached) =>
          cached ||
          fetch(req).then((res) => {
            if (res && res.ok) {
              const clone = res.clone();
              caches.open(CACHE_NAME).then((c) => c.put(req, clone));
            }
            return res;
          })
      )
    );
  }
});
