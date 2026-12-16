// Original fleet visor coordinates. Keep the baked eyes in the SVG as a
// fallback and draw over only the inside of the visor in animated scenes.
const BossFace = (() => {
  const traits = [
    // Eye colour, brow slant, pupil width, grin, blink interval in ms.
    ["#74ffeb", 10, 12, 12, 3020],
    ["#fff28d", 16, 14, -8, 3900],
    ["#8bffff", 7, 7, 8, 4430],
    ["#fff28d", 18, 10, 0, 2710],
    ["#ffc875", 14, 6, 13, 3550],
  ];
  const clamp = (n) => Math.max(0, Math.min(1, n));
  const ink = "#190d48";
  function oval(c, x, y, w, h, color) {
    c.beginPath();
    c.ellipse(x, y, w, h, 0, 0, Math.PI * 2);
    c.fillStyle = color;
    c.fill();
  }

  // One flinch per volley. The eye facing the impact closes first, then
  // both spring wide and settle. A blocked hit earns a crooked smile.
  function draw(c, stage, t, hp, reaction, gaze, speech = 0) {
    const [color, brow, pupil, grin, period] = traits[stage - 1];
    const age = reaction ? Math.max(0, t - reaction.at) : Infinity;
    const strength = reaction?.break ? 1 : 0.72;
    const fade = clamp(1 - age / 610);
    const smirk = reaction?.blocked ? fade : 0;
    const wince = smirk ? 0 : strength * clamp((175 - age) / 105);
    const shock = smirk
      ? 0
      : strength * clamp((age - 95) / 120) * clamp((540 - age) / 180);
    const rage = clamp((58 - hp) / 20);
    const panic = clamp((25 - hp) / 12);
    const phase = (t + stage * 427) % period;
    const blink = age < 620 ? 0 : clamp(1 - Math.abs(phase - 95) / 85);
    const look = gaze ?? Math.sin(t * 0.0017 + stage);
    const direction = look + ((reaction?.side ?? look) - look) * fade;
    const breath = Math.sin(t * (0.003 + 0.005 * panic) + stage);
    c.save();
    c.fillStyle = ink;
    c.beginPath();
    c.moveTo(187, 218);
    c.lineTo(413, 218);
    c.quadraticCurveTo(424, 315, 300, 315);
    c.quadraticCurveTo(176, 315, 187, 218);
    c.fill();
    if (stage === 5) {
      oval(c, 300, 134, 38, 34, "#1d092b");
      oval(
        c,
        300 + direction * 13,
        134,
        13 + 5 * shock,
        31 * (1 - blink) + 1,
        "#ff456a",
      );
      oval(c, 300 + direction * 13, 134, 4, 20 * (1 - blink) + 1, "#ffda73");
    }
    c.lineCap = "round";
    for (let side = -1; side <= 1; side += 2) {
      const near = (reaction?.side ?? 0) * side > 0;
      const squeeze = Math.max(blink, wince * (near ? 1.35 : 0.72));
      const open = Math.max(0, 1 - squeeze);
      const slant =
        (brow + 6 * rage - 23 * panic) * (1 - shock) -
        7 * shock +
        side * smirk * 11;
      const h = 24 + shock * 8 + panic * 3 - 4 * rage + breath * 1.5;
      c.save();
      c.translate(
        300 + side * 63 + direction * 3,
        250 + breath * 2 + side * smirk * 3,
      );
      c.scale(-side, 1);
      if (open < 0.22) {
        c.strokeStyle = color;
        c.lineWidth = 9;
        c.beginPath();
        c.moveTo(-31, -9);
        c.lineTo(24, 0);
        c.lineTo(-28, 11);
        c.stroke();
      } else {
        c.scale(1, open);
        c.beginPath();
        c.moveTo(-41, -h - slant * 0.65);
        c.quadraticCurveTo(-4, -h - 5, 40, -h + slant * 1.7);
        c.bezierCurveTo(35, h + 6, -41, h + 25, -41, -h - slant * 0.65);
        c.fillStyle = rage && !panic ? "#ffab55" : color;
        c.fill();
        c.clip();
        const px = -2 - side * direction * 12;
        const py = -1 + slant * 0.18 + 3 * Math.sin(t * 0.002);
        oval(c, px, py, pupil + 2 - shock * 3, 18 - 5 * shock, ink);
        oval(c, px - 4, py - 7, 4.5, 5, "white");
      }
      c.restore();
    }
    const spread = 28 + 9 * rage + 5 * smirk - 13 * shock + 5 * speech;
    const curve = grin * (1 - rage) + 13 * smirk - 13 * rage - 9 * wince;
    const gap =
      3 + 19 * shock + 10 * wince + panic * (5 + 4 * breath) + speech * 17;
    c.translate(300 + direction * 5, 296 + breath * 1.4);
    c.beginPath();
    c.moveTo(-spread, -curve / 2);
    c.quadraticCurveTo(-4, curve - gap, spread, -curve / 2 - 3 * smirk);
    c.quadraticCurveTo(0, curve + gap, -spread, -curve / 2);
    c.fillStyle = "#570e53";
    c.fill();
    c.lineWidth = 6;
    c.strokeStyle = "#ff9cf9";
    c.stroke();
    if (gap > 9) {
      c.clip();
      oval(
        c,
        0,
        curve * 0.25 + gap * 0.43,
        spread * 0.68,
        gap * 0.26,
        "#ff568f",
      );
      if (stage === 5 || stage === 2) {
        c.fillStyle = "#fff5cb";
        for (const x of [-spread * 0.54, spread * 0.54]) {
          c.beginPath();
          c.moveTo(x - 7, -22);
          c.lineTo(x, 4);
          c.lineTo(x + 7, -22);
          c.fill();
        }
      }
    }
    c.restore();
  }
  // Stylised syllables only. No microphone, analyser or extra audio stream.
  function speech(voice) {
    if (!voice || voice.paused || voice.ended) return 0;
    const s = voice.currentTime;
    return Math.abs(Math.sin(s * 16) * 0.65 + Math.sin(s * 27) * 0.35);
  }
  return { draw, speech };
})();
if (typeof module === "object") module.exports = BossFace;
