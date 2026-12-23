// The diagram, browser simulation and speaker notes consume the same ordered frames.
// Coordinates are in hundredths of an inch on LessonScope's 10 × 5.625 inch canvas.
const places = ["ones", "tens", "hundreds", "thousands", "ten thousands"];
function worked(a, op, b) {
  if (
    ![a, b].every((n) => Number.isInteger(n) && n >= 0 && n <= 9999) ||
    !["+", "-"].includes(op) ||
    (op === "-" && a < b)
  )
    throw Error("Unsupported calculation");
  const plus = op === "+",
    answer = plus ? a + b : a - b;
  const left = [...String(a)].reverse().map(Number),
    right = [...String(b)].reverse().map(Number);
  const width = Math.max(left.length, right.length),
    symbol = plus ? "+" : "−";
  const frames = [],
    x = (i) => 377 - i * 67;
  let frame;
  const next = (prompt) => {
    frame = { prompt, objects: [] };
    frames.push(frame);
  };
  function box(
    x,
    y,
    w,
    h,
    text,
    size = 24,
    color = "163C36",
    fill = null,
    line = null,
  ) {
    frame.objects.push({
      x,
      y,
      w,
      h,
      text: String(text),
      size,
      color,
      fill,
      line,
    });
  }
  next("Which column comes first?");
  box(0, 0, 1000, 562.5, "", 1, "163C36", "FFFCF4");
  box(
    40,
    24,
    920,
    54,
    plus ? "Column addition" : "Column subtraction",
    29,
    "FFFFFF",
    "124B42",
  );
  const count = plus ? Math.min(5, width + 1) : width;
  for (let i = 0; i < count; i++) {
    box(
      x(i),
      108,
      64,
      30,
      ["Ones", "Tens", "100s", "1,000s", "10,000s"][i],
      12,
      "365A53",
    );
    if (i < left.length) box(x(i), 191, 64, 66, left[i], 35);
    if (i < right.length) box(x(i), 267, 64, 66, right[i], 35);
  }
  box(x(count - 1) - 57, 267, 52, 66, symbol, 33);
  box(x(count - 1) - 52, 341, 67 * count + 52, 4, "", 1, "163C36", "163C36");
  box(504, 107, 454, 36, "Working", 19, "22564C");
  let rows = 0;
  function explain(s) {
    if (rows >= 7) throw Error("Too many exchanges");
    box(504, 152 + rows++ * 45, 454, 40, s, 17, "173D35", "EFF5EF");
  }
  let carry = 0,
    computed = 0;
  for (let i = 0; i < width; i++) {
    let u = left[i] ?? 0,
      v = right[i] ?? 0;
    const incoming = carry;
    next(
      plus
        ? "How many " + places[i] + " altogether?"
        : "Can we subtract " + v + " from " + u + "?",
    );
    box(x(i) + 1, 142, 62, 193, "", 1, "163C36", null, "B17114");
    if (!plus && u < v) {
      let j = i + 1;
      while (j < width && !left[j]) j++;
      if (j >= width) throw Error("Missing exchange");
      for (; j > i; j--) {
        const total = () => left.reduce((n, d, k) => n + d * 10 ** k, 0);
        const before = total();
        left[j]--;
        left[j - 1] += 10;
        if (before !== total() || left[j] < 0) throw Error("Exchange mismatch");
        next(
          "How many " +
            places[j - 1] +
            " does one " +
            places[j].replace(/s$/, "") +
            " make?",
        );
        for (const k of [j, j - 1]) {
          box(x(k) + 7, 222, 50, 3, "", 1, "163C36", "A74234");
          box(x(k) + 5, 148, 54, 39, left[k], 21, "784100", "FFEFBD");
        }
        explain(
          "1 " + places[j].replace(/s$/, "") + "  →  10 " + places[j - 1],
        );
      }
      u = left[i];
    }
    const val = plus ? u + v + incoming : u - v;
    if (val < 0 || val > 19) throw Error("Invalid place value");
    const digit = val % 10;
    carry = Math.floor(val / 10);
    const last = i === width - 1;
    next(
      carry
        ? "How many groups of ten can we make?"
        : "Which digit goes below the line?",
    );
    explain(
      (incoming ? "1 + " : "") +
        u +
        " " +
        symbol +
        " " +
        v +
        " = " +
        val +
        "   ·   " +
        places[i],
    );
    if (!plus && i >= String(answer).length) {
      if (digit !== 0) throw Error("Unexpected leading digit");
      continue;
    }
    next(
      last
        ? "Read the whole number."
        : carry
          ? "Where does the extra " + places[i + 1].slice(0, -1) + " go?"
          : "Which column comes next?",
    );
    box(x(i), 355, 64, 65, digit, 35, "006D55");
    computed += digit * 10 ** i;
    if (carry) {
      if (last) {
        box(x(i + 1), 355, 64, 65, 1, 35, "006D55");
        computed += 10 ** (i + 1);
      } else {
        next("What does this 1 represent?");
        box(x(i + 1) + 6, 148, 52, 39, 1, 22, "784100", "FFEFBD");
        box(x(i) - 19, 183, 35, 32, "←", 16, "8D5200");
      }
    }
  }
  if (computed !== answer) throw Error("Answer mismatch");
  next(
    plus
      ? "Would " + b + " + " + a + " change the total?"
      : "Can you check by adding " + answer + " and " + b + "?",
  );
  box(
    42,
    481,
    916,
    58,
    a + " " + symbol + " " + b + " = " + answer,
    26,
    "FFFFFF",
    "096451",
  );
  for (const f of frames)
    for (const o of f.objects)
      if (o.x < 0 || o.y < 0 || o.x + o.w > 1000 || o.y + o.h > 562.5)
        throw Error("Outside slide");
  return { a, op, b, answer, frames };
}
function candidates(deck) {
  if (
    !/^math(s|ematics)?$/i.test(deck.subject?.trim()) ||
    !/^grade\s*[1-5]$/i.test(deck.grade?.trim()) ||
    (deck.lessonPurpose && deck.lessonPurpose !== "lesson") ||
    deck.assessmentDraft
  )
    return [];
  const out = [];
  deck.slides.forEach((s, index) => {
    if (
      s._overflowContinuation ||
      s.type !== "content" ||
      s.assessmentPhaseType ||
      s.assessmentProtected ||
      s.alignment?.kind !== "model" ||
      s.modelStage !== "i_do" ||
      s.learnerTask?.required ||
      s.learnerTask?.question ||
      s.table?.rows?.length
    )
      return;
    const texts = [
      s.worked?.task,
      s.example,
      s.title,
      ...(s.bullets || []),
    ].filter(Boolean);
    const formula =
      /^(?:(?:example|calculate|solve|work out|model|find)\s*:?\s*)?(0|[1-9]\d{0,3}|[1-9],\d{3})\s*([+−-])\s*(0|[1-9]\d{0,3}|[1-9],\d{3})(?:\s*=\s*(\?|[\d,]+)?)?\s*[?.]?$/i;
    const matches = texts.map((t) => t.trim().match(formula)).filter(Boolean);
    if (
      matches.length !== 1 ||
      texts.some((t) =>
        /\b(?:quiz|test|your turn|independent|exit ticket|try yourself)\b/i.test(
          t,
        ),
      )
    )
      return;
    const [, a, op, b, given] = matches[0],
      num = (s) => Number(s.replaceAll(",", ""));
    if (
      texts.some((t) => t.trim() !== matches[0][0] && /\d\s*[+−-]\s*\d/.test(t))
    )
      return;
    if (op !== "+" && num(a) < num(b)) return;
    const plan = worked(num(a), op === "+" ? "+" : "-", num(b));
    if (given && given !== "?" && num(given) !== plan.answer) return;
    out.push({ index, ...plan });
  });
  return out;
}
module.exports = { worked, candidates };
