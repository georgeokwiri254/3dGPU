// Offline support: pages come from the network when online (so updates arrive), everything else from cache first.
// Built files have hashed names, so a cached copy never goes stale; the 3D assets are cached the first time they load.
const CACHE = 'silicon-empire-v1';
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(['./', './manifest.webmanifest'])).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('silicon-empire') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin || req.cache === 'no-store') return; // update checks go straight to the network
  const put = res => { if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); } return res; };
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req.url, { cache: 'no-cache' }).then(put).catch(() => caches.match(req).then(r => r ?? caches.match('./'))));
  } else {
    e.respondWith(caches.match(req).then(r => r ?? fetch(req).then(put)));
  }
});
