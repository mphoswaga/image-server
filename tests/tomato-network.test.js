const test = require("node:test");
const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const { WebSocketServer } = require("ws");
const { register, registerPage } = require("../tomato-tag");
const { packMove, unpackMove, unpack } = require("../public/tomato/wire");

test("both game URLs use the same two cacheable bundles and a versioned font", () => {
  const routes = new Map();
  let page;
  registerPage({
    get(route, serve) {
      if (typeof route === "string") return routes.set(route, serve);
      assert.match("/tomato/", route);
      assert.match("/tomato/index.html", route);
      assert.doesNotMatch("/tomato/connection", route);
      serve(
        {},
        {
          set(key, value) {
            assert.equal(key, "Cache-Control");
            assert.equal(value, "no-store");
            return this;
          },
          type() {
            return this;
          },
          send(html) {
            page = html;
          },
        },
      );
    },
  });
  assert.equal(routes.size, 3);
  assert.match(page, /id="startup"/);
  assert.match(page, /id="voiceCast"/);
  assert.doesNotMatch(page, /(src|href)="[^"]+\.svg"/);
  const files = [...page.matchAll(/(?:src|href)="([^"]+\.(?:js|css))"/g)].map(
    (m) => m[1],
  );
  assert.equal(files.length, 2);
  function asset(name) {
    const serve = routes.get("/tomato/" + name);
    assert.ok(serve, name);
    function fetch(gzip) {
      let body;
      const headers = {};
      serve(
        { acceptsEncodings: (encoding) => gzip && encoding === "gzip" },
        {
          set(k, v) {
            headers[k] = v;
            return this;
          },
          vary(k) {
            assert.equal(k, "Accept-Encoding");
            return this;
          },
          type() {
            return this;
          },
          send(data) {
            body = data;
          },
        },
      );
      assert.match(headers["Cache-Control"], /immutable/);
      assert.equal(headers["Content-Encoding"], gzip ? "gzip" : undefined);
      return body;
    }
    const bytes = fetch(false);
    assert.deepEqual(require("node:zlib").gunzipSync(fetch(true)), bytes);
    assert.ok(
      name.includes(
        require("node:crypto")
          .createHash("sha256")
          .update(bytes)
          .digest("hex")
          .slice(0, 16),
      ),
    );
    return bytes;
  }
  const css = asset(files.find((n) => n.endsWith(".css"))).toString();
  const js = asset(files.find((n) => n.endsWith(".js"))).toString();
  assert.match(css, /--sky:url\("data:image\/svg\+xml;base64,/);
  assert.doesNotMatch(css, /url\([\w/-]+\.svg\)/);
  assert.ok(asset(css.match(/url\((titan-[a-f0-9]+\.ttf)\)/)[1]).length);
  assert.match(js, /"fleet\/5.svg":"data:image/);
  assert.doesNotMatch(js, /BossArt|boss[0-4]\.webp/);
  new (require("node:vm").Script)(js);
  const read = (name) =>
    require("node:fs").readFileSync(
      require.resolve("../public/tomato/" + name),
      "utf8",
    );
  let offset = 0;
  for (const [, file] of read("index.html").matchAll(
    /<script defer src="([^"]+)"/g,
  )) {
    const at = js.indexOf(read(file), offset);
    assert.ok(at >= offset, file);
    offset = at + 1;
  }
});

test("8-byte controls preserve aim, direction, tap and sequence, including sliced buffers", () => {
  for (const seq of [1, 16383])
    for (const fire of [true, false]) {
      const move = {
        type: "move",
        seq,
        fire,
        x: -0.78,
        y: 1,
        angle: -Math.PI / 3,
      };
      const bytes = Buffer.from(packMove(move));
      assert.equal(bytes.length, 8);
      const frame = Buffer.concat([Buffer.alloc(12), bytes]).subarray(12);
      assert.deepEqual(unpackMove(frame), {
        ...move,
        angle: Math.fround(move.angle),
      });
      frame.writeFloatLE(NaN, 4);
      assert.equal(unpackMove(frame), null);
    }
  assert.equal(unpackMove(Buffer.alloc(6)), null);
  assert.equal(unpackMove(Buffer.alloc(8, 255)), null);
});

