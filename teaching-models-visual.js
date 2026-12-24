// Small verified models. Inputs come exclusively from the visible approved slide.
// No AI requests, code evaluation or extra pupil-facing facts from teacher notes.
const { lines } = require("./teaching-steps");
const paper = "FFFCF4",
  ink = "153D38",
  pine = "124B42",
  sea = "176959",
  gold = "F6CF72",
  blue = "225D82";
const rect = (x, y, w, h, fill, line) => ({ x, y, w, h, fill, line });
const text = (x, y, w, h, t, size = 19, color = ink, fill) => ({
  x,
  y,
  w,
  h,
  text: String(t),
  size,
  color,
  fill,
});
function board(title, prompt) {
  const frames = [
    {
      prompt,
      objects: [
        rect(0, 0, 1000, 562.5, paper),
        rect(0, 0, 1000, 86, pine),
        text(26, 10, 948, 64, title, 24, "FFFFFF"),
      ],
    },
  ];
  return {
    frames,
    base: frames[0].objects,
    add: (prompt, ...objects) => frames.push({ prompt, objects }),
  };
}
const oneLine = (s, n) => lines(s, n)?.length === 1;
const tag = (value) => text(52, 105, 896, 63, value, 25, ink, "E1EFE9");
const conclusion = (value) => text(52, 463, 896, 70, value, 24, "FFFFFF", pine);

