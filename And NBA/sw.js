// Network first so updates arrive; the cached copy is used offline.
const CACHE = 'deuces-v2', FILES = ['./', './main.js', './sim.js', './courts.js', './rig.js', './view.js', './three.module.js', './three.core.js', './sound.js', './manifest.webmanifest', './icon-192.png', './icon-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('deuces-') && n !== CACHE).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(c => fetch(e.request.url, { cache: 'no-cache' }).then(r => { if (r.ok) e.waitUntil(c.put(e.request, r.clone())); return r; }).catch(async () => await c.match(e.request) ?? (e.request.mode === 'navigate' ? await c.match('./') : null) ?? Response.error())));
});
