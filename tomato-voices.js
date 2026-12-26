// Prepare the standard cast on release. Only a teacher opening a class lobby
// can request an additional set of fixed lines with a validated class code.
const fs = require("node:fs");
const path = require("node:path");
const { createHash } = require("node:crypto");
const {
  settings,
  synthesizeNarration,
} = require("./assessment-realtime-narration");
const { writeFileAtomic } = require("./storage");
const rate = settings.sampleRate;
const direction =
  "Perform the user's line verbatim once for a children's space adventure. Stay in character. Speak to one pilot standing beside you, in clear conversational English. Let the thought change halfway through. Use natural connected speech, never a trailer voice or a sing-song reading. No introductions, added words, music, effects or responses.";
// [voice, character, entrance, reaction, musical root in Hz]
const roles = [
  [
    "coral",
    "A vain, mischievous queen. Light, precise British delivery with a smile. Start delighted by a discovery, then make a matter-of-fact demand.",
    "Oh, there it is! That little light in the window. I'll take it.",
    "Hey! Mind the crown!",
    293.66,
  ],
  [
    "ash",
    "A big, good-natured giant with a low, textured, easygoing voice. Amused disbelief gives way to a playful dare.",
    "Hang on. Is that a tomato? Go on then, give it your best shot.",
    "Ow! Okay, my turn!",
    146.83,
  ],
  [
    "sage",
    "A clever hide-and-seek champion sharing a secret. Soft and intimate but fully voiced. Let a quiet grin peek through the last words.",
    "Looking for me? You're getting warmer. Try turning around.",
    "Which one's really me?",
    349.23,
  ],
  [
    "ballad",
    "A delighted storm chaser with an easy British lilt. Start as if you just heard something far off, then build with excitement.",
    "Hear that rumble? That's my storm. And it's heading straight for you.",
    "Let's make it louder!",
    196,
  ],
  [
    "cedar",
    "An ancient giant with a deep, warm, resonant speaking voice. Calm confidence dissolves into genuine puzzlement at something impossibly small.",
    "I've swallowed a thousand suns. Why can't I blow out one little lantern?",
    "It's still glowing!",
    130.81,
  ],
];
const tracks = {};
for (const [i, [voice, character, line, reaction, root]] of roles.entries()) {
  tracks["boss" + i] = {
    voice,
    character,
    root,
    seconds: 10,
    lines: [[1.65, line]],
  };
  tracks["rage" + i] = {
    voice,
    character:
      character +
      " This is a quick spontaneous reaction to being hit by a tomato. Give it a burst of surprise, under two seconds. No shouting.",
    seconds: 3.8,
    lines: [[0.06, reaction]],
  };
}
tracks.captain = {
  voice: "marin",
  character:
    "Captain Sol, a reassuring pilot talking to a young crew on their first mission. Warm, clear British English. Quiet wonder at first. Build to an encouraging smile and a crisp launch command.",
  root: 261.63,
  seconds: 28,
  lines: [
    [
      0.85,
      "Pilots, it's Captain Sol. Look down at Earth. The lights have gone out.",
    ],
    [7.4, "Wait, there's one left! A little lantern in a school window."],
    [
      13.25,
      "Five ships are after it! Fly together, throw tomatoes and answer questions to power up.",
    ],
    [20.75, "Keep that lantern shining. Ready, Aurora? Let's go!"],
  ],
};
// One shared 15-second prologue per world. The existing personalised boss
// recording follows it, so no origin work is triggered by joining a room.
for (const [i, script] of require("./public/tomato/origin-script").entries()) {
  tracks["origin" + i] = {
    ...tracks.captain,
    character: "Captain Sol, a warm British pilot sharing a secret with young explorers. Gentle wonder. Tell this part of the story in under four seconds.",
    seconds: 15, root: roles[i][4], world: i, lines: script.lines,
  };
}
// Use the same upgrade instructions with or without a roster recording.
tracks.starlight = {
  ...tracks.captain,
  lines: [
    [0.85, "Come in, pilots! Captain Sol here, aboard the Aurora."],
    [7.4, "A solar storm scattered our space garden. Those red dots? Tomatoes!"],
    [13.25, "Tag each other's ships. Answer correctly! Tomatoes add shots. Lightning makes you fire faster."],
    [21, "Ready, crew? Let's light up the stars. Prepare for launch!"],
  ],
};
// Shared, cached pilot warnings. A missing recording leaves the caption intact.
for (const [id, line] of Object.entries({
  charge: "He's charging! Move sideways!",
  beam: "Watch the beam! Fly clear!",
  vortex: "Stay clear of the vortex!",
  shield: "Answer together! Break that shield!",
})) {
  tracks["sol_" + id] = {
    voice: tracks.captain.voice,
    character: tracks.captain.character + " Quick radio warning. Speak clearly in two seconds.",
    seconds: 3.2,
    lines: [[0.04, line]],
  };
}
// Shared scenes are prepared once per release, never when a pupil joins.
// Keep the original cast hashes intact so the existing 21 recordings stay cached.
const storyVoices = {
  keeper: {
    voice: "shimmer",
    character: "The school lantern keeper in an animated film. A clear, youthful, warm voice, soft with wonder and braver as the adventure unfolds. Tell it as a memory to a friend.",
  },
  sol: { voice: tracks.captain.voice, character: tracks.captain.character },
};
for (const [id, scene] of Object.entries(require("./public/tomato/story-script"))) {
  const lines = scene.cues.map(([at,text])=>[at,text]);
  tracks[id] = {
    ...storyVoices[scene.speaker],
    seconds: scene.seconds,
    lines,
    performers: scene.cues.map(([at, , , role], i) => {
      const slot = (lines[i+1]?.[0] ?? scene.seconds) - at;
      const actor = storyVoices[role || scene.speaker];
      return {voice: actor.voice, character: actor.character +
        " Finish this line naturally within " + Math.max(1,Math.floor(slot-.25)) + " seconds."};
    }),
  };
}
const words = (text) => text.toLowerCase().replace(/[^a-z0-9]/g, "");
async function record(text, track) {
  const options = {
    voice: track.voice,
    instructions: direction + " " + track.character,
    normalize: track.code
      ? (line) =>
          words(line).replace(track.code.toLowerCase(), words(track.spoken))
      : words,
    timeoutMs: 20000,
  };
  const wav = await synthesizeNarration(text, options);
  const pcm = new Int16Array(
    wav.buffer,
    wav.byteOffset + 44,
    (wav.length - 44) / 2,
  );
  // Retain breath and consonant tails, but remove long silent provider padding.
  let first = 0,
    last = pcm.length;
  while (first < last && Math.abs(pcm[first]) < 90) first++;
  while (last > first && Math.abs(pcm[last - 1]) < 90) last--;
  return pcm.subarray(Math.max(0, first - 1200), last + 3600);
}

