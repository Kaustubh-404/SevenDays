// Seven Days service worker (§10.1 C3): app-shell cache, fonts, tape video, offline fallback. No push handlers (D11).
// API responses are never cached here (they carry personal state); the app caches what it needs in IndexedDB.
const VERSION = "sd-v1";
const SHELL = ["/", "/offline", "/fonts/VT323-Regular.woff2", "/fonts/SpecialElite-Regular.woff2",
  "/fonts/Inter-Variable-latin.woff2", "/fonts/Caveat-Variable.woff2", "/tape/tape-poster.jpg", "/tape/tape-loop-3s.mp4",
  "/icons/icon-192.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL).catch(() => {})).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});
self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;
  // static assets: cache-first
  if (/^\/(fonts|tape|icons|og|_next\/static)\//.test(url.pathname)) {
    e.respondWith(
      caches.match(req).then((hit) => hit || fetch(req).then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); }
        return res;
      })),
    );
    return;
  }
  // pages: network-first, fall back to the cached page or the offline shell
  if (req.mode === "navigate") {
    e.respondWith(
      fetch(req).then((res) => {
        if (res.ok && /^\/(haunt|arcade|wall|spread|summons|about|curse)?$/.test(url.pathname)) {
          const copy = res.clone(); caches.open(VERSION).then((c) => c.put(req, copy));
        }
        return res;
      }).catch(() => caches.match(req).then((hit) => hit || caches.match("/offline"))),
    );
  }
});
