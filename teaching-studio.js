// All artwork is made of editable PowerPoint primitives. Build each layer
// in the frame that introduces it so the portable export also reveals it.
const { fit: fitBounds, units } = require("./teaching-fit");
// Check the cumulative view, including older reveals. Only applied to new
// editorial layouts, never to models that deliberately cover previous digits.
function fit(frames) {
  if (!fitBounds(frames)) return null;
  const occupied = [];
  for (const { objects } of frames)
    for (const o of objects) {
      if (!o.text) continue;
      const line = o.size / 0.72;
      if (o.h + 0.01 < line || o.size < 12) return null;
      const width = Math.min(o.w, units(o.text) * line);
      const left = o.align === "left" ? o.x : o.x + (o.w - width) / 2;
      const top = o.y + (o.h - line) / 2;
      const area = { left, top, right: left + width, bottom: top + line };
      if (
        occupied.some(
          (r) =>
            area.left < r.right - 1 &&
            area.right > r.left + 1 &&
            area.top < r.bottom - 1 &&
            area.bottom > r.top + 1,
        )
      )
        return null;
      occupied.push(area);
    }
  return frames;
}
const ink = "142F41",
  white = "FFFFFF",
  jade = "006955",
  coral = "AE402D",
  gold = "FFC85E",
  paper = "FFF9EC",
  blue = "225594";
const box = (x, y, w, h, fill, shape, rotate) => ({
  x,
  y,
  w,
  h,
  fill,
  shape,
  rotate,
});
const oval = (x, y, w, h, c, a) =>
  box(x - w / 2, y - h / 2, w, h, c, "ellipse", a);