// Exercise the real room, clock, session and packet handlers without binding
// a network port. Only the WebSocket transport and time are simulated.
function classroom(t, size = 30, mode = "defense", recordClass, start = true) {
  let enter,
    tick,
    now = 100000;
  const server = new EventEmitter();
  t.mock.method(Date, "now", () => now);
  t.mock.method(global, "setInterval", (fn) => {
    tick = fn;
    return { unref() {} };
  });
  t.mock.method(
    WebSocketServer.prototype,
    "handleUpgrade",
    (_, socket, head, done) => done(socket),
  );
  const game = {
    id: "demo",
    teacherId: "host",
    questions: [{ question: "Pick A", options: ["A", "B"], correctIndex: 0 }],
  };
  register({
    app: {
      get() {},
      post(path, auth, fn) {
        enter = fn;
      },
    },
    recordClass,
    roster: { getRoster: () => ({ id: "selected", name: "Grade 2B1" }) },
    games: {
      getGame: () => game,
      getRosterIds: () => (recordClass ? ["selected"] : []),
      isStudentRemoved: () => false,
    },
    gameSessionCanAccess: () => true,
  }).attach(server);
  class Peer extends EventEmitter {
    readyState = 1;
    bufferedAmount = 0;
    frames = [];
    messages = [];
    send(data) {
      if (typeof data === "string") this.messages.push(JSON.parse(data));
      else this.frames.push(data);
    }
    last(type) {
      return this.messages.filter((m) => m.type === type).at(-1);
    }
    input(m) {
      this.emit("message", JSON.stringify(m), false);
    }
    ping() {
      this.emit("pong");
    }
  }
  function connect(name, frameVersion) {
    let key;
    const ws = new Peer();
    enter(
      {
        params: { id: game.id },
        body: {
          frameVersion,
          action: "open",
          mode,
          squads: 0,
          rosterId: "selected",
          className: "Ignore this",
        },
        userId: name ? null : game.teacherId,
        gameSession: name
          ? { gameId: game.id, studentId: name, name, rosterId: "selected" }
          : null,
      },
      {
        set() {},
        json(response) {
          key = response.key;
        },
      },
    );
    assert.ok(key);
    server.emit(
      "upgrade",
      {
        url: "/ws/tomato",
        headers: {
          host: "class.test",
          origin: "https://class.test",
          "sec-websocket-protocol": key,
        },
      },
      ws,
      null,
    );
    return ws;
  }
  const host = connect();
  const pupils = Array.from({ length: size }, (_, i) => connect("Pilot " + i));
  if (start) host.input({ type: "start" });
  return {
    host,
    pupils,
    connect,
    advance(n = 1) {
      for (let i = 0; i < n; i++) {
        now += 50;
        tick();
      }
    },
    reply(ws, delay) {
      const stamp = ws.last("probe").stamp;
      const before = now;
      now = stamp + delay;
      ws.input({ type: "reading", stamp, fps: 60 });
      now = before;
    },
  };
}
test("lobby reports are batched for the host and a slow pupil never gates launch", (t) => {
  const { host, pupils, advance, connect } = classroom(
    t,
    30,
    "defense",
    null,
    false,
  );
  for (const p of pupils.slice(0, 28))
    p.input({ type: "prepared", state: "ready" });
  pupils[28].input({ type: "prepared", state: "simple" });
  pupils[29].input({ type: "prepared", state: "invalid" });
  advance(5);
  assert.equal(host.messages.filter((m) => m.type === "prepared").length, 1);
  assert.deepEqual(host.last("prepared").states, [
    ...Array(28).fill("ready"),
    "simple",
  ]);
  assert.ok(
    pupils.every((p) => !p.last("prepared") && !p.last("room").prepared),
  );
  pupils[28].input({ type: "prepared", state: "ready" });
  advance(5);
  assert.equal(host.last("prepared").states[28], "ready");
  pupils[0].emit("close");
  const rejoined = connect("Pilot 0");
  assert.equal(host.last("room").prepared[0], null);
  rejoined.input({ type: "prepared", state: "ready" });
  advance(5);
  assert.equal(host.last("prepared").states[0], "ready");
  host.input({ type: "start" });
  assert.equal(host.last("room").phase, "play");
  pupils[29].input({ type: "prepared", state: "ready" });
  advance(5);
  assert.equal(host.messages.filter((m) => m.type === "prepared").length, 3);
});

