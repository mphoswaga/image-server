// Local artwork for Earth Defenders. Everything runs on presentation time.
// Bake the expensive gradients, fire and smoke once, during fleet preparation.
const Destruction = (() => {
  const tau = 2 * Math.PI;
  const colors = ["#ffa8ff", "#ffbb50", "#65ffe3", "#91d7ff", "#ff5987"];
  const clamp = (u) => Math.max(0, Math.min(1, u));
  const out = (u) => 1 - (1 - clamp(u)) ** 3;

  function circle(c, x, y, r, color) {
    c.fillStyle = color;
    c.beginPath();
    c.arc(x, y, r, 0, tau);
    c.fill();
  }

  // Each cell is drawn in a common -100..100 coordinate space.
  function atlas(canvas, size, count, draw) {
    const tile = canvas(Math.min(5, count) * size, Math.ceil(count / 5) * size);
    const c = tile.getContext("2d");
    for (let i = 0; i < count; i++) {
      c.save();
      c.translate((i % 5 + 0.5) * size, (Math.floor(i / 5) + 0.5) * size);
      c.scale(size / 200, size / 200);
      draw(c, i / count);
      c.restore();
    }
    return (ctx, u, x, y, w, h = w) => {
      if (u < 0 || u >= 1) return;
      const i = Math.floor(u * count);
      ctx.drawImage(tile, i % 5 * size, Math.floor(i / 5) * size, size, size,
        x - w / 2, y - h / 2, w, h);
    };
  }

  function glow(c) {
    const g = c.createRadialGradient(0, 0, 0, 0, 0, 98);
    g.addColorStop(0, "#fffceb");
    g.addColorStop(0.13, "#fff376");
    g.addColorStop(0.36, "#ff8124bb");
    g.addColorStop(0.66, "#ff296044");
    g.addColorStop(1, "#fc185800");
    circle(c, 0, 0, 98, g);
  }

  // Inked lobes with cool outer smoke, hot rims and a contracting white core.
  function blast(c, u) {
    const spread = out(2 * u + 0.06);
    c.globalAlpha = clamp(2 - 2 * u);
    for (let j = 0; j < 9; j++) {
      const a = j * tau / 9 + 0.44 * u;
      const r = spread * (32 + (j * 7) % 16);
      const x = Math.cos(a) * r, y = Math.sin(a) * r - 21 * u * u;
      const p = (20 + j * 13 % 10) * spread * (1 - u ** 3);
      circle(c, x, y, p, "#28163f");
      circle(c, x, y - 2, p * 0.88, u < 0.4 ? "#ff6235" : "#965676");
      circle(c, x * 1.03, y + 1, p * 0.75, "#493262");
    }
    c.globalAlpha = clamp((0.8 - u) * 4);
    glow(c);
    for (let j = 0; j < 7; j++) {
      const a = j * tau / 7 - 0.25 * u;
      const r = spread * (24 + (j * 5) % 14);
      const x = Math.cos(a) * r, y = Math.sin(a) * r - 12 * u;
      const p = (24 + j * 11 % 13) * out(5 * u + 0.15) * clamp(1 - u * 1.22);
      circle(c, x, y, p, "#ff4924");
      circle(c, x * 0.95, y - 2, p * 0.83, "#ffac20");
      circle(c, x * 0.87, y - 3, p * 0.59, "#fff283");
    }
    const core = 46 * clamp(1 - u * 1.8);
    circle(c, 0, 0, core, "#fff071");
    c.beginPath();
    for (let j = 0; j < 24; j++) {
      const r = core * (j % 2 ? 0.58 : 1.15 + (j * 7 % 9) / 11);
      c.lineTo(r * Math.cos(j * tau / 24), r * Math.sin(j * tau / 24));
    }
    c.fillStyle = "#fffdea";
    c.fill();
  }

  function plume(c, u) {
    const w = u * tau;
    for (let j = 0; j < 5; j++) {
      const p = (u + j / 5) % 1;
      const x = 19 * p * Math.sin(w + j * 1.7), y = 53 - 119 * p;
      c.globalAlpha = 0.85 * (1 - p);
      circle(c, x, y, 14 + 18 * p, "#302248");
      circle(c, x - 4, y - 5, 11 + 12 * p, "#916383");
    }
    c.globalAlpha = 1;
    c.translate(0, 52);
    c.scale(0.52, 0.48);
    glow(c);
    for (let i = 0; i < 3; i++) {
      c.fillStyle = ["#ff4623", "#ffb21a", "#fffbb0"][i];
      const h = (154 + 28 * Math.sin(2 * w)) * (1 - i * 0.3);
      c.beginPath();
      c.moveTo(-32, 0);
      c.quadraticCurveTo(-41, -h * 0.36, 15 * Math.cos(w), -h);
      c.quadraticCurveTo(42, -h * 0.3, 32, 0);
      c.arc(0, 0, 32, 0, Math.PI);
      c.fill();
      c.scale(0.68, 1);
    }
  }

  // Only the first plate lingers for 220 ms. Its trajectory is continuous
  // and independent of frame rate, collisions, input and the room clock.
  function progress(age, first) {
    if (!first) return clamp(age / 1080);
    if (age < 145) return 0.21 * out(age / 145);
    if (age < 365) return 0.21 + 0.02 * (age - 145) / 220;
    const u = clamp((age - 365) / 1280);
    return 0.23 + 0.77 * u * (0.16 + 0.84 * u);
  }

  function ring(c, x, y, u, radius, color) {
    if (u < 0 || u >= 1) return;
    c.save();
    c.translate(x, y);
    c.scale(1, 0.78);
    c.globalAlpha *= (1 - u) ** 2;
    c.beginPath();
    c.arc(0, 0, radius * out(u), 0, tau);
    c.lineWidth = 12 - 9 * u;
    c.strokeStyle = color;
    c.stroke();
    c.lineWidth = 3 - 2 * u;
    c.strokeStyle = "#fff";
    c.stroke();
    c.restore();
  }

  // A short branching discharge. Keep it outside the eyes and the aiming area.
  function arc(c, dx, dy, seed, color) {
    c.beginPath();
    c.moveTo(0, 0);
    for (let i = 1; i < 7; i++) {
      const q = i / 7, bend = Math.sin(seed + i * 13.9) * 0.15;
      const x = dx * q - dy * bend, y = dy * q + dx * bend;
      c.lineTo(x, y);
      if (i === 3) {
        c.lineTo(x + dx * 0.16 + dy * 0.28, y + dy * 0.16 - dx * 0.28);
        c.moveTo(x, y);
      }
    }
    c.lineTo(dx, dy);
    c.lineJoin = "round";
    c.strokeStyle = color;
    c.lineWidth = 5;
    c.stroke();
    c.strokeStyle = "#fff";
    c.lineWidth = 1.6;
    c.stroke();
  }

  function prepare(canvas) {
    const fire = atlas(canvas, 176, 20, blast);
    const vent = atlas(canvas, 88, 15, plume);
    const flare = atlas(canvas, 96, 1, glow);

    function damage(c, parts, n, stage, x, y, size, t) {
      const heat = 58 + 9 * n;
      for (let i = 0; i < n; i++) {
        const p = parts[i], phase = t + i * 571;
        c.save();
        c.translate(x + p.edgeX * size, y + p.edgeY * size);
        c.rotate(p.side * (p.upper ? 0.7 : 1.24));
        vent(c, (phase % 635) / 635, 0, -heat * 0.26, heat, heat);
        // Three embers cool as they drift away from each live seam.
        for (let j = 0; j < 3; j++) {
          const v = (phase + j * 277) % 831 / 831;
          const k = 3.6 * (1 - v);
          c.fillStyle = v < 0.45 ? "#fff593" : "#ff7831";
          c.fillRect(v * Math.sin(j * 2 + i) * 25, -v * heat * 1.1, k, 1.7 * k);
        }
        if (phase % 1780 < 160)
          arc(c, p.side * 22, -heat * 0.72, Math.floor(phase / 50), colors[stage - 1]);
        c.restore();
      }
    }

    function plate(c, chip, age, stage, u) {
      const { part: p, x, y, size, index } = chip;
      const first = index === 0;
      const sx = x + size * p.edgeX, sy = y + size * p.edgeY;
      const vx = p.side * (p.upper ? 216 : 184), vy = p.upper ? -283 : -164;
      const px = x + size * p.x, py = y + size * p.y;
      const dx = px + vx * u, dy = py + vy * u + 490 * u * u;
      const color = colors[stage - 1];
      c.save();
      c.globalAlpha *= clamp((1 - u) * 3.3);
      ring(c, sx, sy, age / (first ? 550 : 390), first ? 146 : 104, color);
      // Sample the same parabola backwards for a short wake, no particle list.
      for (let j = 3; j > 0; j--) {
        const v = Math.max(0, u - j * 0.034);
        const w = (1 - u) * (83 - j * 14);
        flare(c, 0, px + vx * v, py + vy * v + 490 * v * v, w);
      }
      c.save();
      c.translate(dx, dy);
      if (age > 120) {
        c.save();
        c.rotate(Math.atan2(vy + 980 * u, vx) - Math.PI / 2);
        const tail = (first ? 104 : 80) * (1 - 0.5 * u);
        vent(c, age % 390 / 390, 0, -tail * 0.42, tail * 0.8, tail);
        c.restore();
      }
      c.rotate(p.side * u * (p.upper ? 5.9 : -4.2));
      const scale = size * (1 - 0.48 * u);
      const w = scale * (p.widthRatio ?? .4), h = scale * (p.heightRatio ?? .432);
      c.drawImage(p.chip, -w / 2, -h / 2, w, h);
      c.restore();
      if (age > 85 && age < (first ? 365 : 225)) {
        c.save();
        c.translate(sx, sy);
        arc(c, dx - sx, dy - sy, Math.floor(age / 55), color);
        c.restore();
      }
      fire(c, age / (first ? 690 : 495), sx, sy, first ? 161 : 125);
      // A fan of angular hot metal sprays away from the broken edge.
      for (let j = 0; j < (first ? 10 : 6); j++) {
        const v = u * (1.06 + (j % 4) * 0.24);
        if (v >= 1) continue;
        const a = (j * 2.4 + index) % 2.8 - 1.65;
        const r = v * (132 + j * 43 % 135);
        const k = (1 - v) * (5 + j % 4);
        c.save();
        c.translate(sx + p.side * Math.cos(a) * r, sy + Math.sin(a) * r + v * v * 225);
        c.rotate(a + p.side * v * 9);
        c.fillStyle = j % 2 ? color : "#ff9c36";
        c.beginPath();
        c.moveTo(-k, 0);
        c.lineTo(0, -k * 0.7);
        c.lineTo(k * 1.7, k * 0.4);
        c.fill();
        c.fillStyle = "#fffdc2";
        c.fillRect(-k, -1, k * 1.9, 1.6);
        c.restore();
      }
      c.restore();
    }

    return { fire, damage, plate, finale: makeFinale(canvas, fire, flare) };
  }

  // Radial fractured edges shared by adjacent shards. Cut the frozen expression
  // and remaining armour together, once per defeat, into one reusable tile.
  function makeFinale(canvas, fire, flare) {
    let shards;
    return (ship, stage) => {
      const color = colors[stage - 1];
      shards ??= canvas(5 * 220, 2 * 200);
      const g = shards.getContext("2d");
      g.clearRect(0, 0, shards.width, shards.height);
      const seams = Array.from({ length: 10 }, (_, i) => {
        const angle = (i + 0.17 * Math.sin(4 * i)) * tau / 10;
        const x = Math.cos(angle), y = Math.sin(angle);
        return [[0, 0], [36 * x, 36 * y], [52 * x - y * 11, 52 * y + x * 11],
          [62 * x, 62 * y], [216 * x, 216 * y]];
      });
      const pieces = seams.map((seam, i) => {
        const a = (i + 0.5) * tau / 10;
        const x = Math.cos(a), y = Math.sin(a);
        const sx = (i % 5) * 220, sy = Math.floor(i / 5) * 200;
        g.save();
        g.beginPath();
        g.rect(sx, sy, 220, 200);
        g.clip();
        g.translate(sx + 110 - x * 68, sy + 100 - y * 48);
        g.beginPath();
        for (const [px, py] of [...seam, ...seams[(i + 1) % 10].slice().reverse()])
          g.lineTo(px, py);
        g.closePath();
        g.clip();
        g.drawImage(ship, -160, -123, 320, 246);
        g.globalCompositeOperation = "source-atop";
        g.strokeStyle = "#ff7043";
        g.lineWidth = 9;
        g.stroke();
        g.strokeStyle = "#fff8a7";
        g.lineWidth = 4;
        g.stroke();
        g.restore();
        return { x, y, sx, sy, speed: 212 + i * 67 % 145, spin: (i % 2 ? 1 : -1) * (3 + i % 5) };
      });

      return (c, time) => {
        const age = time - 0.66;
        c.save();
        c.translate(480, 254);
        if (age < 0) {
          // Build pressure. Light climbs out through the side fractures first.
          const k = 0.64 + 0.36 * out(time / 0.44);
          const charge = clamp(time / 0.66);
          flare(c, 0, 0, 0, 540 * charge);
          c.save();
          c.scale(k, k);
          c.translate(4 * charge * Math.sin(65 * time), 3 * charge * Math.sin(81 * time));
          c.drawImage(ship, -160, -123, 320, 246);
          c.restore();
        } else {
          ring(c, 0, 0, age / 0.86, 342, color);
          ring(c, 0, 0, (age - 0.09) / 0.68, 252, "#ffb24c");
          for (const p of pieces) {
            const u = age * p.speed;
            c.save();
            c.globalAlpha = clamp((1.13 - age) * 2.5);
            c.translate(p.x * (68 + u), p.y * (48 + u * 0.65) + age * (355 * age - 155));
            c.rotate(age * p.spin);
            c.scale(1 - age * 0.52, 1 - age * 0.52);
            c.drawImage(shards, p.sx, p.sy, 220, 200, -110, -100, 220, 200);
            c.restore();
          }
        }
        fire(c, (time - 0.18) / 0.56, -85, -39, 156);
        fire(c, (time - 0.37) / 0.58, 80, 29, 181);
        fire(c, (time - 0.49) / 0.5, 40, -61, 113);
        fire(c, age / 1.08, 0, 0, 435);
        if (age > -0.16 && age < 0.46) {
          const k = 1 - Math.abs(age / (age < 0 ? 0.16 : 0.46));
          flare(c, 0, 0, 0, 940 * k, 125 * k);
        }
        if (age > 0 && age < 1) {
          c.globalAlpha = 1 - age * age;
          for (let j = 0; j < 38; j++) {
            const a = j * 2.4, r = out(age) * (158 + j * 83 % 267);
            c.save();
            c.translate(Math.cos(a) * r, Math.sin(a) * r * 0.72 + 118 * age * age);
            c.rotate(a);
            const w = (1 - age) * (25 + j % 5 * 10);
            c.fillStyle = j % 2 ? color : "#ffb646";
            c.fillRect(-w, -2, w, 4);
            c.fillStyle = "#fffae3";
            c.fillRect(-w / 2, -1, w / 2, 2);
            c.restore();
          }
        }
        c.restore();
      };
    };
  }
  return { prepare, progress };
})();
if (typeof module === "object") module.exports = Destruction;