const circle = (x, y, d, c) => oval(x, y, d, d, c);
const round = (x, y, w, h, c, a) => box(x, y, w, h, c, "roundRect", a);
const txt = (
  text,
  x,
  y,
  w,
  h,
  size,
  color = ink,
  align = "center",
  font = "Arial",
  bold = true,
) => ({ text: String(text), x, y, w, h, size, color, align, font, bold });
const rule = (x, y, u, v, line, weight = 4) => ({
  shape: "line",
  x: Math.min(x, u),
  y: Math.min(y, v),
  w: Math.abs(u - x),
  h: Math.abs(v - y),
  flipH: x > u,
  flipV: y > v,
  line,
  weight,
});
const arrow = (x, y, c) => [
  rule(x - 32, y, x + 30, y, c, 6),
  rule(x + 13, y - 17, x + 30, y, c, 6),
  rule(x + 13, y + 17, x + 30, y, c, 6),
];
function heading(title, bg, fg, accent) {
  return [
    box(0, 0, 1000, 562.5, bg),
    round(47, 32, 9, 48, accent),
    txt(title, 76, 16, 875, 76, 32, fg, "left", "Georgia"),
  ];
}
function cloud(x, y) {
  return [
    oval(x, y, 116, 31, white),
    circle(x - 20, y - 10, 44, white),
    circle(x + 12, y - 19, 64, white),
  ];
}
function organism(key, x) {
  const a = [oval(x, 341, 161, 20, "83BB83")];
  const eye = (x, y) => [circle(x, y, 12, ink), circle(x + 1, y - 2, 4, white)];
  switch (key) {
    case "grass":
      for (let i = -3; i <= 3; i++)
        a.push(
          oval(
            x + i * 16,
            291 + Math.abs(i) * 6,
            19,
            112 - Math.abs(i) * 5,
            i % 2 ? "248452" : "12633E",
            i * 12,
          ),
        );
      for (const dx of [-60, 31])
        a.push(
          rule(x + dx, 335, x + dx, 284, jade, 3),
          circle(x + dx, 278, 17, white),
          circle(x + dx, 278, 8, gold),
        );
      break;
    case "leaves":
      a.push(rule(x - 58, 336, x + 48, 216, jade, 6));
      for (let i = 0; i < 3; i++)
        a.push(
          oval(x - 48 + i * 33, 280 - i * 32, 40, 76, "188353", 325),
          oval(x + 2 + i * 33, 320 - i * 32, 76, 37, "3FA654", 345),
        );
      break;
    case "caterpillar":
      for (let i = 0; i < 5; i++)
        a.push(
          oval(x - 66 + i * 31, 330, 19, 15, ink),
          circle(
            x - 66 + i * 31,
            304 - Math.sin(i) * 13,
            52,
            i % 2 ? "609A2C" : "91BE39",
          ),
        );
      a.push(
        rule(x - 64, 245, x - 76, 212, ink),
        rule(x - 53, 246, x - 46, 212, ink),
        circle(x - 76, 212, 10, ink),
        circle(x - 46, 212, 10, ink),
        circle(x - 63, 263, 69, "95BF36"),
        ...eye(x - 77, 256),
        ...eye(x - 53, 256),
        oval(x - 66, 276, 10, 6, ink),
      );
      break;
    case "blue tit":
      a.push(
        rule(x - 25, 309, x - 22, 341, ink),
        rule(x + 6, 310, x + 10, 341, ink),
        oval(x + 57, 294, 125, 23, blue, 25),
        oval(x, 268, 139, 114, "FFCA4D"),
        oval(x + 28, 266, 98, 57, "3878A1", 17),
        oval(x - 80, 221, 53, 14, ink),
        circle(x - 45, 218, 85, ink),
        oval(x - 46, 201, 78, 45, "357FA5"),
        oval(x - 49, 230, 66, 40, white),
        ...eye(x - 64, 220),
      );
      break;
    case "algae":
      for (let k = -2; k <= 2; k++) {
        for (let j = 0; j < 4; j++)
          a.push(
            oval(
              x + k * 25 + Math.sin(j) * 11,
              327 - j * 22,
              19,
              37,
              j % 2 ? "197449" : "428A32",
              j % 2 ? 22 : 336,
            ),
          );
      }
      a.push(
        oval(x, 338, 162, 15, "428B9A"),
        oval(x + 35, 347, 111, 8, "428B9A"),
      );
      break;
    case "snail":
      a.push(
        oval(x, 324, 168, 36, "B57848"),
        oval(x - 60, 296, 43, 72, "C58654", 334),
        circle(x + 16, 268, 105, "944229"),
        circle(x + 16, 268, 80, gold),
        circle(x + 16, 268, 58, "B55B2D"),
        circle(x + 16, 268, 35, gold),
        circle(x + 16, 268, 17, "944229"),
      );
      for (const dx of [-15, 10])
        a.push(
          rule(x - 68 + dx, 285, x - 75 + dx, 245, ink),
          ...eye(x - 75 + dx, 245),
        );
      break;
    case "duck":
      a.push(
        oval(x + 12, 291, 157, 96, "E6AA40"),
        oval(x + 21, 288, 102, 64, "FFDB76", 350),
        circle(x - 45, 239, 84, "FFCC54"),
        oval(x - 94, 249, 57, 19, "CE5321"),
        ...eye(x - 57, 232),
        oval(x + 9, 339, 164, 12, "438F99"),
      );
      break;
    case "frog":
      a.push(
        oval(x, 302, 128, 75, "428434"),
        oval(x, 299, 82, 67, "D3E598"),
        oval(x, 266, 151, 71, "529A42"),
      );
      for (const dx of [-43, 43])
        a.push(
          circle(x + dx, 236, 46, "529A42"),
          circle(x + dx, 234, 31, white),
          ...eye(x + dx, 234),
          oval(x + dx, 332, 56, 15, "408137"),
        );
      a.push(oval(x, 278, 65, 7, ink));
      break;
    case "snake":
      a.push(
        oval(x + 15, 316, 143, 48, "277556"),
        oval(x + 25, 293, 106, 51, "519946"),
        oval(x - 12, 270, 43, 107, "277556", 338),
        oval(x - 41, 226, 93, 57, "39854F"),
        circle(x - 52, 219, 19, white),
        ...eye(x - 52, 219),
        rule(x - 82, 239, x - 104, 246, coral, 4),
        rule(x - 104, 246, x - 114, 242, coral, 3),
        rule(x - 104, 246, x - 111, 255, coral, 3),
      );
      for (const j of [-1, 0, 1])
        a.push(circle(x + 15 + j * 32, 319, 12, gold));
      break;
    case "cricket":
      a.push(
        oval(x + 12, 290, 132, 53, "537538", 14),
        oval(x + 23, 281, 121, 32, "77A34C", 12),
        circle(x - 53, 271, 56, "365932"),
        circle(x - 60, 262, 19, white),
        ...eye(x - 60, 262),
        rule(x - 63, 249, x - 100, 199, ink, 3),
        rule(x - 56, 252, x - 66, 188, ink, 3),
      );
      for (let j = 0; j < 2; j++)
        a.push(rule(x - 35 + j * 24, 302, x - 56 + j * 24, 335, ink, 5));
      a.push(
        rule(x - 1, 301, x + 23, 248, ink, 10),
        rule(x + 23, 248, x + 78, 334, ink, 6),
      );
      break;
    case "rabbit":
      a.push(
        circle(x + 72, 292, 41, white),
        oval(x + 14, 289, 136, 104, "AE785C"),
        oval(x + 28, 302, 79, 73, "D5A780"),
        oval(x + 7, 335, 76, 19, "F7D5AB"),
        oval(x - 44, 302, 24, 84, "E7BA8F", 10),
      );
      for (const dx of [-14, 18])
        a.push(
          oval(x - 45 + dx, 194, 31, 118, "B1775B", dx * 0.72),
          oval(x - 45 + dx, 194, 15, 90, "FFCCAB", dx * 0.72),
        );
      a.push(
        oval(x - 50, 245, 99, 87, "D5A780"),
        oval(x - 77, 263, 55, 36, "FFF1D7"),
        ...eye(x - 67, 237),
        oval(x - 102, 255, 14, 10, ink),
        rule(x - 92, 269, x - 119, 266, ink, 2),
        rule(x - 92, 274, x - 115, 278, ink, 2),
      );
      break;
    case "fox":
      a.push(
        oval(x + 78, 283, 60, 135, "DC5623", 32),
        oval(x + 102, 244, 46, 60, "FFF2DB", 31),
        oval(x + 4, 280, 107, 128, "EB6524", 335),
        oval(x - 19, 287, 57, 106, "FFF0D2", 340),
        oval(x - 39, 307, 23, 75, "E9621F"),
        oval(x - 38, 338, 31, 11, ink),
      );
      for (const side of [-1, 1])
        a.push(
          oval(x - 39 + side * 40, 195, 43, 89, "C94920", side * 22),
          oval(x - 39 + side * 40, 196, 23, 57, ink, side * 22),
        );
      a.push(
        oval(x - 39, 228, 135, 96, "F77127"),
        oval(x - 70, 246, 76, 36, "FFF1D7", 25),
        oval(x - 9, 246, 76, 36, "FFF1D7", 335),
        ...eye(x - 65, 224),
        ...eye(x - 17, 224),
        oval(x - 41, 250, 21, 15, ink),
      );
      break;
    default:
      return null;
  }
  return a;
}
function habitat(title, steps, frames) {
  if (steps.length !== 3 && steps.length !== 4) return false;
  const small = steps.length === 4,
    pitch = small ? 244 : 317,
    first = small ? 134 : 178;
  const animals = steps.map((s, i) =>
    organism(s.toLowerCase(), first + i * pitch),
  );
  if (animals.includes(null)) return false;
  frames[0].objects = [
    ...heading(title, "DBF3F5", ink, jade),
    circle(845, 101, 94, "FFCF65"),
    ...cloud(891, 125),
    ...cloud(319, 149),
    oval(279, 341, 558, 181, "ADDBC6"),
    oval(716, 356, 568, 173, "B4E1BB"),
    box(0, 323, 1000, 128, "C7E8A4"),
    box(0, 451, 1000, 111.5, "123F39"),
  ];
  animals.forEach((a, i) => {
    const x = first + i * pitch;
    const shrink = (o, k, c, cy) => ({
      ...o,
      x: c + k * (o.x - c),
      y: cy + k * (o.y - cy),
      w: o.w * k,
      h: o.h * k,
      ...(o.weight ? { weight: o.weight * k } : {}),
    });
    const arr = x - pitch / 2 - (small ? 8 : 18);
    frames[i + 1].objects = [
      ...(small ? a.map((o) => shrink(o, 0.76, x, 338)) : a),
      txt(steps[i], x - pitch * 0.44, 359, pitch * 0.88, 68, 24, ink),
      ...(i
        ? arrow(arr, 275, ink).map((o) => shrink(o, small ? 0.7 : 1, arr, 275))
        : []),
    ];
  });
  Object.assign(frames.at(-1).objects[0], {
    x: 36,
    y: 463,
    w: 928,
    h: 83,
    fill: undefined,
    color: white,
  });
  return true;
}
function system(title, steps, frames) {
  const s = steps.join("|").toLowerCase();
  const example = {
    "type a letter|read the key|show the letter": ["A", "A"],
    "enter 2 + 3|add numbers|display 5": ["2 + 3", "5"],
    "scan a code|find item|show price": ["", ""],
  }[s];
  if (!example) return false;
  const base = (frames[0].objects = heading(title, "10283F", white, "5ED8BB"));
  for (let i = 0; i < 3; i++) {
    const x = 182 + i * 318,
      c = ["73DCD0", "FFBF70", "A3CFFF"][i];
    base.push(
      txt(["Input", "Process", "Output"][i], x - 142, 110, 284, 48, 21, c),
      circle(x, 277, 208, "1B3A54"),
    );
    const a = (frames[i + 1].objects = i ? arrow(x - 159, 276, c) : []);
    if (!i) {
      a.push(
        round(x - 78, 224, 156, 116, "77B8C9"),
        round(x - 78, 215, 156, 116, white),
      );
      if (example[0]) a.push(txt(example[0], x - 73, 217, 146, 112, 34));
      else
        for (let j = 0; j < 17; j++)
          a.push(box(x - 62 + j * 7, 237, j % 3 ? 5 : 2, 73, ink));
    } else if (i === 1) {
      for (let j = -2; j <= 2; j++)
        a.push(
          round(x + j * 25 - 4, 189, 8, 172, c),
          round(x - 86, 273 + j * 25, 172, 8, c),
        );
      a.push(
        round(x - 67, 208, 134, 134, c),
        round(x - 55, 220, 110, 110, "10283F"),
      );
      for (let j = 0; j < 9; j++)
        a.push(
          circle(
            x - 28 + (j % 3) * 28,
            247 + 28 * Math.floor(j / 3),
            13,
            j % 2 ? c : white,
          ),
        );
    } else {
      a.push(
        round(x - 12, 311, 24, 39, c),
        round(x - 47, 342, 94, 9, c),
        round(x - 92, 208, 184, 115, c),
        round(x - 83, 217, 166, 97, white),
      );
      if (example[1]) a.push(txt(example[1], x - 82, 218, 164, 94, 42, blue));
      else
        a.push(
          round(x - 52, 244, 104, 43, jade),
          ...[-1, 0, 1].map((k) => circle(x + k * 23, 265, 10, white)),
        );
    }
    a.push(txt(steps[i], x - 150, 398, 300, 96, 21, white));
  }
  return true;
}
function compound(title, steps, f) {
  const [a, b] = steps[0].split(" = ")[0].split(" + ");
  const sky = "E2F2FF",
    base = (f[0].objects = heading(title, sky, ink, blue));
  if (a === "rain" && b === "bow") {
    base.push(...cloud(860, 90), txt(a + " + " + b, 50, 93, 900, 59, 22));
    const left = (f[1].objects = [...cloud(163, 229)]);
    for (let j = 0; j < 7; j++)
      left.push(
        rule(
          123 + j * 15,
          257 + 16 * (j % 2),
          113 + j * 15,
          278 + 16 * (j % 2),
          "2C76B0",
          6,
        ),
      );
    left.push(txt(a, 35, 334, 252, 65, 31, blue));
    f[2].objects = [
      txt("+", 282, 241, 65, 70, 37),
      oval(422, 244, 108, 68, "C6414D", 29),
      oval(510, 244, 108, 68, "C6414D", 331),
      oval(421, 245, 69, 33, "8B273D", 29),
      oval(511, 245, 69, 33, "8B273D", 331),
      round(445, 224, 42, 45, "EE686A"),
      txt(b, 345, 334, 242, 65, 31, coral),
    ];
    const arc = (f[3].objects = [txt("=", 571, 241, 64, 70, 37)]);
    ["E55848", "FF9D32", "FFCF4C", "27AD77", "307FC0", "7155A1", sky].forEach(
      (c, i) => arc.push(circle(797, 303, 272 - 32 * i, c)),
    );
    arc.push(
      box(660, 303, 274, 138, sky),
      ...cloud(687, 306),
      ...cloud(898, 306),
      txt(steps[0], 33, 440, 934, 91, 34, ink, "center", "Georgia"),
    );
  } else {
    base.push(txt(a + " + " + b, 50, 105, 900, 80, 31));
    f[1].objects = [
      round(68, 205, 391, 119, "BBDFF3"),
      txt(a, 76, 205, 375, 119, 31, blue),
    ];
    f[2].objects = [
      txt("+", 459, 205, 82, 119, 35),
      round(541, 205, 391, 119, "FFE0AC"),
      txt(b, 549, 205, 375, 119, 31, coral),
    ];
    f[3].objects = [
      txt(steps[0], 38, 371, 924, 124, 35, ink, "center", "Georgia"),
    ];
  }
}
function score(title, steps, f) {
  const base = (f[0].objects = heading(title, "241C42", white, "FFA790"));
  const beats = steps[0].split(" ");
  f[0].beats = beats;
  base.push(rule(129, 262, 871, 262, "766999", 3));
  beats.forEach((beat, i) => {
    const x = 155 + 230 * i,
      play = beat.toLowerCase() === "clap";
    base.push(
      txt(i + 1, x - 45, 101, 90, 64, 22, white),
      circle(x, 262, 168, "423563"),
    );
    const a = (f[i + 1].objects = [
      circle(x, 262, 158, play ? "FCAD8D" : "C1B2EE"),
    ]);
    if (play)
      for (let k = -3; k <= 3; k++) {
        const h = [85, 48, 69, 23][Math.abs(k)];
        a.push(round(x + 14 * k - 4, 262 - h / 2, 8, h, "352554"));
      }
    else
      a.push(
        round(x - 24, 229, 16, 66, "352554"),
        round(x + 8, 229, 16, 66, "352554"),
      );
    a.push(txt(beat, x - 101, 355, 202, 60, 24, white));
  });
  f[5].objects = [txt(steps[0], 27, 440, 946, 88, 28, "FFCFA1")];
}
function devices(title, items, f) {
  const base = f[0].objects,
    icons = base.slice(3);
  const out = (f[0].objects = heading(title, "F3F5FA", ink, blue));
  const n = items.length,
    pitch = 440 / n;
  for (let i = 0; i < n; i++) {
    const cy = 103 + pitch * (i + 0.5),
      y = 103 + i * pitch;
    const inRow = icons.filter((o) => o.y >= y - 1 && o.y < y + pitch - 1);
    const x = n === 4 ? 54 + 468 * (i % 2) : 55,
      top = n === 4 ? 112 + 212 * Math.floor(i / 2) : y;
    const wide = n !== 4;
    const h = wide ? pitch : 193,
      mid = top + h / 2,
      scale = wide ? 1.18 : 1.05;
    out.push(
      circle(
        x + 59,
        mid,
        wide ? 134 : 125,
        ["D1EAE3", "FFE1B7", "DFDFFB", "D4E8F9"][i],
      ),
    );
    for (const o of inRow.slice(1))
      out.push({
        ...o,
        x: x + 59 + (o.x - 118) * scale,
        y: mid + (o.y - cy) * scale,
        w: o.w * scale,
        h: o.h * scale,
      });
    const key = f[i * 2 + 1],
      description = f[i * 2 + 2],
      text = description.objects
        .slice(1)
        .map((o) => o.text)
        .join(" ");
    const w = wide ? 703 : 303,
      rows = wrap(text, w, wide ? 18 : 16);
    if (!rows || rows.length > 3) return false;
    const topText = mid - (49 + rows.length * 31) / 2;
    key.objects = [
      txt(key.objects[0].text, x + 146, topText, w, 48, 22, blue, "left"),
    ];
    description.objects = rows.map((line, k) =>
      txt(
        line,
        x + 146,
        topText + 49 + k * 31,
        w,
        31,
        wide ? 18 : 16,
        ink,
        "left",
        "Arial",
        false,
      ),
    );
  }
  return true;
}
function wrap(value, w, size) {
  const out = [];
  // Keep a measurement together, including the punctuation after its unit.
  for (const word of value
    .replace(/(\d) +(cm|mL|mm|kg|km|m|g|L)\b/g, "$1\u00a0$2")
    .split(/[ \t\n]+/)
    .map((t) => t.replaceAll("\u00a0", " "))) {
    const candidate = out.length ? out.at(-1) + " " + word : word;
    if ((units(word) * size) / 0.72 > w * 0.95) return null;
    if (!out.length || (units(candidate) * size) / 0.72 > w * 0.95)
      out.push(word);
    else out[out.length - 1] = candidate;
  }
  return out;
}
function maths(kind, title, f) {
  const base = f[0].objects;
  base.splice(0, 3, ...heading(title, paper, ink, coral));
  if (kind === "Clock" || kind === "Coordinates") {
    const time = kind === "Clock";
    base.splice(1, 0, box(541, 0, 459, 562.5, "15324A"));
    Object.assign(
      base.find((o) => o.text === title),
      { w: 448, size: 29 },
    );
    for (const frame of f.slice(1)) {
      const row = frame.objects.at(-1);
      if (time && frame === f.at(-1))
        Object.assign(row, {
          x: 562,
          w: 416,
          size: 54,
          y: 346,
          color: gold,
          fill: undefined,
        });
      else {
        const c = row.fill === "953F25" ? "FFAE8A" : time ? "79E1C3" : "8AD4FF";
        Object.assign(row, {
          fill: undefined,
          x: 651,
          w: 310,
          align: "left",
          size: 23,
          color: white,
        });
        frame.objects.push(circle(603, row.y + row.h / 2, 27, c));
      }
    }
    if (!time)
      Object.assign(base.at(-1), {
        fill: undefined,
        x: 558,
        w: 425,
        color: gold,
        size: 42,
      });
  } else {
    const n = base[3];
    Object.assign(n, { y: 92, h: 78, size: 38, color: ink });
    base.slice(4).forEach((o, i) => {
      const accent = ["20527A", "006955", "81365E", "974220", "4A4785"][i];
      Object.assign(o, { fill: undefined, color: accent });
      const [digit, value] = f[i + 1].objects;
      Object.assign(digit, { fill: undefined, color: ink, size: 45 });
      Object.assign(value, { fill: undefined, color: accent, size: 23 });
      base.push(round(o.x + 14, 244, o.w - 28, 5, accent));
    });
    Object.assign(f.at(-1).objects[0], {
      fill: undefined,
      color: ink,
      size: 31,
    });
    base.push(box(0, 450, 1000, 112.5, "FBE7BB"));
  }
}
// Event nodes are ordered, not plotted on an elapsed-time scale.
function chronology(title, events, f) {
  if (events.length < 2 || events.length > 4 || f.length !== events.length + 1)
    return false;
  f[0].objects = heading(title, "FAF2E1", "452F29", coral);
  const pitch = 930 / events.length;
  for (const [i, [date, event]] of events.entries()) {
    const x = 35 + i * pitch,
      c = i % 2 ? "225B5A" : "8A3B26";
    const lines = paragraph(
      event,
      x + 13,
      274,
      pitch - 26,
      242,
      events.length === 4 ? 18 : 22,
      ink,
      false,
    );
    if (!lines) return false;
    f[i + 1].objects = [
      txt(date, x + 13, 125, pitch - 18, 82, 34, c, "left", "Georgia"),
      rule(x, 239, x + pitch, 239, c, 4),
      circle(x + 32, 239, 31, c),
      circle(x + 32, 239, 13, "FAF2E1"),
      ...lines,
    ];
  }
  return true;
}
function shortcuts(title, items, f) {
  if (items.length > 4 || f.length !== items.length * 2 + 1) return false;
  f[0].objects = heading(title, "E9F3F1", ink, jade);
  const pitch = 435 / items.length;
  for (const [i, [action, keys]] of items.entries()) {
    const y = 102 + pitch * (i + 0.5),
      parts = keys.split(" + ");
    if (parts.length > 3 || parts.some((s) => !s || s.length > 8)) return false;
    f[2 * i + 1].objects = [txt(action, 63, y - 38, 302, 76, 24, ink, "left")];
    const a = (f[2 * i + 2].objects = []),
      w = (555 - 50 * (parts.length - 1)) / parts.length;
    parts.forEach((key, k) => {
      const x = 388 + (50 + w) * k;
      if (k) a.push(txt("+", x - 50, y - 31, 50, 62, 23));
      a.push(
        round(x, y - 32, w, 74, "7D9D9D"),
        round(x, y - 38, w, 74, ink),
        txt(key, x + 6, y - 38, w - 12, 74, 24, white),
      );
    });
  }
  return true;
}

