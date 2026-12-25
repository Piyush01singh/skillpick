// Network first, so a new deployment is seen at once. The cache only answers
// when the network does not, which lets search work offline.
const CACHE = "skillpick-v1";
const CORE = [
  "./",
  "style.css",
  "app.js",
  "playground.js",
  "search.js",
  "search-index.json",
  "examples.json",
  "mark.svg",
];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(CORE)));
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET" || request.headers.has("range") || new URL(request.url).origin !== self.location.origin)
    return;
  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response.status === 200) {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(request, copy));
        }
        return response;
      })
      .catch(async () => (await caches.match(request)) ?? Response.error()),
  );
});
