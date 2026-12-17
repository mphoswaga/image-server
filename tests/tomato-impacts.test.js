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
  const orders = new Set();
  for (let s = 1; s <= 5; s++) {
    const breaks = [];
    let damage = 0;
    for (let hp = 100; hp >= 0; hp--) {
      const state = fx.state(s, hp);
      assert.equal(state.stage, s - 1);
      if (state.damage !== damage) {
        assert.equal(state.damage, ++damage);
        breaks.push(hp);
      }
    }
    assert.equal(damage, 4);
    orders.add(breaks.join(","));
  }
  assert.equal(orders.size, 5);
  const other = frame(300, 100);
  other.defense.stage = 3;
  step(late, other);
  assert.equal(fx.hits.length, 0);
});
test("rapid hits queue separate breaks and follow the boss until release", () => {
  for (let stage = 1; stage <= 5; stage++) {
    const { fx, step, arena } = viewer();
    const frames = [frame(100, 100), frame(200, 50, 1), frame(300, 10, 1)];
    for (const f of frames) f.defense.stage = stage;
    step(frames[0], frames[1]);
    step(frames[1], frames[2]);
    const d = frames[2].defense,
      e = d.enemies[0];
    assert.equal(fx.chips.length, 4);
    assert.equal(fx.visibleLevel(stage, e.health), 1);
    assert.equal(fx.hits.filter((h) => h.kind === "gold").length, 1);
    for (let i = 1; i < 4; i++) {
      const chip = fx.chips[i];
      assert.ok(chip.at - fx.chips[i - 1].at >= 200);
      fx.release(e, d, chip.at - 1, arena);
      assert.equal(fx.visibleLevel(stage, e.health), i);
      assert.equal(chip.released, false);
      e.drawX = 500 + i * 21;
      fx.release(e, d, chip.at, arena);
      fx.release(e, d, chip.at + 1, arena);
      assert.equal(fx.visibleLevel(stage, e.health), i + 1);
      assert.equal(chip.x, e.drawX);
      assert.equal(fx.reaction.at, chip.at);
      assert.equal(fx.reaction.break, true);
    }
    assert.equal(fx.hits.filter((h) => h.kind === "gold").length, 4);
    assert.equal(fx.cues.filter((s) => s === "break").length, 4);
  }
});
test("a sustained volley lets the flinch finish and a new stage clears pending reactions", () => {
  const { fx, step } = viewer();
  const a = frame(100, 100, 0, [shot(330, 500, 0)]);
  const b = frame(200, 99, 1);
  step(a, b);
  assert.equal(fx.reaction.side, -1);
  const c = frame(300, 97, 1);
  step(b, c);
  assert.equal(fx.reaction.at, 1200);
  const d = frame(400, 10, 1);
  step(c, d);
  assert.equal(fx.chips.length, 4);
  const next = frame(500, 100);
  next.defense.stage = 3;
  step(d, next);
  assert.equal(fx.reaction, null);
  assert.equal(fx.chips.length, 0);
  for (const options of [{ quiet: true }, { reduced: true }]) {
    const light = viewer(options);
    light.step(a, d);
    assert.equal(light.fx.chips.length, 0);
    assert.equal(light.fx.reaction, null);
    assert.equal(light.fx.visibleLevel(2, 10), 4);
  }
});
test("portrait poses change on hits and blinks, and voice motion stops with playback", () => {
  const face = require("../public/tomato/faces");
  assert.equal(face.speech({ paused: true, currentTime: 0.1 }), 0);
  assert.equal(face.speech({ ended: true, currentTime: 0.1 }), 0);
  assert.ok(face.speech({ currentTime: 0.1 }) > 0);
  for (let stage = 1; stage <= 5; stage++) {
    function pose(t, hp, reaction) {
      const log = [];
      let depth = 0;
      const c = new Proxy(
        {},
        {
          get:
            (_, key) =>
            (...args) => {
              if (key === "save") depth++;
              if (key === "restore") depth--;
              assert.ok(depth >= 0);
              for (const n of args) assert.ok(Number.isFinite(n));
              log.push([key, ...args]);
            },
        },
      );
      face.draw(c, stage, t, hp, reaction, 0.6);
      assert.equal(depth, 0);
      return JSON.stringify(log);
    }
    const idle = pose(1200, 100);
    assert.notEqual(pose(1200, 100, { at: 1170, side: 1 }), idle);
    assert.notEqual(
      pose(1200, 100, { at: 1170, side: 1, blocked: true }),
      idle,
    );
    assert.notEqual(pose(1200, 10), idle);
    assert.equal(pose(1200, 100, { at: 0, side: -1 }), idle);
    const blink = [3020, 3900, 4430, 2710, 3550][stage - 1] + 95 - stage * 427;
    assert.ok(pose(blink, 100).length < pose(blink + 200, 100).length);
  }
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
  game.defense.enemies = [{ id: 0, x: 500, y: 500, hp: 85, max: 100 }];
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
  let idle;
  env.requestIdleCallback = (fn, options) => {
    assert.equal(options.timeout, 500);
    idle = fn;
  };
  images[0].onload();
  assert.equal(prepared.length, 4);
  assert.match(fields.deviceStatus.textContent, /simple graphics/);
  idle();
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
      Tomato: require("../public/tomato/engine"),
      document: { querySelector: () => image, getElementById: () => reward },
    },
  );
  const arena = Object.create(window.Arena.prototype);
  arena.room = { you: 1 };
  for (const [chain, expected, label] of [
    [null, "power", "Firepower"],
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
    assert.ok(reward.textContent.toLowerCase().includes(
      expected === "power" ? "twin tomatoes" : label.toLowerCase()));
    const svg = fs.readFileSync(
      require.resolve("../public/tomato/" + image.src),
      "utf8",
    );
    assert.ok(svg.includes("<title>" + label + "</title>"));
    assert.ok(!svg.includes("?"));
  }
});

