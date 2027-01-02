/* Offline support. scripts/build-sw.mjs fills in the file list after "next build". */
const VERSION = 'dev';
const PRECACHE = [];
const APP = 'rander-app-' + VERSION;
const FONTS = 'rander-fonts';

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(APP).then(async (cache) => {
    // One missing file must not cancel offline support for all the others.
    for (let i = 0; i < PRECACHE.length; i += 8) {
      await Promise.all(PRECACHE.slice(i, i + 8).map((url) => cache.add(new Request(url, { cache: 'reload' })).catch(() => undefined)));
    }
    await self.skipWaiting();
  }));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys()
    .then((names) => Promise.all(names.filter((n) => n.startsWith('rander-app-') && n !== APP).map((n) => caches.delete(n))))
    .then(() => self.clients.claim()));
});

const keep = async (name, request, response) => {
  if (response.ok || response.type === 'opaque') await (await caches.open(name)).put(request, response.clone()).catch(() => undefined);
  return response;
};

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET' || request.headers.has('range')) return;
  const url = new URL(request.url);

  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    event.respondWith(caches.match(request).then((hit) => hit || fetch(request).then((res) => keep(FONTS, request, res))));
    return;
  }
  // Account and cloud requests always go to the network.
  if (url.origin !== self.location.origin || url.pathname.includes('/api/') || url.searchParams.has('code')) return;

  const cached = () => caches.match(request, { cacheName: APP }).then((hit) => hit || caches.match(request, { cacheName: APP, ignoreSearch: true }));
  // Hashed build files never change.
  if (url.pathname.includes('/_next/static/')) {
    event.respondWith(cached().then((hit) => hit || fetch(request).then((res) => keep(APP, request, res))));
    return;
  }
  // Everything else: newest from the network, the saved copy when it is slow or unreachable.
  event.respondWith((async () => {
    const network = fetch(request).then((res) => (url.search ? res : keep(APP, request, res)));
    network.catch(() => undefined);
    const slow = new Promise((resolve) => setTimeout(resolve, 4000));
    const first = await Promise.race([network.catch(() => null), slow]);
    if (first) return first;
    return (await cached()) || network;
  })());
});
