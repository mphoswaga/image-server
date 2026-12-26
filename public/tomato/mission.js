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
    ],
    [
      "Titan Crusher",
      "Mars Gate",
      "Your shield is made of starlight. My fists are made of moons!",
    ],
    [
      "The Phantom",
      "Saturn’s Rings",
      "You guard the gates. But I am the shadow, already inside.",
    ],
    [
      "Storm Emperor",
      "Jupiter Station",
      "Listen to the thunder, pilots! My storm will open the final gate!",
    ],
    [
      "World Devourer",
      "Earth Orbit",
      "I swallowed a thousand suns. What makes your little Earth so bright?",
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
  const origins = chapters.map((_, i) => {
    const src = FleetVoices["origin" + i]?.src;
    if (!src) return null;
    const clip = new Audio();
    clip.preload = "none";
    clip.src = src;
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
    for (const clip of [origins[i], entrances[i]]) {
      if (clip && clip.preload !== "auto") {
        clip.preload = "auto";
        clip.load();
      }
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
      for (const clip of [origins[i], entrances[i], reactions[i]]) {
        if (!clip || clip.readyState >= 3) continue;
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
  // Local rehearsal uses the same rigs and fracture order as the match.
  const studio=document.getElementById("reactionStudio");
  if(studio){
    const $=id=>document.getElementById(id);
    const select=studio.querySelector("select"), canvas=studio.querySelector("canvas");
    const c=canvas.getContext("2d"),status=studio.querySelector("output");
    for(const [i,[name]] of chapters.entries())select.add(new Option(name,i));
    let damage,hit,attackAt,frame,look,loose,start,last=-Infinity;
    const reset=()=>{
      stopPreview();damage=0;hit=loose=null;attackAt=-Infinity;look=0;start=performance.now();
      $("breakPart").disabled=false;status.textContent="Move your pointer to guide the eyes. Tap the boss to hit it.";
    };
    select.onchange=()=>{choice.selectedIndex=select.selectedIndex;reset();};
    const strike=(side,fracture=false)=>{
      const now=performance.now(),rig=arena.fx.fleet[select.selectedIndex];
      if(!rig)return;
      if(fracture&&damage<4){
        const part=rig.pieces[damage++];
        side=part.side;loose={part,at:now};
        $("breakPart").disabled=damage===4;
      }
      hit={side,at:now,break:fracture};
      status.textContent=fracture?damage+" of 4 parts lost":"Hit!";
    };
    canvas.onpointermove=e=>{
      const r=canvas.getBoundingClientRect();look=Math.max(-1,Math.min(1,2*(e.clientX-r.left)/r.width-1));
    };
    canvas.onclick=e=>{canvas.onpointermove(e);strike(look>=0?1:-1);};
    $("tryHit").onclick=()=>strike(look>=0?1:-1);
    $("breakPart").onclick=()=>strike(1,true);
    $("tryAttack").onclick=()=>{attackAt=performance.now();hit=null;status.textContent="Attack preview";};
    $("trySpeech").onclick=()=>{buttons[1].click();status.textContent=$("castQuote").textContent;};
    $("tryReset").onclick=reset;
    $("closeStudio").onclick=()=>studio.close();
    studio.onclose=()=>{cancelAnimationFrame(frame);stopPreview();};
    function paint(now){
      if(!studio.open)return;
      if(document.hidden || now-last<32){frame=requestAnimationFrame(paint);return;}
      last=now;
      const i=select.selectedIndex,rig=arena.fx.fleet[i],elapsed=now-attackAt;
      c.clearRect(0,0,900,520);
      if(rig){
        const quiet=arena.quiet;
        c.save();c.translate(150,30);
        const t=quiet?(hit?hit.at+230:start):now;
        const state=arena.fx.pose(i+1,damage);
        if(quiet)c.drawImage(state.sprite,0,0,600,460);
        else BossFace.perform(c,state,i+1,t,[100,75,50,32,10][damage],hit,look,
          BossFace.speech(preview),elapsed+1950);
        if(loose&&!quiet){
          const u=(now-loose.at)/990,p=loose.part;
          if(u>=1)loose=null;
          else{
            c.save();c.globalAlpha=Math.min(1,(1-u)*3);
            c.translate(300+p.x*600+p.side*u*230,230+p.y*600-230*u+540*u*u);
            c.rotate(p.side*u*5);
            c.drawImage(p.chip,-120,-129,240,258);
            c.restore();
          }
        }
        c.restore();
      }else{
        c.fillStyle="white";c.font="26px system-ui";c.textAlign="center";
        c.fillText(now-start>5500?"Artwork unavailable. Reopen after refreshing.":"Loading boss…",450,260);
      }
      frame=requestAnimationFrame(paint);
    }
    $("testReactions").onclick=()=>{
      arena.loadFleet();select.selectedIndex=choice.selectedIndex;reset();
      studio.showModal();frame=requestAnimationFrame(paint);
    };
  }
  const sheet = document.getElementById("originPreview");
  function closeFilm() {
    clearInterval(timer);
    Lantern.stopFilm();
    voice?.pause();
    scene = 0;
    playing = false;
    $("arrival").hidden = true;
    arena.lastPaint = 0;
    if (sheet.open) {
      sheet.close();
      $("missionBar").after($("arrival"));
    }
  }
  function speak(elapsed) {
    $("hear").hidden = true;
    if (!playing || !voice || arena.muted || document.hidden || elapsed >= FleetRules.duration / 1000) return;
    const track = voice;
    track.currentTime = elapsed >= 30 ? elapsed - 30 : elapsed;
    track.play().catch(error => {
      if (error.name === "NotAllowedError" && playing && track === voice)
        $("hear").hidden = false;
    });
  }
  function present(d, running, canSkip) {
    const i = d.stage - 1, [name, place, line] = chapters[i];
    const script = OriginScript[i];
    const lines = FleetVoices["origin" + i]?.lines || script.lines;
    scene = d.stage;
    playing = running;
    clearInterval(timer);
    voice?.pause();
    if(running && !arena.muted){
      // Joining late should not start fetching a scene that already finished.
      if(d.remaining>10000)StoryAudio.warm("memory"+i);
      StoryAudio.warm("ready");
    }
    const memory=StoryScript["memory"+i].cues;
    let part = -1;
    const elapsed = (FleetRules.duration - d.remaining) / 1000;
    deadline = performance.now() + d.remaining;
    const position = () => running ?
      (FleetRules.duration - (deadline - performance.now())) / 1000 : elapsed;
    const overlay = $("arrival");
    overlay.hidden = false;
    overlay.style.setProperty("--tint", Origins.colors[i]);
    overlay.classList.toggle("controls", canSkip && !sheet.open);
    $("bossName").textContent = name;
    $("bossPlace").textContent = "0" + d.stage + "  /  " + place;
    $("skipOrigin").hidden = !canSkip || !running;
    $("skipOrigin").textContent = sheet.open ? "Close preview" : "Skip film";
    $("skipOrigin").onclick = () => sheet.open ? closeFilm() :
      send({type:"skipOrigin", stage:d.stage});
    $("hear").onclick = () => {
      $("hear").hidden=true;
      if(!StoryAudio.retry())speak(position());
    };
    function advance() {
      const t = position();
      if (t >= FleetRules.duration / 1000 && sheet.open) return closeFilm();
      const next = t < lines[1][0] ? 0 : t < lines[2][0] ? 1 : t < 15 ? 2 :
        t < 15+memory[1][0] ? 3 : t < 15+memory[2][0] ? 4 : t < 30 ? 5 :
        t < 31.5 ? 6 : t < 38.4 ? 7 : 8;
      if (part !== next) {
        const clip = next < 3 ? origins[i] : next < 6 || next===8 ? null : entrances[i];
        if (voice !== clip || part < 0) {
          StoryAudio.stop();
          voice?.pause();
          voice = clip;
          speak(t);
        }
        part = next;
        $("bossStory").textContent = next < 6 ? "Captain Sol" : next === 8 ? "Aurora Fleet" : name;
        $("bossLine").textContent = next < 3 ? lines[next][1] :
          next < 6 ? memory[next-3][1] :
          next === 6 ? script.title : next === 7 ? "“" + line + "”" : StoryScript.ready.cues[0][1];
      }
      // Switch sound and captions on the same tick, even on slow displays.
      if(running && next>=3 && next<6)StoryAudio.sync("memory"+i,t-15,arena.muted,blocked);
      if(running && next===8)StoryAudio.sync("ready",t-38.4,arena.muted,blocked);
      const remaining = Math.max(0, Math.ceil(FleetRules.duration / 1000 - t)) + "s";
      if ($("returnTime").textContent !== remaining) $("returnTime").textContent = remaining;
    }
    const blocked=()=>{$("hear").hidden=false};
    Lantern.film("lanternGate", elapsed, (c, t, quiet, redraw) => {
      if(redraw)Adventure.origin(c, i, t, arena.assets, quiet ? null : voice, quiet);
      if (running && t < 30 && (t >= 15 || !origins[i])) Lantern.accompany(t<15?t:t-15, i);
    }, !running,t=>Adventure.pose("origin",t));
    advance();
    if (running && playing) timer = setInterval(advance, 100);
  }
  document.getElementById("previewOrigin").onclick = () => {
    stopPreview();
    arena.loadFleet();
    director.unlock();
    sheet.append($("arrival"));
    sheet.showModal();
    present({stage:choice.selectedIndex + 1, remaining:FleetRules.duration}, true, true);
    $("skipOrigin").focus();
  };
  sheet.oncancel = e => { e.preventDefault(); closeFilm(); };
  document.addEventListener("visibilitychange", () => {
    if (!scene || !playing) return;
    if (document.hidden) voice?.pause();
    else speak((FleetRules.duration - deadline + performance.now()) / 1000);
  });
  function sync(m, fresh = false) {
    const d = m.defense;
    $("voiceNote").hidden = !d;
    $("game").classList.toggle("defenders", !!d);
    $("missionBar").hidden = !d;
    if (!d?.remaining || m.phase === "ended") {
      if (scene) closeFilm();
      if (d && m.phase !== "ended" && m.phase !== "lobby") preload(d.stage);
      return;
    }
    const running = m.phase === "play";
    if (!fresh && scene === d.stage && playing === running &&
        (!running || Math.abs(deadline - performance.now() - d.remaining) < 450)) return;
    arena.release();
    arena.loadFleet();
    $("health").close();
    present(d, running, m.you < 0 || demo);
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
    mute: () => { voice?.pause(); StoryAudio.stop(); },
  };
})();
