const { suggestions, sequence } = require("./teaching-steps");
const { getPreset } = require("./slide-presets");
const { revealText } = require("./classroom-visuals");

// Basic keeps the standard renderer. Guided and demonstration share the
// same geometry in rehearsal and in PowerPoint.
function layout(plan, source) {
  const frames = structuredClone(plan.frames),
    start = frames[0].objects;
  const { title, primary, caption } = source;
  if (plan.kind) {
    start[1].fill = primary;
    if (plan.kind === "sequence") {
      frames.slice(1).forEach((frame, i) => {
        const row = frame.objects[0];
        if (i) {
          const previous = frames[i].objects[0];
          frame.objects.push({
            x: 1,
            y: previous.y,
            w: 34,
            h: previous.h,
            fill: "FAF8F0",
          });
        }
        frame.objects.push({
          x: 1,
          y: row.y,
          w: 34,
          h: row.h,
          text: "→",
          size: 19,
          color: primary,
        });
      });
    }
    if (title !== plan.task) {
      const heading = start.slice(2);
      if (heading.length > 1) return null;
      start.push({
        text: title,
        x: 32,
        y: 6,
        w: 936,
        h: 38,
        color: "FFFFFF",
        size: 18,
      });
      heading[0].y = 48;
    }
  } else {
    Object.assign(start[1], {
      text: title,
      fill: primary,
      y: 6,
      h: 46,
      size: 23,
    });
    if (caption)
      start.push({
        text: caption,
        x: 32,
        y: 55,
        w: 936,
        h: 42,
        color: primary,
        size: 21,
      });
  }
  return frames;
}
function automaticPlans(deck) {
  const preset = getPreset(deck.presetId);
  const primary =
    preset && !preset.dark && /^[0-6][0-9a-f]{5}$/i.test(preset.primary)
      ? preset.primary
      : "124B42";
  const options = [];
  for (let plan of suggestions(deck)) {
    const s = deck.slides[plan.index],
      title = s.title?.trim();
    if (
      s._overflowContinuation ||
      s.visual?.type === "diagram" ||
      s.visual?.type === "illustration" ||
      s.learnerTask?.question ||
      s.assessmentProtected ||
      s.assessmentPhaseType ||
      !title ||
      title.length > 37 ||
      /[\r\n]/.test(title) ||
      deck.images?.[plan.index]?.relpath ||
      s.subtitle ||
      s.labelled ||
      s.fraction ||
      s.youtube ||
      s.shortcuts?.length ||
      s.vocab?.length ||
      s.visual?.task ||
      revealText(s).length ||
      s.learnerTask?.stimulus?.length
    )
      continue;
    const body = [...(s.bullets || []), s.example].filter(Boolean);
    if (!plan.kind && s.worked?.steps?.length) {
      const guided = sequence(s.worked.task, s.worked.steps);
      if (!guided || /=\s*\d/.test(s.worked.task)) continue;
      plan = { ...guided, index: plan.index };
    }
    if (plan.kind) {
      if (
        body.length ||
        (s.worked?.steps?.length && s.visual?.items?.length) ||
        s.visual?.type === "numberline"
      )
        continue;
    } else {
      if (
        s.visual?.items?.length ||
        s.worked?.task ||
        s.worked?.steps?.length ||
        body.length > 1 ||
        body.some((v) => !/[0-9]\s*[+−-]\s*[0-9]/.test(v) || v.length > 36)
      )
        continue;
      // Never show a supplied solution before the final click.
      if ([title, ...body].some((v) => /=\s*\d/.test(v))) continue;
    }
    const source = { title, primary, caption: body[0] || "" };
    const frames = layout(plan, source);
    if (frames)
      options.push({
        ...plan,
        source,
        frames,
        level: plan.kind === "sequence" ? "Guided" : "Demonstration",
      });
  }
  return options;
}
module.exports = { layout, automaticPlans };
