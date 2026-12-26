// Camera space is 1200 × 675. Everything, including the secondary motion,
// can be evaluated at an arbitrary time after a pause, join or skipped frame.
const Adventure = (() => {
  const { sin: S, cos: C, PI, abs, max, min } = Math,
    tau = 2 * PI;
  const { ease, sky, earth, ship, lantern } = LanternArt;
  const cue = (t, a, b) => ease((t - a) / (b - a));
  const beat = (t, a, b, d) => cue(t, a, b) * cue(t, d, b);
  const mix = (a, b, u) => a + (b - a) * u;
  const ink = "#151331",
    hair = "#252048",
    rim = "#ffbf89",
    sun = "#fff2b5",
    ice = "#84faff";
  const gems = ["#ffb4f1", "#ffce6d", "#65ffe1", "#caa8ff", "#ff646f"];
  let c, t, art, soft;
  function begin(ctx, time, images, quiet) {
    c = ctx;
    t = time;
    art = images;
    soft = quiet;
    c.lineJoin = "round";
    c.lineCap = "round";
  }
  function place(x, y, s = 1, a = 0, sy = s) {
    c.save();
    c.translate(x, y);
    if (a) c.rotate(a);
    c.scale(s, sy);
  }
  function end() {
    c.restore();
  }
  function rect(x, y, w, h, color) {
    c.fillStyle = color;
    c.fillRect(x, y, w, h);
  }
  function p(path, color, line, w = 3) {
    LanternArt.fill(c, path, color, line, w);
  }
  function o(x, y, w, h, color) {
    LanternArt.oval(c, x, y, w, color, h);
  }
  function glow(x, y, r, col) {
    LanternArt.glow(c, x, y, r, col);
  }
  function grad(y, h, ...colors) {
    return LanternArt.shade(c, y, h, ...colors);
  }
  function line(x, y, u, v, col, w = 2) {
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(u, v);
    c.strokeStyle = col;
    c.lineWidth = w;
    c.stroke();
  }
  function ring(x, y, w, h, col, l = 2) {
    c.beginPath();
    c.ellipse(x, y, w, h, 0, 0, tau);
    c.strokeStyle = col;
    c.lineWidth = l;
    c.stroke();
  }
  function shine(x, y, r, color) {
    if (r <= 0.01) return;
    glow(x, y, r, color + "85");
    place(x, y, r / 100, t * 0.35);
    p("M0 -85L6 -7L70 0L6 6L0 85L-6 6L-70 0L-6 -7Z", "#fffbe1");
    end();
  }
  function dust(color, dir = 1, n = 42) {
    for (let i = 0; i < (soft ? 10 : n); i++) {
      const u = (t * (0.056 + 0.006 * (i % 6)) + i * 0.618) % 1,
        x = ((((i * 119 + 130 * t * dir) % 1460) + 1460) % 1460) + 40 * S(u * 7) - 120;
      const y = 635 - 660 * u,
        r = ((i % 5) + 1) * S(u * PI);
      if (i % 8 === 0) shine(x, y, 6 * r, color);
      else line(x, y, x + r * dir, y - r * 0.65, color, max(0.1, r * 0.74));
    }
  }
  function impact(x, y, k, col) {
    if (k <= 0 || k >= 1) return;
    const e = 1 - (1 - k) ** 3;
    ring(x, y, 40 + 430 * e, 20 + 142 * e, col, 12 * (1 - k));
    for (let j = 0; j < 34; j++) {
      const a = j * 2.4,
        r = e * (170 + ((j * 137) % 600)),
        d = 42 * (1 - k) + r;
      line(x + r * C(a), y + 0.72 * r * S(a), x + d * C(a), y + 0.72 * d * S(a), j % 3 ? col : sun, 1 + (j % 4));
    }
    glow(x, y, 430 * (1 - k), col + "b0");
  }
  function speed(x, y, col, force = 1) {
    if (soft || force < 0.01) return;
    for (let i = 0; i < 52; i++) {
      const r = 260 + ((t * 1250 + i * 73) % 540),
        d = r + ((i % 7) * 30 + 45) * force;
      const a = i * 2.4;
      line(x + C(a) * r, y + 0.68 * S(a) * r, x + C(a) * d, y + 0.68 * S(a) * d, col, i % 4 ? 1 : 3);
    }
  }
  // Arcs of light, atmospheric perspective, aerial cables and a moving train.
  function town(light, move = 0) {
    rect(0, -400, 1200, 1600, grad(-80, 780, "#10113c", "#554da4", "#f37894", "#ffd482", "#442365"));
    glow(885, 248, 303, "#ffae6cae");
    o(885, 248, 92, 92, sun);
    for (let i = 0; i < 23; i++) {
      const x = ((i * 477 + 14 * t + move * 0.16) % 1810) - 320,
        y = 34 + ((i * 119) % 256);
      place(x, y, 0.35 + (i % 6) * 0.14, -0.05);
      p(
        "M-160 12Q-60 3 -38 -9Q-12 -44 16 -22Q46 -65 84 -23L101 -19Q133 -27 151 -12L280 -9L98 4L132 6Z",
        i % 3 ? "#9282ce" : "#ffc1aa",
      );
      p("M-160 12L248 -8L92 8L107 11L-41 16Z", "#ffd3ad");
      end();
    }
    p("M0 362L180 260L224 299L367 223L546 341L694 267L818 338L1027 211L1200 294V600H0Z", "#a95787");
    rect(0, -300, 1200, 1400, "rgba(11,15,58," + 0.76 * (1 - light) + ")");
    for (let j = 0; j < 3; j++) {
      const step = 56 + j * 27;
      for (let i = 0; i < 26; i++) {
        const x = ((i * step + move * (0.3 + j * 0.35)) % (26 * step)) - step;
        const y = 278 + 69 * j + ((i * 91 + j * 28) % 121) - 93 * (i % 7 === 3);
        rect(x, y, step + 1, 420, ["#594179", "#30295b", "#191939"][j]);
        rect(x + 6, y - 11, step * 0.34, 12, ["#594179", "#30295b", "#191939"][j]);
        if (i % 3 === 0) line(x + 15, y, x + 15, y - 43, "#30295b");
        rect(x, y, 4, 350, light > 0.6 ? "#da7491" : "#403361");
        if (light > (x + 200) / 1590)
          for (let k = 0; k < 7; k++)
            rect(
              x + 11 + (k % 3) * step * 0.25,
              y + 12 + 12 * Math.floor(k / 3),
              step * 0.16,
              4,
              k % 3 ? sun : "#ff9b64",
            );
      }
    }
    rect(0, 490, 1200, 23, ink);
    for (let j = 0; j < 6; j++) {
      const x = ((t * 185 + move * 1.4 + 171 * j) % 2240) - 600;
      rect(x, 453, 168, 37, "#32284e");
      rect(x, 453, 168, 3, rim);
      for (let k = 0; k < 7; k++) rect(x + 7 + 22 * k, 462, 15, 13, light > 0.5 ? sun : "#514b7e");
    }
    for (let i = 0; i < 4; i++)
      p(
        [
          "M-40 30 Q415 215 1270 52",
          "M-40 37 Q415 226 1270 70",
          "M-40 90 Q550 231 1270 92",
          "M-40 44 Q440 322 1270 145",
        ][i],
        null,
        "#1e1839",
        i === 1 ? 5 : 2,
      );
  }
  function roof(m) {
    rect(-10, 490, 1220, 470, grad(490, 204, "#645079", "#171a38"));
    for (let i = 0; i < 14; i++) {
      const x = ((i * 116 + m) % 1624) - 124;
      rect(x, 342, 7, 152, ink);
      line(x, 490, x * 2 - 600, 790, "#a087a74a", 3);
    }
    rect(0, 338, 1200, 10, ink);
    rect(0, 338, 1200, 2, rim);
    rect(0, 394, 1200, 4, ink);
  }
  function star(x, y, k = 1) {
    glow(x, y, 125 * k, "#ffac38c9");
    place(x, y, k, 0.11 * S(t * 4));
    lantern(c, t);
    end();
    shine(x + 4, y - 5, 23 * k, sun);
  }
  // Hand-built cel layers. The gaze leads the head. Lids, irises, jaw, fringe,
  // scarf, wrists and coat tails are independent, even in the close-ups.
  let eyeMask, faceMask;
  function eye(side, gaze, blink, resolve, worry, sol) {
    place(side * 39, 4, side, 0, 1);
    const opening = max(0.035, (1 - blink) * (1 - 0.38 * resolve + 0.18 * worry));
    place(0, 0, 1, 0.22 * worry - 0.24 * resolve, opening);
    const shape = "M-23 -4Q-8 -29 19 -16L26 -11Q26 23 1 22Q-19 21 -23 -4Z";
    p(shape, "#fff9f1");
    c.save();
    c.clip((eyeMask ??= new Path2D(shape)));
    const x = gaze * side * 9 - 1,
      y = -3 + worry * 3;
    o(x, y, 16, 25, ink);
    o(
      x,
      y,
      13,
      22,
      grad(-15, 35, sol ? "#1d224e" : "#5c202f", sol ? "#1c91b0" : "#db5434", sol ? ice : "#ffd46a"),
    );
    o(x, y - 2, 7, 15, ink);
    o(x - 6 * side, y - 6, 5, 6, "white");
    o(x + 7 * side, y + 8, 2.5, 3, "white");
    p("M-30 -24H30V-3Q-4 -13 -30 6Z", "#29205548");
    end();
    p("M-25 -2Q-11 -27 17 -19L31 -23L26 -16L35 -18L24 -7Q19 -17 2 -16Q-14 -15 -25 -2Z", ink);
    p("M6 22Q19 21 23 13", null, "#592841", 2);
    end();
    if (blink > 0.6) p("M-22 2Q2 10 27 -3", null, ink, 5);
    place(0, -32 - 6 * worry, 1, 0.39 * worry - 0.38 * resolve, 1);
    p("M-25 1Q-1 -10 23 0Q3 -3 -22 6Z", ink);
    end();
    for (let j = 0; j < 3; j++) line(10 + j * 5, 27, 7 + j * 5, 33, "#d77469", 1.6);
    end();
  }
  function head(sol, turn, mood, smile, voice, wind) {
    const worry = max(0, -mood),
      resolve = max(0, mood);
    const blink = beat((t + 0.1) % 3.27, 1.06, 1.15, 1.25);
    const hue = sol ? "#bc674e" : "#ffd1a4",
      shade = sol ? "#78374a" : "#ed9076";
    if (sol) {
      o(0, -14, 131, 147, ink);
      o(0, -17, 125, 138, "#a0b6cf");
      o(0, -28, 122, 128, "#fff4df");
      o(0, -5, 112, 120, "#27335a");
      p("M-59 -133Q0 -153 64 -131L45 -101H-39Z", "#ff6847", ink);
      p("M-24 -132L16 -132L1 -116Z", sun);
    } else {
      place(-64, -48, 1, 0.18 + 0.11 * S(5 * t));
      p(
        "M0 11Q-70 -41 -142 -2Q-184 30 -215 18Q-181 58 -143 35L-157 52Q-71 45 -62 15Q-91 58 -125 65Q-21 66 0 11Z",
        hair,
        ink,
        4,
      );
      end();
      o(0, -9, 112, 122, hair);
    }
    for (const side of [-1, 1]) {
      place(side * 92, 12, side, 0, 1);
      o(0, 0, 20, 26, ink);
      o(0, 0, 17, 23, shade);
      if (sol) {
        o(17, -3, 24, 46, ink);
        o(20, -5, 20, 37, "#6281a4");
        rect(15, -24, 10, 33, ice);
      } else {
        o(5, 19, 6, 7, sun);
        line(5, 26, 5, 40, rim);
        o(5, 42, 4, 6, "#5ae2e6");
      }
      end();
    }
    const face = "M-86 -60Q-101 -22 -84 34Q-80 70 -10 97Q0 102 10 97Q76 70 84 34Q98 -28 78 -67Q0 -125 -86 -60Z";
    p(face, hue, ink, 4);
    c.save();
    c.clip((faceMask ??= new Path2D(face)));
    p(
      "M-112 -90H120L99 -19Q66 -23 50 -39L56 -18Q15 -29 5 -44L-42 -13L-34 -36L-81 8L-60 54L-16 95L-110 81Z",
      shade,
    );
    p("M76 -50Q94 18 51 65L7 100L89 81L114 -40Z", rim);
    c.translate(15 * turn, 0);
    for (const side of [-1, 1]) eye(side, turn, blink, resolve, worry, sol);
    p("M0 17L-4 34L4 34", shade);
    p("M1 32L4 34", null, "#673144", 1.6);
    const gap = voice * 12 + 6 * worry + smile * 8;
    place(0, 57, 1, 0, 1);
    c.beginPath();
    c.moveTo(-18 - 8 * smile, -5 * smile);
    c.quadraticCurveTo(0, 5 * smile - 6 * worry - gap * 0.38, 18 + 8 * smile, -5 * smile);
    c.quadraticCurveTo(0, 5 * smile - 6 * worry + gap * 2, -18 - 8 * smile, -5 * smile);
    c.fillStyle = "#6d253d";
    c.fill();
    c.strokeStyle = "#421f37";
    c.lineWidth = 2.5;
    c.stroke();
    if (gap > 7) {
      c.clip();
      o(0, gap, 13, 5, "#ff8676");
      o(0, -4, 24, 6, "#fff8ea");
    }
    end();
    end();
    if (!sol) {
      p(
        "M-92 48Q-145 -20 -85 -98Q-47 -142 21 -121Q63 -137 101 -80L126 -67L105 -67Q134 -15 79 63L79 30L62 48Q83 -18 48 -64Q47 -39 63 -32Q22 -39 12 -73Q-6 -30 -54 -23L-41 -47Q-91 -29 -70 51L-89 22Z",
        hair,
        ink,
        4,
      );
      p(
        "M-104 -29Q-95 -115 -17 -114L-33 -109L15 -112L-58 -76L-50 -85Z M36 -104Q87 -102 101 -36L75 -68L80 -54Z",
        "#48447d",
      );
      p("M-88 -92Q-33 -148 20 -125Q81 -136 103 -79L121 -68L99 -71Q80 -116 23 -116Q-30 -135 -88 -92Z", rim);
      for (const side of [-1, 1]) {
        place(side * 81, -49, side, 0.12 * S(t * 5 + side) + 0.08 * wind, 1);
        p("M0 0Q23 49 -4 134Q28 80 18 24Z", hair, ink, 2);
        end();
      }
      place(66, -53, 0.47, 0.4);
      p("M0 -28L8 -9L28 -6L12 6L16 27L0 16L-21 26L-12 5L-29 -9L-7 -10Z", sun, "#bf613a", 4);
      end();
    } else {
      p(
        "M-94 -11Q-112 -93 -52 -103L-76 -122L-20 -109L-4 -131L11 -114Q104 -120 92 -14L65 -55L69 -34L32 -64L45 -41L-15 -55L-68 -68L-60 -44Z",
        "#16172d",
      );
      p("M-81 -26Q-74 -113 54 -96Q-45 -122 -81 -26Z", "#c4eaf69c");
      p("M-106 11Q-99 64 -40 62", null, ink, 7);
      o(-39, 62, 12, 7, ice);
    }
  }
  // The sleeve stops at the wrist. Draw the hand as one contour so no
  // individual finger can fan through its neighbour or detach from the cuff.
  function sleeve(x,y,ex,ey,wx,wy,sol=false){
    const angle=Math.atan2(wy-ey,wx-ex);
    const dx=C(angle),dy=S(angle);
    for(const [col,w] of [[ink,48],["#273965",40],[sol?"#d7edf0":"#4379b9",31]]){
      line(x,y,ex,ey,col,w);
      line(ex,ey,wx-15*dx,wy-15*dy,col,w-4);
    }
    place(wx,wy,1,angle);
    p("M-24 -21H0Q6 0 0 21H-24Z",ink);
    p("M-20 -17H-5Q-2 1 -5 17H-20Z",sol?ice:"#ffb341");
    line(-17,-12,-10,-12,sun,3);end();
    return angle;
  }
  function fist(wx,wy,angle,sol=false){
    place(wx,wy,.91,angle);
    p("M-4 -12Q1 -12 6 -16L16 -21Q23 -23 26 -16Q37 -16 39 -9L40 -2Q42 5 37 9Q36 16 27 17L10 16L-4 12Z",sol?"#334b78":"#ffbd91",ink,3.6);
    p("M-2 6Q16 12 37 6Q36 16 27 15L11 14L-2 11Z",sol?"#1e2849":"#e7866d");
    p("M5 -4Q8 -13 16 -14L27 -13Q33 -8 26 -5L16 -4",sol?"#526c97":"#ffdbab",ink,2.7);
    p("M29 -4L29 0 M22 -2L21 2 M14 1L14 4",null,sol?ice:"#ba604c",1.6);
    end()
  }
  function arm(x,y,ex,ey,wx,wy,sol){
    const angle=sleeve(x,y,ex,ey,wx,wy,sol);
    fist(wx,wy,angle,sol);
  }
  function waveHand(wx,wy,angle,sol){
    // Palm towards the viewer, thumb towards the face, middle finger tallest.
    place(wx,wy,.89,angle+PI/2);
    p("M-13 4C-13 -12 -27 -14 -33 -29C-36 -36 -30 -40 -25 -34L-16 -26L-23 -51C-25 -59 -17 -62 -14 -54L-8 -36L-10 -63C-10 -71 -1 -72 0 -63L3 -37L6 -59C7 -67 15 -66 15 -57L13 -33L21 -48C25 -54 31 -50 29 -43L21 -22Q19 -14 13 -7L12 4Z",sol?"#354571":"#ffca9f",ink,3.6);
    p("M-11 1L-13 -9Q5 -3 20 -23Q17 -14 11 -7L10 2Z",sol?"#192542":"#e78c73");
    p("M-16 -26Q-7 -21 -6 -15 M-6 -26Q7 -25 12 -28",null,sol?ice:"#cc705c",2);
    p("M-13 -13Q-7 -5 5 -9",null,sol?ice:"#ffe2be",2.6);
    end()
  }
  function carryLamp(x,y,lift){
    // Two hands cradle the base. The near hand keeps the weight as the
    // supporting hand comes back to the chest. The glass stays unobstructed.
    const release=cue(lift,0,.42);
    const leftX=mix(x-49,-43,release),leftY=mix(y+11,174,release);
    const leftAngle=sleeve(-75,140,-93-13*release,211,leftX,leftY);
    if(release<.63){
      place(leftX,leftY,.98,-.12-.6*release);
      p("M-4 -12L14 -22Q24 -26 28 -22Q30 -17 20 -12L42 -13C53 -13 54 -5 47 -3L39 5Q33 13 17 13L-4 11Z","#ffcb98",ink,3.4);
      p("M0 6Q23 12 38 3L32 9L16 12L0 10Z","#e99373");end();
    }else fist(leftX,leftY,leftAngle);
    const wx=x+34,wy=y+12;
    sleeve(76,139,145+53*lift,205-144*lift,wx,wy);
    // Lampholder's thumb behind the gold rim, curled fingers in front.
    place(x,y);
    p("M41 1Q34 -2 33 -13Q29 -22 24 -17Q21 -14 21 -4L16 7Z","#e48e68",ink,3);
    place(0,-39,.95);lantern(c,t);end();
    p("M42 1Q30 -4 14 1L-15 0Q-25 -1 -24 5Q-23 9 -19 9Q-18 14 -13 14Q-11 19 -6 19Q-3 24 6 24L24 24Q31 21 39 23Z","#ffca9c",ink,3.4);
    p("M-8 17Q13 21 23 13L39 8L37 21Q32 19 23 22H4Q-3 22 -8 17Z","#e99174");
    p("M-19 9L1 9 M-13 14L5 14 M-6 19L8 19",null,"#ac514b",1.9);
    p("M-17 4L2 5Q13 6 20 3",null,"#fff0bd",2.6);
    end();
  }
  // Pose controls are continuous. Lift is the arc from a protective crouch to a high release.
  function actor(
    x,
    y,
    s,
    {
      sol = false,
      turn = 0,
      mood = 0,
      smile = 0,
      run = 0,
      lift = 0,
      wave = 0,
      talk = 0,
      carry = false,
      lean = 0,
    } = {},
  ) {
    const phase = t * 11.4,
      stride = S(phase) * run,
      bob = 3 * S(3 * t) + run * (12 - 12 * C(phase * 2));
    place(x, y - bob, s, lean + run * 0.14);
    for (const side of [-1, 1]) {
      // The supporting foot moves backwards on the ground while the other
      // heel comes up behind the knee. Knees flex before the next footfall.
      const h = side * stride,
        swing = max(0, side * C(phase)) * run;
      const kx = 32 * side * (1 - run) + run * 33 + 69 * h,
        ky = 328 - 42 * max(0, h) - 14 * swing;
      const footX = 32 * side * (1 - run) + 115 * h - 73 * swing;
      const footY = 411 - 80 * swing - 41 * abs(h);
      line(side * 27, 220, kx, ky, ink, 55);
      line(kx, ky, footX, footY, "#212043", 45);
      place(footX, footY, 1, -0.14 - 0.4 * h + 0.98 * swing);
      p("M-20 -24H21L30 -7Q69 -1 49 18H-26Z", "#ee6058", ink, 6);
      rect(-23, 9, 74, 6, sun);
      end();
    }
    const flap = S(7 * t) * 12;
    place(-49, 103, 1, 0.2 * run);
    for (let j = 0; j < 2; j++) {
      c.beginPath();
      c.moveTo(0, j * 15);
      c.bezierCurveTo(-78, flap - 54, -132, 44, -245, flap * 2 - 40 + j * 50);
      c.quadraticCurveTo(-112, 54 + j * 20, 0, 33);
      c.fillStyle = j ? "#b22e4e" : "#ff4b48";
      c.fill();
    }
    end();
    p("M-32 62H32V122H-32Z", sol ? "#a84d47" : "#e78167", ink);
    p("M-94 126L-45 96H42L91 123L67 225L94 267L-35 258L-101 278L-70 212Z", sol ? "#eafcff" : "#397abe", ink, 5);
    p(
      "M-91 126L-30 118L-59 145L-34 160L-59 204L-5 239L-101 277L-70 205Z M9 147L52 187L65 147L53 252H8Z",
      sol ? "#8eadd4" : "#263766",
    );
    p("M-8 122L7 122L7 255H-8Z", sun);
    rect(24, 156, 29, 13, ink);
    rect(27, 159, 20, 5, ice);
    if (run) arm(-76,141,-127-55*stride,195,-87-92*stride,239,false);
    else if (!carry) arm(-76,141,-105,213,-106,279,sol);
    p("M-78 73Q-24 107 74 80L84 111L-9 153L-81 125Z", "#ba2642", ink, 4);
    p("M-86 83Q-15 118 76 85L80 102L-36 130L-79 114Z", "#ff5345");
    place(5 * turn, 0, 1, -0.1 * turn + 0.035 * S(3 * t) - 0.18 * lift + 0.1 * run);
    head(sol, turn, mood, smile, talk, run);
    end();
    if (carry) {
      carryLamp(44+90*lift+28*S(PI*lift),159-207*lift,lift);
    } else if (wave) {
      const cycle=S(5.5*t),ex=155,ey=127-57*wave;
      const angle=-1.45+.21*cycle;
      const wx=ex+108*C(angle),wy=ey+108*S(angle);
      sleeve(76,139,ex,ey,wx,wy,sol);
      waveHand(wx,wy,angle+.17*S(5.5*t-.45),sol);
    } else if (run) arm(76,139,127-33*stride,172+45*stride,174-63*stride,124+54*stride,false);
    else arm(76,139,125,202,113,275,sol);
    end();
  }
  // The five pilots beneath the hulls. A change of silhouette precedes each
  // change of expression, so the action reads on the back row of a classroom.
  function monarch(i, x, y, s, feeling, spread, speech = 0, tilt = 0) {
    if (s <= 0.001) return;
    const jewel = gems[i],
      base = ["#b24dc1", "#de5026", "#117283", "#49449e", "#8e1939"][i];
    const shade = ["#532078", "#742244", "#11234c", "#221955", "#340e38"][i];
    const high = ["#fff3ae", "#fff086", "#b3fff7", "#fcfaff", "#ffb575"][i];
    const strength = max(0, feeling),
      fear = max(0, -feeling),
      flap = S(t * 4 + i);
    place(x, y + S(t * 2.7) * 6, s, tilt);
    const metal = grad(-150, 305, high, jewel, base, shade);
    for (const a of [-1, 1]) {
      place(100 * a, 0, a, 0.05 * a * flap, 1);
      if (i === 0) {
        for (let j = 0; j < 2; j++) {
          place(
            0,
            20,
            0.83 + 0.19 * spread,
            (j ? 0.6 : -0.54) + 0.17 * S(t * 11 + j) + 0.29 * (1 - spread),
            j ? 0.73 : 1,
          );
          p(
            "M-3 0Q98 -135 240 -56Q201 45 75 44L112 27Q41 45 -3 0Z",
            grad(-92, 142, "#fff4c7", "#f995ff", "#8835ba"),
            ink,
            6,
          );
          p("M15 0L211 -51L129 -12L182 -19L88 9Z", "#fff6ff9b");
          end();
        }
      } else if (i === 1) {
        const reach = 155 + 39 * spread,
          up = 105 - 200 * spread + 16 * flap;
        line(3, 3, reach, up, ink, 84);
        line(3, 3, reach, up, shade, 66);
        place(reach, up, 1, 0.21 - 0.51 * spread);
        p("M-82 -58L-34 -110L50 -87L91 -26L72 63L13 99L-77 58Z", metal, ink, 8);
        p("M-82 -58L-12 -37L50 -87L12 -19L13 99L-5 24L-77 58Z", shade);
        for (let j = 0; j < 3; j++) line(17 + j * 20, -17, 16 + j * 17, 35 - j * 5, high, 6);
        end();
      } else if (i === 2) {
        for (let j = 0; j < 3; j++) {
          place(-23, 37 - j * 42, 1, 0.29 - j * 0.5 + 0.19 * S(4 * t + j));
          p("M-33 0 Q142 -54 226 -131Q168 38 -15 51Z", metal, ink, 5);
          p("M13 39Q115 11 210 -101Q152 17 13 39Z", ice);
          end();
        }
      } else if (i === 3) {
        place(-5, 5, 1, 0.28 - 0.46 * spread + 0.09 * flap);
        p("M-27 -104L79 -44L181 -132L147 -18L232 -36L126 50L169 52L29 166L72 24L-13 12Z", metal, ink, 6);
        p("M-7 -71L88 -8L156 -91L111 11L161 4L65 109L92 26Z", high);
        end();
      } else {
        place(-8, 8, 1, 0.42 - 0.59 * spread + 0.09 * S(3 * t));
        p("M-25 -107Q146 -196 235 -58L122 -78L225 89L115 49L116 150L1 96Z", metal, ink, 8);
        p("M16 -93L110 -117L76 -78L141 7L100 -13L78 79Z", shade);
        for (let j = 0; j < 3; j++) o(114 + j * 23, -85 + j * 48, 8, 10, high);
        end();
      }
      end();
    }
    place(0, 0, 1 - 0.03 * flap, 0, 1 + 0.018 * flap);
    p("M-146 -30Q-126 -165 0 -144Q133 -153 151 -24Q174 78 58 132L0 158L-61 132Q-170 76 -146 -30Z", metal, ink, 7);
    p("M-129 -50L-17 -95L100 -77L28 -110L-2 -104L-65 -115Z", "#ffffff93");
    p(
      "M-123 -17Q-117 -72 -56 -53L0 -39L80 -58Q116 -61 125 -10Q129 101 0 105Q-132 98 -123 -17Z",
      grad(-50, 149, ink, "#240f3f", "#521b52"),
      jewel,
      6,
    );
    for (const a of [-1, 1]) {
      place(53 * a, 6, a, -a * strength * 0.27 + a * 0.3 * fear, 1);
      const lid = max(
        0.035,
        1 - 0.99 * beat((t + i * 0.44) % 3.9, 2.05, 2.17, 2.3) - 0.35 * strength + 0.26 * fear,
      );
      place(0, 0, 1, 0, lid);
      o(0, 3, 36, 34, jewel);
      o(0, 4, 27, 28, high);
      const look = -a * 8 * S(t * 1.7) - 6;
      o(look, 3, 13 - 4 * fear, 25 - 8 * fear, ink);
      o(look + 3, 3, 5, 16, base);
      o(look - 6, -6, 6, 6, "white");
      o(look + 7, 10, 3, 3, "white");
      p("M-40 -26Q-16 -40 47 -38L30 -19Q8 -35 -40 -12Z", ink);
      end();
      p("M-41 -35Q-6 -49 46 -47L30 -39Q-4 -43 -41 -28Z", high);
      end();
    }
    place(0, 65, 1, 0, 0.25 + 0.9 * speech + 0.4 * fear);
    p(feeling < -0.1 ? "M-30 9Q0 -27 30 9Q0 -2 -30 9Z" : "M-35 -6Q-9 -1 36 -12Q-2 28 -35 -6Z", "#ff6a85", high, 4);
    end();
    if (i === 0 || i === 3) {
      place(0, -125, 1, 0.06 * S(4 * t) - fear * 0.14);
      p(
        "M-99 -60L-35 -27L0 -110L43 -27L104 -73L74 25Q0 6 -71 25Z",
        grad(-80, 120, "#fffedd", i ? "#7fbcff" : "#ffb339", base),
        ink,
        6,
      );
      p("M0 -56L21 -19L0 5L-21 -19Z", i ? ice : "#ff4773", "white");
      shine(0, -96, 32, jewel);
      end();
    } else if (i === 4) {
      o(0, -103, 53, 49, ink);
      ring(0, -103, 56, 49, high, 4);
      o(0, -103, 23, 38, jewel);
      o(8 * S(2 * t), -103, 9, 35, ink);
      o(-7, -120, 6, 6, sun);
    } else {
      p(
        i === 1
          ? "M-119 -117L-47 -97L0 -156L58 -92L117 -121L94 -49L0 -76L-92 -48Z"
          : "M-87 -63L-117 -188L-42 -122L0 -180L47 -123L108 -196L82 -57L0 -80Z",
        metal,
        ink,
        7,
      );
      p("M0 -133L21 -97L0 -70L-21 -97Z", high, shade, 4);
    }
    end();
    end();
  }
  function streak(x, y, length, angle, col) {
    place(x, y, length / 1000, angle, 1);
    p("M0 -5L-1 5L-1000 0Z", col);
    end();
    shine(x, y, 54, col);
  }
  function corridor(u) {
    town(0.08, 2000 - u * 1900);
    roof(1500 - u * 1500);
    for (let i = 0; i < 7; i++) {
      const x = ((i * 310 + 6100 - 5350 * u) % 2170) - 80;
      rect(x, 0, 35, 495, ink);
      rect(x, 0, 6, 495, "#8663a9");
    }
    rect(0, 0, 1200, 45, ink);
    rect(0, 446, 1200, 51, ink);
    for (let i = 0; i < 20; i++) {
      const x = (i * 133 + 13300 - u * 12900) % 2660;
      line(x, 492, x - 135, 720, "#aa85dd77", 3);
    }
    actor(310 + u * 434, 200, 0.74, { run: 1, turn: 0.94, mood: 0.92, lean: 0.05 });
    dust("#ffe0aa", -1, 30);
    for (let i = 0; i < 3; i++) rect(((i * 1970 + 11820 - u * 11000) % 5910) - 95, -100, 94, 1100, "#0b1029");
  }
  function cockpit(u, talk, relief = false) {
    sky(c, t);
    earth(c, 974, 319, 221, relief ? 1 : 0.1, t);
    for (let a of [-1, 1]) {
      place(600, 0, a, 0, 1);
      p("M355 -40H417L238 495L130 505Z", ink);
      p("M364 -40H378L199 460H181Z", "#6686b1");
      p("M5 224L142 180L222 503L155 590H-14Z", "#223152", ink, 8);
      line(138, 211, 170, 356, ice, 4);
      end();
    }
    actor(492 + 80 * ease(u), 251, 1.28 + 0.34 * ease(u), {
      sol: true,
      turn: 0.81 * C(u * 3),
      mood: relief ? 0 : 1.6 * ease(u) - 0.73,
      smile: relief ? 0.98 : ease(u) * 0.5,
      talk,
      wave: relief ? 1 : 0,
    });
    for (let side of [-1, 1]) {
      place(600, 463, side, -side * 0.1, 1);
      p("M-20 31L85 -45L322 -48L485 -102H722V351H-45Z", "#183355", ink, 7);
      p("M76 -30H281L316 29H34Z", "#22617a", ice, 2);
      for (let j = 0; j < 14; j++) rect(83 + j * 12, 22, 7, -8 - 34 * abs(S(t * 3 + j * 0.6)), ice);
      line(382, -50, 583, -68, "#ffc369", 5);
      end();
    }
    glow(480, 455, 285, "#3aeaef38");
  }
  function fleetLaunch(u) {
    sky(c, t, S(u * PI));
    earth(c, 502, 748, 395 - 180 * u, 0.1, t);
    for (let i = 0; i < 4; i++) {
      const v = cue(u, 0.055 * i, 0.75 + i * 0.08),
        x = 280 + i * 169 + 1200 * v;
      if (art["pilot" + i]?.width) {
        place(x, 387 - 384 * v + 12 * S(t * 4 + i), 0.74 - 0.42 * v, -0.22);
        p("M-21 0L-173 22L-76 2L-252 -1L-31 -8Z", ice);
        c.drawImage(art["pilot" + i], -61, -61, 122, 122);
        end();
      }
    }
    ship(c, t, 396 + 1400 * ease(u), 230 - 235 * ease(u), 640 - 314 * u, -0.18);
    speed(991, 112, "#cefbffa6", S(PI * u));
  }
  function eclipse(u) {
    sky(c, t);
    earth(c, 380, 434, 326, 1 - ease(u * 2), t);
    const x = 1286 - 440 * ease(u);
    glow(x, 61, 480, "#ff336dc1");
    o(x, 61, 317, 317, "#0b0721");
    for (let i = 0; i < 5; i++) {
      place(x, 61, 1, 0.14 * i - 0.8);
      ring(0, 0, 410 - i * 13, 67, "#ff875e", 4 - i * 0.6);
      end();
    }
    monarch(4, x, 192, 1.25 * cue(u, 0.15, 0.78), 1, ease(u), 0, -0.16);
    if (u > 0.44) {
      const k = cue(u, 0.44, 0.9);
      for (let i = 0; i < 27; i++) {
        const f = (t * 1.1 + i * 0.62) % 1;
        const X = mix(277 + i * 9, x, f),
          Y = mix(391 + 100 * S(i), 239, f);
        line(X, Y, X + 54 * k, Y - 17 * k, i % 3 ? "#ffcb66" : "white", 1 + (i % 4));
      }
    }
  }
  function protect(u, light, hope) {
    town(light);
    roof(0);
    const lift = cue(u, 0.18, 0.64);
    actor(456 + 148 * ease(u), 226 + 49 * lift, 1.71 - 0.52 * u, {
      turn: 0.5,
      mood: -0.92 + 1.6 * lift,
      smile: hope ? lift : 0,
      carry: true,
      lift,
    });
    dust("#ffbe73");
    if (hope) {
      const fly = cue(u, 0.58, 1);
      shine(744 + 122 * fly, 196 - 270 * fly, 220 * S(fly * PI), sun);
      if (fly > 0.06) impact(728, 198, fly, sun);
    }
  }
  function opening(ctx, time, images, voice, quiet, tag = false) {
    if (quiet) {
      time = pose(tag ? "tag" : "open", time);
      voice = null;
    }
    begin(ctx, time, images, quiet);
    const talk = voice && !voice.paused && !voice.muted ? BossFace.speech(voice) : 0;
    if (tag) {
      if (t < 6.5) cockpit(t / 6.5, talk);
      else if (t < 14) {
        sky(c, t, 0.23);
        const u = (t - 6.5) / 7.5;
        ship(c, t, 400 + 400 * u, 210 + 90 * S(5 * u), 420, -0.2);
        for (let i = 0; i < 25; i++) {
          const r = (u * 1.35 + i * 0.219) % 1,
            a = i * 2.4;
          produce(602 + 735 * r * C(a), 259 + 470 * r * S(a), 0.08 + 1.32 * r);
        }
        speed(600, 259, "#ffb2856b", 1);
      } else if (t < 21) {
        sky(c, t);
        for (let i = 0; i < 3; i++) {
          const x = 600 + 410 * S(t * 0.86 + i * 2),
            y = 244 + 120 * S(t * 1.6 + i * 3);
          place(x, y, 1, 0.25 * C(t * 0.86 + i * 2));
          jet(0, 35, 150, t * 1000, i === 0);
          if (images["pilot" + i]?.width) c.drawImage(images["pilot" + i], -83, -83, 166, 166);
          end();
          produce(600 + 420 * S(t * 2 + i * 2), 281 + 170 * C(t * 2 + i * 2), 0.47);
        }
      } else if (t < 24) cockpit((t - 21) / 3, talk, true);
      else fleetLaunch(ease((t - 24) / 4));
      return;
    }
    if (t < 5.6) {
      const u = t / 5.6;
      place(-190 * u, -80 * u, 1 + 0.27 * u);
      town(1, t * 3);
      roof(0);
      actor(831, 285, 0.52, { turn: -0.9, smile: 0.7, carry: true });
      end();
      streak(112 + 185 * t, 32 + 29 * t, 310, 0.16, sun);
    } else if (t < 10.6) {
      const u = (t - 5.6) / 5;
      town(1 - 0.45 * u);
      actor(567, 230, 1.85 + u * 0.33, {
        turn: -0.66 + 1.43 * cue(u, 0.19, 0.52),
        mood: -0.98 * cue(u, 0.43, 0.6),
        smile: 0.69 * (1 - ease(u * 3)),
        carry: true,
      });
      dust("#ffe8c7", 1, 16);
    } else if (t < 15.8) eclipse((t - 10.6) / 5.2);
    else if (t < 21.4) corridor((t - 15.8) / 5.6);
    else if (t < 26.3) {
      const u = (t - 21.4) / 4.9;
      town(0.04);
      roof(0);
      actor(454, 205, 1.4 + 0.34 * u, { turn: 0.71, mood: -0.89, carry: true, lean: -0.16 * (1 - u) });
      const x = 855 - 271 * ease(u),
        y = 120 + 260 * ease(u) + 41 * S(12 * u);
      shine(x, y, 46 + 50 * u, sun);
      dust("#ffd273");
    } else if (t < 32) protect((t - 26.3) / 5.7, 0, true);
    else if (t < 35.2) cockpit((t - 32) / 3.2, talk);
    else if (t < 39.2) {
      sky(c, t);
      earth(c, 620, 330, 232 + 129 * ease((t - 35.2) / 4), 0.035, t);
      ship(c, t, 142 + 198 * (t - 35.2), 202, 295 + 41 * (t - 35.2), -0.09);
    } else if (t < 45.1) {
      const u = (t - 39.2) / 5.9;
      town(0.04);
      place(0, 0, 1);
      actor(580, 188, 0.91 + 0.36 * u, { turn: -0.4, mood: -0.6, carry: true });
      for (const x of [0, 274, 874, 1136]) {
        rect(x, 0, 60, 720, ink);
        rect(x + 58, 0, 4, 720, rim);
      }
      rect(0, 423, 1200, 320, ink);
      rect(0, 417, 1200, 10, "#a45a67");
      end();
      dust("#ffc459");
    } else if (t < 50.6) {
      sky(c, t);
      earth(c, 600, 611, 282, 0.04, t);
      for (let i = 0; i < 5; i++) {
        const v = cue(t, 45.1 + i * 0.65, 46 + i * 0.65);
        if (v) monarch(i, 148 + 228 * i, 110 + abs(i - 2) * 63 + 390 * (1 - v), 0.43 * v, 1, v, 0, 0.18 * (i - 2));
      }
    } else if (t < 55.8) cockpit((t - 50.6) / 5.2, talk);
    else fleetLaunch(ease((t - 55.8) / 4.2));
  }
  function produce(x, y, s) {
    place(x, y, s, t * 2);
    o(0, 0, 61, 54, ink);
    o(0, -3, 55, 49, "#d62e4c");
    o(5, -10, 48, 37, "#ff6451");
    o(-19, -24, 12, 6, "#ffcf9d");
    p("M0 -40L-45 -49L-15 -57L-11 -76L7 -57L41 -57L22 -43L26 -26Z", "#5fc470", ink, 3);
    end();
  }
  function moth(x, y, s, shiver, joy) {
    place(x + shiver * 3 * S(t * 46), y, s, 0.13 * S(t * 4));
    for (const side of [-1, 1]) {
      place(16 * side, -11, side, side * (0.45 + 0.5 * S(t * 20)), 1);
      o(12, -9, 26, 11, "#cbfafd");
      end();
    }
    o(0, 0, 30, 26, ink);
    o(0, 0, 26, 22, "#ffb33b");
    for (const side of [-1, 1]) {
      o(10 * side, 0, 4, joy ? 3 : 7, ink);
      if (!joy) o(10 * side, 4, 2, 3, ice);
    }
    if (joy) p("M-5 8Q0 18 5 8Z", ink);
    end();
  }
  function flower(x, y, s, bend, bloom) {
    place(x, y, s, bend);
    p("M0 17Q-16 -36 0 -118", null, "#66e4b1", 7);
    p("M-4 -42Q-77 -32 -74 -84Q-13 -78 -4 -42M-5 -18Q9 -78 73 -63Q53 -17 -5 -18", "#3fb483", ink);
    place(0, -112, 0.35 + 0.65 * bloom, 0.25 * C(t * 4));
    for (let j = 0; j < 9; j++) {
      c.rotate(tau / 9);
      o(0, -23, 13, 24, j % 2 ? "#ffd477" : "#fff1ab");
    }
    o(0, 0, 18, 18, "#ff7647");
    end();
    end();
  }
  function lightning(x, y, X, Y, col) {
    const n = Math.floor(t * 9);
    c.beginPath();
    c.moveTo(x, y);
    for (let j = 1; j < 10; j++)
      c.lineTo(mix(x, X, j / 10) + 35 * S(n + 13 * j), mix(y, Y, j / 10) + 16 * S(j * 77 + n));
    c.lineTo(X, Y);
    c.lineWidth = 14;
    c.strokeStyle = col + "4a";
    c.stroke();
    c.lineWidth = 4;
    c.strokeStyle = "#fffcef";
    c.stroke();
  }
  function rain(k) {
    for (let j = 0; j < (soft ? 20 : 90); j++) {
      const u = (t * (1.2 + (j % 4) * 0.14) + j * 0.376) % 1,
        x = ((j * 239) % 1480) - 291 * u;
      line(x, 707 * u, x - 10 * k, 707 * u + k * 24, "#a1e2ffb5", 1 + (j % 2));
    }
  }
  function shards(x, y, k, color) {
    for (let j = 0; j < 24; j++) {
      const u = (t * 0.4 + j * 0.26) % 1,
        a = j * 2.4;
      const d = (68 + (j % 5) * 55 + 124 * u) * k;
      place(x + d * C(a), y + 0.67 * d * S(a), (0.3 + S(u * PI)) * k, a + t);
      p("M-9 -11L14 -5L-6 24Z", j % 3 ? color : ink);
      end();
    }
  }
  function queen(u, returning) {
    const thaw = returning ? ease(u * 1.6) : 0,
      fall = cue(u, 0, 0.34),
      v = cue(u, 0.4, 0.68),
      rise = cue(u, 0.71, 0.99);
    rect(-10, -50, 1230, 830, grad(0, 680, "#160e38", returning ? "#db769e" : "#5b2e83", "#291944"));
    for (let j = 0; j < 50; j++) {
      const x = (j % 10) * 142 + (Math.floor(j / 10) % 2) * 71 - 26 + (t % 4) * 2,
        y = Math.floor(j / 10) * 124 + 46;
      place(x, y, 1);
      p("M0 -78L68 -38V38L0 78L-68 38V-38Z", thaw > j / 50 ? "#fdab57" : "#372153", "#905596", 4);
      if (thaw > j / 50) shine(0, 0, 41, sun);
      end();
    }
    const qx = returning ? 587 : 397 + 140 * fall + 69 * v;
    monarch(
      0,
      qx,
      227 + 62 * fall - 93 * rise,
      returning ? 0.79 : 1.26 - 0.42 * v,
      returning ? 0 : -1 + 2 * rise,
      0.1 + 0.9 * rise,
      0,
      0.2 * fall - 0.3 * rise,
    );
    const x = returning ? 600 + 294 * C(7 * u) : 866 - 147 * v,
      y = returning ? 300 + 105 * S(u * 7) : 207 + 208 * fall - 84 * v;
    moth(x, y, 2, returning ? 0 : 1, returning);
    if (!returning) {
      const r = 1 - cue(u, 0.14, 0.43);
      glow(x, y, r * 129 + 1, "#ffc349cc");
      if (v) {
        star(920, 202, 1.25 * v);
        shine(920, 202, 93 * v, sun);
      }
    } else for (let j = 0; j < 5; j++) moth(220 + j * 197, 406 + 42 * S(7 * u + j), 1.15, 0, true);
    dust(returning ? "#ffe67a" : "#baf5ff");
  }
  function titan(u, returning) {
    const pull = cue(u, 0.04, 0.32),
      hit = cue(u, 0.33, 0.45),
      rise = cue(u, 0.52, 0.88);
    const bend = returning ? 1 - ease(u) : pull - hit + rise;
    rect(0, -30, 1200, 800, grad(0, 660, "#321243", "#d34341", "#ffb14c"));
    for (let j = 0; j < 9; j++) {
      place(j * 176 - 70 * rise, 468, 1 + 0.45 * S(28 * j), 0.17 * C(j));
      p("M-146 290L-62 -173L-14 -235L36 -198L62 -46L118 117Z", "#772137");
      p("M-62 -173L-14 -235L-18 -140L33 124Z", "#e36839");
      end();
    }
    const shake = soft ? 0 : S(t * 71) * 10 * beat(u, 0.41, 0.46, 0.59);
    const x = 571 + shake,
      y = 274 + 88 * hit - 117 * rise;
    monarch(
      1,
      x,
      y,
      returning ? 0.85 : 1.16,
      -0.87 + 1.78 * rise * (returning ? 0 : 1),
      bend,
      0.5 * hit * (1 - rise),
      0.16 * pull - 0.22 * hit + 0.06 * rise,
    );
    if (!returning) {
      const k = 1.15 + 0.2 * S(t * 9);
      for (let j = 0; j < 2; j++) {
        const side = j ? 1 : -1;
        if (u < 0.73) lightning(x + side * 290, y + 100 - bend * 190, x, 448, "#ff9d50");
      }
      place(x, 429, k, 0.25 * S(5 * t));
      p("M0 -78L53 -8L8 76L-57 -12Z", "#ff4d21", sun, 5);
      p("M0 -78L8 76L-57 -12Z", "#ffca43");
      end();
      glow(x, 431, 161, "#ffc632c9");
      impact(x, 441, (u - 0.43) * 5, "#ffad4b");
      shards(x, 411, hit, "#ff7e35");
    } else {
      for (let j = 0; j < 4; j++) {
        const X = 110 + j * 74 + u * (88 + j * 146);
        place(X, 427 - 71 * abs(S(14 * u + j)), 1.18);
        p("M-31 0L-34 -47L-10 -28H10L32 -48L32 -3Q0 36 -31 0Z", "#ffb868", ink, 4);
        for (const a of [-1, 1]) o(12 * a, -7, 5, 6, ink);
        end();
      }
    }
    dust("#ffd562", 1, 28);
  }
  function phantom(u, returning) {
    sky(c, t, 0.21);
    const pull = cue(u, 0.44, 0.95),
      x = 600 + 88 * S(u * 7),
      y = 282 + 43 * S(5 * u);
    glow(x, y, 392, "#12dfc665");
    for (let j = 0; j < 7; j++) {
      const a = t * 0.55 + j * 2.4;
      place(x, y, 1, a);
      ring(0, 0, 380 + 17 * j, 108 + 15 * j, "#79ffe468", 2);
      end();
    }
    const v = returning ? 1 - ease(u) : 0.36 + 0.65 * beat(u, 0, 0.44, 0.87);
    for (let j = 0; j < 12; j++) {
      const a = (j * PI) / 6 + t * 0.78,
        dx = C(a) * 497 * v,
        dy = S(a) * 207 * v;
      place(600 + dx, 291 + dy, v, 0.36 * C(a));
      p("M-68 -132L82 -91L64 129L-91 88Z", "#073952cd", ice, 3);
      // A face in each mirror. The close-up echo trails the real pilot.
      o(0, -3, 54, 51, "#24bfa4");
      o(0, 1, 43, 32, ink);
      for (const side of [-1, 1]) o(17 * side, 1, 7, 13 + 7 * S(t * 6 + j), ice);
      p("M-69 -132L42 -102L-81 39Z", "#eeffff54");
      end();
    }
    monarch(2, x, y, 0.57 + 0.64 * pull, returning ? 0 : 2 * pull - 0.98, 1 - pull, 0.13, -0.35 + 0.51 * pull);
    if (!returning) {
      impact(x, y, (u - 0.6) * 3, ice);
      shards(x, y, 1.45 * pull, ice);
    } else shine(600, 300, 165 * ease(u), sun);
  }
  function storm(u, returning) {
    const force = returning ? 1 - ease(u * 2) : beat(u, 0, 0.35, 1);
    rect(-1, -200, 1202, 1100, grad(0, 610, "#101435", "#5848a0", returning ? "#ffa668" : "#5fbed9"));
    for (let j = 0; j < 16; j++)
      o(((j * 110 + 64 * S(t + j)) % 1530) - 113, 43 + 15 * S(t * 4 + j), 179, 52 + (j % 4) * 25, "#30235a");
    if (force > 0.3) lightning(161, 27, 826, 456, "#9c81ff");
    const cover = cue(u, 0.25, 0.53);
    monarch(
      3,
      292 + 305 * cover,
      205 + 88 * cover - 98 * cue(u, 0.68, 0.92),
      1.03,
      -0.93 + 0.95 * cover,
      cover,
      0,
      0.26 - 0.28 * cover,
    );
    flower(808, 473, 1.17, -force * (0.9 + 0.13 * S(t * 16)), 1 - force * 0.71);
    if (!returning && cover > 0.01) {
      place(677, 358, cover);
      p("M-312 32Q-91 -194 273 -105L332 87Q-22 -40 -312 32Z", "#a59aff66", ice, 6);
      end();
    }
    rain(force);
    if (returning) {
      glow(882, 212, 284, "#ffdc8fb0");
      dust(sun);
    }
  }
  function hunger(u, returning) {
    sky(c, t, 0.3);
    const k = cue(u, 0.11, 0.55),
      h = cue(u, 0.57, 0.94);
    const x = 343 + 151 * k;
    const y = 254 + 23 * S(t * 1.3);
    glow(x, y, 438, "#f1265967");
    for (let j = 0; j < 5; j++) {
      place(x, y, 1, 0.32 * j + t * 0.14);
      ring(0, 0, 268 + j * 26, 150, "#fc646d94", 5);
      end();
    }
    monarch(4, x, y, 0.93 + 0.47 * k, returning ? -1 + h : 1 - 1.66 * h, 1 - k, 0, 0.26 * k - 0.15);
    const q = 991 - 224 * k;
    if (!returning) {
      earth(c, q, 278, 118 - 87 * k, 0.06, t);
      for (let j = 0; j < 13; j++) {
        const a = (j * 0.139 + t * 0.87) % 1;
        const d = mix(x + 34, q, a);
        line(d, 253 + 24 * S(a * 6 + j), d + 53 * (1 - h), 262 + 24 * S(a * 6 + j), "#fd7b9590", 3);
      }
      star(q, 246, 0.5 + 1.48 * h);
      impact(q, 256, (u - 0.63) * 3, sun);
    } else {
      star(810, 271, 1.1 + u);
      shine(810, 261, 229 * k, sun);
      for (let i = 0; i < 6; i++) shine(827 + 300 * C(i * 2.4) * h, 265 + 218 * S(i * 2.4) * h, 50 * h, sun);
    }
  }
  const worlds = [queen, titan, phantom, storm, hunger];
  function origin(ctx, i, time, images, voice, quiet) {
    const at = quiet ? pose("origin", time) : time;
    begin(ctx, at, images, quiet);
    if (at < 15) {
      Origins.draw(c, i, at, images, null, false);
      return;
    }
    if (at < 30) {
      const u = (at - 15) / 15;
      // A mid-action cut to the face, followed by a recoil into a wider shot.
      const shot = u < 0.34 ? 0 : u < 0.62 ? 1 : 2;
      const k = shot === 0 ? 1 + 0.16 * u : shot === 1 ? 1.58 - 0.18 * (u - 0.34) : 1 + 0.2 * cue(u, 0.62, 1);
      const fx = [540, 575, 600, 544, 475][i];
      place(fx, 260, k, shot === 1 ? -0.076 : 0.014 * S(t));
      c.translate(-fx, -260);
      worlds[i](u, false);
      end();
      if (shot === 2) speed(fx, 246, gems[i] + "80", cue(u, 0.75, 0.96));
      return;
    }
    const q = at - 30;
    sky(c, t, 0.38);
    const col = gems[i],
      push = cue(q, 0, 1.6),
      back = cue(q, 7.6, 9.4);
    const talk = !quiet && voice ? BossFace.speech(voice) : 0;
    const X = 600 + 121 * S(q * 0.66) * (1 - back),
      Y = 267 + 26 * S(t * 1.9);
    const k = 0.45 + 0.8 * push + 0.46 * beat(q, 3.5, 4, 6.6) - 0.94 * back;
    speed(X, Y, col + "88", 0.78);
    glow(X, Y, 383, col + "66");
    const release = cue(q, 5.4, 6.03),
      hit = beat(q, 5.43, 5.82, 7.25);
    if (q < 8.6) {
      // Each boss telegraphs a different attack. Cut on the release and
      // match the final silhouette to the sprite the pilots will face.
      const ax = X + hit * (i - 2) * 93,
        ay = Y - 55 * hit;
      if (i === 2)
        for (const side of [-1, 1]) {
          c.save();
          c.globalAlpha = 0.45 * cue(q, 1, 2) * (1 - back);
          monarch(i, ax + side * (320 + 135 * C(t * 2)), ay + 82 * S(t * 2 + side), 0.63, 1, 1, 0, 0.4 * side);
          end();
        }
      if (i === 4)
        for (let j = 0; j < 5; j++) {
          place(ax, ay, 1, t * 0.26 + j * 0.6);
          ring(0, 0, 361 + 59 * hit, 104 + 36 * S(t + j), "#ff644ba6", 4);
          end();
        }
      monarch(
        i,
        ax,
        ay,
        k * (1 - 0.32 * hit),
        1 - 1.7 * beat(q, 4.1, 5.1, 6.5),
        i === 1 ? 1 - 0.94 * hit : 0.68 + 0.32 * C(t * 4),
        talk,
        -0.15 * C(q) - 0.2 * hit,
      );
      if (i === 0) {
        for (let j = 0; j < 7; j++) {
          const a = (j * tau) / 7 + q * 0.95,
            r = 349 + hit * 340;
          moth(ax + r * C(a), ay + 155 * S(a), 0.49 + 0.2 * S(a) + hit, 0, false);
        }
      } else if (i === 1 && q > 5.4) {
        for (const side of [-1, 1]) {
          const at = (q - 5.5) / 1.66;
          if (at > 0 && at < 1) {
            impact(ax + side * 268, ay + 149, at, col);
            shards(ax + side * 268, ay + 149, at, col);
          }
        }
      } else if (i === 3 && q < 7.6) {
        rain(0.45 + 0.45 * hit);
        for (const side of [-1, 1]) {
          const x = ax + side * 219 * k;
          lightning(x, ay - 49, x + side * (142 + 80 * S(t * 4)), hit > 0.1 ? 543 : -19, col);
        }
      } else if (i === 4) {
        for (let j = 0; j < 31; j++) {
          const a = j * 2.4 + q * 1.2,
            r = 721 - ((j * 0.37 + q * 0.61) % 1) * 442;
          streak(ax + r * C(a), ay + 0.58 * r * S(a), 68 + 139 * release, a + PI, col);
        }
      }
      if (i !== 1) impact(ax, ay, (q - 5.65) / 1.45, col);
    }
    if (q > 8.1) {
      const img = images["portrait" + i] || images["fleet" + i];
      if (img?.width) {
        const w = 622 * cue(q, 8.1, 8.8) * (1 - 0.5 * cue(q, 9, 10));
        c.drawImage(img, 600 - w / 2, 265 - w * 0.38, w, w * 0.76);
      }
      impact(600, 279, (q - 8.1) / 1.86, col);
    }
  }
  function ending(ctx, time, images, quiet, mode, voice) {
    const talk = quiet || !voice ? 0 : BossFace.speech(voice);
    const at = quiet ? pose(mode, time) : time;
    begin(ctx, at, images, quiet);
    if (mode === "race") {
      if (t < 6) fleetLaunch(t / 6);
      else {
        cockpit(ease((t - 6) / 7), talk, true);
        dust(sun);
      }
    } else if (mode === "loss") {
      if (t < 6) {
        sky(c, t);
        earth(c, 604, 350, 265 + 26 * ease(t / 5), 0.02, t);
        ship(c, t, 1000 - 154 * t, 245 + 50 * S(t), 277, -0.1);
      } else if (t < 13) cockpit((t - 6) / 7, talk);
      else protect((t - 13) / 10, 0, true);
    } else if (t < 5) protect(t / 5, 0.2, true);
    else if (t < 15.5) LanternArt.ending(c, (t - 5) * 0.97);
    else if (t < 35.5) {
      const i = Math.floor((t - 15.5) / 4);
      worlds[i](((t - 15.5) % 4) / 4, true);
    } else if (t < 41.5) {
      cockpit((t - 35.5) / 6, talk, true);
      dust("#ffe297");
    } else if (t < 46) {
      town(1);
      roof(0);
      ship(c, t, 201 + (t - 41.5) * 222, 104, 252, -0.1);
      actor(515, 213, 1.36, { smile: 1, turn: 0.68, wave: 1 });
      dust(sun);
    } else Origins.reunion(c, t - 46, images);
  }

  // The same articulated cast appears in the narrated memories and the reunion.
  function cameo(ctx, i, time, images, x, y, s, tilt) {
    if (s <= 0.001) return;
    ctx.save();
    const old = [c, t, art, soft];
    begin(ctx, time, images, soft);
    const worry = beat(t, 4, 8, 14),
      ready = cue(t, 9, 14);
    monarch(i, x, y, s, t > 15 ? -0.05 : ready - worry, 0.38 + 0.58 * ready + 0.03 * S(t * 4), 0, tilt);
    [c, t, art, soft] = old;
    ctx.restore();
  }
  function jet(x, y, size, ms, boost) {
    const r = size / 100;
    place(x, y, r, 0, r * (boost ? 1.55 : 1) * (0.9 + 0.16 * S(ms * 0.027)));
    p("M-15 0Q-18 17 -4 34L-3 25L2 53Q21 9 14 0Z", boost ? "#ff7544d9" : "#37cff2cc");
    p("M-9 0L0 29L10 0Z", boost ? "#fff484" : ice);
    p("M-4 0L1 16L5 0Z", "#ffffff");
    end();
  }
  function trail(ctx, x, y, w, angle, ms, boost, hurt) {
    ctx.save();
    begin(ctx, ms / 1000, null, false);
    place(x, y, w / 100, angle);
    jet(0, 31, 79, ms, boost);
    if (hurt > 0) {
      for (let j = 0; j < 6; j++) {
        const a = j * 1.047 + 0.2,
          rad = 60 - 21 * hurt;
        line(C(a) * rad, S(a) * rad, C(a) * (rad + 17 * hurt), S(a) * (rad + 17 * hurt), sun, 3);
      }
    } else if (boost) {
      for (const side of [-1, 1]) line(side * 32, 26, side * 35, 52 + 12 * S(ms * 0.025), sun, 1.8);
    }
    end();
    end();
  }
  // Anticipation marks stay inside the existing hull, behind the hit indicator.
  function charge(ctx, x, y, size, stage, cycle) {
    if (!(cycle > 1170 && cycle < 2440)) return;
    ctx.save();
    begin(ctx, cycle / 1000, null, false);
    const u = beat(t, 1.17, 1.91, 2.44);
    place(x, y, size / 300);
    c.globalAlpha *= u * 0.8;
    for (let j = 0; j < 10; j++) {
      const a = t * 2 + (j * tau) / 10,
        b = a + 0.22 * u,
        r = 152 - 26 * u;
      line(r * C(a), r * 0.74 * S(a), (r - 29) * C(b), (r - 29) * 0.74 * S(b), gems[stage - 1], 4);
    }
    end();
    end();
  }
  function banner(ctx, time, images, quiet, results) {
    begin(ctx, quiet ? 2 : time, images, quiet);
    c.save();
    c.scale(c.canvas.width / 1200, c.canvas.height / 204);
    rect(0, 0, 1200, 204, grad(0, 204, "#120e37", "#374584", "#db6a77"));
    for (let j = 0; j < 74; j++) {
      const x = (1253 + j * 337 - ((t * 17) % 1253)) % 1253,
        y = (j * j * 23) % 187;
      if (j % 11 === 0) shine(x, y, 6 + 2 * S(t + j), sun);
      else rect(x, y, 3, 2, ice);
    }
    o(914, 286, 332, 203, "#ffe3a1");
    o(912, 291, 332, 203, "#65397b");
    ship(c, t, 515 + 100 * S(t * 0.61), 104 + 32 * C(t * 0.97), 270, 0.06 * S(t * 1.5) - 0.19);
    actor(195, 113, 0.95, { sol: true, smile: 0.82, turn: 0.53 * S(t * 0.83), wave: results ? 1 : 0.35 });
    if (results) actor(986, 115, 0.86, { carry: true, turn: -0.67, smile: 1 });
    else
      for (let i = 0; i < 3; i++) {
        const img = images["pilot" + i];
        if (!img?.width) continue;
        place(890 + 101 * i, 82 + 35 * C(i + t), 0.56, 0.34);
        jet(0, 45, 135, t * 1000, i === 1);
        c.drawImage(img, -83, -75, 166, 150);
        end();
      }
    end();
  }
  const cutsByMode = {
    tag: [6.5, 14, 21, 24, 28],
    open: [5.6, 10.6, 15.8, 21.4, 26.3, 32, 35.2, 39.2, 45.1, 50.6, 55.8, 60],
    race: [6, 13],
    loss: [6, 13, 23],
    end: [5, 10, 15.5, 19.5, 23.5, 27.5, 31.5, 35.5, 41.5, 46, 52],
  };
  function pose(mode, time) {
    if (mode === "origin") {
      if (time < 15) return time < 2.2 ? 1.8 : time < 5 ? 4 : time < 10 ? 7 : 12;
      return time < 22 ? 18 : time < 30 ? 26 : 34;
    }
    const cuts = cutsByMode[mode] || cutsByMode.end;
    let last = 0;
    for (const cut of cuts) {
      if (time < cut) return (last + cut) * 0.5;
      last = cut;
    }
    return last - 0.6;
  }
  return { pose, opening, ending, origin, cameo, trail, charge, banner };
})();
