// One little-endian frame for the whole room. Names and questions travel separately.
// A complete frame can replace a dropped one without retransmitting the backlog.
(function (root) {
  function pack(s, viewer) {
    // Keep the full map and scores. Only the teacher and spectators need
    // distant tomatoes. Leave room for network travel beyond the viewport.
    const shots = viewer?.lives
      ? s.shots.filter(
          (b) =>
            b.owner === viewer.id ||
            (Math.abs(b.x - viewer.x) < 1750 &&
              Math.abs(b.y - viewer.y) < 1450),
        )
      : s.shots;
    const boxes = s.crates.filter((c) => !(c.ready > s.time));
    const buffer = new ArrayBuffer(
      8 +
        10 * s.players.length +
        4 * boxes.length +
        9 * shots.length +
        (viewer ? 4 : 0),
    );
    const d = new DataView(buffer);
    let at = 0;
    const byte = (n) => d.setUint8(at++, n),
      word = (n) => {
        d.setUint16(at, Math.round(n), true);
        at += 2;
      };
    word(s.time / 50);
    word(s.left / 50);
    byte(s.players.length);
    byte(boxes.length);
    word(shots.length);
    for (const p of s.players) {
      word(p.x);
      word(p.y);
      word(p.score);
      byte(p.lives);
      byte(Math.ceil(Math.max(0, p.boost - s.time) / 50));
      byte(Math.ceil(Math.max(0, p.shield - s.time) / 50));
      byte((p.online ? 1 : 0) | (p.quiz ? 2 : 0));
    }
    for (const c of boxes) {
      word(c.x);
      word(c.y);
    }
    for (const b of shots) {
      word(b.x);
      word(b.y);
      word(b.id);
      byte(b.owner);
      byte(Math.round((Math.atan2(b.vy, b.vx) * 128) / Math.PI));
      byte((b.expires - s.time) / 50);
    }
    if (viewer) {
      word(viewer.ack || 0);
      word((viewer.ackAt || 0) / 50);
    }
    return buffer;
  }
  function unpack(buffer) {
    const d = new DataView(buffer);
    let at = 0;
    const byte = () => d.getUint8(at++),
      word = () => {
        at += 2;
        return d.getUint16(at - 2, true);
      };
    const time = word() * 50,
      left = word() * 50,
      n = byte(),
      m = byte(),
      k = word();
    const players = Array.from({ length: n }, (_, id) => {
      const x = word(),
        y = word(),
        score = word(),
        lives = byte(),
        boost = byte() * 50,
        shield = byte() * 50,
        flags = byte();
      return {
        x,
        y,
        id,
        score,
        lives: lives === 255 ? -1 : lives,
        boost,
        shield,
        online: !!(flags & 1),
        quiz: !!(flags & 2),
      };
    });
    const crates = Array.from({ length: m }, () => ({ x: word(), y: word() }));
    const shots = Array.from({ length: k }, () => ({
      x: word(),
      y: word(),
      id: word(),
      owner: byte(),
      angle: (byte() * Math.PI) / 128,
      ttl: byte() * 50,
    }));
    const ack = at + 4 <= buffer.byteLength ? word() : 0;
    const ackAt = ack ? word() * 50 : 0;
    return { time, left, players, crates, shots, ack, ackAt };
  }
  if (typeof module === "object") module.exports = { pack, unpack };
  else root.TagWire = { pack, unpack };
})(globalThis);
