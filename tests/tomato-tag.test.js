const test = require("node:test"),
  assert = require("node:assert/strict");
const { Match, stepMs } = require("../public/tomato/engine");
const { pack, unpack, prepare } = require("../public/tomato/wire");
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
  const original = [a.x, a.y];
  const c = s.join("c", "Cat");
  assert.equal(c.shield, s.time + 3000);
  assert.equal(c.lives, 4);
  s.phase = "paused";
  for (let i = 3; i < 48; i++) s.join("late" + i, "Pilot");
  assert.ok(s.w >= 8550 && s.h >= 4800);
  assert.deepEqual([a.x, a.y], original);
  assert.equal(new Set(s.players.map((p) => p.id)).size, 48);
  assert.throws(() => s.join("full", "Full"), /full/);
  s.phase = "ended";
  assert.throws(() => s.join("d", "Dan"), /finished/);
});
test("points, shield, elimination and unlimited lives", () => {
  for (const lives of [3, 4, 5, 0]) {
    const s = match(lives),
      [a, b] = s.players;
    s.crates = [];
    // Isolate collision rules from the timed quiz shield.
    a.nextQuiz = b.nextQuiz = Infinity;
    b.x = a.x + 90;
    b.y = a.y;
    b.shield = 0;
    for (let j = 0; j < (lives || 7); j++) {
      s.steer(a, { x: 0, y: 0, angle: 0, fire: true });
      advance(s, 60);
      assert.equal(a.score, (j + 1) * 10);
      assert.equal(b.quiz.tagged, true);
      assert.equal(b.lives, lives ? lives - j : -1);
      assert.equal(s.answer(b, b.quiz.id, 1), false);
      advance(s, 61);
      assert.equal(b.lives, lives ? lives - j - 1 : -1);
    }
    assert.equal(s.phase, lives ? "ended" : "play");
    assert.equal(unpack(pack(s)).players[1].lives, b.lives);
  }
});
test("a crate pickup records its original position only on the collecting quiz", () => {
  const s = match(),
    [a, b] = s.players;
  const box = { x: a.x + 80, y: a.y };
  s.crates = [{ ...box }];
  b.nextQuiz = stepMs;
  s.tick();
  assert.deepEqual(a.quiz.crate, box);
  assert.equal(b.quiz.crate, undefined);
  assert.equal(unpack(pack(s)).crates.length, 0);
  assert.equal(a.boost, 0);
  s.answer(a, a.quiz.id, 1);
  s.ask(a, true);
  assert.equal(a.quiz.crate, undefined);
  advance(s, 80);
  assert.equal(unpack(pack(s)).crates.length, 1);
});

test("quiz, timeout, pause, triple spread, cooldown and expiry", () => {
  const s = match(),
    p = s.players[0];
  function pickup(kind = "power") {
    s.crates = [{ x: p.x, y: p.y, kind }];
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
  assert.equal(p.firePower, 1);
  assert.equal(s.answer(p, pickup(), 0), true);
  for (let i = 0; i < 3; i++) assert.equal(s.answer(p, pickup("rapid"), 0), true);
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
      if (i % 2 === 0) {
        const snapshot = prepare(s);
        for (const p of s.players) bytes += snapshot(p).byteLength / n;
      }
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
test("one quick tap survives release before the tick, server still enforces cooldown", () => {
  const s = match(),
    p = s.players[0];
  s.steer(p, { seq: 1, fire: true, angle: 0, x: 0, y: 0 });
  s.steer(p, { seq: 2, fire: false, angle: 1, x: 0, y: 0 });
  s.tick();
  assert.equal(s.shots.length, 1);
  assert.equal(s.shots[0].id, 4);
  assert.equal(s.shots[0].vy, 0);
  const f = unpack(pack(s, p));
  assert.equal(f.ack, 2);
  assert.equal(f.ackAt, 50);
  for (let seq = 3; seq < 10; seq++) {
    s.steer(p, { seq, fire: true, angle: 0, x: 0, y: 0 });
    s.tick();
  }
  assert.equal(p.thrown, 1);
  s.tick();
  assert.equal(p.thrown, 2);
});
test("timed questions follow match time for idle and late pilots", () => {
  const s = match(),
    p = s.players[0];
  advance(s, 100);
  const late = s.join("new", "New");
  advance(s, 99);
  assert.equal(p.quiz, null);
  s.tick();
  assert.ok(p.quiz);
  assert.equal(late.quiz, null);
  s.answer(p, p.quiz.id, 0);
  advance(s, 100);
  assert.ok(late.quiz);
  advance(s, 600);
  assert.equal(p.asked, 2);
});
test("distant shots stay on the teacher screen without reaching unrelated pilots", () => {
  const s = match(0, 25),
    p = s.players[0];
  s.steer(p, { x: 0, y: 0, fire: true, angle: 0, seq: 1 });
  s.tick();
  assert.equal(unpack(pack(s)).shots.length, 1);
  assert.equal(unpack(pack(s, p)).shots.length, 1);
  assert.equal(unpack(pack(s, s.players.at(-1))).shots.length, 0);
});
test("a tag protects the pilot through a volley, a correct save and a timeout", () => {
  const s = match(),
    [a, b] = s.players;
  s.crates = [];
  a.nextQuiz = Infinity;
  b.x = a.x + 90;
  b.y = a.y;
  b.shield = 0;
  const fire = () => {
    s.steer(a, { x: 0, y: 0, angle: 0, fire: true });
    advance(s, 12);
  };
  fire();
  const id = b.quiz.id;
  fire();
  assert.equal(b.quiz.id, id);
  assert.equal(a.score, 10);
  assert.equal(s.answer(b, id, 0), true);
  assert.equal(b.lives, 4);
  assert.ok(b.boost > s.time);
  advance(s, 65);
  fire();
  assert.ok(b.quiz.tagged);
  advance(s, 505);
  assert.equal(b.lives, 3);
  assert.equal(b.quiz, null);
});

test("shared classroom encoding keeps each acknowledgement and filters quiz traffic", () => {
  const s = match(0, 30);
  for (const p of s.players)
    s.steer(p, { x: 1, y: 0, angle: p.id, fire: true, seq: p.id + 1 });
  advance(s, 3);
  s.ask(s.players[1]);
  const snapshot = prepare(s);
  assert.deepEqual(snapshot(), pack(s));
  assert.equal(unpack(snapshot(s.players[1])).shots.length, 0);
  for (const p of s.players) {
    assert.deepEqual(snapshot(p), pack(s, p));
    assert.equal(unpack(snapshot(p)).ack, p.id + 1);
  }
});

test("a hit flashes on every screen, ordinary questions never splat", () => {
  const s = match(),
    [a, b] = s.players;
  s.crates = [];
  b.x = a.x + 90;
  b.y = a.y;
  b.shield = 0;
  s.steer(a, { x: 0, y: 0, angle: 0, fire: true });
  advance(s, 2);
  s.ask(a);
  const snapshot = prepare(s);
  for (const viewer of [a, b, undefined]) {
    const frame = unpack(snapshot(viewer));
    assert.ok(frame.players[1].splash > 0);
    assert.equal(frame.players[0].splash, 0);
  }
  advance(s, 12);
  assert.equal(unpack(pack(s)).players[1].splash, 0);
  assert.ok(b.quiz);
});