// A fixed group size or equal shares. Reveal the quantities before the equation.
function arrayModel(title, items) {
  if (items.length !== 1) return null;
  const expr = items[0],
    m = /^([1-9]\d?)\s*([×x*÷])\s*([1-9]\d?)(?:\s*=\s*\?)?$/.exec(expr);
  if (!m) return null;
  const a = Number(m[1]),
    b = Number(m[3]),
    divide = m[2] === "÷",
    groups = divide ? b : a,
    each = divide ? a / b : b;
  if (
    !Number.isInteger(each) ||
    each > 10 ||
    groups > 6 ||
    groups < 2 ||
    each < 1
  )
    return null;
  const { frames, base, add } = board(
    title,
    divide
      ? "How many equal shares do we need?"
      : "How many rows will there be?",
  );
  base.push(tag(expr));
  const pitch = Math.min(76, 258 / groups),
    width = Math.min(68, 560 / each);
  const cell = Math.min(width - 10, pitch - 9, 44);
  const x = 340 + (580 - width * each) / 2,
    y = 186 + (258 - pitch * groups) / 2;
  const tracks = Array.from({ length: groups }, (_, i) =>
    rect(321, y + pitch * i, 611, pitch - 4, i % 2 ? "E1EDE8" : "F0F2E8"),
  );
  add(
    divide
      ? "How can we share the total fairly?"
      : "How many should go in each row?",
    ...tracks,
    text(50, 224, 250, 51, groups + (divide ? " groups" : " rows"), 22),
    text(
      50,
      279,
      250,
      46,
      divide ? a + " to share" : each + " in each",
      18,
      blue,
    ),
  );
  const dot = (i, j) => ({
    ...rect(
      x + width * (j + 0.5) - cell / 2,
      y + pitch * (i + 0.5) - cell / 2 - 2,
      cell,
      cell,
      i % 2 ? blue : sea,
    ),
    shape: "ellipse",
  });
  if (divide) {
    // Chunk larger quotients into pairs of complete rounds while keeping all groups equal.
    const chunk = each > 6 ? 2 : 1;
    for (let j = 0; j < each; j += chunk) {
      const end = Math.min(j + chunk, each);
      const counters = [];
      for (let k = j; k < end; k++)
        for (let i = 0; i < groups; i++) counters.push(dot(i, k));
      add(
        end === each
          ? "How many counters are in each group?"
          : "How many counters are still waiting to be shared?",
        ...counters,
        text(52, 345, 245, 49, a - end * groups + " left", 18, ink, gold),
      );
    }
  } else {
    for (let i = 0; i < groups; i++) {
      add(
        i + 1 === groups
          ? "How many counters are there altogether?"
          : "What will the next row add?",
        ...Array.from({ length: each }, (_, j) => dot(i, j)),
        text(52, 345, 245, 49, (i + 1) * each + " so far", 18, ink, gold),
      );
    }
  }
  add(
    divide
      ? "Can you check by multiplying?"
      : "Can you turn the array and count it another way?",
    conclusion(
      a +
        (divide ? " ÷ " : " × ") +
        b +
        " = " +
        (divide ? each : groups * each),
    ),
  );
  return frames;
}
function fractionModel(title, items) {
  if (items.length !== 1) return null;
  const expr = items[0],
    m =
      /^([1-9]\d?)\s*\/\s*([1-9]\d?)\s*([+−-])\s*([1-9]\d?)\s*\/\s*([1-9]\d?)(?:\s*=\s*\?)?$/.exec(
        expr,
      );
  if (!m) return null;
  const a = +m[1],
    d = +m[2],
    b = +m[4],
    plus = m[3] === "+",
    answer = plus ? a + b : a - b;
  if (
    d !== +m[5] ||
    d < 2 ||
    d > 12 ||
    a > d ||
    b > d ||
    answer < 0 ||
    answer > d
  )
    return null;
  const { frames, base, add } = board(
    title,
    "What do the denominators tell us?",
  );
  base.push(tag(expr));
  const w = 864 / d,
    parts = (i, n, fill) =>
      Array.from({ length: n }, (_, j) =>
        rect(68 + (i + j) * w + 2, 212, w - 4, 113, fill, "335F57"),
      );
  const caption = (v) => text(50, 357, 900, 65, v, 21, ink, paper);
  add(
    "Why must the parts be the same size?",
    ...parts(0, d, "FFFFFF"),
    caption("One whole split into " + d + " equal parts"),
  );
  add(
    plus
      ? "How many more parts should we shade?"
      : "How many shaded parts should we take away?",
    ...parts(0, a, sea),
    caption(a + " of the " + d + " parts shaded"),
  );
  const marks = parts(plus ? a : a - b, b, plus ? gold : "FAE5DB");
  if (!plus)
    for (let j = a - b; j < a; j++)
      marks.push(text(68 + j * w, 230, w, 77, "×", 28, "963D26"));
  add(
    "How many parts count now? Why has the denominator stayed the same?",
    ...marks,
    caption(a + (plus ? " + " : " − ") + b + " = " + answer + " parts"),
  );
  add(
    "Can you describe this amount another way?",
    conclusion(
      a +
        "/" +
        d +
        (plus ? " + " : " − ") +
        b +
        "/" +
        d +
        " = " +
        answer +
        "/" +
        d,
    ),
  );
  return frames;
}
// Accept a tightly bounded subset of plain-language blocks. Never run arbitrary code.
function trace(title, items) {
  if (items.length < 2 || items.length > 5) return null;
  const start =
    /^Set ([a-zA-Z][a-zA-Z0-9_]{0,11}) to (-?(?:0|[1-9]\d{0,2}))$/.exec(
      items[0],
    );
  if (!start) return null;
  const variable = start[1],
    { frames, base, add } = board(
      title,
      "What value will the first instruction store?",
    );
  const pitch = 370 / items.length;
  base.push(text(620, 139, 312, 62, variable, 23, "FFFFFF", pine));
  let value;
  for (const [i, line] of items.entries()) {
    const change =
      /^Change ([a-zA-Z][a-zA-Z0-9_]{0,11}) by (-?(?:0|[1-9]\d{0,2}))$/.exec(
        line,
      );
    if (i && (!change || change[1] !== variable)) return null;
    const old = value;
    value = i ? old + Number(change[2]) : Number(start[2]);
    if (Math.abs(value) > 999) return null;
    const y = 123 + i * pitch;
    base.push(text(79, y, 494, 62, line, 18, ink, "E3EEEA"));
    const objects = [
      text(28, y, 48, 62, "→", 23, sea),
      text(620, 201, 312, 129, value, 48, ink, "E6F2EA"),
    ];
    if (i) {
      objects.push(
        rect(28, y - pitch, 48, 62, paper),
        text(
          614,
          349,
          328,
          63,
          old +
            (+change[2] < 0 ? " − " : " + ") +
            Math.abs(+change[2]) +
            " = " +
            value,
          19,
          ink,
          gold,
        ),
      );
    }
    add(
      i === items.length - 1
        ? "Which instruction changed the value most?"
        : "Predict the new value before the next instruction.",
      ...objects,
    );
  }
  return frames;
}
// The teacher supplies every role and target word. A missing or repeated word
// is ambiguous, so the original slide is safer than guessing an annotation.
function wordFocus(title, items) {
  const [sentence, ...roles] = items;
  if (!oneLine(sentence, 41) || roles.length < 1 || roles.length > 4)
    return null;
  const words = sentence.split(" ");
  if (words.length < 2 || words.length > 10 || words.some((x) => !x))
    return null;
  const widths = words.map(
    (w) =>
      Array.from(w).reduce(
        (v, c) =>
          v +
          (/[MW@%]|[^\u0000-\u024f]/.test(c)
            ? 32
            : /[il.,!']/i.test(c)
              ? 10
              : 22),
        0,
      ) + 14,
  );
  const total = widths.reduce((a, b) => a + b, 0);
  if (total > 920) return null;
  const { frames, base, add } = board(
    title,
    "Read the sentence. What do you notice?",
  );
  let cursor = (1000 - total) / 2;
  const locations = words.map((word, i) => {
    const x = cursor;
    cursor += widths[i];
    base.push(text(x, 123, widths[i], 69, word, 22));
    return x + widths[i] / 2;
  });
  const taken = new Set();
  for (const [i, role] of roles.entries()) {
    const match = /^([\p{L} ]{1,18})(?: — |: )([\p{L}’'-]+)$/u.exec(role);
    if (!match || !oneLine(role, 36)) return null;
    const indices = words
      .map((w, k) =>
        w.replace(/^[“"]|[,.!?”"]+$/g, "").toLowerCase() ===
        match[2].toLowerCase()
          ? k
          : -1,
      )
      .filter((k) => k !== -1);
    if (indices.length !== 1 || taken.has(indices[0])) return null;
    const k = indices[0],
      mid = locations[k],
      width = widths[k];
    taken.add(k);
    add(
      "What job does the highlighted word do?",
      rect(mid - width / 2 + 2, 193, width - 4, 6, sea),
      text(mid - 19, 201, 38, 43, "↑", 21, sea),
    );
    add(
      "How does this word help us understand the sentence?",
      text(
        72,
        252 + i * 72,
        856,
        62,
        role,
        20,
        ink,
        i % 2 ? "DFEEE6" : "F6E9C9",
      ),
    );
  }
  return frames;
}
const models = {
  "Equal groups": arrayModel,
  "Fraction bars": fractionModel,
  "Code trace": trace,
  "Word focus": wordFocus,
};
function visual(kind, title, items) {
  if (
    !Object.hasOwn(models, kind) ||
    !Array.isArray(items) ||
    !items.every((x) => typeof x === "string") ||
    !oneLine(title, 36)
  )
    return null;
  const frames = models[kind](title, items);
  return frames ? { kind, task: title, steps: items, frames } : null;
}
function detectVisual(s, subject) {
  if (
    s.teachingVocabulary?.length ||
    s.vocab?.length ||
    s.shortcuts?.length ||
    s.worked?.task ||
    s.worked?.steps?.length
  )
    return null;
  const b = s.bullets || [],
    v = s.visual,
    title = s.title.trim();
  if (
    /^(computer science|ict|computing|digital literacy|computer studies|technology|coding|computer programming)$/i.test(
      subject,
    ) &&
    v?.type === "steps" &&
    !b.length &&
    !s.example
  )
    return visual("Code trace", title, v.items);
  if ((v?.type && v.type !== "none") || v?.items?.length) return null;
  if (/^math(s|ematics)?$/i.test(subject)) {
    const input = [...b, s.example].filter(Boolean);
    if (input.length !== 1 || /\d\s*[+−×÷*-]\s*\d/.test(title)) return null;
    return (
      visual("Equal groups", title, input) ||
      visual("Fraction bars", title, input)
    );
  }
  if (s.example && b.length)
    return visual("Word focus", title, [s.example, ...b]);
  return null;
}
module.exports = { visual, detectVisual };
