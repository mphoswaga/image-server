// Editable models accept a tightly constrained, complete source. Never reduce a
// story problem or task to a number, or silently drop an extra explanation.
const { lookup } = require("./teaching-topics");
const ink = "163E40",
  pine = "145D50",
  blue = "20527A",
  rust = "953F25",
  paper = "FFFDF6",
  mint = "DAEFE6",
  cream = "F9E7BE",
  white = "FFFFFF";
const box = (x, y, w, h, fill) => ({ x, y, w, h, fill });
const label = (x, y, w, h, text, size = 20, color = ink, fill) => ({
  x,
  y,
  w,
  h,
  text: String(text),
  size,
  color,
  fill,
});
const dot = (x, y, r, c) => ({
  ...box(x - r, y - r, 2 * r, 2 * r, c),
  shape: "ellipse",
});
const wire = (x, y, u, v, line, weight) => ({
  shape: "line",
  x: Math.min(x, u),
  y: Math.min(y, v),
  w: Math.abs(x - u),
  h: Math.abs(y - v),
  line,
  weight,
  flipH: u < x,
  flipV: v < y,
});
const answer = (s) => label(55, 466, 890, 65, s, 24, white, pine);
function start(title, prompt) {
  const base = [
    box(0, 0, 1000, 562.5, paper),
    box(0, 0, 1000, 86, ink),
    label(30, 9, 940, 66, title, 25, white),
  ];
  const frames = [{ objects: base, prompt }];
  return {
    base,
    frames,
    add: (prompt, ...objects) => frames.push({ objects, prompt }),
  };
}
function place(title, [n]) {
  if (!/^[1-9]\d{1,4}$/.test(n)) return null;
  const { base, frames, add } = start(
    title,
    "Which digit has the greatest place value?",
  );
  const units = ["Ones", "Tens", "Hundreds", "Thousands", "Ten thousands"];
  const pitch = 900 / n.length,
    terms = [];
  base.push(label(100, 104, 800, 65, n, 32, blue));
  for (let i = 0; i < n.length; i++) {
    const k = n.length - 1 - i,
      x = 50 + i * pitch,
      w = pitch - 8;
    base.push(label(x, 188, w, 60, units[k], 17, white, k % 2 ? blue : pine));
    const val = Number(n[i]) * 10 ** k;
    terms.push(val);
    add(
      val
        ? "Why is this digit worth " + val + "?"
        : "What would happen if we removed the zero?",
      label(x, 248, w, 101, n[i], 36, ink, k % 2 ? "E0EFF8" : mint),
      label(x, 349, w, 75, val, 22, rust, cream),
    );
  }
  add(
    "Can you put these parts back together?",
    answer(terms.join(" + ") + " = " + n),
  );
  return frames;
}
function clock(title, [s]) {
  const m = /^(0?[1-9]|1[0-2]):([0-5]\d)$/.exec(s);
  if (!m) return null;
  const h = +m[1],
    minutes = +m[2],
    { base, frames, add } = start(
      title,
      "Which hand will tell us about the hour?",
    );
  const xy = (ticks, r) => [
    300 + Math.sin((Math.PI * ticks) / 30) * r,
    322 - Math.cos((Math.PI * ticks) / 30) * r,
  ];
  base.push(dot(300, 322, 211, ink), dot(300, 322, 201, white));
  for (let i = 0; i < 60; i++) {
    const [x, y] = xy(i, 187);
    base.push(dot(x, y, i % 5 ? 2 : 4, i % 5 ? "86A299" : ink));
    if (i % 5 === 0) {
      const [u, v] = xy(i, 157);
      base.push(label(u - 24, v - 20, 48, 40, i / 5 || 12, 18));
    }
  }
  const hand = (t, r, color, w) => {
    const [u, v] = xy(t, r);
    return wire(300, 322, u, v, color, w);
  };
  add(
    "Which hour has the short hand reached or passed?",
    hand((h % 12) * 5 + minutes / 12, 105, pine, 12),
    dot(300, 322, 11, pine),
    label(555, 165, 380, 72, "Hour hand", 22, white, pine),
  );
  add(
    "Count the minute marks from twelve. What time is it?",
    hand(minutes, 132, rust, 7),
    dot(300, 322, 8, ink),
    label(555, 254, 380, 72, "Minute hand", 22, white, rust),
  );
  add(
    "Where will the minute hand be five minutes later?",
    label(555, 355, 380, 108, s, 38, ink, cream),
  );
  return frames;
}
function grid(title, [s]) {
  const m = /^\((10|[0-9]),\s*(10|[0-9])\)$/.exec(s);
  if (!m) return null;
  const { base, frames, add } = start(
    title,
    "Find the origin. Which axis comes first?",
  );
  const x = +m[1],
    y = +m[2],
    X = 118 + x * 36,
    Y = 485 - y * 36;
  for (let i = 0; i <= 10; i++) {
    const u = 118 + i * 36,
      v = 485 - i * 36;
    base.push(
      box(u - 1, 125, 2, 361, i ? "B8D2CE" : ink),
      box(118, v - 1, 361, 2, i ? "B8D2CE" : ink),
      label(u - 18, 490, 36, 31, i, 13),
      label(67, v - 15, 40, 30, i, 13),
    );
  }
  base.push(
    label(493, 466, 34, 36, "x", 18, blue),
    label(100, 88, 36, 33, "y", 18, rust),
    label(567, 138, 365, 76, s, 30, ink, mint),
  );
  add(
    "Where should we go from here?",
    box(115, 481, 36 * x + 6, 8, blue),
    dot(X, 485, 8, blue),
    label(567, 246, 365, 73, "x = " + x, 24, white, blue),
  );
  add(
    "Check the height above the horizontal axis.",
    box(X - 4, Y - 2, 8, 36 * y + 4, rust),
    dot(X, Y, 10, rust),
    label(567, 340, 365, 73, "y = " + y, 24, white, rust),
  );
  return frames;
}
function chain(title, items, ipo) {
  if (ipo ? items.length !== 3 : items.length < 2 || items.length > 4)
    return null;
  if (items.some((x) => x.length > 22 || /[?→=]/.test(x))) return null;
  const { base, frames, add } = start(
    title,
    ipo ? "What goes into this system?" : "Where does this chain begin?",
  );
  const pitch = 936 / items.length;
  for (const [i, s] of items.entries()) {
    const x = 32 + i * pitch,
      w = pitch - 54;
    const lines = require("./teaching-steps").lines(
      s,
      // The four-card text area still fits common single-word taxa such as Grasshopper.
      items.length === 4 ? 13 : 14,
    );
    if (!lines) return null;
    base.push(
      label(
        x,
        172,
        w,
        63,
        ipo ? ["Input", "Process", "Output"][i] : i + 1,
        19,
        white,
        i % 2 ? blue : pine,
      ),
    );
    const objects = [
      box(x, 235, w, 146, i % 2 ? "E1EEF6" : mint),
      ...lines.map((line, k) =>
        label(x + 5, 308 + (k - lines.length / 2) * 42, w - 10, 42, line, 19),
      ),
    ];
    if (i) objects.push(label(x - 54, 265, 54, 75, "→", 26, rust));
    add(
      ipo
        ? [
            "What happens to this input?",
            "What output would you expect?",
            "How can we check the result?",
          ][i]
        : i === items.length - 1
          ? "What do the arrows tell you about energy?"
          : "Which organism eats this one?",
      ...objects,
    );
  }
  if (!ipo)
    add(
      "Trace the energy from the first organism to the last.",
      answer("The arrows show the direction of energy transfer."),
    );
  return frames;
}
function words(title, [s]) {
  const m = /^([a-z]{1,12}) \+ ([a-z]{1,12}) = ([a-z]{2,24})$/.exec(s);
  if (!m || m[1] + m[2] !== m[3]) return null;
  const { base, frames, add } = start(title, "Read each part aloud.");
  base.push(label(60, 133, 880, 70, m[1] + " + " + m[2], 28));
  add(
    "What does the first part mean?",
    label(69, 258, 388, 98, m[1], 28, white, blue),
  );
  add(
    "What word do these parts make together?",
    label(457, 258, 86, 98, "+", 26),
    label(543, 258, 388, 98, m[2], 28, white, pine),
  );
  add("Can you use this word in a sentence?", answer(s));
  return frames;
}
function rhythm(title, [s]) {
  if (!/^(?:clap|rest)(?: (?:clap|rest)){3}$/i.test(s)) return null;
  const { base, frames, add } = start(title, "Count four steady beats.");
  const tokens = s.split(" ");
  for (let i = 0; i < 4; i++) {
    const x = 60 + 224 * i,
      play = tokens[i].toLowerCase() === "clap";
    base.push(label(x, 155, 208, 62, i + 1, 23, white, ink));
    add(
      i === 3
        ? "Repeat all four beats without stopping."
        : "Keep counting. What comes next?",
      box(x, 217, 208, 178, play ? mint : cream),
      play ? dot(x + 104, 280, 29, pine) : box(x + 73, 276, 62, 8, rust),
      label(x, 322, 208, 58, tokens[i], 22),
    );
  }
  add("How did you keep a steady pulse during the rests?", answer(s));
  return frames;
}
function device(name, x, y) {
  const r = (a, b, w, h, c) => ({
    ...box(x + a, y + b, w, h, c),
    shape: "roundRect",
  });
  const disc = (a, b, s, c) => dot(x + a, y + b, s, c);
  switch (name) {
    case "monitor":
    case "screen":
      return [
        r(44, 56, 12, 18, ink),
        r(25, 70, 50, 6, ink),
        r(3, 4, 94, 56, ink),
        r(9, 10, 82, 42, "87C9E2"),
        r(16, 16, 46, 6, white),
        r(16, 29, 30, 5, white),
      ];
    case "keyboard": {
      const keys = [r(0, 15, 100, 51, ink)];
      for (let i = 0; i < 3; i++)
        for (let j = 0; j < 7; j++)
          keys.push(r(6 + 13 * j, 21 + 10 * i, 10, 7, white));
      keys.push(r(26, 52, 48, 7, "F9C75D"));
      return keys;
    }
    case "mouse":
      return [
        disc(50, 26, 23, ink),
        disc(50, 53, 23, ink),
        r(27, 25, 46, 31, ink),
        r(49, 4, 2, 30, white),
        r(28, 33, 44, 2, white),
        r(46, 14, 8, 14, "F9C75D"),
      ];
    case "speaker":
    case "speakers":
      return [0, 49].flatMap((dx) => [
        r(dx + 4, 4, 42, 72, ink),
        disc(dx + 25, 21, 9, "8ED7C2"),
        disc(dx + 25, 52, 16, "87C9E2"),
        disc(dx + 25, 52, 8, blue),
      ]);
    case "printer":
      return [
        r(23, 2, 54, 28, blue),
        r(28, 5, 44, 22, white),
        r(5, 20, 90, 41, ink),
        disc(81, 31, 4, "8ED7C2"),
        r(18, 43, 64, 27, blue),
        r(22, 46, 56, 29, white),
        r(30, 53, 37, 3, ink),
        r(30, 61, 28, 3, ink),
      ];
    case "webcam":
      return [
        r(44, 50, 12, 19, ink),
        r(24, 66, 52, 7, ink),
        r(8, 10, 84, 47, ink),
        disc(50, 34, 20, "87C9E2"),
        disc(50, 34, 14, blue),
        disc(45, 29, 4, white),
        disc(81, 22, 3, "F9C75D"),
      ];
    case "system unit":
    case "computer tower":
      return [
        r(23, 1, 54, 77, ink),
        r(30, 9, 40, 7, "87C9E2"),
        r(30, 21, 40, 7, "87C9E2"),
        disc(50, 48, 9, "8ED7C2"),
        r(35, 66, 30, 3, white),
      ];
    default:
      return null;
  }
}
function devices(title, items) {
  if (items.length < 1 || items.length > 4) return null;
  const { base, frames, add } = start(
    title,
    "Which parts do you recognise by their shape?",
  );
  const step = 440 / items.length,
    seen = new Set();
  for (const [i, raw] of items.entries()) {
    const pair = /^([a-z ]{3,16})(: | — )(.+)$/i.exec(raw);
    if (!pair || seen.has(pair[1].toLowerCase())) return null;
    const name = pair[1].toLowerCase(),
      y = 103 + step * (i + 0.5);
    seen.add(name);
    const icon = device(name, 68, y - 40),
      lines = require("./teaching-steps").lines(pair[3], 30);
    if (!icon || !lines) return null;
    base.push(box(43, y - 48, 150, 96, i % 2 ? cream : mint), ...icon);
    add(
      "What does this part help us do?",
      label(
        207,
        y - 48,
        236,
        96,
        pair[1] + pair[2].trimEnd(),
        18,
        white,
        i % 2 ? blue : pine,
      ),
    );
    add(
      "Where have you used this device?",
      box(457, y - 48, 500, 96, i % 2 ? "E1EEF6" : mint),
      ...lines.map((v, k) =>
        label(466, y + (k - lines.length / 2) * 36, 482, 36, v, 17),
      ),
    );
  }
  return frames;
}

