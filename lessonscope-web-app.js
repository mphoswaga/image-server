// Publish trusted application files before the runtime uploads directory.
// Only anonymous, standalone teaching tools and the connection screen may
// enter the app cache. Never include a generated page or an account response.
const path = require("node:path");
const { readFileSync, readdirSync } = require("node:fs");
const { createHash } = require("node:crypto");
const publicDir = path.join(__dirname, "public");
const offlineFiles = [
  "/ls-app/offline.html",
  "/ls-app/offline-lessons.html",
  "/ls-app/offline-library.js",
  "/ls-app/offline-lessons-page.js",
  "/ls-app/offline-lessons.css",
  "/teach-live.css?v=2",
  "/teach-live.js?v=2",
  "/teaching-board.css?v=2",
  "/teaching-board.js?v=2",
  "/teaching-preview.js?v=7",
  "/teaching-checks.js?v=4",
  "/live-tools.js?v=1",
  "/ls-app/install.js",
  "/ls-app/icon-192.png",
  "/interactive.html",
  "/teaching-board.css?v=1",
  "/teaching-lab.js?v=1",
  "/teaching-board.js?v=1",
];
// These are anonymous, packaged teaching resources. CodeQuest Academy
// saves its practice progress on the device and can run without a server.
const academyFiles = [
  "/ls-app/game-cache.js",
  "/codequest-academy.html",
  "/codequest-academy.css?v=2",
  "/codequest-finn.css?v=1",
  "/educscope.css?v=1",
  "/codequest-strands.js?v=1",
  "/codequest-lab-core.js?v=1",
  "/codequest-curriculum.js?v=1",
  "/codequest-guide.js?v=2",
  "/codequest-finn.js?v=1",
  "/codequest-academy.js?v=3",
  "/assets/codequest/ship.svg",
  "/assets/codequest/rock.svg",
  "/assets/codequest/treasure.svg",
  "/assets/codequest/finn.webp",
];
const packagedMedia = (directory, extensions) =>
  readdirSync(path.join(publicDir, directory), { recursive: true })
    .filter((name) => extensions.test(name))
    .sort()
    .map((name) => "/" + directory + "/" + name);
const soundAndArt = /\.(?:svg|webp|png|mp3|m4a|wav|ttf|woff2)$/;
const tomatoMedia = packagedMedia("tomato", /\.(?:m4a|mp3)$/);
const codeMedia = packagedMedia("assets/codequest", soundAndArt);
const narration = packagedMedia("assets/game-narration", /\.mp3$/).filter(
  (url) => /\/(?:colony-|action-)/.test(url),
);
const colonyFiles = packagedMedia(
  "assets/colonyquest",
  /\.(?:webp|png|mp3|wav)$/,
);
const colonyVersion = createHash("sha256")
  .update(
    colonyFiles
      .map(
        (url) =>
          url.slice("/assets/colonyquest/".length) +
          ":" +
          createHash("sha256")
            .update(readFileSync(path.join(publicDir, url)))
            .digest("hex")
            .slice(0, 16),
      )
      .join("\n"),
  )
  .digest("hex")
  .slice(0, 16);
const gameMedia = [...tomatoMedia, ...codeMedia, ...narration, ...colonyFiles];
const standardVoices = require("./tomato-voices").publicVoicePaths();
const warmPacks = {
  tomato: [...standardVoices, ...tomatoMedia],
  colony: colonyFiles
    .filter((url) =>
      /\/(?:moonroot-meadow|living-underground|living-chamber|pip-worker|queen|guardian|meadow-bird-atlas|meadow-spider-atlas)\.webp$/.test(
        url,
      ),
    )
    .map((url) => "/cq-static/" + colonyVersion + url)
    .concat(narration.filter((url) => /colony-0\.mp3$/.test(url))),
  code: codeMedia.filter((url) => !url.endsWith(".png")),
};
function registerWebApp(app) {
  const worker = readFileSync(path.join(__dirname, "lesson-worker.js"), "utf8");
  const revision = createHash("sha256").update(worker);
  const assets = new Set([
    "/app.webmanifest",
    "/ls-app/install.html",
    "/ls-app/game-cache.js",
    "/ls-app/install.css",
    "/ls-app/entry.css",
    "/ls-app/maskable-512.png",
    "/ls-app/icon-512.png",
    "/ls-app/apple-touch-icon.png",
  ]);
  for (const url of [...offlineFiles, ...academyFiles, ...gameMedia]) {
    const file = url.split("?")[0];
    assets.add(file);
    revision.update(url).update(readFileSync(path.join(publicDir, file)));
  }
  revision.update(JSON.stringify(warmPacks));
  const version = revision.digest("hex").slice(0, 20);
  const script =
    `const VERSION = "${version}", OFFLINE_FILES = ${JSON.stringify(offlineFiles)}, ACADEMY_FILES = ${JSON.stringify(academyFiles)}, GAME_MEDIA = ${JSON.stringify([...gameMedia, ...standardVoices])}, WARM_PACKS = ${JSON.stringify(warmPacks)};\n` +
    worker;
  app.get("/lesson-worker.js", (_req, res) => {
    res
      .set("Cache-Control", "no-cache")
      .type("application/javascript")
      .send(script);
  });
  for (const url of assets) {
    app.get(url, (_req, res) => {
      if (url === "/app.webmanifest") res.type("application/manifest+json");
      res.set("Cache-Control", "no-cache").sendFile(path.join(publicDir, url));
    });
  }
  const codequestPage = readFileSync(
    path.join(publicDir, "codequest.html"),
    "utf8",
  ).replace(
    /(src|href)="\/([\w.-]+\.(?:css|js))(?:\?[^"]*)?"/g,
    (_, attr, file) => {
      const body = readFileSync(path.join(publicDir, file));
      const digest = createHash("sha256")
        .update(body)
        .digest("hex")
        .slice(0, 16);
      const url = "/code-static/" + digest + "/" + file;
      app.get(url, (_req, res) =>
        res
          .set("Cache-Control", "public, max-age=31536000, immutable")
          .type(path.extname(file))
          .send(body),
      );
      return attr + '="' + url + '"';
    },
  );
  app.get("/codequest.html", (_req, res) =>
    res.set("Cache-Control", "no-store").type("html").send(codequestPage),
  );
  app.get("/install", (_req, res) => {
    res
      .set("Cache-Control", "no-cache")
      .sendFile(path.join(publicDir, "ls-app/install.html"));
  });
}
module.exports = {
  registerWebApp,
  offlineFiles,
  academyFiles,
  gameMedia,
  warmPacks,
};