test("only the first plate has a brief slow beat, then falls away completely", () => {
  const { progress } = require("../public/tomato/destruction");
  for (const first of [false, true]) {
    let prior = 0;
    for (let ms = 0; ms <= 1800; ms++) {
      const u = progress(ms, first);
      assert.ok(u >= prior && u <= 1 && u - prior < 0.005);
      prior = u;
    }
    assert.equal(prior, 1);
  }
  assert.ok(progress(145, true) > 0.2);
  assert.ok(progress(365, true) - progress(145, true) < 0.021);
  assert.ok(progress(365, false) - progress(145, false) > 0.2);
  assert.equal(progress(1080, false), 1);
  assert.ok(progress(1600, true) < 1);
  assert.equal(progress(1645, true), 1);
});

test("seams, falling armour and five finales reuse local art and leave no active debris", () => {
  const { prepare } = require("../public/tomato/destruction");
  let depth = 0, draws = 0, pixels = 0;
  const c = new Proxy({
    save() { depth++; },
    restore() { assert.ok(depth-- > 0); },
    drawImage(tile, ...coords) {
      assert.ok(tile);
      assert.ok(coords.every(Number.isFinite));
      draws++;
    },
    createRadialGradient() { return { addColorStop() {} }; },
  }, {
    get: (obj, key) => obj[key] ?? (() => {}),
  });
  const art = prepare((w, h) => {
    pixels += w * h;
    return { width: w, height: h, getContext: () => c };
  });
  const cached = pixels;
  for (let stage = 1; stage <= 5; stage++) {
    const { fx, arena, step } = viewer();
    fx.art = art;
    arena.assets = {};
    fx.sheets = { gold: {}, tomato: {} };
    const pieces = fx.fleet[stage - 1].pieces;
    pieces.forEach((p, i) => Object.assign(p, {
      side: i % 2 ? 1 : -1, upper: i < 2, edgeX: 0.2, edgeY: 0.1,
      chip: {}, x: 0.3, y: 0.15,
    }));
    const before = frame(100, 100), after = frame(200, 9);
    before.defense.stage = after.defense.stage = stage;
    const original = JSON.stringify([before, after]);
    step(before, after);
    const d = after.defense, e = d.enemies[0];
    const startDraws = draws;
    for (let t = 1200; t < 4100; t += 17) {
      fx.release(e, d, t, arena);
      art.damage(c, pieces, fx.visibleLevel(stage, e.health), stage, e.x, e.y, 302, t);
      fx.paint(c, after, t, arena);
      assert.equal(depth, 0);
    }
    assert.ok(draws > startDraws + 500);
    assert.equal(fx.chips.length, 0);
    assert.equal(fx.hits.length, 0);
    assert.equal(JSON.stringify([before, after]), original);
    if (stage === 1) assert.equal(pixels, cached);
    const finale = art.finale({}, stage);
    for (let t = 0; t < 1.85; t += 1 / 60) finale(c, t);
    assert.equal(depth, 0);
    assert.equal(pixels, cached + 1100 * 400);
    assert.ok(pixels * 4 < 5 * 1024 * 1024);
  }
});

test("downgrading graphics mid-break drops flying debris on the very next paint", () => {
  const { fx, arena, step } = viewer();
  const after = frame(200, 10);
  step(frame(100, 100), after);
  assert.equal(fx.chips.length, 4);
  fx.hits.length = 0;
  fx.art = { plate: () => assert.fail("debris was still rendered") };
  arena.reduced = true;
  fx.paint({}, after, 1250, arena);
  assert.equal(fx.chips.length, 0);
  assert.equal(fx.visibleLevel(2, 10), 4);
});
