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
  function draw(c, stage, t, hp, reaction, gaze, speech = 0, wind = 0, roar = 0) {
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
      const squeeze = Math.max(blink, wind * (stage === 1 && side < 0 ? .95 : .35), wince * (near ? 1.35 : 0.72));
      const open = Math.max(0, 1 - squeeze);
      const slant =
        (brow + 6 * rage - 23 * panic) * (1 - shock) -
        7 * shock +
        side * smirk * 11;
      const h = 24 + roar * 7 + shock * 8 + panic * 3 - 4 * rage + breath * 1.5;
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
    const spread = 28 + roar * 12 + 9 * rage + 5 * smirk - 13 * shock + 5 * speech;
    const curve = grin * (1 - rage) + 13 * smirk - 13 * rage - 9 * wince;
    const gap =
      3 + 22 * roar + 19 * shock + 10 * wince + panic * (5 + 4 * breath) + speech * 17;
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
  // The sprite and its damage masks share a 600 x 460 coordinate system.
  // Separate the visor and crest from both sides once, never during a draw.
  const crests = [
    "M190 185L179 5H421L410 185Z",
    "M155 202L137 89L252 125L300 26L348 125L463 89L445 202Z",
    "M150 216Q300 -138 450 216Z",
    "M183 196L135 14L263 120L300 8L337 120L465 14L417 196Z",
    "M176 184L98 6L244 130L300 0L356 130L502 6L424 184Z"
  ];
  function split(state, stage, canvas, previous) {
    const {width:w,height:h} = state.sprite;
    const core = previous?.core || canvas(w,h), sides = previous?.sides || canvas(w,h);
    const mask = new Path2D("M300 96C496 96 525 366 300 386C75 366 104 96 300 96Z"+crests[stage-1]);
    const c = core.getContext("2d");
    c.clearRect(0,0,w,h);
    c.save();
    c.scale(w/600,h/460);
    c.clip(mask);
    c.drawImage(state.sprite,0,0,600,460);
    c.restore();
    const outer = sides.getContext("2d");
    outer.clearRect(0,0,w,h);
    outer.save();
    outer.drawImage(state.sprite,0,0);
    outer.globalCompositeOperation = "destination-out";
    outer.drawImage(core,0,0);
    outer.restore();
    return {core,sides};
  }

  // Anticipation, release and follow-through use the authoritative attack clock.
  function perform(c, state, stage, t, hp, hit, gaze, voice, cycle = -1) {
    const wind = clamp((cycle-1950)/1050)*clamp((3200-cycle)/200);
    const roar = clamp((cycle-2980)/145)*clamp((4050-cycle)/650);
    const beat = t*.001*(hp<25?1.3:1);
    const recoil = hit ? clamp(1-(t-hit.at)/360) : 0;
    const lean = Math.sin(beat*2+stage)*.036 + (hit?.side || 0)*recoil*.09;
    c.save();
    c.translate(300,230);
    c.rotate(lean);
    const breath = .018*Math.sin(beat*3.7+stage) + .055*roar - .04*wind;
    c.scale(1-breath*.45,1+breath);
    c.translate(-300,-230);
    const layers=state.layers;
    if (layers) {
      const {width:w,height:h}=layers.sides;
      for(let side=-1;side<=1;side+=2) {
        const wave = Math.sin(beat*4+side);
        let turn, stretch=1, lift=0;
        switch(stage) {
          case 1: // Flutter in unison, then flare out.
            turn=.16*Math.sin(beat*15)+.18*wind-.2*roar;
            stretch=.87+.13*Math.cos(beat*15)+.08*roar;
            break;
          case 2: // Stagger the fists before the charge.
            turn=.07*wave-.31*wind+.24*roar;
            lift=10*wave-27*wind+16*roar;
            break;
          case 3:
            turn=.095*wave+.14*roar;
            lift=17*Math.sin(beat*3+side*1.5);
            break;
          case 4:
            turn=.045*wave+.055*wind*Math.sin(beat*28)-.17*roar;
            stretch=1-.09*wind+.09*roar;
            break;
          default:
            turn=.07*wave+.24*wind-.25*roar;
            stretch=1-.12*wind+.06*roar;
        }
        const pivot=300+side*117;
        c.save();
        c.translate(pivot,230+lift);
        c.rotate(side*turn);
        c.scale(stretch,1);
        c.drawImage(layers.sides,side<0?0:w/2,0,w/2,h,(side<0?0:300)-pivot,-230,300,460);
        c.restore();
      }
    }
    c.drawImage(layers?.core || state.sprite,0,0,600,460);
    draw(c,stage,t,hp,hit,gaze,voice,wind,roar);
    c.restore();
  }
  return { draw, speech, split, perform };
})();
if (typeof module === "object") module.exports = BossFace;
