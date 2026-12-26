const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path");
const { createCast, tracks, mix, mp3, words } = require("../tomato-voices");
const sample = Int16Array.from({ length: 24000 }, (_, i) =>
  Math.round(Math.sin(i * 0.115) * 12000),
);
test("Five bosses, Sol and the lantern keeper keep their voices and every recording fits the game clock", () => {
  assert.equal(new Set(Object.values(tracks).map((t) => t.voice)).size, 7);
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
  assert.equal(calls.length, 75);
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
  assert.equal(calls.length, 75);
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
  assert.equal(Object.keys(cast.ready).length, 32);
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

test("Class scripts use only a section code and keep the captain and five character voices", () => {
  const { classCode, classScript } = require("../tomato-voices");
  for (const [label, code] of [
    ["Grade 2B1", "2B1"],
    ["CIE ICT-3b4", "3B4"],
    ["Grade 2 B 7", "2B7"],
    ["2B1 + 2B2", null],
    ["Jane", null],
    ["Grade 2", null],
    ["VS123456", null],
  ])
    assert.equal(classCode(label), code);
  assert.throws(() => classScript("2B1 additional words", true));
  const script = classScript("2B1", true);
  assert.equal(Object.keys(script).length, 7);
  for (const [id, track] of Object.entries(script)) {
    assert.equal(track.voice, (id==="victory"?tracks.captain:tracks[id]).voice);
    assert.equal(track.seconds, id==="victory"?9:tracks[id].seconds);
    assert.ok(track.captions[0][1].includes("2B1"));
    assert.ok(track.lines[0][1].includes("two B one"));
  }
  const tag = classScript("3B4", false);
  assert.deepEqual(Object.keys(tag), ["captain","victory"]);
  assert.deepEqual(tag.captain.captions.slice(1), tracks.starlight.lines.slice(1));
  assert.match(tag.captain.captions[2][1], /Tomatoes add shots. Lightning/);
});
test("Concurrent lobbies share recordings, missing clips fall back and only failures retry", async (t) => {
  const { classRecorder } = require("../tomato-voices");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "class-voices-"));
  t.after(() => fs.rmSync(dir, { force: true, recursive: true }));
  let calls = 0,
    fail = true;
  const options = {
    speak: async (text, track) => {
      calls++;
      if (fail && track.voice === "ash") throw Error("unavailable");
      return sample;
    },
    encode: async () => Buffer.alloc(1200),
  };
  const open = (record) =>
    new Promise((resolve) =>
      record("3B4", true, (clips, done) => {
        if (done) resolve(clips);
      }),
    );
  const first = classRecorder(dir, options);
  const [a, b] = await Promise.all([open(first), open(first)]);
  assert.equal(calls, 10);
  assert.deepEqual(a, b);
  assert.equal(Object.keys(a).length, 6);
  assert.equal(a.boss1, undefined);
  fail = false;
  const second = await open(classRecorder(dir, options));
  assert.equal(calls, 11);
  assert.equal(Object.keys(second).length, 7);
  assert.deepEqual(await open(classRecorder(dir, options)), second);
  assert.equal(calls, 11);
});
test("Space music loops once per lobby, fades on launch and respects mute and hidden tabs", async () => {
  const button = {
    setAttribute(name, v) {
      this[name] = v;
    },
  };
  let start = 0,
    stop = 0,
    render = 0,
    change;
  const document = {
    getElementById: () => button,
    addEventListener: (_, fn) => (change = fn),
  };
  class AudioContext {
    state = "running";
    currentTime = 2;
    resume() {
      return Promise.resolve();
    }
    createBuffer(n, len, rate) {
      render++;
      assert.equal(len / rate, 32);
      const channels = [new Float32Array(len), new Float32Array(len)];
      return { getChannelData: (i) => channels[i] };
    }
    createGain() {
      return {
        connect() {},
        gain: {
          value: 0.57,
          cancelScheduledValues() {},
          setValueAtTime() {},
          linearRampToValueAtTime() {},
        },
      };
    }
    createBufferSource() {
      return {
        connect: (g) => g,
        start() {
          start++;
          for (let i = 0; i < 2; i++) {
            const peak = this.buffer
              .getChannelData(i)
              .reduce((max, n) => Math.max(max, Math.abs(n)), 0);
            assert.ok(peak > 0.05 && peak < 1);
          }
          assert.equal(this.loop, true);
        },
        stop(at) {
          stop++;
          assert.ok(at > 2);
        },
      };
    }
  }
  const music = require("node:vm").runInNewContext(
    fs.readFileSync(require.resolve("../public/tomato/lobby-music"), "utf8") +
      "\nLobbyMusic",
    { document, AudioContext, Math },
  );
  music.show(true);
  assert.equal(start, 0);
  music.unlock();
  await Promise.resolve();
  music.show(true);
  assert.equal(start, 1);
  document.hidden = true;
  change();
  assert.equal(stop, 1);
  document.hidden = false;
  change();
  assert.equal(start, 2);
  button.onclick();
  assert.equal(stop, 2);
  music.show(true);
  assert.equal(start, 2);
  button.onclick();
  await Promise.resolve();
  music.show(false);
  assert.equal(stop, 3);
  assert.equal(render, 1);
  assert.equal(button["aria-pressed"], "false");
});