// Retain all source words, teacher prompts and click boundaries. If an
// illustration isn't an exact match, keep the validated diagram instead.
function studio(plan, frames, title) {
  const candidate = structuredClone(frames),
    { kind, steps } = plan;
  switch (kind) {
    case "Timeline":
      if (!chronology(title, steps, candidate)) return frames;
      break;
    case "Shortcuts":
      if (!shortcuts(title, steps, candidate)) return frames;
      break;
    case "Food chain":
      if (!habitat(title, steps, candidate)) return frames;
      break;
    case "Input process output":
      if (!system(title, steps, candidate)) return frames;
      break;
    case "Word building":
      compound(title, steps, candidate);
      break;
    case "Rhythm":
      score(title, steps, candidate);
      break;
    case "Device functions":
      if (!devices(title, steps, candidate)) return frames;
      break;
    case "Place value":
    case "Coordinates":
    case "Clock":
      maths(kind, title, candidate);
      break;
    case "Comparison":
    case "Explanation":
      if (plan.context?.length || frames.length !== steps.length + 1)
        return frames;
      return (
        reading(
          title,
          steps,
          steps.map((_, i) =>
            kind === "Comparison"
              ? ["A", "B"][i]
              : String(i + 1).padStart(2, "0"),
          ),
          null,
          kind,
          frames,
          1,
        ) || frames
      );
    default:
      return frames;
  }
  // Every original cue and answer must remain on its original click.
  const words = (objects) =>
    objects
      .map((o) => o.text || "")
      .join("")
      .replace(/\s/g, "");
  for (const [i, frame] of frames.entries()) {
    if (kind === "Food chain" && i === 0) {
      // Illustrations replace the numeric placeholders.
      if (candidate[0].objects[2].text !== title) return frames;
      continue;
    }
    if (
      (kind === "Input process output" || kind === "Food chain") &&
      i > 0 &&
      i <= steps.length
    ) {
      if (
        !words(candidate[i].objects).includes(steps[i - 1].replace(/\s/g, ""))
      )
        return frames;
      continue;
    }
    if (!words(candidate[i].objects).includes(words(frame.objects)))
      return frames;
  }
  return fit(candidate) || frames;
}