const builders = {
  "Device functions": devices,
  "Place value": place,
  Clock: clock,
  Coordinates: grid,
  "Word building": words,
  Rhythm: rhythm,
  "Food chain": (t, a) => chain(t, a, false),
  "Input process output": (t, a) => chain(t, a, true),
};
function topicVisual(kind, title, items) {
  if (
    !Object.hasOwn(builders, kind) ||
    !Array.isArray(items) ||
    !items.every(
      (i) =>
        typeof i === "string" && i.trim() === i && i.length && i.length <= 85,
    ) ||
    (!["Device functions", "Food chain", "Input process output"].includes(
      kind,
    ) &&
      items.length !== 1)
  )
    return null;
  const frames = builders[kind](title, items);
  return frames ? { kind, task: title, steps: items, frames } : null;
}
function detectTopic(s, subject) {
  const title = s.title.trim(),
    route = lookup(subject, title);
  if (
    route?.subject === "ICT" &&
    route.format === "Vocabulary" &&
    !s.example &&
    !s.worked?.task &&
    !s.worked?.steps?.length &&
    !s.shortcuts?.length &&
    !s.visual?.items?.length &&
    (!s.visual?.type || s.visual.type === "none")
  ) {
    const b = s.bullets || [],
      v = s.vocab?.length ? s.vocab : s.teachingVocabulary;
    if (
      v?.length &&
      (v.length !== b.length ||
        v.some(
          ({ term, definition }, i) =>
            ![term + " — " + definition, term + ": " + definition].includes(
              b[i],
            ),
        ))
    )
      return null;
    return topicVisual("Device functions", title, b);
  }
  if (route?.format === "Clock" && /\d{1,2}:\d{2}/.test(title)) return null;
  if (
    !route ||
    s.teachingVocabulary?.length ||
    s.vocab?.length ||
    s.shortcuts?.length ||
    s.worked?.task ||
    s.worked?.steps?.length
  )
    return null;
  const items = [...(s.bullets || []), s.example].filter(Boolean);
  if (
    s.visual?.type === "steps" &&
    !items.length &&
    ["Food chain", "Input process output"].includes(route.format)
  )
    return topicVisual(route.format, title, s.visual.items);
  if (
    (s.visual?.type && s.visual.type !== "none") ||
    s.visual?.items?.length ||
    ["Food chain", "Input process output"].includes(route.format)
  )
    return null;
  return topicVisual(route.format, title, items);
}
module.exports = { topicVisual, detectTopic };
