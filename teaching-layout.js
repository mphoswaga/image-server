const { suggestions, sequence } = require("./teaching-steps");
const { getPreset } = require("./slide-presets");
const { revealText } = require("./classroom-visuals");

// Basic keeps the standard renderer. Guided and demonstration share the
// same geometry in rehearsal and in PowerPoint.
function layout(plan, source) {
  const frames = structuredClone(plan.frames),
    start = frames[0].objects;
  const { title, primary, caption } = source;
  if (source.topicQuestion) frames.at(-1).prompt = source.topicQuestion;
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
  const { fit } = require("./teaching-fit");
  if (plan.kind) return fit(frames);
  // Existing place-value columns have fixed geometry. Only fit the custom heading and caption.
  return fit([{ objects: caption ? [start[1], start.at(-1)] : [start[1]] }])
    ? frames
    : null;
}
function readablePrimary(preset) {
  const fallback = "124B42";
  if (!preset || preset.dark || !/^([0-9a-f]{6})$/i.test(preset.primary))
    return fallback;
  const [r, g, b] = preset.primary
    .match(/../g)
    .map((x) => parseInt(x, 16) / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return 1.05 / (lum + 0.05) >= 4.5 ? preset.primary : fallback;
}
function automaticPlans(deck) {
  const preset = getPreset(deck.presetId);
  const primary = readablePrimary(preset);
  if (
    (deck.lessonPurpose && deck.lessonPurpose !== "lesson") ||
    deck.assessmentDraft
  )
    return [];
  const options = [];
  const allowed = new Set(["teach", "model", "i_do", "mini_lesson"]);
  if (["explicit_instruction", "five_e"].includes(deck.teachingModelId))
    allowed.add("explain");
  // Reuse the original demonstration rules without changing saved stage IDs.
  const slides = deck.slides.map((s) =>
    allowed.has(s.modelStage) ? { ...s, modelStage: "i_do" } : s,
  );
  const existing = new Map(
    suggestions({ ...deck, slides }).map((p) => [p.index, p]),
  );
  for (const [index, s] of deck.slides.entries()) {
    let plan = existing.get(index);
    const title = s.title?.trim();
    if (
      s.type !== "content" ||
      !allowed.has(s.modelStage) ||
      (s.alignment && s.alignment.kind !== "model") ||
      s.learnerTask?.required ||
      s.table?.rows?.length ||
      s._taskText ||
      s.pictureMode === "show" ||
      /\b(?:quiz|test|your turn|independent|exit ticket|try yourself)\b/i.test(
        [title, ...(s.bullets || []), s.example].join(" "),
      ) ||
      s._overflowContinuation ||
      s.visual?.type === "illustration" ||
      /^(?:answer|solution|answer key)\s*:/i.test(title || "") ||
      (s.bullets || []).some((t) =>
        /^\s*(?:answer|solution|answer key)\s*:/i.test(t),
      ) ||
      s.learnerTask?.question ||
      s.assessmentProtected ||
      s.assessmentPhaseType ||
      !title ||
      title.length > 37 ||
      /[\r\n]/.test(title) ||
      deck.images?.[index]?.relpath ||
      s.subtitle ||
      s.labelled ||
      s.fraction ||
      s.youtube ||
      s.visual?.task ||
      revealText(s).length ||
      s.learnerTask?.stimulus?.length
    )
      continue;
    if (s.visual?.type === "diagram") {
      const diagram = require("./teaching-diagrams").detectDiagram(s);
      if (diagram) {
        const source = { title, primary };
        options.push({
          ...diagram,
          index,
          source,
          level: diagram.kind,
          frames: layout(diagram, source),
        });
      }
      continue;
    }
    const special =
      require("./teaching-topic-visuals").detectTopic(s, deck.subject) ||
      require("./teaching-models-visual").detectVisual(s, deck.subject?.trim());
    if (special) {
      const source = { title, primary };
      options.push({
        ...special,
        index,
        source,
        level: special.kind,
        frames: layout(special, source),
      });
      continue;
    }
    const route = require("./teaching-topics").lookup(deck.subject, title);
    const topicCue = route ? { topicQuestion: route.question } : {};
    if (!plan) {
      const detected = require("./teaching-patterns").detect(s);
      if (detected) {
        const source = { title, primary, ...topicCue };
        options.push({
          ...detected,
          index,
          source,
          frames: layout(detected, source),
          level: detected.kind,
        });
      }
      continue;
    }
    if (s.teachingVocabulary?.length || s.vocab?.length || s.shortcuts?.length)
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
    const source = {
      title,
      primary,
      caption: body[0] || "",
      ...(plan.kind ? topicCue : {}),
    };
    const frames = layout(plan, source);
    if (frames)
      options.push({
        ...plan,
        source,
        frames,
        level: plan.kind === "sequence" ? "Guided" : "Demonstration",
      });
  }
  return options.filter((p) => p.frames);
}
module.exports = { layout, automaticPlans };
