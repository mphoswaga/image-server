const { randomInt } = require("node:crypto");
const { enabled } = require("./smart-routes");
const { explore } = require("./teaching-coach");
const { createRateLimiter } = require("./security");

// One transient poll per teacher. The question and answer key stay on the board.
// Do not attach a student identity, IP, grade or free text to a vote.
function polls(now = Date.now) {
  const sessions = new Map();
  function expire() {
    for (const [code, p] of sessions)
      if (p.until <= now()) sessions.delete(code);
  }
  function start(owner) {
    expire();
    if (sessions.size >= 100) return null;
    for (const [code, p] of sessions)
      if (p.owner === owner) sessions.delete(code);
    let code;
    do {
      code = String(randomInt(10000000, 100000000));
    } while (sessions.has(code));
    sessions.set(code, { owner, until: now() + 5 * 60000, votes: new Map() });
    return { code };
  }
  function vote(code, token, choice) {
    expire();
    const p = sessions.get(code);
    if (
      !p ||
      typeof token !== "string" ||
      !/^\w{32}$/.test(token) ||
      ![0, 1, 2].includes(choice)
    )
      return false;
    if (p.votes.has(token)) return p.votes.get(token) === choice;
    if (p.votes.size >= 100) return false;
    p.votes.set(token, choice);
    return true;
  }
  function read(owner, code, close = false) {
    expire();
    const p = sessions.get(code);
    if (!p || p.owner !== owner) return null;
    const counts = [0, 0, 0];
    for (const i of p.votes.values()) counts[i]++;
    if (close) sessions.delete(code);
    return { counts };
  }
  return { start, vote, read, expire };
}
function evidence(
  record,
  students,
  submissions,
  { assignments, gradebook, roster },
) {
  function unique(rows) {
    const seen = new Set(),
      valid = new Set();
    for (const s of rows) {
      const id = roster.normalizeStudentId(s.id);
      if (!id) continue;
      if (seen.has(id)) valid.delete(id);
      else {
        seen.add(id);
        valid.add(id);
      }
    }
    return valid;
  }
  const ids = unique(students),
    snapshot = unique(record.rosterSnapshot || []);
  const byId = new Map();
  for (const sub of submissions) {
    const id = roster.normalizeStudentId(sub.studentId);
    if (!ids.has(id) || !snapshot.has(id) || assignments.isAbsent(record, id))
      continue;
    byId.set(id, byId.has(id) ? null : sub);
  }
  const totals = new Map(),
    synced = new Set(record.teacherScopeSyncedQuestionIds || []);
  for (const sub of byId.values()) {
    if (!sub || !gradebook.teacherSubmissionResult(record, sub)) continue;
    for (const q of gradebook.questionEvidenceForSubmission(record, sub)) {
      if (!Number.isFinite(q.score) || !(q.total > 0)) continue;
      for (const id of new Set(q.objectiveIds)) {
        const entry = totals.get(id) || {
          items: new Set(),
          learners: new Set(),
          earned: 0,
          possible: 0,
        };
        entry.items.add(q.itemId);
        entry.learners.add(sub.studentId);
        entry.earned += q.score;
        entry.possible += q.total;
        totals.set(id, entry);
      }
    }
  }
  return (record.objectives || [])
    .flatMap(({ id, text }) => {
      const row = totals.get(id);
      if (!row || row.learners.size < 3) return [];
      return [
        {
          objective: text,
          learners: row.learners.size,
          tasks: row.items.size,
          synced: [...row.items].filter((x) => synced.has(x)).length,
          percent: Math.round((100 * row.earned) / row.possible),
        },
      ];
    })
    .sort((a, b) => a.percent - b.percent);
}
function register(app, auth, services) {
  const { assignments, gradebook, roster } = services,
    rooms = polls();
  setInterval(rooms.expire, 60000).unref();
  const pilot = (req, res, next) => {
    res.set("Cache-Control", "private, no-store");
    if (!req.userId || !enabled(req)) return res.sendStatus(404);
    next();
  };
  const limit = createRateLimiter({
    name: "classroom-votes",
    windowMs: 60000,
    max: 420,
  });
  const base = "/api/teaching-class";
  const exportLimit = createRateLimiter({
    name: "classroom-workbook",
    windowMs: 60000,
    max: 16,
  });
  for (const action of ["sheets", "workbook"]) {
    app.post(
      base + "/" + action,
      auth,
      pilot,
      exportLimit,
      async (req, res) => {
        const drive = services.googleDrive || require("./google-drive");
        const { workbook, validate } = require("./teaching-workbook");
        const input = validate(req.body);
        if (!input)
          return res.status(400).json({ error: "Check the model settings." });
        const filename = "LessonScope - " + input.model.name + ".xlsx";
        try {
          if (action === "sheets") {
            if (!drive.configured()) return res.sendStatus(503);
            if (!drive.connected(req.userId))
              return res.status(409).json({ needsConnection: true });
          }
          const buffer = await workbook(req.body);
          if (action === "sheets") {
            const { id } = await drive.uploadWorkbook(req.userId, {
              filename,
              buffer,
            });
            return res.json({ id });
          }
          res.attachment(filename).type(drive.XLSX_MIME).send(buffer);
        } catch {
          res
            .status(502)
            .json({ error: "Could not confirm the spreadsheet export." });
        }
      },
    );
  }
  app.post(base + "/vote", limit, (req, res) => {
    const { code, token, choice } = req.body || {};
    res.set("Cache-Control", "no-store");
    if (!rooms.vote(code, token, choice)) return res.sendStatus(400);
    res.sendStatus(204);
  });
  app.post(base + "/open", auth, pilot, (req, res) => {
    const r = rooms.start(req.userId);
    if (!r) return res.sendStatus(429);
    res.json(r);
  });
  for (const action of ["count", "close"])
    app.post(base + "/" + action, auth, pilot, (req, res) => {
      const r = rooms.read(req.userId, req.body?.code, action === "close");
      if (!r) return res.sendStatus(404);
      res.json(r);
    });
  app.post(base + "/explore", auth, pilot, (req, res) => {
    const { kind, value } = req.body || {};
    const frames = explore(kind, value);
    if (!frames) return res.sendStatus(400);
    res.json({ frames });
  });
  app.get(base + "/history", auth, pilot, (req, res) => {
    const rosters = new Map(
      roster.listRosters(req.userId).map((r) => [r.id, r.name]),
    );
    res.json(
      assignments
        .listTeacherAssignments(req.userId)
        .filter(
          (r) =>
            r.type === "assessment" &&
            r.teacherMarked &&
            rosters.has(r.rosterId),
        )
        .map((r) => ({
          id: r.id,
          title: r.title,
          subject: r.subject,
          grade: r.grade,
          group: rosters.get(r.rosterId),
          date: r.createdAt?.slice(0, 10),
        })),
    );
  });
  app.get(base + "/history/:id", auth, pilot, (req, res) => {
    const id = req.params.id;
    if (!/^[0-9a-f]{8}$/i.test(id)) return res.sendStatus(404);
    const r = assignments.getAssignment(id);
    if (
      !r ||
      r.id !== id ||
      r.teacherId !== req.userId ||
      r.type !== "assessment" ||
      !gradebook.isAssessmentOnRecord(r) ||
      !r.rosterId
    )
      return res.sendStatus(404);
    const group = roster.getRoster(req.userId, r.rosterId);
    if (!group) return res.sendStatus(404);
    res.json(
      evidence(r, group.students, assignments.getSubmissions(id), services),
    );
  });
}
module.exports = { register, evidence, polls };
