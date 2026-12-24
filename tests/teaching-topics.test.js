const test = require("node:test"),
  assert = require("node:assert/strict"),
  Zip = require("pizzip");
const { lookup, catalog } = require("../teaching-topics");
const { automaticPlans } = require("../teaching-layout");
const { guidance } = require("../teaching-guidance");
const { isolatedExport } = require("../smart-export");
const { validateAlignedExport } = require("../lesson-deck-export");
const { animateBuffer } = require("../animate-pptx");
const { rebuildDeck } = require("../generate");
const fixtures = require("../scripts/teaching-examples.cjs");
const slide = ([subject, kind, title, s]) => ({
  type: "content",
  modelStage: "teach",
  alignment: { kind: "model" },
  title,
  bullets: [],
  speakerNotes: "Pause for discussion.",
  ...s,
});
const deck = (row) => ({
  subject: row[0],
  grade: "Grade 3",
  presetId: "primary-ocean",
  slides: [slide(row)],
  images: [null],
});
const standard = async (d) =>
  animateBuffer(
    await rebuildDeck(d).write({ outputType: "nodebuffer" }),
    "early",
  );
test("all subject labels resolve and are scoped to teaching, never private assessment", () => {
  for (const r of catalog) {
    assert.equal(lookup(r.subject, r.name)?.name, r.name);
    assert.ok(
      guidance(r.subject, { teachingAnimations: true }, r.name).includes(r.cue),
    );
    assert.equal(
      guidance(
        r.subject,
        { teachingAnimations: true, lessonPurpose: "test" },
        r.name,
      ),
      "",
    );
  }
  assert.equal(lookup("Music", "mouse"), null);
  assert.equal(lookup("Maths", "misplacement"), null);
});
for (const row of fixtures)
  test("editable export with teacher cues: " + row[1], async () => {
    const d = deck(row),
      [p] = automaticPlans(d);
    assert.equal(p?.kind, row[1]);
    const result = await isolatedExport(
      d,
      standard,
      [{ ...p, count: 1, page: 0 }],
      { validate: validateAlignedExport },
    );
    assert.equal(result.animated, true);
    const z = new Zip(result.buffer, { checkCRC32: true });
    const xml = z.file("ppt/slides/slide1.xml").asText();
    assert.equal(xml.split('nodeType="clickEffect"').length, p.frames.length);
    assert.doesNotMatch(xml, /<p:pic>/);
    d.slides[0].learnerTask = { required: true };
    assert.deepEqual(automaticPlans(d), []);
  });
const { topicVisual, detectTopic } = require("../teaching-topic-visuals");
test("all 720 clock times include the fractional hour and the correct minute position", () => {
  for (let h = 1; h <= 12; h++)
    for (let m = 0; m < 60; m++) {
      const time = h + ":" + String(m).padStart(2, "0");
      const p = topicVisual("Clock", "Reading clocks", [time]);
      for (const [i, turn, r] of [
        [1, ((h % 12) + m / 60) / 12, 105],
        [2, m / 60, 132],
      ]) {
        const o = p.frames[i].objects[0];
        assert.ok(
          Math.abs(
            o.x + (o.flipH ? 0 : o.w) - 300 - r * Math.sin(turn * 2 * Math.PI),
          ) < 1e-6,
        );
        assert.ok(
          Math.abs(
            o.y + (o.flipV ? 0 : o.h) - 322 + r * Math.cos(turn * 2 * Math.PI),
          ) < 1e-6,
        );
      }
      assert.equal(p.frames[3].objects[0].text, time);
    }
});
test("all 121 grid points and zero values are handled", () => {
  for (let x = 0; x <= 10; x++)
    for (let y = 0; y <= 10; y++) {
      const p = topicVisual("Coordinates", "Coordinates", [
        "(" + x + ", " + y + ")",
      ]);
      const marker = p.frames.at(-1).objects[1];
      assert.equal(marker.x + marker.w / 2, 118 + 36 * x);
      assert.equal(marker.y + marker.h / 2, 485 - 36 * y);
    }
  for (const n of ["10", "100", "4052", "90909", "99999"]) {
    const p = topicVisual("Place value", "Place value", [n]);
    assert.equal(
      p.frames
        .slice(1, -1)
        .reduce((sum, f) => sum + Number(f.objects.at(-1).text), 0),
      Number(n),
    );
  }
});
test("unsupported structures stay with the original renderer", () => {
  for (const [kind, value] of [
    ["Clock", "13:05"],
    ["Clock", "2:60"],
    ["Place value", "007"],
    ["Place value", "-44"],
    ["Coordinates", "(11,2)"],
    ["Coordinates", "4°N 3°E"],
    ["Rhythm", "rest clap"],
    ["Word building", "run + ing = running"],
    ["Word building", "cat + fish = dog"],
    ["Device functions", "Unknown: Test"],
  ])
    assert.equal(topicVisual(kind, "Example", [value]), null);
  assert.equal(
    detectTopic({ ...slide(fixtures[0]), example: "also retain this" }, "ICT"),
    null,
  );
  assert.equal(
    detectTopic(
      { ...slide(fixtures[1]), bullets: ["Another question"] },
      "Maths",
    ),
    null,
  );
  assert.equal(detectTopic(slide(fixtures[2]), "History"), null);
});
test("subject-specific teacher questions are added only to matched models", () => {
  const d = deck(fixtures[0]);
  d.subject = "History";
  d.slides[0].title = "Primary sources";
  d.slides[0].bullets = ["Look for a date.", "Identify the author."];
  const [p] = automaticPlans(d);
  assert.equal(
    p.frames.at(-1).prompt,
    lookup("History", "Primary sources").question,
  );
});
