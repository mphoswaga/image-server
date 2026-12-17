// Browser-only visual feedback. No event stream or changes to the match simulation.
const ImpactFX = (() => {
  const tau = 2 * Math.PI;
  const tileSize = 144,
    frames = 14;
  // The optional portrait script can time out on a slow connection.
  const face = typeof module === "object" ? require("./faces")
    : typeof BossFace !== "undefined" ? BossFace : null;
  const destruction = typeof module === "object" ? require("./destruction")
    : typeof Destruction !== "undefined" ? Destruction : null;
  // Each boss loses a different combination of limbs first. The order is
  // also used when baking the progressively damaged sprites in the lobby.
  const patterns = [
    {
      thresholds: [84, 62, 38, 16],
      order: ["UL", "LR", "UR", "LL"],
      delay: 270,
    },
    {
      thresholds: [80, 57, 40, 18],
      order: ["LR", "LL", "UL", "UR"],
      delay: 330,
    },
    {
      thresholds: [87, 66, 42, 21],
      order: ["LL", "UR", "LR", "UL"],
      delay: 245,
    },
    {
      thresholds: [82, 59, 36, 14],
      order: ["UR", "UL", "LL", "LR"],
      delay: 220,
    },
    {
      thresholds: [85, 64, 39, 19],
      order: ["LR", "UL", "LL", "UR"],
      delay: 300,
    },
  ];
  function level(stage, hp) {
    const pattern = patterns[stage - 1];
    if (!pattern) return 0;
    let n = 0;
    while (n < 4 && hp <= pattern.thresholds[n]) n++;
    return n;
  }
  const sizeOf = (e, d) => (e.id && e.id < 40 ? 94 : d.rage ? 348 : 302);
  const canvas = (w, h) => {
    const tile = document.createElement("canvas");
    tile.width = w;
    tile.height = h;
    return tile;
  };

  // Fractures in the original 600 x 460 artwork, from the outer edge in.
  // Each pair follows that character's upper and lower silhouette. Mirror for
  // the opposite side so the broken hull is identical even on a late join.
  const cuts = [
    // Queen: antenna and forewing, then the lower wing.
    [
      [0, 239, 92, 212, 82, 177, 139, 193, 122, 141, 215, 143, 194, 0],
      [0, 307, 107, 317, 148, 287, 137, 337, 177, 325, 158, 376, 207, 460],
    ],
    // Crusher: shoulder plates and fists.
    [
      [0, 209, 68, 182, 95, 207, 120, 143, 155, 156, 147, 0],
      [0, 253, 78, 293, 109, 271, 102, 325, 155, 303, 138, 365, 194, 460],
    ],
    // Phantom: hood fins and cloak tails.
    [
      [0, 245, 87, 235, 64, 185, 125, 213, 116, 140, 174, 121, 169, 0],
      [0, 319, 106, 319, 122, 276, 147, 335, 187, 324, 169, 368, 235, 460],
    ],
    // Emperor: forked lightning and tips of the crown.
    [
      [0, 205, 80, 184, 76, 135, 135, 173, 142, 102, 184, 116, 214, 0],
      [0, 222, 95, 262, 126, 238, 132, 303, 173, 283, 160, 347, 223, 460],
    ],
    // Devourer: curved horns and hooked armour.
    [
      [0, 200, 92, 165, 84, 119, 142, 145, 135, 90, 183, 94, 176, 0],
      [0, 264, 84, 250, 106, 289, 142, 248, 137, 311, 174, 292, 177, 460],
    ],
  ];

  // Distance to the visible hull in each direction. These tiny tables let a
  // splat stick to the art after a wing falls off, rather than hanging in space.
  function hull(tile) {
    const { width: w, height: h } = tile;
    const result = new Float32Array(128);
    const pixels = tile.getContext("2d").getImageData(0, 0, w, h).data;
    for (let i = 0; i < result.length; i++) {
      const a = (tau * i) / result.length,
        dx = Math.cos(a),
        dy = Math.sin(a);
      for (let r = w * 0.58; r > 0; r -= 2) {
        const x = Math.floor(w / 2 + r * dx),
          y = Math.floor(h / 2 + r * dy);
        if (
          x >= 0 &&
          y >= 0 &&
          x < w &&
          y < h &&
          pixels[(y * w + x) * 4 + 3] > 180
        ) {
          result[i] = Math.max(0, r - 8) / w;
          break;
        }
      }
    }
    return result;
  }

  function breakArt(sprite, index) {
    const { width: w, height: h } = sprite;
    const states = [{ sprite, hull: hull(sprite) }],
      pieces = [];
    for (let i = 0; i < 4; i++) {
      const position = patterns[index].order[i];
      const upper = position[0] === "U",
        right = position[1] === "R";
      const seam = cuts[index][upper ? 0 : 1];
      const prior = states[i].sprite;
      // Crop the loose part once, leaving its pivot near the centre of mass.
      const pw = Math.ceil(w * 0.4),
        ph = Math.ceil(h * 0.56);
      const px = right ? w - pw : 0,
        py = upper ? 0 : h - ph;
      const chip = canvas(pw, ph),
        next = canvas(w, h);
      const path = new Path2D();
      path.moveTo(0, upper ? 0 : 460);
      for (let j = 0; j < seam.length; j += 2)
        path.lineTo(seam[j], seam[j + 1]);
      path.closePath();
      for (const loose of [true, false]) {
        const c = (loose ? chip : next).getContext("2d");
        if (loose) c.translate(-px, -py);
        c.drawImage(prior, 0, 0);
        c.translate(right ? w : 0, 0);
        c.scale(((right ? -1 : 1) * w) / 600, h / 460);
        c.save();
        const mask = new Path2D(path);
        if (loose) mask.rect(-2, -2, 604, 464);
        c.clip(mask, "evenodd");
        c.clearRect(-2, -2, 604, 464);
        c.restore();
        // Dark bevel and a thin hot edge on both sides of the break.
        c.globalCompositeOperation = "source-atop";
        c.lineJoin = "round";
        for (const [width, color] of [
          [24, "#301443"],
          [14, "#f75c43"],
          [6, "#fff5a6"],
        ]) {
          c.strokeStyle = color;
          c.lineWidth = width;
          c.stroke(path);
        }
        if (!loose) {
          c.beginPath();
          c.moveTo(seam[6], seam[7]);
          c.lineTo(seam[6] + 28, seam[7] + 9);
          c.lineTo(seam[6] + 23, seam[7] + 21);
          c.lineTo(seam[6] + 57, seam[7] + 33);
          c.lineWidth = 5;
          c.stroke();
        }
      }
      pieces.push({
        chip,
        upper,
        side: right ? 1 : -1,
        edgeX: ((right ? 1 : -1) * (300 - seam[6])) / 600,
        edgeY: (seam[7] - 230) / 600,
        x: (px + pw / 2 - w / 2) / w,
        y: (py + ph / 2 - h / 2) / w,
      });
      states.push({ sprite: next, hull: hull(next) });
    }
    return { states, pieces };
  }

  // One small sprite sheet per effect, built once. Every hit then costs one
  // drawImage for the whole shower of sparks, juice and seeds.
  function sheet(colors, shield) {
    const tile = canvas(tileSize * frames, tileSize);
    const c = tile.getContext("2d");
    for (let frame = 0; frame < frames; frame++) {
      const u = frame / frames,
        expand = 1 - (1 - u) ** 3;
      c.save();
      c.translate(tileSize * (frame + 0.5), tileSize / 2);
      c.globalAlpha = Math.min(1, (1 - u) * 1.8);
      if (u < 0.62) {
        const light = c.createRadialGradient(0, 0, 0, 0, 0, 44);
        light.addColorStop(0, colors[0]);
        light.addColorStop(0.4, colors[1] + "a8");
        light.addColorStop(1, colors[2] + "00");
        c.fillStyle = light;
        c.fillRect(-44, -44, 88, 88);
        c.strokeStyle = colors[0];
        c.lineWidth = 5 * (1 - u * 1.5);
        c.beginPath();
        c.arc(0, 0, 10 + expand * 33, 0, tau);
        c.stroke();
      }
      for (let j = 0; j < 16; j++) {
        const a = j * 2.4,
          r = 9 + expand * (29 + ((j * 17) % 26));
        c.save();
        c.translate(
          Math.cos(a) * r,
          Math.sin(a) * r + (shield ? 0 : 11 * u * u),
        );
        c.rotate(a);
        c.fillStyle = colors[j % 3];
        const length = (1 - u) * (j % 3 === 0 ? 15 : 8),
          thickness = (1 - u) * (j % 2 === 0 ? 3.8 : 2.3);
        c.beginPath();
        if (shield || j % 3 === 0) {
          c.moveTo(-length, 0);
          c.lineTo(0, -thickness);
          c.lineTo(length, 0);
          c.lineTo(0, thickness);
          c.closePath();
        } else c.ellipse(0, 0, length, thickness, 0, 0, tau);
        c.fill();
        c.restore();
      }
      c.restore();
    }
    return tile;
  }

  // Short, soft arcade sounds. Building PCM locally needs no audio request
  // and playback still honours the browser's gesture and mute settings.
  function sound(kind) {
    const rate = 22050,
      length = Math.floor(rate * (kind === "break" ? 0.54 : 0.16));
    const buffer = new AudioBuffer({
      length,
      sampleRate: rate,
      numberOfChannels: 1,
    });
    const samples = buffer.getChannelData(0);
    const chimes = [0.092, 0.228];
    let phase = 0,
      noise = 0;
    for (let i = 0; i < length; i++) {
      const u = i / length;
      const freq =
        kind === "shield"
          ? 740 + 460 * u
          : kind === "break"
            ? 70 + 160 * (1 - u) ** 6
            : 95 + 480 * (1 - u) ** 9;
      phase += (tau * freq) / rate;
      noise = noise * 0.65 + (Math.random() - 0.5) * 0.7;
      const mix = kind === "shield" ? 0.04 : kind === "break" ? 0.65 : 0.28;
      samples[i] =
        (0.105 * Math.sin(phase) + mix * noise) *
        Math.min(1, i / 35) *
        (1 - u) ** 3;
      if (kind === "break") {
        // A low thump, then two small metallic fragments ringing out.
        const t = i / rate;
        samples[i] += 0.075 * Math.sin(tau * 74 * t) * (1 - u) ** 2;
        for (const hit of chimes) {
          const dt = t - hit;
          if (dt > 0)
            samples[i] += 0.043 * Math.min(1, dt * 750) * Math.exp(-dt * 23)
              * Math.sin(tau * (hit < 0.1 ? 965 : 657) * dt);
        }
      }
    }
    return buffer;
  }

  // A tomato may leave the snapshot between 50 ms simulation steps. Trace only
  // vanished throws, using owner + id (different players reuse the same ids).
  function contacts(f, old) {
    const hits = new Map();
    const gap = f.time - old.time;
    if (!old.shots.length || !f.defense || gap <= 0 || gap > 300) return hits;
    if (!old.defense.enemies.length) return hits;
    const live = new Set();
    for (const b of f.shots)
      if (b.owner !== 255) live.add(b.owner * 65536 + b.id);
    const enemies = old.defense.enemies.map((e) => ({
      e,
      next: f.defense.enemies.find((n) => n.id === e.id) || e,
    }));
    for (const b of old.shots) {
      if (b.owner === 255 || live.has(b.owner * 65536 + b.id)) continue;
      const vx = (b.dx ?? Math.cos(b.angle)) * 0.66,
        vy = (b.dy ?? Math.sin(b.angle)) * 0.66;
      trace: for (let step = 50; step <= gap && step < b.ttl; step += 50) {
        for (const { e, next } of enemies) {
          // Do not draw a line across the arena during a Phantom teleport.
          if (Math.abs(next.x - e.x) > 320 || Math.abs(next.y - e.y) > 320)
            continue;
          const dx = b.x + vx * step - e.x - ((next.x - e.x) * step) / gap;
          const dy = b.y + vy * step - e.y - ((next.y - e.y) * step) / gap;
          if (dx * dx + dy * dy > (e.id ? 51 : 128) ** 2) continue;
          let list = hits.get(e.id);
          if (!list) hits.set(e.id, (list = []));
          if (list.length < 6)
            list.push({
              angle: Math.atan2(dy, dx),
              super: b.super,
              owner: b.owner,
            });
          break trace;
        }
      }
    }
    return hits;
  }

  class Effects {
    constructor() {
      this.fleet = [];
      this.sheets = {
        tomato: sheet(["#fffbc7", "#ffad32", "#ff412e"], false),
        gold: sheet(["#ffffff", "#ffe763", "#ff861f"], false),
        shield: sheet(["#efffff", "#6dfcff", "#548dff"], true),
        violet: sheet(["#fff2ff", "#ff90fe", "#9f5aff"], true),
      };
      this.sounds = {};
      if (typeof AudioBuffer === "function") {
        try {
          for (const type of ["tomato", "shield", "break"])
            this.sounds[type] = sound(type);
        } catch {} // Older browsers may only support buffers made via an AudioContext.
      }
      this.reset();
    }
    reset() {
      this.hits = [];
      this.chips = [];
      this.kick = null;
      this.reaction = null;
      this.gaze = 0;
      this.volleyAt = -Infinity;
      this.lastBreak = -Infinity;
      this.nextSound = 0;
    }
    prepare(index, tile, quiet = false, atlas = null) {
      this.fleet[index] = atlas && typeof BossArt !== "undefined"
        ? BossArt.prepare(atlas, canvas, hull, index) : breakArt(tile, index);
      if (!quiet && destruction && this.art === undefined) {
        // A missing optional atlas must never block loading the fleet.
        try {
          this.art = destruction.prepare(canvas);
        } catch {
          this.art = null;
        }
      }
    }
    state(stage, health) {
      return this.fleet[stage - 1]?.states[level(stage, health)];
    }
    // A skipped snapshot can take several plates at once. The remaining
    // plates stay attached to the moving boss until their own release.
    visibleLevel(stage, health) {
      const n = level(stage, health);
      const pending = this.chips.find((chip) => !chip.released);
      return pending ? Math.min(n, pending.index) : n;
    }
    release(e, d, now, arena) {
      for (const chip of this.chips) {
        if (chip.released || now < chip.at) continue;
        chip.released = true;
        if (now - chip.at > 400) {
          chip.expired = true;
          continue;
        }
        const { part, at } = chip;
        const x = (chip.x = e.drawX ?? e.x);
        const y = (chip.y = e.drawY ?? e.y);
        const size = (chip.size = sizeOf(e, d));
        this.reaction = { at, side: part.side, break: true };
        this.kick = { at, angle: Math.atan2(part.edgeY, part.edgeX), fracture: true };
        this.add(
          {
            at,
            x: x + size * part.edgeX,
            y: y + size * part.edgeY,
            kind: "gold",
            size: 145,
          },
          false,
        );
        if (arena) this.play(arena, "break", now);
      }
    }
    play(arena, kind, now) {
      const ctx = arena.audio || arena.director?.audio;
      if (
        arena.muted ||
        document.hidden ||
        !this.sounds[kind] ||
        ctx?.state !== "running" ||
        (kind !== "break" && now < this.nextSound)
      )
        return;
      this.nextSound = now + (kind === "break" ? 310 : 120);
      const source = ctx.createBufferSource();
      source.buffer = this.sounds[kind];
      source.connect(ctx.destination);
      source.start();
    }
    add(hit, light) {
      const max = light ? 10 : 30;
      if (this.hits.length >= max)
        this.hits.splice(0, this.hits.length - max + 1);
      this.hits.push(hit);
    }
    update(f, old, arena, now) {
      const d = f.defense,
        previous = old?.defense;
      if (
        !old ||
        f.time < old.time ||
        d?.stage !== previous?.stage ||
        f.time - old.time > 600
      ) {
        this.reset();
        return;
      }
      if (old.time === f.time) return;
      const light = arena.quiet || arena.reduced,
        me = arena.room.you;
      const quiz = f.players[me]?.quiz;
      const boss = d?.enemies.find((e) => !e.id);
      if (!boss || light || quiz) {
        this.chips.length = 0;
        this.kick = this.reaction = null;
        this.lastBreak = -Infinity;
      } else {
        let nearest = Infinity,
          target = 0;
        for (const p of f.players) {
          if (!p.online || !p.lives) continue;
          const dx = p.x - boss.x,
            dy = p.y - boss.y,
            r = dx * dx + dy * dy;
          if (r < nearest) {
            nearest = r;
            target = dx / Math.sqrt(r + 1);
          }
        }
        this.gaze += (target - this.gaze) * 0.32;
        if(d.stage===1 && now-this.volleyAt>650 && f.shots.some(b=>
          b.owner===255 && (b.x-boss.x)**2+(b.y-boss.y)**2<75**2))
          this.volleyAt=now;
      }
      let cue;
      for (const p of f.players) {
        const before = old.players[p.id];
        if (!before || !p.splash || p.splash <= before.splash) continue;
        this.add(
          {
            at: now,
            pilot: p.id,
            x: p.x,
            y: p.y,
            kind: d ? "violet" : "tomato",
            size: 130,
          },
          light,
        );
        if (me === p.id || me < 0) cue = "tomato";
      }
      if (d && !quiz) {
        const strikes = contacts(f, old);

        for (const before of previous.enemies) {
          const id = before.id,
            e = d.enemies.find((n) => n.id === id);
          const gone = !e;
          // A departing boss or dismissed guard is not a kill.
          if (gone && ((!id && !d.burst) || id >= 40 || (id >= 30 && !boss)))
            continue;
          const targets = strikes.get(id);
          const protectedTarget =
            !gone &&
            (id >= 40 ||
              (!id &&
                ((before.flags | e.flags) & 6 ||
                  d.barrier ||
                  previous.barrier)));
          const damaged =
            gone ||
            e.health < before.health ||
            (e.flags & 1 &&
              (!(before.flags & 1) || (!protectedTarget && targets?.length)));
          const blocked = !damaged && protectedTarget;
          if (!damaged && !(targets?.length && blocked)) continue;
          if (!id && e && !light) {
            const end = level(d.stage, e.health);
            for (let j = level(d.stage, before.health); j < end; j++) {
              const part = this.fleet[d.stage - 1]?.pieces[j];
              if (!part) continue;
              const at = Math.max(
                now,
                this.lastBreak + patterns[d.stage - 1].delay,
              );
              this.lastBreak = at;
              this.chips.push({ part, at, index: j, released: false });
              if (at === now) {
                this.release(before, d, now);
                cue = "break";
              }
            }
          }
          const guard =
            blocked &&
            id < 40 &&
            ((before.flags | e.flags) & 4 || d.barrier || previous.barrier);
          // Close-range throws can start and finish inside one snapshot. Use
          // a scoring pilot's bearing if available, otherwise pulse above the eyes.
          let fallback;
          if (!targets?.length && !gone) {
            let nearest = Infinity;
            for (const p of f.players) {
              if (!p.online || !(p.score > old.players[p.id]?.score)) continue;
              const r = (p.x - e.x) ** 2 + (p.y - e.y) ** 2;
              if (r < nearest) {
                nearest = r;
                fallback = {
                  angle: Math.atan2(p.y - e.y, p.x - e.x),
                  owner: p.id,
                };
              }
            }
          }
          const count = gone
            ? 1
            : Math.min(light ? 1 : 4, targets?.length || 1);
          for (let j = 0; j < count; j++) {
            const shot = targets?.[j] || fallback,
              angle = shot?.angle ?? 0;
            const kind = blocked
              ? guard
                ? "shield"
                : "violet"
              : shot?.super
                ? "gold"
                : "tomato";
            const x = before.drawX ?? before.x,
              y = before.drawY ?? before.y;
            this.add(
              {
                at: now,
                x,
                y,
                enemy: gone ? null : id,
                destroyed: gone && !!id,
                angle,
                center: !shot || gone,
                kind,
                guard,
                splat: !blocked && !gone,
                size: gone
                  ? id
                    ? 153
                    : 300
                  : !id
                    ? shot?.super
                      ? 166
                      : 125
                    : 92,
              },
              light,
            );
            if (!id && !gone && !light && j === 0) {
              if (!blocked && (!this.kick?.fracture || now - this.kick.at > 250))
                this.kick = { at: now, angle };
              if (
                !this.reaction ||
                now - this.reaction.at >= (this.reaction.break ? 470 : 320)
              )
                this.reaction = {
                  at: now,
                  side: shot ? Math.cos(angle) : this.gaze,
                  blocked,
                };
            }
            if (!cue && (shot?.owner === me || me < 0))
              cue = blocked ? "shield" : "tomato";
          }
        }
      }
      if (cue) this.play(arena, cue, now);
    }
    drawEnemy(c, e, d, sprite, x, y, size, t, light, arena) {
      if (!e.id && !light) this.release(e, d, t, arena);
      const hp = e.id >= 40 ? d.enemies[0].health : e.health;
      const damage = !e.id || e.id >= 40 ? this.visibleLevel(d.stage, hp) : -1;
      const state = this.fleet[d.stage - 1]?.states[damage];
      if (!e.id && !light && this.kick) {
        const fracture = this.kick.fracture;
        const u = Math.max(0, t - this.kick.at) / (fracture ? 250 : 175);
        if (u < 1) {
          // Only the boss recoils. Keep the camera and mouse aim steady.
          const kick = fracture
            ? 12 * Math.sin(u * Math.PI * 2.5) * (1 - u) ** 2
            : 6 * Math.sin(u * Math.PI) * (1 - u);
          x -= Math.cos(this.kick.angle) * kick;
          y -= Math.sin(this.kick.angle) * kick;
        } else this.kick = null;
      }
      if (state?.rig && !light) {
        c.save();
        c.translate(x-size/2,y-size*.385);
        c.scale(size/600,size*.77/460);
        const talking=d.rage && arena && !e.id && (!this.reaction || t-this.reaction.at>520);
        const clock=arena.frame.time+Math.min(90,Math.max(0,t-arena.received));
        const attack=FleetRules.pattern(d.stage,clock,d.rage);
        attack.end=d.stage===2?4700:d.rage?6500:5400;
        attack.phantom=!!(e.flags&2);
        attack.guard=!!(e.flags&4);
        attack.clone=e.id>=40;
        attack.volleyAge=t-this.volleyAt;
        BossArt.draw(c,state.rig,damage,t,hp,e.id?null:this.reaction,this.gaze,
          talking ? Battle.speech() : 0,false,true,attack);
        c.restore();
      } else {
      c.drawImage(
        state?.sprite || sprite,
        x - size / 2,
        y - size * 0.385,
        size,
        size * 0.77,
      );
      if (state && !light && face) {
        c.save();
        c.translate(x - size / 2, y - size * 0.385);
        c.scale(size / 600, (size * 0.77) / 460);
        const talking =
          d.rage &&
          arena &&
          !e.id &&
          (!this.reaction || t - this.reaction.at > 520);
        face.draw(
          c,
          d.stage,
          t,
          hp,
          e.id ? null : this.reaction,
          this.gaze,
          talking ? Battle.speech() : 0,
        );
        c.restore();
      }
      }
      if (!e.id && state && damage && !light && !(e.flags & 2))
        this.art?.damage(c, this.fleet[d.stage - 1].pieces, damage, d.stage, x, y, size, t);
    }
    paint(c, f, t, arena) {
      const light = arena.quiet || arena.reduced,
        d = f.defense;
      if (light || !d) this.chips.length = 0;
      for (let i = this.chips.length - 1; i >= 0; i--) {
        const chip = this.chips[i];
        if (!chip.released) continue;
        const age = Math.max(0, t - chip.at);
        const progress = this.art ? destruction.progress(age, chip.index === 0) : 1;
        if (chip.expired || progress >= 1) {
          this.chips.splice(i, 1);
          continue;
        }
        this.art.plate(c, chip, age, d.stage, progress);
      }
      for (let i = this.hits.length - 1; i >= 0; i--) {
        const h = this.hits[i],
          age = Math.max(0, t - h.at);
        if (age >= (h.splat ? 660 : 420)) {
          this.hits.splice(i, 1);
          continue;
        }
        const e =
          h.enemy != null ? d?.enemies.find((e) => e.id === h.enemy) : null;
        const anchor = e || f.players[h.pilot];
        if (h.enemy != null && !e) {
          this.hits.splice(i, 1);
          continue;
        }
        let x = anchor?.drawX ?? h.x,
          y = anchor?.drawY ?? h.y;
        if (e && !e.id && h.center) y -= 0.17 * sizeOf(e, d);
        if (e && !h.center) {
          const normal = (Math.round((h.angle * 128) / tau) + 128) % 128;
          const radius = h.guard
            ? 158
            : e.id && e.id < 40
              ? 29
              : (this.fleet[d.stage - 1]?.states[
                  this.visibleLevel(
                    d.stage,
                    e.id ? d.enemies[0].health : e.health,
                  )
                ]?.hull[normal] ?? 0.32) * sizeOf(e, d);
          x += Math.cos(h.angle) * radius;
          y += Math.sin(h.angle) * radius;
        }
        const u = age / 420;
        c.save();
        c.translate(x, y);
        if (!light && h.destroyed) this.art?.fire(c, u, 0, 0, 104);
        if (!light && h.angle) c.rotate(h.angle);
        if (h.splat && arena.assets.splat?.width) {
          const s =
            h.size *
            (light
              ? 0.46
              : 0.51 + 0.09 * Math.sin(Math.min(1, age / 190) * Math.PI));
          c.globalAlpha = Math.min(1, (660 - age) / 330) * 0.92;
          c.drawImage(arena.assets.splat, -s / 2, -s / 2, s, s);
        }
        if (u < 1) {
          const frame = arena.quiet ? 4 : Math.floor(u * frames);
          const s = h.size * (light ? 0.75 : 1);
          c.globalAlpha = arena.quiet ? (1 - u) * 0.7 : 1;
          c.drawImage(
            this.sheets[h.kind],
            tileSize * frame,
            0,
            tileSize,
            tileSize,
            -s / 2,
            -s / 2,
            s,
            s,
          );
        }
        c.restore();
      }
    }
  }
  return Effects;
})();
if (typeof module === "object") module.exports = ImpactFX;