// Validate before requesting the next cue. A quiet, rushed or long take
// can be replaced without recording the rest of the scene a second time.
function takeGain(pcm, available) {
  let peak = 0,
    energy = 0,
    active = 0;
  for (const sample of pcm) {
    peak = Math.max(peak, Math.abs(sample));
    if (Math.abs(sample) > 240) {
      energy += sample * sample;
      active++;
    }
  }
  if (active < rate * 0.1 || peak < 600 || pcm.length > available)
    return 0;
  return Math.min(0.84 / peak, 0.155 / Math.sqrt(energy / active));
}

async function storyTake(speak, line, role, available) {
  let actor = role;
  for (let attempt = 0; attempt < 3; attempt++) {
    let pcm;
    try {
      pcm = await speak(line, actor);
    } catch (e) {
      const mismatch = e.code === "ASSESSMENT_NARRATION_TEXT_MISMATCH";
      if (attempt === 2 || (!mismatch && !/connect|timed out|incomplete|complete audio/i.test(e.message))) throw e;
      if (mismatch) actor = { ...role, character: role.character + " Read the exact words once, without improvising." };
      continue;
    }
    if (takeGain(pcm, available)) return pcm;
    const direction = pcm.length > available
      ? " Deliver this cue briskly, without pauses."
      : " Use a clear, fully voiced delivery.";
    actor = { ...role, character: role.character + direction };
  }
  throw Error("Unusable voice take");
}

