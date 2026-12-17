// Same fixed-step rules for a local practice match and an authoritative class room.
(function (root) {
  const fleet =
    typeof module === "object" ? require("./defense") : root.FleetRules;
  const stepMs = 50,
    speed = 300,
    radius = 17,
    shotSpeed = 660,
    maxPilots = 48,
    reloadMs = 400;
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const distanceSquared = (a, b) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
  function move(p, x, y, dt, w, h) {
    const k = (speed * dt) / Math.max(1, Math.hypot(x, y));
    p.x = clamp(p.x + x * k, 45, w - 45);
    p.y = clamp(p.y + y * k, 45, h - 45);
  }
  const weaponMs = 10000, maxLevel = 3;
  // These intervals are whole server ticks. Prediction and simulation use the
  // same firing pattern and fit the four IDs reserved by each input sequence.
  const intervals = [reloadMs, 300, 250, 200];
  const cooldown = (level = 0) => intervals[level];
  const patterns = [
    [[0, 0]],
    [[0, -13], [0, 13]],
    // Tight spread keeps all three regular shots on a centred, distant boss.
    [[0, 0], [-0.018, -24], [0.018, 24]],
    [[0, -19, true], [0, 19, true], [-0.23, -14], [0.23, 14]],
  ];
  function volley(p, angle, level = 0) {
    return patterns[level].map(([delta, offset, superShot = false]) => {
      const dx = Math.cos(angle + delta),
        dy = Math.sin(angle + delta);
      return {
        x: p.x + dx * 42 - dy * offset,
        y: p.y + dy * 42 + dx * offset,
        vx: dx * shotSpeed,
        vy: dy * shotSpeed,
        owner: p.id,
        super: superShot,
      };
    });
  }
  // Crates always upgrade their own weapon. Non-crate questions keep the
  // Defenders streak milestones, without replacing a stronger active weapon.
  function rewardFor(defense, chain) {
    if (!defense) return "power";
    return chain >= 4 ? "super" : chain >= 2 ? "triple" : "rapid";
  }
  function nextLevel(p, kind) {
    const previous = kind === "rapid" ? p?.fireSpeed : p?.firePower;
    // Streak milestones guarantee a minimum tier. Only a weapon crate can
    // take a triple volley to MAX before the fifth correct answer.
    if (kind === "triple") return Math.max(2, previous || 0);
    if (kind === "super") return maxLevel;
    return Math.min(maxLevel, (previous || 0) + 1);
  }
  function upgrade(p, kind, time) {
    const level = nextLevel(p, kind);
    if (kind === "rapid") {
      p.fireSpeed = level;
      p.speedUntil = time + weaponMs;
    } else {
      p.firePower = level;
      p.powerUntil = time + weaponMs;
    }
  }
  function tickWeapons(p, time) {
    // Give children the full time to read. A quiz disables firing and movement.
    if (p.quiz) {
      if (p.firePower) p.powerUntil += stepMs;
      if (p.fireSpeed) p.speedUntil += stepMs;
    }
    if (p.powerUntil <= time) p.firePower = 0;
    if (p.speedUntil <= time) p.fireSpeed = 0;
  }
  // Index hit circles in every 256px cell they touch. Shots only visit a
  // single cell. Preserve roster order for ties and recheck quiz state on
  // every hit because an earlier tomato can already have tagged a pilot.
  function targetsByCell(players, time) {
    const cells = new Map();
    const reach = radius + 10;
    for (const p of players) {
      if (!p.online || !p.lives || p.quiz || p.shield > time) continue;
      for (let y = (p.y - reach) >> 8; y <= ((p.y + reach) >> 8); y++) {
        for (let x = (p.x - reach) >> 8; x <= ((p.x + reach) >> 8); x++) {
          const key = y * 64 + x;
          if (!cells.has(key)) cells.set(key, []);
          cells.get(key).push(p);
        }
      }
    }
    return cells;
  }
  class Match {
    constructor(
      bank,
      lives = 4,
      minutes = 5,
      controls = "keyboard",
      mode = "tag",
    ) {
      this.controls = controls === "mouse" ? "mouse" : "keyboard";
      this.bank = bank.filter(
        (q) =>
          q.question &&
          Array.isArray(q.options) &&
          q.options.length >= 2 &&
          Number.isInteger(q.correctIndex) &&
          q.correctIndex >= 0 &&
          q.correctIndex < q.options.length,
      );
      if (!this.bank.length)
        throw Error("Choose a set with multiple-choice questions.");
      if (!Number.isInteger(lives) || lives < 0 || lives > 10 || ![3, 5, 8].includes(minutes))
        throw Error("Check lives and match length.");
      if (mode === "defense") {
        this.defense = new fleet.Defense();
        minutes = fleet.minutes;
      }
      Object.assign(this, {
        lives,
        minutes,
        left: minutes * 60000,
        phase: "lobby",
        time: 0,
        players: [],
        shots: [],
        crates: [],
        w: 0,
        h: 0,
        serial: 0,
      });
    }
    join(key, name) {
      let p = this.players.find((p) => p.key === key);
      if (!p) {
        if (this.phase === "ended") throw Error("This match has finished.");
        if (this.players.length >= maxPilots)
          throw Error("This arena is full.");
        p = {
          id: this.players.length,
          key,
          name,
          x: 0,
          y: 0,
          lives: this.lives || -1,
          score: 0,
          thrown: 0,
          streak: 0,
          chain: 0,
          team: 0,
          activeTicks: 0,
          safeTicks: 0,
          hits: 0,
          damage: 0,
          tags: 0,
          shield: 0,
          get boost() { return Math.max(this.powerUntil, this.speedUntil); },
          firePower: 0,
          fireSpeed: 0,
          powerUntil: 0,
          speedUntil: 0,
          cool: 0,
          asked: 0,
          correct: 0,
          quiz: null,
          nextQuiz: this.time + 10000,
          deck: [],
          online: true,
        };
        if (this.phase !== "lobby") {
          this.expand(this.players.length + 1);
          Object.assign(p, this.spot(), { shield: this.time + 3000 });
          this.nearbyCrate(p);
        }
        this.players.push(p);
      }
      p.online = true;
      p.pending = null;
      p.ack = 0;
      p.input = null;
      return p;
    }
    start() {
      if (this.phase !== "lobby") return;
      this.players = this.players.filter((p) => p.online);
      const n = this.players.length;
      if (n < 2) throw Error("Wait for two connected pilots.");
      this.expand(n);
      if (this.defense) {
        this.players.forEach((p, id) => {
          const angle = (id * 2 * Math.PI) / n,
            r = id % 2 && n > 12 ? 0.69 : 1;
          Object.assign(p, {
            id,
            x: 1100 + r * 815 * Math.cos(angle),
            y: 700 + r * 560 * Math.sin(angle),
            shield: 3000,
            input: null,
          });
        });
        this.seedCrates(this.players.slice(0, 5));
        this.phase = "play";
        return;
      }
      const cols = this.w / 950,
        rows = this.h / 800;
      this.players.forEach((p, i) => {
        const cell = Math.floor((i * cols * rows) / n);
        Object.assign(p, {
          id: i,
          x: 475 + (cell % cols) * 950,
          y: 400 + Math.floor(cell / cols) * 800,
          shield: 3000,
          input: null,
        });
      });
      this.seedCrates(this.players);
      this.phase = "play";
    }
    expand(n) {
      if (this.defense) {
        this.w = 2200;
        this.h = 1400;
        return;
      }
      // Grow only at the edges. Never move existing pilots or crates on join.
      const cols = Math.max(3, Math.ceil(Math.sqrt(n * 1.4)));
      this.w = Math.max(this.w, cols * 950);
      this.h = Math.max(this.h, Math.max(2, Math.ceil(n / cols)) * 800);
    }
    crateKind() {
      return ["power", "shield", "rapid", this.lives ? "repair" : "shield",
        "power", "rapid"][this.crates.length % 6];
    }
    seedCrates(pilots) {
      for (const p of pilots) this.nearbyCrate(p);
      // Even a two-pilot squad gets two of each weapon to chase.
      while (this.crates.length < 6)
        this.crates.push({ kind: this.crateKind(), ...this.spot() });
    }
    nearbyCrate(p) {
      this.crates.push({
        kind: this.crateKind(),
        x: p.x + (p.x + 215 < this.w - 60 ? 215 : -215),
        y: p.y,
      });
    }
    spot() {
      const others = [...this.players, ...this.crates];
      let best,
        quality = -1;
      for (let k = 0; k < 16; k++) {
        const a = {
          x: 100 + Math.random() * (this.w - 200),
          y: 100 + Math.random() * (this.h - 200),
        };
        const gap = Math.min(...others.map((b) => distanceSquared(a, b)));
        if (gap > quality) {
          best = a;
          quality = gap;
        }
      }
      return best;
    }
    steer(p, m) {
      if (
        this.phase !== "play" ||
        this.defense?.remaining ||
        !p?.online ||
        !p.lives ||
        p.quiz ||
        ![m.x, m.y, m.angle].every(Number.isFinite)
      )
        return;
      // A release can arrive before the next tick. Keep one throw latched
      // through the cooldown without extending continuous fire.
      const seq = Number.isInteger(m.seq) ? m.seq & 16383 : 0;
      if (m.fire === true && !p.pending)
        p.pending = { angle: m.angle, seq, until: this.time + reloadMs };
      p.input = {
        seq,
        x: clamp(m.x, -1, 1),
        y: clamp(m.y, -1, 1),
        angle: m.angle,
        fire: !seq && m.fire === true,
        until: this.time + 350,
      };
    }
    ask(p, tagged = false) {
      if (!p.deck.length) {
        p.deck = this.bank.slice();
        for (let j = p.deck.length - 1; j > 0; j--) {
          const k = Math.floor(Math.random() * (j + 1));
          [p.deck[j], p.deck[k]] = [p.deck[k], p.deck[j]];
        }
      }
      p.quiz = {
        id: ++this.serial,
        q: p.deck.pop(),
        tagged,
        until: this.time + 25000,
      };
      p.asked++;
      p.pending = null;
      p.input = null;
    }
    answer(p, id, choice) {
      if (
        this.phase !== "play" ||
        this.defense?.remaining ||
        !p?.quiz ||
        p.quiz.id !== id ||
        !Number.isInteger(choice) ||
        choice < 0 ||
        choice >= p.quiz.q.options.length
      )
        return;
      const ok = choice === p.quiz.q.correctIndex;
      if (ok) {
        const kind = p.quiz.crate?.kind;
        if (kind === "repair" && p.lives > 0 && p.lives < this.lives) p.lives++;
        else if (kind === "shield" || kind === "repair")
          p.powerShield = p.shield = this.time + 10000;
        else upgrade(p, kind || rewardFor(this.defense, p.chain), this.time);
        p.correct++;
      }
      this.finishQuiz(p, ok);
      return ok;
    }
    finishQuiz(p, ok) {
      const tagged = p.quiz.tagged;
      p.chain = ok ? p.chain + 1 : 0;
      if (!ok && this.defense?.barrier) p.retryAt = this.time + 4500;
      if (ok && (this.defense || this.index != null)) {
        p.score += 100;
        p.contributed = true;
        if (this.defense?.barrier > 0 && !p.unlocked) {
          this.defense.barrier--;
          p.unlocked = true;
          p.team++;
        }
      }
      if (tagged && !ok && p.lives > 0) p.lives--;
      p.quiz = null;
      p.nextQuiz = this.time + 35000;
      p.shield = Math.max(p.shield, this.time + (tagged ? 3000 : 1300));
      if (ok && (this.defense || this.index != null)) {
        const active = this.players.filter((q) => q.online && q.lives);
        if (active.length && active.every((q) => q.contributed)) {
          for (const q of active) {
            q.contributed = false;
            q.team++;
            q.powerShield = q.shield = this.time + 10000;
          }
        }
      }
    }
    tick() {
      if (this.phase !== "play") return;
      if (this.defense?.hold(this)) return;
      this.time += stepMs;
      this.left -= stepMs;
      if (this.left <= 0) {
        this.phase = "ended";
        return;
      }
      for (const p of this.players) tickWeapons(p, this.time);
      if (this.defense?.advance(this)) return;
      for (const p of this.players) {
        if (p.online) {
          p.activeTicks++;
          if (p.lives && !p.quiz?.tagged) p.safeTicks++;
        }
        if (p.quiz && this.time >= p.quiz.until) {
          this.finishQuiz(p, false);
        }
        if (!p.online || !p.lives || p.quiz) continue;
        const input = p.input;
        if (input && input.until >= this.time) {
          if (input.seq !== p.ack) {
            p.ack = input.seq;
            p.ackAt = this.time;
          }
          move(p, input.x, input.y, 0.05, this.w, this.h);
        }
        const shot = p.pending || (input?.fire ? input : null);
        if (shot && shot.until >= this.time && p.cool <= this.time) {
          p.pending = null;
          p.cool = this.time + cooldown(p.fireSpeed);
          const shots = volley(p, shot.angle, p.firePower);
          p.thrown += shots.length;
          let id = shot.seq * 4;
          for (const b of shots) {
            // Velocity is constant for the entire flight. Quantise once, but
            // keep the original vector for authoritative hit detection.
            b.heading = Math.round((Math.atan2(b.vy, b.vx) * 128) / Math.PI);
            b.id = shot.seq ? id++ : ++this.serial;
            b.expires = this.time + 1500;
            this.shots.push(b);
          }
        }
        if (this.time >= p.nextQuiz && this.time >= p.boost) {
          this.ask(p);
          continue;
        }
        for (const c of this.crates) {
          if (c.ready > this.time || distanceSquared(p, c) > 86 ** 2) continue;
          const support = c.kind === "shield" || c.kind === "repair";
          if (support && p.powerShield > this.time &&
              (c.kind === "shield" || p.lives === this.lives)) continue;
          this.ask(p);
          p.quiz.crate = { x: c.x, y: c.y };
          if (c.kind) p.quiz.crate.kind = c.kind;
          // Keep each weapon available. A pilot can pursue the same icon again.
          Object.assign(c, this.spot(), { ready: this.time + (support ? 4000 : 2000) });
          break;
        }
      }
      const cells = !this.defense && this.players.length >= 12 && this.shots.length >= 24
        ? targetsByCell(this.players, this.time) : null;
      this.shots = this.shots.filter((b) => {
        b.x += b.vx * 0.05;
        b.y += b.vy * 0.05;
        if (
          this.time >= b.expires ||
          b.x < 0 ||
          b.x > this.w ||
          b.y < 0 ||
          b.y > this.h
        )
          return false;
        if (this.defense && b.owner !== 255) return !this.defense.hit(this, b);
        const targets = cells ? cells.get((b.y >> 8) * 64 + (b.x >> 8)) : this.players;
        if (!targets) return true;
        for (const p of targets) {
          if (
            !p.online ||
            !p.lives ||
            p.id === b.owner ||
            p.quiz ||
            p.shield > this.time
          )
            continue;
          const dx = p.x - b.x,
            dy = p.y - b.y;
          if (dx * dx + dy * dy > (radius + 10) ** 2) continue;
          if (this.defense) {
            p.splatUntil = this.time + 600;
            this.ask(p, true);
            return false;
          }
          const scorer = this.players[b.owner];
          scorer.score += 10;
          scorer.tags++;
          scorer.hits++;
          scorer.streak++;
          p.streak = 0;
          this.onTag?.({ from: b.owner, to: p.id, streak: scorer.streak });
          p.splatUntil = this.time + 600;
          this.ask(p, true);
          return false;
        }
        return true;
      });
      if (this.lives && this.players.filter((p) => p.lives).length <= (this.defense ? 0 : 1))
        this.phase = "ended";
    }
  }
  const api = { Match, move, volley, stepMs, speed, maxPilots, reloadMs, cooldown, rewardFor, nextLevel, weaponMs, maxLevel };
  if (typeof module === "object") module.exports = api;
  else root.Tomato = api;
})(globalThis);
