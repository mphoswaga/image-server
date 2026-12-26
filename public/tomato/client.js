const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search),
  game = params.get("game"),
  demo = params.get("demo") === "1";
let league,
  focusIndex = 0;
let socket,
  attempt = 0,
  connectionId = 0,
  retry,
  local,
  loop,
  lastQuiz,
  toastTimer,
  closed = false;
const arena = new Arena(send);
const watch = demo && params.get("watch") === "1";
const director = new Projector(arena);

let pickedLives = false;
const settings = {
  lives: 4,
  minutes: 5,
  controls: "keyboard",
  mode: "tag",
  squads: 0,
};
function el(tag, text) {
  let n = document.createElement(tag);
  n.textContent = text;
  return n;
}
function pilot(i) {
  const im = new Image();
  im.alt = "";
  im.src = Arena.art(`pilot${i % 6}.svg`);
  return im;
}
function status(text, terminal = false) {
  if (terminal) $("startup").hidden = true;
  $("status").hidden = !text;
  $("status").textContent = text || "";
}
// The startup screen never covers an active match or a late rejoin.
arena.onLoad = (loaded, total, missing, label) => {
  const room = arena.room;
  if (room && (room.phase !== "lobby" || room.briefingMs)) return;
  const ready = loaded === total;
  if (!$("startup").hidden) {
    if (ready && room) $("startup").hidden = true;
    else if (!room) {
      $("launchLabel").textContent = "Connecting to the arena…";
      $("launchProgress").removeAttribute("value");
      $("launchPercent").textContent = "";
    } else {
      const percent = Math.floor((100 * loaded) / total);
      $("launchLabel").textContent = label || (room?.defense
        ? "Preparing bosses and effects…"
        : "Preparing ships and power-ups…");
      $("launchPercent").textContent = percent + "%";
      $("launchProgress").value = percent;
    }
  }
  if (!ready || !room || demo || room.you < 0 || socket?.readyState !== 1) return;
  const state = missing ? "simple" : "ready";
  if (socket.artState === state) return;
  socket.artState = state;
  send({ type: "prepared", state });
};
let stripFrame, strip;
function flightStrip(id) {
  const canvas = (id === "lobby" || id === "results") && $(id).querySelector(".flightStrip");
  if (canvas === strip) return;
  cancelAnimationFrame(stripFrame);
  strip = canvas;
  if (!canvas || typeof Adventure === "undefined") return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  let last = -Infinity;
  const compact=matchMedia("(max-height:540px) and (orientation:landscape)");
  function paint(now) {
    if (strip !== canvas) return;
    if (now-last >= 80 && !document.hidden && !compact.matches && !$("homecoming").open) {
      last = now;
      Adventure.banner(ctx, now/1000, arena.assets, arena.quiet, id === "results");
    }
    if (!arena.quiet && !arena.preflight?.slow) stripFrame = requestAnimationFrame(paint);
  }
  paint(performance.now());
}
function show(id) {
  if (id !== "lobby") {
    arena.cancelLaunch?.();
    clearTimeout(arena.pilotWaitTimer);
    arena.waitForPilots=false;
    arena.waitUntil=0;
  }
  $("startup").hidden = id !== "lobby" || (arena.loaded === arena.total && !!arena.preflight?.done);
  LobbyMusic.show(id === "lobby");
  for (const section of document.querySelectorAll("main>section"))
    section.hidden = section.id !== id;
  flightStrip(id);
  document.querySelector("header").hidden = id === "game";
  if (id !== "game") scrollTo(0, 0);
}
function choose(id, list) {
  for (const n of list) {
    const b = el(
      "button",
      id === "modeSelect"
        ? n === "tag"
          ? "Tomato Tag"
          : n === "squad"
            ? "Squad Battles"
            : "Earth Defenders"
        : id === "controls"
          ? n === "mouse"
            ? "Mouse only"
            : "Keyboard + mouse"
          : n
            ? String(n) + (id === "minutes" ? " min" : "")
            : "∞ Unlimited",
    );
    b.type = "button";
    b.value = n;
    const key = id === "modeSelect" ? "mode" : id;
    b.setAttribute("aria-pressed", settings[key] === n);
    b.onclick = () => {
      settings[key] = n;
      if (key === "lives") pickedLives = true;
      if (key === "mode") {
        const coop = n === "defense";
        if (demo)
          $("kind").textContent =
            n === "tag"
              ? watch
                ? "WATCH SIX COMPUTER PILOTS"
                : "PRACTICE WITH FIVE COMPUTER PILOTS"
              : watch
                ? "SQUAD PREVIEW"
                : "PRACTICE WITH COMPUTER PILOTS";
        $("squadSetting").hidden = n === "tag";
        $("scoring").textContent =
          "40% quiz accuracy · 30% " +
          (coop ? "boss damage" : "tags") +
          " · 20% teamwork · 10% survival. Squads need at least two pilots.";

        $("campaign").hidden = !coop;
        Mission.stopPreview();
        $("castPreview").hidden = !coop;
        $("previewRace").hidden = coop;
        if (!pickedLives) {
          settings.lives = coop ? 0 : 4;
          for (const option of $("lives").children)
            option.setAttribute("aria-pressed", Number(option.value) === settings.lives);
        }
          $("minutes").closest("fieldset").hidden =
          $("tagRules").hidden =
            coop;
        document.querySelector(".hero").classList.toggle("defenders", coop);
        document.querySelector(".hero h1").textContent = coop
          ? "Earth Defenders"
          : n === "squad"
            ? "Squad Battles"
            : "Tomato Tag";
        document.querySelector(".hero p").textContent = coop
          ? "One light left on Earth. Five gates to hold. Bring your class together to save it."
          : n === "squad"
            ? "Compete in small arenas. Tag the pilots in your arena and earn points together against other squads."
            : "Dodge flying tomatoes, tag your friends and answer questions for a super boost!";
        document.querySelector(".orbit img:last-child").src =
          Arena.art(coop ? "fleet/0.svg" : "tomato.svg");
      }
      for (const other of $(id).children)
        other.setAttribute("aria-pressed", other === b);
    };
    $(id).append(b);
  }
}
for (let i = 2; i <= 10; i++) $("squadCount").add(new Option(i + " squads", i));
$("squadCount").onchange = () =>
  (settings.squads = Number($("squadCount").value));
