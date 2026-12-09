// Ceremony shell cache only. Music is cached by js/main.js into AUDIO_CACHE (61 MB is too much for one install).
importScripts('config.js');
const { VERSION, AUDIO_CACHE } = self.CEREMONY;
const SHELL_PREFIX = 'ceremony-shell-';
const SHELL_CACHE = `${SHELL_PREFIX}${VERSION}`;

const SHELL = [
  './',
  'index.html',
  'config.js',
  'js/main.js',
  'js/player.js',
  'css/ceremony.css',
  'manifest.webmanifest',
  '../fonts/playfair-display-700.woff2',
  '../fonts/prata-400.woff2',
  '../icons/apple-touch-icon.png',
  '../icons/icon-192.png',
  '../icons/icon-512.png',
];

// addAll rejects if any file is missing, so a broken install fails loudly.
async function precache() {
  const cache = await caches.open(SHELL_CACHE);
  await cache.addAll(SHELL.map((url) => new Request(url, { cache: 'reload' })));
}

// Only this page's old shell caches go; never fig-reveal-* and never the audio cache.
async function dropOldShells() {
  const names = await caches.keys();
  await Promise.all(names.filter((n) => n.startsWith(SHELL_PREFIX) && n !== SHELL_CACHE).map((n) => caches.delete(n)));
}

// Shell cache, then audio cache, then network.
async function respond(request) {
  const options = { ignoreSearch: true };
  const shell = await (await caches.open(SHELL_CACHE)).match(request, options);
  if (shell) return shell;
  const audio = await (await caches.open(AUDIO_CACHE)).match(request, options);
  return audio || fetch(request);
}

self.addEventListener('install', (event) => event.waitUntil(precache().then(() => self.skipWaiting())));
self.addEventListener('activate', (event) => event.waitUntil(dropOldShells().then(() => self.clients.claim())));
self.addEventListener('fetch', (event) => {
  if (event.request.method === 'GET') event.respondWith(respond(event.request));
});
