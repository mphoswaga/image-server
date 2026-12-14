// The server owns the scene boundaries. Media loading never gates the match.
const Mission = (() => {
  const chapters = [
    [
      "Swarm Queen",
      "Lunar Outpost",
      "A little fleet, guarding one tiny spark? Swarm, bring me the light of Earth!",
      "The school lantern has caught the Queen’s eye. Break through her swarm.",
    ],
    [
      "Titan Crusher",
      "Mars Gate",
      "Your shield is made of starlight. My fists are made of moons!",
      "The lantern sends a warning from Mars. Slip between the shockwaves.",
    ],
    [
      "The Phantom",
      "Saturn’s Rings",
      "You guard the gates. But I am the shadow, already inside.",
      "A shadow slips through the rings. Look for the Phantom’s outline.",
    ],
    [
      "Storm Emperor",
      "Jupiter Station",
      "Listen to the thunder, pilots! My storm will open the final gate!",
      "The last gate is cracking. Dodge the forks of lightning.",
    ],
    [
      "World Devourer",
      "Earth Orbit",
      "I swallowed a thousand suns. What makes your little Earth so bright?",
      "One window glows below. Keep the lantern lit. Bring the whole fleet home.",
    ],
  ];
  const briefing = [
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
    preloaded;
  const voice = new Audio();
  function preload(i) {
    if (i >= chapters.length || preloaded === i) return;
    preloaded = i;
    voice.src = "fleet/" + i + ".m4a";
    voice.preload = "auto";
  }
  function countdown() {
    const remaining = Math.max(0, deadline - performance.now());
    $("returnTime").textContent =
      "Flight resumes in " + Math.ceil(remaining / 1000) + "s";
  }
  function speak() {
    if (!playing || !scene) return;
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
  function sync(m) {
    const d = m.defense;
    const inScene = d?.remaining > 0 && m.phase !== "ended";
    $("arrival").hidden = !inScene;
    $("game").classList.toggle("defenders", !!d);
    $("missionBar").hidden = !d;
    if (!inScene) {
      if (scene) {
        clearInterval(timer);
        voice.pause();
        scene = 0;
        playing = false;
        arena.lastPaint = 0;
      }
      if (d && m.phase !== "ended") preload(d.stage);
      return;
    }
    const running = m.phase === "play";
    if (scene === d.stage && playing === running) return;
    arena.release();
    $("health").close();
    $("bossArt").alt = chapters[d.stage - 1][0];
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
      $("bossArt").src = "fleet/" + i + ".svg";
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
        ? chapters[d.stage - 1][0] + " " + boss.health + "%"
        : d.stage
          ? "Gate secured"
          : "Scout wave") +
      "  ·  Earth " +
      d.earth +
      "%  ·  " +
      next +
      " " +
      clock;
    if ($("missionBar").textContent === label) return;
    $("missionBar").textContent = label;
    $("missionBar").style.setProperty("--hp", (boss ? boss.health : 0) + "%");
  }
  return { sync, update, briefing, chapters };
})();
