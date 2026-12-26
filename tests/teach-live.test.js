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

test("Saved class slides include safe task metadata without private answers", () => {
  const record = {
    deckSnapshots: [
      deck("Sequence", {
        slides: [
          {
            title: "Find the mistake",
            type: "content",
            pictureMode: "hide",
            modelStage: "teach",
            learnerTask: {
              required: true,
              answer: "PRIVATE",
              rubric: "PRIVATE",
            },
            speakerNotes: "PRIVATE",
          },
        ],
      }),
    ],
  };
  const [view] = presentation(record, (s) => s);
  assert.deepEqual(view.slides[0].learnerTask, { required: true });
  assert.equal(view.slides[0].pictureMode, "hide");
  assert.doesNotMatch(JSON.stringify(view), /PRIVATE/);
});

test("Portable lessons offer valid three-choice checks, without network or pilot activation", () => {
  const html = require("../scripts/build-teach-live.cjs").offline();
  const data = JSON.parse(
    html.match(/window\.launchTeachLive\(\(\)=>\[(.*)\]\);/)[1],
  );
  for (const p of data.options) {
    const quiz = p.coach.quiz;
    assert.equal(new Set(quiz.choices).size, 3);
    assert.ok(quiz.choices[quiz.key]);
    assert.ok(quiz.why);
  }
  assert.match(html, /window.lessonLiveTools/);
  assert.doesNotMatch(html, /pilot:\s*true/);
});

test("A saved clock lesson pairs its demonstration with a separate practice question", () => {
  const lesson = {
    deckSnapshots: [
      deck("Telling the time", {
        presetId: "primary-ocean",
        grade: "Grade 3",
        subject: "Mathematics",
        images: [null],
        slides: [
          {
            type: "content",
            modelStage: "teach",
            title: "Telling the time",
            example: "3:45",
            bullets: [],
            speakerNotes: "PRIVATE",
          },
        ],
      }),
    ],
  };
  const copy = structuredClone(lesson);
  const [view] = presentation(lesson, (s) => s);
  const [p] = view.options;
  assert.equal(p.kind, "Clock");
  assert.ok(p.frames.length > 1);
  assert.equal(p.coach.quiz.choices[p.coach.quiz.key], "45 minutes");
  assert.doesNotMatch(JSON.stringify(view), /PRIVATE/);
  assert.deepEqual(lesson, copy);
});

test("A full set of classroom checks stays isolated by teacher at room and vote limits", () => {
  const { polls } = require("../teaching-classroom");
  let now = 1;
  const rooms = polls(() => now);
  const codes = Array.from(
    { length: 100 },
    (_, i) => rooms.start("teacher" + i).code,
  );
  assert.equal(new Set(codes).size, 100);
  assert.equal(rooms.start("extra"), null);
  for (const [i, code] of codes.entries()) {
    for (let vote = 0; vote < 100; vote++) {
      const key = String(vote).padStart(32, "0");
      assert.equal(rooms.vote(code, key, i % 3), true);
      assert.equal(rooms.vote(code, key, i % 3), true);
      assert.equal(rooms.vote(code, key, (i + 1) % 3), false);
    }
    assert.equal(rooms.vote(code, "a".repeat(32), 0), false);
    assert.equal(rooms.read("extra", code), null);
    assert.deepEqual(
      rooms.read("teacher" + i, code).counts,
      [0, 1, 2].map((k) => (k === i % 3 ? 100 : 0)),
    );
  }
  now += 300000;
  assert.equal(rooms.read("teacher0", codes[0]), null);
  assert.ok(rooms.start("extra"));
});

