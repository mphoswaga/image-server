const { digest, isolatedExport } = require("./smart-export");
const { automaticPlans } = require("./teaching-layout");

function enabled(req) {
  return Boolean(
    process.env.SMART_MATHS_OWNER_ID &&
      req.user?.role === "admin" &&
      String(req.userId) === process.env.SMART_MATHS_OWNER_ID,
  );
}
function register(
  app,
  {
    requireAuth,
    decks,
    applyDeckEdits,
    deckPptxBuffer,
    deckFilename,
    standardDownload,
  },
) {
  app.post("/api/teaching-preview/:id", requireAuth, (req, res) =>
    handle(req, res, "preview"),
  );
  app.post(
    "/api/download/:id",
    requireAuth,
    (req, res, next) => {
      if (!req.body?.teaching) return next();
      return handle(req, res, "download");
    },
    standardDownload,
  );
  async function handle(req, res, action) {
    res.set("Cache-Control", "private, no-store");
    const { id } = req.params;
    const deck = decks.get(id);
    if (
      !enabled(req) ||
      !deck?.ownerId ||
      deck.ownerId !== req.userId ||
      !["preview", "download"].includes(action)
    )
      return res.status(404).json({ error: "Preview unavailable." });
    try {
      const { edits = [], approvedSlideCount } = req.body;
      const { revision, selection } = req.body.teaching || {};
      if (
        !Array.isArray(edits) ||
        edits.length > 100 ||
        edits.some(
          (e) =>
            !Number.isInteger(e?.index) ||
            e.index < 0 ||
            e.index >= deck.slides.length,
        )
      )
        return res
          .status(400)
          .json({ error: "Please reopen the slide editor." });
      const snapshot = structuredClone(deck);
      applyDeckEdits(snapshot, edits);
      const token = digest(
        JSON.stringify([
          deck.slides,
          snapshot.slides,
          deck.grade,
          deck.subject,
          deck.presetId,
          deck.images,
        ]),
      );
      const options = automaticPlans(snapshot);
      if (action === "preview") return res.json({ revision: token, options });
      if (token !== revision)
        return res.status(409).json({
          error:
            "Your slides changed. Preview the new working before downloading.",
        });
      const plans = options.filter(
        (p) => Array.isArray(selection) && selection.includes(p.index),
      );
      if (
        !plans.length ||
        plans.length > 8 ||
        plans.length !== selection.length
      )
        return res
          .status(400)
          .json({ error: "Choose one to eight worked examples." });
      const pages = require("./generate").paginateSlides(
        snapshot.slides,
        require("./grade").gradeProfile(snapshot.grade).theme,
        require("./slide-presets").getPreset(snapshot.presetId),
      );
      for (const plan of plans) {
        plan.count = pages.length;
        plan.page = pages.findIndex((p) => p._sourceIndex === plan.index);
        if (plan.page < 0)
          return res
            .status(409)
            .json({ error: "The example moved. Please reopen the preview." });
      }
      const result = await isolatedExport(
        snapshot,
        (copy) => deckPptxBuffer(copy, [], { approvedSlideCount }),
        plans,
        { validate: require("./lesson-deck-export").validateAlignedExport },
      );
      const name = deckFilename(snapshot).replace(
        /\.pptx$/,
        result.animated ? "-animated.pptx" : "-standard.pptx",
      );
      res.set("X-Smart-Result", result.animated ? "animated" : "standard");
      res.set("Content-Disposition", 'attachment; filename="' + name + '"');
      res
        .type(
          "application/vnd.openxmlformats-officedocument.presentationml.presentation",
        )
        .send(result.buffer);
    } catch (e) {
      if (e.slideOverflow)
        return res
          .status(409)
          .json({ error: e.message, slideOverflow: e.slideOverflow });
      return res.status(e.status === 429 ? 429 : 400).json({
        error:
          e.status === 429
            ? e.message
            : "Could not prepare this deck. Check the standard download and review any slide warnings.",
      });
    }
  }
}
module.exports = { enabled, register };
