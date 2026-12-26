// Effects run on the viewer's device. Match time also drives collision warnings.
const Battle = (() => {
  const taunts = [
    "My swarm returns! Protect the crown!",
    "My core is burning! Here comes the quake!",
    "Three shadows, one truth. Find me!",
    "Crystals, wake! Unleash the storm!",
    "Impossible! Now face the power of a thousand stars!",
  ];
  const rage = taunts.map((_, i) => {
    const take = FleetVoices["rage" + i];
    if (take) taunts[i] = take.lines[0][1];
    const a = new Audio();
    a.preload = "none";
    a.src = take?.src || "fleet/rage" + i + ".m4a";
    return a;
  });
  let voiced = -1,
    until = 0,
    beat = -1;
  function tone(hz,end,duration,level,type="sine"){
    const ctx=arena.audio || director.audio;
    if(arena.muted || ctx?.state!=="running" || document.hidden)return;
    const osc=ctx.createOscillator(),gain=ctx.createGain(),at=ctx.currentTime;
    osc.type=type;
    osc.frequency.setValueAtTime(hz,at);
    osc.frequency.exponentialRampToValueAtTime(end,at+duration);
    gain.gain.setValueAtTime(0.0001,at);
    gain.gain.linearRampToValueAtTime(level,at+0.014);
    gain.gain.exponentialRampToValueAtTime(0.0001,at+duration);
    osc.connect(gain).connect(ctx.destination);
    osc.start(at);osc.stop(at+duration+0.01);
  }
  function music(index, fast, final = false) {
    const ctx = arena.audio || director.audio;
    if (arena.muted || !ctx || ctx.state !== "running" || document.hidden)
      return;
    const osc = ctx.createOscillator(),
      gain = ctx.createGain(),
      at = ctx.currentTime;
    osc.type = final ? "triangle" : "sine";
    osc.frequency.value =
      (final ? 262 : 65.4) *
      2 **
        ((final ? [0, 4, 7, 12, 16, 19] : [0, 7, 3, 10, 0, 12, 7, 3])[
          index % (final ? 6 : 8)
        ] /
          12);
    osc.connect(gain).connect(ctx.destination);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.linearRampToValueAtTime(
      final ? 0.09 : fast ? 0.065 : 0.036,
      at + 0.03,
    );
    gain.gain.exponentialRampToValueAtTime(0.0001, at + (final ? 1.1 : 0.47));
    osc.start();
    osc.stop(at + 1.2);
  }
  function mute() {
    Lantern.stopVoice();
    for (const a of rage) a.pause();
  }
  let nova;
  function reset() {
    nova?.remove();
    nova = null;
    voiced = -1;
    until = 0;
    beat = -1;
    mute();
    $("order").hidden = true;
  }
  // Both celebrations share a bounded layer. The boss sequence replaces the
  // CSS fallback and the score screen keeps its own small fireworks.
  function burst(parent, ship, stage) {
    if (arena.quiet || arena.reduced) return;
    let finale;
    if (ship) {
      if (!ship.width || !arena.fx.art) return;
      finale = arena.fx.art.finale(ship, stage);
      parent.classList.add("cinematic");
    }
    const layer = document.createElement("canvas");
    layer.className = "particles";
    layer.setAttribute("aria-hidden", "true");
    const w = layer.width = 960, h = layer.height = 600;
    const ctx = layer.getContext("2d");
    parent.append(layer);
    const start = performance.now();
    const colors = ["#ffde6d", "#ff8e46", "#92ffef", "#ff70ad", "#c0b2ff"];
    let sounded = false;
    function draw(now) {
      const time = Math.max(0, now - start) / 1000;
      if (!layer.isConnected || parent.hidden || time >= (ship ? 1.85 : 5.6)
        || arena.quiet || arena.reduced) {
        layer.remove();
        return;
      }
      ctx.clearRect(0, 0, w, h);
      if (finale) {
        finale(ctx, time);
        if (!sounded && time >= 0.66 && time < 0.84) {
          sounded = true;
          tone(165, 38, 0.72, 0.14, "sine");
          arena.fx.play(arena, "break", now);
        }
      } else {
        for (let j = 0; j < 10; j++) {
          const u = (time - j * 0.45) / 1.35;
          if (u < 0 || u > 1) continue;
          ctx.save();
          ctx.translate(115 + (j * 517) % 740, 125 + (j * 97) % 285);
          const radius = 125 * (1 - (1 - u) ** 2);
          ctx.globalAlpha = 1 - u * u;
          ctx.lineWidth = 3;
          ctx.strokeStyle = colors[j % 5];
          ctx.beginPath();
          for (let k = 0; k < 32; k++) {
            const a = k * 2.4 + j, dist = radius * (0.56 + (k * 31 % 43) / 100);
            const dx = Math.cos(a) * dist, dy = Math.sin(a) * dist;
            ctx.moveTo(dx, dy + 110 * u * u);
            ctx.lineTo(dx * (0.83 + 0.17 * u), dy * (0.83 + 0.17 * u) + 110 * u * u);
          }
          ctx.stroke();
          ctx.restore();
        }
      }
      requestAnimationFrame(draw);
    }
    requestAnimationFrame(draw);
  }
  let victory, saluteTimer, className;
  function setVictory(m){
    className=m?.code;
    const src=m?.clips.victory?.src;
    if(!src || victory?.src.endsWith(src))return;
    // Only the teacher plays this clip, so pupils need no victory download.
    victory=new Audio();
    victory.preload="auto";
    victory.src=src;
  }
  function clearFinal(){
    clearTimeout(saluteTimer);
    victory?.pause();
    victory=null;
    className=null;
    $("salute").hidden=true;
    $("results").querySelector(".particles")?.remove();
  }
  for(const [id,mode] of [["previewEnd","end"],["previewLoss","loss"],["previewRace","race"],["previewOpen","open"]]){
    const button=document.getElementById(id);
    if(button) button.onclick=()=>{
      Mission.stopPreview();
      director.unlock();
      const story=mode==="open" && settings.mode!=="defense" ? "tag" : mode;
      Lantern.home({},()=>{},i=>music(i,false,true),()=>{},true,story);
    };
  }
  function homecoming(m,mode){
    Lantern.home(m, spoken=>celebrate(m,spoken), i=>music(i,false,true), fallback=>{
      if(!victory || m.you>=0 || arena.muted || document.hidden || victory.readyState<2)return false;
      victory.currentTime=0;
      victory.play().catch(fallback);
      return true;
    },false,mode);
    if(nova && $("homecoming").open)$("homecoming").append(nova);
  }
  function celebrate(m,spoken=false){
    const success=m.defense ? (m.squads?m.squads.some(g=>g.won):m.defense.won)
      :m.squads?m.squads.some(g=>g.score):m.players.some(p=>p.score);
    if(!success || !m.w)return;
    const pilots=m.squads||m.players,sorted=pilots.map(p=>p.score).sort((a,b)=>b-a);
    [...$("scores").children].forEach((row,i)=>{
      const rank=1+pilots.filter(p=>p.score>sorted[i]).length;
      if(rank<=3&&sorted[i]>0)row.dataset.medal=["🥇","🥈","🥉"][rank-1];
    });
    const line="Brilliant flying, "+(className||m.sectionCode||"pilots")+"! Captain Sol here. You've made the whole fleet proud!";
    $("salute").textContent=line;
    $("salute").hidden=false;
    burst($("results"));
    if(!spoken && m.you<0 && victory)saluteTimer=setTimeout(()=>{
      if(!arena.muted && !document.hidden && !$("results").hidden)victory?.play().catch(()=>{});
    },m.squads?6100:3050);
  }
  function destroy(i) {
    nova?.remove();
    const spark = nova = el("div", "");
    spark.className = "nova";
    // Reuse the broken hull, so a defeated boss never regrows its wings.
    const hull = arena.fx.state(i + 1, 0)?.sprite;
    let ship = hull || arena.assets["fleet" + i] || new Image();
    if (hull && !arena.quiet && !arena.reduced && typeof BossFace !== "undefined") {
      // Freeze the final expression on a copy so the cached hull stays clean.
      ship = document.createElement("canvas");
      ship.width = hull.width;
      ship.height = hull.height;
      const c = ship.getContext("2d");
      c.drawImage(hull, 0, 0);
      c.scale(ship.width / 600, ship.height / 460);
      BossFace.draw(c, i + 1, 270, 0, {at: 0, side: 0, break: true}, 0);
    }
    ship.setAttribute("aria-hidden", "true");
    spark.append(ship, el("strong", Mission.chapters[i][0] + " defeated!"));
    document.body.append(spark);
    burst(spark, ship, i + 1);
    tone(120,32,0.85,0.16,"triangle");
    setTimeout(() => {
      spark.remove();
      if (nova === spark) nova = null;
    }, 1900);
  }
  function update(f, old) {
    const d = f.defense,
      b = d.enemies.find((e) => !e.id),
      i = d.stage - 1;
    const order = $("order");
    if (!b) {
      Lantern.call(f,null);
      if (voiced === i && voiced >= 0 && !rage[i].paused) rage[i].pause();
      if (d.burst && !old?.defense?.burst && old?.defense?.stage === d.stage &&
        f.time >= old.time && f.time - old.time <= 600 &&
        !f.players[arena.room.you]?.quiz) destroy(i);
      order.hidden = !d.burst;
      if (d.burst)
        order.textContent = Mission.chapters[i][0] + " defeated!  +500";
      return;
    }
    if (i !== voiced && !d.rage && rage[i].preload === "none") {
      rage[i].preload = "auto";
      rage[i].load();
    }
    if (d.rage && voiced !== i) {
      voiced = i;
      until = f.time + 3800;
      if (!arena.muted) {
        rage[i].currentTime = 0;
        rage[i].play().catch(() => {});
      }
    }
    // Lock the pulse to match time. Add a bass drum, then a high answering line.
    const critical=b.health<=20;
    const n = Math.floor(f.time / (critical ? 250 : d.rage ? 300 : b.health<=80 ? 450 : 600));
    if (n !== beat) {
      if(f.time>=until){
        music(n, d.rage);
        if(b.health<=80 && n%2===0)tone(146,44,0.22,0.075);
        if(d.rage && n%2){
          const hz=[392,523.25,493.88,587.33][(n>>1)%4];
          tone(hz,hz,0.36,critical?0.048:0.027,"triangle");
        }
        if(critical && n%4===0)tone(196,196,0.92,0.043);
      }
      beat = n;
    }
    const a = FleetRules.pattern(d.stage, f.time, d.rage);
    let hint = [
      "Aim for the Queen’s golden core",
      a.cycle >= 4700 ? "Core exposed · double damage" : "Dodge the charge",
      "Find the golden ring on the real Phantom",
      "Dodge the lightning beam",
      "Hit together for double damage",
    ][i];
    if (b.flags & 4)
      hint = i === 0 ? "Clear the royal guards" : "Break the blue crystals";
    if (a.warning && [1, 3, 4].includes(i))
      hint = [
        "",
        "Move out of the charge lane!",
        "",
        "Move away from the beam!",
        "Dodge the vortex and meteor!",
      ][i];
    if (d.barrier)
      hint =
        "Shield locked · " +
        d.barrier +
        " more correct " +
        (d.barrier === 1 ? "answer" : "answers");
    if (d.rage && f.time < until) hint = "“" + taunts[i] + "”";
    hint=Lantern.call(f,b,a.warning,d.rage && f.time<until,hint);
    if (order.textContent !== hint) order.textContent = hint;
    order.hidden = false;
  }
  function paint(c, f, t, received) {
    const d = f.defense,
      b = d.enemies.find((e) => !e.id);
    if (!b) return;
    const a = FleetRules.pattern(
      d.stage,
      f.time + Math.min(90, t - received),
      d.rage,
    );
    if (!a.warning && !a.active) return a.cycle;
    c.save();
    c.strokeStyle = a.warning ? "#ffce68" : "#ff6d93";
    c.fillStyle = a.warning ? "#ffbd481e" : "#ff437857";
    c.lineWidth = 5;
    if (a.warning) c.setLineDash([18, 12]);
    if (d.stage === 2) {
      c.fillRect(0, a.y - 135, 2200, 270);
      c.strokeRect(0, a.y - 135, 2200, 270);
    } else if (d.stage === 4) {
      c.translate(b.x, b.y);
      c.rotate(
        a.warning
          ? Math.floor((f.time - 60000 - (d.stage - 1) * 180000) / 10000) * 2.4
          : a.beam,
      );
      c.fillRect(-2800, -34, 5600, 68);
      c.strokeRect(-2800, -34, 5600, 68);
      if (a.active) {
        c.fillStyle = "#fffbd6";
        c.fillRect(-2800, -6, 5600, 12);
      }
    } else if (d.stage === 5) {
      for (const [x, y, r] of [
        [a.x, a.y, 85],
        [2200 - a.x, 1400 - a.y, d.rage ? 205 : 150],
      ]) {
        c.beginPath();
        c.arc(x, y, r, 0, Math.PI * 2);
        c.fill();
        c.stroke();
        if (a.active) {
          c.beginPath();
          c.arc(x, y, r * 0.85, 0, Math.PI * 2);
          c.fillStyle = r === 85 ? "#090926" : "#ff904b";
          c.fill();
          c.fillStyle = "#ff437857";
        }
      }
    }
    c.restore();
    return a.cycle;
  }
  return {
    setVictory,clearFinal,celebrate,homecoming,
    update,
    paint,
    reset,
    music,
    destroy,
    taunts,
    mute,
    speech: () => arena.muted ? 0 : BossFace.speech(rage[voiced]),
    warmVoices: () => Mission.warmVoices(rage),
  };
})();
