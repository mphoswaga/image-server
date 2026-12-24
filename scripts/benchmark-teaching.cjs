// Run locally with node scripts/benchmark-teaching.cjs [new-sample.pptx].
// No API keys, model calls, external assets or student data are required.
const assert = require("node:assert/strict"),
  fs = require("node:fs"),
  Zip = require("pizzip");
const { automaticPlans } = require("../teaching-layout"),
  { isolatedExport } = require("../smart-export");
const { validateAlignedExport } = require("../lesson-deck-export");
const { PRESETS } = require("../slide-presets");
const { animateBuffer } = require("../animate-pptx");
const { rebuildDeck } = require("../generate");
const topics = process.argv.includes("--topics");
const cues = [
  "Point to each picture. Ask the class to name the device before revealing its function.",
  "Ask pupils to explain why the hour hand is closer to four than to three.",
  "Trace the horizontal distance first. Ask pupils to predict the height.",
  "Cover the zero and ask what happens to the other digits if we remove it.",
  "Invite pupils to trace the flow of energy from grass to fox.",
  "Ask the class to suggest a different input and predict the new output.",
  "Ask pupils to explain the meaning of each part before joining them.",
  "Count four steady beats. Keep the third beat even after the rest.",
];
const examples = topics
  ? require("./teaching-examples.cjs").map(([subject, , title, data], i) => [
      subject,
      { title, ...data },
      cues[i],
    ])
  : [
      [
        "Science",
        { title: "Parts of a plant", visual: { type: "diagram", items: [] } },
        "Point to the roots. Ask how water gets from the soil to a leaf.",
      ],
      [
        "English",
        {
          title: "What does each word do?",
          example: "The small bird sings.",
          bullets: ["Adjective — small", "Noun — bird", "Verb — sings"],
        },
        "Invite a pupil to change one word and read the new sentence aloud.",
      ],
      [
        "Maths",
        { title: "Rows of counters", bullets: ["4 × 6"] },
        "Ask pupils to sketch four rows of six. Turn the sketch through a quarter turn and count again.",
      ],
      [
        "ICT",
        {
          title: "Track the score",
          visual: {
            type: "steps",
            items: [
              "Set score to 2",
              "Change score by 5",
              "Change score by -3",
            ],
          },
        },
        "Pause before each instruction. Pupils can keep a running total on a whiteboard.",
      ],
      [
        "Maths",
        { title: "Add equal parts", bullets: ["2/8 + 3/8"] },
        "Ask pupils to shade the two amounts in different colours on the same bar.",
      ],
      [
        "History",
        {
          title: "The first journeys into space",
          bullets: [
            "1957 — Sputnik 1 orbits Earth.",
            "1961 — Yuri Gagarin orbits Earth.",
            "1969 — Apollo 11 lands on the Moon.",
          ],
        },
        "What could people do in 1969 that they had yet to achieve in 1961?",
      ],
      [
        "Geography",
        {
          title: "River features",
          teachingVocabulary: [
            { term: "Source", definition: "Where a river begins." },
            {
              term: "Tributary",
              definition: "A stream or river that flows into another river.",
            },
            {
              term: "Mouth",
              definition:
                "Where a river flows into the sea, a lake or another river.",
            },
          ],
        },
        "Trace a river on a map and ask pupils to point to each feature.",
      ],
      [
        "Biology",
        { title: "Plant cell", visual: { type: "diagram", items: [] } },
        "Compare the cell wall and the cell membrane. Which one controls the movement of substances?",
      ],
    ];
function fixture(presetId) {
  const slides = examples.map(([, s, speakerNotes]) => ({
    type: "content",
    modelStage: "teach",
    alignment: { kind: "model" },
    bullets:
      s.teachingVocabulary?.map((v) => v.term + ": " + v.definition) || [],
    speakerNotes,
    ...structuredClone(s),
  }));
  const deck = {
    slides,
    subject: "Cross-subject examples",
    topic: "Teaching with reveals",
    grade: "Grade 4",
    images: slides.map(() => null),
    presetId,
    teachingModelId: "standard",
  };
  // Each example originates in its own subject. Assemble one demonstration deck.
  const plans = slides.map((s, index) => {
    const [p] = automaticPlans({
      ...deck,
      subject: examples[index][0],
      slides: [s],
    });
    assert.ok(p, s.title);
    return { ...p, index, page: index, count: slides.length };
  });
  return { deck, plans };
}
async function run() {
  const failures = [],
    timings = [];
  for (const { id } of PRESETS) {
    try {
      const { deck, plans } = fixture(id);
      const original = animateBuffer(
        await rebuildDeck(deck).write({ outputType: "nodebuffer" }),
        "middle",
      );
      const start = performance.now();
      const result = await isolatedExport(deck, async () => original, plans, {
        validate: validateAlignedExport,
      });
      assert.ok(result.animated, "standard fallback");
      const z = new Zip(result.buffer, { checkCRC32: true });
      for (const [i, p] of plans.entries()) {
        const xml = z.file("ppt/slides/slide" + (i + 1) + ".xml").asText();
        assert.equal(
          xml.split('nodeType="clickEffect"').length,
          p.frames.length,
        );
        assert.ok(
          z
            .file("ppt/notesSlides/notesSlide" + (i + 1) + ".xml")
            .asText()
            .includes(deck.slides[i].speakerNotes),
        );
      }
      timings.push(Math.round(performance.now() - start));
      if (
        process.argv[2] &&
        process.argv[2] !== "--topics" &&
        id === "primary-ocean"
      )
        fs.writeFileSync(process.argv[2], result.buffer, { flag: "wx" });
    } catch (error) {
      failures.push([id, error.message.slice(0, 130)]);
    }
  }
  timings.sort((a, b) => a - b);
  console.log(
    JSON.stringify({
      passed: timings.length,
      slides: timings.length * examples.length,
      medianMs: timings[Math.floor(timings.length * 0.5)],
      p95Ms: timings[Math.ceil(timings.length * 0.95) - 1],
      failures,
    }),
  );
  if (failures.length) process.exitCode = 1;
}
if (require.main === module) run();
module.exports = { fixture };