choose("modeSelect", ["tag", "squad", "defense"]);
choose("lives", [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 0]);
choose("controls", ["keyboard", "mouse"]);
choose("minutes", [3, 5, 8]);
if (demo && params.get("film") === "1") $("modeSelect").querySelector('[value="defense"]').click();
function setup(m) {
  if(typeof Lantern!=="undefined") Lantern.reset();
  Command.reset();
  Battle.reset();
  Battle.clearFinal();
  show("setup");
  $("topic").textContent = `${m.title || "Quiz"} · ${m.count} questions`;
  $("pastCutoff").hidden = !m.pastCutoff;
  $("classField").hidden = !m.classes.length;
  $("rosters").replaceChildren(
    ...m.classes.map((c) => new Option(c.name, c.id)),
  );
  if (demo) {
    $("stage").textContent = watch ? "Teacher preview" : "Solo practice";
    $("kind").textContent = watch
      ? "WATCH SIX COMPUTER PILOTS"
      : "PRACTICE WITH FIVE COMPUTER PILOTS";
  }
  if (demo && settings.mode !== "tag")
    $("kind").textContent = watch
      ? "SQUAD PREVIEW"
      : "PRACTICE WITH COMPUTER PILOTS";
  $("open").disabled = false;
}
$("testConnection").onclick = async () => {
  const button = $("testConnection"),
    output = $("connectionResult");
  button.disabled = true;
  output.textContent = "Testing this device…";
  try {
    const times = [];
    let location;
    // Warm the connection, then measure five sequential, same-origin requests.
    const signal = AbortSignal.timeout(15000);
    for (let i = 0; i < 6; i++) {
      const start = performance.now();
      const response = await fetch("/tomato/connection", {
        cache: "no-store",
        signal,
      });
      if (!response.ok) throw Error();
      location = (await response.json()).location;
      if (i) times.push(Math.round(performance.now() - start));
    }
    times.sort((a, b) => a - b);
    output.textContent =
      (location ? location + " · " : "") +
      times[2] +
      " ms median · " +
      times[4] +
      " ms peak (5 requests)";
  } catch {
    output.textContent = "Could not reach the server. Try again.";
  } finally {
    button.disabled = false;
  }
};
$("settings").onsubmit = (e) => {
  e.preventDefault();
  Mission.stopPreview();
  LobbyMusic.unlock();
  $("open").disabled = true;
  connect("open");
};
$("copy").onclick = async () => {
  const url = new URL(
    `/play/${encodeURIComponent(game)}?activity=tomato`,
    location.origin,
  );
  try {
    await navigator.clipboard.writeText(url.href);
    $("copy").textContent = "Copied!";
  } catch {
    prompt("Student link", url.href);
  }
};
const score = new Audio();
let captain;
function setStory(defense) {
  const file =
    captain?.src ||
    (defense ? FleetVoices.captain?.src || "fleet/5.m4a" : FleetVoices.starlight?.src || "aurora.mp3");
  if (!score.src.endsWith(file)) score.src = file;
  if(defense)StoryAudio.warm("prologue");
}
function classAudio(m) {
  const clips = m?.clips || {};
  Mission.useCast(clips);
  if (m) Battle.setVictory(m);
  else Battle.clearFinal();
  if (!m || (!captionTimer && score.paused)) captain = clips.captain;
  const info = $("classAudio");
  info.hidden = !m;
  if (!m) return;
  if (
    arena.room?.phase === "lobby" &&
    arena.room.you < 0 &&
    !captionTimer &&
    score.paused
  )
    setStory(arena.room.defense);
  const count = Object.keys(clips).length;
  info.textContent =
    m.code +
    " · " +
    (count === m.total
      ? "Class voices ready"
      : m.done
        ? "Standard voices cover any missing lines"
        : "Preparing class voices " +
          count +
          "/" +
          m.total +
          " · Start anytime");
}
const lines = [
  [0, "Attention, pilots. Captain Sol here, aboard the Aurora."],
  [5.6, "A solar storm has scattered our space garden across the galaxy."],
  [9.5, "And those red dots on the scanner? They’re tomatoes!"],
  [13, "Our drones can follow their glow."],
  [15.3, "Tag each other’s ships with tomatoes to light the way home."],
  [18.8, "Answer correctly to stack firepower and speed."],
  [22.1, "Ready, crew? Let’s light up the stars!"],
  [25.4, "Prepare for launch…"],
];
let captionTimer, deadline;
function briefing(ms, host) {
  show("briefing");
  const defense=!!arena.room.defense;
  Lantern.opening(ms,score,defense,host);
  const script =
    captain?.lines || (arena.room.defense ? Mission.briefing : FleetVoices.starlight?.lines || lines);
  document.querySelector("#briefing h2").textContent = arena.room.defense
    ? "The Last Lantern"
    : "Operation Starlight";
  $("bridge").hidden = !host;
  deadline = performance.now() + ms;
  if (captionTimer) return;
  let narrated=false;
  function update() {
    const remaining = Math.max(0, deadline - performance.now());
    const prologue=defense && remaining>28000;
    const track=prologue?StoryScript.prologue.cues:script;
    const at=(prologue?60:28)-remaining/1000;
    if(!prologue&&!narrated){
      narrated=true;
      StoryAudio.stop();
      if(host && score.paused && !score.muted && remaining>0){
        score.currentTime=Math.max(0,at);
        playAudio();
      }
    }
    const speaker=prologue?"EARTH　 /　 SCHOOL ROOF":"CAPTAIN SOL　 /　 MISSION 01";
    if($("narrator").textContent!==speaker)$("narrator").textContent=speaker;
    const text=track.findLast(([start])=>start<=at)?.[1]||track[0][1];
    if ($("caption").textContent !== text) $("caption").textContent = text;
    const count = "LAUNCH IN " + Math.ceil(remaining / 1000) + "s";
    if ($("launch").textContent !== count) $("launch").textContent = count;
    if (!remaining && demo) send({ type: "start" });
  }
  captionTimer = setInterval(update, 100);
  update();
}
function stopBriefing() {
  if(captionTimer) Lantern.stopFilm();
  clearInterval(captionTimer);
  captionTimer = null;
  score.pause();
}
function playAudio() {
  score.muted = false;
  $("sound").textContent = "Mute";
  score.play().catch(() => {
    $("sound").textContent = "Play audio";
  });
}
$("sound").onclick = () => {
  if (StoryAudio.retry()) { $("sound").textContent="Mute"; return; }
  if (score.paused && deadline-performance.now()<=28000) {
    score.currentTime = Math.max(0, 28 - (deadline - performance.now()) / 1000);
    playAudio();
    return;
  }
  score.muted = !score.muted;
  if(score.muted)StoryAudio.stop();
  $("sound").textContent = score.muted ? "Unmute" : "Mute";
};
$("skip").onclick = () => send({ type: "start" });
for (const b of document.querySelectorAll("[data-action]"))
  b.onclick = () => {
    const type = b.dataset.action;
    if (type === "start") director.unlock();
    if (type === "start" && $("story").checked) {
      LobbyMusic.show(false);
      score.currentTime = 0;
      if(arena.room.defense){
        // Unlock the recording on the teacher's gesture. It comes in after the prologue.
        score.muted=false;
        $("sound").textContent="Mute";
        score.play().catch(()=>{});
        score.pause();
      }else playAudio();
      if (demo) briefing(FleetRules.briefingDuration(arena.room.defense), true);
      else send({ type: "brief" });
      return;
    }
    if (type === "end" && director.presenting) {
      const dialog = $("finishDialog");
      dialog.returnValue = "";
      dialog.onclose = () => {
        if (
          dialog.returnValue === "finish" &&
          ["play", "paused"].includes(arena.room?.phase)
        )
          send({ type });
      };
      dialog.showModal();
      return;
    }
    if (type !== "end" || confirm("End this session for everyone?"))
      send({ type });
  };

