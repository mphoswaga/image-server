// VERSION and OFFLINE_FILES are injected from the exact public files at startup.
const PREFIX = "lessonscope-models-";
const CACHE = PREFIX + VERSION;
const fallback = "/ls-app/offline.html";
const entryPages = new Set([
  "/",
  "/index.html",
  "/install",
  "/start",
  "/start.html",
  "/join",
  "/join.html",
  "/my-work",
  "/my-work.html",
  "/practice",
  "/student/practice",
  "/newsletters.html",
]);
self.addEventListener("install", (event) => {
  // Let Chrome retire the old worker after existing windows close. Never
  // interrupt an active lesson, assessment or game for a background update.
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) =>
        cache.addAll(
          OFFLINE_FILES.map(
            (path) =>
              new Request(path, {
                credentials: "omit",
                cache: "reload",
                redirect: "error",
              }),
          ),
        ),
      ),
  );
});
self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(
        names
          .filter((key) => key.startsWith(PREFIX) && key !== CACHE)
          .map((key) => caches.delete(key)),
      );
      await self.clients.claim();
    })(),
  );
});
self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  const path = url.pathname + url.search;
  const modelFile = OFFLINE_FILES.includes(path);
  const entry =
    request.mode === "navigate" &&
    entryPages.has(url.pathname) &&
    (!url.search || /^\?launch=(app|lessons|games)$/.test(url.search));
  // All other traffic (including APIs, sign-in, uploads and game assets)
  // stays on Chrome's normal path. Never cache a response at runtime.
  if (!modelFile && !entry) return;
  event.respondWith(
    (async () => {
      try {
        // HTTP errors are still authoritative. Fall back only on network failure.
        return await fetch(request);
      } catch (err) {
        const cache = await caches.open(CACHE);
        const saved = await cache.match(modelFile ? path : fallback);
        if (!saved) throw err;
        return saved;
      }
    })(),
  );
});
