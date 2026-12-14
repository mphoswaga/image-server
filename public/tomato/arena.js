class Arena {
  constructor(send) {
    this.send = send;
    this.canvas = document.querySelector("canvas");
    this.ctx = this.canvas.getContext("2d");
    this.assets = {};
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
    this.frame = null;
    this.predicted = null;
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
      W = innerWidth,
      H = innerHeight;
    if (this.canvas.width !== W || this.canvas.height !== H) {
      this.canvas.width = W;
      this.canvas.height = H;
    }
    const me = f.players[you];
    const focus = me?.lives ? this.predicted : f.players[this.follow];
    const scale = focus
      ? Math.min(1.15, Math.max(W / 1480, H / 1150, 0.53))
      : Math.min((W - 12) / w, (H - 160) / h);
    const cam = (n, size, span) =>
      size <= span
        ? size / 2
        : Math.max(span / 2, Math.min(size - span / 2, n));
    const cx = cam(focus?.x || w / 2, w, W / scale),
      cy = cam(focus?.y || h / 2, h, (H - 160) / scale);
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
      if (p.shield || p.quiz) arc(x, y, 61, p.quiz ? "#ffea80" : "#8cf1ff");
      if (mine || p.boost) {
        c.setLineDash([8, 5]);
        arc(x, y, 55, p.boost ? "#ffd351" : "#68ffce");
        c.setLineDash([]);
      }
      img("pilot" + (p.id % 6), x, y, 100, 0.07 * Math.sin(t * 0.004 + p.id));
      const name = players[p.id]?.name || "";
      text(
        (p.quiz ? "?  " : "") +
          (mine ? "▼ YOU" : name.length > 16 ? name.slice(-16) : name),
        x,
        y - 65,
        mine ? "#8dffdc" : "#fff",
        focus ? 18 : Math.min(32, 11 / scale),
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
      const unit = Math.min(160, W * 0.23) / w;
      c.save();
      c.translate(W - w * unit - 12, 83);
      c.fillStyle = "#080e29bc";
      c.fillRect(0, 0, w * unit, h * unit);
      c.lineWidth = 1;
      c.strokeStyle = "#828de0";
      c.strokeRect(0, 0, w * unit, h * unit);
      for (const q of [...f.crates, ...f.players]) {
        if (q.id != null && (!q.lives || !q.online)) continue;
        c.fillStyle =
          q.id == null ? "#ffcc56" : q.id === you ? "#65ffcc" : "#f5eeff";
        const r = q.id === you ? 4 : 2;
        c.fillRect(q.x * unit - r, q.y * unit - r, 2 * r, 2 * r);
      }
      c.restore();
    }
  }
}
window.Arena = Arena;
