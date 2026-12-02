/* Captain Yamuk service worker — build sırasında vite.config.ts tarafından üretilir. */
const VERSION = '__VERSION__';
const PREFIX = 'captain-yamuk-';
const CACHE = PREFIX + VERSION;
const PRECACHE = __PRECACHE__;

const scopeUrl = (p) => new URL(p, self.registration.scope).href;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) =>
      cache.addAll(PRECACHE.map((p) => new Request(scopeUrl(p), { cache: 'reload' }))),
    ),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Sayfa gezinmesi: önbellekteki index.html (çevrimdışı çalışır), yoksa ağ.
  if (req.mode === 'navigate') {
    event.respondWith(
      caches.open(CACHE).then(async (cache) => {
        const hit = (await cache.match(req, { ignoreSearch: true, ignoreVary: true })) || (await cache.match(scopeUrl('./')));
        if (hit) return hit;
        return fetch(req);
      }),
    );
    return;
  }

  // Diğer istekler: cache-first, bulunamazsa ağdan alıp önbelleğe ekle.
  event.respondWith(
    caches.open(CACHE).then(async (cache) => {
      // Statik aynı-origin varlıklar: preview/hosting Vary: Origin ekleyebilir.
      // Precache isteği ile modül isteğinin Origin başlıkları farklı olsa da dosya aynıdır.
      const hit = await cache.match(req, { ignoreSearch: true, ignoreVary: true });
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok && res.type === 'basic') cache.put(req, res.clone());
      return res;
    }),
  );
});
