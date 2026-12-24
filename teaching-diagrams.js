// Curated editable diagrams use explicit anchors. Never infer object coordinates
// in a photograph, an uploaded diagram, or an arbitrary generated SVG.
const { detectLabelledDiagram } = require("./concept-diagram");
const { lines } = require("./teaching-steps");
const box = (x, y, w, h, fill, shape = "rect", rotate = 0) => ({
  x,
  y,
  w,
  h,
  fill,
  shape,
  rotate,
});
const oval = (x, y, w, h, c, r) => box(x, y, w, h, c, "ellipse", r);
const caption = (x, y, w, h, text, size, color, fill) => ({
  x,
  y,
  w,
  h,
  text,
  size,
  color,
  fill,
});
const wire = (x1, y1, x2, y2, color, weight = 3) => ({
  shape: "line",
  x: Math.min(x1, x2),
  y: Math.min(y1, y2),
  w: Math.abs(x1 - x2),
  h: Math.abs(y1 - y2),
  flipH: x2 < x1,
  flipV: y2 < y1,
  line: color,
  weight,
});
function plant(base) {
  base.push(
    box(54, 417, 444, 102, "F4E3CF", "roundRect"),
    box(265, 211, 14, 231, "287253", "roundRect"),
  );
  for (const [x, y] of [
    [126, 484],
    [186, 501],
    [272, 507],
    [369, 493],
    [410, 463],
  ]) {
    base.push(
      wire(272, 436, x, y, "955E36", 5),
      wire(
        (272 + x) / 2,
        (436 + y) / 2,
        (272 + x) / 2 - 19,
        (436 + y) / 2 + 28,
        "955E36",
        3,
      ),
    );
  }
  base.push(
    oval(131, 277, 151, 59, "39815C", 26),
    oval(263, 299, 146, 62, "69A95F", -25),
  );
  base.push(
    wire(272, 340, 154, 280, "C3DB91"),
    wire(272, 362, 384, 306, "D0E7AA"),
  );
  for (let i = 0; i < 8; i++) {
    const angle = (i * Math.PI) / 4;
    base.push(
      oval(
        252 + Math.cos(angle) * 50,
        173 + Math.sin(angle) * 50,
        40,
        67,
        i % 2 ? "DB664E" : "EA886B",
        90 + i * 45,
      ),
    );
  }
  base.push(oval(237, 171, 70, 70, "EAB136"), oval(247, 181, 50, 50, "FEDB76"));
  return [
    ["Flower", 303, 193, 149, "Which part helps the plant make seeds?"],
    ["Leaf", 364, 319, 263, "Where does the plant take in light?"],
    ["Stem", 272, 391, 379, "Which part supports the leaves?"],
    ["Roots", 345, 479, 485, "Which part takes up water from the soil?"],
  ];
}
function cell(base, plantCell) {
  if (plantCell) {
    base.push(
      box(51, 134, 449, 378, "3A7556", "roundRect"),
      box(63, 146, 425, 354, "DCEBBD", "roundRect"),
      box(77, 160, 397, 326, "579F80", "roundRect"),
      box(82, 165, 387, 316, "E9F4DE", "roundRect"),
    );
    base.push(
      oval(232, 255, 208, 178, "8BBFD5"),
      oval(238, 261, 196, 166, "CDEBF0"),
    );
    for (const [x, y] of [
      [124, 199],
      [239, 187],
      [354, 202],
      [142, 433],
      [318, 442],
    ]) {
      base.push(
        oval(x, y, 66, 28, "348659"),
        oval(x + 10, y + 7, 46, 14, "85C877"),
      );
    }
  } else {
    base.push(
      oval(55, 128, 430, 389, "9D4260"),
      oval(62, 135, 416, 375, "F9E0DC"),
    );
    for (const [x, y] of [
      [154, 206],
      [263, 190],
      [316, 415],
      [150, 395],
    ]) {
      base.push(
        oval(x, y, 77, 37, "D97641"),
        oval(x + 5, y + 5, 67, 27, "FFC982"),
      );
      for (let k = 0; k < 4; k++)
        base.push(
          wire(x + 14 + 12 * k, y + 8, x + 19 + 12 * k, y + 25, "A84434", 2.5),
        );
    }
  }
  const cx = plantCell ? 162 : 247,
    cy = 315;
  base.push(
    oval(cx - 56, cy - 56, 112, 112, "775DA6"),
    oval(cx - 48, cy - 48, 96, 96, "B8A8E4"),
    oval(cx - 22, cy - 16, 40, 40, "634B8E"),
  );
  return plantCell
    ? [
        [
          "Cell wall",
          492,
          162,
          133,
          "Which structure gives this cell extra support?",
        ],
        ["Chloroplast", 387, 216, 220, "Where does photosynthesis take place?"],
        [
          "Nucleus",
          193,
          300,
          291,
          "Where is most of the genetic material stored?",
        ],
        [
          "Vacuole",
          386,
          376,
          391,
          "Which large compartment contains cell sap?",
        ],
        [
          "Cell membrane",
          471,
          443,
          478,
          "What controls what enters and leaves the cell?",
        ],
      ]
    : [
        ["Cell membrane", 424, 190, 159, "What surrounds the cell?"],
        [
          "Nucleus",
          275,
          300,
          271,
          "Where is most of the genetic material stored?",
        ],
        [
          "Cytoplasm",
          339,
          366,
          368,
          "What surrounds the organelles inside the cell?",
        ],
        [
          "Mitochondria",
          355,
          432,
          465,
          "Where does most aerobic respiration occur?",
        ],
      ];
}
function water(base) {
  // A continuous ocean surface beneath a cloud. Arrows trace one route
  // through the cycle. The water vapour itself is invisible.
  base.push(
    box(0, 86, 1000, 476.5, "E5F3F6"),
    box(0, 434, 1000, 128.5, "8AC8D7"),
  );
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5;
    base.push(
      wire(
        119 + Math.cos(a) * 60,
        193 + Math.sin(a) * 60,
        119 + Math.cos(a) * 76,
        193 + Math.sin(a) * 76,
        "D6922B",
        5,
      ),
    );
  }
  base.push(oval(69, 143, 100, 100, "F6BF4E"), oval(81, 155, 76, 76, "FFDA75"));
  for (const [x, y, w, h] of [
    [364, 184, 120, 85],
    [407, 144, 126, 123],
    [488, 159, 117, 101],
    [530, 193, 110, 76],
  ]) {
    base.push(oval(x, y, w, h, "FFFFFF"));
  }
  base.push(box(419, 220, 167, 49, "FFFFFF"));
  for (let x = 13; x < 930; x += 92)
    base.push(
      box(x, 454, 58, 6, "D4F1F3", "roundRect"),
      box(x + 19, 514, 54, 5, "B7E5EC", "roundRect"),
    );
  const up = "18627E";
  const arrow = (x, y, u, v) => {
    const a = Math.atan2(v - y, u - x);
    base.push(wire(x, y, u, v, up, 6));
    for (const r of [-0.55, 0.55])
      base.push(
        wire(u, v, u - 20 * Math.cos(a + r), v - 20 * Math.sin(a + r), up, 6),
      );
  };
  arrow(241, 415, 349, 257);
  arrow(649, 253, 758, 416);
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 3; j++)
      base.push(
        wire(
          520 + 26 * i,
          287 + j * 41,
          511 + 26 * i,
          312 + j * 41,
          "3B81AD",
          4,
        ),
      );
  const steps = [
    [
      "Evaporation",
      22,
      298,
      "How does energy from sunlight change liquid water?",
      "Water vapour is invisible. How could you tell that water had evaporated?",
    ],
    [
      "Condensation",
      345,
      98,
      "What happens as water vapour cools?",
      "What are the tiny droplets in a cloud made of?",
    ],
    [
      "Precipitation",
      669,
      298,
      "What happens when drops grow heavy enough to fall?",
      "What other forms can precipitation take?",
    ],
    [
      "Collection",
      345,
      467,
      "Where could falling water gather?",
      "Can the same water return to a cloud? Explain how.",
    ],
  ];
  const frames = [
    { objects: base, prompt: "Trace one journey a drop of water could take." },
  ];
  for (const [name, x, y, ask, explain] of steps) {
    frames.push({
      prompt: ask,
      objects: [caption(x, y, 309, 54, "?", 23, "16473E", "F8DF9B")],
    });
    frames.push({
      prompt: explain,
      objects: [caption(x, y, 309, 54, name, 20, "FFFFFF", "16566C")],
    });
  }
  return frames;
}
function labelled(title, key) {
  if (
    !oneTitle(title) ||
    !["plant-parts", "plant-cell", "animal-cell", "water-cycle"].includes(key)
  )
    return null;
  const base = [
    box(0, 0, 1000, 562.5, "FFFCF4"),
    box(0, 0, 1000, 86, "124B42"),
    caption(25, 11, 950, 63, title, 25, "FFFFFF"),
  ];
  if (key === "water-cycle")
    return {
      kind: "Label the diagram",
      task: title,
      steps: [key],
      frames: water(base),
    };
  const parts =
    key === "plant-parts" ? plant(base) : cell(base, key === "plant-cell");
  const frames = [
    {
      objects: base,
      prompt: "Which parts can you identify before the labels appear?",
    },
  ];
  parts.forEach(([name, x, y, row, prompt], i) => {
    const label = caption(606, row - 30, 351, 60, name, 21, "143F39", "DDEFE5");
    frames.push({
      prompt,
      objects: [
        wire(x, y, 606, row, "32596A", 2.7),
        oval(x - 10, y - 10, 20, 20, "FFFFFF"),
        oval(x - 7, y - 7, 14, 14, "153D38"),
        caption(606, row - 30, 351, 60, "?", 22, "16473E", "F8DF9B"),
      ],
    });
    frames.push({
      prompt:
        i === parts.length - 1
          ? "Choose two parts. How do their functions connect?"
          : "How would you describe its function?",
      objects: [label],
    });
  });
  return { kind: "Label the diagram", task: title, steps: [key], frames };
}
function oneTitle(t) {
  return lines(t, 35)?.length === 1;
}
function detectDiagram(s) {
  if (
    s.visual?.type !== "diagram" ||
    s.bullets?.length ||
    s.example ||
    s.worked?.task ||
    s.worked?.steps?.length ||
    s.vocab?.length ||
    s.teachingVocabulary?.length ||
    s.shortcuts?.length
  )
    return null;
  const title = s.title.trim(),
    key = detectLabelledDiagram(title);
  if (
    !/^(?:(?:the|a|an) )?(?:parts of (?:a |the )?plant|plant parts|plant cell|animal cell|water cycle|hydrological cycle)(?: diagram)?$/i.test(
      title,
    )
  )
    return null;
  if (!key) return null;
  const plan = labelled(title, key);
  if (!plan) return null;
  const names = plan.frames
    .slice(1)
    .flatMap((f) =>
      f.objects
        .filter((o) => o.text && o.text !== "?")
        .map((o) => o.text.toLowerCase()),
    );
  if (s.visual.items?.some((v) => !names.includes(v.trim().toLowerCase())))
    return null;
  return plan;
}
module.exports = { detectDiagram, labelled };
