const CACHE_NAME = "moba1v1-art-v2";
const MAX_IMAGES = 480;

self.addEventListener("install", event => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith("moba1v1-art-") && key !== CACHE_NAME).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET" || request.destination !== "image") return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(request);
    if (cached) return cached;
    try {
      const response = await fetch(request);
      if (response.ok || response.type === "opaque") {
        try {
          await cache.put(request, response.clone());
          const keys = await cache.keys();
          while (keys.length > MAX_IMAGES) await cache.delete(keys.shift());
        } catch {
          // Keep the network image usable even if the browser cache is full or restricted.
        }
      }
      return response;
    } catch {
      const stale = await caches.match(request);
      return stale || Response.error();
    }
  })());
});
