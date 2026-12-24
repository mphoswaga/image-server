const { test } = require("node:test");
const assert = require("node:assert/strict");
const Zip = require("pizzip");
const { visual } = require("../teaching-models-visual");
const { automaticPlans } = require("../teaching-layout");
const { isolatedExport } = require("../smart-export");
const { validateAlignedExport } = require("../lesson-deck-export");
const fixtures = [
  ["Maths", "Equal groups", { title: "Rows of counters", bullets: ["4 × 6"] }],
  ["Maths", "Equal groups", { title: "Share equally", bullets: ["24 ÷ 4"] }],
  [
    "Mathematics",
    "Fraction bars",
    { title: "Add equal parts", bullets: ["2/8 + 3/8"] },
  ],
  [
    "Mathematics",
    "Fraction bars",
    { title: "Take away fifths", bullets: ["4/5 − 2/5"] },
  ],
  [
    "ICT",
    "Code trace",
    {
      title: "Track the score",
      visual: {
        type: "steps",
        items: ["Set score to 2", "Change score by 5", "Change score by -3"],
      },
    },
  ],
  [
    "English",
    "Word focus",
    {
      title: "What does each word do?",
      example: "The small bird sings.",
      bullets: ["Adjective — small", "Noun — bird", "Verb — sings"],
    },
  ],
];
function deck(subject, s) {
  return {
    subject,
    grade: "Grade 3",
    teachingModelId: "standard",
    presetId: "primary-ocean",
    images: [null],
    slides: [
      {
        type: "content",
        modelStage: "teach",
        alignment: { kind: "model" },
        bullets: [],
        speakerNotes: "Teacher note.",
        ...s,
      },
    ],
  };
}
async function build(d) {
  return require("../animate-pptx").animateBuffer(
    await require("../generate")
      .rebuildDeck(d)
      .write({ outputType: "nodebuffer" }),
    "early",
  );
}
for (const [subject, kind, s] of fixtures)
  test("native editable model — " + s.title, async () => {
    const d = deck(subject, s),
      [p] = automaticPlans(d);
    assert.equal(p?.kind, kind);
    const result = await isolatedExport(d, build, [
      { ...p, count: 1, page: 0 },
    ]);
    assert.ok(result.animated);
    validateAlignedExport(result.buffer, d);
    const z = new Zip(result.buffer),
      xml = z.file("ppt/slides/slide1.xml").asText();
    assert.equal(
      xml.match(/nodeType="clickEffect"/g).length,
      p.frames.length - 1,
    );
    assert(!xml.includes("<p:pic>"));
    for (const f of p.frames)
      for (const o of f.objects)
        assert(
          o.x >= 0 &&
            o.y >= 0 &&
            o.w > 0 &&
            o.h > 0 &&
            o.x + o.w <= 1000.001 &&
            o.y + o.h <= 562.501,
        );
  });
