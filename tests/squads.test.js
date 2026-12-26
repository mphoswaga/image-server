const test = require("node:test"),
  assert = require("node:assert/strict");
const { Match } = require("../public/tomato/engine"),
  groups = require("../public/tomato/squads"),
  wire = require("../public/tomato/wire");
function launch(n = 30, mode = "defense", count = 0) {
  const s = new Match(
    [{ question: "Pick A", options: ["A", "B"], correctIndex: 0 }],
    4,
    5,
    "keyboard",
    mode,
  );
  groups.configure(s, mode, count);
  for (let i = 0; i < n; i++) groups.join(s, i, "Pilot " + i);
  groups.start(s);
  return s;
}
test("balanced groups, late join, reconnect and independent authority", () => {
  const s = launch(26);
  assert.deepEqual(
    s.groups.map((g) => g.players.length),
    [5, 5, 4, 4, 4, 4],
  );
  const p = groups.join(s, 33, "Late");
  assert.equal(p.group, 2);
  p.online = false;
  assert.equal(groups.join(s, 33, "New"), p);
  const g = groups.arena(s, p);
  g.ask(p);
  assert.equal(g.answer(p, p.quiz.id, 0), true);
  assert.equal(g.players[p.id].score, 100);
  assert.equal(s.groups[0].players[p.id].score, 0);
  s.phase = "paused";
  groups.tick(s);
  assert.equal(g.time, 0);
  assert(!launch(3).groups);
  assert(!launch(12, "tag", 3).groups);
  assert.throws(() => launch(8, "defense", -1));
});
test("teamwork, accuracy, battle and survival scale independently of squad size", () => {
  const s = launch(11, "squad", 2);
  for (const g of s.groups) {
    g.tick();
    for (const p of g.players) {
      g.ask(p);
      g.answer(p, p.quiz.id, 0);
      p.tags = g.minutes * 2;
    }
    assert(g.players.every((p) => p.shield === 10050));
    assert.deepEqual(groups.tally(g).parts, [400, 300, 200, 100]);
  }
  s.groups[0].phase = "ended";
  groups.tick(s);
  assert.equal(s.phase, "play");
  s.groups[1].phase = "ended";
  groups.tick(s);
  assert.equal(s.phase, "ended");
});
test("five distinct bosses, guards, shield questions, coordinated damage and final victory", () => {
  const root = launch(10);
  for (let stage = 1; stage <= 5; stage++) {
    for (const s of root.groups) {
      const d = s.defense;
      s.time = d.next - 50;
      s.left = 960000 - s.time;
      s.tick();
      for (let j = 0; j < 801; j++) s.tick();
      const boss = d.enemies[0];
      assert.equal(d.stage, stage);
      const hit = (e, owner = 0) => d.hit(s, { x: e.x, y: e.y, owner });
      function clear() {
        for (const e of d.enemies.filter((e) => e.id >= 30 && e.id < 40))
          for (let k = 0; k < e.max; k++) hit(e);
      }
      if (stage === 1 || stage === 4) {
        hit(boss);
        assert.equal(boss.hp, boss.max);
        clear();
      }
      if (stage === 2) {
        s.time += 5000;
        s.tick();
        assert(boss.weak);
      }
      if (stage === 3) {
        assert.equal(d.enemies.filter((e) => e.id >= 40).length, 2);
        if (boss.phantom) {
          s.time += 1100;
          s.tick();
        }
      }
      if (stage === 5) {
        hit(boss);
        const before = boss.hp;
        hit(boss, 1);
        assert.equal(boss.hp, before - 2);
      }
      boss.hp = Math.ceil(boss.max / 2);
      hit(boss);
      assert(d.rage);
      assert.equal(d.barrier, 3);
      const hp = boss.hp;
      hit(boss);
      assert.equal(boss.hp, hp);
      for (let j = 0; j < 77; j++) s.tick();
      for (const p of s.players.slice(0, 3)) {
        assert(p.quiz);
        s.answer(p, p.quiz.id, 0);
      }
      assert.equal(d.barrier, 0);
      clear();
      boss.phantom = false;
      boss.hp = 1;
      hit(boss);
      assert.equal(d.defeated, stage);
    }
  }
  groups.tick(root);
  assert.equal(root.phase, "ended");
  assert(root.groups.every((g) => g.defense.won));
});
test("streak rewards and incorrect retry reset", () => {
  const s = launch(5);
  const p = s.players[0];
  for (let i = 1; i <= 5; i++) {
    s.ask(p);
    s.answer(p, p.quiz.id, 0);
    p.cool = 0;
    s.shots = [];
    s.steer(p, { x: 0, y: 0, angle: Math.PI, fire: true });
    s.tick();
    const f = wire.unpack(wire.pack(s));
    const mine = f.shots.filter((b) => b.owner === p.id);
    assert.equal(mine.length, i < 3 ? 1 : i === 5 ? 4 : 3);
    assert.equal(mine.filter(b => b.super).length, i === 5 ? 2 : 0);
    assert.equal(f.players[p.id].fireSpeed, Math.min(i, 2));
    assert.equal(mine[0].super, i === 5);
  }
  s.ask(p);
  s.answer(p, p.quiz.id, 1);
  assert.equal(p.chain, 0);
  assert.equal(p.firePower, 3, "a missed answer does not erase earned weapon time");
});
test("30-pilot 16-minute network simulation, including five synchronised entrances", () => {
  function simulate(count) {
    const s = launch(30, "defense", count);
    let bytes = 0,
      frames = 0,
      paused = 0;
    const start = performance.now();
    for (let i = 0; i < 23300 && s.phase !== "ended"; i++) {
      const list = s.groups || [s];
      for (const g of list)
        for (const p of g.players) {
          if (p.quiz && p.quiz.until - g.time <= 22000)
            g.answer(p, p.quiz.id, 0);
          if (i % 4 === 0)
            g.steer(p, {
              x: Math.cos(i * 0.01 + p.id),
              y: Math.sin(i * 0.01 + p.id),
              angle: i * 0.3 + p.id,
              fire: true,
            });
        }
      groups.tick(s);
      if (list[0].defense.remaining) {
        paused++;
        assert(
          list.every((g) => g.defense.remaining === list[0].defense.remaining),
        );
        continue;
      }
      if (i % 2) continue;
      for (const g of list) {
        const frame = wire.prepare(g);
        for (const p of g.players) {
          bytes += frame(p).byteLength;
          frames++;
        }
      }
    }
    assert.equal(paused, 4000);
    assert.equal(s.phase, "ended");
    console.log({
      count,
      ms: Math.round(performance.now() - start),
      frames,
      bytesPerFrame: Math.round(bytes / frames),
    });
    return bytes / frames;
  }
  const all = simulate(1),
    split = simulate(6);
  assert(split < all * 0.6);
});

