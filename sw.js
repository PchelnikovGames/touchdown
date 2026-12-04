const cacheName = 'touchdown-v4';
const files = ['./', './index.html', './style.css', './game.mjs', './physics.mjs', './manifest.webmanifest', './icon.png', './icon-512.png'];
self.addEventListener('install', event => {
  const requests = files.map(file => new Request(new URL(file, self.registration.scope), {cache: 'reload'}));
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(requests)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('touchdown-') && key !== cacheName)
    .map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET' || !event.request.url.startsWith(self.registration.scope)) return;
  event.respondWith(caches.open(cacheName).then(cache => cache.match(event.request))
    .then(hit => hit || fetch(event.request)));
});