test("Offline snapshot is scoped to the owner and excludes protected or linked records", () => {
  const routes = {};
  const auth = () => {};
  const record = {
    id: "lesson",
    title: "Time",
    subject: "Maths",
    updatedAt: "2026-12-01",
    context: { lessonPurpose: "lesson", internal: "secret" },
    plan: {
      sections: [{ heading: "Activities", content: "Read the clock." }],
      assessmentDraft: null,
    },
    assignmentIds: ["private-assignment"],
    packs: { private: "secret" },
  };
  register(
    {
      get: (url, middleware, handler) => {
        assert.equal(middleware, auth);
        routes[url] = handler;
      },
    },
    auth,
    { get: (owner) => (owner === "owner" ? record : null) },
    (s) => s,
  );
  function call(userId, role) {
    let status = 200,
      body;
    const response = {
      set: (name, value) => {
        assert.equal(name, "Cache-Control");
        assert.equal(value, "private, no-store");
      },
      sendStatus: (n) => {
        status = n;
      },
      status: (n) => {
        status = n;
        return response;
      },
      json: (d) => {
        body = d;
      },
    };
    routes["/api/lesson-workspaces/:id/offline"](
      { userId, user: { role }, params: { id: "lesson" } },
      response,
    );
    return { status, body };
  }
  assert.equal(call("other", "teacher").status, 404);
  assert.equal(call("owner", "student").status, 403);
  const { status, body } = call("owner", "teacher");
  assert.equal(status, 200);
  assert.deepEqual(body.plans, [
    { sections: [{ heading: "Activities", content: "Read the clock." }] },
  ]);
  assert.equal(body.assignmentIds, undefined);
  assert.equal(body.context, undefined);
  assert.equal(body.packs, undefined);
  record.context.lessonPurpose = "assessment";
  assert.equal(call("owner", "teacher").status, 403);
});

test("normal generated modelling data selects exact Live diagrams without changing exports", () => {
  const { automaticPlans } = require("../teaching-layout");
  const coordinate = (pair) => ({
    type: "content", modelStage: "i_do", title: "Plot a point on a grid",
    alignment: {kind:"model"}, visual:{type:"diagram",items:[pair]},
    bullets:[], worked:{task:"",steps:[]}, reveal:[]
  });
  const line = { ...coordinate("(4, 2)"), title:"Equal jumps on a number line",
    visual:{type:"numberline",items:["0","20","5"]} };
  const water = { ...coordinate("(4, 2)"), title:"The water cycle", visual:{type:"diagram",
    items:["Evaporation","Condensation","Precipitation","Collection"]} };
  const values = p => p.frames.slice(1).map(f=>f.objects.map(o=>o.text).filter(Boolean));
  const args = {subject:"Maths",grade:"Grade 3",presetId:"primary-discovery",
    slides:[coordinate("(4, 2)"),coordinate("(2, 4)"),line],images:[]};
  const live = automaticPlans(args,{live:true});
  assert.deepEqual(live.map(p=>p.kind),["Coordinates","Coordinates","Number line jumps"]);
  assert.deepEqual(values(live[0]),[["x = 4"],["y = 2"]]);
  assert.deepEqual(values(live[1]),[["x = 2"],["y = 4"]]);
  assert.deepEqual(values(live[2]).map(f=>f.at(-1)),["5","10","15","20"]);
  assert.deepEqual(automaticPlans(args),[]);
  const science = automaticPlans({...args,subject:"Science",slides:[water]},{live:true});
  assert.deepEqual(values(science[0]).flat(),water.visual.items);
  for (const unsafe of [
    {...coordinate("(4, 2)"), learnerTask:{required:true}},
    {...coordinate("(4, 2)"), modelStage:"we_do"},
    {...coordinate("(4, 2)"), assessmentProtected:true},
    {...coordinate("(4, 2)"), reveal:["Do not replace this answer"]},
    {...coordinate("(4, 2)"), visual:{type:"diagram",items:["(4, 2)","(2, 4)"]}},
    {...line,visual:{type:"numberline",items:["0","20","3"]}},
  ]) assert.equal(automaticPlans({...args,slides:[unsafe]},{live:true}).length,0);
});