$("again").onclick = () => {
  if (director.presenting) director.toggle();
  clearInterval(loop);
  socket?.close();
  socket = null;
  connect("setup");
};
function send(m) {
  if (demo) return practice(m);
  if (socket?.readyState !== 1) return;
  if (m.type === "move" && arena.room?.compactMoves && TagWire.packMove)
    socket.send(TagWire.packMove(m));
  else socket.send(JSON.stringify(m));
}
function room(m) {
  if (arena.room?.phase === "ended" && m.phase === "ended") return;
  const host = m.you < 0,
    active = m.phase === "play" || m.phase === "paused";
  const fresh =
    !arena.room ||
    arena.room.phase === "lobby" ||
    arena.room.phase === "ended" ||
    arena.room.you !== m.you ||
    arena.room.group !== m.group;
  if (fresh || !active) Battle.reset();
  if (m.phase === "paused" || m.defense?.remaining) Battle.mute();
  if (m.waiting && m.defense?.won && !arena.room?.waiting && !fresh)
    Battle.destroy(4);
  const wasWaiting = arena.room?.waiting;
  if (m.phase === "lobby") Command.reset();
  arena.room = m;
  Lantern.sync(m,fresh);
  Mission.sync(m, fresh);
  if (m.defense) {
    arena.loadFleet();
    if (m.phase === "lobby") Battle.warmVoices();
  }
  $("broadcastName").textContent = m.defense
    ? " EARTH DEFENDERS"
    : " TOMATO TAG";
  $("effects").hidden = host;
  $("devices").hidden = !host || demo;
  if (!active || !host) {
    $("health").close();
    director.readings = [];
    $("devices").textContent = "Devices";
    $("devices").classList.remove("warning");
  }
  const mouse = m.controls === "mouse";
  $("hint").textContent = mouse
    ? "Move to fly · Point at your ship to stop · Hold click to throw"
    : "WASD / arrows · Click to throw · Space to auto-aim";
  $("flight").textContent = arena.touchMode
    ? "Drag to fly. Auto on fires at nearby targets. Tap Auto to switch to manual shooting."
    : mouse
    ? "Your ship follows the mouse. Point at your ship to stop. Hold click to throw."
    : "Use arrows or WASD to fly. Hold click to throw or Space to auto-aim.";
  if (!active || fresh) {
    arena.reset();
    arena.follow = -1;
    $("identity").dataset.label = "";
    $("question").hidden = $("toast").hidden = $("power").hidden = true;
  }
  if (m.phase === "lobby" && (host || demo)) {
    setStory(m.defense);
  }
  if (m.phase === "lobby" && m.briefingMs) {
    if (host && !captionTimer && score.paused)
      $("sound").textContent = m.briefingMs>28000 ? (score.muted?"Unmute":"Mute") : "Play audio";
    return briefing(m.briefingMs, host);
  }
  stopBriefing();
  if (m.phase === "ended") {
    if (m.defense?.won && !wasWaiting) Battle.destroy(4);
    results(m);
    if(!m.teacherEnded && m.w && m.players.length)
      Battle.homecoming(m,Lantern.saved(m)?"end":m.defense?"loss":"race");
    else Battle.celebrate(m);
    return;
  }
  if (m.phase === "lobby") {
    arena.prepareLaunch();
    show("lobby");
    $("briefingLength").textContent=FleetRules.briefingDuration(m.defense)/1000+"s";
    $("storyMotion").hidden=false;
    $("animateStory").checked=!arena.storyQuiet;
    $("goal").textContent = m.defense
      ? "Fight together. Dodge purple orbs and hit the aliens. Each escaping boss takes 20% of Earth’s shield. Stop the World Devourer to save the last lantern."
      : m.squadMode === "squad"
        ? "Tag pilots in your arena. Your squad competes against other arenas on accuracy, tags, teamwork and survival."
        : "Earn 10 points per tag. The highest score wins when time runs out or one pilot remains.";
    $("protect").textContent = m.defense
      ? "An alien hit triggers a question. You can never hit a teammate."
      : "Answer a tag question to save your life.";
    $("mode").textContent = m.defense
      ? "Earth Defenders · 5 bosses · 16 minutes"
      : (m.lives ? m.lives + " lives" : "Unlimited lives") +
        " · " +
        m.minutes +
        " minutes";
    if (m.defense) $("mode").textContent += " · " + (m.lives ? m.lives + (m.lives===1?" life":" lives") : "Unlimited lives");
    if (m.squadMode) {
      const n = Squads.number(m, m.players.filter((p) => p.online).length);
      $("mode").textContent += " · " + n + (n === 1 ? " arena" : " squads");
    }
    $("share").hidden = !host || demo;
    $("code").textContent = m.code || "Join by link";
    $("welcome").replaceChildren(
      ...(host
        ? []
        : [
            pilot(m.you),
            el("h3", m.players[m.you].name),
            demo ? "Ready to practise" : "Waiting for your teacher to start…",
          ]),
    );
    // Keep already decoded pilot images as classmates arrive.
    const cards = Array.from($("pilots").children);
    const existing = new Map(cards.map((card) => [card.dataset.pilot, card]));
    const track = host && !demo;
    const pilots = m.players.flatMap((p, i) => {
      if (!p.online) return [];
      const card = existing.get(String(i));
      if (card && card.dataset.name === p.name && !!card.dataset.state === track)
        return [card];
      const d = el("div", p.name);
      d.dataset.pilot = String(i);
      d.dataset.name = p.name;
      d.prepend(pilot(i));
      if (track) d.append(el("span", "Loading"));
      return [d];
    });
    if (cards.every((card, i) => card === pilots[i])) {
      $("pilots").append(...pilots.slice(cards.length));
    } else $("pilots").replaceChildren(...pilots);
    $("ready").textContent = pilots.length + " connected · 48 seats";
    $("fleetReadiness").hidden = !track;
    if (track) showReadiness(m.prepared || []);
    $("host").hidden = !host && !demo;
    arena.loadingStatus();
    return;
  }
  show("game");
  $("game").classList.toggle("projector", host);
  $("standings").hidden = $("present").hidden = !host;
  arena.director = host ? director : null;
  if (host) director.setup(m, fresh);

  $("admin").hidden = !host && !demo;
  $("follow").hidden = !host;
  Command.setup(m);
  $("paused").hidden = m.phase !== "paused";
  if (m.phase === "paused" || m.defense?.remaining) {
    arena.release();
    $("question").inert = true;
  } else $("question").inert = false;
  $("pause").textContent = m.phase === "paused" ? "Resume" : "Pause";
  $("pause").dataset.action = m.phase === "paused" ? "resume" : "pause";
  if (host) {
    $("hint").hidden = $("touch").hidden = true;
    $("identity").textContent = "Class view";
    $("points").textContent =
      m.players.filter((p) => p.online && p.lives).length + " flying";
  }
}
function results(m) {
  $("finishDialog").close();
  show("results");
  $("finishActions").hidden = m.you >= 0 && !demo;
  if (m.squads) {
    $("podium").replaceChildren();
    $("awards").replaceChildren();
    return Command.finish(m);
  }
  const ranked = m.players
    .map((p, i) => ({ ...p, i }))
    .sort((a, b) => b.score - a.score);
  const best = ranked[0]?.score;
  $("results").classList.toggle(
    "ceremony",
    m.you < 0 && !!best && (!m.defense || m.defense.won),
  );
  $("awards").hidden = true;
  if (m.you < 0 && m.w && (!m.defense || m.defense.won))
    director.celebrate(ranked);
  $("winner").textContent = m.defense
    ? m.defense.won
      ? "Earth is safe! The lantern shines again."
      : m.defense.earth === 0
        ? "The spark is safe. Regroup, pilots!"
        : "Mission ended · " + m.defense.defeated + " bosses defeated"
    : !m.w || !best
      ? "Flight complete"
      : ranked[1]?.score === best
        ? "Joint winners!"
        : ranked[0].name + " wins!";
  $("finishActions").hidden = m.you >= 0 && !demo;
  $("podium").replaceChildren();
  $("podium").classList.toggle("team", !!m.defense);
  if (m.defense && m.w) {
    $("podium").replaceChildren(...m.players.map((p, i) => pilot(i)));
    $("awards").hidden = false;
    $("awards").prepend(
      el(
        "p",
        m.defense.defeated +
          " of 5 bosses defeated · " +
          m.players.reduce((n, p) => n + p.correct, 0) +
          " correct answers together",
      ),
    );
  }
  $("scores").replaceChildren(
    ...ranked.map((p, i) => {
      const rank = 1 + ranked.findIndex((r) => r.score === p.score);
      const row = el("li", `#${rank}  ${p.name}`);
      row.append(
        el("strong", `${p.score} pts · ${p.correct}/${p.asked} correct`),
      );
      return row;
    }),
  );
  if (!m.defense && m.w && best)
    for (const i of [1, 0, 2]) {
      const p = ranked[i];
      if (!p || ranked[i - 1]?.score === p.score) continue;
      const group = ranked.filter((r) => r.score === p.score);
      const d = el("article", ""),
        base = el("div", "");
      d.dataset.rank = i + 1;
      if (group.length > 1) d.className = "shared";
      const fleet = el("span", "");
      fleet.className = "fleet";
      fleet.append(...group.map((r) => pilot(r.i)));
      base.append(
        el("h3", group.map((r) => r.name).join(" · ")),
        "#" + (i + 1) + " · " + p.score + " pts",
      );
      d.append(fleet, base);
      $("podium").append(d);
    }
}
$("animateStory").onchange=()=>{arena.storyQuiet=!$("animateStory").checked;};
$("enableStory").onclick=()=>{
  arena.storyQuiet=false;
  $("animateStory").checked=true;
  $("enableStory").hidden=true;
};
function showReadiness(states) {
  const cards = $("pilots").children;
  let ready = 0, simple = 0;
  for (const card of cards) {
    const state = states[Number(card.dataset.pilot)] || "loading";
    if (state !== "loading") ready++;
    if (state === "simple") simple++;
    if (card.dataset.state === state) continue;
    card.dataset.state = state;
    card.lastElementChild.textContent = state === "simple" ? "Simple graphics"
      : state === "ready" ? "Ready" : "Loading";
  }
  // Give joining devices a bounded head start. One stalled computer can
  // never hold the launch indefinitely. Keep Start a user gesture for audio.
  clearTimeout(arena.pilotWaitTimer);
  if (ready===cards.length || cards.length<2) arena.waitUntil=0;
  else if (!arena.waitUntil) arena.waitUntil=performance.now()+5000;
  arena.waitForPilots=performance.now()<arena.waitUntil;
  $("start").textContent=arena.waitForPilots ? "Preparing pilots…" : "Start match →";
  if (arena.waitForPilots) arena.pilotWaitTimer=setTimeout(()=>{
    arena.waitForPilots=false;
    $("start").textContent="Start match →";
    arena.loadingStatus();
  },Math.max(0,arena.waitUntil-performance.now()));
  arena.loadingStatus();
  $("fleetReadiness").textContent = cards.length
    ? ready + " of " + cards.length + " devices ready" +
      (simple ? " · " + simple + " with simple graphics" : "")
    : "Waiting for pilots to join";
}
function message(m) {
  if (m.type === "prepared") {
    if (arena.room?.phase === "lobby" && arena.room.you < 0) showReadiness(m.states);
    return;
  }
  if (m.type === "voices") return classAudio(m);
  if (m.type === "total" && arena.room?.squads) {
    arena.room.squads[arena.room.group].score = m.score;
    return;
  }
  if (m.type === "tiles") return Command.refresh(m.tiles);
  if (m.type === "probe") {
    send({
      type: "reading",
      stamp: m.stamp,
      hidden: document.hidden,
      reduced: arena.reduced,
      fps: document.hidden || arena.room?.phase !== "play" ? null : arena.fps,
    });
    return;
  }
  if (m.type === "devices") return director.devices(m.rows);
  if (m.type === "tag") return director.tag(m);
  if (m.type === "room") {
    attempt = 0;
    status();
    room(m);
  } else if (m.type === "quiz") {
    $("question").hidden = !m.id;
    arena.until = m.until;
    arena.release();
    if (!m.id) return;
    $("question").classList.toggle("tagged", !!m.tagged);
    // A reconnect can restore a quiz before the first arena frame.
    const pickup = !!m.crate && !!arena.camera;
    $("question").classList.toggle("collected", pickup);
    $("quizKind").textContent = arena.frame?.defense?.barrier
      ? "BREAK THE BOSS SHIELD"
      : m.tagged
        ? arena.room.defense
          ? "ALIEN HIT!"
          : "YOU WERE TAGGED!"
        : m.crate
          ? "CRATE COLLECTED!"
          : "POWER-UP QUESTION";
    arena.crateKind = m.crate?.kind;
    arena.showReward(arena.frame?.defense || arena.room.defense, m.tagged);
    $("question").dataset.risk = String(!!m.tagged && !!arena.room.lives);
    $("prompt").textContent = m.question;
    $("answers").replaceChildren(
      ...m.options.map((a, i) => {
        const b = el("button", String.fromCharCode(65 + i) + ". " + a);
        b.onclick = () => {
          for (const x of $("answers").children) x.disabled = true;
          send({ type: "answer", id: m.id, choice: i });
        };
        return b;
      }),
    );
    // The quiz covers the canvas immediately. Carry its crate from the last
    // painted position to the card without delaying answers or the shield.
    if (pickup && !arena.quiet) {
      const { cx, cy, scale } = arena.camera;
      const slot = $("crateSlot");
      const rect = slot.getBoundingClientRect();
      const dx =
        (m.crate.x - cx) * scale + (innerWidth - rect.width) / 2 - rect.left;
      const dy =
        (m.crate.y - cy) * scale + (innerHeight - rect.height) / 2 - rect.top;
      slot.style.setProperty("--start-x", dx + "px");
      slot.style.setProperty("--start-y", dy + "px");
      slot.style.setProperty("--start-scale", (60 * scale) / rect.width);
    }
  } else if (m.type === "answer") {
    $("question").hidden = true;
    $("toast").hidden = false;
    $("toast").textContent = m.ok
      ? arena.rewardToast
      : $("question").dataset.risk === "true"
        ? "One life lost"
        : "Try again at the next crate";
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => ($("toast").hidden = true), 1800);
  } else status(m.error, m.type === "deny");
}
function reconnect() {
  if (closed) return;
  arena.release();
  status(navigator.onLine === false
    ? "Offline. Keep this tab open while we reconnect."
    : "Reconnecting to your game… Keep this tab open.");
  // Spread retries when a whole classroom regains connectivity together.
  clearTimeout(retry);
  const delay = Math.min(8000, 500 * 2 ** attempt++);
  retry = setTimeout(() => connect("join"), delay * (1 + Math.random() * 0.4));
}
async function connect(action) {
  if (demo) return startPractice(action);
  if (!game)
    return status("Open Tomato Tag from My games or use your teacher’s link.", true);
  clearTimeout(retry);
  retry = null;
  const id = ++connectionId;
  try {
    const res = await fetch(`/api/game/${encodeURIComponent(game)}/tomato`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action,
        ...settings,
        frameVersion: typeof TagFrames === "undefined" ? 0 : 3,
        rosterId: $("rosters").value,
      }),
      signal: globalThis.AbortSignal?.timeout?.(20000),
    });
    if (closed || id !== connectionId) return;
    if (res.status >= 500 || res.status === 408 || res.status === 429)
      return reconnect();
    const data = await res.json();
    if (closed || id !== connectionId) return;
    if (!res.ok) {
      $("open").disabled = false;
      return status(data.error || "Sign in again to join.", true);
    }
    if (data.setup) {
      status();
      return setup(data);
    }
    stopBriefing();
    classAudio(null);
    const ws = (socket = new WebSocket(
      (location.protocol === "https:" ? "wss:" : "ws:") +
        "//" +
        location.host +
        "/ws/tomato",
      data.key,
    ));
    ws.binaryType = "arraybuffer";
    ws.lastUpdate = performance.now();
    ws.onmessage = (e) => {
      if (socket !== ws) return;
      ws.lastUpdate = performance.now();
      if (ws.slow) {
        ws.slow = false;
        status();
      }
      if (typeof e.data === "string") message(JSON.parse(e.data));
      else {
        // The next update can reference this snapshot even if a busy
        // browser skips drawing it. Each new connection starts fresh.
        const frame = typeof TagFrames === "undefined" ? e.data
          : TagFrames.decode(ws.baseFrame, e.data);
        ws.baseFrame = frame;
        if (frame) arena.pendingFrame = frame;
      }
    };
    ws.onclose = (e) => {
      if (socket !== ws || closed) return;
      if (e.code === 4002) {
        arena.reset();
        return status("Playing in another tab.", true);
      }
      if (e.code === 4003) return;
      arena.room = null;
      arena.reset();
      $("question").hidden = true;
      reconnect();
    };
  } catch {
    if (id === connectionId) reconnect();
  }
}
addEventListener("online", () => {
  if (closed || !retry) return;
  clearTimeout(retry);
  retry = setTimeout(() => connect("join"), Math.random() * 750);
});
// A sleeping tablet can keep a stale connection open after Wi-Fi changes.
if (!demo)
  setInterval(() => {
    if (
      closed ||
      !socket ||
      socket.readyState > 1 ||
      (socket.readyState === 1 &&
        arena.room &&
        !["play", "paused"].includes(arena.room.phase))
    )
      return;
    // Gameplay frames stop during an origin. Device probes normally continue.
    // Give the current connection time to recover before replacing it.
    const idle = performance.now() - socket.lastUpdate;
    if (idle > 5000 && !socket.slow && socket.readyState === 1 &&
        arena.room?.phase === "play" && !arena.room.waiting &&
        !arena.room.defense?.remaining) {
      socket.slow = true;
      status("Connection slow. Keep this tab open.");
    }
    const grace = arena.room?.phase === "play" ? arena.room.defense?.remaining || 0 : 0;
    if (idle > (socket.readyState === 0 ? 20000 : Math.max(15000, grace + 5000))) {
      socket.close();
      socket = null;
      $("question").hidden = true;
      arena.room = null;
      arena.reset();
      reconnect();
    }
  }, 1000);