// Pick a composition by reading order and available space, never by truncation.
function paragraph(s, x, y, w, h, size, c, bold = true) {
  for (let pt = size; pt >= 17; pt--) {
    const rows = wrap(s, w, pt),
      line = pt * 1.78;
    if (rows && rows.length * line <= h)
      return rows.map((t, i) =>
        txt(
          t,
          x,
          y + (h - rows.length * line) / 2 + i * line,
          w,
          line,
          pt,
          c,
          "left",
          "Arial",
          bold,
        ),
      );
  }
  return null;
}
const palettes = {
  Mathematics: ["163A53", "FBD073", "F9F4E9"],
  English: ["52305C", "FFB9A0", "FFF7EF"],
  Science: ["10463F", "B1E483", "F2F8EE"],
  Geography: ["174566", "A7E2CD", "F4F6EA"],
  History: ["683624", "FFD695", "F8F0E1"],
  ICT: ["1C3159", "80E4D2", "F1F6FA"],
  Music: ["332352", "F8BC91", "FAF1FF"],
  "Art and Design": ["752E46", "FAC777", "FFF4E2"],
  "Physical Education": ["123D49", "C6EA78", "EDFAF2"],
  Languages: ["303D74", "FED080", "F4F1FD"],
};
function reading(title, items, labels, subject, format, frames, offset = 0) {
  const [dark, bright, bg] = palettes[subject] || [ink, gold, paper];
  const out = frames.map((f) => ({ ...f, objects: [] }));
  const base = out[0].objects;
  const art = items.length === 3 ? model(items) : null;
  if (art) {
    base.push(
      box(0, 0, 1000, 562.5, bg),
      box(0, 0, 425, 562.5, dark),
      txt(title, 42, 25, 346, 71, 23, white, "left", "Georgia"),
    );
    const q = paragraph(items[0], 42, 99, 342, 155, 22, white);
    if (!q) return null;
    out[offset].objects.push(...q, ...art[0]);
    for (let i = 1; i < 3; i++) {
      const y = i === 1 ? 55 : 302;
      const lines = paragraph(
        items[i],
        471,
        y + 48,
        487,
        163,
        24,
        dark,
        i === 2,
      );
      if (!lines) return null;
      out[i + offset].objects.push(
        ...art[i],
        round(471, y, 39, 7, dark),
        txt(labels[i], 527, y - 13, 422, 34, 15, dark, "left"),
        ...lines,
      );
    }
    return fit(out);
  }
  const split =
    items[0].endsWith("?") || ["Evidence", "Trace"].includes(format);
  const columns = ["Compare", "Comparison"].includes(format) && !split;
  const n = items.length;
  if (split && n === 3) {
    base.push(
      box(0, 0, 1000, 562.5, bg),
      box(0, 0, 425, 562.5, dark),
      round(42, 47, 56, 8, bright),
      txt(title, 42, 72, 346, 63, 23, white, "left", "Georgia"),
    );
    const q = paragraph(items[0], 42, 156, 342, 342, 28, white);
    if (!q) return null;
    out[offset].objects.push(...q);
    for (let i = 1; i < 3; i++) {
      const y = i === 1 ? 47 : 301;
      const lines = paragraph(
        items[i],
        473,
        y + 49,
        482,
        164,
        23,
        dark,
        i === 2,
      );
      if (!lines) return null;
      out[i + offset].objects.push(
        round(473, y, 43, 7, dark),
        txt(labels[i], 534, y - 13, 405, 34, 15, dark, "left"),
        ...lines,
      );
    }
  } else if (columns && n >= 2 && n <= 3) {
    base.push(...heading(title, bg, dark, dark));
    const w = 904 / n;
    for (let i = 0; i < n; i++) {
      const x = 48 + w * i;
      const lines = paragraph(
        items[i],
        x + 18,
        202,
        w - 36,
        285,
        n === 2 ? 25 : 21,
        dark,
      );
      if (!lines) return null;
      out[offset + i].objects.push(
        rule(x + 18, 185, x + w - 18, 185, dark, 3),
        txt(labels[i], x + 18, 114, w - 36, 64, 18, dark, "left"),
        ...lines,
      );
    }
  } else {
    base.push(...heading(title, bg, dark, dark));
    const pitch = 434 / n;
    for (let i = 0; i < n; i++) {
      const y = 105 + i * pitch;
      const lines = paragraph(
        items[i],
        233,
        y + 5,
        716,
        pitch - 12,
        n <= 3 ? 22 : 19,
        dark,
        i === n - 1,
      );
      if (!lines) return null;
      const a = out[i + offset].objects;
      if (i === n - 1) a.push(box(0, y, 1000, 562.5 - y, dark));
      else if (i) a.push(rule(54, y, 952, y, "BCCDC6", 1.5));
      a.push(
        txt(
          labels[i],
          48,
          y,
          166,
          pitch,
          17,
          i === n - 1 ? bright : dark,
          "left",
        ),
        ...lines.map((o) => (i === n - 1 ? { ...o, color: white } : o)),
      );
    }
  }
  return fit(out);
}

