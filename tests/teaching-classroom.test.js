const test = require("node:test"),
  assert = require("node:assert/strict");
const { polls, evidence, register } = require("../teaching-classroom");
const { coach, explore } = require("../teaching-coach");
const { entries, starter } = require("../teaching-starters");
const services = {
  assignments: require("../assignments"),
  gradebook: require("../gradebook"),
  roster: require("../roster"),
};
test("class checks cover 15 subjects, distinguish confidence from evidence, and preserve model frames", () => {
  const subjects = new Set();
  let quizCount = 0;
  for (const e of entries) {
    const p = starter(e.index),
      old = JSON.stringify(p.frames),
      g = coach(p, e.subject, "Grade 2");
    assert.equal(JSON.stringify(p.frames), old);
    assert.ok(
      [
        g.model,
        g.watch,
        g.question,
        g.support,
        g.core,
        g.extend,
        g.quiz.question,
        g.quiz.why,
      ].every(Boolean),
      e.title,
    );
    assert.notEqual(g.model, coach(p, e.subject, "Grade 11").model);
    assert.equal(new Set(g.quiz.choices).size, 3);
    if (g.quiz.key !== null) {
      assert.ok([0, 1, 2].includes(g.quiz.key));
      subjects.add(e.subject);
      quizCount++;
    } else assert.match(g.quiz.why, /self-reported/);
  }
  assert.equal(subjects.size, 15);
  assert.ok(quizCount >= 125);
});
test("simulation rebuilds from allowed inputs only", () => {
  for (const [kind, value] of [
    ["Clock", "5:20"],
    ["Coordinates", "(2, 8)"],
    ["Place value", "506"],
  ]) {
    const f = explore(kind, value);
    assert.ok(f.length > 2);
    assert.ok(f.flatMap((f) => f.objects).some((o) => o.text === value));
  }
  for (const [k, v] of [
    ["Clock", "14:61"],
    ["Place value", "-12"],
    ["Coordinates", "(11, 2)"],
    ["Word building", "cat"],
    ["__proto__", "3"],
  ])
    assert.equal(explore(k, v), null);
});
test("poll responses are ephemeral, idempotent and owner controlled", () => {
  let time = 0;
  const r = polls(() => time),
    { code } = r.start("one"),
    token = "a".repeat(32);
  assert.match(code, /^\d{8}$/);
  assert.equal(r.vote(code, token, 3), false);
  assert.equal(r.vote(code, "short", 0), false);
  assert.equal(r.vote(code, token, 0), true);
  assert.equal(r.vote(code, token, 0), true);
  assert.equal(r.vote(code, token, 2), false);
  assert.equal(r.read("other", code, true), null);
  assert.deepEqual(r.read("one", code), { counts: [1, 0, 0] });
  assert.deepEqual(r.read("one", code, true), { counts: [1, 0, 0] });
  assert.equal(r.vote(code, token, 0), false);
  const a = r.start("one"),
    b = r.start("one");
  assert.equal(r.read("one", a.code), null);
  time = 300000;
  assert.equal(r.read("one", b.code), null);
});
test("evidence excludes absent, ambiguous, incomplete, non-roster and unsnapshotted results", () => {
  const students = "ABCDEFGH".split("").map((id) => ({ id, name: "private" }));
  const record = {
    type: "assessment",
    teacherMarked: true,
    teacherScopeSyncedQuestionIds: ["q"],
    rosterSnapshot: students.slice(0, 7),
    objectives: [{ id: "o", text: "Use a loop" }],
    attendance: { D: { status: "absent" } },
    content: {
      questions: [
        {
          id: "q",
          kind: "short",
          marks: 2,
          objectiveIds: ["o", "o"],
          question: "private question",
        },
      ],
    },
  };
  const subs = "ABCDEFFHI".split("").map((studentId) => ({
    studentId,
    name: "private",
    grades: {
      q: {
        marksAwarded: studentId === "A" ? 0 : 2,
        source: studentId === "E" ? "pending" : "teacher",
      },
    },
  }));
  assert.deepEqual(evidence(record, students, subs, services), [
    { objective: "Use a loop", learners: 3, tasks: 1, synced: 1, percent: 67 },
  ]);
  assert.deepEqual(evidence(record, students, subs.slice(1), services), []);
  assert.deepEqual(
    evidence(record, [...students, students[0]], subs, services),
    [],
  );
  assert.deepEqual(
    evidence(
      { ...record, rosterSnapshot: [...record.rosterSnapshot, students[1]] },
      students,
      subs,
      services,
    ),
    [],
  );
});
test("planning rejects another teacher and malformed assessment references", (t) => {
  const owner = process.env.SMART_MATHS_OWNER_ID;
  t.after(() => {
    if (owner === undefined) delete process.env.SMART_MATHS_OWNER_ID;
    else process.env.SMART_MATHS_OWNER_ID = owner;
  });
  process.env.SMART_MATHS_OWNER_ID = "owner";
  let handler,
    reads = 0;
  register(
    {
      post() {},
      get(path, ...fn) {
        if (path.endsWith("/:id")) handler = fn;
      },
    },
    () => {},
    {
      ...services,
      assignments: {
        getAssignment(id) {
          reads++;
          return { id, teacherId: "different", type: "assessment" };
        },
      },
    },
  );
  const res = {
    set() {},
    sendStatus(n) {
      this.code = n;
    },
  };
  const req = {
    userId: "owner",
    user: { role: "teacher" },
    params: { id: "deadbeef" },
  };
  handler[1](req, res, () => assert.fail());
  assert.equal(res.code, 404);
  handler[2](req, res);
  assert.equal(res.code, 404);
  req.params.id = "../file";
  handler[2](req, res);
  assert.equal(reads, 1);
});
test("all ICT models have checks and nearby topics use distinct reasoning", () => {
  const quiz = (title) => {
    const e = entries.find((e) => e.title === title);
    return coach(starter(e.index), e.subject, "Grade 2").quiz;
  };
  for (const e of entries.filter((e) => e.subject === "ICT"))
    assert.notEqual(quiz(e.title).key, null, e.title);
  for (const [name, right] of [
    ["Output devices", "Speakers"],
    ["Quarter to", "5:45"],
    ["Nouns", "Dog"],
    ["Adjectives", "Small"],
    ["Filtering", "They are temporarily hidden"],
  ]) {
    const q = quiz(name);
    assert.equal(q.choices[q.key], right);
  }
});
test("device voting works over HTTP without a teacher login and does not disclose the tally", async (t) => {
  const app = require("express")(),
    old = process.env.SMART_MATHS_OWNER_ID;
  process.env.SMART_MATHS_OWNER_ID = "teacher";
  app.use(require("express").json());
  register(
    app,
    (req, res, next) => {
      if (!req.headers.authorization) return res.sendStatus(401);
      req.userId = "teacher";
      req.user = { role: "admin" };
      next();
    },
    services,
  );
  const server = app.listen(0, "127.0.0.1");
  t.after(() => {
    server.close();
    if (old === undefined) delete process.env.SMART_MATHS_OWNER_ID;
    else process.env.SMART_MATHS_OWNER_ID = old;
  });
  await require("node:events").once(server, "listening");
  const post = (path, body, auth = false) =>
    fetch(
      "http://127.0.0.1:" +
        server.address().port +
        "/api/teaching-class/" +
        path,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(auth ? { authorization: "mock" } : {}),
        },
        body: JSON.stringify(body),
      },
    );
  assert.equal((await post("open", {})).status, 401);
  const room = await (await post("open", {}, true)).json();
  const vote = { ...room, token: "9".repeat(32), choice: 1 };
  assert.equal((await post("vote", vote)).status, 204);
  assert.equal((await post("count", room)).status, 401);
  assert.deepEqual(await (await post("close", room, true)).json(), {
    counts: [0, 1, 0],
  });
  assert.equal((await post("vote", vote)).status, 400);
});
