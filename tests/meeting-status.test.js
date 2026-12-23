const test = require("node:test"),
  assert = require("node:assert/strict");
const status = require("../meeting-status");
test("meeting status isolates roster, drafts and absence", () => {
  const group = { id: "g", students: [{ id: "a", name: "Example" }] };
  const roster = {
    normalizeStudentId: (s) => s.toLowerCase(),
    getRoster: (t) => (t === "t" ? group : null),
  };
  const records = [
    "absent",
    "submitted",
    "draftWork",
    "none",
    "other",
    "draft",
  ].map((id) => ({
    id,
    teacherId: "t",
    rosterId: id === "other" ? "x" : "g",
    status: id === "draft" ? "draft" : "published",
  }));
  const assignments = {
    listTeacherAssignments: () => records,
    getAssignment: (id) => records.find((a) => a.id === id),
    isAbsent: (a) => a.id === "absent",
    getSubmission: (id) => (id === "submitted" ? { secret: 1 } : null),
    getDraft: (id) => (id === "draftWork" ? { secret: 2 } : null),
  };
  const read = (t, s) => status({ roster, assignments }, t, "g", s);
  assert.equal(read("x", "a"), null);
  assert.equal(read("t", "b"), null);
  assert.deepEqual(
    read("t", "A").work.map((a) => a.status),
    ["Absent", "Submitted", "In progress", "Not submitted"],
  );
  assert.ok(!JSON.stringify(read("t", "a")).includes("secret"));
  group.students.push({ id: "A" });
  assert.equal(read("t", "a"), null);
});
