// Lossless transport for TagWire snapshots. Each ordered WebSocket has its
// own history, independent of paint rate, inputs and the other pilots.
// Legacy clients, first frames and periodic refreshes use ordinary snapshots.
(function (root) {
  const word = (a, i) => a[i] | (a[i + 1] << 8);
  function put(a, i, n) {
    a[i] = n;
    a[i + 1] = n >> 8;
  }
  // See wire.pack: 8-byte header, optional fleet, pilots, crates, then
  // 9-byte shots and (for active pilots) a private 4-byte acknowledgement.
  function shots(a) {
    const n = a[4] & 63;
    const pilotBytes = a[4] & 64 ? 11 : 10;
    const fleet = a[4] & 128 ? 6 + n + 7 * a[13 + n] : 0;
    return 8 + fleet + pilotBytes * n + 4 * a[5];
  }
  const marker = 65535; // Reserved tick, well beyond a 16 minute match.
  function encode(previous, frame) {
    if (!previous || frame.byteLength > 65535) return frame;
    const a = new Uint8Array(previous),
      b = new Uint8Array(frame);
    const gap = word(b, 0) - word(a, 0);
    if (gap <= 0 || gap > 3 || a[4] !== b[4]) return frame;

    const start = shots(b),
      end = start + word(b, 6) * 9;
    const out = new Uint8Array(b.length);
    put(out, 0, marker);
    put(out, 2, word(a, 0));
    put(out, 4, b.length);
    put(out, 6, start);
    let pos = 8;
    // One bit per byte for changed scores, locations, crate data and timers.
    for (let i = 0; i < start; ) {
      const mask = pos++;
      for (let bit = 1; bit < 256 && i < start; bit <<= 1, i++) {
        if (a[i] === b[i]) continue;
        out[mask] |= bit;
        out[pos++] = b[i];
      }
      if (pos >= b.length) return frame;
    }
    // Shots normally retain their order. Reuse an exact id, owner, angle
    // and lifetime match, sending only the skip and signed x/y differences.
    // A newly visible shot or a long search falls back to a literal record.
    let ref = shots(a);
    const limit = ref + word(a, 6) * 9;
    for (let i = start; i < end; i += 9) {
      let j = ref;
      for (; j < limit && j < ref + 9 * 12; j += 9) {
        if (
          word(a, j + 4) === word(b, i + 4) &&
          word(a, j + 6) === word(b, i + 6) &&
          a[j + 8] - gap === b[i + 8]
        )
          break;
      }
      const dx = word(b, i) - word(a, j),
        dy = word(b, i + 2) - word(a, j + 2);
      if (
        j < limit &&
        j < ref + 9 * 12 &&
        Math.abs(dx) <= 127 &&
        Math.abs(dy) <= 127
      ) {
        out[pos++] = (j - ref) / 9;
        out[pos++] = dx;
        out[pos++] = dy;
        ref = j + 9;
      } else {
        if (pos + 10 >= b.length) return frame;
        out[pos++] = 255;
        out.set(b.subarray(i, i + 9), pos);
        pos += 9;
      }
    }
    if (pos >= end) return frame;
    out.set(b.subarray(end), pos);
    return out.subarray(0, pos + b.length - end);
  }

  // Reconstruct before coalescing pending paints. A missing reference can
  // never apply to another tick. Wait for the next independent snapshot.
  function decode(previous, packet) {
    const src = new Uint8Array(packet);
    if (word(src, 0) !== marker) return packet;
    if (!previous || src.length < 9) return null;
    const a = new Uint8Array(previous);
    if (word(a, 0) !== word(src, 2)) return null;
    const size = word(src, 4),
      start = word(src, 6);
    if (start < 8 || start > size) return null;
    const b = new Uint8Array(size);
    let pos = 8;
    for (let i = 0; i < start; ) {
      if (pos >= src.length) return null;
      const mask = src[pos++];
      for (let bit = 1; bit < 256 && i < start; bit <<= 1, i++)
        b[i] = mask & bit ? src[pos++] : a[i];
    }
    const gap = word(b, 0) - word(a, 0);
    const end = start + word(b, 6) * 9;
    if (
      gap <= 0 ||
      gap > 3 ||
      shots(b) !== start ||
      (size !== end && size !== end + 4)
    )
      return null;
    let ref = shots(a);
    const limit = ref + word(a, 6) * 9;
    for (let i = start; i < end; i += 9) {
      const skip = src[pos++];
      if (skip === 255) {
        b.set(src.subarray(pos, pos + 9), i);
        pos += 9;
      } else {
        ref += skip * 9;
        if (ref >= limit || pos + 2 > src.length) return null;
        put(b, i, word(a, ref) + ((src[pos++] << 24) >> 24));
        put(b, i + 2, word(a, ref + 2) + ((src[pos++] << 24) >> 24));
        put(b, i + 4, word(a, ref + 4));
        put(b, i + 6, word(a, ref + 6));
        b[i + 8] = a[ref + 8] - gap;
        ref += 9;
      }
    }
    if (pos + size - end !== src.length) return null;
    b.set(src.subarray(pos), end);
    return b.buffer;
  }
  if (typeof module === "object") module.exports = { encode, decode };
  else root.TagFrames = { decode };
})(globalThis);
