const { test } = require("node:test"),
  assert = require("node:assert/strict");
const { worked, candidates } = require("../smart-maths");
const { isolatedExport } = require("../smart-export");
const { verifySlide } = require("../smart-deck");
const Zip = require("pizzip");
const routes = require("../smart-routes");
const model = {
  type: "content",
  modelStage: "i_do",
  alignment: { kind: "model" },
  title: "Column addition",
  bullets: ["58 + 99"],
};
const fixture = () => ({
  grade: "Grade 2",
  subject: "Mathematics",
  ownerId: "demo",
  images: [null, null],
  slides: [{ type: "title", title: "Maths" }, structuredClone(model)],
});
const standard = (deck) =>
  require("../generate")
    .rebuildDeck(deck)
    .write({ outputType: "nodebuffer" })
    .then((b) => require("../animate-pptx").animateBuffer(b, "early"));
const { automaticPlans } = require("../teaching-layout");
const plan = () => ({ ...automaticPlans(fixture())[0], page: 1, count: 2 });
test("reference decks, anonymised: 20 pages, slide 13 is shared practice (38 vs 3 effects); no automatic answers", () => {
  for (const clicks of [38, 3]) {
    const deck = fixture();
    deck.slides = Array.from({ length: 20 }, () => ({ type: "content" }));
    deck.slides[12] = {
      ...model,
      modelStage: "you_do_together",
      alignment: { kind: "practice" },
      bullets: ["58 + 99", "99 + 58"],
      clicks,
    };
    deck.slides[14] = {
      ...model,
      modelStage: "you_do_alone",
      alignment: { kind: "independent" },
      bullets: [clicks === 38 ? "(24 + 36) + 18" : "627"],
    };
    assert.deepEqual(candidates(deck), []);
  }
});
test("roadmap examples, both orders, carries, and exchanges across zero", () => {
  for (const [a, b] of [
    [23, 14],
    [58, 27],
    [58, 99],
    [276, 158],
    [999, 1],
    [9999, 9999],
    [0, 0],
  ]) {
    for (const [l, r] of [
      [a, b],
      [b, a],
    ])
      assert.equal(worked(l, "+", r).answer, l + r);
  }
  const f = plan().frames;
  assert.equal(f.length, 9);
  assert.ok(f[2].objects.some((o) => o.text.includes("8 + 9 = 17")));
  assert.equal(f[3].objects[0].text, "7");
  assert.equal(f[4].objects[0].text, "1");
  assert.deepEqual(
    f[7].objects.map((o) => o.text),
    ["5", "1"],
  );
  assert.ok(
    !f.slice(0, -1).some((s) => s.objects.some((o) => o.text.includes("157"))),
  );
  for (const [a, b, res, c] of [
    [52, 28, 24, 1],
    [302, 178, 124, 2],
    [1000, 456, 544, 3],
  ]) {
    const p = worked(a, "-", b);
    assert.equal(p.answer, res);
    const digits = p.frames
      .flatMap((f) => f.objects.filter((o) => o.y === 355))
      .reverse()
      .map((o) => o.text)
      .join("");
    assert.equal(digits, String(res));
    assert.equal(
      p.frames.filter((s) => s.objects.some((o) => o.text.includes("→")))
        .length,
      c,
    );
  }
  assert.throws(() => worked(1, "-", 2));
});
test("no quiz, ambiguous expression, conflicting answer or unapproved stage", () => {
  const deck = fixture();
  assert.equal(candidates(deck).length, 1);
  for (const patch of [
    { assessmentProtected: true },
    { type: "check" },
    { modelStage: "we_do" },
    { alignment: { kind: "check" } },
    { learnerTask: { required: true } },
    ...[
      "58 + 99 = 158",
      "99 + 58 and 58 + 99",
      "1.5 + 2",
      "-4 + 5",
      "(24 + 36) + 18",
      "5 - 9",
    ].map((example) => ({ bullets: [example] })),
  ]) {
    deck.slides[1] = { ...model, ...patch };
    assert.deepEqual(candidates(deck), []);
  }
  for (const patch of [
    { subject: "English" },
    { grade: "Grade 8" },
    { lessonPurpose: "test" },
    { lessonPurpose: "project" },
  ])
    assert.deepEqual(candidates({ ...fixture(), ...patch }), []);
});
test("the original slide keeps its position, notes and eight manual groups", async () => {
  const deck = fixture();
  deck.slides[1].speakerNotes = "Ask for an estimate.";
  const original = await standard(deck);
  const result = await isolatedExport(deck, async () => original, [plan()]);
  assert.ok(result.animated);
  const z = new Zip(result.buffer),
    before = new Zip(original);
  assert.deepEqual(Object.keys(z.files), Object.keys(before.files));
  for (const name of Object.keys(before.files).filter(
    (n) =>
      !before.files[n].dir &&
      !["ppt/slides/slide2.xml", "ppt/notesSlides/notesSlide2.xml"].includes(n),
  ))
    assert.deepEqual(
      z.file(name).asNodeBuffer(),
      before.file(name).asNodeBuffer(),
    );
  const content = z.file("ppt/slides/slide2.xml").asText();
  assert.equal(content.match(/nodeType="clickEffect"/g).length, 8);
  assert.match(
    z.file("ppt/notesSlides/notesSlide2.xml").asText(),
    /Ask for an estimate[\s\S]*Click 8/,
  );
  require("../lesson-deck-export").validateAlignedExport(result.buffer, deck);
  assert.throws(() =>
    verifySlide(content.replace(/spid="\d+"/, 'spid="9999"'), plan()),
  );
});
test("worker failures, timeout and invalid steps preserve the original bytes and do not mutate the saved lesson", async () => {
  const deck = fixture(),
    orig = await standard(deck);
  const build = async (d) => {
    d.slides.length = 0;
    return orig;
  };
  for (const opts of [
    { timeout: 1 },
    { workerFile: __dirname + "/absent-worker.js" },
    {},
  ]) {
    const p = plan();
    if (!Object.keys(opts).length) p.frames[3].objects[0].text = "9";
    const r = await isolatedExport(deck, build, [p], opts);
    assert.equal(r.animated, false);
    assert.deepEqual(r.buffer, orig);
    assert.deepEqual(deck, fixture());
  }
  await assert.rejects(
    isolatedExport(deck, async () => {
      throw Error("standard failed");
    }, []),
    /standard failed/,
  );
});
test("private pilot enforces role, ownership, edit revision, and a bounded export", async (t) => {
  const previous = process.env.SMART_MATHS_OWNER_ID;
  t.after(() => {
    if (previous === undefined) delete process.env.SMART_MATHS_OWNER_ID;
    else process.env.SMART_MATHS_OWNER_ID = previous;
  });
  delete process.env.SMART_MATHS_OWNER_ID;
  const deck = fixture(),
    req = {
      params: { id: "d", action: "preview" },
      userId: "demo",
      user: { role: "admin" },
      body: {},
    };
  assert.equal(routes.enabled(req), false);
  process.env.SMART_MATHS_OWNER_ID = "demo";
  const handlers = {};
  const exports = routes.register(
    {
      post: (_, auth, h) => {
        handlers[_.includes("download") ? "download" : "preview"] = h;
      },
    },
    {
      decks: new Map([["d", deck]]),
      applyDeckEdits: (d, e) => {
        if (e.length) d.slides[1].bullets = e[0].bullets;
      },
      deckPptxBuffer: standard,
      deckFilename: () => "demo.pptx",
    },
  );
  const uploads = [];
  handlers.googleSlides = (req, res) =>
    exports.exportGoogleSlides(
      req,
      res,
      async ({ buffer, filename, animated }) => {
        uploads.push({ buffer, filename, animated });
        res.json({ ok: true });
      },
    );
  async function call() {
    const res = {
      code: 200,
      set(k, v) {
        this[k] = v;
      },
      status(n) {
        this.code = n;
        return this;
      },
      type() {
        return this;
      },
      send(x) {
        this.body = x;
      },
      json(x) {
        this.body = x;
      },
    };
    await handlers[req.params.action](req, res);
    return res;
  }
  req.user.role = "teacher";
  assert.equal((await call()).code, 404);
  req.user.role = "admin";
  deck.ownerId = "x";
  assert.equal((await call()).code, 404);
  deck.ownerId = "demo";
  const preview = await call();
  assert.equal(preview.body.options.length, 1);
  req.params.action = "download";
  req.body = {
    teaching: { revision: preview.body.revision, selection: [1] },
    edits: [{ index: 1, bullets: ["12 + 31"] }],
  };
  assert.equal((await call()).code, 409);
  req.body.edits = [];
  assert.equal(preview.body.options[0].page, 1);
  for (const selection of [[], [1, 1], ["1"], [null], [0], {}, null]) {
    req.body.teaching.selection = selection;
    assert.equal((await call()).code, 400);
  }
  req.body.teaching.selection = [1];
  deck.teachingModelId = "five_e";
  assert.equal((await call()).code, 409);
  delete deck.teachingModelId;
  req.body.teaching.reducedMotion = true;
  const calm = await call();
  assert.equal(calm["X-Smart-Result"], "animated");
  assert.doesNotMatch(
    new Zip(calm.body).file("ppt/slides/slide2.xml").asText(),
    /dur="280"|<p:transition/,
  );
  delete req.body.teaching.reducedMotion;
  assert.equal((await call())["X-Smart-Result"], "animated");
  req.params.action = "googleSlides";
  req.user.role = "teacher";
  assert.equal((await call()).code, 404);
  assert.equal(uploads.length, 0);
  req.user.role = "admin";
  const savedRevision = req.body.teaching.revision;
  req.body.teaching.revision = "stale";
  assert.equal((await call()).code, 409);
  assert.equal(uploads.length, 0);
  req.body.teaching.revision = savedRevision;
  assert.deepEqual((await call()).body, { ok: true });
  assert.equal(uploads.length, 1);
  assert.equal(uploads[0].filename, "demo-animated.pptx");
  assert.equal(uploads[0].animated, true);
  assert.equal(
    new Zip(uploads[0].buffer)
      .file("ppt/slides/slide2.xml")
      .asText()
      .match(/nodeType="clickEffect"/g).length,
    8,
  );
  req.body.teaching.mode = "pages";
  req.body.teaching.confirmedPages = 9;
  assert.equal((await call()).code, 409);
  assert.equal(uploads.length, 1);
  req.body.teaching.confirmedPages = 10;
  assert.equal((await call()).code, 200);
  assert.equal(uploads[1].filename, "demo-steps.pptx");
  assert.equal(
    new Zip(uploads[1].buffer).file(/^ppt\/slides\/slide\d+\.xml$/).length,
    10,
  );
  assert.deepEqual(deck, fixture());
});
const { suggestions } = require("../teaching-steps");
test("teacher models across subjects use complete step groups in the ordinary PowerPoint", async () => {
  const deck = fixture();
  deck.subject = "ICT";
  deck.slides[1] = {
    ...model,
    title: "Save your work",
    bullets: [],
    worked: {
      task: "Save a file",
      steps: [
        "Choose File & Save As",
        "Select your folder",
        "Name the file and click Save",
      ],
    },
  };
  const opts = automaticPlans(deck);
  assert.equal(opts.length, 1);
  const result = await isolatedExport(deck, standard, [
    { ...opts[0], page: 1, count: 2 },
  ]);
  assert.equal(result.animated, true);
  const xml = new Zip(result.buffer).file("ppt/slides/slide2.xml").asText();
  assert.match(xml, /File &amp; Save As/);
  assert.equal(xml.match(/clickEffect/g).length, 3);
  for (const subject of ["Science", "Geography", "History", "English"]) {
    const other = {
      ...deck,
      subject,
      slides: [
        {
          type: "content",
          modelStage: "i_do",
          title: "Explain the sequence",
          visual: { type: "steps", items: ["Observe", "Describe", "Explain"] },
        },
      ],
    };
    assert.equal(suggestions(other)[0].frames.length, 4);
    assert.deepEqual(suggestions({ ...other, lessonPurpose: "test" }), []);
  }
  for (const extra of [
    { learnerTask: { required: true } },
    { modelStage: "we_do" },
    { assessmentProtected: true },
    { worked: { task: "Example", steps: ["a", "b".repeat(200)] } },
  ]) {
    assert.deepEqual(
      suggestions({ ...deck, slides: [{ ...deck.slides[1], ...extra }] }),
      [],
    );
  }
});
test("a science cycle closes only on the last click and skips incomplete diagrams", async () => {
  const deck = fixture();
  deck.subject = "Science";
  const visual = {
    type: "cycle",
    items: ["Evaporation", "Condensation", "Precipitation", "Collection"],
  };
  deck.slides[1] = { ...model, title: "Water cycle", bullets: [], visual };
  const [p] = automaticPlans(deck);
  assert.equal(p.frames.length, 6);
  const result = await isolatedExport(deck, standard, [
    { ...p, page: 1, count: 2 },
  ]);
  assert.equal(result.animated, true);
  visual.items.pop();
  assert.deepEqual(suggestions(deck), []);
});
test("mixed lesson selects levels, retains teacher wording and never adds slides", async () => {
  const deck = fixture();
  deck.presetId = "primary-ocean";
  deck.slides.push(
    {
      ...model,
      title: "Check your method",
      bullets: [],
      worked: {
        task: "52 − 28",
        steps: ["Exchange one ten", "Subtract the ones", "Subtract the tens"],
      },
    },
    {
      ...model,
      modelStage: "you_do_alone",
      title: "Your turn",
      bullets: ["32 + 41"],
      reveal: ["73"],
    },
  );
  deck.images = [null, null, null, null];
  const plans = automaticPlans(deck).map((p) => ({
    ...p,
    page: p.index,
    count: 4,
  }));
  assert.deepEqual(
    plans.map((p) => p.level),
    ["Demonstration", "Guided"],
  );
  const original = await standard(deck);
  const result = await isolatedExport(deck, async () => original, plans, {
    validate: require("../lesson-deck-export").validateAlignedExport,
  });
  assert.equal(result.animated, true);
  const zip = new Zip(result.buffer);
  assert.equal(zip.file("ppt/slides/slide5.xml"), null);
  assert.match(zip.file("ppt/slides/slide3.xml").asText(), /Exchange one ten/);
  assert.equal(
    zip.file("ppt/slides/slide4.xml").asText(),
    new Zip(original).file("ppt/slides/slide4.xml").asText(),
  );
  const failed = await isolatedExport(deck, async () => original, plans, {
    validate() {
      throw Error("missing teaching text");
    },
  });
  assert.deepEqual(failed.buffer, original);
});
test("skip competing media, answers, and additional text that would be obscured", () => {
  for (const patch of [
    { reveal: ["157"] },
    { bullets: ["58 + 99", "Ask a partner"] },
    { example: "Read this first" },
    { bullets: ["58 + 99 = 157"] },
    { visual: { type: "steps", items: ["1", "2"] } },
  ]) {
    const d = fixture();
    Object.assign(d.slides[1], patch);
    assert.deepEqual(automaticPlans(d), []);
  }
  const d = fixture();
  d.images[1] = { relpath: "teacher.png" };
  assert.deepEqual(automaticPlans(d), []);
});
test("classic export recovery retains independent answers alongside a demonstration", async () => {
  const deck = fixture();
  deck.images.push(null);
  deck.slides.push({
    ...model,
    modelStage: "you_do_alone",
    title: "Your turn",
    bullets: ["32 + 41"],
    reveal: ["73"],
  });
  const recovered = await require("../generate").validatedDeck(
    deck,
    async (pptx) =>
      require("../animate-pptx").animateBuffer(
        await pptx.write({ outputType: "nodebuffer" }),
        "early",
      ),
  );
  const opts = automaticPlans(deck).map((p) => ({ ...p, page: 1, count: 3 }));
  const result = await isolatedExport(
    deck,
    async () => recovered.buffer,
    opts,
    { validate: require("../lesson-deck-export").validateAlignedExport },
  );
  const zip = new Zip(result.buffer);
  assert.match(zip.file("ppt/slides/slide3.xml").asText(), /73/);
  assert.deepEqual(
    zip.file("ppt/slides/slide3.xml").asText(),
    new Zip(recovered.buffer).file("ppt/slides/slide3.xml").asText(),
  );
});

test("Teach live gives the owner the saved-lesson sequence on a fresh deck without pilot export rights", () => {
  const { liveSteps, presentation } = require("../live-lesson");
  const deck = fixture();
  const original = structuredClone(deck);
  const handle = liveSteps(new Map([["d",deck]]), (copy, edits) => {
    if(edits.length) copy.slides[1].bullets=["35 + 77"];
  });
  function run(overrides={}) {
    let output;
    handle({params:{id:"d"},userId:"demo",user:{role:"teacher"},body:{},...overrides},
      {set(){},sendStatus(v){output=v;},json(v){output=v;}});
    return output;
  }
  const expected = presentation({deckSnapshots:[{deck}]}, s=>s)[0].options;
  assert.ok(expected.length);
  assert.deepEqual(run(),{options:expected});
  assert.notDeepEqual(run({body:{edits:[{index:1}]}}).options,expected);
  assert.deepEqual(deck,original);
  assert.equal(run({userId:"other"}),404);
  assert.equal(run({user:{role:"student"}}),403);
  assert.equal(run({user:{accessMode:"newsletter"}}),403);
  assert.equal(run({body:{edits:[{index:8}]}}),400);
  deck.slides[1].assessmentProtected=true;
  assert.equal(run(),404);
});
