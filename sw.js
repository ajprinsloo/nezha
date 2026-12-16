/* Service worker: keeps the app and every build picture you've opened available offline. */
const VERSION = "v1";
const SHELL = `nezha-shell-${VERSION}`;
const IMAGES = "nezha-images";
const SHELL_FILES = [
  "./",
  "index.html",
  "app.js",
  "styles.css",
  "manifest.webmanifest",
  "data/builds.json",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/apple-touch-icon.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(SHELL).then((c) => c.addAll(SHELL_FILES)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("nezha-shell-") && k !== SHELL).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Build pictures: once saved, always served from the iPad.
  if (url.pathname.includes("/images/")) {
    event.respondWith(cacheFirst(req));
    return;
  }

  // The app itself: answer from the cache straight away, refresh it in the background.
  event.respondWith(staleWhileRevalidate(req));
});

async function cacheFirst(req) {
  const cache = await caches.open(IMAGES);
  const hit = await cache.match(req.url);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) cache.put(req.url, res.clone());
  return res;
}

async function staleWhileRevalidate(req) {
  const cache = await caches.open(SHELL);
  const isPage = req.mode === "navigate";
  const key = isPage ? "index.html" : req;
  const hit = await cache.match(key, { ignoreSearch: isPage });
  const update = fetch(req)
    .then((res) => {
      if (res.ok) cache.put(key, res.clone());
      return res;
    })
    .catch(() => hit);
  return hit || update;
}
