// Shared by offline practice and the classroom server. All times use the match clock.
(function (root) {
  const arrival = 60000,
    interval = 180000,
    memoryMs = 15000,
    duration = 15000 + memoryMs + 10000,
    briefingDuration = defense => defense ? 60000 : 28000,
    count = 5;
  // Both the collision test and the canvas derive warning geometry from match time.
  function pattern(stage, time, rage) {
    const elapsed = time - arrival - (stage - 1) * interval;
    const cycle = elapsed % 10000,
      angle = Math.floor(elapsed / 10000) * 2.4;
    const x = 1100 + Math.cos(angle) * 560,
      y = 700 + Math.sin(angle) * 360;
    const beam = (cycle - 3000) * 0.00048 + angle;
    return {
      cycle,
      x,
      y,
      beam,
      warning: cycle < 3000,
      active: cycle >= 3000 && cycle < (rage ? 6500 : 5400),
    };
  }
  function hazard(stage, a, b, p, rage) {
    if (!a.active) return false;
    if (stage === 2) return Math.hypot(p.x - b.x, p.y - b.y) < 135;
    if (stage === 4)
      return (
        Math.abs(
          (p.x - b.x) * Math.sin(a.beam) - (p.y - b.y) * Math.cos(a.beam),
        ) < 34
      );
    if (stage === 5) {
      const dx = a.x - p.x,
        dy = a.y - p.y;
      const r = Math.hypot(dx, dy);
      if (r < 350) {
        p.x += dx * 0.012;
        p.y += dy * 0.012;
      }
      return (
        r < 85 ||
        Math.hypot(2200 - a.x - p.x, 1400 - a.y - p.y) < (rage ? 205 : 150)
      );
    }
    return false;
  }
  class Defense {
    constructor() {
      this.stage = 0;
      this.earth = 100;
      this.remaining = 0;
      this.defeated = 0;
      this.next = arrival;
      this.enemies = [];
      this.won = false;
      this.volley = 0;
      this.barrier = 0;
      this.rage = false;
      this.burst = 0;
    }
    status() {
      return {
        stage: this.stage,
        remaining: this.remaining,
        won: this.won,
        defeated: this.defeated,
        earth: this.earth,
      };
    }
    guards() {
      if (this.stage !== 1 && this.stage !== 4) return;
      const hp = this.stage === 1 ? 3 : 5;
      for (let i = 0; i < (this.rage ? 4 : 3); i++)
        this.enemies.push({ id: 30 + i, hp, max: hp, x: 1100, y: 540 });
    }
    // Cinematic time advances separately. Teacher pause stops both clocks.
    hold(s) {
      if (!this.remaining) return false;
      this.remaining -= 50;
      if (!this.remaining) {
        const active = s.players.filter((p) => p.online && p.lives).length;
        const hp = Math.max(2, active) * (36 + this.stage * 9);
        this.enemies.unshift({ id: 0, x: 1100, y: 540, hp, max: hp });
        this.guards();
        this.volley = s.time + 2800;
      }
      return true;
    }
    advance(s) {
      if (s.time === this.next && this.stage < count) {
        if (this.enemies.some((e) => !e.id)) this.earth -= 20;
        this.enemies = [];
        this.stage++;
        this.rage = false;
        this.barrier = 0;
        this.burst = 0;
        this.next += interval;
        this.remaining = duration;
        for (const p of s.players) {
          p.input = p.pending = null;
        }
        return true;
      }
      const active = s.players.filter((p) => p.online && p.lives);
      const boss = this.enemies.find((e) => !e.id);
      if (boss && this.barrier) {
        // Departures cannot leave a shield impossible to break.
        this.barrier = Math.min(
          this.barrier,
          active.filter((p) => !p.unlocked).length,
        );
        for (const p of active)
          if (!p.unlocked && !p.quiz && s.time >= p.retryAt) {
            s.ask(p);
            p.retryAt = s.time + 5000;
          }
      }
      const n =
        Math.min(18, Math.max(4, Math.ceil(active.length / 2))) +
        (boss && this.stage === 1 ? 4 : 0);
      if (s.time % 3000 === 50) {
        for (let id = 1; id <= n; id++) {
          if (this.enemies.some((e) => e.id === id)) continue;
          this.enemies.push({ id, hp: 3, max: 3, x: 0, y: 0 });
        }
      }
      const t = s.time / 1000;
      const a = pattern(this.stage, s.time, this.rage);
      const critical = boss && boss.hp * 5 <= boss.max;
      const drift = critical ? Math.sin(t * 2.3) * 55 : 0;
      if (boss && this.stage === 3) {
        for (const id of [41, 42])
          if (!this.enemies.some((e) => e.id === id))
            this.enemies.push({ id, hp: 1, max: 1 });
      }
      for (const e of this.enemies) {
        if (!e.id) {
          e.x = 1100 + Math.sin(t * 0.42) * 395;
          e.y = 600 + Math.cos(t * 0.61) * 205;
          if (this.stage === 1) e.x += drift;
          if (this.stage === 4) e.y += drift;
          if (this.stage === 5) { e.x += drift; e.y -= drift; }
          if (this.stage === 2) {
            const k = Math.max(0, Math.min(1, (a.cycle - 3000) / 1700));
            e.x = 1100 + 800 * (2 * k - 1) * (critical && Math.floor(t/10)%2 ? -1 : 1);
            e.y = a.y;
            e.weak = a.cycle >= 4700;
          }
          if (this.stage === 3) {
            const hop = critical ? 3 : this.rage ? 4 : 6;
            const jump = Math.floor(t / hop);
            e.x = 1100 + Math.cos(jump * 2.3) * 620;
            e.y = 700 + Math.sin(jump * 2.3) * 400;
            e.phantom = t % hop < 1;
          }
          if (this.stage === 5) e.weak = (this.comboUntil || 0) > s.time;
          e.guard =
            this.barrier > 0 ||
            this.enemies.some((q) => q.id >= 30 && q.id < 40);
          if ([1, 3, 4].includes(this.stage)) e.weak = !e.guard && !e.phantom;
        } else if (e.id >= 40) {
          e.x = 1100 + Math.cos(e.id * 2 + t * 0.6) * 590;
          e.y = 700 + Math.sin(e.id * 2 + t * 0.6) * 410;
        } else if (e.id >= 30) {
          const angle =
            ((e.id - 30) * Math.PI * 2) / (this.rage ? 4 : 3) + t * 0.48;
          e.x = boss.x + Math.cos(angle) * 217;
          e.y = boss.y + Math.sin(angle) * 217;
        } else {
          const angle = e.id * 2.4 + t * 0.17;
          e.x = 1100 + Math.cos(angle) * (600 + 150 * Math.sin(t + e.id));
          e.y = 700 + Math.sin(angle) * 465;
        }
      }
      if (boss)
        for (const p of active) {
          if (
            !p.quiz &&
            p.shield <= s.time &&
            hazard(this.stage, a, boss, p, this.rage)
          ) {
            p.splatUntil = s.time + 600;
            s.ask(p, true);
          }
        }
      if (!active.length || s.time < this.volley || !this.enemies.length)
        return false;
      this.volley = s.time + (boss ? (critical ? 1350 : this.rage ? 1550 : 2400) : 3500);
      const origin = boss || this.enemies[Math.floor(t) % this.enemies.length];
      if (boss && this.stage === 1)
        for (const e of this.enemies.filter((e) => e.id >= 30))
          this.fire(s, e, t + e.id);
      if (boss && [2, 5].includes(this.stage)) {
        for (let i = 0; i < 14; i++) this.fire(s, boss, (critical ? -t : t) + (i * Math.PI) / 7);
      }
      for (let j = 0; j < Math.ceil(active.length / (boss ? 4 : 7)); j++) {
        const target = active[(Math.floor(t) + j) % active.length];
        const angle = Math.atan2(target.y - origin.y, target.x - origin.x);
        this.fire(s, origin, angle);
        if (boss && this.stage >= 4) {
          this.fire(s, origin, angle + 0.25);
          this.fire(s, origin, angle - 0.25);
        }
      }
      return false;
    }
    fire(s, e, angle) {
      s.shots.push({
        owner: 255,
        id: ++s.serial,
        x: e.x,
        y: e.y,
        vx: 320 * Math.cos(angle),
        vy: 320 * Math.sin(angle),
        expires: s.time + 4000,
      });
    }
    hit(s, b) {
      const index = this.enemies.findIndex(
        (e) => (b.x - e.x) ** 2 + (b.y - e.y) ** 2 <= (e.id ? 48 : 125) ** 2,
      );
      if (index === -1) return false;
      const e = this.enemies[index],
        p = s.players[b.owner];
      if (e.id >= 40 || e.phantom) return true;
      if (
        !e.id &&
        (this.barrier || this.enemies.some((q) => q.id >= 30 && q.id < 40))
      )
        return true;
      const combo =
        !e.id &&
        this.stage === 5 &&
        this.lastPilot !== p.id &&
        s.time - this.lastHit < 1700;
      if (!e.id) {
        this.lastHit = s.time;
        this.lastPilot = p.id;
        if (combo) this.comboUntil = s.time + 1500;
      }
      let damage =
        (b.super ? 3 : 1) *
        (combo || (e.weak && [2, 5].includes(this.stage)) ? 2 : 1);
      p.hits++;
      if (!e.id) p.damage += Math.min(e.hp, damage);

      s.players[b.owner].score += e.id ? 2 : 5;
      e.flash = s.time + 150;
      e.hp -= damage;
      if (!e.id && e.hp > 0 && !this.rage && e.hp * 2 <= e.max) {
        this.rage = true;
        const active = s.players.filter((q) => q.online && q.lives);
        this.barrier = Math.ceil(active.length / 2);
        for (const q of s.players) {
          q.unlocked = false;
          q.retryAt = s.time + 3800;
        }
        this.guards();
      }
      if (e.hp <= 0) {
        this.enemies.splice(index, 1);
        if (e.id) p.score += 10;
        if (!e.id) {
          this.defeated++;
          this.burst = s.time + 2600;
          this.enemies = this.enemies.filter((q) => q.id < 30);
          for (const q of s.players) if (q.online) q.score += 500;
          if (this.stage === count) {
            this.won = true;
            s.phase = "ended";
          }
        }
      }
      return true;
    }
  }
  const api = {
    Defense,
    pattern,
    arrival,
    interval,
    duration,
    memoryMs,
    briefingDuration,
    count,
    minutes: (arrival + count * interval) / 60000,
  };
  if (typeof module === "object") module.exports = api;
  else root.FleetRules = api;
})(globalThis);
