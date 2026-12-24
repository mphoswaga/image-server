const { test } = require("node:test");
const assert = require("node:assert/strict");
const { presentation, register, canPresent } = require("../live-lesson");
const deck = (title, extra = {}) => ({
  deckId: title,
  deck: {
    subject: "Maths",
    slides: [
      {
        title,
        type: "content",
        bullets: ["Read the clock"],
        speakerNotes: "PRIVATE",
        differentiation: "PRIVATE",
      },
    ],
    images: [],
    ...extra,
  },
});
test("Teach live presents the active saved deck first and leaves the editor alone", () => {
  const record = {
    activeDeckId: "B",
    deckSnapshots: [deck("A"), deck("B")],
    context: { notes: "PRIVATE" },
    plan: { sections: [{ content: "PRIVATE" }] },
  };
  const copy = structuredClone(record);
  const data = presentation(record, (s) => s);
  assert.deepEqual(
    data.map((d) => d.slides[0].title),
    ["B", "A"],
  );
  assert.doesNotMatch(JSON.stringify(data), /PRIVATE/);
  assert.deepEqual(record, copy);
});
test("Plan-only lessons project outcomes and criteria without teacher instructions", () => {
  const plan = {
    learningOutcome: "Read the time",
    sections: [{ heading: "Private", content: "Private" }],
    successCriteria: ["Read minutes"],
  };
  const r = {
    topic: "Time",
    plan,
    newsletter: "Private",
    context: { teacherNote: "Private" },
  };
  assert.deepEqual(presentation(r), [
    {
      subject: undefined,
      plan: {
        topic: "Time",
        learningOutcome: "Read the time",
        successCriteria: ["Read minutes"],
      },
    },
  ]);
  assert.equal(canPresent({ ...r, context: { lessonPurpose: "test" } }), false);
});
test("Protected work, tests and projects never enter the class viewer", () => {
  for (const item of [
    null,
    deck("a", { lessonPurpose: "project" }),
    deck("a", { assessmentDraft: {} }),
    deck("a", { lessonPurpose: "test" }),
    deck("a", { slides: [{ assessmentProtected: true }] }),
    deck("a", { slides: [{ assessmentPhaseType: "assess" }] }),
  ]) {
    const record = { deckSnapshots: [item], plan: { topic: "Private" } };
    assert.equal(canPresent(record), false);
    assert.deepEqual(presentation(record), []);
  }
});
test("Saved live route is authenticated, read-only and teacher scoped", () => {
  let route,
    reads = 0;
  const auth = () => {};
  register(
    {
      get: (path, middleware, handler) => {
        assert.equal(middleware, auth);
        route = handler;
      },
    },
    auth,
    {
      get: (owner, id) => {
        reads++;
        assert.equal(id, "lesson");
        return owner === "owner" ? { plan: { topic: "Time" } } : null;
      },
    },
    (s) => s,
  );
  function request(userId, role) {
    const res = {
      set: (name, v) => assert.match(v, /no-store/),
      sendStatus: (n) => n,
      json: (d) => d,
    };
    return route({ params: { id: "lesson" }, userId, user: { role } }, res);
  }
  assert.equal(request("student", "student"), 403);
  assert.equal(reads, 0);
  assert.equal(request("another", "teacher"), 404);
  assert.equal(request("owner", "teacher").decks[0].plan.topic, "Time");
});
test("Offline Teach live embeds the real presenter and all six demonstrations", () => {
  const html = require("../scripts/build-teach-live.cjs").offline();
  const script = html.split("<script>")[1].split("</script>")[0];
  new (require("node:vm").Script)(script);
  const data = JSON.parse(
    script.match(/window\.launchTeachLive\(\(\)=>\[(.*)\]\);/)[1],
  );
  assert.equal(data.slides.length, 6);
  assert.equal(
    data.options.reduce((n, p) => n + p.frames.length, 0),
    27,
  );
  assert.doesNotMatch(html, /<script[^>]*\ssrc=/);
});