// Leave the voice dry. A soft two-note arrival and a resolving chord sit
// outside the dialogue so consonants remain clear on classroom speakers.
function mix(track, takes) {
  const samples = new Float32Array(Math.round(rate * track.seconds));
  if (track.root) {
    const note = (start, seconds, ratio, level) => {
      const at = Math.round(start * rate);
      const omega = (2 * Math.PI * track.root * ratio) / rate;
      for (let n = 0; n < seconds * rate && at + n < samples.length; n++) {
        const envelope =
          Math.min(1, n / (rate * 0.025)) *
          Math.exp((-4 * n) / (seconds * rate));
        samples[at + n] +=
          level *
          envelope *
          (Math.sin(n * omega) + 0.19 * Math.sin(n * omega * 2.005));
      }
    };
    note(0, 2.4, 0.5, 0.1);
    note(0.22, 1.9, 1.5, 0.055);
    if (track.world != null) {
      // Bells, hammer blows, orbiting echoes, rolling thunder, falling stars.
      const motifs = [
        [2, 2.5, 3, 2.5, 2, 1.5, 1.25, 1],
        [.5, 1, .5, .75, .5, 1, 1.5, 2],
        [1.5, 1, 2, 1.5, .75, 1, 1.5, 2],
        [.5, .75, 1, .5, .75, 1.5, 1, 2],
        [3, 2, 1.5, 1.19, 1, .75, .59, .5],
      ];
      for (let j = 0; j < 24; j++) {
        const tone = motifs[track.world][j % 8];
        note(.4 + j * .55, 1.6, tone, j % 4 ? .019 : .035);
        if (track.world === 2) note(.68 + j * .55, 1, tone, .012);
      }
      const hits = [[5.4, 9.6], [6.5, 11.6, 12.5], [7.9, 10.2], [9, 11, 13], [5.8, 10, 12.4]][track.world];
      // Render the air sweep and the planet's impact texture into the same
      // cached track. No client oscillators, extra requests or live mixing.
      let seed = track.world + 1;
      function sweep(start, length, high, low, gain, noise) {
        let phase = 0, filtered = 0;
        const at = Math.round(start * rate);
        for (let j = 0; j < length * rate && at + j < samples.length; j++) {
          const u = j / (length * rate);
          seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
          filtered += noise * (seed / 2147483648 - 1 - filtered);
          phase += (2 * Math.PI / rate) * (high * (1-u)**2 + low * u);
          samples[at + j] += gain * Math.sin(Math.PI * u) ** 2 *
            (0.45 * Math.sin(phase) + 1.6 * filtered);
        }
      }
      sweep(1.46, 1.4, 390, 60, .045, .19);
      for (const hit of hits) {
        const [len, top, base, noise] = [
          [1.5, 830, 570, .02], [.56, 360, 64, .34], [1.7, 85, 620, .08],
          [1.9, 113, 60, .12], [1.6, 270, 42, .06],
        ][track.world];
        sweep(hit - len * .24, len, top, base, .055, noise);
        note(hit, 1.7, .5, .075);
        note(hit + .08, 1, track.world === 1 ? 3 : .75, .043);
      }
    }
    if (track.seconds === 28) {
      for (const [i, tone] of [1, 1.25, 1.5, 2, 1.5, 1.25, 1, 1.5].entries())
        note(1.9 + 3 * i, 3.2, tone, 0.015);
    }
    note(track.seconds - 1.6, 1.6, 1, 0.06);
    note(track.seconds - 1.46, 1.45, track.seconds === 28 ? 1.25 : 1.19, 0.04);
    note(track.seconds - 1.3, 1.3, 1.5, 0.045);
  }
  for (const [i, pcm] of takes.entries()) {
    const start = Math.round(track.lines[i][0] * rate);
    const end = Math.round((track.lines[i + 1]?.[0] ?? track.seconds) * rate);
    const gain = takeGain(pcm, end - start);
    if (!gain) throw Error("Unusable voice take");
    for (let n = 0; n < pcm.length; n++)
      samples[start + n] +=
        pcm[n] * gain * Math.min(1, n / 120, (pcm.length - 1 - n) / 240);
  }
  return Int16Array.from(samples, (s) =>
    Math.round(Math.max(-1, Math.min(1, s)) * 32767),
  );
}
async function mp3(samples) {
  const { Mp3Encoder } = await import("@breezystack/lamejs");
  const encoder = new Mp3Encoder(1, rate, 80);
  const chunks = [];
  for (let at = 0; at < samples.length; at += 1152)
    chunks.push(
      Buffer.from(encoder.encodeBuffer(samples.subarray(at, at + 1152))),
    );
  chunks.push(Buffer.from(encoder.flush()));
  return Buffer.concat(chunks);
}

