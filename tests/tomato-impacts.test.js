const { test } = require("node:test");
const assert = require("node:assert/strict");
const Effects = require("../public/tomato/impacts");
const { Match } = require("../public/tomato/engine");
const { pack, unpack } = require("../public/tomato/wire");

// Exercise the actual client with decoded frames. Canvas artwork is made in
// the browser, so use distinct placeholders for the cached states and pieces.
function viewer(options = {}) {
  const fx = Object.create(Effects.prototype);
  fx.fleet = Array.from({ length: 5 }, (_, stage) => ({
    states: Array.from({ length: 5 }, (_, damage) => ({ stage, damage })),
    pieces: [0, 1, 2, 3].map((i) => ({ i })),
  }));
  fx.reset();
  fx.cues = [];
  fx.play = (_, kind) => fx.cues.push(kind);
  const arena = { room: { you: 0 }, ...options };
  return {
    fx,
    arena,
    step: (old, f) => fx.update(f, old, arena, 1000 + f.time),
  };
}
const shot = (x, y, angle, owner = 0) => ({
  x,
  y,
  angle,
  id: 22,
  ttl: 500,
  owner,
});
function frame(time, health, flags = 0, shots = []) {
  return {
    time,
    shots,
    players: [
      { id: 0, score: 0, online: true, splash: 0, x: 270, y: 500 },
      { id: 1, score: 0, online: true, splash: 0, x: 800, y: 500 },
    ],
    defense: {
      stage: 2,
      barrier: 0,
      enemies: [{ id: 0, x: 500, y: 500, health, flags }],
    },
  };
}
test("impacts follow the arriving tomato, including distinct owners sharing one id", () => {
  const { fx, step } = viewer();
  const a = shot(330, 500, 0),
    b = shot(500, 330, Math.PI / 2, 1);
  const old = frame(100, 100, 0, [a, b]);
  const f = frame(200, 98, 1, [b]);
  step(old, f);
  assert.equal(fx.hits.length, 1);
  assert.equal(fx.hits[0].kind, "tomato");
  assert.equal(fx.hits[0].angle, Math.PI);
  assert.equal(fx.hits[0].splat, true);
  assert.equal(fx.chips.length, 0);
  const next = frame(300, 98, 1);
  next.shots = [b];
  step(f, next);
  assert.equal(fx.hits.length, 1, "a lingering flash is not another hit");
  const more = frame(400, 98, 1);
  step(next, more);
  assert.equal(
    fx.hits.length,
    2,
    "the HP percentage can round to the same value",
  );
  assert.equal(fx.hits[1].angle, -Math.PI / 2);
});
test("guards, quiz barriers and Phantom copies deflect with no damage or recoil", () => {
  for (const [id, flags, barrier, color] of [
    [0, 4, 0, "shield"],
    [0, 0, 3, "shield"],
    [0, 2, 0, "violet"],
    [41, 0, 0, "violet"],
  ]) {
    const { fx, step } = viewer();
    const old = frame(100, 80, flags, [shot(id ? 410 : 330, 500, 0)]);
    const f = frame(200, 80, flags);
    for (const state of [old, f]) {
      state.defense.enemies[0].id = id;
      state.defense.barrier = barrier;
    }
    step(old, f);
    assert.equal(fx.hits.length, 1);
    assert.equal(fx.hits[0].kind, color);
    assert.equal(fx.hits[0].splat, false);
    assert.equal(fx.chips.length, 0);
    assert.equal(fx.kick, null);
  }
});
test("each threshold drops once, skipped levels catch up and late joins show the right silhouette", () => {
  const { fx, step } = viewer();
  const early = frame(100, 81),
    late = frame(200, 39, 1);
  step(null, early);
  step(early, late);
  assert.deepEqual(
    fx.chips.map((p) => p.part.i),
    [0, 1, 2],
  );
  step(late, frame(300, 38, 1));
  assert.equal(fx.chips.length, 3);
  assert.equal(fx.cues[0], "break");
  fx.reset();
  step(null, late);
  assert.equal(fx.chips.length, 0);
  assert.equal(fx.hits.length, 0);
  for (let s = 1; s <= 5; s++) {
    for (const [hp, damage] of [
      [100, 0],
      [81, 0],
      [80, 1],
      [60, 2],
      [40, 3],
      [20, 4],
      [0, 4],
    ]) {
      assert.deepEqual(fx.state(s, hp), { stage: s - 1, damage });
    }
  }
  const other = frame(300, 100);
  other.defense.stage = 3;
  step(late, other);
  assert.equal(fx.hits.length, 0);
});
test("misses, expiry, transitions and ordinary quiz prompts create no fake hits", () => {
  const { fx, step } = viewer();
  const old = frame(100, 100, 4, [
    shot(200, 500, 0),
    { ...shot(340, 500, 0), ttl: 50 },
  ]);
  const next = frame(200, 100, 4);
  step(old, next);
  next.defense.enemies = [];
  step(old, next);
  const quiz = frame(300, 99, 1);
  quiz.players[0].quiz = true;
  step(old, quiz);
  step(old, frame(1500, 10));
  assert.deepEqual(fx.hits, []);
  assert.deepEqual(fx.chips, []);
});
test("pilot splashes and disappearing aliens trigger once and reduced motion suppresses flying parts", () => {
  const { fx, step } = viewer({ quiet: true });
  const old = frame(100, 81),
    f = frame(200, 78, 1);
  old.defense.enemies.push({ id: 1, x: 200, y: 300, health: 20, flags: 0 });
  f.players[1].splash = 600;
  step(old, f);
  assert.equal(fx.hits.length, 3);
  assert.equal(fx.hits[0].kind, "violet");
  assert.equal(fx.hits[2].enemy, null);
  assert.equal(fx.chips.length, 0);
  assert.equal(fx.kick, null);
  const next = frame(300, 78, 1);
  next.players[1].splash = 500;
  step(f, next);
  assert.equal(fx.hits.length, 3);
  for (let i = 0; i < 100; i++) fx.add({ at: i }, true);
  assert.equal(fx.hits.length, 10);
  fx.reset();
  old.defense = f.defense = null;
  step(old, f);
  assert.equal(fx.hits[0].kind, "tomato");
});
test("real defense collision and binary snapshot trigger a gold burst without changing game state", () => {
  const { fx, step } = viewer();
  const game = new Match(
    [{ question: "A?", options: ["A", "B"], correctIndex: 0 }],
    0,
    5,
    "keyboard",
    "defense",
  );
  game.join("a", "A");
  game.join("b", "B");
  game.start();
  game.time = 62000;
  game.defense.stage = 1;
  game.defense.enemies = [{ id: 0, x: 500, y: 500, hp: 81, max: 100 }];
  const b = {
    owner: 0,
    id: 22,
    x: 330,
    y: 500,
    vx: 660,
    vy: 0,
    super: true,
    expires: game.time + 1000,
  };
  game.shots = [b];
  const old = unpack(pack(game));
  game.time += 100;
  b.x += 66;
  assert.ok(game.defense.hit(game, b));
  game.shots = [];
  const now = unpack(pack(game)),
    before = structuredClone(now);
  step(old, now);
  assert.equal(fx.hits[0].kind, "gold", "a piece breaks away");
  assert.equal(fx.hits[1].kind, "gold", "the super tomato lands");
  assert.equal(fx.hits[1].enemy, 0);
  assert.equal(fx.chips.length, 1);
  assert.deepEqual(now, before);
  assert.equal(game.players[0].score, 5);
});

