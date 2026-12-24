// Separate from personal lessons. Only the server-owned catalogue can be rendered.
const { enabled } = require("./smart-routes");
const { Worker } = require("node:worker_threads");
function register(app, requireAuth) {
  let rendering = false;
  app.get("/api/teaching-examples", requireAuth, async (req, res) => {
    res.set("Cache-Control", "private, no-store");
    if (!enabled(req))
      return res.status(404).json({ error: "Teaching examples unavailable." });
    const { entries, starter, source } = require("./teaching-starters");
    if (req.query.id === undefined) return res.json(entries);
    if (
      typeof req.query.id !== "string" ||
      !/^\d{1,3}$/.test(req.query.id) ||
      !entries[+req.query.id]
    )
      return res.status(400).json({ error: "Choose a topic." });
    const index = +req.query.id;
    if (req.query.format !== "pptx") {
      const plan = starter(index);
      plan.coach = require("./teaching-coach").coach(
        plan,
        entries[index].subject,
        typeof req.query.grade === "string" ? req.query.grade.slice(0, 30) : "",
      );
      return res.json({ plan, example: source(index) });
    }
    if (rendering)
      return res
        .status(429)
        .json({ error: "Another example is exporting. Try again shortly." });
    let timer, worker;
    rendering = true;
    try {
      worker = new Worker(__filename, {
        workerData: { index },
        resourceLimits: { maxOldGenerationSizeMb: 192 },
      });
      const file = await new Promise((resolve, reject) => {
        timer = setTimeout(() => reject(Error("Timeout")), 15000);
        worker.once("message", resolve);
        worker.once("error", reject);
        worker.once("exit", () => reject(Error("Closed")));
      });
      const filename = entries[index].title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-");
      res.set(
        "Content-Disposition",
        'attachment; filename="LessonScope-' + filename + '.pptx"',
      );
      return res
        .type(
          "application/vnd.openxmlformats-officedocument.presentationml.presentation",
        )
        .send(Buffer.from(file));
    } catch {
      return res
        .status(503)
        .json({ error: "Unable to prepare the example. Try again shortly." });
    } finally {
      clearTimeout(timer);
      if (worker) await worker.terminate().catch(() => {});
      rendering = false;
    }
  });
}
if (require.main === module) {
  const { workerData, parentPort } = require("node:worker_threads");
  require("./teaching-starters")
    .pack([workerData.index])
    .then((file) => parentPort.postMessage(file));
}
module.exports = { register };