function voiceFilename(id, track) {
  const version = createHash("sha256")
    .update(JSON.stringify([settings.model, direction, track]))
    .digest("hex").slice(0, 12);
  return id + "-" + version + ".mp3";
}
function publicVoicePaths() {
  return Object.entries(tracks).map(([id, track]) =>
    "/tomato/fleet/voices/" + voiceFilename(id, track));
}
function createCast(
  directory,
  { speak = record, encode = mp3, script = tracks } = {},
) {
  const ready = {};
  const pending = [];
  for (const [id, track] of Object.entries(script)) {
    const filename = voiceFilename(id, track);
    const file = path.join(directory, filename);
    const publish = () => {
      ready[id] = {
        src: "fleet/voices/" + filename,
        lines: track.captions || track.lines,
      };
    };
    if (fs.existsSync(file)) publish();
    else pending.push({ id, track, file, publish });
  }
  async function prepare(onReady = () => {}) {
    for (const { id, track, file, publish } of pending) {
      if (ready[id]) continue;
      const takes = [];
      try {
        for (const [i, [at, line]] of track.lines.entries()) {
          if (track.performers) {
            const available = Math.round(((track.lines[i + 1]?.[0] ?? track.seconds) - at) * rate);
            takes.push(await storyTake(speak, line, track.performers[i], available));
            continue;
          }
          try {
            takes.push(await speak(line, track));
          } catch (e) {
            if (e.code !== "ASSESSMENT_NARRATION_TEXT_MISMATCH") throw e;
            takes.push(await speak(line, track));
          }
        }
        const audio = await encode(mix(track, takes));
        if (audio.length < 1024) throw Error("Empty clip");
        writeFileAtomic(file, audio);
        publish();
        onReady(id, ready[id]);
      } catch (err) {
        // No class codes, transcripts or provider responses in diagnostics.
        const where = takes.length < track.lines.length ? "cue " + (takes.length + 1) : "encode";
        console.warn("Earth Defenders recording unavailable:", id, where,
          err.code === "ASSESSMENT_NARRATION_TEXT_MISMATCH" ? "transcript" :
          err.message === "Unusable voice take" ? "duration or volume" : "recording");
      }
    }
  }
  return { ready, prepare };
}
function loadCast() {
  const cast = createCast(
    path.join(require("./media").MEDIA_DIR, "tomato", "fleet", "voices"),
  );
  if (
    process.env.NODE_ENV !== "test" &&
    process.env.RAILWAY_GIT_COMMIT_SHA &&
    process.env.OPENAI_API_KEY
  ) {
    setImmediate(() =>
      cast
        .prepare()
        .catch(() => console.warn("Earth Defenders voice preparation failed")),
    );
  }
  return cast.ready;
}

