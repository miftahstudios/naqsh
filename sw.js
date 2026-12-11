// Offline support. Network first, so players always get the latest version when online;
// the cached copy is used only when the network fails (offline play).
// All Miftah games share one address, so only ever touch caches that start with PREFIX.
const PREFIX = 'naqsh-';
const VERSION = `${PREFIX}v2`;
const FILES = ['./', 'index.html', 'style.css', 'game.js', 'puzzles.js', 'icon.svg', 'manifest.webmanifest'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES))); self.skipWaiting(); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== VERSION).map((k) => caches.delete(k)))));
  self.clients.claim();
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(
    fetch(e.request, { cache: 'no-cache' }) // always revalidate, so files from different versions never mix
      .then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(e.request, copy)); }
        return res;
      })
      .catch(() => caches.open(VERSION).then((c) => c.match(e.request, { ignoreSearch: true }).then((hit) => hit || c.match('index.html')))),
  );
});
