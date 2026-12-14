// Same fixed-step rules for a local practice match and an authoritative class room.
(function (root) {
  const stepMs = 50,
    speed = 300,
    radius = 24,
    shotSpeed = 660,
    maxPilots = 48;
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const distanceSquared = (a, b) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
  function move(p, x, y, dt, w, h) {
    const k = (speed * dt) / Math.max(1, Math.hypot(x, y));
    p.x = clamp(p.x + x * k, 45, w - 45);
    p.y = clamp(p.y + y * k, 45, h - 45);
  }
  function volley(p, angle, boost) {
    return (boost ? [-0.23, 0, 0.23] : [0]).map((delta) => {
      const dx = Math.cos(angle + delta),
        dy = Math.sin(angle + delta);
      return {
        x: p.x + dx * 42,
        y: p.y + dy * 42,
        vx: dx * shotSpeed,
        vy: dy * shotSpeed,
        owner: p.id,
      };
    });
  }
  class Match {
    constructor(bank, lives = 4, minutes = 5) {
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
      if (![3, 4, 5, 0].includes(lives) || ![3, 5, 8].includes(minutes))
        throw Error("Check lives and match length.");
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
        if (this.phase !== "lobby")
          throw Error("This match has already started.");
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
          shield: 0,
          boost: 0,
          cool: 0,
          asked: 0,
          correct: 0,
          quiz: null,
          deck: [],
          online: true,
        };
        this.players.push(p);
      }
      p.online = true;
      p.input = null;
      return p;
    }
    start() {
      if (this.phase !== "lobby") return;
      this.players = this.players.filter((p) => p.online);
      const n = this.players.length;
      if (n < 2) throw Error("Wait for two connected pilots.");
      // At least one 950 × 800 flight zone per pilot, with a 3 × 2 minimum.
      const cols = Math.max(3, Math.ceil(Math.sqrt(n * 1.4))),
        rows = Math.max(2, Math.ceil(n / cols));
      this.w = cols * 950;
      this.h = rows * 800;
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
      for (let j = 0; j < Math.max(3, Math.ceil(n * 0.65)); j++)
        this.crates.push(this.spot());
      this.phase = "play";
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
        !p?.online ||
        !p.lives ||
        p.quiz ||
        ![m.x, m.y, m.angle].every(Number.isFinite)
      )
        return;
      p.input = {
        x: clamp(m.x, -1, 1),
        y: clamp(m.y, -1, 1),
        angle: m.angle,
        fire: m.fire === true,
        until: this.time + 350,
      };
    }
    ask(p) {
      if (!p.deck.length) {
        p.deck = this.bank.slice();
        for (let j = p.deck.length - 1; j > 0; j--) {
          const k = Math.floor(Math.random() * (j + 1));
          [p.deck[j], p.deck[k]] = [p.deck[k], p.deck[j]];
        }
      }
      p.quiz = { id: ++this.serial, q: p.deck.pop(), until: this.time + 25000 };
      p.asked++;
      p.input = null;
    }
    answer(p, id, choice) {
      if (
        this.phase !== "play" ||
        !p?.quiz ||
        p.quiz.id !== id ||
        !Number.isInteger(choice) ||
        choice < 0 ||
        choice >= p.quiz.q.options.length
      )
        return;
      const ok = choice === p.quiz.q.correctIndex;
      if (ok) {
        p.boost = this.time + 10000;
        p.correct++;
      }
      p.quiz = null;
      p.shield = this.time + 1300;
      return ok;
    }
    tick() {
      if (this.phase !== "play") return;
      this.time += stepMs;
      this.left -= stepMs;
      if (this.left <= 0) {
        this.phase = "ended";
        return;
      }
      for (const p of this.players) {
        if (p.quiz && this.time >= p.quiz.until) {
          p.quiz = null;
          p.shield = this.time + 1300;
        }
        if (!p.online || !p.lives || p.quiz) continue;
        const input = p.input;
        if (input && input.until >= this.time) {
          move(p, input.x, input.y, 0.05, this.w, this.h);
          if (input.fire && p.cool <= this.time) {
            const boost = p.boost > this.time;
            p.cool = this.time + (boost ? 250 : 500);
            p.thrown += boost ? 3 : 1;
            for (const b of volley(p, input.angle, boost))
              this.shots.push({
                ...b,
                id: ++this.serial,
                expires: this.time + 1500,
              });
          }
        }
        if (this.time >= p.boost)
          for (const c of this.crates) {
            if (c.ready > this.time || distanceSquared(p, c) > 69 ** 2)
              continue;
            this.ask(p);
            Object.assign(c, this.spot(), { ready: this.time + 4000 });
            break;
          }
      }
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
        for (const p of this.players) {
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
          if (dx * dx + dy * dy > (radius + 13) ** 2) continue;
          const scorer = this.players[b.owner];
          scorer.score += 10;
          scorer.streak++;
          p.streak = 0;
          this.onTag?.({ from: b.owner, to: p.id, streak: scorer.streak });
          if (p.lives > 0) p.lives--;
          p.shield = this.time + 3000;
          if (!p.lives) p.input = null;
          return false;
        }
        return true;
      });
      if (this.lives && this.players.filter((p) => p.lives).length <= 1)
        this.phase = "ended";
    }
  }
  const api = { Match, move, volley, stepMs, speed, maxPilots };
  if (typeof module === "object") module.exports = api;
  else root.Tomato = api;
})(globalThis);