test("thirty players in six squads share the frame load and only teachers see the full device list", (t) => {
  const { host, pupils, advance, reply } = classroom(t);
  const [a, b] = pupils;
  a.emit(
    "message",
    Buffer.from(packMove({ seq: 15, fire: true, x: 0, y: 0, angle: 0 })),
    true,
  );
  b.input({ type: "move", seq: 7, fire: false, x: 0, y: 0, angle: 0 });
  advance();
  assert.equal(pupils.filter((p) => p.frames.length === 1).length, 15);
  advance(19);
  assert.ok(pupils.every((p) => p.frames.length === 10));
  assert.equal(unpack(a.frames.at(-1)).ack, 15);
  assert.equal(unpack(b.frames.at(-1)).ack, 7);
  assert.ok(pupils.every((p) => !p.last("devices")));
  for (const delay of [100, 110, 1784]) {
    advance(60);
    reply(a, delay);
    reply(b, 300);
  }
  advance(20);
  host.input({ type: "focus", index: 2 });
  const { rows } = host.last("devices");
  assert.equal(rows.length, 30);
  assert.equal(new Set(rows.map((r) => r.squad)).size, 6);
  assert.equal(rows[0].typical, 110);
  assert.equal(rows[0].ms, 1784);
  assert.equal(rows[1].typical, 300);
  assert.equal(rows[1].fps, 60);
  assert.ok(rows[2].stale);
  assert.ok(rows.every((r) => r.answering));
  assert.ok(pupils.every((p) => !p.last("devices")));
});
test("questions and answers do not wait for a background update or a queued snapshot", (t) => {
  const {
    pupils: [a, b],
    advance,
  } = classroom(t, 2, "tag");
  a.bufferedAmount = 200;
  advance(199);
  assert.equal(a.frames.length, 0);
  advance();
  assert.ok(a.last("quiz").id);
  assert.equal(a.frames.length, 1);
  a.bufferedAmount = 0;
  advance(100);
  assert.equal(a.frames.length, 6);
  assert.ok(b.last("quiz").id);
  // A burst of stale movement after Wi-Fi stalls must not swallow an answer.
  for (let i = 0; i < 42; i++)
    a.input({ type: "move", seq: i + 1, x: 0, y: -1, angle: 0 });
  a.input({ type: "answer", id: a.last("quiz").id, choice: 0 });
  assert.equal(a.last("answer").ok, true);
  advance();
  assert.equal(a.last("quiz").id, undefined);
  assert.equal(unpack(a.frames.at(-1)).players[0].boost, 9950);
  advance(20);
  assert.equal(a.frames.length, 17);
});

function browserClass(file, name, globals = {}) {
  const source = require("node:fs").readFileSync(
    require.resolve("../public/tomato/" + file),
    "utf8",
  );
  return require("node:vm").runInNewContext(source + "\n" + name, {
    window: {},
    ...globals,
  });
}
test("the teacher can distinguish a single spike from sustained delay while looking at another squad", () => {
  const nodes = {};
  const el = (type, textContent) => ({
    type,
    textContent,
    children: [],
    append(...kids) {
      this.children.push(...kids);
    },
    replaceChildren(...kids) {
      this.children = kids;
    },
    classList: { toggle() {} },
  });
  const $ = (id) => (nodes[id] ??= el("div", ""));
  const Projector = browserClass("projector", "Projector", {
    $,
    el,
    document: { createElement: el },
  });
  const director = Object.create(Projector.prototype);
  director.arena = {
    room: {
      phase: "play",
      you: -1,
      players: [{ name: "A" }],
      squads: [{}, {}],
    },
  };
  director.devices([
    { name: "A", squad: "Orion", online: true, ms: 260, typical: 255, fps: 60 },
    {
      name: "B",
      squad: "Aurora",
      online: true,
      ms: 1784,
      typical: 130,
      answering: true,
      fps: 60,
    },
    { name: "C", squad: "Aurora", online: true, ms: 90, typical: 95, fps: 60 },
  ]);
  assert.match(
    $("healthSummary").textContent,
    /3 pilots across 2 squads · 2 flagged/,
  );
  const [b, a, c] = $("deviceRows").children.map((row) => row.children);
  assert.equal(b[0].children[0].textContent, "Aurora");
  assert.equal(b[1].textContent, "—");
  assert.equal(b[4].textContent, "Answering · Delay spike");
  assert.equal(a[4].textContent, "High delay");
  assert.equal(c[4].textContent, "Smooth");
});
test("old positions do not pull a moving pilot back during a 1784 ms round trip", () => {
  const Arena = browserClass("arena", "Arena", {
    Tomato: require("../public/tomato/engine"),
  });
  const arena = Object.assign(Object.create(Arena.prototype), {
    inputs: [
      { seq: 3, at: 0, x: 1, y: 0 },
      { seq: 4, at: 140, x: 0, y: 0 },
    ],
    predicted: { x: 542, y: 500 },
    received: 1784,
    correctX: 0,
    correctY: 0,
    room: { w: 3000, h: 1500 },
  });
  arena.reconcile({ x: 500, y: 500 }, { ack: 0 });
  assert.equal(arena.correctX, 0);
  arena.reconcile({ x: 545, y: 500 }, { ack: 4, time: 900, ackAt: 900 });
  assert.equal(arena.correctX, 3);
  assert.ok(arena.inputs[0].confirmed);
});

