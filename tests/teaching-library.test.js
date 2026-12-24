const test = require("node:test"),
  assert = require("node:assert/strict"),
  Zip = require("pizzip");
const { entries, starter, source, pack } = require("../teaching-starters");
const { countPages, portable } = require("../teaching-pages");
const { DOMParser } = require("@xmldom/xmldom");
const xml = (s) => new DOMParser().parseFromString(s, "text/xml");
const nodes = (el, n) => Array.from(el.getElementsByTagName(n));
test("433 topic examples have visible questions or models and teacher prompts", () => {
  assert.equal(entries.length, 433);
  assert.equal(new Set(entries.map((e) => e.subject)).size, 15);
  for (const { index, title } of entries) {
    const p = starter(index);
    assert.equal(title, p.task);
    assert.ok(source(index));
    assert.ok(p.frames.length >= 3, title);
    for (const frame of p.frames) {
      assert.ok(frame.prompt.length > 0, title);
      assert.ok(frame.objects.length > 0, title);
      for (const o of frame.objects)
        assert.ok(
          o.x >= 0 && o.y >= 0 && o.x + o.w <= 1000.001 && o.y + o.h <= 562.501,
          title,
        );
    }
  }
});
test("portable stages preserve a non-selected slide, its notes and all visible shape prefixes", async () => {
  const items = [0, 1, 2],
    original = await pack(items);
  const plans = [0, 2].map((i) => ({ ...starter(i), page: i, count: 3 }));
  const originalZip = new Zip(original);
  const result = new Zip(portable(original, plans), { checkCRC32: true });
  for (const n of ["ppt/slides/slide2.xml", "ppt/notesSlides/notesSlide2.xml"])
    assert.equal(result.file(n).asText(), originalZip.file(n).asText());
  const order = nodes(
    xml(result.file("ppt/presentation.xml").asText()),
    "p:sldId",
  );
  assert.equal(order.length, countPages(plans));
  const refs = nodes(
    xml(result.file("ppt/_rels/presentation.xml.rels").asText()),
    "Relationship",
  );
  const files = order.map(
    (e) =>
      "ppt/" +
      refs
        .find((r) => r.getAttribute("Id") === e.getAttribute("r:id"))
        .getAttribute("Target"),
  );
  assert.equal(new Set(files).size, order.length);
  assert.equal(files[plans[0].frames.length], "ppt/slides/slide2.xml");
  let cursor = 0;
  for (const p of plans) {
    if (p.page === 2) cursor++;
    const visible = [];
    for (const f of p.frames) {
      const file = files[cursor++],
        d = xml(result.file(file).asText());
      visible.push(...f.objects.filter((o) => o.text).map((o) => o.text));
      assert.deepEqual(
        nodes(d, "a:t").map((e) => e.textContent),
        visible,
      );
      assert.equal(nodes(d, "p:timing").length, 0);
      const n = file.match(/slide(\d+)\.xml/)[1];
      assert.ok(
        result
          .file("ppt/notesSlides/notesSlide" + n + ".xml")
          .asText()
          .includes(f.prompt),
      );
    }
  }
});
test("catalogue route checks the owner, rejects bad ids and delivers a real PPTX from a worker", async (t) => {
  const key = process.env.SMART_MATHS_OWNER_ID;
  t.after(() => {
    if (key == null) delete process.env.SMART_MATHS_OWNER_ID;
    else process.env.SMART_MATHS_OWNER_ID = key;
  });
  process.env.SMART_MATHS_OWNER_ID = "testOwner";
  let handler;
  require("../teaching-library").register(
    { get: (url, auth, h) => (handler = h) },
    () => {},
  );
  async function run(query, userId = "testOwner") {
    const res = {
      code: 200,
      set() {
        return this;
      },
      type() {
        return this;
      },
      status(c) {
        this.code = c;
        return this;
      },
      json(x) {
        this.data = x;
      },
      send(x) {
        this.data = x;
      },
    };
    await handler({ query, userId, user: { role: "admin" } }, res);
    return res;
  }
  assert.equal((await run({}, "other")).code, 404);
  assert.equal((await run({ id: "-1" })).code, 400);
  assert.equal((await run({ id: "433" })).code, 400);
  assert.equal((await run({})).data.length, 433);
  const id = String(entries.find((r) => r.title === "Computer parts").index);
  assert.equal((await run({ id })).data.plan.kind, "Device functions");
  const out = await run({ id, format: "pptx" });
  assert.equal(out.code, 200);
  assert.match(
    new Zip(out.data).file("ppt/slides/slide1.xml").asText(),
    /Keyboard/,
  );
});