test("lobby prepares the fleet once and recovers artwork even after a slow download", () => {
  const vm = require("node:vm");
  const fs = require("node:fs");
  const fields = { start: {}, deviceStatus: {}, deviceProgress: {} };
  const images = [],
    timers = new Set(),
    prepared = [];
  const ctx = {
    beginPath() {},
    arc() {},
    fill() {},
    clearRect() {},
    drawImage() {},
  };
  const env = {
    window: {},
    Image: class {
      constructor() {
        images.push(this);
      }
    },
    document: {
      getElementById: (id) => fields[id],
      createElement: () => ({ getContext: () => ctx }),
    },
    setTimeout(fn, delay) {
      assert.equal(delay, 6000);
      timers.add(fn);
      return fn;
    },
    clearTimeout(fn) {
      timers.delete(fn);
    },
  };
  vm.runInNewContext(
    fs.readFileSync(require.resolve("../public/tomato/arena"), "utf8"),
    env,
  );
  const arena = Object.assign(Object.create(env.window.Arena.prototype), {
    assets: {},
    loaded: 0,
    total: 0,
    missing: new Set(),
    room: { phase: "lobby", players: [{ online: true }, { online: true }] },
    fx: { prepare: (i) => prepared.push(i) },
  });
  arena.loadFleet();
  arena.loadFleet();
  arena.loadingStatus();
  assert.equal(images.length, 6);
  assert.equal(fields.start.disabled, true);
  for (const image of images.slice(1)) image.onload();
  assert.equal(fields.deviceProgress.value, 5);
  assert.equal(fields.start.disabled, true);
  assert.equal(timers.size, 1);
  for (const fn of timers) fn();
  assert.equal(fields.start.disabled, false);
  assert.match(fields.deviceStatus.textContent, /simple graphics/);
  images[0].onload();
  assert.equal(arena.loaded, 6);
  assert.equal(fields.deviceProgress.hidden, true);
  assert.match(fields.deviceStatus.textContent, /ready on this device/);
  assert.deepEqual(prepared, [1, 2, 3, 4, 0]);
  arena.room.players[1].online = false;
  arena.loadingStatus();
  assert.equal(fields.start.disabled, true);
});

test("power-ups show the next correct-answer reward for each pilot on the map and quiz", () => {
  const fs = require("node:fs");
  const window = {};
  const image = {
    getAttribute() {
      return this.src;
    },
  };
  const reward = {};
  require("node:vm").runInNewContext(
    fs.readFileSync(require.resolve("../public/tomato/arena"), "utf8"),
    {
      window,
      document: { querySelector: () => image, getElementById: () => reward },
    },
  );
  const arena = Object.create(window.Arena.prototype);
  arena.room = { you: 1 };
  for (const [chain, expected, label] of [
    [null, "triple", "Triple tomatoes"],
    [0, "rapid", "Rapid fire"],
    [1, "rapid", "Rapid fire"],
    [2, "triple", "Triple tomatoes"],
    [3, "triple", "Triple tomatoes"],
    [4, "super", "Super tomatoes"],
    [5, "super", "Super tomatoes"],
  ]) {
    const d = chain == null ? null : { powers: [5, chain] };
    assert.equal(window.Arena.nextReward(d, 1), expected);
    arena.showReward(d, false);
    assert.equal(image.src, "crate-" + expected + ".svg");
    assert.ok(reward.textContent.includes(label));
    const svg = fs.readFileSync(
      require.resolve("../public/tomato/" + image.src),
      "utf8",
    );
    assert.ok(svg.includes("<title>" + label + "</title>"));
    assert.ok(!svg.includes("?"));
  }
});
