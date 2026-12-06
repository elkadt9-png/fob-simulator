// sw.js — "service worker": a small helper the browser runs in the background so the
// installed app still opens with no internet.
//
// Rule: try the internet first (so you always get the newest version when online);
// if that fails, use the copy saved last time. Only works when the simulator is on a
// website (https), not when index.html is double-clicked.

const CACHE = 'fob-sim-v4';

// Files to save straight away so the app works offline after the first visit.
const FILES = [
  './', './index.html', './css/style.css', './manifest.webmanifest',
  './js/config.js', './js/input.js', './js/touch.js', './js/shapes.js', './js/scenarios.js',
  './js/anatomy.js', './js/airway.js', './js/scope.js', './js/hud.js', './js/scopeview.js', './js/effects.js', './js/awake.js',
  './js/menu.js', './js/main.js',
  './icons/apple-touch-icon.png', './icons/icon-192.png', './icons/icon-512.png',
  'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  // Delete saved copies from older versions.
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE).then((c) => c.put(event.request, copy));
        }
        return response;
      })
      .catch(() => caches.match(event.request, { ignoreSearch: true }))
  );
});
