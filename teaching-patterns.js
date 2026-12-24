// Only reuse structured learner-facing content. Never infer an answer from notes.
const { lines } = require("./teaching-steps");
const rect = (x, y, w, h, fill) => ({ x, y, w, h, fill });
const text = (x, y, w, h, value, size = 19, color = "153D38") => ({
  x,
  y,
  w,
  h,
  text: value,
  size,
  color,
});
const prompts = {
  Vocabulary: [
    "Which words do you recognise?",
    "What might this word mean?",
    "Can you use it in a new example?",
  ],
  Shortcuts: [
    "What do you want the computer to do?",
    "Which keys would you use?",
    "What should change on screen?",
  ],
  Comparison: [
    "What could we compare?",
    "What do you notice about the first example?",
    "What is similar and what is different?",
  ],
  Connections: [
    "What ideas belong together?",
    "How does this connect to the main idea?",
    "Which two ideas are most closely related?",
  ],
  Timeline: [
    "Which event comes first?",
    "What changed next?",
    "What changed across the whole period?",
  ],
  Explanation: [
    "What do you already know about this idea?",
    "Can you explain that in your own words?",
    "What example could you give?",
  ],
};
function pattern(kind, title, items, context = []) {
  if (
    !lines(title, 35) ||
    lines(title, 35).length !== 1 ||
    !Object.hasOwn(prompts, kind) ||
    !Array.isArray(items) ||
    !items.length ||
    items.length > 5 ||
    !Array.isArray(context) ||
    context.length > 2
  )
    return null;
  const [intro, ask, finish] = prompts[kind],
    frames = [
      {
        prompt: intro,
        objects: [
          rect(0, 0, 1000, 562.5, "FAF8F0"),
          rect(0, 0, 1000, 86, "113E39"),
          text(26, 12, 948, 62, title, 26, "FFFFFF"),
        ],
      },
    ];
  const add = (objects, prompt = ask) => frames.push({ objects, prompt });
  const pair = ["Vocabulary", "Shortcuts", "Timeline"].includes(kind);
  if (pair) {
    if (items.length > 4) return null;
    const pitch = (448 - context.length * 64) / items.length;
    for (const [i, item] of items.entries()) {
      if (!Array.isArray(item) || item.length !== 2) return null;
      const [a, b] = item,
        left = lines(a, 14),
        right = lines(b, 35);
      if (!left || !right) return null;
      const mid = 96 + pitch * (i + 0.5),
        h = Math.min(pitch - 8, 120);
      const head = [
        rect(36, mid - h / 2, 291, h, "DCEDE5"),
        ...left.map((s, j) =>
          text(40, mid + (j - left.length / 2) * 30, 283, 30, s, 19),
        ),
      ];
      const body = [
        rect(
          357,
          mid - h / 2,
          607,
          h,
          kind === "Shortcuts" ? "183E46" : "F4E8CB",
        ),
        ...right.map((s, j) =>
          text(
            366,
            mid + (j - right.length / 2) * 29,
            589,
            29,
            s,
            17,
            kind === "Shortcuts" ? "FFFFFF" : "493D26",
          ),
        ),
      ];
      if ((kind === "Vocabulary" && !a.endsWith(":")) || kind === "Timeline") {
        const separator = head.at(-1).text.slice(-1);
        head.at(-1).text = head.at(-1).text.slice(0, -1).trim();
        if (!head.at(-1).text) return null;
        body.unshift(text(327, mid - 14, 30, 28, separator, 15));
      }
      if (kind === "Timeline") {
        const line = i
          ? [rect(180, mid - pitch + h / 2, 4, pitch - h, "487C70")]
          : [];
        add([...line, ...head, ...body]);
      } else {
        add(head);
        add(body, finish);
      }
    }
  } else if (kind === "Comparison") {
    if (items.length !== 2) return null;
    for (const [i, item] of items.entries()) {
      const row = lines(item, 25);
      if (!row) return null;
      const x = 34 + i * 478,
        h = 425 - context.length * 64;
      add([
        rect(x, 109, 454, h, i ? "F6E8C8" : "DFEDE8"),
        rect(x, 109, 454, 8, i ? "B77719" : "21705E"),
        ...row.map((v, j) =>
          text(x + 8, 109 + h / 2 + (j - row.length / 2) * 36, 438, 36, v, 19),
        ),
      ]);
    }
  } else if (kind === "Connections") {
    if (items.length < 3) return null;
    const h = (424 - context.length * 64) / items.length;
    for (const [i, item] of items.entries()) {
      const row = lines(item, 38);
      if (!row || row.length * 27 > h - 5) return null;
      const mid = 108 + h * (i + 0.5);
      const link = [rect(115, mid - 2, 130, 4, "487C70")];
      const from = i ? mid - h - 2 : 86;
      link.push(rect(115, from, 4, mid - from + 2, "487C70"));
      add([
        ...link,
        rect(239, mid - h / 2 + 3, 708, h - 6, i % 2 ? "F4E8CB" : "DCEDE5"),
        ...row.map((v, j) =>
          text(246, mid + (j - row.length / 2) * 27, 694, 27, v, 17),
        ),
      ]);
    }
  } else {
    if (items.length < 2) return null;
    const h = (444 - context.length * 64) / items.length;
    for (const [i, item] of items.entries()) {
      const row = lines(item, 48);
      if (!row) return null;
      const mid = 100 + h * (i + 0.5);
      add([
        rect(40, mid - h / 2 + 5, 920, h - 10, "E6EFEA"),
        rect(40, mid - h / 2 + 5, 9, h - 10, "207660"),
        ...row.map((v, j) =>
          text(64, mid + (j - row.length / 2) * 30, 876, 30, v, 18),
        ),
      ]);
    }
  }
  for (const [i, c] of context.entries()) {
    const row = lines(c, 56);
    if (!row) return null;
    const y = 550 - 64 * (context.length - i);
    add([
      rect(36, y, 928, 60, "E5EDF6"),
      ...row.map((v, j) =>
        text(44, y + 30 + (j - row.length / 2) * 27, 912, 27, v, 16, "204362"),
      ),
    ]);
  }
  frames.at(-1).prompt = finish;
  return { kind, task: title, steps: items, context, frames };
}
function detect(s) {
  const title = s.title.trim(),
    b = s.bullets || [],
    extra = s.example ? [s.example] : [],
    v = s.visual;
  if (s.worked?.steps?.length || s.worked?.task) return null;
  if (s.teachingVocabulary?.length) {
    const terms = s.teachingVocabulary;
    if (
      s.shortcuts?.length ||
      v?.items?.length ||
      terms.length !== b.length ||
      terms.some(({ term, definition }, i) => b[i] !== term + ": " + definition)
    )
      return null;
    return pattern(
      "Vocabulary",
      title,
      terms.map(({ term, definition }) => [term + ":", definition]),
      extra,
    );
  }
  if (s.vocab?.length) {
    if (
      s.shortcuts?.length ||
      v?.items?.length ||
      s.vocab.length !== b.length ||
      s.vocab.some(
        ({ term, definition }, i) => b[i] !== term + " — " + definition,
      )
    )
      return null;
    return pattern(
      "Vocabulary",
      title,
      s.vocab.map((x) => [x.term + " —", x.definition]),
      extra,
    );
  }
  if (s.shortcuts?.length) {
    if (v?.items?.length) return null;
    return pattern(
      "Shortcuts",
      title,
      s.shortcuts.map((x) => [x.action, x.keys]),
      [...b, ...extra],
    );
  }
  if (v?.type === "compare" || v?.type === "concept")
    return pattern(
      v.type === "compare" ? "Comparison" : "Connections",
      title,
      v.items,
      [...b, ...extra],
    );
  if (
    (v?.type && v.type !== "none") ||
    v?.items?.length ||
    b.length < 2 ||
    b.some(
      (x) => typeof x !== "string" || /\?|^\s*(?:answer|solution)\s*:/i.test(x),
    )
  )
    return null;
  const dates = b.map((x) => /^(\d{3,4})\s+(—|–|-)\s+(.+)$/.exec(x));
  if (
    dates.every(Boolean) &&
    dates.every((x, i) => !i || +x[1] > +dates[i - 1][1])
  )
    return pattern(
      "Timeline",
      title,
      dates.map((x) => [x[1] + " " + x[2], x[3]]),
      extra,
    );
  return pattern("Explanation", title, b, extra);
}
module.exports = { detect, pattern };
