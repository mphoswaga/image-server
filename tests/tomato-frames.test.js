const test = require("node:test");
const assert = require("node:assert/strict");
const { Match } = require("../public/tomato/engine");
const { pack, prepare } = require("../public/tomato/wire");
const { encode, decode } = require("../public/tomato/frames");
function launch(n, mode) {
  const s = new Match(
    [{ question: "Pick A", options: ["A", "B"], correctIndex: 0 }],
    0,
    5,
    "keyboard",
    mode,
  );
  for (let i = 0; i < n; i++) s.join(i, "Pilot " + i);
  s.start();
  return s;
}
function received(packet) {
  return packet instanceof ArrayBuffer ? packet : packet.slice().buffer;
}

for (const mode of ["tag", "squad", "defense"])
  test(
    mode +
      " snapshots reconstruct every byte for moving pilots, spectators and teacher",
    () => {
      const s = launch(mode === "squad" ? 5 : 30, mode);
      const viewers = [null, s.players[0], s.players[1], s.players.at(-1)];
      const previous = new Map();
      let raw = 0,
        sent = 0;
      for (let tick = 0; tick < 310; tick++) {
        for (const p of s.players) {
          if (p.quiz && p.quiz.until - s.time <= 24000)
            s.answer(p, p.quiz.id, 0);
          if (tick % 3 === 0)
            s.steer(p, {
              seq: tick + 1,
              x: Math.cos(tick * 0.01 + p.id),
              y: Math.sin(tick * 0.01 + p.id),
              angle: tick * 0.3 + p.id,
              fire: true,
            });
        }
        if (tick === 80) s.join("extra", "Late");
        if (tick === 140) s.players[1].lives = 0;
        s.tick();
        if (tick % 2 || tick === 152) continue;
        const snapshot = prepare(s);
        for (const p of viewers) {
          const now = snapshot(p),
            last = previous.get(p);
          if (!p || p.lives) assert.deepEqual(now, pack(s, p));
          const packet = tick % 40 === 0 ? now : encode(last, now);
          assert.ok(packet.byteLength <= now.byteLength);
          raw += now.byteLength;
          sent += packet.byteLength;
          const next = decode(last, received(packet));
          assert.deepEqual(next, now);
          previous.set(p, next);
        }
      }
      assert.ok(sent < raw * 0.8);
    },
  );

test("wrong or missing base and truncated updates cannot corrupt the next full frame", () => {
  const s = launch(4, "defense");
  const first = pack(s);
  s.tick();
  const second = pack(s);
  s.tick();
  const third = pack(s);
  const packet = received(encode(second, third));
  assert.ok(packet.byteLength < third.byteLength);
  assert.equal(decode(null, packet), null);
  assert.equal(decode(first, packet), null);
  for (let i = 2; i < packet.byteLength; i++)
    assert.equal(decode(second, packet.slice(0, i)), null);
  assert.deepEqual(decode(null, third), third);
  assert.equal(encode(third, first), first);
});

test("collision cells overlap a boundary and keep the first eligible player in roster order", () => {
  const s = launch(30, "tag");
  s.crates = [];
  for (const p of s.players) {
    p.shield = 0;
    p.x = p.y = 900;
  }
  const [owner, protectedPilot, first, second] = s.players;
  for (const p of [protectedPilot, first, second]) {
    p.x = 260;
    p.y = 260;
  }
  protectedPilot.shield = 1000;
  const shot = (id, x, y) => ({
    id,
    owner: owner.id,
    x,
    y,
    vx: 0,
    vy: 0,
    expires: 1000,
  });
  s.shots = Array.from({ length: 25 }, (_, id) => shot(id, 100, 100));
  s.shots.push(shot(26, 245, 240));
  s.tick();
  assert.ok(first.quiz?.tagged);
  assert.equal(second.quiz, null);
  assert.equal(protectedPilot.quiz, null);
  assert.equal(owner.score, 10);
  s.shots.push(shot(27, 233, 260));
  s.tick();
  assert.ok(second.quiz?.tagged);
  assert.equal(owner.score, 20);
});

test("motion updates survive mass expiry, angle rounding, skipped hits and new shots", () => {
  for (const gap of [1, 2, 3]) {
    const s = launch(2, "tag"), p = s.players[1];
    // Every heading, both sides of the rounding boundary, both types of shot.
    s.shots = Array.from({length: 1024}, (_, i) => {
      const alien = i >= 512;
      const angle = (i % 256 + (i & 256 ? 0.4999 : -0.4999)) * Math.PI / 128;
      return {
        owner: alien ? 255 : 1, id: i + 2000, super: !alien && i % 2 === 0,
        x: 1200 + (i % 31) / 31, y: 740 + (i % 27) / 27,
        vx: Math.cos(angle) * (alien ? 320 : 660),
        vy: Math.sin(angle) * (alien ? 320 : 660),
        expires: i < 90 ? gap * 50 : 1250,
      };
    });
    const previous = pack(s, p);
    s.time += 50 * gap;
    s.shots = s.shots.filter((b,i) => b.expires > s.time && i % 19 && (i < 150 || i > 154));
    for (const b of s.shots) {
      b.x += 0.05 * gap * b.vx;
      b.y += 0.05 * gap * b.vy;
    }
    s.shots[5].y += 25; // signed 2-byte fallback
    s.shots[7].x += 500; // literal fallback
    s.shots.splice(21, 0, {...s.shots[3], id: 1234, expires: s.time + 1500});
    p.ack = 16383;
    p.ackAt = s.time;
    const frame = pack(s, p);
    const packet = received(encode(previous, frame, true));
    assert.equal(new DataView(packet).getUint16(0,true), 65534);
    assert.ok(packet.byteLength < frame.byteLength / 6);
    assert.deepEqual(decode(previous, packet), frame);
    assert.equal(decode(null, packet), null);
    assert.equal(decode(frame, packet), null);
    for (const length of [2, 8, 12, 39, packet.byteLength - 5, packet.byteLength - 1])
      assert.equal(decode(previous, packet.slice(0, length)), null);
    assert.deepEqual(decode(previous, received(encode(previous, frame))), frame);
  }
});

test("stacked classroom bursts reconstruct exactly for pilots, teacher and spectators", () => {
  const s = launch(30, "defense");
  s.crates = [];
  const viewers = [null, s.players[0], s.players[1], s.players[20]];
  const history = new Map();
  let before = 0, after = 0;
  for (let tick = 0; tick < 240; tick++) {
    for (const p of s.players) {
      p.fireSpeed = p.firePower = 3;
      p.speedUntil = p.powerUntil = p.shield = s.time + 10000;
      if ((tick + p.id) % 4 === 0)
        s.steer(p, { x: 0, y: 0, fire: true, angle: p.id + tick * 0.017, seq: tick + 1 });
    }
    if (tick === 50) s.players[20].lives = 0;
    if (tick === 80) s.ask(s.players[0]);
    if (tick === 102) s.answer(s.players[0], s.players[0].quiz.id, 0);
    if (tick === 114) s.join("late", "Late");
    s.tick();
    if (tick % 2 || tick === 132) continue;
    const snapshot = prepare(s);
    for (const p of viewers) {
      const now = snapshot(p);
      const last = tick % 40 ? history.get(p) : null;
      const packet = received(encode(last, now, true));
      const next = decode(last, packet);
      assert.deepEqual(next, now);
      assert.ok(packet.byteLength <= now.byteLength);
      history.set(p, next);
      after += packet.byteLength;
      before += encode(last, now).byteLength;
    }
  }
  assert.ok(after < before * 0.6, { before, after });
});
