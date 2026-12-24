const test = require("node:test");
const assert = require("node:assert/strict");
const Zip = require("pizzip");
const { automaticPlans } = require("../teaching-layout");
const { starter, entries } = require("../teaching-starters");
const { enhance, verifySlide } = require("../smart-deck");
const fixtures = require("../scripts/teaching-examples.cjs");
const { animateBuffer } = require("../animate-pptx");
const { rebuildDeck } = require("../generate");
const deck = ([subject, kind, title, data]) => ({
  subject,
  slides: [
    {
      type: "content",
      modelStage: "teach",
      alignment: { kind: "model" },
      title,
      bullets: [],
      ...structuredClone(data),
    },
  ],
  grade: "Grade 3",
  presetId: "primary-ocean",
  images: [null],
});
const find = (title) =>
  starter(entries.find((e) => e.title === title).index).frames;
const words = (f) =>
  f.objects
    .map((o) => o.text)
    .filter(Boolean)
    .join(" ");
test("all eight examples retain their native reveal sequence in three approved designs", async () => {
  for (const row of fixtures) {
    const d = deck(row),
      [p] = automaticPlans(d, { variants: true });
    const raw = animateBuffer(
      await rebuildDeck(d).write({ outputType: "nodebuffer" }),
      "early",
    );
    assert.deepEqual(Object.keys(p.alternatives), ["classic", "paper"], p.kind);
    for (const [design, frames] of Object.entries({
      studio: p.frames,
      ...p.alternatives,
    })) {
      assert.equal(frames.length, p.frames.length);
      const choice = {
        ...p,
        page: 0,
        count: 1,
        source: { ...p.source, design },
        frames,
      };
      const b = await enhance(raw, [choice]);
      const xml = new Zip(b, { checkCRC32: true })
        .file("ppt/slides/slide1.xml")
        .asText();
      verifySlide(xml, choice);
      assert.doesNotMatch(xml, /<p:pic>/);
    }
  }
});
test("no borrowed organism, letter or answer appears on unrecognised examples", () => {
  for (const [i, items] of [
    [4, ["Oak", "Beetle", "Owl"]],
    [5, ["Pick colour", "Blend colours", "Show swatch"]],
  ]) {
    const d = deck(fixtures[i]);
    d.slides[0].visual.items = items;
    const [p] = automaticPlans(d);
    assert.ok(p);
    const all = p.frames.map(words).join(" ");
    for (const phrase of items) assert.ok(all.includes(phrase));
    assert.doesNotMatch(all, /Rabbit|Fox|Grass|\bA\b/);
  }
});
test("all four food chains draw one editable organism per step and wait to explain arrows", () => {
  for (const e of entries.filter((e) => e.format === "Food chain")) {
    const f = starter(e.index).frames;
    for (const layer of f.slice(1, -1)) {
      assert.ok(layer.objects.filter((o) => o.shape === "ellipse").length >= 3);
      assert.doesNotMatch(words(layer), /direction of energy/);
    }
    assert.match(words(f.at(-1)), /direction of energy/);
  }
});
test("answers, beats and illustrations appear only at their intended step", () => {
  const w = find("Compound words");
  assert.doesNotMatch(w.slice(0, -1).map(words).join(" "), /rainbow/);
  assert.match(words(w.at(-1)), /rainbow/);
  const cell = find("Spreadsheets");
  assert.doesNotMatch(cell.slice(0, -1).map(words).join(" "), /\bB4\b/);
  assert.match(words(cell.at(-1)), /B4/);
  assert.deepEqual(find("Rhythm")[0].beats, ["clap", "rest", "clap", "clap"]);
  const a = find("Area");
  assert.equal(
    a[1].objects.filter((o) => !o.text && o.fill && o.shape === undefined)
      .length,
    24,
  );
});
test("the editor only offers designs that can be recreated from source", async () => {
  const d = deck(fixtures[4]),
    [p] = automaticPlans(d, { variants: true });
  await assert.rejects(
    enhance(Buffer.alloc(0), [
      { ...p, source: { ...p.source, design: "classic" } },
    ]),
    /verification/,
  );
  assert.equal(automaticPlans({ ...d, assessmentDraft: {} }).length, 0);
});