test("The teacher's selected roster supplies the cast to every pilot and late takes never replace a running briefing", (t) => {
  let publish,
    calls = 0;
  const { host, pupils } = classroom(t, 3, "defense", (code, defense, cb) => {
    calls++;
    assert.equal(code, "2B1");
    assert.ok(defense);
    publish = cb;
    cb({ boss0: { src: "queen.mp3" } }, false);
  });
  assert.equal(calls, 1);
  for (const ws of [host, ...pupils]) {
    assert.equal(ws.last("voices").code, "2B1");
    assert.equal(ws.last("voices").clips.boss0.src, "queen.mp3");
  }
  publish(
    {
      captain: { src: "too-late.mp3" },
      boss0: { src: "queen.mp3" },
      boss1: { src: "crusher.mp3" },
    },
    true,
  );
  for (const ws of [host, ...pupils]) {
    assert.equal(ws.last("voices").clips.captain, undefined);
    assert.equal(ws.last("voices").clips.boss1.src, "crusher.mp3");
  }
});

test("30 connected pilots survive two minutes and a returning pilot keeps the same seat", (t) => {
  const { host, pupils, advance, connect } = classroom(t);
  const pilot = pupils[8];
  const seat = pilot.last("room");
  advance(2399);
  pilot.emit("close");
  advance(141);
  const back = connect("Pilot 8");
  const after = back.last("room");
  assert.equal(after.phase, "play");
  assert.equal(after.you, seat.you);
  assert.equal(after.group, seat.group);
  assert.equal(after.defense.stage, 1);
  assert.equal(host.last("devices").rows.length, 30);
  advance(20);
  assert.ok(back.frames.length > 0);
  assert.ok(pupils[2].frames.length > 100);
});

async function playerConnection() {
  let now = 0,
    check,
    loads = 0;
  const nodes = {},
    listeners = {},
    timers = new Map(),
    peers = [];
  const node = () => ({
    children: [],
    add() {},
    append() {},
    setAttribute() {},
    removeAttribute() {},
  });
  const getElementById = (id) => (nodes[id] ??= node());
  const arena = { reset() {}, release() {} };
  const api = browserClass("client", "({arena})", {
    document: {
      getElementById,
      createElement: node,
      querySelectorAll: () => [],
    },
    location: {
      search: "?game=test",
      protocol: "https:",
      host: "class.test",
      reload() {
        loads++;
      },
    },
    navigator: { onLine: true },
    URLSearchParams,
    AbortSignal,
    Option: class {},
    Audio: class {
      pause() {}
    },
    Arena: class {
      constructor() {
        return arena;
      }
    },
    Projector: class {},
    Mission: { useCast() {} },
    Battle: { clearFinal() {} },
    LobbyMusic: { show() {} },
    fetch: async () => ({
      ok: true,
      status: 200,
      json: async () => ({ key: "ticket" }),
    }),
    performance: { now: () => now },
    setInterval(fn) {
      check = fn;
    },
    clearInterval() {},
    setTimeout(fn, ms) {
      timers.set(fn, ms);
      return fn;
    },
    clearTimeout(fn) {
      timers.delete(fn);
    },
    addEventListener(name, fn) {
      (listeners[name] ??= []).push(fn);
    },
    WebSocket: class {
      constructor(url) {
        assert.equal(url, "wss://class.test/ws/tomato");
        peers.push(this);
        this.readyState = 1;
      }
      close() {
        this.readyState = 3;
      }
    },
  });
  await new Promise(setImmediate);
  assert.equal(peers.length, 1);
  api.arena.room = { phase: "play", you: 0 };
  return {
    nodes,
    arena,
    peers,
    timers,
    loads: () => loads,
    check(t) {
      now = t;
      check();
    },
    fire(name) {
      for (const f of listeners[name]) f({ persisted: true });
    },
  };
}
test("a student reports local readiness once and recovers after a late sprite", async () => {
  const { arena, peers, nodes } = await playerConnection();
  const sent = [];
  peers[0].send = (data) => sent.push(JSON.parse(data));
  arena.room = { phase: "lobby", you: 0, defense: {} };
  arena.onLoad(10, 20, 0);
  assert.equal(nodes.launchProgress.value, 50);
  assert.equal(sent.length, 0);
  arena.onLoad(20, 20, 1);
  assert.equal(nodes.startup.hidden, true);
  arena.onLoad(20, 20, 1);
  arena.onLoad(20, 20, 0);
  arena.onLoad(20, 20, 0);
  assert.deepEqual(sent, [
    { type: "prepared", state: "simple" },
    { type: "prepared", state: "ready" },
  ]);
  arena.room.phase = "play";
  arena.onLoad(20, 20, 1);
  assert.equal(sent.length, 2);
});

