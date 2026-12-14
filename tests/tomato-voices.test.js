const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path");
const { createCast, tracks, mix, mp3, words } = require("../tomato-voices");
const sample = Int16Array.from({ length: 24000 }, (_, i) =>
  Math.round(Math.sin(i * 0.115) * 12000),
);
test("Five distinct characters keep their voices and every recording fits the game clock", () => {
  assert.equal(new Set(Object.values(tracks).map((t) => t.voice)).size, 6);
  for (let n = 0; n < 5; n++) {
    const intro = tracks["boss" + n],
      reaction = tracks["rage" + n];
    assert.equal(intro.voice, reaction.voice);
    assert.equal(intro.seconds, 10);
    assert.equal(reaction.seconds, 3.8);
    const dry = mix(reaction, [sample]);
    assert.ok(dry.some((v) => v > 0));
    assert.ok(
      dry.subarray(26000).every((v) => v === 0),
      "no artificial echoes",
    );
    assert.throws(() => mix(reaction, [new Int16Array(24e3)]));
    assert.throws(() => mix(reaction, [new Int16Array(96e3).fill(3000)]));
  }
  assert.equal(tracks.captain.seconds, 28);
  assert.equal(words("It's still glowing!"), words("It’s still glowing."));
  assert.notEqual(words("It's still glowing!"), words("It's glowing!"));
});
test("Only fixed lines are recorded, cached across restarts, and paired with matching captions", async (t) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "tomato-voices-"));
  t.after(() => fs.rmSync(directory, { force: true, recursive: true }));
  const calls = [];
  const options = {
    speak: async (line) => {
      calls.push(line);
      return sample;
    },
    encode: async (pcm) => Buffer.from(pcm.buffer),
  };
  const cast = createCast(directory, options);
  assert.equal(calls.length, 0);
  await cast.prepare();
  assert.equal(calls.length, 14);
  for (const [id, track] of Object.entries(tracks)) {
    const clip = cast.ready[id];
    assert.deepEqual(clip.lines, track.lines);
    assert.ok(clip.src.startsWith("fleet/voices/" + id + "-"));
    assert.equal(
      fs.statSync(path.join(directory, path.basename(clip.src))).size,
      track.seconds * 48000,
    );
  }
  const restored = createCast(directory, options);
  assert.deepEqual(restored.ready, cast.ready);
  await restored.prepare();
  assert.equal(calls.length, 14);
});
test("A failed clip leaves its original recording and caption together without blocking the others", async (t) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "tomato-backup-"));
  t.after(() => fs.rmSync(directory, { force: true, recursive: true }));
  const cast = createCast(directory, {
    speak: async (line, track) => {
      if (track === tracks.boss1) throw Error("Unavailable");
      return sample;
    },
    encode: async () => Buffer.alloc(1200),
  });
  await cast.prepare();
  assert.equal(cast.ready.boss1, undefined);
  assert.equal(Object.keys(cast.ready).length, 10);
});
test("The release encoder produces a compact MP3", async (t) => {
  try {
    require.resolve("@breezystack/lamejs");
  } catch (e) {
    if (process.env.CI) throw e;
    return t.skip("MP3 encoder not installed locally");
  }
  const encoded = await mp3(mix(tracks.boss0, [sample]));
  assert.equal(encoded[0], 255);
  assert.ok(encoded.length > 90000 && encoded.length < 110000);
});