test("every supported array matches its equation and all division rounds preserve equal shares", () => {
  for (let n = 2; n <= 6; n++)
    for (let k = 1; k <= 10; k++)
      for (const op of ["×", "÷"]) {
        const expression = op === "×" ? n + op + k : n * k + op + n;
        const p = visual("Equal groups", "Arrays", [expression]);
        const dots = p.frames
          .flatMap((f) => f.objects)
          .filter((o) => o.shape === "ellipse");
        assert.equal(dots.length, n * k);
        assert.equal(new Set(dots.map((o) => o.y)).size, n);
        assert.equal(new Set(dots.map((o) => o.x)).size, k);
        assert.equal(
          p.frames.at(-1).objects[0].text.split(" = ")[1],
          String(op === "×" ? n * k : k),
        );
        if (op === "÷")
          for (const f of p.frames.slice(2, -1))
            assert.equal(
              f.objects.filter((o) => o.shape === "ellipse").length % n,
              0,
            );
      }
});
test("all proper like-denominator pairs through twelfths have the correct total or stay unchanged", () => {
  for (let d = 2; d <= 12; d++)
    for (let a = 1; a <= d; a++)
      for (let b = 1; b <= d; b++)
        for (const op of ["+", "-"]) {
          const p = visual("Fraction bars", "Parts", [
            a + "/" + d + op + b + "/" + d,
          ]);
          const n = op === "+" ? a + b : a - b;
          if (n < 0 || n > d) assert.equal(p, null);
          else {
            assert.equal(p.frames[1].objects.length, d + 1);
            assert.equal(
              p.frames.at(-1).objects[0].text.split(" = ")[1],
              n + "/" + d,
            );
          }
        }
});
test("reject ambiguous words, incomplete traces, unsafe operands and unsupported methods", () => {
  for (const [kind, v] of [
    ["Word focus", ["The bird saw a bird.", "Noun — bird"]],
    ["Word focus", ["The bird sings.", "Noun — dog"]],
    ["Code trace", ["Set score to 1", "Change total by 2"]],
    ["Code trace", ["Set n to 5", "eval(2+3)"]],
    ["Equal groups", ["5 ÷ 0"]],
    ["Equal groups", ["5 ÷ 2"]],
    ["Equal groups", ["2 × 3 = 8"]],
    ["Fraction bars", ["1/3 + 1/4"]],
  ])
    assert.equal(visual(kind, "Example", v), null);
});
for (const [title, parts] of [
  ["Parts of a plant", 4],
  ["Plant cell", 5],
  ["Animal cell", 4],
])
  test(title + " gives pupils a question before each label", async () => {
    const d = deck("Science", {
      title,
      visual: { type: "diagram", items: [] },
    });
    const [p] = automaticPlans(d);
    assert.equal(p?.kind, "Label the diagram");
    assert.equal(p.frames.length, 1 + 2 * parts);
    for (let i = 1; i < p.frames.length; i += 2) {
      assert.equal(p.frames[i].objects.at(-1).text, "?");
      assert.equal(p.frames[i].objects[0].shape, "line");
      assert.notEqual(p.frames[i + 1].objects[0].text, "?");
    }
    const result = await isolatedExport(d, build, [
      { ...p, count: 1, page: 0 },
    ]);
    assert.ok(result.animated);
    validateAlignedExport(result.buffer, d);
    const z = new Zip(result.buffer),
      xml = z.file("ppt/slides/slide1.xml").asText();
    assert.equal(xml.match(/nodeType="clickEffect"/g).length, parts * 2);
    assert.match(xml, /prst="line"/);
    assert(!xml.includes("<p:pic>"));
    d.slides[0].visual.items = ["custom structure"];
    assert.deepEqual(automaticPlans(d), []);
  });
