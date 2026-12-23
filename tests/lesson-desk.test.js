const test = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const fs = require("node:fs");
const page = fs.readFileSync(require.resolve("../public/index.html"), "utf8");
const code = page.slice(
  page.indexOf("async function refreshTeachingDesk()"),
  page.indexOf("$('deskClass').onclick="),
);
function fixture(fetch) {
  const elements = { modeSelect: { offsetWidth: 300 } };
  const opened = [];
  const refresh = vm.runInNewContext(
    "let deskVersion=0;" + code + "\nrefreshTeachingDesk",
    {
      window: {},
      fetch,
      $: (id) => (elements[id] ??= {}),
      resumeLessonWorkspace: async (id, active) => {
        if (active()) opened.push(id);
      },
    },
  );
  return { elements, opened, refresh };
}
const reply = (body) => ({ ok: true, json: async () => body });
test("Resume uses the visible, unarchived lesson without a second library request", async () => {
  let reads = 0;
  const { elements, opened, refresh } = fixture(async (path) => {
    if (path === "/api/assignments")
      return reply({
        assignments: [
          {},
          { teacherMarked: true },
          { schoolSystemCaptured: true },
        ],
      });
    reads++;
    return reply({
      lessons: [
        { id: "old", topic: "Old", updatedAt: "2026-01-01" },
        {
          id: "archived",
          topic: "Archived",
          updatedAt: "2026-03-01",
          archived: true,
        },
        { id: "selected", topic: "My lesson", updatedAt: "2026-02-01" },
      ],
    });
  });
  await refresh();
  assert.equal(elements.todayCount.textContent, "1");
  assert.equal(elements.recentLesson.textContent, "My lesson");
  await elements.deskContinue.onclick();
  assert.deepEqual(opened, ["selected"]);
  assert.equal(reads, 1);
});
test("empty or unavailable libraries never offer a stale resume button", async () => {
  const { elements, refresh } = fixture(async () => ({ ok: false }));
  await refresh();
  assert.equal(elements.deskContinue.hidden, true);
  assert.equal(elements.deskContinue.onclick, null);
  assert.equal(elements.todayCount.textContent, "");
});
test("a late response cannot replace the current home page", async () => {
  let finish;
  const first = new Promise((resolve) => (finish = resolve));
  let count = 0;
  const { elements, refresh } = fixture(async (path) =>
    path.includes("assignments")
      ? reply({})
      : count++ === 0
        ? first
        : reply({ lessons: [] }),
  );
  const pending = refresh();
  await refresh();
  finish(reply({ lessons: [{ id: "past", topic: "Past" }] }));
  await pending;
  assert.equal(elements.deskContinue.hidden, true);
  assert.notEqual(elements.recentLesson.textContent, "Past");
});