test("brief connection gaps and interrupted boss entrances recover in place", async () => {
  const { arena, peers, check, nodes, timers } = await playerConnection();
  const s = peers[0];
  check(6100);
  assert.match(nodes.status.textContent, /slow/);
  assert.equal(s.readyState, 1);
  s.onmessage({ data: new ArrayBuffer(8) });
  assert.equal(nodes.status.hidden, true);
  arena.room.defense = { remaining: 10000 };
  check(17300);
  assert.equal(s.readyState, 1);
  assert.equal(timers.size, 0);
  check(22000);
  assert.equal(s.readyState, 3);
  assert.equal(timers.size, 1);
});
test("restoring a class tab rejoins once without a forced page reload or a stale socket", async () => {
  const { fire, peers, timers, loads } = await playerConnection();
  fire("pagehide");
  fire("pageshow");
  peers[0].onclose({ code: 1006 });
  await new Promise(setImmediate);
  assert.equal(peers.length, 2);
  assert.equal(loads(), 0);
  assert.equal(timers.size, 0);
  peers[1].onclose({ code: 1006 });
  fire("online");
  fire("online");
  assert.equal(timers.size, 1);
  const [[retry, delay]] = timers;
  assert.ok(delay <= 750);
  await retry();
  assert.equal(peers.length, 3);
  assert.equal(timers.size, 0);
});
test("the arena still loads the original SVGs if the face script is unavailable", () => {
  const FX = browserClass("impacts", "ImpactFX");
  const effects = Object.create(FX.prototype);
  const sprite = {};
  effects.fleet = [{ states: [{ sprite }] }];
  effects.reset();
  let drawn;
  effects.drawEnemy(
    {
      drawImage(tile) {
        drawn = tile;
      },
    },
    { id: 0, health: 100 },
    { stage: 1 },
    sprite,
    100,
    100,
    300,
    12,
    false,
  );
  assert.equal(drawn, sprite);
});
test("student link retries temporary failures but returns authentication errors immediately", async () => {
  const src = require("node:fs").readFileSync(
    require.resolve("../public/play.html"),
    "utf8",
  );
  const code = src.slice(
    src.indexOf("async function gameLookup"),
    src.indexOf("async function loadGame"),
  );
  const loading = {
    append(button) {
      this.button = button;
    },
  };
  const codes = [0, 503, 200, 401, 403, 0, 0, 0, 0];
  const lookup = require("node:vm").runInNewContext(code + ";gameLookup", {
    GAME_ID: "test",
    location: { search: "?activity=tomato" },
    URLSearchParams,
    AbortSignal,
    $: () => loading,
    document: { createElement: () => ({}) },
    setTimeout: (fn) => fn(),
    fetch: async (url, opts) => {
      assert.equal(url, "/api/game/test");
      assert.equal(opts.method, undefined);
      const status = codes.shift();
      if (!status) throw Error("timeout");
      return { status };
    },
  });
  for (const status of [200, 401, 403])
    assert.equal((await lookup()).status, status);
  assert.equal(await lookup(), null);
  assert.equal(loading.button.textContent, "Try again");
  assert.equal(codes.length, 0);
});

test("compact sockets restart independently after congestion, quizzes and a reconnect", (t) => {
  const { decode } = require("../public/tomato/frames");
  const { pupils, connect, advance } = classroom(t, 3, "tag");
  const p = connect("Joining", 1);
  advance(6);
  const full = (packet) => packet instanceof ArrayBuffer;
  assert.ok(full(p.frames[0]));
  assert.ok(!full(p.frames[1]));
  assert.ok(pupils.every((q) => q.frames.every(full)));
  let previous;
  for (const packet of p.frames) {
    previous = decode(previous, full(packet) ? packet : packet.slice().buffer);
    assert.ok(previous);
  }
  assert.equal(unpack(previous).time, 250);
  p.bufferedAmount = 200;
  advance(10);
  assert.equal(p.frames.length, 3);
  p.bufferedAmount = 0;
  advance(2);
  assert.ok(full(p.frames.at(-1)));
  advance(40);
  assert.ok(full(p.frames.at(-1)));
  advance(142);
  assert.ok(p.last("quiz").id);
  assert.ok(full(p.frames.at(-1)));
  p.input({ type: "answer", id: p.last("quiz").id, choice: 0 });
  advance(1);
  assert.ok(full(p.frames.at(-1)));
  assert.equal(unpack(p.frames.at(-1)).players[3].boost, 9950);
  p.emit("close");
  const replacement = connect("Joining", 1);
  advance(4);
  assert.equal(replacement.last("room").you, 3);
  assert.ok(full(replacement.frames[0]));
  assert.ok(!full(replacement.frames[1]));
});