// Never narrate free-form roster names. Extract one unambiguous section code.
function classCode(name) {
  const matches = String(name || "")
    .toUpperCase()
    .match(/\b(?:1[0-2]|[1-9])\s*[A-Z]\s*[1-9]\d?\b/g);
  return matches?.length === 1 ? matches[0].replace(/\s/g, "") : null;
}
function classScript(code, defense) {
  if (!code || classCode(code) !== code) throw Error("Invalid section");
  const numbers =
    "zero one two three four five six seven eight nine ten eleven twelve".split(
      " ",
    );
  const [, grade, letter, group] = code.match(/^(\d+)([A-Z])(\d+)$/);
  const spoken = [
    numbers[grade],
    letter,
    numbers[group] || [...group].map((d) => numbers[d]).join(" "),
  ].join(" ");
  function part(base, captions) {
    return {
      ...base,
      code,
      spoken,
      captions,
      lines: captions.map(([t, line]) => [t, line.replace(code, spoken)]),
    };
  }
  const captain = part(
    tracks.captain,
    defense
      ? [
          [0.85, code + ", it's Captain Sol. Earth has gone dark."],
          ...tracks.captain.lines.slice(1),
        ]
      : [
          [0.85, "Come in, " + code + "! Captain Sol here, aboard the Aurora."],
          ...tracks.starlight.lines.slice(1),
        ],
  );
  const script = { captain };
  if (defense)
    [
      "Oh, " + code + "! Is that your little lantern? I'll take it.",
      "Hang on, " + code + ". Is that a tomato? Give it your best shot!",
      "Looking for me, " + code + "? Try turning around.",
      "Hear that rumble, " + code + "? My storm is on its way!",
      "I've swallowed a thousand suns, " +
        code +
        ". How is that lantern still glowing?",
    ].forEach((line, i) => {
      script["boss" + i] = part(tracks["boss" + i], [[1.65, line]]);
    });
  script.victory = part({...tracks.captain, seconds: 9}, [
    [0.6, "Brilliant flying, " + code + "! Captain Sol here. You've made the whole fleet proud!"],
  ]);
  return script;
}

// Coalesce simultaneous rooms, cap recording work and reuse MP3s on disk.
function classRecorder(directory, options = {}) {
  const jobs = new Map();
  return function prepare(code, defense, notify) {
    const key = code + ":" + !!defense;
    let job = jobs.get(key);
    if (!job) {
      const script = classScript(code, defense);
      const cast = createCast(directory, { ...options, script });
      job = { cast, listeners: new Set() };
      if (
        Object.keys(cast.ready).length === Object.keys(script).length ||
        jobs.size >= 2
      ) {
        notify(cast.ready, true);
        return;
      }
      jobs.set(key, job);
      const broadcast = (done) => {
        for (const fn of job.listeners) fn(cast.ready, done);
      };
      setImmediate(async () => {
        try {
          await cast.prepare(() => broadcast(false));
        } finally {
          jobs.delete(key);
          broadcast(true);
        }
      });
    }
    job.listeners.add(notify);
    notify(job.cast.ready, false);
  };
}
let recorder;
function prepareClass(code, defense, notify) {
  if (
    !code ||
    process.env.NODE_ENV === "test" ||
    !process.env.OPENAI_API_KEY ||
    !process.env.RAILWAY_GIT_COMMIT_SHA
  )
    return;
  recorder ??= classRecorder(
    path.join(require("./media").MEDIA_DIR, "tomato", "fleet", "voices"),
  );
  recorder(code, defense, notify);
}
module.exports = {
  loadCast,
  publicVoicePaths,
  createCast,
  tracks,
  mix,
  mp3,
  words,
  classCode,
  classScript,
  classRecorder,
  prepareClass,
};
