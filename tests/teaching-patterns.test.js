const { test } = require("node:test");
const assert = require("node:assert/strict");
const { automaticPlans } = require("../teaching-layout");
const { isolatedExport } = require("../smart-export");
const { validateAlignedExport } = require("../lesson-deck-export");
const Zip = require("pizzip");
const cases = [
  [
    "English",
    "Vocabulary",
    {
      title: "Building a sentence",
      vocab: [
        {
          term: "Noun",
          definition: "A word that names a person, place or thing.",
        },
        {
          term: "Verb",
          definition: "A word that expresses an action or state.",
        },
      ],
      bullets: [
        "Noun — A word that names a person, place or thing.",
        "Verb — A word that expresses an action or state.",
      ],
      example: "The kitten sleeps.",
    },
  ],
  [
    "Science",
    "Comparison",
    {
      title: "Solids and liquids",
      visual: {
        type: "compare",
        items: [
          "A solid keeps its shape.",
          "A liquid takes the shape of its container.",
        ],
      },
      example: "Think about ice and water.",
    },
  ],
  [
    "Geography",
    "Connections",
    {
      title: "Features of a river",
      visual: {
        type: "concept",
        items: ["Source", "Tributary", "Channel", "Mouth"],
      },
    },
  ],
  [
    "History",
    "Timeline",
    {
      title: "The journey to the Moon",
      bullets: [
        "1957 — Sputnik 1 enters orbit.",
        "1961 — Yuri Gagarin orbits Earth.",
        "1969 — Apollo 11 lands on the Moon.",
      ],
    },
  ],
  [
    "ICT",
    "Shortcuts",
    {
      title: "Editing text on Windows",
      shortcuts: [
        { action: "Copy", keys: "Ctrl + C" },
        { action: "Paste", keys: "Ctrl + V" },
        { action: "Undo", keys: "Ctrl + Z" },
      ],
    },
  ],
  [
    "Music",
    "Explanation",
    {
      title: "Pulse and rhythm",
      bullets: [
        "The pulse is the steady beat.",
        "Rhythm is the pattern of sounds and silences.",
      ],
      example: "Tap a steady beat while singing a song.",
    },
  ],
];
function deckFor(subject, slide) {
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
        speakerNotes: "Pause for a prediction.",
        ...slide,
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
for (const [subject, kind, s] of cases)
  test(
    subject + " retains its full text and manual reveal groups",
    async () => {
      const d = deckFor(subject, s),
        [p] = automaticPlans(d);
      assert.equal(p?.kind, kind);
      const result = await isolatedExport(d, build, [
        { ...p, page: 0, count: 1 },
      ]);
      assert.ok(result.animated);
      validateAlignedExport(result.buffer, d);
      const z = new Zip(result.buffer),
        xml = z.file("ppt/slides/slide1.xml").asText();
      assert.equal(
        xml.match(/nodeType="clickEffect"/g).length,
        p.frames.length - 1,
      );
      assert.ok(
        z
          .file("ppt/notesSlides/notesSlide1.xml")
          .asText()
          .includes("Pause for a prediction."),
      );
      for (const f of p.frames)
        for (const o of f.objects)
          assert.ok(
            o.x >= 0 && o.y >= 0 && o.x + o.w <= 1000 && o.y + o.h <= 562.5,
          );
    },
  );
test("teacher stages only, no guesses for edited or oversized definitions", () => {
  const d = deckFor("English", cases[0][2]);
  for (const modelStage of [
    "teach",
    "mini_lesson",
    "model",
    "i_do",
    "explain",
    "guided_practice",
    "check",
    "predict",
    "reflect",
  ]) {
    d.slides[0].modelStage = modelStage;
    assert.equal(
      automaticPlans(d).length,
      ["teach", "mini_lesson", "model", "i_do"].includes(modelStage) ? 1 : 0,
    );
  }
  d.slides[0].modelStage = "explain";
  d.teachingModelId = "five_e";
  assert.equal(automaticPlans(d).length, 1);
  for (const patch of [
    { assessmentProtected: true },
    { learnerTask: { required: true } },
    { alignment: { kind: "practice" } },
    { bullets: ["Changed"] },
    { example: "x".repeat(200) },
    { reveal: ["answer"] },
  ]) {
    assert.deepEqual(
      automaticPlans({ ...d, slides: [{ ...d.slides[0], ...patch }] }),
      [],
    );
  }
});
