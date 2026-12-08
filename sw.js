// Offline shell: precache everything on install, serve cache-first, drop old caches on activate.
// VERSION is stamped by tools/process-figs.mjs (a hash of the app files, guests.json and every fig).
const VERSION = 'dc328d8af200';
const CACHE = `fig-reveal-${VERSION}`;

// App shell, fonts and icons; every fig in guests.json is added at install.
const SHELL = [
  './',
  'index.html',
  'css/app.css',
  'js/app.js',
  'js/config.js',
  'js/reveal.js',
  'js/confetti.js',
  'js/attract.js',
  'css/attract.css',
  'img/demo-fig.svg',
  'manifest.webmanifest',
  'guests.json',
  'fonts/playfair-display-700.woff2',
  'fonts/prata-400.woff2',
  'img/floral-left.webp',
  'img/floral-left.png',
  'img/floral-right.webp',
  'img/floral-right.png',
  'img/icon.svg',
  'icons/apple-touch-icon.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
];

async function figUrls() {
  const response = await fetch('guests.json', { cache: 'no-store' });
  if (!response.ok) throw new Error(`guests.json ${response.status}`);
  const guests = await response.json();
  return guests.flatMap((guest) => [`figs/${guest.id}.webp`, `figs/${guest.id}.png`]);
}

// addAll rejects if any file is missing, so a broken install fails loudly instead of half-caching.
async function precache() {
  const cache = await caches.open(CACHE);
  const urls = [...SHELL, ...(await figUrls())];
  await cache.addAll(urls.map((url) => new Request(url, { cache: 'reload' })));
}

async function dropOldCaches() {
  const names = await caches.keys();
  await Promise.all(names.filter((name) => name.startsWith('fig-reveal-') && name !== CACHE).map((name) => caches.delete(name)));
}

self.addEventListener('install', (event) => {
  event.waitUntil(precache().then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(dropOldCaches().then(() => self.clients.claim()));
});

// Cache first; the network only for anything not precached (nothing, once installed).
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  event.respondWith(
    caches.open(CACHE)
      .then((cache) => cache.match(event.request, { ignoreSearch: true }))
      .then((hit) => hit || fetch(event.request)),
  );
});
