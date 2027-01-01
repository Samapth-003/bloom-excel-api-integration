// Keeps the page working without a connection. The network always wins when it answers.
const CACHE = "bloom-excel-api-integration-4";
const FILES = [
  "./",
  "./app.webmanifest",
  "./icon-192.png",
  "./icon-512.png",
  "./icon.svg",
  "./index.html",
  "./shared/bloom-core.js",
  "./shared/bloom-ui.css",
  "./shared/bloom-ui.js",
  "./shared/sample-instruments.json",
  "./src/api.js",
  "./src/convert.js",
  "./src/index.js",
  "./src/page.css",
  "./src/page.js",
  "./src/sample.json",
  "./src/xlsx.js"
];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (event) => {
  // Other Bloom pages can share this address, so only this page's old copies go.
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("bloom-excel-api-integration-") && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  const path = url.pathname.slice(new URL("./", self.location).pathname.length);
  // Only the page's own files. Data and keys are never stored.
  if (event.request.method !== "GET" || url.origin !== self.location.origin || !FILES.includes("./" + path)) return;
  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (response.ok) {
          const copy = response.clone();
          event.waitUntil(caches.open(CACHE).then((cache) => cache.put(url.pathname, copy)));
        }
        return response;
      })
      .catch(async () => (await caches.match(url.pathname)) ?? caches.match(new URL("./" + path, self.location))),
  );
});
