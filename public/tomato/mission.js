// The server owns the scene boundaries. Media loading never gates the match.
const FleetVoices = JSON.parse(
  document.getElementById("voiceCast")?.textContent || "{}",
);
const Mission = (() => {
  const chapters = [
    [
      "Swarm Queen",
      "Lunar Outpost",
      "A little fleet, guarding one tiny spark? Swarm, bring me the light of Earth!",
      "The Queen’s moon lost its sun. She wants our lantern to warm her hive.",
    ],
    [
      "Titan Crusher",
      "Mars Gate",
      "Your shield is made of starlight. My fists are made of moons!",
      "Titan built Mars Gate for his sleeping family. He wants our light to wake them.",
    ],
    [
      "The Phantom",
      "Saturn’s Rings",
      "You guard the gates. But I am the shadow, already inside.",
      "The Phantom lost his shadow in the rings. He needs our light to find it.",
    ],
    [
      "Storm Emperor",
      "Jupiter Station",
      "Listen to the thunder, pilots! My storm will open the final gate!",
      "Once a rainmaker, the Emperor wants the spark to power a storm that never ends.",
    ],
    [
      "World Devourer",
      "Earth Orbit",
      "I swallowed a thousand suns. What makes your little Earth so bright?",
      "He swallowed a thousand suns to escape the dark. He still fears one little flame.",
    ],
  ];
  for (const [i, chapter] of chapters.entries()) {
    const take = FleetVoices["boss" + i];
    if (take) chapter[2] = take.lines[0][1];
  }
  const briefing = FleetVoices.captain?.lines || [
    [0, "Pilots, this is Captain Sol. Earth has gone dark."],
    [4, "The last light on our planet is a little lantern in a school window."],
    [9, "Five strangers are coming to steal its spark."],
    [
      12.5,
      "Fly together. Throw tomatoes at the invaders. Answer questions to power up your ships.",
    ],
    [18, "If we can protect that lantern, we can light the world again."],
    [22, "Aurora fleet, launch!"],
  ];
  let scene = 0,
    playing = false,
    deadline = 0,
    timer,
    warming = false;
  const entrances = chapters.map((_, i) => {
    const clip = new Audio();
    clip.preload = "none";
    clip.src = FleetVoices["boss" + i]?.src || "fleet/" + i + ".m4a";
    return clip;
  });
  function useCast(clips) {
    entrances.forEach((clip, i) => {
      const take = clips["boss" + i] || FleetVoices["boss" + i];
      const src = take?.src || "fleet/" + i + ".m4a";
      if (clip.getAttribute("src") === src || scene === i + 1) return;
      chapters[i][2] = take?.lines[0][1] || originalLines[i];
      // Replacements must use the same queue as the standard cast.
      clip.preload = "none";
      clip.src = src;
    });
  }
  const originalLines = chapters.map((chapter) => chapter[2]);
  let voice = entrances[0];
  function preload(i) {
    if (i >= chapters.length) return;
    if (voice !== entrances[i]) voice.pause();
    voice = entrances[i];
    if (voice.preload !== "auto") {
      voice.preload = "auto";
      voice.load();
    }
  }
  // Stagger optional media so a classroom joining together doesn't request
  // every recording at once. Keep the audio elements for use during play.
  async function warmVoices(reactions) {
    if (warming || navigator.connection?.saveData) return;
    warming = true;
    // Spread optional audio downloads over the lobby instead of hitting
    // the network simultaneously on every student's machine.
    const seat = arena.room?.you ?? -1;
    if (seat >= 0)
      await new Promise((resolve) => setTimeout(resolve, 250 + seat * 100));
    for (let i = 0; i < entrances.length; i++) {
      for (const clip of [entrances[i], reactions[i]]) {
        if (clip.readyState >= 3) continue;
        await new Promise((resolve) => {
          const done = () => {
            clearTimeout(timer);
            clip.removeEventListener("canplaythrough", done);
            clip.removeEventListener("error", done);
            resolve();
          };
          const timer = setTimeout(done, 2500);
          clip.addEventListener("canplaythrough", done);
          clip.addEventListener("error", done);
          if (clip.preload !== "auto") {
            clip.preload = "auto";
            clip.load();
          }
        });
      }
    }
  }
  const preview = new Audio();
  const choice = document.getElementById("castChoice");
  const buttons = ["listenIntro", "listenRage"].map((id) =>
    document.getElementById(id),
  );
  let current;
  function stopPreview() {
    current = null;
    preview.pause();
    buttons[0].textContent = "Entrance";
    buttons[1].textContent = "Reaction";
    $("castQuote").textContent = "";
  }
  for (const [i, [name]] of chapters.entries()) choice.add(new Option(name, i));
  choice.onchange = stopPreview;
  preview.onended = stopPreview;
  buttons.forEach((button, phase) => {
    button.onclick = () => {
      const stop = current === button;
      stopPreview();
      if (stop) return;
      current = button;
      const i = choice.selectedIndex;
      const take = FleetVoices[(phase ? "rage" : "boss") + i];
      const line = phase ? Battle.taunts[i] : chapters[i][2];
      preview.src = take?.src || "fleet/" + (phase ? "rage" : "") + i + ".m4a";
      button.textContent = "Stop";
      $("castQuote").textContent = "“" + line + "”";
      preview.play().catch((error) => {
        if (current !== button || error.name === "AbortError") return;
        stopPreview();
        $("castQuote").textContent = "Audio unavailable. Try again.";
      });
    };
  });
  function countdown() {
    const remaining = Math.max(0, deadline - performance.now());
    $("returnTime").textContent =
      "Flight resumes in " + Math.ceil(remaining / 1000) + "s";
  }
  function speak() {
    if (!playing || !scene || arena.muted) return;
    voice.currentTime = Math.min(
      10,
      Math.max(
        0,
        (FleetRules.duration - (deadline - performance.now())) / 1000,
      ),
    );
    $("hear").hidden = true;
    voice.play().catch(() => {
      if (playing) $("hear").hidden = false;
    });
  }
  // Reuse the arena expressions at 24 fps during the transmission. Follow
  // the local recording clock so a paused or muted voice stops the mouth.
  let portraitFrame;
  function animatePortrait() {
    cancelAnimationFrame(portraitFrame);
    if (typeof BossFace === "undefined") return;
    const c = $("bossFace").getContext("2d");
    if (!c) return;
    c.clearRect(0, 0, 600, 460);
    if (!playing || !scene || arena.quiet || arena.reduced) return;
    let last = -Infinity;
    function paint(now) {
      if (now - last >= 1000 / 24) {
        last = now;
        const speech = arena.muted ? 0 : BossFace.speech(voice);
        c.clearRect(0, 0, 600, 460);
        if ($("bossPortrait").naturalWidth)
          BossFace.draw(c, scene, now, 100, null, null, speech);
      }
      portraitFrame = requestAnimationFrame(paint);
    }
    portraitFrame = requestAnimationFrame(paint);
  }
  function sync(m) {
    const d = m.defense;
    $("voiceNote").hidden = !d;
    const inScene = d?.remaining > 0 && m.phase !== "ended";
    $("arrival").hidden = !inScene;
    $("game").classList.toggle("defenders", !!d);
    $("missionBar").hidden = !d;
    if (!inScene) {
      if (scene) {
        clearInterval(timer);
        cancelAnimationFrame(portraitFrame);
        Lantern.stopFilm();
        voice.pause();
        scene = 0;
        playing = false;
        arena.lastPaint = 0;
      }
      if (d && m.phase !== "ended" && m.phase !== "lobby") preload(d.stage);
      return;
    }
    const running = m.phase === "play";
    if (scene === d.stage && playing === running) return;
    Lantern.gate(d, running);
    arena.release();
    $("health").close();
    $("bossPortrait").alt = chapters[d.stage - 1][0];
    $("arrival").classList.toggle("frozen", !running);
    const i = d.stage - 1,
      [name, place, line, story] = chapters[i];
    if (scene !== d.stage) {
      preload(i);
      $("bossName").textContent = name;
      $("bossPlace").textContent = "Transmission 0" + d.stage + "  /  " + place;
      $("bossLine").textContent = "“" + line + "”";
      $("bossStory").textContent = story;
      $("arrival").dataset.chapter = String(d.stage);
      $("bossPortrait").src = Arena.art("fleet/" + i + ".svg");
      $("arrival").style.setProperty(
        "--tint",
        ["#ec6cff", "#ff9138", "#50f5d5", "#6493ff", "#ff315e"][i],
      );
      $("arrival").style.setProperty(
        "--seek",
        d.remaining - FleetRules.duration + "ms",
      );
      $("hear").onclick = speak;
    }
    scene = d.stage;
    playing = running;
    animatePortrait();
    clearInterval(timer);
    if (!running) {
      voice.pause();
      return;
    }
    deadline = performance.now() + d.remaining;
    countdown();
    timer = setInterval(countdown, 200);
    speak();
  }
  function update(frame) {
    const d = frame.defense;
    if (!d) return;
    const boss = d.enemies.find((e) => !e.id);
    const seconds = Math.max(
      0,
      Math.ceil(
        (FleetRules.arrival + d.stage * FleetRules.interval - frame.time) /
          1000,
      ),
    );
    const next =
      d.stage === 5 ? "Final gate" : d.stage ? "Next boss" : "First boss";
    const clock =
      Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
    const label =
      (boss
        ? (d.stage===5 && d.rage ? "Eclipse form" : chapters[d.stage - 1][0]) + " " + boss.health + "%"
        : d.stage
          ? "Gate secured"
          : "Scout wave") +
      "  ·  Earth " +
      d.earth +
      "%  ·  " +
      next +
      " " +
      clock;
    Lantern.update(frame,boss);
    if ($("missionLabel").textContent === label) return;
    $("missionLabel").textContent = label;
    $("missionBar").style.setProperty("--hp", (boss ? boss.health : 0) + "%");
  }
  return {
    sync,
    warmVoices,
    useCast,
    update,
    briefing,
    chapters,
    stopPreview,
    mute: () => voice.pause(),
  };
})();
