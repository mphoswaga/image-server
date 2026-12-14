class Arena {
  constructor(send) {
    this.send = send;
    this.canvas = document.querySelector("canvas");
    this.ctx = this.canvas.getContext("2d");
    this.assets = {};
    this.quiet = matchMedia("(prefers-reduced-motion: reduce)").matches;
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
      "crate",
      "planet",
      ...Array.from({ length: 6 }, (_, i) => "pilot" + i),
    ]) {
      const im = (this.assets[key] = new Image());
      im.onload = () => {
        const sprite = document.createElement("canvas");
        sprite.width = sprite.height =
          key === "tomato" ? 64 : key === "planet" ? 228 : 132;
        sprite
          .getContext("2d")
          .drawImage(im, 0, 0, sprite.width, sprite.height);
        this.assets[key] = sprite;
      };
      im.src = key + ".svg";
    }
    this.reset();
    this.bind();
    requestAnimationFrame((t) => this.paint(t));
  }
  reset() {
    this.camera = null;
    this.frame = null;
    this.predicted = null;
    this.lookX = this.lookY = this.dx = this.dy = 0;
    this.cost = 16;
    this.ghosts = [];
    this.bursts = [];
    this.lastInput = "";
    this.lastSend = 0;
    this.fireAt = 0;
    this.release();
  }
  release() {
    this.keys = new Set();
    this.stick = null;
    this.hold = false;
    this.mouseDown = false;
    this.tap = false;
  }
  bind() {
    const surface = this.canvas,
      pad = document.querySelector("#pad"),
      fire = document.querySelector("#throw");
    const active = () =>
      this.room?.phase === "play" &&
      this.room.you >= 0 &&
      !this.frame?.players[this.room.you]?.quiz;
    addEventListener("keydown", (e) => {
      if (!active() || e.target.closest("#question")) return;
      if (e.code.startsWith("Arrow") || e.code === "Space") e.preventDefault();
      this.keys.add(e.code);
    });
    addEventListener("keyup", (e) => this.keys.delete(e.code));
    addEventListener("blur", () => this.release());
    document.addEventListener("visibilitychange", () => this.release());
    const aim = (e) => {
      this.cursor = { x: e.clientX, y: e.clientY };
    };
    surface.onpointermove = (e) => {
      if (e.pointerType === "mouse" || this.mouseDown) aim(e);
    };
    surface.onpointerdown = (e) => {
      surface.setPointerCapture(e.pointerId);
      if (e.pointerType !== "mouse" && e.clientX < innerWidth * 0.5)
        this.stick = {
          id: e.pointerId,
          x: e.clientX,
          y: e.clientY,
          dx: 0,
          dy: 0,
        };
      else {
        aim(e);
        this.mouseDown = true;
        this.tap = true;
      }
    };
    pad.onpointerdown = (e) => {
      pad.setPointerCapture(e.pointerId);
      const r = pad.getBoundingClientRect();
      this.stick = {
        id: e.pointerId,
        x: r.left + r.width / 2,
        y: r.top + r.height / 2,
      };
      drag(e);
    };
    const drag = (e) => {
      if (this.stick?.id === e.pointerId) {
        this.stick.dx = (e.clientX - this.stick.x) / 36;
        this.stick.dy = (e.clientY - this.stick.y) / 36;
      }
    };
    addEventListener("pointermove", drag);
    fire.onpointerdown = (e) => {
      fire.setPointerCapture(e.pointerId);
      this.hold = true;
    };
    for (const event of ["pointerup", "pointercancel"])
      addEventListener(event, (e) => {
        if (e.pointerId === this.stick?.id) this.stick = null;
        else {
          this.mouseDown = false;
          this.hold = false;
        }
      });
  }
  update(buffer) {
    const f = TagWire.unpack(buffer),
      old = this.frame,
      me = f.players[this.room.you];
    this.received = performance.now();
    this.director?.update(f, old);
    f.players.forEach((p, j) => {
      const last = old?.players[j];
      p.from = last ? { x: last.drawX ?? last.x, y: last.drawY ?? last.y } : p;
      if (last && p.score > last.score)
        this.bursts.push({
          x: p.x,
          y: p.y,
          text: "+" + (p.score - last.score),
          at: this.received,
        });
      if (last && p.lives < last.lives)
        this.bursts.push({ x: p.x, y: p.y, text: "Splat!", at: this.received });
    });
    if (me) {
      if (!this.predicted || me.quiz || !me.lives)
        this.predicted = { x: me.x, y: me.y };
      const ack = f.shots.some((b) => b.owner === me.id && b.ttl >= 1400);
      if (ack) this.ghosts = [];
      const watch = !me.lives;
      document.querySelector("#touch").hidden = watch;
      document.querySelector("#hint").hidden =
        watch || !document.querySelector("#admin").hidden;
      document.querySelector("#points").textContent = me.score + " pts";
      const id = document.querySelector("#identity");
      const label = watch
        ? "Spectating"
        : me.lives < 0
          ? "∞ Lives"
          : "♥".repeat(me.lives);
      if (id.dataset.label !== label) {
        id.dataset.label = label;
        const hearts = document.createElement("span");
        hearts.textContent = label;
        const name = document.createElement("b");
        name.textContent = this.room.players[me.id].name;
        id.replaceChildren(name, hearts);
      }
      const power = document.querySelector("#power");
      power.hidden = !me.boost || watch;
      if (!power.hidden)
        power.textContent =
          "⚡ Triple tomatoes · " + Math.ceil(me.boost / 1000) + "s";
    }
    const sec = Math.ceil(f.left / 1000);
    document.querySelector("#timer").textContent =
      Math.floor(sec / 60) + ":" + String(sec % 60).padStart(2, "0");
    document.querySelector("#shield").textContent =
      "Shield on · " +
      Math.ceil(Math.max(0, (this.until || 0) - f.time) / 1000) +
      "s";
    this.frame = f;
  }
  control(p, t, dt) {
    const key = (a, b) => +(this.keys.has(a) || this.keys.has(b));
    let x =
      this.stick?.dx ?? key("ArrowRight", "KeyD") - key("ArrowLeft", "KeyA");
    let y = this.stick?.dy ?? key("ArrowDown", "KeyS") - key("ArrowUp", "KeyW");
    const mag = Math.max(1, Math.hypot(x, y));
    x = Math.round((x / mag) * 100) / 100;
    y = Math.round((y / mag) * 100) / 100;
    this.dx = x;
    this.dy = y;
    const auto = this.hold || this.keys.has("Space");
    let angle = this.cursor
      ? Math.atan2(this.cursor.y - this.sy, this.cursor.x - this.sx)
      : 0;
    if (auto) {
      let best = Infinity;
      for (const q of this.frame.players) {
        if (q.id === p.id || !q.lives || !q.online || q.quiz || q.shield)
          continue;
        const d = Math.hypot(q.x - p.x, q.y - p.y);
        if (d < best) {
          best = d;
          angle = Math.atan2(q.y - p.y, q.x - p.x);
        }
      }
    }
    const fire = !!(auto || this.mouseDown || this.tap);
    const sig = [x, y, fire, fire ? Math.round(angle * 50) : 0].join("/");
    if (
      (sig !== this.lastInput && t - this.lastSend >= 48) ||
      ((x || y || fire) && t - this.lastSend >= 150)
    ) {
      this.send({ type: "move", x, y, angle, fire });
      this.tap = false;
      this.lastInput = sig;
      this.lastSend = t;
    }
    const me = this.predicted;
    Tomato.move(me, x, y, dt, this.room.w, this.room.h);
    // Reconcile gently against the most recent authoritative position.
    const lead =
      Math.min(0.16, (t - this.received) / 1000 + 0.06) * Tomato.speed;
    const weight = Math.min(1, dt * 8);
    me.x += (p.x + x * lead - me.x) * weight;
    me.y += (p.y + y * lead - me.y) * weight;
    Tomato.move(me, 0, 0, 0, this.room.w, this.room.h);
    if (fire && t >= this.fireAt) {
      this.fireAt = t + (p.boost ? 250 : 500);
      this.ghosts.push(
        ...Tomato.volley(me, angle, p.boost).map((b) => ({
          ...b,
          angle: Math.atan2(b.vy, b.vx),
          at: t,
        })),
      );
    }
  }
  paint(t) {
    requestAnimationFrame((n) => this.paint(n));
    if (!this.frame || this.room?.phase !== "play") return;
    const dt = Math.min(0.05, (t - (this.lastPaint || t)) / 1000);
    this.lastPaint = t;
    const { w, h, you, players } = this.room,
      f = this.frame,
      c = this.ctx,
      W = this.director ? this.canvas.clientWidth : innerWidth,
      H = innerHeight;
    if (this.canvas.width !== W || this.canvas.height !== H) {
      this.canvas.width = W;
      this.canvas.height = H;
    }
    const me = f.players[you];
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
    const rich = !this.quiet && this.cost < 32 && !!focus;
    if (!me?.lives || me.quiz || t - this.received > 500) this.dx = this.dy = 0;
    const ease = 1 - Math.exp(-dt * 5);
    this.lookX +=
      ease *
      ((this.quiet ? 0 : this.dx * Math.min(165, (W * 0.12) / scale)) -
        this.lookX);
    this.lookY +=
      ease *
      ((this.quiet ? 0 : this.dy * Math.min(145, (H * 0.1) / scale)) -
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
    if (me?.lives && !me.quiz && t - this.received < 500)
      this.control(me, t, dt);
    c.clearRect(0, 0, W, H);
    c.save();
    c.translate(W / 2, H / 2);
    c.scale(scale, scale);
    c.translate(-cx, -cy);
    const img = (key, x, y, size, angle = 0) => {
      if (
        Math.abs(x - cx) > W / scale / 2 + size ||
        Math.abs(y - cy) > H / scale / 2 + size
      )
        return;
      const im = this.assets[key];
      if (!im.width) return;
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
    for (let x = 340; x < w; x += 720)
      for (let y = 330; y < h; y += 650)
        img("planet", x, y, 190, Math.sin(x * y));
    c.globalAlpha = 1;
    const arc = (x, y, r, color) => {
      c.strokeStyle = color;
      c.lineWidth = 3;
      c.beginPath();
      c.arc(x, y, r, 0, Math.PI * 2);
      c.stroke();
    };
    const text = (s, x, y, color, size = 17) => {
      c.font = "bold " + size + "px system-ui";
      c.lineWidth = 5;
      c.strokeStyle = "#16153f";
      c.textAlign = "center";
      c.strokeText(s, x, y);
      c.fillStyle = color;
      c.fillText(s, x, y);
    };
    for (const b of f.crates) {
      img("crate", b.x, b.y, 70 + 4 * Math.sin(t * 0.005), -0.12);
      arc(b.x, b.y, 48 + 4 * Math.sin(t * 0.004), "#ffde7590");
    }
    const fraction = Math.min(1, (t - this.received) / 100);
    for (const p of f.players) {
      if (!p.lives || !p.online) continue;
      const mine = p.id === you;
      const x = (p.drawX = mine
        ? focus.x
        : p.from.x + (p.x - p.from.x) * fraction);
      const y = (p.drawY = mine
        ? focus.y
        : p.from.y + (p.y - p.from.y) * fraction);
      if (
        Math.abs(x - cx) > W / scale / 2 + 160 ||
        Math.abs(y - cy) > H / scale / 2 + 100
      )
        continue;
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
          rich ? 142 + 7 * Math.sin(t * 0.005) : 142,
        );
      if (p.shield || p.quiz) arc(x, y, 46, p.quiz ? "#ffea80" : "#8cf1ff");
      if (mine || p.boost || (this.director && p === focus)) {
        c.setLineDash([8, 5]);
        arc(x, y, 39, p.boost ? "#ffd351" : "#68ffce");
        c.setLineDash([]);
      }
      img(
        "pilot" + (p.id % 6),
        x,
        y,
        focus
          ? 70
          : this.director
            ? Math.min(170, Math.max(94, 32 / scale))
            : 94,
        0.07 * Math.sin(t * 0.004 + p.id),
      );
      const name = players[p.id]?.name || "";
      text(
        (p.quiz ? "?  " : "") +
          (mine ? "▼ YOU" : name.length > 16 ? name.slice(-16) : name),
        x,
        y - (focus ? 54 : this.director ? Math.max(64, 19 / scale) : 64),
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
    this.ghosts = this.ghosts.filter((b) => t - b.at < 185);
    for (const b of [...f.shots, ...this.ghosts]) {
      const age = b.at != null ? t - b.at : Math.min(110, t - this.received);
      const x = b.x + Math.cos(b.angle) * age * 0.66,
        y = b.y + Math.sin(b.angle) * age * 0.66;
      c.strokeStyle = "#ff9476a0";
      c.lineWidth = 7;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x - 38 * Math.cos(b.angle), y - 38 * Math.sin(b.angle));
      c.stroke();
      img("tomato", x, y, 36, b.angle + t * 0.007);
    }
    this.bursts = this.bursts.filter((b) => t - b.at < 700);
    for (const b of this.bursts)
      text(b.text, b.x, b.y - 85 - (t - b.at) / 14, "#ffee75", 30);
    c.restore();
    if (focus) {
      // Single edge marker for the closest offscreen pilot within throwing range.
      let nearest = 1040,
        bearing = null;
      for (const q of f.players) {
        if (!q.online || !q.lives || q.quiz || q.id === you || q === focus)
          continue;
        const x = (q.x - cx) * scale,
          y = (q.y - cy) * scale;
        if (Math.abs(x) < W / 2 && Math.abs(y) < H / 2) continue;
        const distance = Math.hypot(q.x - focus.x, q.y - focus.y);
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
      const unit = Math.min(160, W * 0.23) / w;
      c.save();
      c.translate(W - w * unit - 12, 83);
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
      for (const q of [...f.crates, ...f.players]) {
        if (q.id != null && (!q.lives || !q.online)) continue;
        c.fillStyle =
          q.id == null ? "#ffcc56" : q.id === you ? "#65ffcc" : "#f5eeff";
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
