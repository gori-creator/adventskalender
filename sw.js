// Service Worker: hält die App-Hülle offline verfügbar.
// Inhalte (Supabase) werden nie gecacht, damit nichts vorab im Speicher landet.
const CACHE = 'advent-v4';
const SHELL = [
  './', 'index.html', 'edit.html', 'manifest.webmanifest',
  'css/style.css', 'css/edit.css', 'css/fonts.css',
  'fonts/londrina-400.woff2', 'fonts/londrina-900.woff2', 'fonts/patrickhand-400.woff2',
  'js/app.js', 'js/edit.js', 'js/shared.js', 'js/config.js',
  'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// Netz zuerst (damit Updates sofort ankommen), Cache nur als Fallback offline.
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(
    fetch(e.request, { cache: 'no-cache' })
      .then(res => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
        return res;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }))
  );
});