test("water cycle asks first and reveals in order, retaining each term in the PowerPoint", async () => {
  const items = ["Evaporation", "Condensation", "Precipitation", "Collection"];
  const d = deck("Geography", {
    title: "The water cycle",
    visual: { type: "diagram", items },
  });
  const [p] = automaticPlans(d);
  assert.deepEqual(
    p.frames.slice(1).map((f) => f.objects[0].text),
    items.flatMap((t) => ["?", t]),
  );
  const result = await isolatedExport(d, build, [{ ...p, count: 1, page: 0 }]);
  assert.ok(result.animated);
  validateAlignedExport(result.buffer, d);
  for (const title of [
    "Water cycle on Mars",
    "Plant cell division",
    "Animal cell membrane",
    "Parts of a flower",
  ]) {
    d.slides[0].title = title;
    d.slides[0].visual.items = [];
    assert.deepEqual(automaticPlans(d), []);
  }
});
test("wide identifiers fit without truncation", () => {
  const s = {
    title: "Trace a long name",
    visual: {
      type: "steps",
      items: ["Set WWWWWWWWWWWW to -999", "Change WWWWWWWWWWWW by 999"],
    },
  };
  const [p] = automaticPlans(deck("ICT", s));
  const o = p.frames[0].objects.find((o) => o.text === "WWWWWWWWWWWW");
  assert.ok(o.size >= 15 && o.size <= 19);
  assert.equal(p.frames.at(-1).objects[1].text, "0");
});
test("reduced motion keeps every click and notes, with no slide transition or extended fade", async () => {
  const d = deck("English", fixtures[5][2]);
  const [p] = automaticPlans(d);
  const result = await isolatedExport(d, build, [
    { ...p, count: 1, page: 0, reducedMotion: true },
  ]);
  assert.equal(result.animated, true);
  const z = new Zip(result.buffer, { checkCRC32: true }),
    xml = z.file("ppt/slides/slide1.xml").asText();
  assert.doesNotMatch(xml, /<p:transition|dur="280"/);
  assert.equal(
    xml.match(/nodeType="clickEffect"/g).length,
    p.frames.length - 1,
  );
  assert.match(
    z.file("ppt/notesSlides/notesSlide1.xml").asText(),
    /Teacher note\./,
  );
});
test("guard the pilot prompt and every source-led example against assessment and private content", () => {
  const { guidance } = require("../teaching-guidance");
  assert.equal(guidance("ICT", {}), "");
  assert.match(guidance("ICT", { teachingAnimations: true }), /variable trace/);
  for (const flags of [
    { assessmentDraft: true },
    { lessonPurpose: "assessment" },
  ])
    assert.equal(guidance("ICT", { teachingAnimations: true, ...flags }), "");
  for (const [subject, , s] of fixtures) {
    for (const patch of [
      { learnerTask: { required: true } },
      { pictureMode: "show" },
      { assessmentProtected: true },
      { modelStage: "independent" },
      { _overflowContinuation: true },
      { alignment: { kind: "task" } },
      { table: { rows: [["a"]] } },
    ]) {
      assert.deepEqual(automaticPlans(deck(subject, { ...s, ...patch })), []);
    }
  }
});
test("reject an altered label even when all the animation targets are intact", async () => {
  const d = deck("Science", {
    title: "Parts of a plant",
    visual: { type: "diagram", items: [] },
  });
  const [p] = automaticPlans(d);
  const result = await isolatedExport(d, build, [{ ...p, count: 1, page: 0 }]);
  assert.ok(result.animated);
  const xml = new Zip(result.buffer).file("ppt/slides/slide1.xml").asText();
  const { verifySlide } = require("../smart-deck");
  verifySlide(xml, p);
  assert.throws(
    () => verifySlide(xml.replace(">Flower<", ">Seed<"), p),
    /verification/,
  );
});
test("titles have at least 4.5:1 white-text contrast across every preset", () => {
  for (const { id } of require("../slide-presets").PRESETS) {
    const d = deck("Maths", fixtures[0][2]);
    d.presetId = id;
    const [p] = automaticPlans(d);
    const [r, g, b] = p.frames[0].objects[1].fill
      .match(/../g)
      .map((v) => parseInt(v, 16) / 255)
      .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    assert.ok(1.05 / (0.05 + 0.2126 * r + 0.7152 * g + 0.0722 * b) >= 4.5, id);
  }
});
test("a competing request cannot replace the in-flight deck or receive its data", async () => {
  const d = deck("Maths", fixtures[0][2]),
    [p] = automaticPlans(d);
  let release;
  const latch = new Promise((resolve) => {
    release = resolve;
  });
  const pending = isolatedExport(
    d,
    async (copy) => {
      await latch;
      return build(copy);
    },
    [{ ...p, count: 1, page: 0 }],
  );
  try {
    await assert.rejects(
      isolatedExport(deck("English", fixtures[5][2]), build, []),
      { status: 429 },
    );
  } finally {
    release();
  }
  const result = await pending;
  assert.ok(result.animated);
  const z = new Zip(result.buffer);
  const xml = z.file("ppt/slides/slide1.xml").asText();
  assert.match(xml, /Rows of counters/);
  assert.doesNotMatch(xml, /small bird/);
});
test("fitting rejects invalid geometry and refuses to make teaching text unreadable", () => {
  const { fit } = require("../teaching-fit");
  for (const patch of [
    { x: -1 },
    { x: NaN },
    { w: Infinity },
    { h: 600 },
    { text: "M".repeat(100) },
    { text: "a\u0001b" },
  ]) {
    assert.equal(
      fit([
        {
          objects: [
            { x: 15, y: 15, w: 160, h: 50, size: 18, text: "Leaf", ...patch },
          ],
        },
      ]),
      null,
    );
  }
});

test("step cues replace generic playback directions without removing teacher notes", async () => {
  const d = deck("Maths", fixtures[0][2]);
  const [p] = automaticPlans(d);
  const result = await isolatedExport(d, build, [{ ...p, count: 1, page: 0 }]);
  const notes = new Zip(result.buffer).file("ppt/notesSlides/notesSlide1.xml").asText();
  assert.match(notes, /Teacher note\./);
  assert.match(notes, /Presentation: 6 clicks/);
  assert.doesNotMatch(notes, /heading appears first/);
  assert.equal(notes.match(/Click \d+ —/g).length, 6);
});
