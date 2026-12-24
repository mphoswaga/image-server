const { candidates } = require("./smart-maths");

// Render only complete, teacher-modelled sequences. Leave longer material on its source slide.
function lines(value, limit) {
  if (typeof value !== "string" || !value.trim() || /[\x00-\x1f]/.test(value))
    return null;
  const out = [""];
  for (const word of value.trim().split(/\s+/)) {
    const width = (s) =>
      Array.from(s).reduce(
        (n, c) =>
          n +
          (/[MW@%]|[^\u0000-\u024f]/.test(c)
            ? 1.55
            : /[A-Z]/.test(c)
              ? 1.2
              : 1),
        0,
      );
    if (width(word) > limit) return null;
    const last = out.length - 1,
      next = (out[last] + " " + word).trim();
    if (width(next) > limit) out.push(word);
    else out[last] = next;
  }
  return out.length <= 2 ? out : null;
}
function sequence(task, steps) {
  const heading = lines(task, 38);
  if (!heading || !Array.isArray(steps) || steps.length < 2 || steps.length > 6)
    return null;
  const rows = steps.map((s) => lines(s, steps.length > 4 ? 60 : 53));
  if (rows.some((row) => !row)) return null;
  const rect = (x, y, w, h, fill) => ({ x, y, w, h, fill });
  const label = (x, y, w, h, text, size, color) => ({
    x,
    y,
    w,
    h,
    text,
    size,
    color,
  });
  const frames = [
    {
      prompt: "What could we do first?",
      objects: [
        rect(0, 0, 1000, 562.5, "FAF8F0"),
        rect(0, 0, 1000, 112, "113E39"),
        ...heading.map((s, i) =>
          label(
            30,
            56 + (i - heading.length / 2) * 44,
            940,
            44,
            s,
            28,
            "FFFFFF",
          ),
        ),
      ],
    },
  ];
  const pitch = Math.min(120, 420 / steps.length),
    size = steps.length > 4 ? 16 : 18;
  rows.forEach((row, i) => {
    const y = 128 + i * pitch,
      mid = y + (pitch - 6) / 2,
      last = i === rows.length - 1;
    frames.push({
      prompt: last
        ? "How can we check the result?"
        : "Why does this step matter? What comes next?",
      objects: [
        rect(36, y, 928, pitch - 6, last ? "D9EFE2" : "E7EEE9"),
        rect(36, y, 72, pitch - 6, last ? "14674F" : "245654"),
        label(36, y, 72, pitch - 6, String(i + 1), 21, "FFFFFF"),
        ...row.map((s, j) =>
          label(
            116,
            mid + (j - row.length / 2) * 29,
            840,
            29,
            s,
            size,
            "153D38",
          ),
        ),
      ],
    });
  });
  return { kind: "sequence", task, steps, frames };
}
// Four-stage cycles read clockwise. The final click closes the loop.
function cycle(task, steps) {
  if (!Array.isArray(steps) || steps.length !== 4) return null;
  const base = sequence(task, steps),
    rows = steps.map((x) => lines(x, 16));
  if (!base || rows.some((x) => !x)) return null;
  const text = (x, y, w, h, text, size) => ({
    x,
    y,
    w,
    h,
    text,
    size,
    color: "16483F",
  });
  const frames = [
    { ...base.frames[0], prompt: "Where could we begin in this cycle?" },
  ];
  const nodes = [
    [500, 178],
    [794, 335],
    [500, 492],
    [206, 335],
  ];
  const arrows = [
    [676, 221, "↘"],
    [676, 449, "↙"],
    [324, 449, "↖"],
    [324, 221, "↗"],
  ];
  const arrow = (i) =>
    text(arrows[i][0] - 36, arrows[i][1] - 36, 72, 72, arrows[i][2], 36);
  rows.forEach((row, i) => {
    const [x, y] = nodes[i];
    frames.push({
      prompt: "What happens next?",
      objects: [
        ...(i ? [arrow(i - 1)] : []),
        {
          x: x - 148,
          y: y - 47,
          w: 296,
          h: 94,
          fill: i === 0 ? "F8DFAD" : "DCEDE5",
        },
        ...row.map((v, j) =>
          text(x - 144, y + (j - row.length / 2) * 34, 288, 34, v, 19),
        ),
      ],
    });
  });
  frames.push({
    prompt: "How does the cycle begin again?",
    objects: [arrow(3)],
  });
  return { kind: "cycle", task, steps, frames };
}
function suggestions(deck) {
  const plans = candidates(deck);
  if (
    (deck.lessonPurpose && deck.lessonPurpose !== "lesson") ||
    deck.assessmentDraft
  )
    return [];
  deck.slides.forEach((s, index) => {
    if (
      s.type !== "content" ||
      s.modelStage !== "i_do" ||
      (s.alignment && s.alignment.kind !== "model") ||
      s.assessmentProtected ||
      s.assessmentPhaseType ||
      s._overflowContinuation ||
      s.visual?.task ||
      s.learnerTask?.required ||
      s.learnerTask?.question ||
      s.table?.rows?.length ||
      plans.some((p) => p.index === index)
    )
      return;
    const task = s.worked?.task || s.title,
      steps = s.worked?.steps?.length
        ? s.worked.steps
        : ["steps", "cycle"].includes(s.visual?.type)
          ? s.visual.items
          : null;
    if (
      !Array.isArray(steps) ||
      /\b(?:quiz|test|your turn|independent|exit ticket|try yourself)\b/i.test(
        [s.title, task, ...steps, ...(s.bullets || [])].join(" "),
      )
    )
      return;
    if (
      /\d\s*[+−-]\s*\d/.test(task) &&
      /^math(s|ematics)?$/i.test(deck.subject)
    )
      return;
    const plan = (
      !s.worked?.steps?.length && s.visual?.type === "cycle" ? cycle : sequence
    )(task, steps);
    if (plan) plans.push({ index, ...plan });
  });
  return plans.sort((a, b) => a.index - b.index);
}
module.exports = { lines, sequence, cycle, suggestions };
