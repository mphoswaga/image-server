// Publish trusted application files before the runtime uploads directory.
// Only anonymous, standalone teaching tools and the connection screen may
// enter the app cache. Never include a generated page or an account response.
const path = require("node:path");
const { readFileSync } = require("node:fs");
const { createHash } = require("node:crypto");
const publicDir = path.join(__dirname, "public");
const offlineFiles = [
  "/ls-app/offline.html",
  "/ls-app/install.js",
  "/ls-app/icon-192.png",
  "/interactive.html",
  "/teaching-board.css?v=1",
  "/teaching-lab.js?v=1",
  "/teaching-board.js?v=1",
];
function registerWebApp(app) {
  const worker = readFileSync(path.join(__dirname, "lesson-worker.js"), "utf8");
  const revision = createHash("sha256").update(worker);
  const assets = new Set([
    "/app.webmanifest",
    "/ls-app/install.html",
    "/ls-app/install.css",
    "/ls-app/entry.css",
    "/ls-app/maskable-512.png",
    "/ls-app/icon-512.png",
    "/ls-app/apple-touch-icon.png",
  ]);
  for (const url of offlineFiles) {
    const file = url.split("?")[0];
    assets.add(file);
    revision.update(url).update(readFileSync(path.join(publicDir, file)));
  }
  const version = revision.digest("hex").slice(0, 20);
  const script =
    `const VERSION = "${version}", OFFLINE_FILES = ${JSON.stringify(offlineFiles)};\n` +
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
  app.get("/install", (_req, res) => {
    res
      .set("Cache-Control", "no-cache")
      .sendFile(path.join(publicDir, "ls-app/install.html"));
  });
}
module.exports = { registerWebApp, offlineFiles };
