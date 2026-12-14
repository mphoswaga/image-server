const test = require("node:test"),
  assert = require("node:assert/strict");
const { Match, stepMs } = require("../public/tomato/engine");
const { pack, unpack } = require("../public/tomato/wire");
const bank = [
  { question: "Copy?", options: ["Ctrl+C", "Ctrl+V"], correctIndex: 0 },
];
function match(lives = 4, n = 2) {
  const s = new Match(bank, lives, 3);
  for (let i = 0; i < n; i++) s.join(i, "Pilot " + i);
  s.start();
  return s;
}
function advance(s, n) {
  for (let i = 0; i < n; i++) s.tick();
}
test("lobby and reconnect preserve identity and marks", () => {
  const s = new Match(bank);
  const a = s.join("a", "Ana");
  assert.throws(() => s.start());
  s.join("b", "Bob");
  s.start();
  a.score = 10;
  a.online = false;
  assert.equal(s.join("a", "Ana"), a);
  assert.equal(a.score, 10);
  assert.throws(() => s.join("c", "Cat"));
});
test("points, shield, elimination and unlimited lives", () => {
  for (const lives of [3, 4, 5, 0]) {
    const s = match(lives),
      [a, b] = s.players;
    s.crates = [];
    b.x = a.x + 90;
    b.y = a.y;
    b.shield = 0;
    for (let j = 0; j < (lives || 7); j++) {
      s.steer(a, { x: 0, y: 0, angle: 0, fire: true });
      advance(s, 60);
      assert.equal(a.score, (j + 1) * 10);
      assert.equal(b.lives, lives ? lives - j - 1 : -1);
    }
    assert.equal(s.phase, lives ? "ended" : "play");
    assert.equal(unpack(pack(s)).players[1].lives, b.lives);
  }
});
test("quiz, timeout, pause, triple spread, cooldown and expiry", () => {
  const s = match(),
    p = s.players[0];
  function pickup() {
    s.crates = [{ x: p.x, y: p.y }];
    s.tick();
    return p.quiz.id;
  }
  const id = pickup();
  s.phase = "paused";
  advance(s, 30);
  assert.equal(s.time, 50);
  s.phase = "play";
  advance(s, 500);
  assert.equal(p.quiz, null);
  assert.equal(s.answer(p, id, 0), undefined);
  assert.equal(s.answer(p, pickup(), 1), false);
  assert.equal(p.boost, 0);
  const next = pickup();
  assert.equal(s.answer(p, next, 0), true);
  assert.equal(s.answer(p, next, 0), undefined);
  assert.equal(p.correct, 1);
  s.steer(p, { x: 0, y: 0, fire: true, angle: 0 });
  advance(s, 6);
  assert.equal(s.shots.length, 6);
  advance(s, 194);
  assert.equal(unpack(pack(s)).players[0].boost, 0);
  s.steer(p, { x: 0, y: 0, fire: true, angle: 0 });
  advance(s, 6);
  assert.equal(s.shots.length, 1);
  s.left = 50;
  s.tick();
  assert.equal(s.phase, "ended");
});
for (const n of [25, 48])
  test(n + " active pilots, separate spawns and compact frames", () => {
    const s = match(0, n);
    for (const p of s.players)
      for (const q of s.players)
        if (q !== p) assert.ok(Math.hypot(p.x - q.x, p.y - q.y) >= 800);
    const start = performance.now();
    let bytes = 0;
    for (let i = 0; i < 1200; i++) {
      for (const p of s.players) {
        if (p.quiz) s.answer(p, p.quiz.id, 0);
        const angle = i * 0.01 + p.id;
        s.steer(p, {
          x: Math.cos(angle),
          y: Math.sin(angle),
          angle,
          fire: true,
        });
      }
      s.tick();
      if (i % 2 === 0) bytes += pack(s).byteLength;
    }
    const ms = (performance.now() - start) / 1200;
    console.log(
      n,
      s.w,
      s.h,
      Math.round(bytes / ((1200 * stepMs) / 1000)) + " bytes/s per client",
      ms.toFixed(3) + " ms per tick",
    );
    assert.ok(bytes / 60 < n * 900);
    assert.equal(unpack(pack(s)).players.length, n);
  });
