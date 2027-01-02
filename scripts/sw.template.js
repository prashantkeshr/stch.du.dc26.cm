// Precaches the app shell only. User documents live in IndexedDB and are never cached here.
const CACHE = 'dsketch-__VERSION__';
const FILES = __FILES__;
// Downloaded only when a feature is first used, then kept across updates so it also works offline.
const EXTRA = 'dextra';
const ON_DEMAND = /(\.(dic|aff)|\/libheif-[^/]*\.js|\/heic-worker\.js)$/;
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES))));
self.addEventListener('activate', (e) =>
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('dsketch-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  ),
);
self.addEventListener('message', (e) => e.data === 'update' && self.skipWaiting());
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  if (ON_DEMAND.test(url.pathname)) {
    e.respondWith(caches.open(EXTRA).then((c) => c.match(e.request, { ignoreVary: true }).then((hit) => hit || fetch(e.request).then((r) => {
      if (r.ok) c.put(e.request, r.clone());
      return r;
    }))));
    return;
  }
  // Only the app's own address is served from the shell; the topic pages are pages of their own.
  const app = e.request.mode === 'navigate' && (url.href.split(/[?#]/)[0] === self.registration.scope || url.pathname.endsWith('/index.html'));
  const key = app ? './index.html' : e.request;
  e.respondWith(caches.match(key, { ignoreSearch: true, ignoreVary: true }).then((hit) => hit || fetch(e.request)));
});
