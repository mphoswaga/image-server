// The live board, portable player and export services use the same model limits.
// Only numerical settings are serialised. Slide text never enters a public link.
(function (root) {
  "use strict";
  const models = new Map();
  const clamp = (v, min, max) => Math.min(max, Math.max(min, v)),
    mod = (v, n) => ((v % n) + n) % n;
  const each = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join("");
  const ink = "#143855",
    sea = "#006C67",
    mint = "#C7EBDF",
    blue = "#255EAD",
    sky = "#D9ECFA",
    red = "#B3412C",
    gold = "#FFBD49",
    white = "#FFFFFF",
    paper = "#FFFCF5",
    muted = "#506D7A";
  const text = (x, y, s, size = 23, c = ink, anchor = "middle") =>
    `<text x="${x}" y="${y}" fill="${c}" text-anchor="${anchor}" font-size="${size}" font-family="Arial,sans-serif" font-weight="bold">${s}</text>`;
  const dot = (x, y, r, c, edge = "none", w = 2) =>
    `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}" stroke="${edge}" stroke-width="${w}"/>`;
  const line = (x, y, a, b, c = ink, w = 3) =>
    `<line x1="${x}" y1="${y}" x2="${a}" y2="${b}" stroke="${c}" stroke-width="${w}" stroke-linecap="round"/>`;
  const box = (x, y, w, h, c, r = 12, edge = "none") =>
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${c}" stroke="${edge}" stroke-width="2"/>`;
  const path = (d, c = ink, w = 3, fill = "none") =>
    `<path d="${d}" stroke="${c}" stroke-width="${w}" fill="${fill}" stroke-linejoin="round" stroke-linecap="round"/>`;
  const grip = (id, x, y, c = red) =>
    `<g data-move="${id}">${dot(x, y, 26, c, "none").replace("<circle", '<circle opacity=".16"')}${dot(x, y, 13, c, white, 3)}${dot(x, y, 28, "transparent")}</g>`;
  const hit = (id, x, y, w, h) =>
    `<rect data-move="${id}" x="${x}" y="${y}" width="${w}" height="${h}" fill="transparent"/>`;
  const rad = (d) => (d * Math.PI) / 180,
    polar = (x, y, r, d) => [
      x + r * Math.sin(rad(d)),
      y - r * Math.cos(rad(d)),
    ];
  const time = (h, m) => (h || 12) + ":" + String(m).padStart(2, "0");
  const add = (
    id,
    name,
    topic,
    fields,
    hint,
    ask,
    draw,
    answer,
    move,
    advance,
    options = {},
  ) =>
    models.set(id, {
      id,
      name,
      topic,
      fields,
      hint,
      ask,
      draw,
      answer,
      move,
      advance,
      ...options,
    });
  const field = (name, min, max, value, options) => ({
    name,
    min,
    max,
    value,
    options,
  });
  const toggle = (name, a, b, v = 0) => field(name, 0, 1, v, [a, b]);
  function values(model, raw = []) {
    return model.fields.map(({ min, max, value }, i) =>
      Number.isInteger(raw[i]) && raw[i] >= min && raw[i] <= max
        ? raw[i]
        : value,
    );
  }
  function shift([h, m], by) {
    const t = mod(h * 60 + m + by, 720);
    return [Math.floor(t / 60) || 12, t % 60];
  }
  function clockMove(v, k, x, y, prior) {
    if (Math.hypot(x - 400, y - 237) < 34) return v;
    const angle = mod((Math.atan2(x - 400, 237 - y) * 180) / Math.PI, 360);
    if (k === "hour") return shift([12, 0], Math.round((angle * 2) / 5) * 5);
    const target = Math.round(angle / 6) % 60;
    return shift(v, mod(target - v[1] + 30, 60) - 30);
  }
  add(
    "clock",
    "Teaching clock",
    "Maths",
    [field("Hour", 1, 12, 3), field("Minute", 0, 59, 45)],
    "Drag the blue hour hand or the red minute hand. Cross 12 to change the hour.",
    "What time will it be in 15 minutes?",
    ([h, m], show) => {
      const hand = (key, d, r, c, w) => {
        const [x, y] = polar(400, 237, r, d);
        return `<g data-move="${key}">${line(400, 237, x, y, c, w)}${line(400, 237, x, y, "transparent", 32)}${grip(key, x, y, c)}</g>`;
      };
      const hour = h * 30 + m * 0.5;
      return (
        dot(400, 242, 222, "#E1E8E6") +
        dot(400, 237, 221, white, ink, 6) +
        each(60, (i) =>
          line(
            ...polar(400, 237, 211, i * 6),
            ...polar(400, 237, i % 5 ? 203 : 193, i * 6),
            i % 5 ? "#A8BDC2" : ink,
            i % 5 ? 2 : 5,
          ),
        ) +
        each(12, (i) => {
          const [x, y] = polar(400, 237, 172, i * 30);
          return text(x, y + 10, i || 12, 31);
        }) +
        text(92, 201, "HOUR", 17, blue) +
        line(58, 221, 126, 221, blue, 11) +
        text(706, 201, "MINUTE", 17, red) +
        line(666, 221, 746, 221, red, 7) +
        hand("minute", m * 6, 146, red, 8) +
        hand("hour", hour, 99, blue, 14) +
        dot(400, 237, 10, ink, white, 3) +
        (show ? text(706, 267, m + " min", 22, red) : "")
      );
    },
    ([h, m]) => time(h, m),
    clockMove,
    (v) => shift(v, 1),
    {
      speed: 240,
      quick: [-15, -5, -1, 1, 5, 15].map((n) => [
        (n > 0 ? "+" : "") + n + " min",
        (v) => shift(v, n),
      ]),
    },
  );
  add(
    "fractions",
    "Fraction wall",
    "Maths",
    [
      field("Equal parts", 1, 12, 8),
      field("Teal", 0, 12, 2),
      field("Gold", 0, 12, 3),
    ],
    "Tap a section in the top bar to shade up to it. The middle bar adds gold parts.",
    "How many equal parts make one whole?",
    ([d, a, b], show) =>
      each(3, (i) => {
        const w = 680 / d,
          y = 62 + i * 138;
        return (
          text(
            60,
            y - 13,
            ["First fraction", "Add the gold fraction", "Total shaded"][i],
            20,
            ink,
            "start",
          ) +
          each(
            d,
            (j) =>
              box(
                60 + j * w,
                y,
                w - 4,
                79,
                j < a && i !== 1
                  ? sea
                  : j >= a && j < a + b && i !== 0
                    ? gold
                    : "#E4EBED",
                6,
              ) + (i < 2 ? hit(i ? "b" : "a", 60 + j * w, y, w, 80) : ""),
          ) +
          (show
            ? text(
                736,
                y - 13,
                (i === 0 ? a : i === 1 ? b : a + b) + "/" + d,
                23,
                blue,
                "end",
              )
            : "")
        );
      }),
    ([d, a, b]) =>
      a + "/" + d + " + " + b + "/" + d + " = " + (a + b) + "/" + d,
    ([d, a, b], k, x) => {
      let n = clamp(Math.ceil(((x - 60) * d) / 680), 0, d);
      return k === "a"
        ? [d, n, Math.min(b, d - n)]
        : [d, a, Math.max(0, n - a)];
    },
    ([d, a, b]) => [d, a, (b + 1) % (d - a + 1)],
    {
      normal: ([d, a, b]) => [
        d,
        Math.min(a, d),
        Math.min(b, Math.max(0, d - a)),
      ],
    },
  );
  add(
    "arrays",
    "Equal groups",
    "Maths",
    [
      field("Rows", 1, 10, 4),
      field("Per row", 1, 12, 6),
      toggle("Operation", "Multiply", "Share"),
    ],
    "Drag the corner to resize the array. Switch to Share to reverse the calculation.",
    "Can you make the same total with different rows?",
    ([r, c, s]) =>
      each(10, (j) =>
        each(12, (i) =>
          dot(
            111 + 52 * i,
            51 + 39 * j,
            14,
            j < r && i < c ? (j % 2 ? blue : sea) : "#DFE6E6",
          ),
        ),
      ) +
      grip("corner", 136 + 52 * (c - 1), 70 + (r - 1) * 39) +
      text(400, 457, s ? r + " equal groups" : r + " rows of " + c, 23),
    ([r, c, s]) =>
      s ? r * c + " ÷ " + r + " = " + c : r + " × " + c + " = " + r * c,
    (v, k, x, y) => [
      clamp(Math.round((y - 70) / 39) + 1, 1, 10),
      clamp(Math.round((x - 136) / 52) + 1, 1, 12),
      v[2],
    ],
    ([r, c, s]) => [r, (c % 12) + 1, s],
  );
  add(
    "coordinates",
    "Coordinate plane",
    "Maths",
    [field("x", -10, 10, 4), field("y", -10, 10, 7)],
    "Drag the point across the axes. The dashed guides trace each coordinate.",
    "What happens if you swap x and y?",
    ([a, b], show) => {
      const x = 400 + a * 20,
        y = 234 - b * 20;
      return (
        each(
          21,
          (i) =>
            line(
              200 + i * 20,
              34,
              200 + i * 20,
              434,
              i === 10 ? ink : "#BDD5D7",
              i === 10 ? 3 : 1,
            ) +
            line(
              200,
              34 + i * 20,
              600,
              34 + i * 20,
              i === 10 ? ink : "#BDD5D7",
              i === 10 ? 3 : 1,
            ) +
            (i % 2
              ? ""
              : text(200 + i * 20, 457, i - 10, 16) +
                text(172, 40 + i * 20, 10 - i, 16)),
        ) +
        text(630, 240, "x", 22) +
        text(400, 24, "y", 21) +
        (show
          ? `<g stroke-dasharray="6 5">${line(x, y, x, 234, blue)}${line(x, y, 400, y, red)}</g>`
          : "") +
        grip("point", x, y)
      );
    },
    ([x, y]) => "(" + x + ", " + y + ")",
    (v, k, x, y) => [
      clamp(Math.round((x - 400) / 20), -10, 10),
      clamp(Math.round((234 - y) / 20), -10, 10),
    ],
    ([x, y]) => [y, -x],
  );
  add(
    "angle",
    "Angle explorer",
    "Maths",
    [field("Degrees", 0, 180, 65)],
    "Drag the red arm around the protractor. The blue arm stays at zero.",
    "At what point does the angle become obtuse?",
    ([a], show) => {
      const ray = (d, r) => polar(395, 385, r, 90 - d);
      return (
        path("M65 385 A330 330 0 0 1 725 385 Z", ink, 2, "#E9F3F3") +
        each(
          37,
          (i) =>
            line(...ray(i * 5, 329), ...ray(i * 5, i % 2 ? 317 : 307), ink, 2) +
            (i % 2
              ? ""
              : text(ray(i * 5, 282)[0], ray(i * 5, 282)[1] + 6, i * 5, 18)),
        ) +
        path(
          "M395 385 L517 385 A122 122 0 0 0 " + ray(a, 122).join(" ") + " Z",
          gold,
          2,
          "#FFE1A1",
        ) +
        line(395, 385, 746, 385, blue, 7) +
        line(395, 385, ...ray(a, 234), red, 7) +
        dot(395, 385, 8, ink) +
        grip("angle", ...ray(a, 234)) +
        (show
          ? text(
              395,
              443,
              a === 0
                ? "Zero"
                : a < 90
                  ? "Acute"
                  : a === 90
                    ? "Right"
                    : a < 180
                      ? "Obtuse"
                      : "Straight",
              24,
            )
          : "")
      );
    },
    ([a]) => a + "°",
    (v, k, x, y) => [
      clamp(
        Math.round((Math.atan2(Math.max(0, 385 - y), x - 395) * 180) / Math.PI),
        0,
        180,
      ),
    ],
    ([a]) => [a >= 180 ? 0 : Math.min(180, a + 5)],
  );
  const places = ["Thousands", "Hundreds", "Tens", "Ones"];
  add(
    "place",
    "Place value",
    "Maths",
    places.map((s, i) => field(s, 0, 9, [4, 0, 5, 2][i])),
    "Tap a column to add one of its units. Watch ten ones regroup as a ten.",
    "What changes when you add one to the ones column nine times?",
    (v, show) =>
      each(4, (i) => {
        const x = 38 + 184 * i;
        return (
          box(x, 24, 171, 417, i % 2 ? sky : mint) +
          text(x + 85, 62, places[i], 22) +
          each(9, (j) =>
            box(
              x + 21,
              329 - j * 31,
              129,
              24,
              j < v[i] ? (i % 2 ? blue : sea) : white,
              6,
            ),
          ) +
          (show ? text(x + 85, 416, v[i], 43) : "") +
          hit(String(i), x, 24, 171, 417)
        );
      }),
    (v) =>
      Number(v.join("")) +
      " = " +
      v.map((a, i) => a * 10 ** (3 - i)).join(" + "),
    (v, k) => digits((Number(v.join("")) + 10 ** (3 - Number(k))) % 10000),
    (v) => digits((Number(v.join("")) + 1) % 10000),
    { tap: true },
  );
  function digits(n) {
    return String(n).padStart(4, "0").split("").map(Number);
  }
  add(
    "line",
    "Number line",
    "Maths",
    [field("Start", -10, 10, 2), field("Finish", -10, 10, 7)],
    "Drag the blue start and red finish. Each arc is one step.",
    "Can the same jump start on a negative number?",
    ([a, b]) =>
      line(40, 265, 760, 265) +
      each(
        21,
        (i) =>
          line(50 + 35 * i, 253, 50 + 35 * i, 279) +
          text(50 + 35 * i, 308, i - 10, 18),
      ) +
      each(Math.abs(b - a), (i) => {
        const s = Math.sign(b - a) * 35,
          x = 400 + 35 * a + s * i;
        return (
          path("M" + x + " 240 q" + s / 2 + " -60 " + s + " 0", sea, 4) +
          path(
            "M" +
              (x + s - 10 * Math.sign(s)) +
              " 234 L" +
              (x + s) +
              " 240 l0 -12",
            sea,
            3,
          )
        );
      }) +
      line(400 + 35 * a, 135, 400 + 35 * a, 247, blue) +
      line(400 + 35 * b, 281, 400 + 35 * b, 363, red) +
      grip("start", 400 + 35 * a, 135, blue) +
      grip("end", 400 + 35 * b, 363),
    ([a, b]) =>
      a + " " + (b < a ? "−" : "+") + " " + Math.abs(b - a) + " = " + b,
    (v, k, x) =>
      v.map((n, i) =>
        i === Number(k === "end")
          ? clamp(Math.round((x - 400) / 35), -10, 10)
          : n,
      ),
    ([a, b]) => [a, b === 10 ? -10 : b + 1],
  );
  add(
    "bars",
    "Bar graph",
    "Maths",
    ["Apples", "Pears", "Plums", "Oranges"].map((k, i) =>
      field(k, 0, 10, [4, 8, 3, 6][i]),
    ),
    "Drag the top of any bar, or use the controls to change the count.",
    "Which two groups have the biggest difference?",
    (v, show) =>
      each(
        11,
        (i) =>
          line(85, 392 - i * 33, 739, 392 - i * 33, "#CADCDA", 1) +
          text(62, 398 - i * 33, i, 17),
      ) +
      each(4, (i) => {
        const x = 173 + 155 * i,
          y = 392 - v[i] * 33;
        return (
          box(x - 53, y, 106, 392 - y, [red, sea, blue, "#B17119"][i], 6) +
          grip(String(i), x, y, ink) +
          text(x, 440, ["Apples", "Pears", "Plums", "Oranges"][i], 21) +
          (show ? text(x, y - 25, v[i], 22) : "")
        );
      }),
    (v) =>
      "Total " +
      v.reduce((s, n) => s + n, 0) +
      " · Range " +
      (Math.max(...v) - Math.min(...v)),
    (v, k, x, y) =>
      v.map((n, i) =>
        i === Number(k) ? clamp(Math.round((392 - y) / 33), 0, 10) : n,
      ),
    (v) => [v[1], v[2], v[3], v[0]],
  );
  // Science models use schematic scales. Animation is local and optional.
  const arrow = (x, y, a, b, c = ink, w = 5) => {
    const d = Math.atan2(b - y, a - x),
      point = (k) => [a - 15 * Math.cos(d + k), b - 15 * Math.sin(d + k)];
    return (
      line(x, y, a, b, c, w) +
      line(...point(0.56), a, b, c, w) +
      line(...point(-0.56), a, b, c, w)
    );
  };
  const label = (x, y, t, c = ink) =>
    box(x - 90, y - 23, 180, 46, white, 10, c) + text(x, y + 7, t, 19, c);
  add(
    "circuit",
    "Light a bulb",
    "Science",
    [
      toggle("Switch", "Open", "Closed"),
      toggle("Cell", "Connected", "Removed", 1),
      toggle("Filament", "Intact", "Broken"),
    ],
    "Tap the switch, cell or bulb. The lamp lights only when there is a complete path.",
    "Why can a closed switch still leave the bulb dark?",
    ([on, cell, broken], show) => {
      const live = on && cell && !broken;
      const wire = "M298 107 H128 V367 H365 M436 367 H668 V107 H468";
      return (
        path(wire, ink, 9) +
        (live
          ? `<path d="${wire}" fill="none" stroke="${gold}" stroke-width="5" stroke-dasharray="10 18"><animate attributeName="stroke-dashoffset" values="28;0" dur=".8s" repeatCount="indefinite"/></path>`
          : "") +
        dot(298, 107, 10, ink) +
        dot(468, 107, 10, ink) +
        line(298, 107, 458, on ? 107 : 34, red, 10) +
        dot(458, on ? 107 : 34, 11, red) +
        text(380, 157, on ? "Closed" : "Open", 20) +
        hit("0", 265, 5, 230, 160) +
        (cell
          ? line(365, 315, 365, 419, ink, 9) +
            line(436, 342, 436, 392, ink, 10) +
            text(338, 337, "+", 26) +
            text(464, 337, "−", 26)
          : box(361, 330, 78, 74, "#EBE7DF")) +
        text(400, 453, cell ? "Cell" : "Gap", 20) +
        hit("1", 320, 291, 170, 175) +
        (live
          ? each(12, (i) =>
              line(
                ...polar(668, 237, 70, i * 30),
                ...polar(668, 237, 90, i * 30),
                gold,
                6,
              ),
            )
          : "") +
        dot(668, 237, 57, live ? "#FFE490" : white, ink, 6) +
        line(629, 198, 707, 276, ink, 5) +
        (broken
          ? line(629, 276, 644, 261, red, 5) + line(690, 215, 707, 198, red, 5)
          : line(629, 276, 707, 198, ink, 5)) +
        text(663, 405, broken ? "Broken bulb" : "Bulb", 20) +
        hit("2", 571, 140, 191, 198) +
        (show
          ? label(
              380,
              234,
              live ? "Current flows" : "No current",
              live ? sea : red,
            )
          : "")
      );
    },
    ([on, c, b]) => (on && c && !b ? "Complete circuit" : "Incomplete circuit"),
    (v, k) => v.map((n, i) => (i === Number(k) ? 1 - n : n)),
    ([s, c, b]) => [1 - s, c, b],
    { tap: true },
  );
  add(
    "magnet",
    "Magnetic poles",
    "Science",
    [
      field("Gap", 0, 100, 25),
      toggle("Left magnet", "N faces in", "S faces in"),
      toggle("Right magnet", "N faces in", "S faces in"),
    ],
    "Drag the right magnet. Tap the left magnet to reverse its poles. Arrows show direction, not measured force.",
    "How does reversing one magnet change the force?",
    ([gap, a, b], show) => {
      const magnet = (x, flip) =>
        [0, 1]
          .map(
            (i) =>
              box(x + 107 * i, 185, 107, 100, i === flip ? red : blue, 4) +
              text(x + 107 * i + 53, 249, i === flip ? "N" : "S", 42, white),
          )
          .join("");
      const x = 300 + gap * 2.5,
        l = 100 - gap * 0.7;
      const force = (x, dir) =>
        arrow(x - dir * l * 0.5, 136, x + dir * l * 0.5, 136, sea, 8);
      return (
        magnet(58, 1 - a) +
        magnet(x, b) +
        hit("reverse", 58, 185, 214, 100) +
        hit("gap", x, 185, 214, 100) +
        (show
          ? force(165, a === b ? -1 : 1) + force(x + 107, a === b ? 1 : -1)
          : "") +
        line(272, 328, x, 328, muted) +
        dot(272, 328, 5, muted) +
        dot(x, 328, 5, muted) +
        text((272 + x) / 2, 366, "Gap", 19) +
        text(400, 437, "N = north     ·     S = south", 20)
      );
    },
    ([, a, b]) => (a === b ? "Like poles repel" : "Unlike poles attract"),
    ([g, a, b], k, x, y, start) =>
      k === "reverse"
        ? [g, 1 - a, b]
        : [clamp(Math.round(start.v[0] + (x - start.x) / 2.5), 0, 100), a, b],
    ([g, a, b]) => [g, a, 1 - b],
    { tapKeys: ["reverse"] },
  );
  add(
    "particles",
    "Water particles",
    "Science",
    [field("Temperature (°C)", -20, 120, 25)],
    "Drag the thermometer at normal atmospheric pressure. Particles are enlarged for clarity.",
    "What changes about the spacing and movement?",
    ([t], show) => {
      const state = t < 0 ? 0 : t === 0 ? 1 : t < 100 ? 2 : t === 100 ? 3 : 4;
      const y = 395 - (t + 20) * 2.3;
      return (
        box(44, 40, 495, 380, "#E6F2F6", 27, ink) +
        each(30, (i) => {
          const gas = state === 4 || (state === 3 && i % 2 === 0),
            solid = state === 0 || (state === 1 && i < 12);
          const x = gas
            ? 100 + ((i * 117) % 382)
            : solid
              ? 108 + (i % 6) * 73
              : 88 + (i % 6) * 78 + 13 * Math.sin(i * 9);
          const cy = gas
            ? 90 + ((i * 79) % 275)
            : solid
              ? 378 - Math.floor(i / 6) * 59
              : 384 - Math.floor(i / 6) * 33 + 6 * Math.cos(i);
          const r = gas ? 28 : solid ? 2 : 9;
          return `<g><animateTransform attributeName="transform" type="translate" values="0 0;${r * Math.sin(i + 1)} ${r * Math.cos(i)};${-r * Math.cos(i)} ${r * Math.sin(i)};0 0" dur="${0.7 + (i % 7) / 8}s" repeatCount="indefinite"/>${dot(x, cy, 12, gas ? blue : solid ? "#366683" : sea, white)}</g>`;
        }) +
        line(625, 73, 625, 395, "#D4E1E7", 24) +
        line(625, y, 625, 395, red, 16) +
        dot(625, 400, 21, red) +
        each(
          8,
          (i) =>
            line(649, 395 - i * 46, 665, 395 - i * 46) +
            text(677, 401 - i * 46, i * 20 - 20 + "°", 18, ink, "start"),
        ) +
        grip("thermo", 625, y) +
        hit("thermo", 588, 38, 80, 389) +
        (show
          ? text(
              290,
              455,
              [
                "Ice",
                "Melting / freezing",
                "Liquid water",
                "Boiling / condensing",
                "Water vapour",
              ][state],
              22,
            )
          : "")
      );
    },
    ([t]) => t + " °C",
    (v, k, x, y) => [clamp(Math.round((395 - y) / 2.3) - 20, -20, 120)],
    ([t]) => [t === 120 ? -20 : Math.min(120, t + 5)],
  );
  add(
    "reflection",
    "Reflect a ray",
    "Science",
    [field("Incidence (°)", 0, 85, 40)],
    "Drag the light source. Angles are measured from the dashed normal to the mirror.",
    "Which angle stays equal to the angle of incidence?",
    ([a], show) => {
      const ray = (d, r) => polar(400, 388, r, d);
      return (
        box(52, 390, 696, 24, sky, 3, ink) +
        text(400, 449, "Mirror", 21) +
        '<g stroke-dasharray="8 9">' +
        line(400, 53, 400, 384, muted, 3) +
        "</g>" +
        text(400, 39, "Normal", 19, muted) +
        arrow(...ray(-a, 297), 400, 388, red, 6) +
        grip("source", ...ray(-a, 297)) +
        (show
          ? arrow(400, 388, ...ray(a, 297), blue, 6) +
            path(
              "M" +
                ray(-a, 92).join(" ") +
                " A92 92 0 0 1 " +
                ray(a, 92).join(" "),
              sea,
              4,
            ) +
            text(122, 89, a + "° in", 24, red) +
            text(676, 89, a + "° out", 24, blue)
          : "")
      );
    },
    ([a]) => a + "° in = " + a + "° out",
    (v, k, x, y) => [
      clamp(
        Math.round(
          (Math.atan2(Math.max(0, 400 - x), Math.max(1, 388 - y)) * 180) /
            Math.PI,
        ),
        0,
        85,
      ),
    ],
    ([a]) => [(a + 5) % 90],
  );
  add(
    "orbit",
    "Earth and Mars",
    "Science",
    [field("Days elapsed", 0, 730, 0), toggle("Paths", "Hidden", "Visible", 1)],
    "Advance time or press Play. Circular paths and planet sizes are simplified. Both planets start aligned.",
    "Which planet completes a year first?",
    ([days, paths], show) => {
      const planet = (name, r, year, color, size) => {
        const [x, y] = polar(400, 235, r, (-days * 360) / year);
        return (
          (paths ? dot(400, 235, r, "none", "#64829C", 1.7) : "") +
          dot(x, y, size, color, white, 1.5) +
          dot(x - size * 0.28, y - size * 0.32, size * 0.33, "#FFFFFF77") +
          (show
            ? text(
                x + (x < 400 ? -27 : 27),
                y + 6,
                name,
                19,
                white,
                x < 400 ? "end" : "start",
              )
            : "")
        );
      };
      return (
        box(12, 12, 776, 446, "#112840", 28) +
        each(56, (i) =>
          dot(
            40 + ((i * 217) % 713),
            35 + ((i * 163) % 393),
            1 + (i % 3) * 0.3,
            "#85ADC3",
          ),
        ) +
        dot(400, 235, 60, "#FFFFFF10") +
        dot(400, 235, 48, "#FFB14044") +
        dot(400, 235, 37, gold) +
        text(400, 242, "Sun", 18) +
        planet("Earth", 115, 365.25, "#41B7B3", 15) +
        planet("Mars", 185, 687, "#EE7654", 11)
      );
    },
    ([d]) => "Day " + d,
    null,
    ([d, p]) => [d >= 730 ? 0 : Math.min(730, d + 5), p],
    { speed: 100 },
  );
  const stages = ["Evaporation", "Condensation", "Precipitation", "Collection"];
  add(
    "water",
    "Water cycle",
    "Geography",
    [field("Stage", 0, 3, 0, stages)],
    "Tap a numbered point to trace water through the landscape. Play follows one possible journey.",
    "Where does the energy for evaporation come from?",
    ([s], show) => {
      const points = [
        [170, 263],
        [320, 96],
        [584, 183],
        [399, 374],
      ];
      return (
        box(10, 12, 780, 442, "#D5EEFA", 22) +
        dot(102, 100, 46, gold) +
        each(10, (i) =>
          line(
            ...polar(102, 100, 57, i * 36),
            ...polar(102, 100, 68, i * 36),
            "#D79514",
            5,
          ),
        ) +
        path("M284 388 L567 112 L782 342 V445 H291Z", "none", 0, "#628C87") +
        path(
          "M475 202 L567 112 L650 200 L590 175 L563 201 L536 173Z",
          "none",
          0,
          white,
        ) +
        path(
          "M20 356 Q177 322 344 365 T781 371 L781 444 H20Z",
          "none",
          0,
          "#2687BD",
        ) +
        path("M585 234 Q465 254 514 285 T393 381", "#71C4E5", 17) +
        each(5, (i) => dot(299 + i * 53, 90 - (i % 2) * 22, 44, white)) +
        each(3, (i) =>
          arrow(
            85 + 70 * i,
            326,
            85 + 70 * i,
            208,
            s === 0 ? red : "#71A9C1",
            5,
          ),
        ) +
        each(
          6,
          (i) =>
            `<g>${s === 2 ? '<animateTransform attributeName="transform" type="translate" from="0 -15" to="-14 45" dur=".75s" repeatCount="indefinite"/>' : ""}${line(384 + i * 30, 152 + (i % 2) * 23, 375 + i * 30, 172 + (i % 2) * 23, blue, 5)}</g>`,
        ) +
        arrow(259, 81, 426, 81, s === 1 ? sea : "#85A5AE", 5) +
        arrow(540, 321, 425, 373, s === 3 ? gold : white, 6) +
        points
          .map(
            ([x, y], i) =>
              `<g data-move="${i}">${dot(x, y, 25, i === s ? red : ink, white, 3)}${text(x, y + 8, i + 1, 23, white)}</g>`,
          )
          .join("") +
        (show ? label(651, 49, stages[s], ink) : "")
      );
    },
    ([s]) => stages[s],
    (v, k) => [+k],
    ([s]) => [(s + 1) % 4],
    { speed: 2400, tap: true },
  );
  add(
    "sound",
    "Wave explorer",
    "Science",
    [field("Cycles per second", 1, 6, 3), field("Amplitude", 0, 10, 6)],
    "Move the red handle vertically. This slowed graph shows one second of vibration.",
    "How does the wave change if you double the frequency?",
    ([n, a], show) =>
      box(28, 44, 744, 355, sky, 16) +
      each(11, (i) => line(60 + 68 * i, 65, 60 + 68 * i, 372, "#B6D2E0", 1)) +
      line(60, 218, 740, 218, ink, 2) +
      path(
        each(
          341,
          (i) =>
            (i ? " L" : "M") +
            (60 + i * 2) +
            " " +
            (218 - 14 * a * Math.sin((i * 2 * Math.PI * n) / 340)),
        ),
        sea,
        5,
      ) +
      grip("amp", 60 + 170 / n, 218 - a * 14) +
      text(60, 434, "0 s", 19) +
      text(740, 434, "1 s", 19) +
      (show ? text(400, 434, n + " Hz", 22) : ""),
    ([n, a]) => n + " Hz · Amplitude " + a,
    (v, k, x, y) => [v[0], clamp(Math.round((218 - y) / 14), 0, 10)],
    ([n, a]) => [(n % 6) + 1, a],
  );
  const plantParts = ["Flower", "Leaf", "Stem", "Roots"];
  const plantRole = [
    "Makes seeds after pollination and fertilisation",
    "Uses light to make food",
    "Supports the plant and transports water",
    "Take up water and minerals",
  ];
  function pins(points, i, show, names) {
    return points
      .map(
        ([x, y, ax, ay], k) =>
          `<g data-move="${k}">${line(x, y, ax, ay, k === i ? red : muted, 3)}${dot(x, y, 7, k === i ? red : ink, white)}${k === i && show ? label(ax, ay, names[k], red) : dot(ax, ay, 23, k === i ? red : ink, white) + text(ax, ay + 8, k + 1, 23, white)}</g>`,
      )
      .join("");
  }
  add(
    "plant",
    "Inside a flowering plant",
    "Science",
    [field("Part", 0, 3, 0, plantParts)],
    "Hide the answer and tap a number. Reveal the name and explain the job of that part.",
    "Which parts help water travel from the soil to the leaves?",
    ([i], show) =>
      box(60, 320, 680, 120, "#F1E1CE", 20) +
      each(7, (j) =>
        path(
          "M400 320 Q" +
            (370 + j * 10) +
            " 376 " +
            (274 + 42 * j) +
            " " +
            (415 - 6 * Math.abs(3 - j)),
          "#895632",
          5,
        ),
      ) +
      path("M400 323 Q365 229 400 94", "#37734B", 14) +
      path(
        "M387 248 Q244 257 216 160 Q363 154 387 248Z",
        "#166047",
        3,
        "#67A954",
      ) +
      path(
        "M387 201 Q421 108 561 145 Q515 232 387 201Z",
        "#166047",
        3,
        "#79B965",
      ) +
      line(386, 245, 244, 178, white, 3) +
      line(386, 202, 535, 153, white, 3) +
      each(8, (j) => dot(...polar(400, 91, 42, j * 45), 26, "#E37956")) +
      dot(400, 91, 30, gold) +
      pins(
        [
          [406, 88, 628, 56],
          [497, 173, 652, 229],
          [387, 271, 153, 274],
          [362, 384, 157, 391],
        ],
        i,
        show,
        plantParts,
      ),
    ([i]) => plantRole[i],
    (v, k) => [+k],
    ([i]) => [(i + 1) % 4],
    { tap: true, speed: 2600 },
  );
  const cellParts = [
    "Nucleus",
    "Membrane",
    "Cytoplasm",
    "Cell wall",
    "Chloroplast",
    "Vacuole",
  ];
  const cellRole = [
    "Contains genetic material",
    "Controls what enters and leaves",
    "Where many chemical reactions occur",
    "Gives support and shape",
    "Uses light for photosynthesis",
    "Stores cell sap",
  ];
  add(
    "cell",
    "Cell structures",
    "Science",
    [
      toggle("Cell type", "Animal", "Plant", 1),
      field("Structure", 0, 5, 0, cellParts),
    ],
    "Select animal or plant. Tap a number to identify the structure in this simplified cell.",
    "Which parts are shared by both diagrams?",
    ([plant, i], show) => {
      const points = [
        [315, 169, 109, 98],
        [plant ? 222 : 239, 263, 108, 277],
        [361, 310, 666, 374],
      ];
      if (plant)
        points.push(
          [596, 105, 688, 53],
          [500, 119, 684, 178],
          [497, 257, 684, 276],
        );
      return (
        (plant
          ? box(201, 51, 398, 363, "#89BD6E", 44, sea) +
            box(222, 73, 356, 320, "#DEEDBF", 31, sea) +
            box(377, 173, 162, 142, "#BBE7F3", 38, blue) +
            each(5, (j) =>
              box(243 + j * 58, j % 2 ? 104 : 335, 46, 28, sea, 14),
            ) +
            box(477, 104, 46, 28, sea, 14)
          : '<ellipse cx="400" cy="236" rx="163" ry="169" fill="#F8D6C2" stroke="#B3412C" stroke-width="6"/>') +
        dot(315, 169, 45, "#8468AE", "#532067", 4) +
        dot(327, 160, 13, "#46265B") +
        each(3, (j) =>
          path(
            "M" + (280 + j * 30) + " " + (244 + j * 21) + " q10 -20 24 0 t24 0",
            red,
            6,
          ),
        ) +
        pins(points, i, show, cellParts)
      );
    },
    ([, i]) => cellRole[i],
    ([p], k) => [p, +k],
    ([p, i]) => [p, (i + 1) % (p ? 6 : 3)],
    { tap: true, speed: 2600, normal: ([p, i]) => [p, i % (p ? 6 : 3)] },
  );
  add(
    "binary",
    "Binary switches",
    "ICT",
    [field("Value", 0, 255, 13)],
    "Tap a switch to turn a bit on or off. Add the place values of the active bits.",
    "Which bit always changes when you add one?",
    ([n], show) =>
      each(8, (i) => {
        const weight = 2 ** (7 - i),
          on = n & weight,
          x = 85 + 90 * i;
        return (
          box(x - 38, 89, 76, 250, on ? mint : "#EBEFEF", 24) +
          text(x, 130, weight, 24) +
          box(x - 24, 159, 48, 91, on ? sea : muted, 24) +
          dot(x, on ? 184 : 225, 17, white) +
          text(x, 306, on ? 1 : 0, 32) +
          hit(String(i), x - 39, 89, 78, 250)
        );
      }) +
      (show
        ? text(
            400,
            405,
            Array.from({ length: 8 }, (_, i) => 2 ** (7 - i))
              .filter((k) => n & k)
              .join(" + ") || "0",
            26,
          )
        : ""),
    ([n]) => n.toString(2).padStart(8, "0") + "₂ = " + n,
    ([n], k) => [n ^ (1 << (7 - k))],
    ([n]) => [(n + 1) % 256],
    { tap: true },
  );
  add(
    "loop",
    "Run a loop",
    "ICT",
    [
      field("Start score", -10, 20, 2),
      field("Add each turn", -5, 10, 3),
      field("Repeats", 1, 8, 4),
      field("Turns run", 0, 8, 0),
    ],
    "Use Step to run one turn. Tap the trace boxes to inspect an earlier score.",
    "Predict the final value before running the loop.",
    ([a, b, n, t], show) =>
      box(52, 56, 326, 74, blue) +
      text(76, 102, "set score to " + a, 24, white, "start") +
      box(52, 140, 326, 166, "#723EA0") +
      text(76, 183, "repeat " + n + " times", 24, white, "start") +
      box(78, 204, 279, 72, t ? sea : ink) +
      text(94, 249, "change score by " + b, 21, white, "start") +
      arrow(402, 173, 459, 173) +
      box(484, 77, 266, 213, mint, 24) +
      text(617, 132, "SCORE", 19, sea) +
      text(617, 217, show ? a + b * t : "?", 68) +
      text(617, 263, "Turn " + t + " of " + n, 19) +
      each(
        n + 1,
        (i) =>
          box(48 + i * 79, 347, 69, 76, i === t ? ink : i < t ? mint : sky) +
          text(
            82 + i * 79,
            393,
            i <= t && show ? a + i * b : "?",
            23,
            i === t ? white : ink,
          ) +
          hit(String(i), 48 + i * 79, 347, 69, 76),
      ),
    ([a, b, n, t]) =>
      a + " + " + t + " × " + (b < 0 ? "(" + b + ")" : b) + " = " + (a + b * t),
    ([a, b, n], k) => [a, b, n, +k],
    ([a, b, n, t]) => [a, b, n, t === n ? 0 : t + 1],
    {
      tap: true,
      normal: ([a, b, n, t]) => [a, b, n, Math.min(t, n)],
      stop: (v) => v[3] === v[2],
    },
  );
  add(
    "condition",
    "Choose a path",
    "ICT",
    [field("Score", 0, 20, 8), field("Target", 1, 20, 10)],
    "Change the score or target. The test includes equality. Tap the number line to set a score.",
    "What happens when the score exactly matches the target?",
    ([n, t], show) => {
      const yes = show && n >= t,
        no = show && n < t;
      return (
        line(80, 67, 720, 67, ink, 4) +
        each(
          21,
          (i) =>
            line(80 + i * 32, 61, 80 + i * 32, 77) +
            text(80 + 32 * i, 102, i, 16),
        ) +
        grip("score", 80 + n * 32, 67) +
        hit("score", 53, 19, 690, 91) +
        path("M400 123 L575 206 L400 289 L225 206 Z", ink, 3, sky) +
        text(400, 216, n + " ≥ " + t + " ?", 30) +
        arrow(226, 206, 146, 206, yes ? sea : muted) +
        arrow(574, 206, 655, 206, no ? red : muted) +
        text(105, 211, "Yes", 20) +
        text(692, 211, "No", 20) +
        arrow(105, 233, 105, 343, yes ? sea : muted) +
        arrow(692, 233, 692, 343, no ? red : muted) +
        box(24, 360, 209, 72, yes ? sea : "#E8ECEE") +
        text(128, 404, "Ring bell", 24, yes ? white : ink) +
        box(562, 360, 214, 72, no ? red : "#E8ECEE") +
        text(669, 404, "Keep playing", 23, no ? white : ink)
      );
    },
    ([n, t]) => (n >= t ? "True · Ring bell" : "False · Keep playing"),
    ([, t], k, x) => [clamp(Math.round((x - 80) / 32), 0, 20), t],
    ([n, t]) => [n === 20 ? 0 : n + 1, t],
  );
  const operations = ["Add", "Subtract", "Multiply", "Average"];
  add(
    "sheet",
    "Formula explorer",
    "ICT",
    [
      field("A1", 0, 50, 7),
      field("B1", 0, 50, 5),
      field("Operation", 0, 3, 0, operations),
    ],
    "Change either input cell. Tap C1 to cycle through four formulas.",
    "Which cells affect C1 when the formula stays the same?",
    ([a, b, k], show) =>
      box(63, 56, 674, 72, mint) +
      text(97, 101, "fx", 25, sea) +
      text(
        160,
        101,
        ["=A1+B1", "=A1−B1", "=A1*B1", "=AVERAGE(A1:B1)"][k],
        28,
        ink,
        "start",
      ) +
      each(
        3,
        (i) =>
          box(120 + i * 199, 157, 194, 60, ink, 5) +
          text(217 + i * 199, 195, "ABC"[i], 22, white) +
          box(120 + i * 199, 221, 194, 121, [sky, "#FFECBC", mint][i], 6) +
          text(
            217 + i * 199,
            297,
            [a, b, show ? [a + b, a - b, a * b, (a + b) / 2][k] : "?"][i],
            48,
          ) +
          hit(String(i), 120 + i * 199, 221, 194, 121),
      ) +
      text(84, 291, 1, 24) +
      text(400, 406, "Tap A1 or B1 to add one.", 22, muted),
    ([a, b, k]) => "C1 = " + [a + b, a - b, a * b, (a + b) / 2][k],
    (v, k) =>
      v.map((n, i) => (i === Number(k) ? (n + 1) % (i === 2 ? 4 : 51) : n)),
    ([a, b, k]) => [(a + 1) % 51, b, k],
    { tap: true },
  );
  const devices = [
    "Keyboard",
    "Mouse",
    "Microphone",
    "Monitor",
    "Printer",
    "Speakers",
  ];
  const roles = [
    "Type a word",
    "Move the pointer",
    "Record a voice",
    "Show a picture",
    "Print a page",
    "Play music",
  ];
  function device(i, x, y) {
    const art = [
      box(-62, -27, 124, 60, ink, 6) +
        each(21, (k) =>
          box(
            -55 + (k % 7) * 16,
            -19 + Math.floor(k / 7) * 13,
            13,
            10,
            white,
            2,
          ),
        ) +
        box(-32, 21, 64, 6, white, 2),
      box(-30, -43, 60, 86, ink, 30) +
        line(0, -39, 0, -13, white, 4) +
        box(-4, -33, 8, 15, gold, 3),
      box(-17, -46, 34, 57, blue, 17) +
        path("M-27 -9 V-4 A27 27 0 0 0 27 -4 V-9", ink, 6) +
        line(0, 23, 0, 40) +
        line(-21, 40, 21, 40),
      box(-56, -40, 112, 72, ink, 6) +
        box(-49, -33, 98, 56, sky, 3) +
        line(0, 32, 0, 43, ink, 7) +
        line(-23, 44, 23, 44, ink, 6) +
        dot(18, -13, 10, gold) +
        path("M-48 22 L-15 -12 L10 22Z", sea, 1, sea),
      box(-32, -46, 64, 48, white, 3, ink) +
        box(-55, -17, 110, 53, blue, 8) +
        box(-37, 8, 74, 40, white, 2, ink) +
        line(-21, 23, 24, 23) +
        line(-21, 33, 10, 33),
      box(-30, -45, 60, 90, ink, 7) +
        dot(0, 11, 21, mint) +
        dot(0, 11, 10, sea) +
        dot(0, -24, 8, white),
    ];
    return `<g transform="translate(${x} ${y})">${art[i]}</g>`;
  }
  add(
    "devices",
    "Input or output?",
    "ICT",
    [field("Device", 0, 5, 0, devices)],
    "Tap a device. Ask whether information travels into the computer or comes out.",
    "Which other device could you use for the same job?",
    ([v], show) =>
      each(6, (i) => {
        const x = 149 + 251 * (i % 3),
          y = 106 + 178 * Math.floor(i / 3);
        return (
          box(
            x - 110,
            y - 76,
            220,
            153,
            v === i ? mint : white,
            15,
            v === i ? sea : "#D0E0E2",
          ) +
          device(i, x, y - 12) +
          text(x, y + 62, devices[i], 21) +
          hit(String(i), x - 110, y - 76, 220, 153)
        );
      }) + text(400, 424, roles[v], 28, ink),
    ([v]) =>
      v < 3 ? "Input · into the computer" : "Output · from the computer",
    (v, k) => [+k],
    ([v]) => [(v + 1) % 6],
    { tap: true, speed: 2200 },
  );
  const sentence = ["The", "little", "fox", "jumps", "over", "a", "log"];
  const types = [
    "Article",
    "Adjective",
    "Noun",
    "Verb",
    "Preposition",
    "Article",
    "Noun",
  ];
  add(
    "words",
    "Word detective",
    "English",
    [field("Word", 0, 6, 1, sentence)],
    "Tap a word. Reveal its job in this sentence, then choose another word with the same job.",
    "Can you replace the selected word without changing its job?",
    ([v], show) => {
      let x = 39;
      return (
        text(400, 95, "What job does this word do?", 31) +
        sentence
          .map((s, i) => {
            const w = s.length * 13 + 33,
              left = x;
            x += w + 9;
            return (
              box(
                left,
                183,
                w,
                71,
                i === v ? sea : white,
                10,
                i === v ? sea : "#C4D9DA",
              ) +
              text(left + w / 2, 227, s, 22, i === v ? white : ink) +
              hit(String(i), left, 183, w, 71) +
              (v === i
                ? arrow(left + w / 2, 318, left + w / 2, 267, red, 4)
                : "")
            );
          })
          .join("") +
        text(400, 382, show ? types[v] : "Discuss with a partner", 30, red)
      );
    },
    ([v]) =>
      [
        "Introduces a particular noun",
        "Describes the fox",
        "Names an animal",
        "Shows the action",
        "Shows the path of the jump",
        "Introduces a noun",
        "Names a thing",
      ][v],
    (v, k) => [+k],
    ([i]) => [(i + 1) % 7],
    { tap: true, speed: 2200 },
  );
  const events = ["Sputnik 1", "First human in space", "First Moon landing"];
  add(
    "timeline",
    "Space exploration",
    "History",
    [field("Year", 1957, 1969, 1961)],
    "Drag the year along the timeline. Reveal events up to the selected year.",
    "Which gap lasted longer? How many years longer?",
    ([y], show) =>
      line(82, 290, 718, 290, ink, 4) +
      each(
        13,
        (i) =>
          line(82 + i * 53, 280, 82 + i * 53, 305, ink, 2) +
          text(82 + i * 53, 330, 1957 + i, 16),
      ) +
      [1957, 1961, 1969]
        .map((yr, i) => {
          const x = 82 + (yr - 1957) * 53,
            h = 108 + 73 * (i % 2);
          return (
            line(x, 275, x, h, muted, 2) +
            dot(x, h, 11, yr <= y ? sea : muted) +
            text(
              clamp(x, 110, 680),
              h - 25,
              show && yr <= y ? events[i] : "?",
              20,
            )
          );
        })
        .join("") +
      grip("year", 82 + (y - 1957) * 53, 290) +
      hit("year", 54, 255, 692, 90) +
      text(400, 405, y, 37),
    ([y]) => events[y >= 1969 ? 2 : y >= 1961 ? 1 : 0],
    (v, k, x) => [clamp(Math.round((x - 82) / 53) + 1957, 1957, 1969)],
    ([y]) => [y >= 1969 ? 1957 : y + 1],
  );
  add(
    "money",
    "Coin counter",
    "Maths",
    [
      field("1-cent coins", 0, 9, 4),
      field("5-cent coins", 0, 9, 3),
      field("10-cent coins", 0, 9, 2),
      field("25-cent coins", 0, 9, 1),
    ],
    "Tap a pile to add a coin. Use the minus control to remove one.",
    "Can you make the same total with fewer coins?",
    (v, show) =>
      each(4, (i) => {
        const x = 128 + 181 * i,
          n = [1, 5, 10, 25][i];
        return (
          box(x - 80, 38, 160, 392, i % 2 ? sky : mint) +
          text(x, 82, n + "¢", 29) +
          each(
            v[i],
            (j) =>
              dot(x, 346 - 27 * j, 23, gold, "#986115") +
              text(x, 352 - 27 * j, n, 16),
          ) +
          (show ? text(x, 408, v[i] * n + "¢", 23) : "") +
          hit(String(i), x - 80, 38, 160, 392)
        );
      }),
    (v) => "$" + ((v[0] + 5 * v[1] + 10 * v[2] + 25 * v[3]) / 100).toFixed(2),
    (v, k) => v.map((n, i) => (i === +k ? Math.min(9, n + 1) : n)),
    (v) => [(v[0] + 1) % 10, ...v.slice(1)],
    { tap: true },
  );
  add(
    "ruler",
    "Measure length",
    "Maths",
    [field("Start (cm)", 0, 19, 3), field("End (cm)", 1, 20, 14)],
    "Move either end of the pencil. The ruler is a diagram and is not life size.",
    "If you slide the pencil two spaces to the right, does its length change?",
    ([a, b]) => {
      const left = 60 + 34 * a,
        right = 60 + 34 * b;
      return (
        box(38, 242, 724, 115, "#FFE4A6", 9, "#956226") +
        each(
          101,
          (i) =>
            line(
              60 + 6.8 * i,
              244,
              60 + 6.8 * i,
              i % 5 ? 265 : 295,
              ink,
              i % 5 ? 1 : 3,
            ) + (i % 5 ? "" : text(60 + 6.8 * i, 326, i / 5, 18)),
        ) +
        box(left, 163, right - left - 18, 38, gold, 3) +
        path(
          "M" +
            (right - 18) +
            " 163 L" +
            right +
            " 182 L" +
            (right - 18) +
            " 201Z",
          "#704923",
          2,
          "#E1B78F",
        ) +
        line(left, 120, left, 234, blue, 2) +
        line(right, 120, right, 234, red, 2) +
        grip("left", left, 120, blue) +
        grip("right", right, 120) +
        text(400, 407, "Centimetres", 23)
      );
    },
    ([a, b]) => b + " − " + a + " = " + (b - a) + " cm",
    ([a, b], k, x) =>
      k === "left"
        ? [clamp(Math.round((x - 60) / 34), 0, b - 1), b]
        : [a, clamp(Math.round((x - 60) / 34), a + 1, 20)],
    ([a, b]) => [a, b === 20 ? a + 1 : b + 1],
    { normal: ([a, b]) => [a, Math.max(a + 1, b)] },
  );
  add(
    "area",
    "Area and perimeter",
    "Maths",
    [field("Width", 1, 14, 6), field("Height", 1, 9, 4)],
    "Drag the corner. The tiles measure area and the red boundary measures perimeter.",
    "Can two rectangles have equal areas but different perimeters?",
    ([w, h], show) =>
      each(9, (j) =>
        each(14, (i) =>
          box(
            110 + i * 41,
            43 + j * 41,
            40,
            40,
            i < w && j < h ? mint : "#ECF0F0",
            1,
          ),
        ),
      ) +
      box(109, 42, 41 * w, 41 * h, "none", 2, red) +
      grip("corner", 109 + 41 * w, 42 + 41 * h) +
      (show
        ? text(109 + w * 20.5, 30, w + " units", 18) +
          text(62, 48 + h * 20.5, h + " units", 18)
        : ""),
    ([w, h]) =>
      "Area " + w * h + " units² · Perimeter " + 2 * (w + h) + " units",
    (v, k, x, y) => [
      clamp(Math.round((x - 109) / 41), 1, 14),
      clamp(Math.round((y - 42) / 41), 1, 9),
    ],
    ([w, h]) => [(w % 14) + 1, h],
  );
  add(
    "percent",
    "Hundred square",
    "Maths",
    [field("Shaded squares", 0, 100, 35)],
    "Tap the last square you want shaded. Each square represents one hundredth.",
    "Which decimal names the shaded part?",
    ([n], show) =>
      each(100, (i) =>
        box(
          197 + (i % 10) * 41,
          31 + Math.floor(i / 10) * 41,
          38,
          38,
          i < n ? (i < 50 ? sea : blue) : "#E1E9EF",
          5,
        ),
      ) +
      hit("shade", 197, 31, 410, 410) +
      (show ? text(698, 244, n + "%", 31) : ""),
    ([n]) => n + "/100 = " + (n / 100).toFixed(2) + " = " + n + "%",
    (v, k, x, y) => [
      1 +
        10 * clamp(Math.floor((y - 31) / 41), 0, 9) +
        clamp(Math.floor((x - 197) / 41), 0, 9),
    ],
    ([v]) => [v === 100 ? 0 : Math.min(100, v + 5)],
  );
  add(
    "columns",
    "Column arithmetic",
    "Maths",
    [
      field("First number", 0, 999, 58),
      field("Second number", 0, 999, 99),
      toggle("Operation", "Add", "Subtract"),
      field("Digits solved", 0, 4, 0),
    ],
    "Use Step to reveal one column at a time. Start with the ones.",
    "Which columns need regrouping? Explain your reasoning.",
    ([a, b, minus, t], show) => {
      const n = minus ? a - b : a + b;
      return (
        each(4, (i) => {
          const x = 230 + i * 114,
            k = 10 ** (3 - i);
          return (
            box(x - 51, 36, 102, 381, t === 4 - i ? mint : sky) +
            text(x, 77, ["1000", "100", "10", "1"][i], 19) +
            text(x, 161, k === 1 || a >= k ? Math.floor(a / k) % 10 : "", 48) +
            text(x, 255, k === 1 || b >= k ? Math.floor(b / k) % 10 : "", 48) +
            text(
              x,
              380,
              show && t >= 4 - i
                ? k === 1 || Math.abs(n) >= k
                  ? Math.floor(Math.abs(n) / k) % 10
                  : ""
                : "·",
              52,
              sea,
            )
          );
        }) +
        line(103, 292, 639, 292, ink, 4) +
        text(130, 255, minus ? "−" : "+", 49) +
        (n < 0 && show && t === 4 ? text(130, 380, "−", 49, sea) : "") +
        (minus && b > a
          ? text(
              400,
              454,
              "Find the difference, then apply the negative sign.",
              17,
              red,
            )
          : "")
      );
    },
    ([a, b, k, t]) =>
      t === 4
        ? (k ? a - b : a + b).toString()
        : ["Start with ones", "Ones", "Tens", "Hundreds"][t],
    null,
    ([a, b, k, t]) => [a, b, k, (t + 1) % 5],
    { stop: (v) => v[3] === 4 },
  );
  add(
    "probability",
    "Probability wheel",
    "Maths",
    [field("Teal sections", 0, 8, 3), field("Spin to section", 1, 8, 1)],
    "Drag around the wheel to choose a section. New example chooses fresh settings.",
    "What fraction of this fair wheel is teal?",
    ([a, n], show) =>
      each(8, (i) => {
        const start = polar(400, 235, 201, 45 * i),
          end = polar(400, 235, 201, 45 * (i + 1));
        return (
          path(
            "M400 235 L" +
              start.join(" ") +
              " A201 201 0 0 1 " +
              end.join(" ") +
              " Z",
            white,
            4,
            i < a ? sea : gold,
          ) +
          text(
            ...polar(400, 241, 161, i * 45 + 22.5),
            i + 1,
            25,
            i < a ? white : ink,
          )
        );
      }) +
      arrow(400, 235, ...polar(400, 235, 124, n * 45 - 22.5), ink, 8) +
      dot(400, 235, 15, ink, white, 4) +
      dot(400, 235, 209, "transparent").replace(
        "<circle",
        '<circle data-move="spin"',
      ),
    ([a, n]) => "P(teal) = " + a + "/8 · " + (n <= a ? "Teal" : "Gold"),
    ([a], k, x, y) => [
      a,
      1 +
        Math.floor(
          mod((Math.atan2(x - 400, 235 - y) * 180) / Math.PI, 360) / 45,
        ),
    ],
    ([a, n]) => [a, (n % 8) + 1],
    { speed: 300 },
  );
  // Shared keyboard/pointer reordering for sentence building and algorithms.
  // Store an index into a finite permutation table so links contain no free text.
  const orders = [
    [0, 1, 2],
    [0, 2, 1],
    [1, 0, 2],
    [1, 2, 0],
    [2, 0, 1],
    [2, 1, 0],
  ];
  function reorder(v, key, x, y, start) {
    const from = Number(key),
      to = clamp(Math.floor((x - 40) / 240), 0, 2);
    const p = orders[start.v[0]].slice();
    p.splice(to, 0, p.splice(from, 1)[0]);
    return [orders.findIndex((o) => o.join() === p.join()), ...v.slice(1)];
  }
  const chips = (items, order, selected = -1) =>
    orders[order]
      .map((j, i) => {
        const x = 48 + 239 * i;
        return (
          box(x, 73, 222, 84, i === selected ? sea : ink, 14) +
          text(x + 111, 126, items[j], 23, white) +
          text(x + 111, 53, i + 1, 19, muted) +
          hit(String(i), x, 67, 222, 98)
        );
      })
      .join("");
  const phrasing = ["The bird", "eats", "a seed"];
  const alternatives = [
    "The bird eats a seed.",
    "The bird a seed eats.",
    "Eats the bird a seed.",
    "Eats a seed the bird.",
    "A seed the bird eats.",
    "A seed eats the bird.",
  ];
  add(
    "sentence",
    "Build a sentence",
    "English",
    [
      field(
        "Word order",
        0,
        5,
        3,
        orders.map((o) =>
          o.map((n) => ["Subject", "Verb", "Object"][n]).join(" / "),
        ),
      ),
      field("Tense", 0, 2, 1, ["Past", "Present", "Future"]),
      toggle("Add detail", "Short", "Expanded"),
    ],
    "Drag a phrase into position. Change the tense or expand the sentence.",
    "Which word changes when the action moves to the past?",
    ([o, t, e], show) => {
      const parts = [
        e ? "The tiny bird" : "The bird",
        ["ate", "eats", "will eat"][t],
        e ? "a golden seed" : "a seed",
      ];
      return (
        chips(parts, o) +
        text(400, 211, "Slide a phrase left or right", 20, muted) +
        (show
          ? each(3, (i) => {
              const x = 159 + i * 239;
              return (
                arrow(x, 259, x, 293, red, 4) +
                label(
                  x,
                  342,
                  ["Subject", "Verb", "Object"][orders[o][i]],
                  tealFor(i),
                )
              );
            })
          : "")
      );
    },
    ([o, t, e]) =>
      alternatives[o]
        .replace(/eats/i, (w) => {
          let verb = ["ate", "eats", "will eat"][t];
          return w === "Eats" ? verb[0].toUpperCase() + verb.slice(1) : verb;
        })
        .replace("bird", e ? "tiny bird" : "bird")
        .replace("seed", e ? "golden seed" : "seed"),
    reorder,
    ([o, t, e]) => [o, (t + 1) % 3, e],
  );
  function tealFor(i) {
    return [sea, blue, red][i];
  }
  const commands = ["Take 2 steps", "Turn right", "Take 1 step"];
  function walk(o, t) {
    let x = 0,
      y = 0,
      dir = 0;
    const segments = [];
    for (const k of orders[o].slice(0, t)) {
      if (k === 1) {
        dir = 1;
        continue;
      }
      const n = k === 0 ? 2 : 1,
        oldX = x,
        oldY = y;
      if (!dir) x += n;
      else y += n;
      segments.push([oldX, oldY, x, y]);
    }
    return { x, y, dir, segments };
  }
  add(
    "algorithm",
    "Robot instructions",
    "ICT",
    [
      field(
        "Program",
        0,
        5,
        2,
        orders.map((o) => o.map((n) => ["2", "Turn", "1"][n]).join(" → ")),
      ),
      field("Steps run", 0, 3, 0),
    ],
    "Drag the commands into order. The robot starts facing right. Run the program with Step or Play.",
    "How does changing the turn change the final square?",
    ([o, t], show) => {
      const { x, y, dir, segments } = walk(o, t),
        px = 250 + x * 80,
        py = 205 + y * 70;
      return (
        chips(commands, o, t - 1) +
        each(16, (i) =>
          box(
            212 + (i % 4) * 80,
            173 + Math.floor(i / 4) * 70,
            76,
            65,
            i === 6 ? gold : sky,
            8,
          ),
        ) +
        text(410, 281, "Goal", 18) +
        (show || t > 0
          ? segments
              .map(([a, b, c, d]) =>
                line(
                  250 + a * 80,
                  205 + b * 70,
                  250 + c * 80,
                  205 + d * 70,
                  sea,
                  6,
                ),
              )
              .join("") +
            box(px - 22, py - 22, 44, 44, ink, 10) +
            dot(px - 8, py - 4, 4, white) +
            dot(px + 8, py - 4, 4, white) +
            arrow(
              px - 8,
              py + 10,
              px + (dir ? -8 : 14),
              py + (dir ? 28 : 10),
              white,
              3,
            )
          : dot(250, 205, 9, blue)) +
        text(630, 267, "Step " + t + " of 3", 19)
      );
    },
    ([o, t]) => {
      const { x, y } = walk(o, t);
      return x === 2 && y === 1
        ? "Goal reached"
        : "Column " + (x + 1) + " · Row " + (y + 1);
    },
    (v, k, x, y, start) => [reorder(v, k, x, y, start)[0], 0],
    ([o, t]) => [o, (t + 1) % 4],
    { stop: (v) => v[1] === 3 },
  );
  const ipoNames = ["Input", "Process", "Output"];
  const ipoScenarios = [
    ["Press A", "Read key code", "Display A"],
    ["Click Print", "Prepare page", "Print page"],
    ["Say hello", "Encode audio", "Play sound"],
  ];
  add(
    "ipo",
    "Input, process, output",
    "ICT",
    [
      field("Example", 0, 2, 0, ["Type", "Print", "Listen"]),
      field("Stage", 0, 2, 0, ipoNames),
    ],
    "Tap a stage, or press Play to trace a signal through the computer.",
    "Which part changes the input into useful information?",
    ([s, n], show) =>
      each(3, (i) => {
        const x = 147 + i * 253;
        const art =
          i === 1
            ? box(x - 53, 167, 106, 90, blue, 10) +
              box(x - 40, 180, 80, 64, ink, 5) +
              text(x, 221, "CPU", 25, white) +
              each(
                6,
                (j) =>
                  line(x - 38 + j * 15, 155, x - 38 + j * 15, 166, ink, 5) +
                  line(x - 38 + j * 15, 258, x - 38 + j * 15, 270, ink, 5),
              )
            : device(i === 0 ? s : 3 + s, x, 211);
        return (
          box(
            x - 103,
            89,
            206,
            278,
            n === i ? mint : white,
            20,
            n === i ? sea : "#CBD9DA",
          ) +
          art +
          text(x, 127, i + 1, 21, ink) +
          text(x, 325, ipoScenarios[s][i], 19) +
          (show && i <= n ? text(x, 413, ipoNames[i], 23, sea) : "") +
          (i < 2
            ? arrow(x + 108, 211, x + 140, 211, n > i ? sea : muted, 5)
            : "") +
          hit(String(i), x - 103, 89, 206, 278)
        );
      }),
    ([s, n]) => ipoNames[n] + " · " + ipoScenarios[s][n],
    ([s], k) => [s, +k],
    ([s, n]) => [s, (n + 1) % 3],
    { tap: true, speed: 1900 },
  );
  const netStations = ["Laptop", "Switch", "Printer"];
  add(
    "network",
    "Network journey",
    "ICT",
    [
      field("Packet position", 0, 10, 0),
      toggle("Printer cable", "Unplugged", "Connected", 1),
    ],
    "Move the packet or tap the printer cable. A disconnected cable blocks delivery.",
    "Can two devices on the same local network communicate without the internet?",
    ([p, c], show) => {
      const x = 130 + 54 * p;
      return (
        line(130, 240, 400, 240, ink, 7) +
        line(400, 240, 505, 240, ink, 7) +
        line(554, 240, 670, 240, ink, 7) +
        line(505, 240, 554, c ? 240 : 196, c ? sea : red, 9) +
        device(3, 130, 240) +
        device(4, 670, 240) +
        box(337, 210, 126, 60, ink) +
        each(4, (i) => box(350 + 27 * i, 227, 18, 23, mint, 2)) +
        each(3, (i) => text(130 + i * 270, 346, netStations[i], 23)) +
        text(532, 141, c ? "Connected" : "Gap", 20, c ? sea : red) +
        hit("cable", 478, 150, 104, 126) +
        box(x - 26, 175, 52, 36, gold, 5, ink) +
        path("M" + (x - 26) + " 175 l26 22 26 -22", ink, 2) +
        hit("packet", x - 30, 154, 60, 64) +
        (show
          ? text(
              400,
              421,
              p === 10
                ? "Print job received"
                : !c && p >= 5
                  ? "Waiting at the switch"
                  : "Packet in transit",
              21,
            )
          : "")
      );
    },
    ([p, c]) =>
      p === 10
        ? "Delivered"
        : !c && p >= 5
          ? "Cable disconnected"
          : "Step " + p + " of 10",
    ([p, c], k, x) =>
      k === "cable"
        ? [Math.min(p, 5), 1 - c]
        : [clamp(Math.round((x - 130) / 54), 0, c ? 10 : 5), c],
    ([p, c]) => [p === 10 ? 0 : Math.min(p + 1, c ? 10 : 5), c],
    {
      tapKeys: ["cable"],
      speed: 440,
      normal: ([p, c]) => [Math.min(p, c ? 10 : 5), c],
      counter: 0,
      stop: ([p, c]) => p === (c ? 10 : 5),
    },
  );
  const compass = [
    "North",
    "North-east",
    "East",
    "South-east",
    "South",
    "South-west",
    "West",
    "North-west",
  ];
  add(
    "map",
    "Map directions",
    "Geography",
    [field("East of school", -3, 3, 2), field("North of school", -3, 3, 1)],
    "Drag the marker from the school. Each grid interval represents 1 km. North is up.",
    "How far would you walk if you could only follow the grid lines?",
    ([x, y], show) => {
      const a = 328 + 60 * x,
        b = 236 - 60 * y;
      return (
        box(102, 12, 448, 448, "#E1EFD9", 14) +
        path("M125 20 Q235 160 155 282 T145 453", "#8DCDE2", 29) +
        each(
          7,
          (i) =>
            line(148 + i * 60, 56, 148 + i * 60, 416, "#A9BDB8", 2) +
            line(148, 56 + i * 60, 508, 56 + i * 60, "#A9BDB8", 2),
        ) +
        (show
          ? line(328, 236, a, 236, blue, 5) + line(a, 236, a, b, red, 5)
          : "") +
        box(310, 225, 36, 30, white, 2, ink) +
        path("M305 225 L328 208 L351 225Z", red, 2, red) +
        box(322, 236, 12, 18, ink, 0) +
        text(328, 279, "School", 16) +
        dot(665, 176, 70, white, ink) +
        arrow(665, 223, 665, 125, red, 5) +
        text(665, 93, "N", 20) +
        text(665, 274, "S", 20) +
        text(576, 182, "W", 20) +
        text(755, 182, "E", 20) +
        line(635, 332, 695, 332, ink, 5) +
        text(665, 366, "1 km", 20) +
        grip("pin", a, b) +
        hit("pin", 105, 23, 444, 422)
      );
    },
    ([x, y]) =>
      !x && !y
        ? "At school"
        : compass[mod(Math.round((Math.atan2(x, y) * 4) / Math.PI), 8)] +
          " · " +
          (Math.abs(x) + Math.abs(y)) +
          " km by grid",
    (v, k, x, y) => [
      clamp(Math.round((x - 328) / 60), -3, 3),
      clamp(Math.round((236 - y) / 60), -3, 3),
    ],
    ([x, y]) => [y, -x],
  );
  add(
    "day",
    "Day and night",
    "Geography",
    [field("Solar hour", 0, 23, 12)],
    "Drag the location around Earth as seen from above the North Pole. The Sun is on the left.",
    "How much does Earth turn in six hours?",
    ([h], show) => {
      const [x, y] = polar(473, 236, 147, 90 - h * 15);
      return (
        box(15, 13, 770, 444, "#12324C", 20) +
        dot(45, 235, 70, gold) +
        each(5, (i) => arrow(131, 100 + i * 66, 260, 100 + i * 66, gold, 4)) +
        dot(473, 236, 193, "#2D5980", white, 3) +
        path("M473 43 A193 193 0 0 0 473 429Z", "none", 0, "#6BC7CD") +
        path(
          "M372 101 L413 116 L435 176 L394 211 L399 253 L351 311 L325 226 L340 187 L313 149Z",
          "none",
          0,
          "#488D65",
        ).replace(
          "<path",
          '<path transform="rotate(' + (180 - h * 15) + ' 473 236)"',
        ) +
        dot(473, 236, 8, white) +
        dot(473, 236, 147, "none", white, 1.5) +
        line(473, 236, x, y, white, 2) +
        grip("location", x, y, red) +
        (show
          ? text(370, 248, "Day", 23, ink) + text(570, 248, "Night", 23, white)
          : "") +
        hit("location", 280, 43, 386, 386)
      );
    },
    ([h]) =>
      h +
      ":00 · " +
      (h === 6
        ? "Sunrise"
        : h === 18
          ? "Sunset"
          : h > 6 && h < 18
            ? "Day"
            : "Night"),
    (v, k, x, y) => [
      mod(
        Math.round((90 - (Math.atan2(x - 473, 236 - y) * 180) / Math.PI) / 15),
        24,
      ),
    ],
    ([h]) => [(h + 1) % 24],
    { speed: 650 },
  );
  const seasons = [
    "March equinox",
    "June solstice",
    "September equinox",
    "December solstice",
  ];
  add(
    "seasons",
    "Seasons",
    "Geography",
    [
      field("Point in orbit", 0, 3, 1, seasons),
      toggle("Hemisphere", "Northern", "Southern"),
    ],
    "Tap an Earth position. Watch how the axis keeps its direction as Earth orbits the Sun.",
    "Why do the two hemispheres have opposite seasons?",
    ([t, h], show) => {
      return (
        box(12, 12, 776, 446, "#17324B", 22) +
        '<ellipse cx="400" cy="235" rx="278" ry="151" fill="none" stroke="#9FB9C9" stroke-width="2"/>' +
        dot(400, 235, 57, gold) +
        text(400, 243, "Sun", 21) +
        [
          [400, 84],
          [122, 235],
          [400, 386],
          [678, 235],
        ]
          .map(
            ([x, y], i) =>
              dot(x, y, 51, i === t ? gold : "#64899F") +
              dot(x, y, 44, "#56AFB6") +
              line(x - 26, y + 59, x + 26, y - 59, white, 3) +
              line(x - 38, y - 17, x + 38, y + 17, ink, 2) +
              dot(x + (h ? -11 : 11), y + (h ? 24 : -24), 8, red, white) +
              text(
                x + (i === 1 ? 0 : i === 3 ? 0 : 133),
                y + (i === 1 || i === 3 ? 88 : 6),
                ["March", "June", "September", "December"][i],
                18,
                white,
              ) +
              hit(String(i), x - 52, y - 59, 104, 120),
          )
          .join("") +
        (show
          ? text(
              400,
              335,
              h ? "Southern Hemisphere" : "Northern Hemisphere",
              17,
              white,
            )
          : "")
      );
    },
    ([t, h]) =>
      ["Spring", "Summer", "Autumn", "Winter"][(t + 2 * h) % 4] +
      " · " +
      seasons[t],
    ([, h], k) => [+k, h],
    ([t, h]) => [(t + 1) % 4, h],
    { tap: true, speed: 2600 },
  );
  const boundaries = ["Convergent", "Divergent", "Transform"];
  add(
    "plates",
    "Plate boundaries",
    "Geography",
    [field("Boundary", 0, 2, 0, boundaries), field("Movement", 0, 10, 0)],
    "Compare three boundaries from above. The arrows show each plate’s direction.",
    "At which boundary does a gap open between the plates?",
    ([k, t], show) => {
      const gap = k === 0 ? 10 * (10 - t) : k === 1 ? 10 * t : 0;
      return (
        box(50, 46, 700, 373, sky, 24) +
        each(2, (i) => {
          const dir = i ? 1 : -1,
            x = i ? 401 + gap / 2 : 99 - gap / 2,
            y = 113 + (k === 2 ? dir * t * 5 : 0);
          return (
            box(x, y, 300, 230, i ? "#F3CD95" : "#A0D1B3", 9, ink) +
            each(4, (j) =>
              line(
                x + 4,
                y + 30 + j * 48,
                x + 296,
                y + 30 + j * 48,
                "#FFFFFF88",
                5,
              ),
            ) +
            (k === 2
              ? arrow(
                  x + 150,
                  y + 110 - dir * 61,
                  x + 150,
                  y + 110 + dir * 61,
                  ink,
                  8,
                )
              : arrow(
                  x + 150 - (k ? dir : -dir) * 65,
                  y + 110,
                  x + 150 + (k ? dir : -dir) * 65,
                  y + 110,
                  ink,
                  8,
                ))
          );
        }) +
        (show
          ? text(400, 450, ["Move together", "Move apart", "Slide past"][k], 21)
          : "")
      );
    },
    ([k]) => boundaries[k],
    null,
    ([k, t]) => [k, (t + 1) % 11],
    { speed: 400, stop: (v) => v[1] === 10 },
  );
  const channel = ["Upper course", "Middle course", "Lower course"];
  add(
    "river",
    "Follow a river",
    "Geography",
    [field("River section", 0, 2, 0, channel)],
    "Tap the source, bends or mouth. Follow the river from higher ground to the sea.",
    "Where might a river deposit sediment as it slows?",
    ([s], show) =>
      box(14, 16, 772, 434, "#DEF0D9", 18) +
      path(
        "M20 301 L148 47 L230 176 L289 104 L422 298Z",
        "none",
        0,
        "#779D83",
      ) +
      path("M98 146 L148 47 L199 127 L156 117 L143 147Z", "none", 0, white) +
      path(
        "M644 18 Q576 138 652 237 T617 449 H777 V18Z",
        "none",
        0,
        "#79BDE0",
      ) +
      path("M148 126 Q202 254 332 251", "#1A83BE", 10) +
      path(
        "M332 251 C475 242 306 406 467 358 S517 191 581 292",
        "#1A83BE",
        21,
      ) +
      path("M581 292 Q627 345 686 319", "#1A83BE", 35) +
      each(3, (i) => {
        const [x, y] = [
          [159, 155],
          [425, 366],
          [649, 328],
        ][i];
        return (
          dot(x, y, 25, i === s ? red : ink, white).replace(
            "<circle",
            '<g data-move="' + i + '"><circle',
          ) +
          text(x, y + 7, i + 1, 21, white) +
          "</g>"
        );
      }) +
      (show
        ? label(
            [164, 430, 664][s],
            [53, 165, 84][s],
            ["Source", "Meander", "Mouth"][s],
          )
        : ""),
    ([s]) => channel[s],
    (v, k) => [+k],
    ([i]) => [(i + 1) % 3],
    { tap: true, speed: 1900 },
  );
  const bodyParts = ["Brain", "Lungs", "Heart", "Stomach", "Small intestine"];
  const bodyJobs = [
    "Coordinates activity and receives signals",
    "Exchange oxygen and carbon dioxide",
    "Pumps blood around the body",
    "Mixes food with digestive juices",
    "Absorbs nutrients from digested food",
  ];
  add(
    "body",
    "Inside the body",
    "Science",
    [field("Organ", 0, 4, 2, bodyParts)],
    "Tap the labels to explore five organs. This is a simplified front view.",
    "Which two organs work together to carry oxygen around the body?",
    ([s], show) => {
      const marks = [
        [403, 62, 182, 53],
        [362, 175, 178, 155],
        [409, 209, 627, 176],
        [437, 264, 630, 282],
        [401, 321, 161, 344],
      ];
      return (
        dot(400, 73, 55, "#F3D3B6", ink, 2) +
        path(
          "M373 123 L291 146 Q269 177 254 325 L289 332 L325 207 L327 362 L344 453 L386 453 L400 368 L414 453 L456 453 L473 362 L475 207 L511 332 L546 325 Q531 177 509 146 L427 123 Z",
          ink,
          2,
          "#F3D3B6",
        ) +
        path(
          "M360 74 Q351 45 376 43 Q390 22 404 39 Q428 26 437 51 Q452 74 429 80 L367 80 Z",
          "#9B4753",
          3,
          "#EE94A8",
        ) +
        line(400, 122, 400, 158, blue, 8) +
        each(
          2,
          (i) =>
            '<ellipse cx="' +
            (365 + 70 * i) +
            '" cy="188" rx="28" ry="47" fill="#A7D4EB" stroke="#3E7599" stroke-width="3"/>',
        ) +
        path(
          "M407 231 Q367 195 403 192 Q439 176 428 213Z",
          "#A84731",
          3,
          "#D55342",
        ) +
        path(
          "M417 231 Q409 260 442 242 Q474 263 439 282 Q401 283 402 257 L409 232 Z",
          "#996338",
          3,
          gold,
        ) +
        box(354, 295, 96, 59, "#F4A780", 20, red) +
        each(3, (i) => line(371, 308 + i * 16, 430, 308 + i * 16, red, 5)) +
        pins(marks, s, show, bodyParts)
      );
    },
    ([i]) => bodyJobs[i],
    (v, k) => [+k],
    ([i]) => [(i + 1) % 5],
    { tap: true, speed: 2200 },
  );
  const chain = ["Grass", "Rabbit", "Fox"];
  add(
    "food",
    "Food chain",
    "Science",
    [field("Remove", 0, 3, 0, ["Nothing", ...chain])],
    "Tap an organism to remove it. Tap again to restore it. Arrows show energy moving from food to eater.",
    "How could a change in the grass affect the fox?",
    ([n], show) => {
      const icons = [
        each(9, (i) =>
          path(
            "M0 46 Q" +
              (i * 9 - 36) +
              " -42 " +
              (i * 19 - 76) +
              " " +
              (-15 + (i % 3) * -21),
            sea,
            7,
          ),
        ),
        '<ellipse cx="-22" cy="-45" rx="12" ry="47" fill="#BC835E"/><ellipse cx="22" cy="-45" rx="12" ry="47" fill="#BC835E"/>' +
          dot(0, 6, 54, "#D8AC80") +
          dot(-17, 0, 6, ink) +
          dot(17, 0, 6, ink) +
          dot(0, 21, 8, red),
        path(
          "M-56 -72 L-21 -43 H21 L56 -72 L49 0 L0 66 L-49 0Z",
          red,
          3,
          "#DE6F39",
        ) +
          path("M-46 0 L0 33 L46 0 L0 61Z", white, 2, white) +
          dot(-19, -6, 6, ink) +
          dot(19, -6, 6, ink) +
          dot(0, 36, 9, ink),
      ];
      return each(3, (i) => {
        const x = 147 + 251 * i;
        return (
          box(x - 100, 77, 200, 266, n === i + 1 ? "#EAEBE9" : mint, 24) +
          `<g transform="translate(${x} 199)" opacity="${n === i + 1 ? 0.12 : 1}">${icons[i]}</g>` +
          text(x, 308, chain[i], 22) +
          hit(String(i + 1), x - 100, 77, 200, 266) +
          (i !== 2 && n !== i + 1 && n !== i + 2 && show
            ? arrow(x + 107, 205, x + 144, 205, red, 5)
            : "")
        );
      });
    },
    ([n]) =>
      [
        "Grass → rabbit → fox",
        "The rabbit loses a food source.",
        "The fox loses a food source.",
        "The rabbit loses a predator.",
      ][n],
    ([n], k) => [n === +k ? 0 : +k],
    ([n]) => [(n + 1) % 4],
    { tap: true, speed: 2300 },
  );
  add(
    "growth",
    "Plant growth",
    "Science",
    [
      field("Days", 0, 14, 4),
      toggle("Water", "Dry", "Watered", 1),
      toggle("Light", "Dark", "Bright", 1),
    ],
    "Compare seedlings with and without light or water. The heights are illustrative.",
    "How could we test only the effect of light?",
    ([days, water, light], show) => {
      const h = water ? Math.min(days, light ? 14 : 3) * 19 : 0;
      return (
        box(24, 24, 752, 420, light ? "#E2F3F7" : "#193550", 20) +
        (light
          ? dot(105, 100, 46, gold)
          : dot(105, 100, 46, white) + dot(123, 83, 42, "#193550")) +
        box(28, 367, 744, 74, "#91684B") +
        path("M320 335 H480 L450 425 H350Z", "#8A412B", 4, "#C76543") +
        line(322, 342, 478, 342, "#653F2D", 12) +
        dot(400, 338, 11, "#E5B578") +
        (h
          ? line(400, 337, 400, 337 - h, light ? sea : gold, 8) +
            each(Math.ceil(h / 48), (i) => {
              const sign = i % 2 ? 1 : -1;
              return path(
                "M400 " +
                  (337 - h + i * 48) +
                  " q" +
                  38 * sign +
                  " -34 " +
                  86 * sign +
                  " -21 q" +
                  -30 * sign +
                  " 46 " +
                  -86 * sign +
                  " 21 Z",
                "none",
                0,
                light ? "#5A9C47" : "#EACA74",
              );
            })
          : "") +
        (water
          ? each(3, (i) =>
              path(
                "M" + (630 + i * 33) + " 238 q-22 30 0 32 q22 -2 0 -32Z",
                blue,
                2,
                "#69B4E0",
              ),
            )
          : "") +
        text(655, 315, water ? "Watered" : "Dry", 20, light ? ink : white)
      );
    },
    ([d, w, l]) =>
      !d
        ? "Start"
        : !w
          ? "Dry soil limits growth"
          : !l
            ? "Light limits sustained growth"
            : "Water and light available",
    null,
    ([d, w, l]) => [(d + 1) % 15, w, l],
    { counter: 0, stop: (v) => v[0] === 14, speed: 550 },
  );
  const shapeNames = ["Translation", "Reflection", "Rotation"];
  add(
    "transform",
    "Move a shape",
    "Maths",
    [
      field("Transformation", 0, 2, 1, shapeNames),
      field("Shift right", 0, 6, 3),
      field("Quarter turns", 0, 3, 1),
    ],
    "Transform the blue triangle. Reflect it in the vertical axis or rotate it clockwise around the origin.",
    "What stays the same after a transformation?",
    ([k, n, q], show) => {
      const points = [
        [-4, 1],
        [-4, 3],
        [-2, 1],
      ];
      const poly = (p, c) =>
        path(
          "M" +
            p
              .map(([x, y]) => [400 + x * 39, 235 - y * 39].join(" "))
              .join(" L") +
            "Z",
          c,
          4,
          c + "66",
        );
      return (
        each(
          11,
          (i) =>
            line(
              205 + i * 39,
              40,
              205 + i * 39,
              430,
              i === 5 ? ink : "#ABCFCD",
              i === 5 ? 3 : 1,
            ) +
            line(
              205,
              40 + i * 39,
              595,
              40 + i * 39,
              i === 5 ? ink : "#ABCFCD",
              i === 5 ? 3 : 1,
            ),
        ) +
        poly(points, blue) +
        (show
          ? poly(
              points.map(([x, y]) => {
                if (k === 0) return [x + n, y];
                if (k === 1) return [-x, y];
                for (let i = 0; i < q; i++) [x, y] = [y, -x];
                return [x, y];
              }),
              red,
            )
          : "") +
        dot(400, 235, 6, ink) +
        text(400, 460, "Each square is 1 unit", 19)
      );
    },
    ([k, n, q]) =>
      [n + " units right", "Mirror across the y-axis", q * 90 + "° clockwise"][
        k
      ],
    null,
    ([k, n, q]) =>
      k === 0 ? [k, (n + 1) % 7, q] : k === 2 ? [k, n, (q + 1) % 4] : [2, n, q],
  );
  const phonics = [
    ["sun", "set"],
    ["rain", "bow"],
    ["foot", "ball"],
    ["star", "fish"],
  ];
  add(
    "compound",
    "Build a new word",
    "English",
    [
      field(
        "First part",
        0,
        3,
        0,
        phonics.map((t) => t[0]),
      ),
      field(
        "Second part",
        0,
        3,
        0,
        phonics.map((t) => t[1]),
      ),
    ],
    "Tap either part to change it. Read the two words and then the joined word.",
    "How is the meaning of the whole word different from its parts?",
    ([i, j], show) =>
      box(110, 80, 231, 103, sky) +
      box(459, 80, 231, 103, mint) +
      text(225, 145, phonics[i][0], 38, blue) +
      text(575, 145, phonics[j][1], 38, sea) +
      text(400, 145, "+", 40) +
      hit("0", 110, 80, 231, 103) +
      hit("1", 459, 80, 231, 103) +
      arrow(225, 211, 337, 310, blue) +
      arrow(575, 211, 463, 310, sea) +
      text(400, 386, show ? phonics[i][0] + phonics[j][1] : "?", 47),
    ([i, j]) =>
      i === j ? "One of our four target words" : "Try a different pairing",
    (v, k) => v.map((x, i) => (i === +k ? (x + 1) % 4 : x)),
    ([i, j]) => [(i + 1) % 4, (i + 1) % 4],
    { tap: true },
  );

  // Challenges are local practice. They never create marks or transmit responses.
  const task = (prompt, test, hint, hide = false) => ({
    prompt,
    test,
    hint,
    hide,
  });
  const challenges = {
    sentence: () =>
      task(
        "Put the subject first and the object last. Use the past tense.",
        ([o, t]) => o === 0 && t === 0,
        "Who did the action? What was eaten?",
      ),
    algorithm: () =>
      task(
        "Move the robot to the gold square. Run all three instructions.",
        ([o, t]) => t === 3 && o === 0,
        "Count two steps right, then turn.",
      ),
    ipo: () =>
      task(
        "In the typing example, choose the stage that shows the letter.",
        ([s, n]) => s === 0 && n === 2,
        "What comes out of the computer?",
      ),
    network: () =>
      task(
        "Deliver a print job to the printer.",
        ([p, c]) => p === 10 && c === 1,
        "Check the cable and move the packet across.",
      ),
    map: () =>
      task(
        "Place the marker 2 km west and 3 km north of school.",
        ([x, y]) => x === -2 && y === 3,
        "Use two steps left, then three steps up.",
        true,
      ),
    day: () =>
      task(
        "Place the marker at sunrise in this simplified model.",
        ([h]) => h === 6,
        "Find the point where night turns to day.",
      ),
    seasons: () =>
      task(
        "Choose the December solstice and the hemisphere tilted towards the Sun.",
        ([t, h]) => t === 3 && h === 1,
        "Follow the tilt of the axis at the December position.",
      ),
    plates: () =>
      task(
        "Choose the boundary where two plates move apart.",
        ([k]) => k === 1,
        "Look for arrows pointing away from one another.",
      ),
    river: () =>
      task(
        "Find where the river enters the sea.",
        ([s]) => s === 2,
        "Trace the channel downstream.",
        true,
      ),
    body: () =>
      task(
        "Find the organ that pumps blood.",
        ([s]) => s === 2,
        "Look between the lungs.",
        true,
      ),
    food: () =>
      task(
        "Remove the animal that eats plants.",
        ([s]) => s === 2,
        "Find the consumer that gets energy directly from grass.",
      ),
    growth: () =>
      task(
        "Set up seven days of growth with water but no light.",
        ([d, w, l]) => d === 7 && w === 1 && l === 0,
        "Keep water available while removing light.",
      ),
    transform: () =>
      task(
        "Rotate the triangle clockwise by a half turn.",
        ([k, n, q]) => k === 2 && q === 2,
        "Two quarter turns make a half turn.",
      ),
    compound: () =>
      task(
        "Make the word for the time when the Sun disappears below the horizon.",
        ([i, j]) => i === 0 && j === 0,
        "Try a word beginning with sun.",
      ),

    clock: ([h, m]) => {
      const target = shift([h, m], 15);
      return task(
        "It is " + time(h, m) + ". Set the hands 15 minutes later.",
        (v) => v[0] === target[0] && v[1] === target[1],
        "Move the long hand three big marks clockwise. Watch for a new hour.",
        true,
      );
    },
    fractions: ([d, a, b]) => {
      const n = a + b === 3 ? 2 : 3;
      return task(
        "Divide a whole into 8 parts. Shade " +
          n +
          " parts using both colours.",
        ([d, x, y]) => d === 8 && x > 0 && y > 0 && x + y === n,
        "Check the denominator and count all coloured parts.",
      );
    },
    arrays: ([r, c]) => {
      const n = r * c === 24 ? 18 : 24;
      return task(
        "Build " + n + " counters in at least three equal rows.",
        ([a, b]) => a >= 3 && a * b === n,
        "Multiply the rows by the number in each row.",
      );
    },
    coordinates: ([x, y]) => {
      const a = x === -3 ? 4 : -3,
        b = y === 5 ? -2 : 5;
      return task(
        "Place the point at (" + a + ", " + b + ").",
        ([x, y]) => a === x && b === y,
        "Start at zero. Move horizontally, then vertically.",
        true,
      );
    },
    angle: ([a]) => {
      const n = a === 90 ? 45 : 90;
      return task(
        "Make a " + n + "° angle.",
        ([a]) => a === n,
        "Measure from the blue arm, starting on the right.",
        true,
      );
    },
    place: (v) => {
      const n = (Number(v.join("")) + 10) % 10000;
      return task(
        "Build " + n + " using place values.",
        (v) => Number(v.join("")) === n,
        "Read the digits from thousands to ones.",
      );
    },
    line: ([a, b]) =>
      task(
        "Start at −3 and move forward 7 steps.",
        ([a, b]) => a === -3 && b === 4,
        "Count intervals to the right, including the step to zero.",
      ),
    bars: () =>
      task(
        "Make a total of 20. Use a different height for each bar.",
        (v) => new Set(v).size === 4 && v.reduce((a, b) => a + b, 0) === 20,
        "Check for equal heights, then add the four counts.",
      ),
    circuit: ([s, c, b]) =>
      s && c && !b
        ? task(
            "Switch the light off without removing the cell or breaking the bulb.",
            ([s, c, b]) => !s && c && !b,
            "Break the path at the switch.",
          )
        : task(
            "Light the bulb.",
            ([s, c, b]) => !!(s && c && !b),
            "Check the cell, the switch and the filament.",
          ),
    magnet: ([g, a, b]) =>
      task(
        a === b ? "Make the magnets attract." : "Make the magnets repel.",
        ([, x, y]) => (x === y) !== (a === b),
        "Compare the letters on the two poles that face each other.",
      ),
    particles: ([t]) =>
      t < 0
        ? task(
            "Turn the ice into liquid water at normal atmospheric pressure.",
            ([n]) => n > 0 && n < 100,
            "Choose a temperature between freezing and boiling.",
          )
        : task(
            "Make solid ice at normal atmospheric pressure.",
            ([n]) => n < 0,
            "Cool the water below its freezing point.",
          ),
    reflection: () =>
      task(
        "Make the reflected ray 30° from the normal.",
        ([a]) => a === 30,
        "Measure from the vertical dashed line.",
      ),
    orbit: () =>
      task(
        "Set the nearest whole number of days for one Earth orbit.",
        ([d]) => d === 365,
        "Use the length of an Earth year.",
      ),
    water: () =>
      task(
        "Choose the stage when liquid water changes to water vapour.",
        ([s]) => s === 0,
        "Look for water leaving the surface.",
        true,
      ),
    sound: () =>
      task(
        "Make four cycles in a second with a non-zero amplitude.",
        ([n, a]) => n === 4 && a > 0,
        "Count the repeating peaks from left to right.",
      ),
    plant: () =>
      task(
        "Find the part that takes up water from the soil.",
        ([i]) => i === 3,
        "Look below the soil surface.",
        true,
      ),
    cell: () =>
      task(
        "Find the structure that contains genetic material.",
        ([, i]) => i === 0,
        "Look for a round body inside the cell.",
        true,
      ),
    binary: ([n]) => {
      const target = n === 19 ? 37 : 19;
      return task(
        "Switch the bits to represent " + target + ".",
        ([n]) => n === target,
        "Add the place values of the active bits.",
        true,
      );
    },
    loop: () =>
      task(
        "Start at 2 and add 3 each turn. Stop at 14.",
        ([a, b, n, t]) => a === 2 && b === 3 && a + b * t === 14,
        "How many groups of 3 take you from 2 to 14? Change Turns run or tap a trace box.",
      ),
    condition: () =>
      task(
        "Make the bell ring at the lowest possible score for a target of 12.",
        ([a, b]) => a === 12 && b === 12,
        "The test includes the target itself.",
      ),
    sheet: () =>
      task(
        "Use multiplication to make C1 equal 24.",
        ([a, b, k]) => k === 2 && a * b === 24,
        "Look for a pair of factors of 24.",
      ),
    devices: () =>
      task(
        "Select the input device that records sound.",
        ([i]) => i === 2,
        "Find the device that receives your voice.",
      ),
    words: () =>
      task(
        "Select the verb in this sentence.",
        ([v]) => v === 3,
        "Which word tells you what the fox does?",
      ),
    timeline: () =>
      task(
        "Choose the year of the first human spaceflight.",
        ([y]) => y === 1961,
        "It was four years after Sputnik 1.",
      ),
    money: () =>
      task(
        "Make exactly 60 cents with four coins.",
        (v) =>
          v.reduce((a, b) => a + b, 0) === 4 &&
          v[0] + v[1] * 5 + v[2] * 10 + v[3] * 25 === 60,
        "Start with two quarters. What is left?",
      ),
    ruler: () =>
      task(
        "Measure 8 cm without starting at zero.",
        ([a, b]) => a > 0 && b - a === 8,
        "Subtract the starting mark from the ending mark.",
      ),
    area: () =>
      task(
        "Build a rectangle with area 24 square units and perimeter 20 units.",
        ([a, b]) => a * b === 24 && a + b === 10,
        "Find two factors of 24 whose sum is 10.",
      ),
    percent: () =>
      task(
        "Shade three quarters of the square.",
        ([n]) => n === 75,
        "Find one quarter of 100, then triple it.",
        true,
      ),
    columns: () =>
      task(
        "Make 100 by adding two different two-digit numbers.",
        ([a, b, k]) => !k && a >= 10 && b >= 10 && a !== b && a + b === 100,
        "Choose a number above 10 and find its complement.",
      ),
    probability: () =>
      task(
        "Make teal and gold equally likely.",
        ([a]) => a === 4,
        "Count how many sections belong to each colour.",
      ),
  };
  for (const [id, f] of Object.entries(challenges))
    models.get(id).challenge = f;

  const topics = {
    sentence:
      "subject and predicate|past tense|present tense|future tense|sentence expansion",
    algorithm: "algorithms|sequencing|debugging|robotics|pseudocode",
    ipo: "input process output|input processing output|ipo model",
    network: "networks",
    map: "map reading|compass directions|map scale|grid references",
    day: "day and night",
    seasons: "seasons",
    plates: "plate tectonics|earthquakes",
    river: "rivers|erosion|deposition",
    body: "digestion|circulation|respiration|human body",
    food: "food chains|food chain|producers and consumers|energy transfer in ecosystems",
    growth: "photosynthesis|plant growth",
    transform: "translation|rotation|symmetry|reflection",
    compound: "compound words",
    clock:
      "telling the time|telling time|reading clocks|analogue clocks|elapsed time|half past|quarter to|quarter past",
    fractions: "fractions|fraction bars",
    arrays:
      "equal groups|multiplication|division|equal sharing|arrays|times tables",
    coordinates:
      "coordinates|cartesian plane|plotting points|ordered pairs|first quadrant|cartesian coordinates",
    angle: "angles|measuring angles|angle",
    place:
      "place value|expanded form|partitioning|tens and ones|hundreds and tens",
    line: "number line|negative numbers",
    bars: "bar graphs|bar graph|bar charts|bar chart",
    money: "money|coins",
    ruler: "length|measurement",
    area: "perimeter|area",
    percent: "decimals|percentages",
    columns: "addition|subtraction|regrouping|number bonds",
    probability: "probability",
    circuit: "circuits|electric circuits|electrical circuits",
    magnet: "magnets|magnetism",
    particles: "states of matter|solids and liquids|reversible changes",
    reflection: "light|reflection of light|mirrors",
    orbit: "solar system|the solar system",
    water: "water cycle|the water cycle|hydrological cycle",
    sound: "sound|waves",
    plant: "plant parts|parts of a plant",
    cell: "plant cell|animal cell",
    binary: "binary|binary numbers",
    loop: "loops|repetition|variables|codequest|scratch",
    condition: "selection|conditionals|flowcharts",
    sheet: "spreadsheets|formulas|cells and ranges",
    devices:
      "computer parts|computer hardware|parts of a computer|parts of the computer|input devices|output devices|computer components|what is a computer|hardware",
    words:
      "nouns|verbs|adjectives|parts of speech|grammar|prepositions|articles|determiners",
    timeline: "space exploration",
  };
  function modelFor(plan) {
    const kind = plan.kind || "",
      title = String(plan.source?.title || plan.task || "")
        .trim()
        .toLowerCase();
    const id =
      {
        Clock: "clock",
        Coordinates: "coordinates",
        "Water cycle": "water",
        "Fraction bars": "fractions",
        "Place value": "place",
        "Equal groups": "arrays",
        "Device functions": "devices",
        "Code trace": "loop",
      }[kind] ||
      Object.keys(topics).find((k) => topics[k].split("|").includes(title)) ||
      (!kind && ["+", "−", "-"].includes(plan.op) ? "columns" : null);
    const m = models.get(
      id === "transform" &&
        title === "reflection" &&
        /science/i.test(plan.subject || plan.level || "")
        ? "reflection"
        : id,
    );
    if (!m) return null;
    if (m.id !== id) return { id: m.id, v: values(m), exact: false };
    let raw = [],
      exact = false;
    const s = String(plan.steps?.[0] || "").trim();
    let match;
    if (id === "transform")
      raw = [title === "rotation" ? 2 : title === "translation" ? 0 : 1, 3, 1];
    if (id === "sentence")
      raw = [
        0,
        title === "past tense" ? 0 : title === "future tense" ? 2 : 1,
        0,
      ];
    if (id === "body")
      raw = [title === "respiration" ? 1 : title === "digestion" ? 3 : 2];
    if (id === "clock" && (match = s.match(/^(\d{1,2}):(\d{2})$/)))
      raw = [+match[1], +match[2]];
    if (id === "coordinates" && (match = s.match(/^\(?(-?\d+),\s*(-?\d+)\)?$/)))
      raw = [+match[1], +match[2]];
    if (id === "place" && /^\d{1,4}$/.test(s)) raw = digits(+s);
    if (id === "arrays" && (match = s.match(/^(\d+)\s*([×÷x])\s*(\d+)$/)))
      raw =
        match[2] === "÷"
          ? [+match[3], match[1] / match[3], 1]
          : [+match[1], +match[3], 0];
    if (
      id === "fractions" &&
      (match = s.match(/^(\d+)\/(\d+)(?:\s*\+\s*(\d+)\/\2)?$/))
    )
      raw = [+match[2], +match[1], +(match[3] || 0)];
    if (id === "cell") raw = [title.includes("animal") ? 0 : 1, 0];
    if (id === "columns" && Number.isInteger(plan.a))
      raw = [plan.a, plan.b, Number(plan.op !== "+"), 0];
    if (id === "devices" && title === "output devices") raw = [3];
    if (id === "words")
      raw = [
        {
          nouns: 2,
          verbs: 3,
          adjectives: 1,
          prepositions: 4,
          articles: 0,
          determiners: 0,
        }[title] ?? 1,
      ];
    const normalized = clean(m, raw);
    exact =
      raw.length === m.fields.length &&
      normalized.every((v, i) => raw[i] === v) &&
      !["words", "devices", "body", "transform", "sentence"].includes(id);
    return {
      id,
      v:
        exact ||
        ["words", "devices", "body", "transform", "sentence"].includes(id)
          ? normalized
          : values(m),
      exact,
    };
  }
  function clean(m, v) {
    const a = values(m, v);
    return m.normal ? m.normal(a) : a;
  }
  function link(id, v) {
    const m = models.get(id);
    if (!m) return null;
    return (
      "https://lesson.educscope.com/interactive.html#" +
      id +
      "/" +
      clean(m, v).join(",")
    );
  }
  const api = { models, modelFor, clean, link, shift, clockMove };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.teachingLab = api;
})(globalThis);
