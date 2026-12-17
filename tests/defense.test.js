const test = require("node:test"),
  assert = require("node:assert/strict");
const { Match } = require("../public/tomato/engine");
const { prepare, unpack } = require("../public/tomato/wire");
function match(n = 2) {
  const s = new Match(
    [{ question: "Copy?", options: ["Ctrl+C", "Ctrl+V"], correctIndex: 0 }],
    0, // Full campaign with unanswered questions needs unlimited lives.
    5,
    "keyboard",
    "defense",
  );
  for (let i = 0; i < n; i++) s.join(i, "Pilot " + i);
  s.start();
  return s;
}
function steps(s, count) {
  for (let i = 0; i < count; i++) s.tick();
}
test("all five cinematic entrances are three active minutes apart and pause all gameplay", () => {
  const s = match(30);
  const start = Date.now();
  for (const t of [60000, 240000, 420000, 600000, 780000]) {
    steps(s, (t - s.time) / 50 - 1);
    assert.equal(s.defense.remaining, 0);
    const p = s.players[0];
    s.ask(p);
    p.firePower = 2;
    p.fireSpeed = 3;
    p.powerUntil = s.time + 5600;
    p.speedUntil = s.time + 2350;
    s.tick();
    assert.equal(s.time, t);
    assert.equal(s.defense.remaining, 25000);
    const frozen = JSON.stringify([s.left, s.players, s.shots, s.crates]);
    s.phase = "paused";
    steps(s, 60);
    assert.equal(s.defense.remaining, 25000);
    s.phase = "play";
    s.steer(p, { fire: true, x: 1, y: 0, angle: 1 });
    assert.equal(s.answer(p, p.quiz.id, 0), undefined);
    steps(s, 499);
    assert.equal(s.defense.remaining, 50);
    assert.equal(
      JSON.stringify([s.left, s.players, s.shots, s.crates]),
      frozen,
    );
    s.tick();
    assert.equal(s.time, t);
    assert.equal(s.defense.remaining, 0);
    assert.ok(s.defense.enemies[0].hp > 0);
    assert.equal(p.powerUntil - s.time, 5600);
    assert.equal(p.speedUntil - s.time, 2350);
    assert.deepEqual([p.firePower, p.fireSpeed], [2, 3]);
    assert.equal(p.quiz.until - s.time, 24950);
    const snapshot = prepare(s);
    assert.deepEqual(unpack(snapshot()).defense, unpack(snapshot(p)).defense);
    assert.equal(s.answer(p, p.quiz.id, 0), true);
  }
  assert.equal(s.defense.earth, 20);
  steps(s, 3600);
  assert.equal(s.phase, "ended");
  assert.equal(s.defense.won, false);
  console.log("30-pilot campaign simulated in", Date.now() - start, "ms");
});
test("teammates share one boss, friendly shots pass through and alien hits ask questions", () => {
  const s = match(),
    [a, b] = s.players;
  s.time = 59950;
  steps(s, 501);
  const boss = s.defense.enemies[0];
  for (const p of [a, b]) {
    p.x = 400;
    p.y = 500;
    p.nextQuiz = Infinity;
    p.quiz = null;
  }
  const shoot = (owner, x, y) =>
    s.shots.push({ owner, vx: 0, vy: 0, x, y, expires: s.time + 1000 });
  shoot(0, b.x, b.y);
  s.tick();
  assert.equal(b.quiz, null);
  shoot(255, b.x, b.y);
  s.tick();
  assert.ok(a.quiz?.tagged);
  const hp = boss.hp;
  shoot(0, boss.x, boss.y);
  s.tick();
  assert.equal(boss.hp, hp, "guards protect the Queen");
  for (const e of s.defense.enemies.filter((q) => q.id >= 30)) {
    for (let i = 0; i < 3; i++) s.defense.hit(s, { owner: 1, x: e.x, y: e.y });
  }

  shoot(0, boss.x, boss.y);
  shoot(1, boss.x, boss.y);
  s.tick();
  assert.equal(boss.hp, hp - 2);
  assert.equal(a.score, 5);
  assert.equal(b.score, 53);
  s.defense.stage = 5;
  boss.x = 1100 + Math.sin(((s.time + 50) / 1000) * 0.42) * 395;
  boss.y = 600 + Math.cos(((s.time + 50) / 1000) * 0.61) * 205;
  boss.hp = 1;
  shoot(1, boss.x, boss.y);
  s.tick();
  assert.equal(s.defense.won, true);
  assert.equal(s.phase, "ended");
});