test("holding auto-aim scans once per actual throw and uses the latest target", () => {
  const Tomato = require("../public/tomato/engine");
  const Arena = browserClass("arena", "Arena", { Tomato });
  let scans = 0;
  const target = { x: 300, y: 100, id: 1, online: true, lives: 1 };
  const me = { x: 100, y: 100, id: 0, lives: 1 };
  const moves = [];
  const a = Object.assign(Object.create(Arena.prototype), {
    fx: { reset() {} },
    labels: new Map(),
    room: { controls: "keyboard", w: 1200, h: 800 },
    send: (m) => moves.push(m),
    pop() {},
  });
  a.reset();
  a.keys.add("Space");
  a.frame = {
    get players() {
      scans++;
      return [me, target];
    },
  };
  a.predicted = { x: 100, y: 100 };
  for (let t = 0; t < 400; t += 10) a.control(me, t, 0.01);
  target.x = 100;
  target.y = 300;
  a.control(me, 400, 0.01);
  assert.equal(scans, 2);
  assert.deepEqual(
    moves.filter((m) => m.fire).map((m) => m.angle),
    [0, Math.PI / 2],
  );
});

test("movement skips leaderboard work and the teacher sees the actual boost", () => {
  const Arena = browserClass("arena", "Arena", { Tomato: require("../public/tomato/engine") });
  const Projector = browserClass("projector", "Projector", { Arena });
  let updates = 0;
  const messages = [];
  const director = Object.assign(Object.create(Projector.prototype), {
    names: ["A"],
    key: "ready",
    log: (text) => messages.push(text),
    updateLeaders() {
      updates++;
    },
    updateCamera() {},
  });
  const p = { id: 0, lives: 3, online: true, x: 45, score: 0 };
  const old = { players: [p] };
  let prior = old;
  for (const [firePower, fireSpeed] of [[1,0], [1,1], [2,1], [3,1], [3,1], [0,1]]) {
    const frame = { players: [{ ...p, x: 75, boost: 9900, firePower, fireSpeed }] };
    director.update(frame, prior);
    prior = frame;
  }
  assert.equal(updates, 0);
  assert.deepEqual(
    messages.map((text) => text.split("activated ")[1]),
    ["Power 1!", "Speed 1!", "Power 2!", "Power MAX!"],
  );
  director.update({ players: [{ ...p, score: 100 }] }, old);
  assert.equal(updates, 1);
});

test("a pilot can stack real crate answers alongside old tabs in a mixed room", (t) => {
  const { decode } = require("../public/tomato/frames");
  const { connect, pupils, advance, host } = classroom(t, 2, "tag", null, false);
  const pilot = connect("Stacker", 2);
  host.input({ type: "start" });
  const id = pilot.last("room").you;
  let frame;
  for (const kind of ["power", "rapid", "power"]) {
    advance(2);
    const room = unpack(pupils[0].frames.at(-1));
    const next = room.crates.find(c => !c.kind);
    assert.ok(next);
    // Move to the requested real crate without waiting for keyboard input.
    const crate = (() => {
      let snapshot;
      for (const packet of pilot.frames) {
        snapshot = decode(snapshot, packet instanceof ArrayBuffer ? packet : packet.slice().buffer);
      }
      return unpack(snapshot).crates.find(c => c.kind === kind);
    })();
    assert.ok(crate);
    Object.assign(pilot.p, { x: crate.x, y: crate.y });
    advance();
    const quiz = pilot.last("quiz");
    assert.equal(quiz.crate.kind, kind);
    pilot.input({ type: "answer", id: quiz.id, choice: 0 });
    advance();
    frame = unpack(pilot.frames.at(-1));
    assert.equal(frame.players[id].quiz, false);
    assert.equal(unpack(pupils[0].frames.at(-1)).players.length, 3);
  }
  assert.equal(frame.players[id].firePower, 2);
  assert.equal(frame.players[id].fireSpeed, 1);
  assert.equal(frame.players[id].powerMs, 9950);
  assert.ok(frame.players[id].speedMs < 9950);
});

test("motion compression is negotiated per tab and resets after a delayed frame", (t) => {
  const { decode } = require("../public/tomato/frames");
  const { connect, advance, host } = classroom(t, 2, "tag", null, false);
  const old = connect("Old", 2), current = connect("Current", 3);
  host.input({ type: "start" });
  for (const peer of [old, current])
    peer.input({type: "move", x: 0, y: 0, angle: 0.25, fire: true, seq: 11});
  advance(6);
  for (const [peer, marker] of [[old, 65535], [current, 65534]]) {
    const [first, ...rest] = peer.frames;
    let base = first;
    assert.equal(unpack(base).players.length, 4);
    for (const packet of rest) {
      const bytes = packet.slice().buffer;
      assert.equal(new DataView(bytes).getUint16(0, true), marker);
      base = decode(base, bytes);
      assert.equal(unpack(base).ack, 11);
    }
  }
  current.bufferedAmount = 1000;
  advance(10);
  current.bufferedAmount = 0;
  advance(2);
  assert.ok(current.frames.at(-1) instanceof ArrayBuffer);
  assert.equal(unpack(current.frames.at(-1)).ack, 11);
});

