// CareDose service worker: keeps the last-loaded screens and app files on the tablet so
// the med pass still opens without internet. Pages are always fetched fresh when online
// (network first); the cached copy is only used when the network fails.
const CACHE = "caredose-v2";
// Screens with resident data go in their own cache, wiped whenever someone signs out or the
// tablet locks, so the next person can't open the last person's screens offline.
const PAGES = "caredose-pages";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k !== PAGES).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener("message", (e) => {
  if (e.data === "clear-pages") e.waitUntil(caches.delete(PAGES));
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return; // server actions (POST) are queued by the app itself
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith("/login") || url.pathname.startsWith("/api/")) return;
  const isStatic = url.pathname.startsWith("/_next/static/") || /\.(woff2?|png|svg|ico|css|js)$/.test(url.pathname);
  if (isStatic) {
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); return res; })));
    return;
  }
  e.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok && (req.mode === "navigate" || req.headers.get("RSC"))) { const copy = res.clone(); caches.open(PAGES).then((c) => c.put(req, copy)); }
        return res;
      })
      .catch(() => caches.match(req).then((hit) => hit || caches.match("/pass") || new Response("Offline. Reconnect to load this screen.", { status: 503, headers: { "Content-Type": "text/plain" } }))),
  );
});
