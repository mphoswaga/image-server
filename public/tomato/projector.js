// Presentation state is local to one teacher screen. The match keeps its own clock.
class Projector {
  constructor(arena) {
    this.arena = arena;
    const wake = () => this.wake();
    for (const e of ["pointerdown", "pointermove", "keydown", "focusin"])
      document.addEventListener(e, wake);
    $("devices").onclick = () => {
      $("health").showModal();
      this.devices(this.readings || []);
    };
    $("present").onclick = () => this.toggle();
    $("leave").onclick = () => this.toggle();
    document.addEventListener("fullscreenchange", () =>
      this.display(!!document.fullscreenElement),
    );
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && this.presenting && !document.fullscreenElement)
        this.display(false);
    });
    $("follow").onchange = () => {
      this.mode = Number($("follow").value);
      this.next = 0;
      this.wake();
    };
  }
  devices(rows) {
    const room = this.arena.room;
    if (room?.you !== -1) return;
    this.readings = rows;
    const entries = rows.map((r) => {
      const state = !r.online
        ? "Disconnected"
        : r.stale
          ? "No signal"
          : r.finished
            ? "Finished"
            : r.hidden
              ? "Tab hidden"
              : room.phase === "paused"
                ? "Paused"
                : r.answering
                  ? "Answering"
                  : "";
      const fps = state ? null : r.fps;
      const problems = [];
      if (fps != null && fps < 30) problems.push("Low FPS");
      if (r.ms >= 250)
        problems.push(
          r.typical != null && r.typical < 250 ? "Delay spike" : "High delay",
        );
      else if (r.typical >= 250) problems.push("Usually high");
      const warn = !r.online || r.stale || problems.length > 0;
      const status =
        [state, ...problems].filter(Boolean).join(" · ") ||
        (fps == null ? "Checking…" : "Smooth");
      return {
        ...r,
        fps,
        status: status + (r.online && r.reduced ? " · Lite" : ""),
        warn,
      };
    });
    const count = entries.filter((e) => e.warn).length;
    const measured = entries.filter(
      (e) => e.ms != null && !e.hidden && !e.finished,
    );
    const high = measured.filter((e) => e.ms >= 250).length;
    $("devices").textContent = count ? "Devices · " + count : "Devices";
    $("devices").classList.toggle("warning", count > 0);
    if ($("health").open === false) return;
    $("healthSummary").textContent = entries.length
      ? entries.length +
        " pilots" +
        (room.squads ? " across " + room.squads.length + " squads" : "") +
        " · " +
        count +
        " flagged" +
        (measured.length
          ? " · " + high + "/" + measured.length + " at 250 ms or more"
          : "")
      : "Checking class devices…";
    const ms = (n) => (n == null ? "—" : n + " ms");
    $("deviceRows").replaceChildren(
      ...entries
        .sort(
          (a, b) =>
            Number(b.warn) - Number(a.warn) || (b.ms ?? 0) - (a.ms ?? 0),
        )
        .map((e) => {
          const row = document.createElement("tr");
          if (e.warn) row.className = "warning";
          const name = el("td", e.name);
          if (e.squad) name.append(el("small", e.squad));
          row.append(
            name,
            ...[e.fps ?? "—", ms(e.ms), ms(e.typical), e.status].map((text) =>
              el("td", String(text)),
            ),
          );
          return row;
        }),
    );
  }
  wake() {
    if (!this.presenting || this.arena.room?.you !== -1) return;
    $("game").classList.remove("idle");
    clearTimeout(this.hide);
    if (this.arena.room?.phase === "play")
      this.hide = setTimeout(() => $("game").classList.add("idle"), 3600);
  }
  async toggle() {
    if (document.fullscreenElement) return document.exitFullscreen();
    if (this.presenting) return this.display(false);
    this.unlock();
    this.mode = -2;
    this.next = 0;
    $("follow").value = "-2";
    this.display(true);
    try {
      await document.documentElement.requestFullscreen();
    } catch {
      this.log("Window view · Full screen unavailable");
    }
  }
  display(on) {
    this.presenting = on;
    $("present").textContent = on ? "Exit presentation" : "⛶ Present to class";
    $("leave").hidden = !on;
    $("game").classList.remove("idle");
    clearTimeout(this.hide);
    if (on) this.wake();
  }
  unlock() {
    try {
      this.audio ??= new AudioContext();
      this.audio.resume().catch(() => {});
    } catch {}
  }
  setup(m, fresh) {
    if (fresh) {
      this.mode = this.presenting ? -2 : -1;
      this.next = 0;
      this.priority = null;
      this.previousLeader = null;
      this.key = null;
      $("events").replaceChildren();
      $("leaders").replaceChildren();
    }
    this.names = m.players.map((p) => p.name);
    $("follow").replaceChildren(
      new Option("Cinematic Auto", "-2"),
      new Option("Galaxy View", "-1"),
      ...m.players.map((p, i) => new Option(p.name, i)),
    );
    $("follow").value = String(this.mode);
    this.wake();
  }
  log(text) {
    const list = $("events");
    list.prepend(el("div", text));
    while (list.childElementCount > 3) list.lastChild.remove();
  }
  tag({ from, to, streak }) {
    this.priority = from;
    this.log(
      "🍅 " +
        this.names[from] +
        " tagged " +
        this.names[to] +
        (streak >= 3 ? " · " + streak + " in a row!" : ""),
    );
  }
  update(f, old) {
    const live = f.players.filter((p) => p.online && p.lives);
    // Movement-only snapshots cannot change the leaderboard.
    if (!this.key || !old || f.players.length !== old.players.length ||
        f.players.some((p, i) => p.score !== old.players[i].score ||
          p.lives !== old.players[i].lives || p.online !== old.players[i].online))
      this.updateLeaders(f, old);
    if (old?.left > 30000 && f.left <= 30000) this.log("Final 30 seconds!");
    for (const p of live) {
      const last = old?.players[p.id];
      if (!last || !p.boost) continue;
      const speed = p.fireSpeed > (last.fireSpeed || 0);
      if (speed || p.firePower > (last.firePower || 0)) {
        this.priority = p.id;
        const reward = Arena.levelName(speed, speed ? p.fireSpeed : p.firePower);
        this.log("⚡ " + this.names[p.id] + " activated " + reward + "!");
      }
    }
    this.updateCamera(f, live);
  }
  updateLeaders(f, old) {
    const top = f.players
      .slice()
      .sort((a, b) => b.score - a.score)
      .slice(0, 5);
    const key = top
      .map((p) => [p.id, p.score, p.lives, p.online].join("/"))
      .join("|");
    if (key !== this.key) {
      this.key = key;
      $("leaders").replaceChildren(
        ...top.map((p) => {
          const row = el("li", 1 + top.findIndex((q) => q.score === p.score));
          const name = el("span", this.names[p.id]);
          name.append(
            el(
              "i",
              !p.lives
                ? "Out"
                : !p.online
                  ? "Away"
                  : p.lives < 0
                    ? "∞"
                    : "♥".repeat(p.lives),
            ),
          );
          row.append(pilot(p.id), name, el("b", p.score));
          return row;
        }),
      );
      const leader = top[0]?.score > top[1]?.score ? top[0].id : null;
      if (leader !== null && leader !== this.previousLeader && old)
        this.log("★ " + this.names[leader] + " takes the lead");
      this.previousLeader = leader;
    }
  }
  updateCamera(f, live) {
    const available = (i) => f.players[i]?.online && f.players[i].lives;
    const current = this.arena.follow;
    if (this.mode === -2) {
      if (f.time >= this.next || !available(current)) {
        // Choose a nearby pair at most once per cut. Keep the shot steady between cuts.
        let target = available(this.priority) ? this.priority : null;
        if (target == null) {
          let best = Infinity;
          for (const a of live)
            for (const b of live) {
              if (a === b || a.quiz || b.quiz) continue;
              const cost =
                (a.x - b.x) ** 2 +
                (a.y - b.y) ** 2 +
                (a.id === current ? 250000 : 0);
              if (cost < best) {
                best = cost;
                target = a.id;
              }
            }
        }
        this.arena.follow = target ?? live[0]?.id ?? -1;
        this.next = f.time + 5500;
        this.priority = null;
      }
    } else this.arena.follow = available(this.mode) ? this.mode : -1;
    const id = this.arena.follow;
    const label =
      this.mode === -2
        ? "Cinematic Auto"
        : this.mode === -1
          ? "Galaxy View"
          : id < 0
            ? "Pilot unavailable"
            : this.names[id];
    if ($("identity").textContent !== label) $("identity").textContent = label;
    const answering = live.filter((p) => p.quiz).length;
    const count = answering
      ? answering + " answering"
      : live.length + " flying";
    if ($("points").textContent !== count) $("points").textContent = count;
  }
  celebrate(ranked) {
    const awards = $("awards");
    awards.replaceChildren();
    awards.hidden = false;
    const add = (label, value, format) => {
      const best = Math.max(0, ...ranked.map(value));
      if (best > 0)
        awards.append(
          el(
            "p",
            label +
              " · " +
              ranked
                .filter((p) => value(p) === best)
                .map((p) => p.name)
                .join(", ") +
              " · " +
              format(best),
          ),
        );
    };
    if (!this.arena.room?.defense)
      add(
        "Tag accuracy",
        (p) => (p.thrown ? p.score / (10 * p.thrown) : 0),
        (v) => Math.round(v * 100) + "%",
      );
    add("Most correct answers", (p) => p.correct, String);
    const ctx = this.audio;
    if (ctx?.state !== "running" || !ranked[0]?.score) return;
    const start = ctx.currentTime;
    for (const [at, hz] of [
      [0, 392],
      [0.8, 523],
      [1.3, 587],
      [1.6, 659],
      [1.85, 784],
      [2.1, 1046],
      [2.1, 523],
      [2.1, 659],
    ]) {
      const osc = ctx.createOscillator(),
        volume = ctx.createGain();
      osc.frequency.value = hz;
      osc.type = "triangle";
      osc.connect(volume).connect(ctx.destination);
      volume.gain.setValueAtTime(0, start + at);
      volume.gain.linearRampToValueAtTime(0.085, start + at + 0.03);
      volume.gain.exponentialRampToValueAtTime(0.0001, start + at + 1.4);
      osc.start(start + at);
      osc.stop(start + at + 1.45);
    }
  }
}
