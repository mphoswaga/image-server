class Arena {
  static art(file) {
    return globalThis.TomatoArt?.[file] || file;
  }
  static nextReward(defense, pilot) {
    return Tomato.rewardFor(defense, defense?.powers?.[pilot] ?? 0);
  }
  static levelName(speed, level) {
    return (speed ? "Speed " : "Power ") + (level === Tomato.maxLevel ? "MAX" : level);
  }
  showReward(defense, tagged, me = this.frame?.players[this.room.you]) {
    const kind = this.crateKind || Arena.nextReward(defense, this.room.you);
    const image = document.querySelector("#crateSlot .crate");
    const src = Arena.art("crate-" + kind + ".svg");
    if (image.getAttribute("src") !== src) image.src = src;
    const reward = document.getElementById("reward");
    let copy;
    if (kind === "repair") {
      copy = "A correct answer restores one life, or gives a 10-second shield at full health.";
      this.rewardToast = "Repair collected!";
    } else if (kind === "shield") {
      copy = "Answer correctly for a 10-second defence shield.";
      this.rewardToast = "Shield active!";
    } else {
      const speed = kind === "rapid";
      const level = Tomato.nextLevel(me, kind);
      const refresh = (speed ? me?.fireSpeed : me?.firePower) === Tomato.maxLevel;
      const label = Arena.levelName(speed, level);
      const detail = speed
        ? ["", "Rapid fire", "Faster fire", "Double speed"][level]
        : ["", "Twin tomatoes", "Triple tomatoes", "4 shots with 2 super tomatoes"][level];
      copy = "Correct answer → " + label + " · " + detail + " for 10 seconds.";
      this.rewardToast = label + (refresh ? " refreshed!" : "!") + " · " + detail;
    }
    if (tagged && this.room.lives) copy += " A wrong answer or timeout costs one life.";
    if (reward.textContent !== copy) reward.textContent = copy;
  }
  showTimers(p, watch) {
    const bar = document.getElementById("power");
    const hide = watch || !(p.boost || p.powerShield);
    if (bar.hidden !== hide) bar.hidden = hide;
    if (bar.hidden) return;
    const set = (id, ms, name, level) => {
      const chip = document.getElementById(id);
      if (chip.hidden !== !ms) chip.hidden = !ms;
      if (!ms) return;
      const text = name + " " + Math.ceil(ms / 1000) + "s";
      const label = chip.lastElementChild;
      if (label.textContent !== text) label.textContent = text;
      if (level && chip.dataset.level !== String(level))
        chip.dataset.level = String(level);
    };
    set("powerTimer", p.powerMs, Arena.levelName(false, p.firePower), p.firePower);
    set("speedTimer", p.speedMs, Arena.levelName(true, p.fireSpeed), p.fireSpeed);
    set("shieldTimer", p.powerShield && p.shield, "Shield");
  }
  countdown(c,x,y,r,ms,age,color) {
    const left=Math.max(0,ms-Math.min(100,age));
    c.save();
    c.lineWidth=6;c.strokeStyle="#0e1738d9";
    c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.stroke();
    c.lineWidth=4;c.lineCap="round";c.strokeStyle=color;
    c.beginPath();c.arc(x,y,r,-Math.PI/2,-Math.PI/2+Math.PI*2*left/10000);c.stroke();
    c.restore();
  }
  constructor(send) {
    this.send = send;
    this.canvas = document.getElementById("arena");
    this.ctx = this.canvas.getContext("2d");
    this.assets = {};
    this.fx = new ImpactFX();
    this.loaded = this.total = 0;
    this.missing = new Set();
    this.labels = new Map();
    this.nextPaint = (t) => this.paint(t);
    this.quiet = matchMedia("(prefers-reduced-motion: reduce)").matches;
    this.storyQuiet = this.quiet;
    this.preflight = null;
    // Bake the glow once rather than applying a blur to each ship every frame.
    for (const [name, color] of [
      ["glow", "#27ffcf"],
      ["boost", "#ffb537"],
    ]) {
      const tile = document.createElement("canvas");
      tile.width = tile.height = 150;
      const ctx = tile.getContext("2d"),
        light = ctx.createRadialGradient(75, 75, 0, 75, 75, 75);
      light.addColorStop(0, color + "ed");
      light.addColorStop(0.48, color + "99");
      light.addColorStop(1, color + "00");
      ctx.fillStyle = light;
      ctx.fillRect(0, 0, 150, 150);
      this.assets[name] = tile;
    }

    for (const key of [
      "tomato",
      "splat",
      "crate-power", "crate-triple",
      "crate-rapid",
      "crate-super", "crate-shield", "crate-repair",
      "pickup",
      "planet", "asteroid", "scout",
      ...Array.from({ length: 6 }, (_, i) => "pilot" + i),
    ]) {
      const size = key === "tomato" ? 64 : key === "planet" ? 228 : 132;
      this.loadSprite(key, key + ".svg", size, size);
    }
    this.prepareBolts();
    this.reset();
    this.bind();
    requestAnimationFrame(this.nextPaint);
  }
  reset() {
    this.fx.reset();
    this.camera = null;
    this.labels.clear();
    this.sampleStart = this.lastPaint = this.sampleFrames = this.sampleSlow = 0;
    this.fps = null;
    this.smoothSamples = 0;
    this.frame = this.pendingFrame = null;
    this.predicted = null;
    this.lookX = this.lookY = this.dx = this.dy = 0;
    this.cost = 16;
    this.ghosts = [];
    this.ownedShots = new Map();
    this.pendingThrows = new Set();
    this.inputs = [];
    this.seq = 0;
    this.correctX = this.correctY = 0;
    this.lastMove = "";

    this.bursts = [];
    this.pickups = [];
    this.wasMoving = false;
    this.delay = 0;

    this.reduced = !!this.preflight?.slow;
    this.lastSend = 0;
    this.nextScan = this.fireAt = 0;
    this.release();
  }
  release() {
    this.cursor = null;
    this.keys = new Set();
    this.endStick();
    this.aimId = this.fireId = null;
    this.hold = false;
    this.mouseDown = false;
    this.tap = this.autoTap = false;
  }
  // A roster refresh must not restart the rehearsal. Never wait for a
  // background tab or cover an active match while reconnecting.
  prepareLaunch() {
    const defense = !!this.room.defense;
    if (this.preflight?.defense === defense) return;
    this.cancelLaunch();
    this.preflight = { defense, done:false, step:0, count:defense ? 12 : 5 };
  }
  cancelLaunch() {
    const job=this.preflight;
    if (!job || job.done) return;
    clearTimeout(job.timeout);
    cancelAnimationFrame(job.frame);
    this.preflight=null;
  }
  rehearse(job) {
    job.running=true;
    this.loadingStatus();
    const finish = (fallback=false) => {
      if (job !== this.preflight || job.done) return;
      clearTimeout(job.timeout);
      cancelAnimationFrame(job.frame);
      job.done=true;
      job.fallback=fallback;
      if (fallback) job.slow=true;
      this.loadingStatus();
    };
    job.timeout=setTimeout(()=>finish(true),3500);
    const tile=document.createElement("canvas");
    tile.width=600;tile.height=338;
    const c=tile.getContext("2d");
    if (!c) return finish(true);
    let slow=0;
    const draw = (at) => {
      if (job !== this.preflight || job.done) return;
      if (job.last && at-job.last>45) slow++;
      job.last=at;
      const started=performance.now();
      try {
        c.setTransform(.5,0,0,.5,0,0);
        const n=job.step;
        if (n===0) {
          for (const sprite of Object.values(this.assets))
            if (sprite.width) c.drawImage(sprite,0,0,96,96);
        } else if (n===1) {
          for(const sheet of Object.values(this.fx.sheets)) c.drawImage(sheet,0,0,1000,72);
          c.font="22px Titan, system-ui";
          c.fillText("Ready for take-off",30,100);
        } else {
          if (!job.defense) Adventure.opening(c,[3,10,18][n-2],this.assets,null,false,true);
          else if (n<6) Adventure.opening(c,[8,18,35,49][n-2],this.assets,null,false);
          else if (n<11) Adventure.origin(c,n-6,22,this.assets,null,false);
          else Adventure.ending(c,9,this.assets,false,"end");
        }
      } catch {
        return finish(true);
      }
      if (performance.now()-started>24) slow++;
      if (slow>=2) job.slow=true;
      job.step++;
      if (job.step===job.count) return finish();
      this.loadingStatus();
      job.frame=requestAnimationFrame(draw);
    };
    // Wait for the actual flagship used in the close-ups. Missing optional
    // artwork falls back to the rest of the scene, without blocking launch.
    const ship=document.querySelector("#briefing .flagship");
    const begin=()=>{
      if (job===this.preflight && !job.done) job.frame=requestAnimationFrame(draw);
    };
    if (ship?.decode) ship.decode().then(begin,begin);
    else begin();
  }
  loadingStatus() {
    const lobby=this.room?.phase==="lobby" && !this.room.briefingMs;
    const job=lobby && this.preflight;
    if (job && !job.running && this.loaded===this.total) return this.rehearse(job);
    const loaded=this.loaded+(job ? job.done ? job.count : job.step : 0);
    const total=this.total+(job ? job.count : 0);
    const degraded=this.missing.size>0 || !!job?.fallback;
    const label=job?.running && !job.done
      ? job.step<2 ? "Testing ships and effects…" : job.step<6 ? "Preparing the opening story…" :
        job.step<11 ? "Preparing boss "+(job.step-5)+" of 5…" : "Preparing the finale…"
      : null;
    this.onLoad?.(loaded,total,degraded,label);
    if (!lobby) return;
    const ready=loaded===total;
    const progress=document.getElementById("deviceProgress");
    progress.hidden=ready;
    progress.max=total;
    progress.value=loaded;
    document.getElementById("deviceStatus").textContent=ready
      ? degraded ? "Ready with simple graphics" : job?.slow ? "Ready · lighter animations" : "✓ Game art and effects ready on this device"
      : label || "Preparing this device · "+Math.floor(100*loaded/total)+"%";
    const start=document.getElementById("start");
    start.disabled=!ready || !!this.waitForPilots || this.room.players.filter(p=>p.online).length<2;
  }
  loadSprite(key, src, width, height, bossIndex) {
    this.total++;
    const image = new Image();
    const tile = document.createElement("canvas");
    tile.width = width;
    tile.height = height;
    const c = tile.getContext("2d");
    // Late arrivals can still see active targets before the artwork arrives.
    if (
      key.startsWith("pilot") ||
      key.startsWith("fleet") ||
      key === "tomato" ||
      key.startsWith("crate-")
    ) {
      c.fillStyle = key.startsWith("pilot")
        ? "#72ffdc"
        : key === "tomato"
          ? "#ff584d"
          : key.startsWith("crate-")
            ? "#ffc04f"
            : "#b86aff";
      c.beginPath();
      c.arc(width / 2, height / 2, height * 0.4, 0, Math.PI * 2);
      c.fill();
    }
    this.assets[key] = tile;
    let counted = false;
    const finish = (ok) => {
      clearTimeout(timeout);
      if (!counted) {
        this.loaded++;
        counted = true;
      }
      if (ok) this.missing.delete(key);
      else this.missing.add(key);
      this.loadingStatus();
    };
    const timeout = setTimeout(() => finish(false), 6000);
    image.onerror = () => finish(false);
    image.onload = () => {
      c.clearRect(0, 0, width, height);
      c.drawImage(image, 0, 0, width, height);
      if (key === "tomato") this.prepareGold(tile);
      if (bossIndex == null) return finish(true);
      // Keep the already decoded SVG for close-ups. Arena sprites stay small.
      if (!this.reduced) this.assets["portrait" + bossIndex] = image;
      // Each boss needs five hulls. Yield between bosses so the browser
      // can paint progress and handle input on slower classroom computers.
      const bake = () => {
        try {
          this.fx.prepare(bossIndex, tile, this.quiet);
        } catch {
          return finish(false);
        }
        finish(true);
      };
      if (globalThis.requestIdleCallback) requestIdleCallback(bake, { timeout: 500 });
      else bake();
    };
    image.src = Arena.art(src);
  }
  // Draw the gold rim just once. The whole sprite spins together, with the
  // original 46px tomato, 25px radius and 3px rim in game coordinates.
  prepareGold(tile) {
    const gold = document.createElement("canvas");
    gold.width = gold.height = 112;
    const c = gold.getContext("2d");
    c.strokeStyle = "#ffe34d";
    c.lineWidth = 6;
    c.beginPath();
    c.arc(56, 56, 50, 0, Math.PI * 2);
    c.stroke();
    c.drawImage(tile, 10, 10, 92, 92);
    this.assets.gold = gold;
    if (!this.quiet) {
      this.prepareSpin("spin",tile,40);
      this.prepareSpin("spinGold",gold,72);
    }
  }
  // Bake rotations at lobby time. In battle a spinning projectile needs a
  // single blit, even in a large four-shot volley.
  prepareSpin(key, sprite, size) {
    const atlas = document.createElement("canvas");
    atlas.width = size * 6;
    atlas.height = size * 4;
    const c = atlas.getContext("2d");
    if (!c) return;
    for (let i = 0; i < 24; i++) {
      c.save();
      c.translate((i % 6 + .5) * size, (Math.floor(i / 6) + .5) * size);
      c.rotate(i * Math.PI / 12);
      c.drawImage(sprite,-size/2,-size/2,size,size);
      c.restore();
    }
    this.assets[key] = atlas;
  }
  prepareBolts() {
    const tile = document.createElement("canvas");
    tile.width = tile.height = 64;
    const c = tile.getContext("2d");
    if (!c) return;
    const light = c.createRadialGradient(26,23,1,32,32,31);
    light.addColorStop(0,"#fffaff");
    light.addColorStop(.4,"#ec97ff");
    light.addColorStop(.78,"#9626eb");
    light.addColorStop(.8,"#ffdbff");
    light.addColorStop(.94,"#ffdbff");
    light.addColorStop(1,"#9214ff00");
    c.fillStyle = light;
    c.fillRect(0,0,64,64);
    this.assets.bolt = tile;
  }
  loadFleet() {
    if (this.assets.fleet0) return;
    for (let i = 0; i <= 5; i++) {
      const width = i === 5 ? 112 : 360;
      this.loadSprite(
        "fleet" + i,
        "fleet/" + i + ".svg",
        width,
        Math.round(width * 0.77),
        i === 5 ? null : i,
      );
    }
  }
  unlockThrows() {
    if (this.muted || this.room?.you < 0 || this.audio?.state === "running")
      return;
    try {
      this.audio ??= new AudioContext({ latencyHint: "interactive" });
      this.audio.resume().catch(() => {});
    } catch {} // Gameplay remains available with browser audio disabled.
  }
  pop(boost) {
    const ctx = this.audio;
    if (this.muted || !ctx || ctx.state === "closed" || document.hidden) return;
    // A locked context has a frozen clock. Leave at most one tap pending.
    if (ctx.state !== "running" && this.waitingTone) return;
    // One small, rounded pitch sweep per volley, including triple throws.
    const tone = ctx.createOscillator(),
      volume = ctx.createGain(),
      at = ctx.currentTime;
    tone.frequency.setValueAtTime(boost ? 850 : 660, at);
    tone.frequency.exponentialRampToValueAtTime(135, at + 0.095);
    volume.gain.setValueAtTime(0, at);
    volume.gain.linearRampToValueAtTime(0.13, at + 0.005);
    volume.gain.exponentialRampToValueAtTime(0.0001, at + 0.125);
    tone.connect(volume).connect(ctx.destination);
    if (ctx.state !== "running") {
      this.waitingTone = tone;
      tone.onended = () => {
        this.waitingTone = null;
      };
    }
    tone.start(at);
    tone.stop(at + 0.13);
  }
  endStick() {
    this.stick = null;
    if (this.knob) this.knob.style.transform = "";
  }
  bind() {
    const surface = this.canvas,
      pad = document.querySelector("#pad"),
      fire = document.querySelector("#throw");
    const toggle = document.querySelector("#autoFire");
    this.knob = pad.firstElementChild;
    const setAuto = (enabled) => {
      this.autoFire = enabled;
      toggle.setAttribute("aria-pressed", String(enabled));
      toggle.textContent = enabled ? "Auto on" : "Auto off";
      fire.hidden = enabled;
      this.release();
    };
    const touchMode = () => {
      if (this.touchMode) return;
      this.touchMode = true;
      document.getElementById("game").classList.add("touchPilot");
      setAuto(true);
    };
    if (matchMedia("(pointer: coarse)").matches) touchMode();
    addEventListener("pointerdown", e => {
      if (e.pointerType === "touch") touchMode();
    }, {capture:true, passive:true});
    toggle.onclick = () => {
      this.unlockThrows();
      setAuto(!this.autoFire);
      toggle.blur();
    };
    const active = () =>
      this.room?.phase === "play" &&
      !this.room.waiting &&
      !this.room.defense?.remaining &&
      this.room.you >= 0 &&
      !this.frame?.players[this.room.you]?.quiz;
    const effects = document.querySelector("#effects");
    effects.onclick = () => {
      this.muted = !this.muted;
      effects.setAttribute("aria-pressed", String(!this.muted));
      effects.textContent = this.muted ? "Sound off" : "Sound on";
      if (this.muted) {
        this.waitingTone?.disconnect();
        Mission.mute();
        Battle.mute();
      } else this.unlockThrows();
      effects.blur();
    };
    // Touch browsers may grant audio only on release.
    addEventListener(
      "touchend",
      () => {
        if (active()) this.unlockThrows();
      },
      { passive: true },
    );
    addEventListener("keydown", (e) => {
      if (
        !active() ||
        this.room.controls === "mouse" ||
        e.target === effects ||
        e.target.closest("#question")
      )
        return;
      if (e.code.startsWith("Arrow") || e.code === "Space") e.preventDefault();
      if (e.code === "Space" && !e.repeat) {
        this.unlockThrows();
        this.autoTap = true;
      }
      this.keys.add(e.code);
    });
    addEventListener("keyup", (e) => this.keys.delete(e.code));
    addEventListener("blur", () => { this.blurred = true; this.release(); });
    addEventListener("focus", () => { this.blurred = false; });
    addEventListener("orientationchange", () => this.release());
    document.addEventListener("visibilitychange", () => this.release());
    const aim = (e) => {
      this.cursor = {
        x: e.clientX,
        y: e.clientY,
        mouse: e.pointerType === "mouse",
      };
    };
    surface.onpointerleave = () => {
      if (!this.mouseDown) this.cursor = null;
    };
    surface.onpointermove = (e) => {
      if (active() && (e.pointerType === "mouse" || this.aimId === e.pointerId)) aim(e);
    };
    surface.onpointerdown = (e) => {
      if (!active()) return;
      this.unlockThrows();
      const steer = e.pointerType !== "mouse" && (this.autoFire || e.clientX < innerWidth / 2);
      if (steer && this.stick) return;
      surface.setPointerCapture(e.pointerId);
      if (steer) {
        this.stick = {id:e.pointerId, x:e.clientX, y:e.clientY, dx:0, dy:0};
      } else {
        this.aimId = e.pointerId;
        aim(e);
        this.mouseDown = this.tap = true;
      }
    };
    pad.onpointerdown = (e) => {
      if (!active() || this.stick) return;
      this.unlockThrows();
      pad.setPointerCapture(e.pointerId);
      const r = pad.getBoundingClientRect();
      this.stick = {id:e.pointerId, x:r.left+r.width/2, y:r.top+r.height/2};
      drag(e);
    };
    const drag = (e) => {
      const stick = this.stick;
      if (stick?.id !== e.pointerId) return;
      const x = e.clientX - stick.x, y = e.clientY - stick.y;
      const distance = Math.hypot(x,y);
      const strength = distance <= 4 ? 0 : Math.min(1,(distance-4)/30)/distance;
      stick.dx = x * strength;
      stick.dy = y * strength;
      this.knob.style.transform = `translate(${stick.dx*26}px,${stick.dy*26}px)`;
    };
    addEventListener("pointermove", drag);
    fire.onpointerdown = (e) => {
      if (!active()) return;
      this.unlockThrows();
      fire.setPointerCapture(e.pointerId);
      this.fireId = e.pointerId;
      this.hold = this.autoTap = true;
    };
    for (const event of ["pointerup", "pointercancel", "lostpointercapture"])
      addEventListener(event, (e) => {
        if (e.pointerId === this.stick?.id) this.endStick();
        if (e.pointerId === this.aimId) {
          this.aimId = null;
          this.mouseDown = false;
          if (event === "pointercancel") this.tap = false;
        }
        if (e.pointerId === this.fireId) {
          this.fireId = null;
          this.hold = false;
          if (event === "pointercancel") this.autoTap = false;
        }
      });
  }
  // Match the cadence of practice (50 ms) and live play (100 ms). Carry
  // motion a fraction of a tick for jitter, never across a teleport.
  static trackEnemy(e, last, gap) {
    if (!last || !(gap > 0 && gap <= 200)) return;
    const dx = e.x-last.x, dy = e.y-last.y;
    if (dx*dx + dy*dy >= 40000) return;
    e.x0 = last.drawX ?? last.x;
    e.y0 = last.drawY ?? last.y;
    e.span = Math.max(50,Math.min(100,gap));
    e.vx = dx/gap;
    e.vy = dy/gap;
  }
  static positionEnemy(e, age) {
    if (!e.span) {
      e.drawX=e.x;
      e.drawY=e.y;
      return;
    }
    const u = Math.max(0,Math.min(1,age/e.span));
    const extra = Math.max(0,Math.min(25,age-e.span));
    e.drawX=e.x0+(e.x-e.x0)*u+e.vx*extra;
    e.drawY=e.y0+(e.y-e.y0)*u+e.vy*extra;
  }
  // Reconcile a whole volley in one pass. Reuse the indexes and keep
  // surviving predictions in throw order, even when packets are delayed.
  matchShots(shots, pilot) {
    const owned = this.ownedShots, pending = this.pendingThrows;
    for (const shot of shots)
      if (shot.owner === pilot) owned.set(shot.id, shot);
    for (const input of this.inputs)
      if (!input.confirmed) pending.add(input.seq);
    const acknowledgedLimit = Math.max(700, this.delay + 200);
    let kept = 0;
    for (const b of this.ghosts) {
      const seen = owned.get(b.id);
      if (seen) {
        seen.local = true;
        b.seen = true;
      } else {
        // Keep unacknowledged IDs beyond visual expiry to avoid duplicates.
        const limit = pending.has(b.id >> 2) ? 2000 : acknowledgedLimit;
        if (b.seen || this.received - b.at >= limit) continue;
      }
      this.ghosts[kept++] = b;
    }
    this.ghosts.length = kept;
    owned.clear();
    pending.clear();
  }
  update(buffer) {
    const f = TagWire.unpack(buffer),
      old = this.frame,
      me = f.players[this.room.you];
    this.received = performance.now();
    this.director?.update(f, old);
    this.fx.update(f, old, this, this.received);
    // Other pilots and the projector see the pickup in the arena. Crates
    // keep their position until taken, even when a new pilot joins.
    if (old && !me?.quiz && f.time - old.time <= 600) {
      for (let i = 0; i < old.crates.length; i++) {
        const { x, y } = old.crates[i];
        const here = f.crates[i];
        if (here && here.x === x && here.y === y) continue;
        if (!f.crates.some((b) => b.x === x && b.y === y))
          this.pickups.push({ x, y, kind: old.crates[i].kind, at: this.received });
      }
    }
    if (f.defense) {
      Mission.update(f);
      Battle.update(f, old);
      if (old?.defense?.stage === f.defense.stage) {
        const prior = old.defense.enemies;
        for (let i=0;i<f.defense.enemies.length;i++) {
          const e=f.defense.enemies[i];
          const last=prior[i]?.id===e.id ? prior[i] : prior.find(q=>q.id===e.id);
          Arena.trackEnemy(e,last,f.time-old.time);
        }
      }
    }
    f.players.forEach((p, j) => {
      const last = old?.players[j];
      p.fromX = last?.drawX ?? last?.x ?? p.x;
      p.fromY = last?.drawY ?? last?.y ?? p.y;
      // A little velocity prediction smooths motion between sparse snapshots.
      const gap = last ? f.time - old.time : 0;
      if (gap > 0 && gap <= 250 && last.online && p.online && !p.quiz) {
        p.vx = (p.x - last.x) / gap;
        p.vy = (p.y - last.y) / gap;
      }
      if (last && p.score > last.score)
        this.bursts.push({
          x: p.x,
          y: p.y,
          text: "+" + (p.score - last.score),
          at: this.received,
        });
      if (last && p.lives > last.lives) this.bursts.push({x:p.x,y:p.y,text:"+1 life",at:this.received});
      if (last && p.lives < last.lives)
        this.bursts.push({ x: p.x, y: p.y, text: "Splat!", at: this.received });
    });
    if (me) {
      if (
        !this.predicted ||
        me.quiz ||
        !me.lives ||
        old?.players[me.id]?.quiz
      ) {
        this.predicted = { x: me.x, y: me.y };
        this.inputs.length = 0;
        this.correctX = this.correctY = 0;
        this.lastMove = "";
      } else this.reconcile(me, f);
      // Match each predicted tomato to its server ID. Do not draw a second
      // tomato or rewind the first one when a delayed confirmation arrives.
      if (this.ghosts.length) this.matchShots(f.shots, me.id);
      const watch = !me.lives;
      if (!old || !!old.players[me.id]?.lives !== !!me.lives) {
        document.querySelector("#touch").hidden = watch;
        document.querySelector("#hint").hidden =
          watch || !document.querySelector("#admin").hidden;
      }
      const points =
        me.score +
        " pts" +
        (this.room.squads
          ? " · Squad " + this.room.squads[this.room.group].score
          : "");
      if ($("points").textContent !== points) $("points").textContent = points;
      if (me.shield > 9000 && !(old?.players[me.id]?.shield > 9000))
        this.bursts.push({
          x: me.x,
          y: me.y,
          text: "Shield active!",
          at: this.received,
        });
      const id = document.querySelector("#identity");
      const label = watch
        ? "Spectating"
        : me.lives < 0
          ? "∞ Lives"
          : me.lives > 5 ? "♥ × " + me.lives : "♥".repeat(me.lives);
      if (id.dataset.label !== label) {
        id.dataset.label = label;
        const hearts = document.createElement("span");
        hearts.textContent = label;
        const name = document.createElement("b");
        name.textContent =
          (this.room.squads ? Squads.names[this.room.group] + " · " : "") +
          this.room.players[me.id].name;
        id.replaceChildren(name, hearts);
      }
      this.showTimers(me, watch);
    }
    const sec = Math.ceil(f.left / 1000);
    if (sec !== Math.ceil(old?.left / 1000))
      document.querySelector("#timer").textContent =
        Math.floor(sec / 60) + ":" + String(sec % 60).padStart(2, "0");
    if (me?.quiz) {
      // The quiz can arrive before the first snapshot on reconnect.
      if (!old?.players[me.id]?.quiz)
        this.showReward(
          f.defense,
          document.getElementById("question").classList.contains("tagged"),
          me,
        );
      const label =
        "Shield on · " +
        Math.ceil(Math.max(0, (this.until || 0) - f.time) / 1000) +
        "s";
      const shield = document.querySelector("#shield");
      if (shield.textContent !== label) shield.textContent = label;
    }
    this.frame = f;
  }
  reconcile(p, f) {
    // Replay only the time after the last server-simulated input. A stale
    // position must never pull a moving pilot backwards on every paint.
    const index = this.inputs.findIndex((i) => i.seq === f.ack);
    if (
      index < 0 &&
      this.inputs.length &&
      // A round trip can exceed a second on classroom Wi-Fi. Old frames
      // cannot correct the first movement before the server has seen it.
      this.received - this.inputs[0].at < 2000
    )
      return;
    const target = { x: p.x, y: p.y };
    if (index >= 0) {
      this.inputs.splice(0, index);
      const first = this.inputs[0];
      if (!first.confirmed) {
        first.confirmed = true;
        this.delay = this.received - first.at;
      }
      let start = first.at + f.time - f.ackAt + Tomato.stepMs;
      for (let i = 0; i < this.inputs.length; i++) {
        const m = this.inputs[i],
          end = Math.min(this.inputs[i + 1]?.at ?? this.received, m.at + 350);
        start = Math.max(start, m.at);
        if (end > start)
          Tomato.move(
            target,
            m.x,
            m.y,
            (end - start) / 1000,
            this.room.w,
            this.room.h,
          );
        start = Math.max(start, end);
      }
    }
    this.correctX = target.x - this.predicted.x;
    this.correctY = target.y - this.predicted.y;
  }
  control(p, t, dt) {
    const key = (a, b) => +(this.keys.has(a) || this.keys.has(b));
    let x =
      this.stick?.dx ?? key("ArrowRight", "KeyD") - key("ArrowLeft", "KeyA");
    let y = this.stick?.dy ?? key("ArrowDown", "KeyS") - key("ArrowUp", "KeyW");
    const followPointer = this.room.controls === "mouse" && !this.stick;
    if (followPointer && this.cursor?.mouse && Number.isFinite(this.sx)) {
      const dx = this.cursor.x - this.sx,
        dy = this.cursor.y - this.sy;
      const d = Math.hypot(dx, dy);
      const factor = d <= 18 ? 0 : Math.min(1, (d - 18) / 75) / d;
      x = dx * factor;
      y = dy * factor;
    }
    const mag = Math.max(1, Math.hypot(x, y));
    x = Math.round((x / mag) * 100) / 100;
    y = Math.round((y / mag) * 100) / 100;
    this.dx = x;
    this.dy = y;
    const auto = this.autoTap || this.hold || this.keys.has("Space");
    const automatic = this.autoFire && !this.blurred && !document.hidden &&
      !this.mouseDown && !this.tap && !auto && t >= (this.nextScan || 0);
    let fire = (auto || automatic || this.mouseDown || this.tap) && t >= this.fireAt;
    // Steering consumes only x/y between volleys. Resolve the target on
    // the firing paint so a held key never aims using a stale position.
    let angle =
      fire && this.cursor && Number.isFinite(this.sx)
        ? Math.atan2(this.cursor.y - this.sy, this.cursor.x - this.sx)
        : 0;
    if (fire && (auto || automatic)) {
      let best = Infinity;
      for (const q of this.frame.defense?.enemies || this.frame.players) {
        if (this.frame.defense) {
          const range = Math.hypot(q.x - p.x, q.y - p.y);
          if (
            (automatic && range > 1060) || q.id >= 40 ||
            (!q.id && (q.flags & 6 || this.frame.defense.barrier))
          )
            continue;
          const priority =
            q.id >= 30 && range < 1040
              ? range - 2400
              : !q.id && range < 1060
                ? -1
                : range;
          if (priority < best) {
            best = priority;
            angle = Math.atan2(q.y - p.y, q.x - p.x);
          }
          continue;
        }
        if (q.id === p.id || !q.lives || !q.online || q.quiz || q.shield)
          continue;
        const d = Math.hypot(q.x - p.x, q.y - p.y);
        if (d < best && (!automatic || d <= 1060)) {
          best = d;
          angle = Math.atan2(q.y - p.y, q.x - p.x);
        }
      }
      // Idle pilots send no empty volleys. Retry only after another network tick.
      if (automatic && best === Infinity) {
        fire = false;
        this.nextScan = t + 100;
      }
    }
    const sig = x + "/" + y;
    const elapsed = t - this.lastSend;
    // Aim is needed only on a throw. Send starts, stops and throws immediately.
    if (
      fire ||
      (sig !== this.lastMove &&
        ((!this.stick && !followPointer) ||
          !this.wasMoving ||
          (!x && !y) ||
          elapsed >= 50)) ||
      ((x || y) && elapsed >= 130)
    ) {
      const seq = (this.seq = (this.seq % 16383) + 1);
      this.send({ type: "move", x, y, angle, fire, seq });
      this.inputs.push({ at: t, x, y, seq });
      if (this.inputs.length > 80) this.inputs.shift();
      this.lastMove = sig;
      this.lastSend = t;
      this.wasMoving = !!(x || y);
      if (fire) {
        this.tap = this.autoTap = false;
        this.pop(p.boost);
        this.fireAt = t + Tomato.cooldown(p.fireSpeed);
        let id = seq * 4;
        for (const shot of Tomato.volley(this.predicted, angle, p.firePower)) {
          shot.id = id++;
          shot.angle = Math.atan2(shot.vy, shot.vx);
          shot.at = t;
          this.ghosts.push(shot);
        }
      }
    }
    const me = this.predicted;
    const blend = 1 - Math.exp(-dt * 10);
    me.x += this.correctX * blend;
    me.y += this.correctY * blend;
    this.correctX *= 1 - blend;
    this.correctY *= 1 - blend;
    Tomato.move(me, x, y, dt, this.room.w, this.room.h);
  }
  sample(t) {
    const gap = t - this.lastPaint;
    if (!this.sampleStart || gap > 1000) {
      this.sampleStart = t;
      this.sampleFrames = this.sampleSlow = 0;
      this.fps = null;
      return;
    }
    this.sampleFrames++;
    if (gap > 48) this.sampleSlow++;
    const elapsed = t - this.sampleStart;
    if (elapsed < 1200) return;
    this.fps = Math.round((this.sampleFrames * 1000) / elapsed);
    // React to repeated stalls, then wait for sustained recovery before upgrading.
    if (this.fps < 35 || this.sampleSlow * 8 > this.sampleFrames) {
      this.reduced = true;
      this.smoothSamples = 0;
    } else if (this.reduced) {
      this.smoothSamples = this.fps >= 54 ? this.smoothSamples + 1 : 0;
      if (this.smoothSamples >= 12) this.reduced = false;
    }
    this.sampleStart = t;
    this.sampleFrames = this.sampleSlow = 0;
  }
  paint(t) {
    requestAnimationFrame(this.nextPaint);
    // Network bursts can deliver several complete snapshots between paints.
    // Drop superseded snapshots, never the separate quiz or room messages.
    if (this.room?.defense?.remaining) return;
    if (this.pendingFrame && this.room?.phase === "play") {
      this.update(this.pendingFrame);
      this.pendingFrame = null;
    }
    if (!this.frame || this.room?.phase !== "play") return;
    const answering = this.frame.players[this.room.you]?.quiz;
    if (this.room.waiting || !document.getElementById("command").hidden) return;
    if (answering) {
      // The quiz and shield countdown are DOM elements. Slow only the covered canvas.
      this.fps = null;
      this.sampleStart = 0;
      if (t - this.lastPaint < 125) return;
    } else this.sample(t);
    const dt = Math.min(0.05, (t - (this.lastPaint || t)) / 1000);
    this.lastPaint = t;
    const { w, h, you, players } = this.room,
      f = this.frame,
      c = this.ctx,
      W = this.director ? this.canvas.clientWidth : innerWidth,
      H = innerHeight;
    // Keep CSS positions and input coordinates intact on high resolution boards.
    // Reduce the backing canvas only after sustained slow rendering.

    const density = Math.min(
      1,
      Math.sqrt((this.reduced ? 620000 : 2100000) / Math.max(1, W * H)),
    );
    const width = Math.ceil(W * density),
      height = Math.ceil(H * density);
    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
    }
    c.setTransform(density, 0, 0, density, 0, 0);
    const me = f.players[you];
    if (me?.lives && !me.quiz && t - this.received < 900 && (!this.autoFire || document.getElementById("question").hidden))
      this.control(me, t, dt);
    const focus = me?.lives ? this.predicted : f.players[this.follow];
    const scale = focus
      ? this.director
        ? Math.min(1.35, Math.max(0.55, W / 1150, H / 930))
        : Math.min(1.05, Math.max(W / 1780, H / 1430, 0.54))
      : Math.min((W - 12) / w, (H - 160) / h);
    const cam = (n, size, span) =>
      size <= span
        ? size / 2
        : Math.max(span / 2, Math.min(size - span / 2, n));
    this.cost += 0.04 * (dt * 1000 - this.cost);
    const rich = !this.reduced && !this.quiet && this.cost < 32 && !!focus;
    if (!me?.lives || me.quiz || t - this.received > 900) this.dx = this.dy = 0;
    const ease = 1 - Math.exp(-dt * 5);
    const centered = this.quiet || (me && this.room.controls === "mouse");
    this.lookX +=
      ease *
      ((centered ? 0 : this.dx * Math.min(165, (W * 0.12) / scale)) -
        this.lookX);
    this.lookY +=
      ease *
      ((centered ? 0 : this.dy * Math.min(145, (H * 0.1) / scale)) -
        this.lookY);
    let cx = cam((focus?.x ?? w / 2) + this.lookX, w, W / scale);
    let cy = cam(
      (focus?.y ?? h / 2) + this.lookY,
      h,
      Math.max(100, H - 160) / scale,
    );
    if (this.director && focus && this.camera?.scale === scale && !this.quiet) {
      const blend = 1 - Math.exp(-dt * 7);
      cx = this.camera.cx + (cx - this.camera.cx) * blend;
      cy = this.camera.cy + (cy - this.camera.cy) * blend;
    }
    this.camera = { cx, cy, scale };

    this.sx = W / 2 + ((focus?.x || cx) - cx) * scale;
    this.sy = H / 2 + ((focus?.y || cy) - cy) * scale;
    c.clearRect(0, 0, W, H);
    c.save();
    c.translate(W / 2, H / 2);
    c.scale(scale, scale);
    c.translate(-cx, -cy);
    const halfW = W / (2 * scale), halfH = H / (2 * scale);
    const img = (key, x, y, size, angle = 0) => {
      if (
        Math.abs(x - cx) > halfW + size ||
        Math.abs(y - cy) > halfH + size
      )
        return;
      const im = this.assets[key];
      if (!im.width) return;
      if (!angle || this.reduced || this.quiet) {
        c.drawImage(im, x - size / 2, y - size / 2, size, size);
        return;
      }
      c.save();
      c.translate(x, y);
      c.rotate(angle);
      c.drawImage(im, -size / 2, -size / 2, size, size);
      c.restore();
    };
    if (rich) {
      c.fillStyle = "#daefff99";
      for (let j = 0; j < 64; j++) {
        const u = (j * 337 - cx * 0.18 + W * 4) % W,
          v = (j * j * 137 - cy * 0.18 + H * 5) % H;
        c.fillRect(cx + (u - W / 2) / scale, cy + (v - H / 2) / scale, 2, 2);
      }
    }
    c.strokeStyle = "#7c97ec";
    c.lineWidth = 6;
    c.strokeRect(3, 3, w - 6, h - 6);
    c.globalAlpha = 0.25;
    if (!this.reduced) {
      // Skip distant planet rows before computing their orbital motion.
      for (let x = 340; x < w; x += 720) {
        if (Math.abs(x - cx) > halfW + 224) continue;
        for (let y = 330; y < h; y += 650) {
          if (Math.abs(y - cy) > halfH + 212) continue;
          img("planet", x+(this.quiet?0:34*Math.sin(f.time*0.00012+y)), y+(this.quiet?0:22*Math.cos(f.time*0.00015+x)),190,Math.sin(x * y));
        }
      }
    }
    if (!this.quiet && !this.reduced) {
      const clock = f.time + Math.min(110, Math.max(0,t-this.received));
      for (let i=0; i<9; i++) {
        const scout = i%4===0, speed = scout ? 0.097 : 0.016+i*0.002;
        const u = (clock*speed+421*i)%(w+260)-130;
        const v = (i*593+233)%h+Math.sin(clock*0.00037+i)*77;
        c.globalAlpha = scout ? 0.38 : 0.32;
        img(scout?"scout":"asteroid",u,v,scout?65:38+(i*23)%56,scout?0.22*Math.cos(clock*0.00037+i):i+clock*0.00021);
        if (scout) img("scout",u-42,v+19,41);
      }
    }
    c.globalAlpha = 1;
    const arc = (x, y, r, color) => {
      c.strokeStyle = color;
      c.lineWidth = 3;
      c.beginPath();
      c.arc(x, y, r, 0, Math.PI * 2);
      c.stroke();
    };
    const text = (s, x, y, color, size = 17) => {
      // Rasterise each distinct name once. Bound the cache for changing scores.
      const px = Math.max(9, Math.round(size * scale * density));
      const key = px + color + s;
      let tile = this.labels.get(key);
      if (!tile) {
        if (this.labels.size >= 192)
          this.labels.delete(this.labels.keys().next().value);
        tile = document.createElement("canvas");
        const ctx = tile.getContext("2d"),
          font = "bold " + px + "px system-ui";
        ctx.font = font;
        tile.width = Math.ceil(ctx.measureText(s).width) + 12;
        tile.height = px * 2 + 10;
        ctx.font = font;
        ctx.lineWidth = 4;
        ctx.strokeStyle = "#16153f";
        ctx.fillStyle = color;
        ctx.strokeText(s, 6, px + 5);
        ctx.fillText(s, 6, px + 5);
        this.labels.set(key, tile);
      }
      const unit = 1 / (scale * density);
      c.drawImage(
        tile,
        x - (tile.width * unit) / 2,
        y - (tile.height * unit) / 2,
        tile.width * unit,
        tile.height * unit,
      );
    };
    const crateKey = "crate-power";
    for (const b of f.crates) {
      if (
        Math.abs(b.x - cx) > halfW + 55 ||
        Math.abs(b.y - cy) > halfH + 55
      )
        continue;
      img(
        b.kind ? "crate-" + b.kind : crateKey,
        b.x,
        b.y,
        60 + (this.quiet ? 0 : 3 * Math.sin(t * 0.005)),
        rich ? .11*Math.sin(t*.003+b.x) : 0,
      );
      arc(b.x, b.y, 36 + 3 * Math.sin(t * 0.004),
        b.kind === "power" ? "#ff807bdd" : "#ffde7590");
    }
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const { x, y, at, kind } = this.pickups[i];
      const progress = Math.max(0, (t - at) / 540);
      if (progress >= 1) {
        this.pickups.splice(i, 1);
        continue;
      }
      const spin = this.quiet ? 0 : 1 - (1 - progress) ** 2;
      c.globalAlpha = Math.min(1, 2 * (1 - progress));
      img("pickup", x, y, this.quiet ? 110 : 65 + 115 * spin);
      const size = this.quiet
        ? 0
        : 60 * (1 - progress ** 3) + 18 * Math.sin(progress * Math.PI);
      if (size > 1) img(kind ? "crate-" + kind : crateKey, x, y, size, -0.12 + 2 * Math.PI * spin);
      c.globalAlpha = 1;
    }
    const cycle = f.defense && Battle.paint(c, f, t, this.received);
    if (f.defense)
      for (const e of f.defense.enemies) {
        const sprite =
          this.assets["fleet" + (e.id && e.id < 40 ? 5 : f.defense.stage - 1)];
        if (!sprite?.width) continue;
        Arena.positionEnemy(e,t-this.received);
        const x = e.drawX, y = e.drawY;
        const size = e.id && e.id < 40 ? 94 : f.defense.rage ? 348 : 302;
        // Keep the boss fracture queue running offscreen but skip unseen escorts.
        if (Math.abs(x-cx)>halfW+size || Math.abs(y-cy)>halfH+size) {
          if (!e.id && !this.quiet && !this.reduced) this.fx.release(e,f.defense,t,this);
          continue;
        }
        if (e.id >= 30 && e.id < 40 && f.defense.stage === 4) {
          c.fillStyle = "#81eaff";
          c.beginPath();
          c.moveTo(x, y - 52);
          c.lineTo(x + 32, y);
          c.lineTo(x, y + 52);
          c.lineTo(x - 32, y);
          c.closePath();
          c.fill();
          arc(x, y, 50, "#ebffff");
          continue;
        }
        c.globalAlpha = e.flags & 2 ? 0.13 : e.id >= 40 ? 0.55 : 1;
        if (!e.id && f.defense.stage === 5 && f.defense.rage)
          Lantern.eclipse(c, x, y, f, this.quiet || this.reduced);
        if (!e.id && !this.reduced && !this.quiet && this.cost<32 && typeof Adventure !== "undefined")
          Adventure.charge(c,x,y,size,f.defense.stage,cycle);
        this.fx.drawEnemy(
          c,
          e,
          f.defense,
          sprite,
          x,
          y,
          size,
          t,
          this.quiet || this.reduced,
          this, cycle,
        );
        c.globalAlpha = 1;
        if (e.flags & 4) arc(x, y, 158, "#8cbbff");
        if (e.flags & 8) {
          arc(x, y, 27 + 5 * Math.sin(t * 0.009), "#ffec69");
          arc(x, y, 18, "#ffffff");
        }
        if (!e.id) text(e.health + "%", x, y - size * 0.4, "#ffedaa", 25);
      }
    const ageMs = Math.max(0, t - this.received);
    const fraction = Math.min(1, ageMs / 70);
    const lead = Math.min(105, ageMs);
    for (const p of f.players) {
      if (!p.lives || !p.online) continue;
      const mine = p.id === you;
      const x = (p.drawX = mine
        ? focus.x
        : p.fromX + (p.x - p.fromX) * fraction + (p.vx || 0) * lead);
      const y = (p.drawY = mine
        ? focus.y
        : p.fromY + (p.y - p.fromY) * fraction + (p.vy || 0) * lead);
      if (
        Math.abs(x - cx) > halfW + 160 ||
        Math.abs(y - cy) > halfH + 100
      )
        continue;
      const hurt = Math.max(0,(p.splash-ageMs)/600);
      const damaged = p.lives>0 && p.lives<this.room.lives && p.lives<=Math.ceil(this.room.lives/2);
      if (!this.quiet && !this.reduced && (hurt || damaged) && (mine || focus===p || hurt || f.players.length<=12)) {
        const dx=mine?this.dx:(p.vx||0)/0.3, dy=mine?this.dy:(p.vy||0)/0.3;
        for (let i=0;i<6;i++) {
          const u=((t+p.id*73+i*120)%720)/720, smoke=i%2;
          const px=x-48*dx*u+Math.sin(i*7+p.id)*u*25;
          const py=y-48*dy*u-35*u+7;
          c.globalAlpha=(1-u)*(smoke?0.53:0.92);
          c.fillStyle=smoke?"#aeb4da":i===2?"#ff8938":"#fff18d";
          if(smoke){c.beginPath();c.arc(px,py,3+u*9,0,Math.PI*2);c.fill();}
          else c.fillRect(px,py,3,5);
        }
        c.globalAlpha=1;
      }
      if (mine && rich && (this.dx || this.dy)) {
        c.strokeStyle = p.boost ? "#ffdd76" : "#67ffdf";
        c.lineWidth = 4;
        c.beginPath();
        c.moveTo(x, y);
        c.lineTo(x - this.dx * 64, y - this.dy * 64);
        c.stroke();
      }
      if (mine || p.boost || (this.director && p === focus))
        img(
          p.boost ? "boost" : "glow",
          x,
          y,
          rich ? 105 + 5 * Math.sin(t * 0.005) : 105,
        );
      if ((p.shield && !p.powerShield) || p.quiz) arc(x, y, 34, p.quiz ? "#ffea80" : "#8cf1ff");
      if (!p.quiz && (p.boost || p.powerShield)) {
        let r = focus ? 32 : this.director ? Math.min(72, Math.max(42, 14 / scale)) : 42;
        if (p.powerMs) {
          this.countdown(c, x, y, r, p.powerMs, ageMs, "#ff8279");
          r += 8;
        }
        if (p.speedMs) {
          this.countdown(c, x, y, r, p.speedMs, ageMs, "#ffd052");
          r += 8;
        }
        if (p.powerShield) this.countdown(c, x, y, r, p.shield, ageMs, "#53efff");
      } else if (mine || (this.director && p === focus)) {
        c.setLineDash([8, 5]);
        arc(x, y, 29, p.boost ? "#ffd351" : "#68ffce");
        c.setLineDash([]);
      }
      const bank = (mine ? .19*this.dx : 0)+0.07 * Math.sin(t * 0.004 + p.id)+hurt*0.48*Math.sin(t*0.043);
      if (rich && (mine || p===focus) && typeof Adventure !== "undefined")
        Adventure.trail(c,x,y,48,bank,t,p.boost,hurt);
      img(
        "pilot" + (p.id % 6),
        x,
        y,
        focus
          ? 48
          : this.director
            ? Math.min(128, Math.max(72, 24 / scale))
            : 72,
        bank,
      );
      if (p.splash > ageMs) {
        const progress = 1 - (p.splash - ageMs) / 600;
        const size = Math.max(80, Math.min(200, 48 / scale));
        c.globalAlpha = this.quiet ? 0.85 : Math.min(1, (1 - progress) * 2.5);
        img(
          "splat",
          x,
          y,
          size * (this.quiet ? 1 : 0.7 + 0.55 * Math.sin(progress * Math.PI)),
          this.quiet ? 0 : progress * 0.42,
        );
        c.globalAlpha = 1;
      }
      // Keep the pilot's own marker legible when the fleet bunches up.
      if (me?.lives && !mine) {
        const distance2 = ((x - focus.x) ** 2 + (y - focus.y) ** 2) * scale ** 2;
        if (distance2 < 100 ** 2 || distance2 > 380 ** 2) continue;
      }
      const name = players[p.id]?.name || "";
      text(
        (p.quiz ? "?  " : "") +
          (mine ? "▼ YOU" : name.length > 16 ? name.slice(-16) : name),
        x,
        y - (focus ? (p.powerShield||p.boost?64:40) : this.director ? Math.max(64, 19 / scale) : 64),
        mine ? "#8dffdc" : "#fff",
        focus
          ? Math.max(17, 13 / scale)
          : this.director
            ? Math.min(110, 13 / scale)
            : Math.min(32, 11 / scale),
      );
      if (this.director && focus)
        text(
          p.score + " pts   " + (p.lives < 0 ? "∞" : "♥".repeat(p.lives)),
          x,
          y + 57,
          "#ffdb99",
          Math.max(15, 12 / scale),
        );
    }
    // Retain IDs past visual expiry so a late snapshot cannot resurrect a throw.
    // Ghosts are appended in throw order. Avoid allocating a new array on
    // every animation frame while holding fire.
    let expired = 0;
    while (expired < this.ghosts.length && t - this.ghosts[expired].at >= 3000) expired++;
    if (expired) this.ghosts.splice(0, expired);
    const trails = !this.reduced && f.shots.length <= (focus ? 120 : 60);
    const frameAge = Math.min(110, t - this.received);
    const spinPhase = (t*.007) % (2*Math.PI);
    const trailBudget = f.shots.length > 75 ? 3 : f.shots.length > 40 ? 2 : 1;
    for (let i = 0; i < f.shots.length + this.ghosts.length; i++) {
      const b =
        i < f.shots.length ? f.shots[i] : this.ghosts[i - f.shots.length];
      if (b.local || (b.at != null && t - b.at >= 1500)) continue;
      const age = b.at != null ? t - b.at : frameAge;
      const dx = (b.dx ??= Math.cos(b.angle)),
        dy = (b.dy ??= Math.sin(b.angle));
      const travel = age * (b.owner === 255 ? 0.32 : 0.66);
      const x = b.x + dx * travel,
        y = b.y + dy * travel;
      if (
        x < 0 ||
        y < 0 ||
        x > w ||
        y > h ||
        Math.abs(x - cx) > halfW + 50 ||
        Math.abs(y - cy) > halfH + 50
      )
        continue;
      if (b.owner === 255) {
        c.drawImage(this.assets.bolt,x-15,y-15,30,30);
        continue;
      }
      if (b.owner === you || (trails && b.owner % trailBudget === 0)) {
        c.strokeStyle = b.owner === you ? "#71ffe9bb" : "#ff947665";
        c.lineWidth = 4;
        c.beginPath();
        c.moveTo(x, y);
        c.lineTo(x - 24 * dx, y - 24 * dy);
        c.stroke();
      }
      const sheet = rich && trails && (b.super ? this.assets.spinGold : this.assets.spin);
      const size = b.super ? 56 : 26;
      if (sheet) {
        const n = (24 + Math.round((b.angle+spinPhase)*12/Math.PI)) % 24;
        const cell = sheet.width/6;
        c.drawImage(sheet,(n%6)*cell,Math.floor(n/6)*cell,cell,cell,
          x-size/2,y-size/2,size,size);
      } else img(b.super && this.assets.gold ? "gold" : "tomato",x,y,size);
    }
    this.fx.paint(c, f, t, this);
    // Bursts are appended chronologically. Don't rebuild an array or
    // rasterise scores for distant players on every frame.
    let first = 0;
    while (first < this.bursts.length && t - this.bursts[first].at >= 700) first++;
    if (first) this.bursts.splice(0, first);
    for (const b of this.bursts) {
      const y = b.y - 85 - (t - b.at) / 14;
      if (Math.abs(b.x - cx) <= halfW + 140 && Math.abs(y - cy) <= halfH + 60)
        text(b.text, b.x, y, "#ffee75", 30);
    }
    c.restore();
    if (focus) {
      // Single edge marker for the closest offscreen pilot within throwing range.
      let nearest = 1040**2,
        bearing = null;
      for (const q of f.defense?.enemies || f.players) {
        if (f.defense) {
          if (q.id) continue;
          nearest = Infinity;
        } else if (
          !q.online ||
          !q.lives ||
          q.quiz ||
          q.id === you ||
          q === focus
        )
          continue;
        const x = (q.x - cx) * scale,
          y = (q.y - cy) * scale;
        if (Math.abs(x) < W / 2 && Math.abs(y) < H / 2) continue;
        const distance = (q.x - focus.x)**2 + (q.y - focus.y)**2;
        if (distance < nearest) {
          nearest = distance;
          bearing = { x, y };
        }
      }
      if (bearing) {
        const { x, y } = bearing;
        const factor = Math.min(
          (W / 2 - 20) / Math.abs(x),
          Math.max(20, H / 2 - 95) / Math.abs(y),
        );
        c.save();
        c.translate(W / 2 + x * factor, H / 2 + y * factor);
        c.rotate(Math.atan2(y, x));
        c.fillStyle = "#ffb877";
        c.beginPath();
        c.moveTo(10, 0);
        c.lineTo(-7, -7);
        c.lineTo(-3, 0);
        c.lineTo(-7, 7);
        c.fill();
        c.restore();
      }
      const compact = this.touchMode && H < 500;
      const unit = Math.min(compact ? 78 : 160, W * 0.23) / w;
      c.save();
      c.translate(W - w * unit - 12, compact ? 55 : f.defense && W < 800 ? 152 : 83);
      c.fillStyle = "#080e29bc";
      c.fillRect(0, 0, w * unit, h * unit);
      c.lineWidth = 1;
      c.strokeStyle = "#828de0";
      c.strokeRect(0, 0, w * unit, h * unit);
      c.strokeStyle = "#80ffe6";
      const l = Math.max(0, cx - W / 2 / scale),
        top = Math.max(0, cy - H / 2 / scale);
      c.strokeRect(
        l * unit,
        top * unit,
        (Math.min(w, cx + W / 2 / scale) - l) * unit,
        (Math.min(h, cy + H / 2 / scale) - top) * unit,
      );
      for (const e of f.defense?.enemies || []) {
        c.fillStyle = e.id ? "#ca8bff" : "#ff5789";
        const r = e.id ? 2 : 6;
        c.fillRect(e.x * unit - r, e.y * unit - r, r * 2, r * 2);
      }
      for (let i=0;i<f.crates.length+f.players.length;i++) {
        const q=i<f.crates.length ? f.crates[i] : f.players[i-f.crates.length];
        if (q.id != null && (!q.lives || !q.online)) continue;
        c.fillStyle =
          q.id == null ? (q.kind==="shield"?"#6beeff":q.kind==="repair"?"#ff7290":q.kind==="power"?"#ff8279":"#ffcc56") : q.id === you ? "#65ffcc" : "#f5eeff";
        const r = q.id === you ? 4 : 2;
        if (q.id === you && (this.dx || this.dy)) {
          c.save();
          c.translate(q.x * unit, q.y * unit);
          c.rotate(Math.atan2(this.dy, this.dx));
          c.beginPath();
          c.moveTo(7, 0);
          c.lineTo(-4, 4);
          c.lineTo(-4, -4);
          c.fill();
          c.restore();
        } else c.fillRect(q.x * unit - r, q.y * unit - r, 2 * r, 2 * r);
      }
      c.restore();
    }
  }
}
window.Arena = Arena;
