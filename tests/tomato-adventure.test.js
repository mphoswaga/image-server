const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const StoryScript = require("../public/tomato/story-script");
const rules = require("../public/tomato/defense");

function cast() {
  const source = ["lantern", "faces", "origins", "adventure"]
    .map((name) => fs.readFileSync(require.resolve("../public/tomato/" + name), "utf8"))
    .join("\n");
  return vm.runInNewContext(source + "\nAdventure", {
    document: { querySelector: () => ({ naturalWidth: 600 }) },
    Path2D: class {
      moveTo() {}
      lineTo() {}
    },
  });
}

// Exercise the paths used by real films with no DOM, clock or network dependencies.
// Track individual joints, not just a hash of the scrolling backgrounds.
function sample(draw) {
  let stack = 0;
  const poses = [];
  function finite(...args) {
    if (!args.every(Number.isFinite)) throw Error("Non-finite drawing input " + args);
  }
  function gradient(...args) {
    finite(...args);
    return { addColorStop() {} };
  }
  const c = new Proxy(
    {
      canvas: { width: 960, height: 164 },
      save() {
        stack++;
      },
      restore() {
        assert.ok(stack > 0);
        stack--;
      },
      translate(x, y) {
        finite(x, y);
        poses.push(x, y);
      },
      rotate(a) {
        finite(a);
        poses.push(a);
      },
      scale: finite,
      moveTo: finite,
      lineTo: finite,
      fillRect: finite,
      ellipse(x, y, a, b) {
        finite(x, y, a, b);
        assert.ok(a >= 0 && b >= 0);
      },
      arc(x, y, r) {
        finite(x, y, r);
        assert.ok(r >= 0);
      },
      createLinearGradient: gradient,
      createRadialGradient: gradient,
    },
    { get: (obj, k) => obj[k] ?? (() => {}) },
  );
  draw(c);
  assert.equal(stack, 0);
  return poses;
}
const assets = Object.fromEntries(
  Array.from({ length: 6 }, (_, i) => [
    ["fleet" + i, { width: 600 }],
    ["pilot" + i, { width: 96 }],
  ]).flat(),
);

test("all five stories animate their casts through the memory, voice and flight handoff", () => {
  const film = cast();
  for (let i = 0; i < 5; i++) {
    const render = (time, quiet = false) => sample((c) => film.origin(c, i, time, assets, null, quiet));
    assert.equal(StoryScript["memory"+i].cues.length, 3);
    for (const t of [
      0, 1.8, 3, 6, 9, 13, 14.99, 15, 18, 20.1, 22, 24.4, 27, 29.99, 30, 31, 35.98, 37.5, 38.3, 39.99,
    ]) {
      const pose = render(t);
      assert.deepEqual(pose, render(t));
      if (t > 14 && t < 38) assert.notDeepEqual(pose, render(t + 0.13));
    }
    assert.deepEqual(render(16, true), render(19, true));
    sample((c) => film.origin(c, i, 39, {}, null, false));
  }
});
test("opening, both defence outcomes and Tag finish seek independently and honour reduced motion", () => {
  const film = cast();
  for (const tag of [true, false]) {
    const render = (t, quiet) => sample((c) => film.opening(c, t, assets, null, quiet, tag));
    for (let t = 0; t < rules.briefingDuration(!tag) / 1000; t++) render(t);
    assert.deepEqual(render(1, true), render(3, true));
    assert.notDeepEqual(render(1), render(2));
    sample((c) => film.banner(c, 3, assets, false, tag));
  }
  for (const [mode, length] of [
    ["end", 52],
    ["loss", 23],
    ["race", 13],
  ]) {
    const render = (t, quiet) => sample((c) => film.ending(c, t, assets, quiet, mode));
    for (let t = 0; t < length; t += 0.5) render(t);
    assert.deepEqual(render(1, true), render(3, true));
    assert.notDeepEqual(render(length - 2), render(length - 1));
  }
  sample((c) => film.trail(c, 30, 50, 48, 0.12, 1400, true, 0.8));
  for (let i = 1; i <= 5; i++) sample((c) => film.charge(c, 30, 150, 302, i, 1820));
});

test("only a win names the class as heroes and each film releases its canvas on skip", () => {
  const ui = {
    homecoming: {
      open: false,
      showModal() {
        this.open = true;
      },
      close() {
        this.open = false;
      },
    },
    lanternEnd: { getContext: () => ({ setTransform() {}, fillRect() {}, save() {}, restore() {} }) },
    homeTitle: {},
    homeText: {},
    showScores: {},
    heroes: { hidden: true },
  };
  let elapsed = 0,
    frame,
    finish,
    seconds,
    returned = 0;
  const cinema = vm.runInNewContext(
    fs.readFileSync(require.resolve("../public/tomato/cinema"), "utf8") + "\nLantern",
    {
      document: { getElementById: (id) => ui[id] },
      arena: { loadFleet() {}, muted: true },
      StoryScript,
      Adventure: { ending() {} },
      innerWidth: 1280,
      innerHeight: 720,
      performance: { now: () => elapsed },
      requestAnimationFrame: (fn) => {
        frame = fn;
      },
      cancelAnimationFrame() {},
      setTimeout: (fn, ms) => {
        finish = fn;
        seconds = ms / 1000;
      },
      clearTimeout() {},
    },
  );
  for (const [mode, duration] of [
    ["loss", 23],
    ["race", 13],
    ["end", 53.65],
  ]) {
    cinema.home(
      { sectionCode: "Class 2" },
      () => returned++,
      () => {},
      () => {},
      false,
      mode,
    );
    assert.equal(seconds, duration);
    assert.equal(ui.heroes.hidden, mode !== "end");
    elapsed += (duration - 0.5) * 1000;
    frame(elapsed);
    if (mode === "end") assert.match(ui.homeTitle.textContent, /Class 2 saved Earth/);
    ui.showScores.onclick();
    finish(); // A queued timeout must never repeat the result ceremony.
    assert.equal(ui.homecoming.open, false);
    assert.equal(ui.lanternEnd.hidden, true);
  }
  assert.equal(returned, 3);
});
