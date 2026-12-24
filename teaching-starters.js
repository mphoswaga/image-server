// Static, authored examples. These are never used as evidence about a teacher's saved lesson.
const fs = require("node:fs"),
  path = require("node:path");
const { catalog } = require("./teaching-topics");
const { automaticPlans } = require("./teaching-layout");
const { fit } = require("./teaching-fit");
const { lines } = require("./teaching-steps");
const assert = require("node:assert/strict");
const data = new Map();
let subject;
for (const row of fs
  .readFileSync(path.join(__dirname, "teaching-starters.txt"), "utf8")
  .trim()
  .split(/\r?\n/)) {
  if (row.startsWith("[")) {
    subject = row.slice(1, -1);
    continue;
  }
  const [key, ...items] = row.split("|"),
    id = subject + "/" + key;
  assert.ok(!data.has(id) && items.length);
  data.set(id, items);
}
const names = {
  ict: "ICT",
  ipo: "IPO",
  codequest: "CodeQuest",
  scratch: "Scratch",
  "3d": "3D",
  moon: "Moon",
  egypt: "Egypt",
  greece: "Greece",
  roman: "Roman",
  earth: "Earth",
  renaissance: "Renaissance",
};
function title(t) {
  const pretty = t.replace(/\b[\w]+\b/g, (s) => names[s.toLowerCase()] || s);
  return pretty[0].toUpperCase() + pretty.slice(1);
}
const styles = {
  Compare: ["Observe", "Compare", "Explain"],
  Evidence: ["Source", "Clue", "Interpret"],
  Timeline: ["Context", "Change", "Impact"],
  Trace: ["Predict", "Trace", "Check"],
  Method: ["Start", "Reason", "Check"],
  Vocabulary: ["Explore", "Notice", "Explain"],
};
function guided(r, t, items) {
  const labels = styles[r.format] || ["Explore", "Reason", "Explain"];
  const qs = [
    "What do you notice? Make a prediction before we continue.",
    "What follows from this clue? Explain your reasoning.",
    "Can you explain this example in your own words?",
  ];
  const frames = [];
  const rect = (x, y, w, h, fill) => ({ x, y, w, h, fill });
  const txt = (x, y, w, h, text, size, color, fill) => ({
    x,
    y,
    w,
    h,
    text,
    size,
    color,
    fill,
  });
  for (const [i, line] of items.entries()) {
    const rows = lines(line, 43) || lines(line, 51);
    assert.ok(rows, t + " " + line);
    const y = 107 + 146 * i,
      primary = ["1E465C", "865313", "156453"][i];
    const objects = i
      ? []
      : [
          rect(0, 0, 1000, 562.5, "FFFCF4"),
          rect(0, 0, 1000, 86, "16473F"),
          txt(28, 9, 944, 66, t, 25, "FFFFFF"),
        ];
    if (i) objects.push(txt(69, y - 22, 75, 24, "↓", 15, primary));
    objects.push(
      rect(36, y, 930, 123, ["E7F0F5", "F9EDD2", "E1F1E8"][i]),
      txt(36, y, 148, 123, labels[i], 16, "FFFFFF", primary),
    );
    rows.forEach((v, k) =>
      objects.push(
        txt(195, y + 61 + (k - rows.length / 2) * 41, 760, 41, v, 20, "153C38"),
      ),
    );
    frames.push({ objects, prompt: qs[i] });
  }
  return {
    task: t,
    kind: r.format,
    frames:
      require("./teaching-studio").reading(
        t,
        items,
        labels,
        r.subject,
        r.format,
        frames,
      ) || fit(frames),
  };
}
function starter(index) {
  const row = catalog[index];
  if (!row || !Number.isInteger(index)) throw Error("Unknown example");
  const { subject, name, format } = row,
    items = data.get(subject + "/" + name),
    t = title(name);
  assert.ok(items, t);
  const slide = {
    type: "content",
    title: t,
    alignment: { kind: "model" },
    modelStage: "teach",
    bullets: [],
  };
  if (items[0] === "diagram") slide.visual = { type: "diagram", items: [] };
  else if (items.length === 1) slide.example = items[0];
  else if (format === "Word focus") {
    slide.example = items[0];
    slide.bullets = items.slice(1);
  } else if (
    ["Food chain", "Input process output"].includes(format) ||
    items[0].startsWith("Set ")
  )
    slide.visual = { type: "steps", items };
  else if (format === "Cycle" && items.length === 4)
    slide.visual = { type: "cycle", items };
  else if (items.every((x) => /^\d{4} — /.test(x))) slide.bullets = items;
  else if (name === "keyboard shortcuts")
    slide.shortcuts = items.map((v) => {
      const [action, keys] = v.split(": ");
      return { action, keys };
    });
  else if (items.every((x) => /^[a-z ]+: /i.test(x))) slide.bullets = items;
  else {
    assert.equal(items.length, 3, t);
    const plan = guided(row, t, items);
    assert.ok(plan.frames, t);
    return { ...plan, index, level: subject, task: t };
  }
  const [p] = automaticPlans({
    subject,
    grade: "Grade 3",
    slides: [slide],
    images: [null],
    presetId: "primary-ocean",
  });
  assert.ok(p, "No teaching model for " + t);
  return { ...p, index, level: subject, task: t };
}
const entries = catalog.map(({ subject, name, format }, index) => ({
  index,
  subject,
  title: title(name),
  format,
}));
async function pack(indices) {
  const Pptx = require("pptxgenjs"),
    Zip = require("pizzip"),
    { draw, verifySlide } = require("./smart-deck");
  const ppt = new Pptx();
  ppt.layout = "LAYOUT_16x9";
  ppt.author = "LessonScope";
  ppt.title = "LessonScope teaching examples";
  const plans = indices.map(starter);
  plans.forEach((p) => draw(ppt, p));
  const file = require("./animate-pptx").animateBuffer(
    await ppt.write({ outputType: "nodebuffer" }),
    "middle",
  );
  const zip = new Zip(file, { checkCRC32: true });
  plans.forEach((p, i) =>
    verifySlide(zip.file("ppt/slides/slide" + (i + 1) + ".xml").asText(), p),
  );
  return require("./teaching-links").interactiveLinks(
    file,
    plans.map((p, page) => ({ ...p, page })),
  );
}
module.exports = { entries, starter, pack };
function source(i) {
  const r = catalog[i],
    items = data.get(r.subject + "/" + r.name);
  return items[0] === "diagram"
    ? "Use a labelled diagram of " + r.name + "."
    : items.join(" → ");
}
module.exports.source = source;
