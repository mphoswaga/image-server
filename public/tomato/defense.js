// Shared by offline practice and the classroom server. All times use the match clock.
(function (root) {
  const arrival = 60000,
    interval = 180000,
    duration = 10000,
    count = 5;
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
    // Cinematic time advances separately. Teacher pause stops both clocks.
    hold(s) {
      if (!this.remaining) return false;
      this.remaining -= 50;
      if (!this.remaining) {
        const active = s.players.filter((p) => p.online).length;
        const hp = Math.max(2, active) * (36 + this.stage * 9);
        this.enemies.unshift({ id: 0, x: 1100, y: 540, hp, max: hp });
        this.volley = s.time + 2800;
      }
      return true;
    }
    advance(s) {
      if (s.time === this.next && this.stage < count) {
        if (this.enemies.some((e) => !e.id)) this.earth -= 20;
        this.enemies = [];
        this.stage++;
        this.next += interval;
        this.remaining = duration;
        for (const p of s.players) {
          p.input = p.pending = null;
        }
        return true;
      }
      const active = s.players.filter((p) => p.online);
      const boss = this.enemies.find((e) => !e.id);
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
      for (const e of this.enemies) {
        if (!e.id) {
          e.x = 1100 + Math.sin(t * 0.42) * 395;
          e.y = 600 + Math.cos(t * 0.61) * 205;
          e.phantom = this.stage === 3 && t % 7 < 2;
        } else {
          const angle = e.id * 2.4 + t * 0.17;
          e.x = 1100 + Math.cos(angle) * (600 + 150 * Math.sin(t + e.id));
          e.y = 700 + Math.sin(angle) * 465;
        }
      }
      if (!active.length || s.time < this.volley || !this.enemies.length)
        return false;
      this.volley = s.time + (boss ? 2400 : 3500);
      const origin = boss || this.enemies[Math.floor(t) % this.enemies.length];
      if (boss && [2, 5].includes(this.stage)) {
        for (let i = 0; i < 14; i++) this.fire(s, boss, t + (i * Math.PI) / 7);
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
      const e = this.enemies[index];
      s.players[b.owner].score += e.id ? 2 : 5;
      e.flash = s.time + 150;
      if (--e.hp <= 0) {
        this.enemies.splice(index, 1);
        if (!e.id) {
          this.defeated++;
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
    arrival,
    interval,
    duration,
    count,
    minutes: (arrival + count * interval) / 60000,
  };
  if (typeof module === "object") module.exports = api;
  else root.FleetRules = api;
})(globalThis);
