const test = require("node:test");
const assert = require("node:assert/strict");
const { Match, volley, cooldown, stepMs } = require("../public/tomato/engine");
const { prepare, pack, unpack } = require("../public/tomato/wire");
const { encode, decode } = require("../public/tomato/frames");

function setup(mode = "tag", lives = 0) {
  const game = new Match([{question: "2 + 2?", options: ["4", "5"], correctIndex: 0}], lives, 5, "keyboard", mode);
  const p = game.join("pilot", "Pilot");
  game.join("other", "Other");
  game.start();
  const advance = ms => {
    for (let i = 0; i < ms; i += stepMs) game.tick();
  };
  const read = () => unpack(prepare(game)(p)).players[p.id];
  const pickup = (kind, answer = 0, wait = 0) => {
    game.crates = [{ x: p.x, y: p.y, kind }];
    game.tick();
    assert.equal(p.quiz?.crate?.kind, kind);
    const { id } = p.quiz;
    advance(wait);
    assert.equal(game.answer(p, id, answer), !answer);
    assert.equal(game.answer(p, id, 0), undefined);
    game.crates = [];
  };
  return { game, p, advance, read, pickup };
}

for (const mode of ["defense", "tag", "squad"]) {
  test(mode + " stacks while shielded, caps both tracks and refreshes only the matching one", () => {
    const { game, p, advance, read, pickup } = setup(mode);
    for (const kind of ["power", "rapid"])
      assert.ok(unpack(pack(game)).crates.filter(c => c.kind === kind).length >= 2);
    pickup("shield");
    for (let n = 1; n <= 3; n++) {
      pickup("power");
      assert.equal(read().firePower, n);
      assert.equal(read().fireSpeed, n - 1);
      pickup("rapid");
      assert.equal(read().fireSpeed, n);
      assert.equal(read().firePower, n);
      assert.equal(read().powerMs, 9950);
      assert.equal(read().speedMs, 10000);
      assert.equal(read().powerShield, true);
    }
    advance(1200);
    pickup("rapid");
    assert.deepEqual([read().fireSpeed, read().powerMs, read().speedMs], [3, 8700, 10000]);
    advance(750);
    pickup("power");
    assert.deepEqual([read().firePower, read().powerMs, read().speedMs], [3, 10000, 9200]);
    assert.equal(read().lives, -1);
    assert.equal(game.players[1].boost, 0);
    assert.equal(p.correct, 9);
  });
}

test("weapon clocks exclude reading and pausing, survive rejoin and expire independently", () => {
  const { game, p, advance, read, pickup } = setup("tag", 10);
  pickup("power");
  advance(2400);
  pickup("rapid", 0, 11500);
  assert.equal(read().powerMs, 7550);
  pickup("power", 1, 7700);
  assert.deepEqual([read().firePower, read().powerMs, read().speedMs], [1, 7500, 9950]);
  game.phase = "paused";
  advance(10000);
  game.phase = "play";
  p.online = false;
  advance(500);
  assert.equal(game.join("pilot", "Pilot"), p);
  assert.equal(read().lives, 10);
  assert.equal(read().powerMs, 7000);
  advance(7000);
  assert.deepEqual([read().firePower, read().fireSpeed, read().boost], [0, 1, 2450]);
  advance(2450);
  assert.deepEqual([read().firePower, read().fireSpeed, read().boost], [0, 0, 0]);
  pickup("rapid");
  assert.equal(read().fireSpeed, 1);
});

test("predicted and authoritative volleys agree at every combination, with unique 16-bit IDs", () => {
  for (let power = 0; power <= 3; power++) for (let speed = 0; speed <= 3; speed++) {
    const { game, p, pickup, read } = setup();
    for (let i = 0; i < power; i++) pickup("power");
    for (let i = 0; i < speed; i++) pickup("rapid");
    const player = read(), angle = 0.05;
    const prediction = volley(player, angle, player.firePower);
    const fire = { x: 0, y: 0, fire: true, seq: 16383, angle };
    game.steer(p, fire);
    game.tick();
    const frame = unpack(pack(game, p));
    assert.equal(frame.ack, 16383);
    assert.equal(p.cool - game.time, [400, 300, 250, 200][speed]);
    assert.equal(cooldown(player.fireSpeed), p.cool - game.time);
    assert.equal(p.thrown, 1 + power);
    assert.equal(frame.shots.length, prediction.length);
    assert.equal(frame.shots.filter(b => b.super).length, Math.max(0, power - 1));
    frame.shots.forEach((b, i) => {
      assert.equal(b.id, 65532 + i);
      assert.equal(b.super, prediction[i].super);
      assert.equal(b.x, Math.round(prediction[i].x + prediction[i].vx * 0.05));
      assert.equal(b.y, Math.round(prediction[i].y + prediction[i].vy * 0.05));
    });
    const next = p.cool;
    while (game.time < next) {
      game.steer(p, {...fire, seq: 1});
      game.tick();
      assert.equal(p.thrown, (game.time === next ? 2 : 1) * (power + 1));
    }
  }
});

test("full, compact and legacy snapshots preserve positions, shields and private acknowledgements", () => {
  const { game, p, pickup } = setup("defense", 4);
  pickup("power");
  pickup("rapid");
  pickup("shield");
  game.crates = [{x: 800, y: 190, kind: "power"}, {x: 200, y: 250, kind: "rapid"}];
  game.steer(p, {seq: 77, x: 0, y: 0, fire: true, angle: 1});
  game.tick();
  const old = prepare(game)(p);
  game.tick();
  const frame = prepare(game)(p);
  const delta = encode(old, frame);
  assert.ok(delta.byteLength < frame.byteLength);
  assert.deepEqual(decode(old, delta.slice().buffer), frame);
  const f = unpack(frame), legacy = unpack(prepare(game, false)(p));
  assert.deepEqual(f.crates, game.crates);
  assert.equal(f.ack, 77);
  assert.equal(legacy.ack, 77);
  assert.equal(legacy.players[0].boost, f.players[0].boost);
  assert.equal(legacy.players[0].lives, 4);
  assert.equal(legacy.players[0].shield, f.players[0].shield);
  assert.deepEqual(legacy.shots, f.shots);
  assert.deepEqual(legacy.crates, game.crates.map(({x,y}) => ({x,y})));
  assert.equal(frame.byteLength - prepare(game, false)(p).byteLength, game.players.length);
});

test("each power level increases direct boss damage even at long range", () => {
  const { game, p } = setup("defense");
  const d = game.defense;
  d.stage = 3;
  d.enemies = [{ id: 0, hp: 100, max: 100, x: p.x - 820, y: p.y }];
  const damage = [];
  for (let level = 0; level <= 3; level++) {
    const before = p.damage;
    for (const shot of volley(p, Math.PI, level)) {
      for (let i = 0; i < 29; i++) {
        shot.x += shot.vx * 0.05;
        shot.y += shot.vy * 0.05;
        if (d.hit(game, shot)) break;
      }
    }
    damage.push(p.damage - before);
  }
  assert.deepEqual(damage, [1, 2, 3, 6]);
});
