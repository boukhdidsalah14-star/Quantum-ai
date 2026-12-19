// Disable the obsolete PWA cache so browsers always load the current public workspace.
self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', event => event.waitUntil((async()=>{const keys=await caches.keys();await Promise.all(keys.map(key=>caches.delete(key)));await self.clients.claim();await self.registration.unregister();})()));
self.addEventListener('fetch', event => { if(event.request.method==='GET' && new URL(event.request.url).origin===self.location.origin) event.respondWith(fetch(event.request)); });
