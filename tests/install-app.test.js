const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { registerWebApp, offlineFiles } = require("../lessonscope-web-app");
const origin = "https://lesson.test";
const file = (url) =>
  readFileSync(path.join(__dirname, "../public", url.split("?")[0]));

test("teacher and learner pages share a standalone app with real install icons and stable, session-free shortcuts", () => {
  const manifest = JSON.parse(file("/app.webmanifest"));
  assert.equal(manifest.id, "/");
  assert.equal(manifest.scope, "/");
  assert.equal(manifest.start_url, "/?launch=app");
  assert.equal(manifest.display, "standalone");
  assert.deepEqual(
    manifest.shortcuts.map((x) => x.url),
    ["/?launch=lessons", "/?launch=games", "/start", "/interactive.html"],
  );
  assert.deepEqual(
    manifest.icons.filter((i) => i.purpose === "any").map((i) => i.sizes),
    ["192x192", "512x512"],
  );
  for (const icon of manifest.icons) {
    const png = file(icon.src);
    assert.equal(png.toString("hex", 0, 8), "89504e470d0a1a0a");
    assert.equal(png.readUInt32BE(16) + "x" + png.readUInt32BE(20), icon.sizes);
  }
  for (const page of [
    "index",
    "start",
    "join",
    "assignment",
    "my-work",
    "play",
    "tomato/index",
    "codequest-academy",
    "interactive",
    "ls-app/install",
  ]) {
    const html = file(page + ".html").toString();
    assert.equal(
      html.match(/rel="manifest" href="\/app.webmanifest"/g)?.length,
      1,
      page,
    );
  }
});

function worker() {
  const routes = new Map();
  registerWebApp({ get: (url, handler) => routes.set(url, handler) });
  let code;
  routes.get("/lesson-worker.js")(null, {
    set(name, value) {
      assert.equal(name, "Cache-Control");
      assert.equal(value, "no-cache");
      return this;
    },
    type(mime) {
      assert.equal(mime, "application/javascript");
      return this;
    },
    send(body) {
      code = body;
    },
  });
  const events = {},
    deleted = [],
    stored = [];
  let cacheName;
  const runtime = {
    URL,
    Request: class extends Request {
      constructor(input, opts) {
        super(new URL(input, origin), opts);
      }
    },
    self: {
      location: { origin },
      clients: { claim() {} },
      addEventListener(type, cb) {
        events[type] = cb;
      },
    },
    fetch: async () => {
      throw Error("disconnected");
    },
    caches: {
      async open(name) {
        cacheName = name;
        return {
          addAll: async (list) => stored.push(...list),
          match: async (url) =>
            stored.find((req) => req.url === new URL(url, origin).href),
        };
      },
      keys: async () => ["other-app", "lessonscope-models-old", cacheName],
      delete: async (key) => deleted.push(key),
    },
  };
  vm.runInNewContext(code, runtime);
  function run(type) {
    let pending;
    events[type]({
      waitUntil(promise) {
        pending = promise;
      },
    });
    return pending;
  }
  function visit(url, opts = {}) {
    let pending;
    events.fetch({
      request: {
        url: new URL(url, origin).href,
        method: "GET",
        mode: "navigate",
        ...opts,
      },
      respondWith(promise) {
        pending = promise;
      },
    });
    return pending;
  }
  return { run, visit, runtime, stored, deleted };
}

test("only public model dependencies and the recovery screen are cached, without credentials", async () => {
  const w = worker();
  await w.run("install");
  const allowed = [
    "/ls-app/offline.html",
    "/ls-app/icon-192.png",
    "/ls-app/install.js",
    "/interactive.html",
    "/teaching-board.css?v=1",
    "/teaching-lab.js?v=1",
    "/teaching-board.js?v=1",
  ];
  assert.deepEqual([...offlineFiles].sort(), allowed.sort());
  assert.deepEqual(
    w.stored.map((r) => r.url).sort(),
    allowed.map((u) => origin + u).sort(),
  );
  for (const req of w.stored) {
    assert.equal(req.credentials, "omit");
    assert.equal(req.redirect, "error");
    assert.equal(req.cache, "reload");
  }
  for (const match of file("interactive.html")
    .toString()
    .matchAll(/(?:<script [^>]*src|<link rel="stylesheet" href)="([^"]+)"/g)) {
    assert.ok(allowed.includes(match[1]), match[1]);
  }
  await w.run("activate");
  assert.deepEqual(w.deleted, ["lessonscope-models-old"]);
  for (const url of [
    "/",
    "/?launch=app",
    "/?launch=games",
    "/?launch=lessons",
    "/start",
    "/join",
  ]) {
    assert.equal((await w.visit(url)).url, origin + "/ls-app/offline.html");
  }
  for (const url of allowed)
    assert.equal((await w.visit(url)).url, origin + url);
});

test("sessions, live calls, submissions, other origins and unrecognised URLs bypass the worker", async () => {
  const w = worker();
  for (const url of [
    "/api/me",
    "/api/student/me",
    "/api/students",
    "/oauth",
    "/?reset=abc",
    "/?launch=games&code=secret",
    "/play/123?activity=tomato",
    "/interactive.html?token=abc",
    "/assignment/abc",
    "https://outside.test/interactive.html",
  ]) {
    assert.equal(w.visit(url), undefined, url);
  }
  assert.equal(w.visit("/", { mode: "cors" }), undefined);
  assert.equal(w.visit("/start", { method: "POST" }), undefined);
  assert.equal(w.visit("/interactive.html", { method: "HEAD" }), undefined);
  for (const status of [200, 403, 500]) {
    const response = { status };
    w.runtime.fetch = async () => response;
    assert.equal(await w.visit("/"), response);
    assert.equal(await w.visit("/interactive.html"), response);
  }
  assert.equal(w.stored.length, 0);
});

test("install prompts require a click, are used once and disappear after installation", async () => {
  const events = {};
  const win = {
    addEventListener(name, fn) {
      events[name] = fn;
    },
  };
  win.top = win.self = win;
  const link = {
    style: { removeProperty() {}, setProperty() {} },
    addEventListener(name, fn) {
      events[name] = fn;
    },
  };
  const document = {
    querySelectorAll: () => [link],
    getElementById: () => null,
  };
  vm.runInNewContext(file("/ls-app/install.js").toString(), {
    window: win,
    navigator: {},
    document,
    matchMedia: () => ({ matches: false }),
  });
  let called = 0,
    cancelled = 0;
  const click = {
    preventDefault() {
      cancelled++;
    },
  };
  events.beforeinstallprompt({
    prompt() {
      called++;
    },
    preventDefault() {},
    userChoice: Promise.resolve({ outcome: "dismissed" }),
  });
  assert.equal(called, 0);
  await events.click(click);
  await events.click(click);
  assert.equal(called, 1);
  assert.equal(cancelled, 1);
  assert.equal(link.hidden, false);
  events.appinstalled();
  assert.equal(link.hidden, true);
});
