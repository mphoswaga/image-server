const { test } = require("node:test");
const assert = require("node:assert/strict");
const {
  models,
  clean,
  clockMove,
  modelFor,
  shift,
  link,
} = require("../public/teaching-lab");
const { entries, starter, pack } = require("../teaching-starters");
const { validate, workbook } = require("../teaching-workbook");
const { DOMParser } = require("@xmldom/xmldom");
const Zip = require("pizzip");
const Excel = require("exceljs");
const xy = (d, r) => [
  400 + r * Math.sin((d * Math.PI) / 180),
  237 - r * Math.cos((d * Math.PI) / 180),
];
test("clock handles are reversible at twelve, at midnight and when the hands overlap", () => {
  for (let t = 0; t < 720; t++) {
    const current = shift([12, 0], t);
    for (const step of [-1, 1, -15, 15]) {
      assert.deepEqual(
        clockMove(current, "minute", ...xy((t + step) * 6, 146)),
        shift(current, step),
      );
    }
    if (t % 5 === 0)
      assert.deepEqual(clockMove([9, 21], "hour", ...xy(t * 0.5, 99)), current);
    assert.deepEqual(clockMove(current, "hour", 400, 237), current);
  }
});
test("practice controls cover all presentations, with no arbitrary slide text in public links", () => {
  const supported = entries
    .map((e) => modelFor(starter(e.index)))
    .filter(Boolean);
  assert.ok(supported.length >= 80);
  for (const item of supported)
    assert.ok(validate({ id: item.id, values: item.v }));
  assert.deepEqual(modelFor({ kind: "Clock", steps: ["11:55"] }).v, [11, 55]);
  assert.deepEqual(
    modelFor({ kind: "Equal groups", steps: ["24 ÷ 4"] }).v,
    [4, 6, 1],
  );
  assert.deepEqual(
    modelFor({ kind: "Fraction bars", steps: ["2/8 + 3/8"] }).v,
    [8, 2, 3],
  );
  assert.equal(modelFor({ kind: "Clock", steps: ["22:61"] }).exact, false);
  assert.equal(modelFor({ kind: "__proto__", task: "Confidential" }), null);
  assert.equal(link("unknown", []), null);
  assert.equal(
    link("clock", ["<script>", 45]),
    "https://lesson.educscope.com/interactive.html#clock/3,45",
  );
});
test("all boards render valid bounded SVG, and each challenge can be solved", () => {
  const answers = {
    sentence: [0, 0, 0],
    algorithm: [0, 3],
    ipo: [0, 2],
    network: [10, 1],
    map: [-2, 3],
    day: [6],
    seasons: [3, 1],
    plates: [1, 8],
    river: [2],
    body: [2],
    food: [2],
    growth: [7, 1, 0],
    transform: [2, 3, 2],
    compound: [0, 0],
    clock: [4, 0],
    fractions: [8, 1, 2],
    arrays: [3, 6, 0],
    coordinates: [-3, 5],
    angle: [90],
    place: [4, 0, 6, 2],
    line: [-3, 4],
    bars: [2, 4, 6, 8],
    circuit: [1, 1, 0],
    magnet: [25, 1, 0],
    particles: [-5],
    reflection: [30],
    orbit: [365, 1],
    water: [0],
    sound: [4, 4],
    plant: [3],
    cell: [0, 0],
    binary: [19],
    loop: [2, 3, 4, 4],
    condition: [12, 12],
    sheet: [8, 3, 2],
    devices: [2],
    words: [3],
    timeline: [1961],
    money: [0, 2, 0, 2],
    ruler: [3, 11],
    area: [6, 4],
    percent: [75],
    columns: [40, 60, 0, 4],
    probability: [4, 1],
  };
  for (const m of models.values()) {
    const initial = clean(m),
      goal = m.challenge(initial);
    assert.ok(goal.test(clean(m, answers[m.id])), m.id);
    for (const v of [
      initial,
      ...["min", "max"].map((k) =>
        clean(
          m,
          m.fields.map((f) => f[k]),
        ),
      ),
    ]) {
      const markup = m.draw(v, true);
      assert.doesNotMatch(
        markup,
        /NaN|undefined|Infinity|<script|onload=/i,
        m.id,
      );
      const parsed = new DOMParser().parseFromString(
        '<svg xmlns="http://www.w3.org/2000/svg">' + markup + "</svg>",
        "application/xml",
      );
      assert.ok(parsed.documentElement.childNodes.length > 1);
      for (const key of new Set(
        [...markup.matchAll(/data-move="([^"]+)"/g)].map((x) => x[1]),
      )) {
        for (const x of [-500, 1200]) {
          const next = m.move(v, key, x, x, { x: 50, y: 60, v });
          assert.deepEqual(clean(m, next), next, m.id + " " + key);
        }
      }
      assert.deepEqual(clean(m, m.advance(v)), m.advance(v), m.id);
    }
  }
});
test("worksheet API rejects untrusted inputs and conflicting controls", () => {
  for (const data of [
    { id: "__proto__", values: [] },
    { id: "clock", values: [12, "=WEBSERVICE()"] },
    { id: "ruler", values: [12, 10] },
    { id: "fractions", values: [2, 2, 1] },
    { id: "clock", values: [12, 0, 3] },
    { id: "loop", values: [0, 2, 1, 4] },
    null,
  ])
    assert.equal(validate(data), null);
});
test("every teaching workbook round-trips with current controls, a formula and a dynamic board link", async () => {
  for (const m of models.values()) {
    const values = clean(
      m,
      m.fields.map((f) => f.max),
    );
    const data = await workbook({ id: m.id, values });
    const wb = new Excel.Workbook();
    await wb.xlsx.load(data);
    const sheet = wb.getWorksheet("Explore");
    assert.match(sheet.getCell("B12").formula, /^IF\(\$C\$38,/);
    const launch = sheet.getCell("B29").formula;
    assert.ok(
      launch.startsWith(
        'IF($C$38,HYPERLINK("https://lesson.educscope.com/interactive.html#' +
          m.id +
          "/",
      ),
    );
    assert.deepEqual(
      launch.match(/\$C\$3[4-7]/g),
      m.fields.map((_, i) => "$C$" + (34 + i)),
    );
    m.fields.forEach((f, i) => {
      const input = sheet.getCell("C" + (6 + i));
      assert.equal(
        input.value,
        f.options ? f.options[values[i] - f.min] : values[i],
      );
      assert.ok(input.dataValidation, m.id);
    });
    assert.doesNotMatch(
      new Zip(data).file("xl/worksheets/sheet1.xml").asText(),
      /#REF!|#DIV\/0!|#NAME\?|#VALUE!/,
    );
  }
});
test("interactive links survive standalone, native and staged output, without altering other slides", async () => {
  const idx = entries.find((e) => e.title === "Telling the time").index;
  const one = new Zip(await pack([idx]));
  assert.match(
    one.file("ppt/slides/_rels/slide1.xml.rels").asText(),
    /interactive.html#clock\/3,45/,
  );
  const deck = {
    ownerId: "t",
    grade: "Grade 2",
    subject: "Mathematics",
    images: [null, null],
    slides: [
      { type: "title", title: "Maths" },
      {
        type: "content",
        modelStage: "i_do",
        alignment: { kind: "model" },
        title: "Column addition",
        bullets: ["58 + 99"],
      },
    ],
  };
  const standard = await require("../generate")
    .rebuildDeck(deck)
    .write({ outputType: "nodebuffer" });
  const plan = {
    ...require("../teaching-layout").automaticPlans(deck)[0],
    page: 1,
    count: 2,
  };
  for (const pages of [false, true]) {
    const r = await require("../smart-export").isolatedExport(
      deck,
      async () => standard,
      [plan],
      { pages, liveLinks: true },
    );
    const zip = new Zip(r.buffer);
    assert.ok(r.animated || r.staged);
    const active = zip
      .file(/^ppt\/slides\/_rels\/slide\d+\.xml.rels$/)
      .filter((e) => e.asText().includes("interactive.html#columns/58,99,0,0"));
    assert.equal(active.length, pages ? plan.frames.length : 1);
    for (const e of active) {
      const file = e.name.replace("_rels/", "").replace(".rels", "");
      assert.match(
        zip.file(file).asText(),
        /<a:hlinkClick r:id="rIdLessonScopeBoard"/,
      );
    }
    assert.doesNotMatch(
      zip.file("ppt/slides/slide1.xml").asText(),
      /hlinkClick/,
    );
  }
});
test("only the signed-in pilot can create a Sheet, using bounded input and a server-selected file", async (t) => {
  const express = require("express"),
    app = express(),
    old = process.env.SMART_MATHS_OWNER_ID;
  process.env.SMART_MATHS_OWNER_ID = "teacher";
  app.use(express.json());
  let connected = false,
    uploads = [];
  require("../teaching-classroom").register(
    app,
    (req, res, next) => {
      if (!req.headers.authorization) return res.sendStatus(401);
      req.userId = req.headers.authorization;
      req.user = { role: "admin" };
      next();
    },
    {
      googleDrive: {
        configured: () => true,
        connected: (id) => connected && id === "teacher",
        uploadWorkbook: async (id, file) => {
          uploads.push({ id, file });
          return { id: "sheet123", extra: "must stay private" };
        },
        XLSX_MIME:
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      },
    },
  );
  const server = app.listen(0, "127.0.0.1");
  t.after(() => {
    server.close();
    if (old === undefined) delete process.env.SMART_MATHS_OWNER_ID;
    else process.env.SMART_MATHS_OWNER_ID = old;
  });
  await require("node:events").once(server, "listening");
  const body = { id: "clock", values: [4, 55] };
  const post = (id, data = body, endpoint = "sheets") =>
    fetch(
      "http://127.0.0.1:" +
        server.address().port +
        "/api/teaching-class/" +
        endpoint,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", authorization: id },
        body: JSON.stringify(data),
      },
    );
  assert.equal((await post("")).status, 401);
  assert.equal((await post("other")).status, 404);
  assert.equal((await post("teacher")).status, 409);
  connected = true;
  assert.equal(
    (await post("teacher", { ...body, values: [4, 60] })).status,
    400,
  );
  assert.equal(uploads.length, 0);
  assert.deepEqual(await (await post("teacher")).json(), { id: "sheet123" });
  assert.equal(uploads.length, 1);
  assert.equal(uploads[0].id, "teacher");
  const book = new Excel.Workbook();
  await book.xlsx.load(uploads[0].file.buffer);
  assert.equal(book.getWorksheet("Explore").getCell("C7").value, 55);
  const workbookResponse = await post("teacher", body, "workbook");
  assert.match(workbookResponse.headers.get("content-type"), /spreadsheetml/);
  await workbookResponse.arrayBuffer();
  assert.equal(uploads.length, 1);
});