addEventListener("pageshow", (e) => {
  if (e.persisted && demo) return location.reload();
  if (e.persisted && game) {
    closed = false;
    arena.room = null;
    arena.reset();
    connect("setup");
  }
});
addEventListener("pagehide", () => {
  closed = true;
  LobbyMusic.show(false);
  ++connectionId;
  clearTimeout(retry);
  retry = null;
  socket?.close();
  socket = null;
});
const bank = [
  ["Which device types letters?", "Keyboard", "Monitor", "Speaker"],
  ["Which shortcut copies text?", "Ctrl + C", "Ctrl + V", "Ctrl + Z"],
  ["Which device plays sound?", "Speaker", "Mouse", "Keyboard"],
  [
    "What does Undo do?",
    "Reverses the last change",
    "Saves a file",
    "Pastes text",
  ],
  ["Which shortcut pastes text?", "Ctrl + V", "Ctrl + C", "Ctrl + Z"],
].map(([question, ...options], i) => {
  options.splice(i % 3, 0, options.shift());
  return { question, options, correctIndex: i % 3 };
});
function practiceRoom() {
  const { w, h, players, lives, minutes } = local;
  const phase = league.phase;
  room({
    w,
    h,
    players,
    lives,
    minutes,
    phase,
    teacherEnded: !!league.teacherEnded,
    group: local.index,
    squadMode: league.squadMode,
    requested: league.requested,
    squads: Squads.summary(league, phase === "ended"),
    waiting: phase !== "ended" && local.phase === "ended",
    defense: Squads.defenseStatus(league, local),
    controls: local.controls,
    you: watch ? -1 : 0,
  });
}
function practice(m) {
  if(m.type==="end") league.teacherEnded=true;
  if (m.type === "skipOrigin") return Squads.skipOrigin(league, m.stage);
  if (m.type === "focus") {
    focusIndex = m.index;
    local = league.groups[focusIndex];
    return practiceRoom();
  }
  const p = local.players[0];
  if (m.type === "move") return local.steer(p, m);
  if (m.type === "answer")
    return message({ type: "answer", ok: local.answer(p, m.id, m.choice) });
  if (m.type === "start") {
    Squads.start(league);
    local = Squads.arena(league);

    loop = setInterval(simulate, Tomato.stepMs);
  } else
    league.phase = { pause: "paused", resume: "play", end: "ended" }[m.type];
  if (league.phase === "ended") clearInterval(loop);
  practiceRoom();
}
function bots(local, teacher) {
  if (local.phase !== "play") return;
  if (!local.defense?.remaining)
    for (const p of local.players.slice(teacher ? 0 : 1)) {
      if (!p.lives) continue;
      if (p.quiz) {
        if (p.quiz.until - local.time < 22000) local.answer(p, p.quiz.id, 0);
        continue;
      }
      const distance = (q) => Math.hypot(q.x - p.x, q.y - p.y);
      const target = local.defense
        ? local.defense.enemies
            .filter((e) => !e.guard && !e.phantom && e.id < 40)
            .sort((a, b) => distance(a) - distance(b))[0]
        : local.players
            .filter((q) => q !== p && q.lives && !q.quiz)
            .sort((a, b) => distance(a) - distance(b))[0];
      if (!target) continue;
      const angle = Math.atan2(target.y - p.y, target.x - p.x),
        dir =
          angle +
          Math.sin(local.time / 950 + p.id) * 0.6 +
          (distance(target) < 300 ? 1.5 : 0);
      local.steer(p, {
        x: 0.55 * Math.cos(dir),
        y: 0.55 * Math.sin(dir),
        angle: angle + Math.sin(local.time / 500 + p.id) * 0.22,
        fire: distance(target) < 880 && local.time % 1200 < 200,
      });
    }
}
function simulate() {
  if (league.phase !== "play") return;
  const acting = league.groups?.find(g => g.phase !== "ended") || local;
  const held = !!acting.defense?.remaining,
    done = local.phase === "ended";
  for (const g of league.groups || [league]) bots(g, watch || g !== local);
  Squads.tick(league);
  if (!held && league.groups && !watch && local.time % 1000 === 0)
    message({ type: "total", score: Squads.tally(local).score });
  if (
    !held &&
    league.groups &&
    watch &&
    Math.max(...league.groups.map((g) => g.time)) % 500 === 0
  )
    Command.refresh(Squads.previews(league));
  if (league.phase === "ended") {
    clearInterval(loop);
    return practiceRoom();
  }
  if (held !== !!acting.defense?.remaining || done !== (local.phase === "ended"))
    practiceRoom();
  if (local.phase === "ended") return;
  if (local.defense?.remaining) return;

  const q = watch ? null : local.players[0].quiz;
  if (lastQuiz !== q) {
    lastQuiz = q;
    message({
      type: "quiz",
      id: q?.id,
      tagged: q?.tagged,
      until: q?.until,
      ...q?.q,
      crate: q?.crate,
    });
  }
  arena.update(TagWire.pack(local, watch ? null : local.players[0]));
}
function startPractice(action) {
  status();
  if (action === "setup")
    return setup({ title: "ICT practice", count: bank.length, classes: [] });
  focusIndex = 0;
  league = local = new Tomato.Match(
    bank,
    settings.lives,
    settings.minutes,
    settings.controls,
    settings.mode,
  );
  Squads.configure(local, settings.mode, settings.squads);
  [watch ? "Luna" : "You", "Kiwi", "Nova", "Pip", "Mango", "Bean"].forEach(
    (name, i) => local.join(i, name),
  );
  if (settings.mode !== "tag" && settings.squads !== 1) {
    const count = Math.min(48, settings.squads ? settings.squads * 5 : 15);
    for (let i = 6; i < count; i++) local.join(i, "Pilot " + (i + 1));
  }
  if (watch)
    local.onTag = (event) => {
      if (event.group == null || event.group === focusIndex)
        director.tag(event);
    };
  lastQuiz = null;
  practiceRoom();
}
connect("setup");
