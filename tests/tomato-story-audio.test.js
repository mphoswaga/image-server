const test = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const StoryScript = require("../public/tomato/story-script");
const { tracks, createCast } = require("../tomato-voices");

test("Every new spoken caption has the right performance and time slot", () => {
  let count = 0;
  for (const [id, { seconds, cues, speaker }] of Object.entries(StoryScript)) {
    const track = tracks[id];
    assert.equal(track.seconds, seconds);
    assert.deepEqual(
      track.lines,
      cues.map(([t, line]) => [t, line]),
    );
    assert.equal(cues[0][0], 0);
    for (const [i, [at, line, , role]] of cues.entries()) {
      assert.ok(line && at < (cues[i + 1]?.[0] ?? seconds));
      assert.equal(
        track.performers[i].voice,
        (role || speaker) === "sol" ? tracks.captain.voice : tracks.prologue.voice,
      );
      count++;
    }
  }
  assert.equal(count, 38);
  assert.equal(StoryScript.ending.seconds + StoryScript.reunion.seconds + StoryScript.heroes.seconds, 52);
  assert.equal(StoryScript.prologue.seconds + tracks.captain.seconds, 60);
  for (let i = 0; i < 5; i++) {
    assert.equal(
      tracks["origin" + i].seconds + StoryScript["memory" + i].seconds + tracks["boss" + i].seconds,
      40,
    );
  }
});

test("Only a failed or overlong cue is re-recorded before publishing a complete scene", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "tt-lines-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const calls = [];
  const cast = createCast(dir, {
    script: { regroup: tracks.regroup },
    async speak(text, role) {
      calls.push([text, role.voice]);
      if (calls.length === 2) throw Error("The narration connection closed before completion.");
      if (calls.length === 4) return new Int16Array(11 * 24000);
      return new Int16Array(12000).fill(1500);
    },
    async encode(samples) {
      assert.equal(samples.length, 23 * 24000);
      return Buffer.alloc(1500);
    },
  });
  await cast.prepare();
  assert.deepEqual(cast.ready.regroup.lines, tracks.regroup.lines);
  assert.deepEqual(
    calls.map(([text]) => text),
    [0, 1, 1, 2, 2].map((i) => tracks.regroup.lines[i][1]),
  );
  assert.equal(calls.at(-1)[1], tracks.prologue.voice);
  await cast.prepare();
  assert.equal(calls.length, 5);
});

function player() {
  const clips = [],
    spoken = [],
    events = {};
  const flags = { blocked: false, saveData: false, cancels: 0 };
  const document = { hidden: false, addEventListener: (id, fn) => (events[id] = fn) };
  class Audio {
    constructor() {
      this.readyState = 4;
      this.plays = 0;
      clips.push(this);
    }
    pause() {
      this.paused = true;
    }
    play() {
      this.plays++;
      if (flags.blocked) return Promise.reject({ name: "NotAllowedError" });
      this.paused = false;
      return Promise.resolve();
    }
  }
  class SpeechSynthesisUtterance {
    constructor(text) {
      this.text = text;
    }
  }
  const window = {
    SpeechSynthesisUtterance,
    speechSynthesis: {
      getVoices: () => [
        { lang: "en-US", localService: false },
        { lang: "en-GB", localService: true },
      ],
      speak: (line) => spoken.push(line),
      cancel() {
        flags.cancels++;
      },
    },
  };
  const audio = vm.runInNewContext(
    fs.readFileSync(require.resolve("../public/tomato/story-audio"), "utf8") + "\nStoryAudio",
    {
      document,
      window,
      SpeechSynthesisUtterance,
      Audio,
      navigator: { connection: flags },
      StoryScript,
      FleetVoices: { prologue: { src: "opening.mp3" }, ending: { src: "finale.mp3" } },
    },
  );
  const hide = (value) => {
    document.hidden = value;
    events.visibilitychange();
  };
  return { audio, clips, spoken, flags, hide };
}

test("Media is lazy, reused and re-synchronised after a late join, mute or hidden tab", () => {
  const { audio, clips, flags, hide } = player();
  flags.saveData = true;
  audio.warm("prologue");
  assert.equal(clips.length, 0);
  flags.saveData = false;
  audio.warm("prologue");
  audio.warm("prologue");
  assert.equal(clips.length, 1);
  const clip = audio.sync("prologue", 8);
  assert.equal(clip.currentTime, 8);
  audio.sync("prologue", 8.12);
  assert.equal(clip.currentTime, 8);
  audio.sync("prologue", 12);
  assert.equal(clip.currentTime, 12);
  assert.equal(clip.plays, 1);
  hide(true);
  assert.ok(clip.paused);
  assert.equal(audio.sync("prologue", 13), null);
  hide(false);
  assert.equal(audio.sync("prologue", 14), clip);
  assert.equal(clip.currentTime, 14);
  const next = audio.sync("ending", 1);
  assert.ok(clip.paused);
  audio.sync("ending", 1.3, true);
  assert.ok(next.paused);
  assert.equal(clips.length, 2);
});

test("Blocked playback can be resumed once at the current line and a skip cancels stale prompts", async () => {
  const { audio, flags } = player();
  flags.blocked = true;
  let prompts = 0;
  const clip = audio.sync("prologue", 0, false, () => prompts++);
  await Promise.resolve();
  audio.sync("prologue", 6);
  assert.equal(prompts, 1);
  flags.blocked = false;
  assert.equal(audio.retry(), true);
  assert.equal(clip.currentTime, 6);
  assert.equal(audio.retry(), false);
  flags.blocked = true;
  audio.sync("ending", 0, false, () => prompts++);
  audio.stop();
  await Promise.resolve();
  assert.equal(prompts, 1);
});

test("A missing or broken recording uses local English speech only, once per cue", () => {
  const { audio, spoken, flags } = player();
  for (let i = 0; i < 200; i++) audio.sync("memory3", i / 50);
  assert.equal(spoken.length, 1);
  assert.equal(spoken[0].voice.localService, true);
  audio.sync("memory3", 5);
  assert.equal(spoken[1].text, StoryScript.memory3.cues[1][1]);
  const next = audio.sync("ending", 0);
  next.onerror();
  assert.equal(spoken[2].text, StoryScript.ending.cues[0][1]);
  audio.sync("ending", 52);
  assert.equal(flags.cancels, 3);
});

test("a silent take and a mismatch near the end preserve all earlier cues", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "tt-victory-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const last = tracks.heroes.lines.at(-1)[1];
  let retakes = 0, earlier = 0;
  const cast = createCast(dir, {
    script: { ending: tracks.ending, reunion: tracks.reunion, heroes: tracks.heroes },
    async speak(text) {
      if (text !== last) earlier++;
      else {
        retakes++;
        if (retakes === 1) return new Int16Array(18000);
        if (retakes === 2)
          throw Object.assign(Error("Mismatch"), { code: "ASSESSMENT_NARRATION_TEXT_MISMATCH" });
      }
      return new Int16Array(24000).fill(3000);
    },
    async encode() { return Buffer.alloc(1400); },
  });
  await cast.prepare();
  assert.equal(earlier, 10);
  assert.equal(retakes, 3);
  assert.deepEqual(Object.values(cast.ready).map(t=>t.lines.length), [3,5,3]);
});