// Match the supplied facts, never the title alone. Every drawing has a
// separate starting layer, reasoning layer and final layer.
function model(items) {
  const [s, b] = items,
    a = [],
    m = [],
    z = [];
  let match;
  if (
    (match =
      /^A rectangle (?:measures (\d+) cm by (\d+) cm|is (\d+) cm long and (\d+) cm wide)\.$/.exec(
        s,
      ))
  ) {
    const w = +(match[1] || match[3]),
      h = +(match[2] || match[4]);
    if (!w || !h || w > 10 || h > 8 || w / h < 0.35) return;
    const step = Math.min(254 / w, 166 / h),
      x = 226 - (w * step) / 2,
      y = 390 - (h * step) / 2;
    a.push(
      box(x, y, w * step, h * step, "376786"),
      txt(w + " cm", x, y - 51, w * step, 40, 17, white),
      txt(h + " cm", x, y + h * step + 9, w * step, 40, 17, white),
    );
    // Put the vertical measure beside the left edge.
    Object.assign(a.at(-1), { x: x - 80, y: 370, w: 78 });
    if (/unit squares/i.test(b)) {
      for (let i = 0; i < w; i++)
        for (let j = 0; j < h; j++)
          m.push(
            box(
              x + i * step + 1,
              y + j * step + 1,
              step - 2,
              step - 2,
              (i + j) % 2 ? gold : "FFF2C3",
            ),
          );
    } else if (/sides/.test(b))
      m.push(
        rule(x, y, x + w * step, y, gold, 7),
        rule(x, y + h * step, x + w * step, y + h * step, gold, 7),
        rule(x, y, x, y + h * step, "78E5D4", 7),
        rule(x + w * step, y, x + w * step, y + h * step, "78E5D4", 7),
      );
    else return;
  } else if ((match = /^Is an angle of (\d+)° acute or obtuse\?$/.exec(s))) {
    const degrees = +match[1],
      theta = (degrees * Math.PI) / 180;
    if (degrees <= 0 || degrees >= 180 || degrees === 90) return;
    a.push(
      rule(195, 463, 365, 463, white, 6),
      rule(
        195,
        463,
        195 + 157 * Math.cos(theta),
        463 - 157 * Math.sin(theta),
        gold,
        6,
      ),
      circle(195, 463, 15, gold),
    );
    for (let j = 0; j < 8; j++)
      m.push(rule(195, 454 - j * 20, 195, 443 - j * 20, "84DBE2", 3));
    m.push(
      rule(195, 427, 231, 427, "84DBE2", 3),
      rule(231, 427, 231, 463, "84DBE2", 3),
    );
  } else if (s === "A square has five rows of five dots.") {
    for (let j = 0; j < 5; j++)
      for (let i = 0; i < 5; i++)
        (j ? m : a).push(
          circle(129 + i * 42, 304 + j * 42, 27, j % 2 ? "92DADA" : gold),
        );
  } else if (s === "Pick one of three red and two blue beads at random.") {
    for (let j = 0; j < 5; j++)
      a.push(
        circle(78 + j * 68, 385, 54, j < 3 ? "F85352" : "399DFF"),
        circle(72 + j * 68, 378, 11, white),
      );
    m.push(rule(52, 428, 242, 428, gold, 4));
  } else if (s === "Bring two north poles close together. What force acts?") {
    for (let j = 0; j < 2; j++)
      for (let i = 0; i < 2; i++) {
        const x = 43 + j * 190 + i * 73,
          north = i !== j;
        a.push(
          box(x, 367, 73, 67, north ? "CA4836" : blue),
          txt(north ? "N" : "S", x, 367, 73, 67, 23, white),
        );
      }
    m.push(
      ...arrow(320, 325, gold),
      rule(132, 325, 70, 325, gold, 6),
      rule(70, 325, 87, 342, gold, 6),
      rule(70, 325, 87, 308, gold, 6),
    );
  } else if (s === "Fold a square along a diagonal.") {
    a.push(box(124, 292, 182, 182, "C9F1EA"));
    for (let j = 0; j < 9; j++)
      m.push(
        rule(125 + j * 20, 293 + j * 20, 138 + j * 20, 306 + j * 20, ink, 5),
      );
  } else if (s === "A triangle has sides of 5 cm, 5 cm and 6 cm.") {
    a.push(
      rule(66, 477, 216, 277, white, 5),
      rule(216, 277, 366, 477, white, 5),
      rule(66, 477, 366, 477, white, 5),
      txt("6 cm", 145, 480, 142, 40, 17, white),
    );
    for (const [x, sign] of [
      [141, 1],
      [291, -1],
    ])
      m.push(
        rule(x - 14, 377 - 10 * sign, x + 14, 377 + 10 * sign, gold, 6),
        txt("5 cm", x - 48 - sign * 46, 312, 96, 40, 17, gold),
      );
  } else if (
    (match =
      /^A cell in column ([A-E]) and row ([1-5]) holds the number (\d{1,3})\.$/.exec(
        s,
      ))
  ) {
    const col = match[1].charCodeAt(0) - 65,
      row = +match[2] - 1;
    a.push(box(38, 267, 349, 236, white));
    for (let j = 0; j < 5; j++) {
      a.push(
        txt(String.fromCharCode(65 + j), 82 + 61 * j, 268, 61, 38, 15, ink),
        txt(j + 1, 39, 306 + j * 39, 43, 39, 15, ink),
        rule(82 + j * 61, 267, 82 + j * 61, 502, "ADBFCA", 1),
        rule(38, 306 + j * 39, 387, 306 + j * 39, "ADBFCA", 1),
      );
    }
    m.push(
      box(83 + col * 61, 301, 59, 5, coral),
      box(76, 307 + row * 39, 5, 37, coral),
    );
    z.push(
      box(83 + 61 * col, 307 + 39 * row, 59, 37, jade),
      txt(match[3], 82 + 61 * col, 306 + 39 * row, 61, 39, 16, white),
    );
  } else if (
    s === "Which starting colours are used in a traditional school paint wheel?"
  ) {
    for (let i = 0; i < 3; i++) {
      const x = [212, 148, 276][i],
        y = [320, 430, 430][i];
      a.push(circle(x, y, 116, white));
      m.push(circle(x, y, 102, ["DA2839", "FFD230", "215FC6"][i]));
    }
  } else if (s === "What sound starts the word ship?") {
    a.push(txt("ship", 57, 308, 312, 123, 65, white, "center", "Arial"));
    m.push(rule(124, 433, 212, 433, gold, 8));
  } else if (s === "A pirate faces north. Turn right, then move one square.") {
    for (let i = 0; i < 4; i++)
      a.push(rule(79 + i * 90, 303, 79 + i * 90, 483, "6394AC", 2));
    for (let i = 0; i < 3; i++)
      a.push(rule(79, 303 + i * 90, 349, 303 + i * 90, "6394AC", 2));
    a.push(
      circle(124, 438, 24, gold),
      rule(124, 435, 124, 406, white, 5),
      rule(113, 417, 124, 406, white),
      rule(135, 417, 124, 406, white),
    );
    m.push(
      rule(135, 438, 188, 438, gold, 5),
      rule(176, 426, 188, 438, gold),
      rule(176, 450, 188, 438, gold),
    );
    z.push(circle(214, 438, 33, "83E3C7"), circle(214, 438, 15, ink));
  } else if (s === "A sprite takes 5 steps inside a loop that runs 4 times.") {
    for (let j = 0; j < 4; j++)
      for (let k = 0; k < 5; k++)
        (j ? m : a).push(
          round(79 + k * 57, 289 + j * 51, 43, 34, j % 2 ? gold : "83E3C7"),
        );
  } else if (s === "What is 25% of 60?") {
    a.push(txt("60", 42, 277, 340, 67, 31, white));
    for (let j = 0; j < 4; j++)
      m.push(box(53 + j * 81, 367, 76, 65, j === 0 ? gold : "7093A8"));
    if (/= 15$/.test(items[2])) z.push(txt("15", 53, 367, 76, 65, 20, ink));
  } else if (
    s === "An arrow points north. Turn it a quarter turn clockwise." ||
    s === "Face north and turn a quarter turn left."
  ) {
    const east = s.startsWith("An arrow");
    a.push(
      circle(212, 385, 213, white),
      circle(212, 385, 204, "295567"),
      rule(212, 385, 212, 303, gold, 7),
      rule(212, 303, 192, 323, gold, 7),
      rule(212, 303, 232, 323, gold, 7),
      circle(212, 385, 15, gold),
    );
    const u = east ? 295 : 129;
    z.push(
      rule(212, 385, u, 385, white, 6),
      rule(u, 385, u + (east ? -18 : 18), 366, white, 6),
      rule(u, 385, u + (east ? -18 : 18), 404, white, 6),
    );
  } else return;
  return [a, m, z];
}

module.exports = { studio, reading };
