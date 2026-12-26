// Project a learner-facing copy without resuming a workspace or publishing a deck.

function allowed(item) {
  return (
    item &&
    (!item.lessonPurpose || item.lessonPurpose === "lesson") &&
    !item.assessmentDraft
  );
}
function teachable(deck) {
  return (
    allowed(deck) &&
    Array.isArray(deck.slides) &&
    deck.slides.length > 0 &&
    deck.slides.every(
      (s) => s && !s.assessmentProtected && !s.assessmentPhaseType,
    )
  );
}
function canPresent(record) {
  if (!record || !allowed(record.context || {})) return false;
  if (record.deckSnapshots?.length)
    return record.deckSnapshots.some((item) => teachable(item?.deck));
  return !!(allowed(record.plan) || record.sequencePlans?.some(allowed));
}
function presentation(record, preview) {
  if (!canPresent(record)) return [];
  const decks = [];
  for (const item of record.deckSnapshots || []) {
    const deck = item?.deck;
    if (!teachable(deck)) continue;
    const slides = deck.slides.map((s, i) => {
      const p = preview(s, deck.images?.[i], deck.presetId);
      const {
        title,
        type,
        pictureMode,
        modelStage,
        subtitle,
        bullets,
        reveal,
        example,
        image,
        worked,
        table,
        shortcuts,
        visual,
        classroomVisual,
      } = p;
      return {
        title,
        type,
        pictureMode,
        modelStage,
        subtitle,
        bullets,
        reveal,
        example,
        image,
        worked,
        table,
        shortcuts,
        visual,
        classroomVisual,
        learnerTask: s.learnerTask?.required ? { required: true } : null,
        youtube: p.youtube?.url ? { url: p.youtube.url } : null,
      };
    });
    let options = [];
    try {
      options = require("./teaching-layout")
        .automaticPlans(structuredClone(deck), { live: true })
        .map((plan) => {
          const { index, kind, task, frames, steps, a, b, op } = plan;
          const option = {
            index,
            kind,
            task,
            frames,
            liveNative: plan.liveNative || undefined,
            steps,
            a,
            b,
            op,
          };
          try {
            option.coach = require("./teaching-coach").coach(
              plan,
              deck.subject,
              deck.grade,
            );
          } catch {
            // Keep the animated slide available if a question cannot be prepared.
          }
          return option;
        });
    } catch {
      /* Ordinary slides remain teachable. */
    }
    const view = { subject: deck.subject || record.subject, slides, options };
    if (item.deckId === record.activeDeckId) decks.unshift(view);
    else decks.push(view);
  }
  if (decks.length || record.deckSnapshots?.length) return decks;
  const plans = record.sequencePlans?.some(Boolean)
    ? record.sequencePlans
    : [record.plan];
  for (const [i, plan] of plans.entries()) {
    if (!allowed(plan)) continue;
    const view = {
      subject: record.subject,
      plan: {
        topic: plan.topic || record.topic || record.title,
        learningOutcome: plan.learningOutcome,
        successCriteria: plan.successCriteria,
      },
    };
    if (i === record.activeSequencePlanIndex) decks.unshift(view);
    else decks.push(view);
  }
  return decks;
}
// Share the saved lesson projection without exposing the workspace or enabling exports.
function liveSteps(decks, applyDeckEdits) {
  return (req, res) => {
    res.set("Cache-Control", "private, no-store");
    if (
      !req.userId ||
      req.user?.role === "student" ||
      req.user?.accessMode === "newsletter"
    )
      return res.sendStatus(403);
    const deck = decks.get(req.params.id);
    if (!deck || deck.ownerId !== req.userId || !teachable(deck))
      return res.sendStatus(404);
    const edits = req.body?.edits ?? [];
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
      return res.sendStatus(400);
    try {
      const snapshot = structuredClone(deck);
      applyDeckEdits(snapshot, edits);
      const [view] = presentation(
        { deckSnapshots: [{ deck: snapshot }] },
        (s) => s,
      );
      return res.json({ options: view?.options || [] });
    } catch {
      return res.sendStatus(400);
    }
  };
}

function register(app, auth, workspaces, preview) {
  app.get("/api/lesson-workspaces/:id/offline", auth, (req, res) => {
    res.set("Cache-Control", "private, no-store");
    if (
      !req.userId ||
      req.user?.role === "student" ||
      req.user?.accessMode === "newsletter"
    )
      return res.sendStatus(403);
    const record = workspaces.get(req.userId, req.params.id);
    if (!record || record.archived)
      return res.status(404).json({ error: "Lesson not found." });
    if (!allowed(record.context || {}))
      return res
        .status(403)
        .json({ error: "Protected assessments require an online connection." });
    const source = record.sequencePlans?.some(Boolean)
      ? record.sequencePlans
      : [record.plan];
    const plans = source
      .filter(allowed)
      .map((plan) => ({
        sections: (Array.isArray(plan.sections) ? plan.sections : [])
          .filter(Boolean)
          .map((section) => ({
            heading: String(section.heading || ""),
            content: String(section.content || ""),
          })),
      }))
      .filter((plan) => plan.sections.length);
    const decks = presentation(record, preview);
    if (!plans.length && !decks.length)
      return res
        .status(400)
        .json({ error: "Save a lesson plan or slides before downloading." });
    return res.json({
      id: record.id,
      title: record.topic || record.title,
      subject: record.subject,
      grade: record.grade,
      updatedAt: record.updatedAt,
      plans,
      decks,
    });
  });
  app.get("/api/lesson-workspaces/:id/live", auth, (req, res) => {
    res.set("Cache-Control", "private, no-store");
    if (
      !req.userId ||
      req.user?.role === "student" ||
      req.user?.accessMode === "newsletter"
    )
      return res.sendStatus(403);
    const record = workspaces.get(req.userId, req.params.id);
    if (!record) return res.sendStatus(404);
    return res.json({ decks: presentation(record, preview) });
  });
}
module.exports = { presentation, register, canPresent, liveSteps };