test("only the teacher can end the origin and a late pilot sees the shared clock", t => {
  const { host, pupils, advance, connect } = classroom(t, 12);
  const skip = {type:"skipOrigin", stage:1};
  advance(1200);
  assert.equal(host.last("room").defense.remaining, 40000);
  pupils[0].input(skip);
  advance(321);
  const late = connect("Late");
  assert.equal(late.last("room").defense.remaining, 23950);
  host.input({type:"pause"});
  host.input(skip);
  advance(50);
  host.input({type:"resume"});
  assert.equal(late.last("room").defense.remaining, 23950);
  host.input(skip);
  advance(2);
  for (const ws of [host,...pupils,late]) {
    assert.equal(ws.last("room").defense.remaining, 0);
    assert.equal(ws.last("room").phase, "play");
  }
});

test("mobile auto-fire waits for a reachable target, respects speed and stops on blur", () => {
  const Tomato = require("../public/tomato/engine");
  const document = {hidden:false};
  const Arena = browserClass("arena", "Arena", {Tomato, document});
  const me = {x:100,y:100,id:0,lives:1,fireSpeed:3,firePower:2};
  const target = {x:100,y:300,id:1,lives:1,online:true,shield:100};
  const moves = [];
  const a = Object.assign(Object.create(Arena.prototype), {
    fx:{reset(){}}, labels:new Map(), room:{controls:"mouse",w:1800,h:800},
    send:m=>moves.push(m), pop(){}, autoFire:true
  });
  a.reset();
  a.frame = {players:[me,target]};
  a.predicted = {...me};
  const step = t=>a.control(me,t,0.01);
  const shots = ()=>moves.filter(m=>m.fire);
  step(0);
  target.shield=0;
  target.x=1500;
  step(100);
  assert.equal(shots().length,0);
  target.x=100;
  step(200);
  step(399);
  assert.equal(shots().length,1);
  assert.equal(shots()[0].angle,Math.PI/2);
  assert.equal(a.ghosts.length,3);
  step(400);
  a.blurred=true;
  step(600);
  a.blurred=false;
  document.hidden=true;
  step(800);
  document.hidden=false;
  a.autoFire=false;
  step(1000);
  assert.equal(shots().length,2);
  a.autoFire=true;
  a.frame.defense={barrier:true,enemies:[{id:0,x:250,y:100}]};
  step(1200);
  assert.equal(shots().length,2);
  a.frame.defense.barrier=false;
  step(1300);
  assert.equal(shots().length,3);
  assert.equal(shots()[2].angle,0);
});

function deviceLaunch(defense = {}) {
  const ui = {}, scenes = [], frames = [];
  let deadline;
  const Arena = browserClass("arena", "Arena", {
    document: {
      getElementById: id => ui[id] ??= {},
      querySelector: () => null,
      createElement: () => ({getContext: () => ({setTransform(){}, fillText(){}})}),
    },
    Adventure: {
      opening: (_, t, assets, clip, quiet, tag) => scenes.push(tag ? "tag"+t : t),
      ending: () => scenes.push("end"),
      origin: (_, i) => scenes.push("boss"+i)
    },
    performance: {now: () => 0},
    requestAnimationFrame: fn => frames.push(fn),
    cancelAnimationFrame(){},
    setTimeout: fn => { deadline = fn; },
    clearTimeout(){},
  });
  const a = Object.assign(Object.create(Arena.prototype), {
    room: {phase:"lobby", defense, players:[{online:true},{online:true}]},
    loaded:1, total:1, missing:new Set(), assets:{}, fx:{sheets:{}},
  });
  a.prepareLaunch();
  a.loadingStatus();
  return {a, scenes, ui, frame: t => frames.shift()(t), expire: () => deadline()};
}

test("device readiness waits for all story samples and survives lobby updates", () => {
  const {a, scenes, ui, frame} = deviceLaunch();
  assert.equal(ui.start.disabled,true);
  const job = a.preflight;
  for(let n=0;n<12;n++) {
    a.prepareLaunch();
    assert.equal(a.preflight,job);
    assert.equal(ui.start.disabled,true);
    frame(n*16);
  }
  assert.deepEqual(scenes,[8,18,35,49,"boss0","boss1","boss2","boss3","boss4","end"]);
  assert.equal(ui.start.disabled,false);
  assert.equal(job.fallback,false);
  assert.ok(!job.slow);
});

test("Tag warms the shorter opening without loading boss scenes", () => {
  const {a, scenes, ui, frame} = deviceLaunch(null);
  for(let n=0;n<5;n++)frame(n*16);
  assert.deepEqual(scenes,["tag3","tag10","tag18"]);
  assert.equal(ui.start.disabled,false);
  assert.equal(a.preflight.fallback,false);
});

