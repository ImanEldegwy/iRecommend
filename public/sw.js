// El Lamma service worker.
// - Shows a friendly offline page when there is no connection.
// - Keeps one saved copy of Important numbers (/contacts) on the member's own phone, so emergency and office
//   numbers open without internet. Nothing else is cached; the copy is refreshed on every visit and forgotten
//   when the member signs out.
const OFFLINE = "/offline.html";
const CACHE = "lamma-offline-v3";
const CONTACTS_CACHE = "lamma-contacts-v1";
const CONTACTS = "/contacts";

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll([OFFLINE, "/icons/icon-192.png"])));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  const keep = [CACHE, CONTACTS_CACHE];
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => !keep.includes(k)).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (event) => {
  if (event.data === "save-contacts") {
    event.waitUntil(
      fetch(CONTACTS, { credentials: "same-origin", redirect: "manual" })
        .then((res) => (res.ok && res.type === "basic" ? caches.open(CONTACTS_CACHE).then((c) => c.put(CONTACTS, res)) : undefined))
        .catch(() => {}),
    );
  } else if (event.data === "forget-contacts") {
    event.waitUntil(caches.delete(CONTACTS_CACHE));
  }
});

self.addEventListener("fetch", (event) => {
  if (event.request.mode !== "navigate") return;
  const path = new URL(event.request.url).pathname;
  if (path === CONTACTS) {
    event.respondWith(
      fetch(event.request).catch(() => caches.open(CONTACTS_CACHE).then((c) => c.match(CONTACTS)).then((r) => r ?? caches.match(OFFLINE))),
    );
    return;
  }
  event.respondWith(fetch(event.request).catch(() => caches.match(OFFLINE)));
});
