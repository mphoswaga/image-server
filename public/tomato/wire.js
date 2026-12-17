// One little-endian frame for the whole room. Names and questions travel separately.
// A complete frame can replace a dropped one without retransmitting the backlog.
(function (root) {
  // Steering is already rounded to hundredths by Arena. Keep the 14-bit
  // acknowledgement and fire bit together in an eight-byte movement packet.
  function packMove(m) {
    const buffer = new ArrayBuffer(8);
    const d = new DataView(buffer);
    d.setUint16(0, (m.seq & 16383) | (m.fire ? 16384 : 0), true);
    d.setInt8(2, Math.round(m.x * 100));
    d.setInt8(3, Math.round(m.y * 100));
    d.setFloat32(4, m.angle, true);
    return buffer;
  }
  function unpackMove(bytes) {
    if (bytes.byteLength !== 8) return null;
    const d = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const flags = d.getUint16(0, true);
    const x = d.getInt8(2),
      y = d.getInt8(3),
      angle = d.getFloat32(4, true);
    if (
      flags & 32768 ||
      Math.abs(x) > 100 ||
      Math.abs(y) > 100 ||
      !Number.isFinite(angle)
    )
      return null;
    return {
      type: "move",
      seq: flags & 16383,
      fire: !!(flags & 16384),
      x: x / 100,
      y: y / 100,
      angle,
    };
  }
  const viewX = 1750, viewY = 1450;
  function acknowledge(out, viewer) {
    out.setUint16(out.byteLength - 4, viewer.ack || 0, true);
    out.setUint16(out.byteLength - 2, Math.round((viewer.ackAt || 0) / 50), true);
    return out.buffer;
  }
  // Reuse one encoded snapshot across the classroom. Never share a pilot's
  // input acknowledgement or reuse the snapshot after this tick.
  function prepare(s, stacks = true) {
    const full = pack(s, null, stacks);
    const offset = full.byteLength - 9 * s.shots.length;
    const prefix = new Uint8Array(full, 0, offset);
    const source = new DataView(full);
    // Most Earth Defenders pilots see the whole volley. One bounds check
    // lets them copy the common snapshot without selecting each shot.
    let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
    if (s.defense) {
      for (const b of s.shots) {
        left = Math.min(left, b.x);
        right = Math.max(right, b.x);
        top = Math.min(top, b.y);
        bottom = Math.max(bottom, b.y);
      }
    }
    const all = new Uint8Array(full);
    // Only scratch indices are shared. Every viewer still gets private bytes.
    const indices = [];
    return (viewer) => {
      if (!viewer?.lives) return full;
      if (s.defense && !viewer.quiz &&
          viewer.x - left < viewX && right - viewer.x < viewX &&
          viewer.y - top < viewY && bottom - viewer.y < viewY) {
        const copy = new Uint8Array(full.byteLength + 4);
        copy.set(all);
        return acknowledge(new DataView(copy.buffer), viewer);
      }
      const selected = visible(s, viewer, indices);
      const buffer = new ArrayBuffer(offset + 9 * selected.length + 4);
      new Uint8Array(buffer).set(prefix);
      const out = new DataView(buffer);
      out.setUint16(6, selected.length, true);
      let at = offset;
      for (const i of selected) {
        const pos = offset + 9 * i;
        out.setUint32(at, source.getUint32(pos));
        out.setUint32(at + 4, source.getUint32(pos + 4));
        out.setUint8(at + 8, source.getUint8(pos + 8));
        at += 9;
      }
      return acknowledge(out, viewer);
    };
  }
  function visible(s, viewer, selected = []) {
    selected.length = 0;
    if (viewer.quiz) return selected;
    for (let i = 0; i < s.shots.length; i++) {
      const b = s.shots[i];
      if (
        b.owner === viewer.id ||
        (Math.abs(b.x - viewer.x) < viewX && Math.abs(b.y - viewer.y) < viewY)
      )
        selected.push(i);
    }
    return selected;
  }
  function pack(s, viewer, stacks = true) {
    // Keep the full map and scores. Only the teacher and spectators need
    // distant tomatoes. Leave room for network travel beyond the viewport.
    const shots = viewer?.lives
      ? visible(s, viewer).map((i) => s.shots[i])
      : s.shots;
    const boxes = s.crates.filter((c) => !(c.ready > s.time));
    const buffer = new ArrayBuffer(
      8 +
        (s.defense ? 6 + s.players.length + 7 * s.defense.enemies.length : 0) +
        (stacks ? 11 : 10) * s.players.length +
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
    byte(s.players.length | (stacks ? 64 : 0) | (s.defense ? 128 : 0));
    byte(boxes.length);
    word(shots.length);
    if (s.defense) {
      byte(s.defense.stage);
      byte(s.defense.earth);
      byte(s.defense.rage);
      byte(s.defense.barrier);
      byte(Math.max(0, (s.defense.burst - s.time) / 50));
      for (const p of s.players) byte(Math.min(5, p.chain));
      byte(s.defense.enemies.length);
      for (const e of s.defense.enemies) {
        byte(e.id);
        word(e.x);
        word(e.y);
        byte(Math.ceil((100 * e.hp) / e.max));
        byte(
          (e.flash > s.time ? 1 : 0) |
            (e.phantom ? 2 : 0) |
            (e.guard ? 4 : 0) |
            (e.weak ? 8 : 0),
        );
      }
    }
    for (const p of s.players) {
      word(p.x);
      word(p.y);
      word(p.score);
      // 0..10 lives (15 = unlimited) leave two bits per weapon level.
      // Version 2 adds just the second timer. Old tabs get the original layout.
      if (stacks) {
        byte((p.lives & 15) | (p.firePower << 4) | (p.fireSpeed << 6));
        byte(Math.max(0, p.powerUntil - s.time) / 50);
        byte(Math.max(0, p.speedUntil - s.time) / 50);
      } else {
        byte(p.lives);
        byte(Math.ceil(Math.max(0, p.boost - s.time) / 50));
      }
      byte(Math.ceil(Math.max(0, p.shield - s.time) / 50));
      // Spare flag bits carry the remaining effect time across skipped frames.
      const splash = Math.max(0, (p.splatUntil || 0) - s.time) / 50;
      byte((p.online ? 1 : 0) | (p.quiz ? 2 : 0) | (splash << 2) | (p.powerShield > s.time ? 128 : 0));
    }
    for (const c of boxes) {
      // Arena widths stay below 16384. Use the spare bits for support crates.
      word(Math.round(c.x) | (c.kind === "shield" ? 16384 : c.kind === "repair" ? 32768 : 0));
      const weapon = stacks ? (c.kind === "power" ? 1 : c.kind === "rapid" ? 2 : 0) : 0;
      word(Math.round(c.y) | (weapon << 14));
    }
    for (const b of shots) {
      word(b.x);
      word(b.y);
      word(b.id);
      byte(b.owner);
      byte(b.heading ?? Math.round((Math.atan2(b.vy, b.vx) * 128) / Math.PI));
      byte(((b.expires - s.time) / 50) | (b.super ? 128 : 0));
    }
    if (viewer) {
      word(viewer.ack || 0);
      word((viewer.ackAt || 0) / 50);
    }
    return buffer;
  }
  // Each wire heading has exactly one velocity direction. Share it across
  // snapshots instead of evaluating sine and cosine on the first paint.
  const headings = Array.from({ length: 256 }, (_, i) => {
    const angle = (i * Math.PI) / 128;
    return { angle, dx: Math.cos(angle), dy: Math.sin(angle) };
  });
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
      header = byte(),
      stacks = !!(header & 64),
      n = header & 63,
      m = byte(),
      k = word();
    const defense =
      header & 128
        ? {
            stage: byte(),
            earth: byte(),
            rage: byte(),
            barrier: byte(),
            burst: byte(),
            powers: Array.from({ length: n }, byte),
            enemies: Array.from({ length: byte() }, () => ({
              id: byte(),
              x: word(),
              y: word(),
              health: byte(),
              flags: byte(),
            })),
          }
        : null;
    const players = Array.from({ length: n }, (_, id) => {
      const x = word(),
        y = word(),
        score = word(),
        traits = byte(),
        lives = stacks ? traits & 15 : traits,
        powerMs = byte() * 50,
        speedMs = stacks ? byte() * 50 : 0,
        shield = byte() * 50,
        flags = byte();
      return {
        x,
        y,
        id,
        score,
        lives: lives === (stacks ? 15 : 255) ? -1 : lives,
        firePower: stacks ? (traits >> 4) & 3 : 0,
        fireSpeed: stacks ? traits >> 6 : 0,
        powerMs,
        speedMs,
        boost: Math.max(powerMs, speedMs),
        shield,
        online: !!(flags & 1),
        quiz: !!(flags & 2),
        splash: ((flags >> 2) & 31) * 50,
        powerShield: !!(flags & 128),
      };
    });
    const crates = Array.from({ length: m }, () => {
      const value = word(), y = word(), crate = {x:value & 16383, y:y & 16383};
      if (y & 49152) crate.kind = y & 32768 ? "rapid" : "power";
      if (value & 49152) crate.kind = value & 32768 ? "repair" : "shield";
      return crate;
    });
    const shots = new Array(k);
    for (let i = 0; i < k; i++) {
      const x = word(), y = word(), id = word(), owner = byte();
      const { angle, dx, dy } = headings[byte()];
      const flags = byte();
      shots[i] = { x, y, id, owner, angle, dx, dy,
        ttl: (flags & 127) * 50, super: !!(flags & 128) };
    }
    const ack = at + 4 <= buffer.byteLength ? word() : 0;
    const ackAt = ack ? word() * 50 : 0;
    return { time, left, defense, players, crates, shots, ack, ackAt };
  }
  if (typeof module === "object")
    module.exports = { pack, unpack, prepare, packMove, unpackMove };
  else root.TagWire = { pack, unpack, packMove };
})(globalThis);