test("slow devices choose lighter animation and a stalled rehearsal cannot block launch", () => {
  const {a, ui, frame, expire} = deviceLaunch();
  for(const t of [10,80,150]) frame(t);
  assert.ok(a.preflight.slow);
  expire();
  assert.equal(ui.start.disabled,false);
  assert.equal(a.preflight.fallback,true);
  frame(4000);
  assert.equal(a.preflight.step,3);
});

test("joining an active story cancels pending readiness callbacks", () => {
  const {a, scenes, frame, expire} = deviceLaunch();
  a.room.briefingMs=21000;
  a.cancelLaunch();
  a.onLoad=()=>assert.fail("stale progress");
  frame(16);
  expire();
  assert.equal(a.preflight,null);
  assert.deepEqual(scenes,[]);
});

test("a reconnect burst preserves 35 pilots and sends one shared roster update", (t) => {
  const { host, pupils, advance, connect } = classroom(t, 35, "defense");
  advance(80);
  const broadcasts = () => host.messages.filter(m => m.type === "room").length;
  const before = broadcasts();
  for (const p of pupils) p.emit("close");
  const returned = pupils.map((p,i) => {
    const back = connect("Pilot " + i,3);
    assert.equal(back.last("room").you,p.last("room").you);
    return back;
  });
  advance(4);
  assert.equal(broadcasts()-before,1);
  assert.ok(returned.every(p=>p.frames.length && p.frames[0] instanceof ArrayBuffer));
});

test("100 simulated pupils across three independent arenas survive two minutes and simultaneous reconnects", t => {
  const rooms = [35,35,30].map(n => classroom(t,n,"defense"));
  for (let second=0;second<126;second++) {
    for (const room of rooms) {
      if(second===120) {
        for(const p of room.pupils) p.emit("close");
        room.pupils = room.pupils.map((p,i)=>{
          const back=room.connect("Pilot "+i,3);
          assert.equal(back.last("room").group,p.last("room").group);
          assert.equal(back.last("room").you,p.last("room").you);
          return back;
        });
      }
      room.advance(20);
    }
  }
  for (const {pupils,host} of rooms) {
    assert.equal(host.last("devices").rows.length,pupils.length);
    assert.ok(pupils.every(p=>p.frames.length>0 && p.last("room").phase==="play"));
  }
});

for (const [mode, seconds] of [["tag",28],["squad",28],["defense",60]]) {
  test(mode+" briefing uses the room clock and supports late seats and teacher skip", t => {
    const {host,pupils,advance,connect}=classroom(t,6,mode,null,false);
    host.input({type:"brief"});
    assert.equal(host.last("room").briefingMs,seconds*1000);
    advance(410);
    const late=connect("New seat");
    assert.equal(late.last("room").briefingMs,seconds*1000-20500);
    pupils[0].input({type:"start"});
    assert.equal(host.last("room").phase,"lobby");
    host.input({type:"start"});
    for(const ws of [host,...pupils,late]){
      assert.equal(ws.last("room").phase,"play");
      assert.equal(ws.last("room").briefingMs,0);
    }
    host.input({type:"end"});
    for(const ws of [host,...pupils,late]){
      assert.equal(ws.last("room").phase,"ended");
      assert.equal(ws.last("room").teacherEnded,true);
    }
  });
}

test("defence briefing does not launch at the old audio boundary", t => {
  const {host,advance}=classroom(t,6,"defense",null,false);
  host.input({type:"brief"});
  advance(1199);
  assert.equal(host.last("room").phase,"lobby");
  advance(1);
  assert.equal(host.last("room").phase,"play");
  assert.equal(host.last("room").teacherEnded,false);
});

test("rapid fire retains only active local predictions and ignores another pilot's identical shot ID", () => {
  const Arena = browserClass("arena", "Arena", {});
  const arena = Object.assign(Object.create(Arena.prototype), { fx:{reset(){}}, labels:new Map() });
  arena.reset();
  arena.received = 1500;
  arena.inputs.push({seq: 4, confirmed: true}, {seq: 5, confirmed: false});
  const ghosts = arena.ghosts;
  for (let id=16; id<24; id++) ghosts.push({ id, at: 500 });
  const other = {owner: 1, id: 16}, own = {owner: 0, id: 17};
  arena.matchShots([other, own], 0);
  assert.equal(arena.ghosts, ghosts);
  assert.deepEqual(Array.from(ghosts, b=>b.id), [17,20,21,22,23]);
  assert.equal(own.local, true);
  assert.equal(other.local, undefined);
  arena.matchShots([], 0);
  assert.deepEqual(Array.from(ghosts, b=>b.id), [20,21,22,23]);
  arena.received = 2500;
  arena.matchShots([], 0);
  assert.equal(ghosts.length, 0);
});
