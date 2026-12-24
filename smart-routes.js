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
  return {
    exportGoogleSlides: (req, res, save) => handle(req, res, "download", save),
  };
  async function handle(req, res, action, save = null) {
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
      const pages = require("./generate").paginateSlides(
        snapshot.slides,
        require("./grade").gradeProfile(snapshot.grade).theme,
        require("./slide-presets").getPreset(snapshot.presetId),
      );
      // A single demonstration must never displace a continuation or move to the wrong page.
      const bySource = new Map();
      pages.forEach((page, i) => {
        const id = page._sourceIndex;
        bySource.set(id, bySource.has(id) ? -1 : i);
      });
      const options = automaticPlans(snapshot, { variants: true })
        .filter((p) => bySource.get(p.index) >= 0)
        .map((p) => ({
          ...p,
          page: bySource.get(p.index),
          count: pages.length,
        }));
      const token = digest(
        JSON.stringify([
          deck.slides,
          snapshot.slides,
          deck.grade,
          deck.subject,
          deck.presetId,
          deck.images,
          options,
          deck.lessonPurpose,
          deck.teachingModelId,
        ]),
      );

      if (action === "preview") {
        const { coach } = require("./teaching-coach");
        return res.json({
          revision: token,
          options: options.map((p) => ({
            ...p,
            coach: coach(p, snapshot.subject, snapshot.grade),
          })),
        });
      }
      if (token !== revision)
        return res.status(409).json({
          error:
            "Your slides changed. Preview the new working before downloading.",
        });
      if (
        !Array.isArray(selection) ||
        selection.length > 8 ||
        !selection.every(Number.isInteger)
      )
        return res
          .status(400)
          .json({ error: "Choose one to eight worked examples." });
      const plans = options.filter((p) => selection.includes(p.index));
      if (
        !plans.length ||
        plans.length > 8 ||
        plans.length !== selection.length
      )
        return res
          .status(400)
          .json({ error: "Choose one to eight worked examples." });
      const designs = req.body.teaching.designs ?? {};
      for (const plan of plans) {
        const design = designs[plan.index] ?? "studio";
        if (design !== "studio") {
          if (
            !["paper", "classic"].includes(design) ||
            !plan.alternatives?.[design]
          )
            return res
              .status(400)
              .json({ error: "Preview this design before exporting." });
          plan.frames = plan.alternatives[design];
          plan.source = { ...plan.source, design };
        }
        delete plan.alternatives;
        plan.reducedMotion = req.body.teaching.reducedMotion === true;
      }
      const staged = req.body.teaching?.mode === "pages";
      if (staged) {
        const total = require("./teaching-pages").countPages(plans);
        if (total > 160 || req.body.teaching.confirmedPages !== total)
          return res
            .status(409)
            .json({ error: "Review the new page count before exporting." });
      }
      const result = await isolatedExport(
        snapshot,
        (copy) => deckPptxBuffer(copy, [], { approvedSlideCount }),
        plans,
        {
          validate: require("./lesson-deck-export").validateAlignedExport,
          pages: staged,
          liveLinks: req.body.teaching.liveLinks === true,
        },
      );
      if (staged && !result.staged)
        return res.status(409).json({
          error:
            "No file was sent. The step pages could not be verified. Try fewer examples or choose the original slide count.",
        });
      const name = deckFilename(snapshot).replace(
        /\.pptx$/,
        result.staged
          ? "-steps.pptx"
          : result.animated
            ? "-animated.pptx"
            : "-standard.pptx",
      );
      if (save) return await save({ ...result, filename: name });
      res.set(
        "X-Smart-Result",
        result.staged ? "pages" : result.animated ? "animated" : "standard",
      );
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
