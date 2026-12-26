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
    caches.open(CACHE).then((cache) =>
      cache.addAll(
        [...OFFLINE_FILES, ...ACADEMY_FILES].map(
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
// Cache only known packaged media and public content-addressed game resources.
// Range requests use a complete cached audio file when possible.
const immutableGame = (path) =>
  /^(?:\/code-static\/[a-f0-9]{16}\/[\w.-]+\.(?:css|js)|\/tomato\/flight-[a-f0-9]{16}\.(?:js|css)|\/tomato\/titan-[a-f0-9]{16}\.ttf|\/cq-static\/[a-f0-9]{16}\/(?:[\w.-]+\.(?:css|js)|assets\/colonyquest\/[\w./-]+\.(?:webp|png|mp3|wav)))$/.test(
    path,
  );
const pending = new Map();
async function cachedAsset(path) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(path);
  if (hit) return hit;
  if (!pending.has(path)) {
    pending.set(
      path,
      (async () => {
        const response = await fetch(
          new Request(path, { credentials: "omit", redirect: "error" }),
        );
        const type = response.headers.get("Content-Type") || "";
        if (
          response.ok &&
          response.status === 200 &&
          (!immutableGame(path) ||
            /\bimmutable\b/.test(
              response.headers.get("Cache-Control") || "",
            )) &&
          /^(?:image\/|audio\/|font\/|application\/(?:javascript|x-font|font|octet-stream)|text\/(?:css|javascript))/.test(
            type,
          )
        ) {
          try {
            await cache.put(path, response.clone());
          } catch {}
        }
        return response;
      })().finally(() => pending.delete(path)),
    );
  }
  return (await pending.get(path)).clone();
}
async function gameResponse(request, path) {
  // Avoid downloading a full audio file during playback unless already warm.
  const range = request.headers?.get("Range");
  if (!range) return cachedAsset(path);
  const saved = await (await caches.open(CACHE)).match(path);
  const match = /^bytes=(\d+)-(\d*)$/.exec(range);
  if (!saved || !match) return fetch(request);
  const blob = await saved.blob();
  const start = Number(match[1]),
    end = Math.min(blob.size - 1, match[2] ? Number(match[2]) : blob.size - 1);
  if (start > end || start >= blob.size)
    return new Response(null, {
      status: 416,
      headers: { "Content-Range": "bytes */" + blob.size },
    });
  return new Response(blob.slice(start, end + 1), {
    status: 206,
    headers: {
      "Content-Type":
        saved.headers.get("Content-Type") || "application/octet-stream",
      "Content-Length": String(end - start + 1),
      "Content-Range": "bytes " + start + "-" + end + "/" + blob.size,
      "Accept-Ranges": "bytes",
    },
  });
}
const warming = new Map();
self.addEventListener("message", (event) => {
  if (event.data?.offlineLessonReady && event.ports?.[0]) {
    event.waitUntil(
      caches
        .open(CACHE)
        .then(async (cache) => {
          const ready = await cache.match("/ls-app/offline-lessons.html");
          event.ports[0].postMessage(!!ready);
        })
        .catch(() => event.ports[0].postMessage(false)),
    );
    return;
  }
  const pack = event.data?.prepareGame;
  if (!Object.hasOwn(WARM_PACKS, pack)) return;
  if (!warming.has(pack)) {
    // One download at a time per game avoids competing with lobby traffic.
    warming.set(
      pack,
      (async () => {
        for (const path of WARM_PACKS[pack]) {
          try {
            await cachedAsset(path);
          } catch {}
        }
      })().finally(() => warming.delete(pack)),
    );
  }
  event.waitUntil(warming.get(pack));
});
self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  const path = url.pathname + url.search;
  const academyPage =
    request.mode === "navigate" && url.pathname === "/codequest-academy.html";
  const modelFile =
    OFFLINE_FILES.includes(path) || ACADEMY_FILES.includes(path) || academyPage;
  if (GAME_MEDIA.includes(path) || immutableGame(path)) {
    event.respondWith(gameResponse(request, path).catch(() => fetch(request)));
    return;
  }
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
        const saved = await cache.match(
          academyPage ? "/codequest-academy.html" : modelFile ? path : fallback,
        );
        if (!saved) throw err;
        return saved;
      }
    })(),
  );
});