test("a teacher skip is stage-specific, honours pause and spawns all live squads together", () => {
  for (const size of [3, 26]) {
    const s = launch(size), all = s.groups || [s];
    for (const g of all) g.time = 59950;
    groups.tick(s);
    assert.equal(groups.skipOrigin(s, 2), false);
    s.phase = "paused";
    assert.equal(groups.skipOrigin(s, 1), false);
    s.phase = "play";
    assert(all.every(g => g.defense.remaining === 40000));
    assert(groups.skipOrigin(s, 1));
    assert(!groups.skipOrigin(s, 1));
    groups.tick(s);
    for (const g of all) {
      assert.equal(g.time, 60000);
      assert.equal(g.defense.remaining, 0);
      assert.equal(g.defense.enemies[0].id, 0);
    }
    assert(!groups.skipOrigin(s, 1));
  }
});

test("a finished squad can watch the remaining squads' origin without changing its results", () => {
  const s = launch(16), [done, active] = s.groups;
  done.phase = "ended";
  done.defense.earth = 0;
  for (const g of s.groups.slice(1)) g.time = 59950;
  groups.tick(s);
  assert.equal(groups.defenseStatus(s, done).remaining, 40000);
  assert.equal(groups.defenseStatus(s, done).earth, 0);
  assert.equal(groups.defenseStatus(s, done).stage, 1);
  assert.equal(done.defense.stage, 0);
  assert(groups.skipOrigin(s, 1));
  groups.tick(s);
  assert.equal(groups.defenseStatus(s, done).remaining, 0);
  assert.equal(active.defense.enemies[0].id, 0);
});
