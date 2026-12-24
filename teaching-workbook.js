// A one-model teaching resource. Only fixed models and bounded numbers can
// enter this exporter. No macros, external data functions or learner records.
const { models, clean, link } = require("./public/teaching-lab");
const { Workbook } = require("exceljs");
const ink = "15394E",
  teal = "00665E",
  blue = "1A52A5",
  pale = "EBF4F0",
  rust = "A73F2C",
  cream = "FFF1CC",
  white = "FFFFFF";
const quote = (s) => '"' + String(s).replaceAll('"', '""') + '"';
const pick = (key, labels) =>
  "CHOOSE(" + key + "+1," + labels.map(quote).join(",") + ")";
const [a, b, c, d] = [34, 35, 36, 37].map((i) => "$C$" + i);
const correct = "$C$38";
const fill = (color) => ({
  type: "pattern",
  pattern: "solid",
  fgColor: { argb: "FF" + color },
});
function validate(body) {
  const model = models.get(body?.id);
  if (
    !model ||
    !Array.isArray(body.values) ||
    body.values.length !== model.fields.length
  )
    return null;
  const v = clean(model, body.values);
  return v.every((n, i) => n === body.values[i]) ? { model, v } : null;
}
function build(body, { links = true } = {}) {
  const accepted = validate(body);
  if (!accepted) throw new RangeError("Invalid classroom controls");
  const { model: m, v } = accepted;
  const book = new Workbook();
  book.creator = "LessonScope";
  book.calcProperties.fullCalcOnLoad = true;
  const s = book.addWorksheet("Explore", {
    views: [{ showGridLines: false }],
    pageSetup: {
      orientation: "landscape",
      paperSize: 9,
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 1,
      printArea: "A1:AG34",
      margins: {
        top: 0.25,
        left: 0.25,
        right: 0.25,
        bottom: 0.25,
        header: 0,
        footer: 0,
      },
    },
  });
  s.getColumn(1).width = 2;
  s.getColumn(2).width = 26;
  s.getColumn(3).width = 25;
  s.getColumn(4).width = 2;
  for (let x = 5; x <= 33; x++) s.getColumn(x).width = 3.18;
  for (let y = 2; y <= 39; y++)
    s.getRow(y).height = y === 2 ? 29 : y === 4 ? 24 : 17;
  function cell(
    y,
    x,
    val,
    bg = white,
    col = ink,
    size = 11,
    bold = false,
    align = "center",
  ) {
    const el = s.getCell(y, x);
    el.value = val;
    el.fill = fill(bg);
    el.font = {
      name: "Helvetica Neue",
      size,
      bold,
      color: { argb: "FF" + col },
    };
    el.alignment = { vertical: "middle", horizontal: align, wrapText: x <= 3 };
    return el;
  }
  function block(y, x, endY, endX, val, ...style) {
    if (x !== endX || y !== endY) s.mergeCells(y, x, endY, endX);
    return cell(y, x, val, ...style);
  }
  const panel = (y, end, val, ...style) => block(y, 2, end, 3, val, ...style);
  const fx = (expr) => ({ formula: "IF(" + correct + "," + expr + ',"")' });
  const row = (y, h, expr, bg = pale, col = teal, size = 15) =>
    block(y, 5, y + h - 1, 33, fx(expr), bg, col, size, true);
  const fixed = (y, h, str) =>
    block(y, 5, y + h - 1, 33, str, "F4F7F6", ink, 13, true);
  const title = block(
    2,
    2,
    2,
    33,
    "LessonScope   /   " + m.name,
    ink,
    white,
    15,
    true,
    "left",
  );
  title.border = { bottom: { style: "thin", color: { argb: "FF00665E" } } };
  cell(3, 2, "Explore", white, teal, 10, true, "left");
  block(
    3,
    5,
    3,
    33,
    "Change the highlighted cells on the left. The model updates as you type.",
    white,
    ink,
    11,
    false,
  );
  panel(4, 4, "INPUTS", teal, white, 11, true);
  block(4, 5, 4, 33, "CLASSROOM MODEL", teal, white, 11, true);
  const valid = [];
  m.fields.forEach((f, i) => {
    const y = 6 + i,
      r = "C" + y;
    cell(
      y,
      2,
      f.name + (f.options ? "" : "  (" + f.min + "–" + f.max + ")"),
      pale,
      ink,
      10,
      true,
      "left",
    );
    const input = cell(
      y,
      3,
      f.options ? f.options[v[i] - f.min] : v[i],
      cream,
      blue,
      11,
      true,
    );
    input.dataValidation = {
      type: f.options ? "list" : "whole",
      ...(f.options
        ? { formulae: [quote(f.options.join(","))] }
        : { operator: "between", formulae: [f.min, f.max] }),
      allowBlank: false,
      showErrorMessage: true,
      errorTitle: "Check the input",
      error: f.options
        ? "Choose one item from the list."
        : "Choose a whole number from " + f.min + " to " + f.max + ".",
    };
    // Convert dropdown text to small integer model states, guarding pasted values.
    let normal, ok;
    if (f.options) {
      normal = f.options.reduceRight(
        (expr, t, j) =>
          "IF(" + r + "=" + quote(t) + "," + (f.min + j) + "," + expr + ")",
        "-1",
      );
      ok = "C" + (34 + i) + ">=" + f.min;
    } else {
      normal = "IF(ISNUMBER(" + r + ")," + r + ",0)";
      ok =
        "AND(ISNUMBER(" +
        r +
        "),C" +
        (34 + i) +
        ">=" +
        f.min +
        ",C" +
        (34 + i) +
        "<=" +
        f.max +
        ",INT(C" +
        (34 + i) +
        ")=C" +
        (34 + i) +
        ")";
    }
    valid.push(ok);
    cell(34 + i, 2, "Model · " + f.name, pale, ink, 10, false, "left");
    cell(34 + i, 3, { formula: normal, result: v[i] });
  });
  const errors = {
    network: ["OR(" + b + "=1," + a + "<=5)", "Check the printer cable."],
    fractions: [b + "+" + c + "<=" + a, "Use at most one whole."],
    ruler: [a + "<" + b, "Start must be before end."],
    loop: [d + "<=" + c, "Run no more turns than repeats."],
    cell: ["OR(" + a + "=1," + b + "<3)", "Choose an animal cell structure."],
  };
  const extra = errors[m.id];
  if (extra) valid.push(extra[0]);
  cell(38, 2, "Valid settings", pale, ink, 10, false, "left");
  cell(38, 3, {
    formula: "IFERROR(AND(" + valid.join(",") + "),FALSE)",
    result: true,
  });
  for (let i = 34; i <= 38; i++) s.getRow(i).hidden = true;
  panel(11, 11, "RESULT", ink, white, 11, true);
  panel(16, 16, "PREDICT", teal, white, 11, true);
  panel(17, 20, m.ask, pale, ink, 12, false);
  panel(22, 22, "TRY IT", teal, white, 11, true);
  panel(23, 27, m.challenge(v).prompt, pale, ink, 12, false);
  if (links) {
    // Only pass the normalized numeric cells, never teacher or lesson text.
    const base = link(m.id, v).split("/").slice(0, -1).join("/") + "/";
    const args = m.fields.map((_, i) => "$C$" + (34 + i)).join('&","&');
    const caption = "Open current model ↗";
    const launch = panel(
      29,
      30,
      {
        formula:
          "IF($C$38,HYPERLINK(" +
          quote(base) +
          "&" +
          args +
          "," +
          quote(caption) +
          '),"Check inputs first")',
        result: caption,
      },
      white,
      blue,
      11,
      true,
    );
    launch.font = { ...launch.font, underline: true };
    panel(
      31,
      33,
      "Open these settings for touch controls. Changes on the board stay separate.",
      white,
      ink,
      10,
    );
  } else {
    panel(29, 30, "Try a different input", pale, teal, 11, true);
    panel(
      31,
      33,
      "The model recalculates in Sheets or Excel. Return to the classroom player for touch controls.",
      white,
      ink,
      10,
    );
  }
  function grid(w, h, fn) {
    const x0 = 5 + Math.floor((29 - w) / 2),
      y0 = 5 + Math.floor((29 - h) / 2);
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) {
        const r = fn(i, j);
        if (!r) continue;
        const [expr, color = teal, bg = "F0F5F3", size = 11] = r;
        cell(
          y0 + j,
          x0 + i,
          typeof expr === "string" ? fx(expr) : expr,
          bg,
          color,
          size,
          true,
        );
      }
  }
  function list(labels, selected) {
    const h = Math.min(4, Math.floor(26 / labels.length));
    labels.forEach((t, i) =>
      row(
        6 + i * h,
        h - 1,
        "IF(" + selected + "=" + i + ',"▶  ","")&' + quote(t),
        i % 2 ? white : pale,
        ink,
        13,
      ),
    );
  }
  const repeat = (sym, expr) => "REPT(" + quote(sym) + "," + expr + ")";
  let answer;
  switch (m.id) {
    case "clock": {
      answer = a + '&":"&TEXT(' + b + ',"00")';
      // Project each point on to the two hand vectors. No drawing objects or
      // conditional-format rules are required for the face to recalculate.
      const ang1 = "RADIANS(30*" + a + "+0.5*" + b + ")",
        ang2 = "RADIANS(6*" + b + ")";
      for (const [i, f] of [ang1, ang2].entries()) {
        cell(39 + i, 2, { formula: "SIN(" + f + ")" });
        cell(39 + i, 3, { formula: "COS(" + f + ")" });
        s.getRow(39 + i).hidden = true;
      }
      const ticks = new Map(
        Array.from({ length: 12 }, (_, i) => [
          [
            Math.round(13 * Math.sin((i * Math.PI) / 6)),
            Math.round(13 * Math.cos((i * Math.PI) / 6)),
          ].join(","),
          i || 12,
        ]),
      );
      grid(29, 29, (i, j) => {
        const x = i - 14,
          y = 14 - j,
          r = Math.hypot(x, y),
          num = ticks.get([x, y].join(","));
        if (num) return [String(num), ink, "CEEAE3", 11];
        if (r > 13.7) return;
        if (!r) return ['"●"', ink, white, 13];
        if (r > 11.4) return [r >= 12.5 ? '"·"' : '""', ink, "DFEFED"];
        const hand = (k, w) =>
          "AND((" +
          x +
          ")*$B$" +
          k +
          "+(" +
          y +
          ")*$C$" +
          k +
          ">0,ABS((" +
          x +
          ")*$C$" +
          k +
          "-(" +
          y +
          ")*$B$" +
          k +
          ")<" +
          w +
          ")";
        return [
          "IF(" +
            (r < 7.5 ? hand(39, 0.68) : "FALSE") +
            ',"■",IF(' +
            hand(40, 0.58) +
            ',"●",""))',
          r < 7.5 ? blue : rust,
          white,
          12,
        ];
      });
      panel(10, 10, "■  Hour hand      ●  Minute hand", white, ink, 10);
      break;
    }
    case "arrays":
      answer =
        "IF(" +
        c +
        "=0," +
        a +
        '&" × "&' +
        b +
        '&" = "&' +
        a +
        "*" +
        b +
        "," +
        a +
        "*" +
        b +
        '&" ÷ "&' +
        a +
        '&" = "&' +
        b +
        ")";
      grid(24, 20, (i, j) =>
        i % 2 || j % 2
          ? null
          : [
              "IF(AND(" +
                a +
                ">" +
                j / 2 +
                "," +
                b +
                ">" +
                i / 2 +
                '),"●","·")',
              j % 4 ? teal : blue,
              white,
              14,
            ],
      );
      row(31, 2, a + '&" equal groups of "&' + b);
      break;
    case "fractions":
      answer = "(" + b + "+" + c + ')&"/"&' + a;
      for (let i = 0; i < 3; i++) {
        const y = 6 + i * 9;
        row(y, 2, [b, c, "(" + b + "+" + c + ")"][i] + '&" out of "&' + a);
        for (let j = 0; j < 12; j++) {
          const symbol =
            "IF(" +
            j +
            ">=" +
            a +
            ',"",IF(' +
            j +
            "<" +
            [b, c, "(" + b + "+" + c + ")"][i] +
            ',"■","□"))';
          block(
            y + 3,
            7 + 2 * j,
            y + 6,
            8 + 2 * j,
            fx(symbol),
            white,
            i === 1 ? rust : teal,
            22,
            true,
          );
        }
      }
      break;
    case "coordinates":
      answer = '"("&' + a + '&", "&' + b + '&")"';
      grid(23, 23, (i, j) => {
        const x = i - 11,
          y = 11 - j;
        if (i === 0 && j > 0 && j < 22) return [String(y), ink, white, 9];
        if (j === 22 && i > 0 && i < 22) return [String(x), ink, white, 9];
        if (i < 1 || i > 21 || j < 1 || j > 21) return;
        return [
          "IF(AND(" + a + "=" + x + "," + b + "=" + y + '),"●","·")',
          rust,
          !x || !y ? "C6DCD8" : "F3F7F7",
          12,
        ];
      });
      break;
    case "area":
      answer = a + "*" + b + '&" square units"';
      grid(28, 18, (i, j) =>
        i % 2 || j % 2
          ? null
          : [
              "IF(AND(" +
                i / 2 +
                "<" +
                a +
                "," +
                j / 2 +
                "<" +
                b +
                '),"■","·")',
              teal,
              white,
              14,
            ],
      );
      row(30, 3, '"Perimeter = "&(2*(' + a + "+" + b + '))&" units"');
      break;
    case "bars":
      answer = '"Total = "&SUM(C34:C37)';
      m.fields.forEach((f, i) => {
        let col = [a, b, c, d][i];
        fixed(6 + 7 * i, 2, f.name);
        row(
          8 + 7 * i,
          3,
          repeat("■ ", col) + '&"  "&' + col,
          white,
          [rust, teal, blue, ink][i],
          16,
        );
      });
      break;
    case "percent":
      answer = a + '&"% = "&TEXT(' + a + '/100,"0.00")';
      grid(20, 20, (i, j) =>
        i % 2 || j % 2
          ? null
          : ["IF(" + (i / 2 + j * 5) + "<" + a + ',"■","□")', teal, white, 15],
      );
      break;
    case "place":
      answer = "1000*" + a + "+100*" + b + "+10*" + c + "+" + d;
      m.fields.forEach((f, i) => {
        const n = [a, b, c, d][i];
        fixed(6 + 7 * i, 2, f.name);
        row(
          8 + 7 * i,
          3,
          repeat("■ ", n) + '&"  "&(' + n + "*" + 10 ** (3 - i) + ")",
          white,
          i % 2 ? blue : teal,
        );
      });
      break;
    case "binary":
      answer = a;
      for (let i = 0; i < 8; i++) {
        const x = 7 + 3 * i,
          k = 2 ** (7 - i);
        block(10, x, 12, x + 2, k, ink, white, 12, true);
        block(
          13,
          x,
          17,
          x + 2,
          fx("MOD(INT(" + a + "/" + k + "),2)"),
          pale,
          teal,
          20,
          true,
        );
        block(
          18,
          x,
          20,
          x + 2,
          fx("IF(" + s.getCell(13, x).address + "=1," + k + ",0)"),
          white,
          blue,
          13,
          true,
        );
      }
      fixed(7, 2, "Place values");
      fixed(22, 2, "Add the active place values to get the decimal number.");
      break;
    case "line":
    case "ruler": {
      const line = m.id === "line";
      answer = b + "-" + a;
      fixed(
        7,
        3,
        line
          ? "Start at S and count the signed steps to F."
          : "Measure from the first mark to the last.",
      );
      for (let i = 0; i <= 20; i++) {
        const n = line ? i - 10 : i;
        cell(
          16,
          9 + i,
          fx(
            "IF(" +
              a +
              "=" +
              n +
              ',"S",IF(' +
              b +
              "=" +
              n +
              ',"F",IF(AND(' +
              n +
              ">MIN(" +
              a +
              "," +
              b +
              ")," +
              n +
              "<MAX(" +
              a +
              "," +
              b +
              ')),"•","")))',
          ),
          pale,
          teal,
          10,
          true,
        );
        cell(17, 9 + i, n, white, ink, 9, true);
      }
      row(
        22,
        3,
        '"Finish minus start = "&(' +
          b +
          "-" +
          a +
          ')&"' +
          (line ? " steps" : " cm") +
          '"',
      );
      break;
    }
    case "angle":
    case "reflection": {
      const reflect = m.id === "reflection";
      answer = reflect
        ? a + '&"° reflected"'
        : "IF(" +
          a +
          '=0,"Zero",IF(' +
          a +
          '<90,"Acute",IF(' +
          a +
          '=90,"Right",IF(' +
          a +
          '<180,"Obtuse","Straight"))))';
      grid(29, 15, (i, j) => {
        const x = i - 14,
          y = 14 - j;
        if (Math.hypot(x, y) > 14.1) return;
        if (!x && !y) return ['"●"', ink, white, 14];
        const angle =
          ((reflect ? Math.atan2(Math.abs(x), y) : Math.atan2(y, x)) * 180) /
          Math.PI;
        const diff = (
          (Math.atan2(0.66, Math.hypot(x, y)) * 180) /
          Math.PI
        ).toFixed(4);
        return [
          "IF(ABS(" +
            a +
            "-" +
            angle.toFixed(4) +
            ")<" +
            diff +
            ',"●","' +
            (reflect && !x ? "┆" : !y && (reflect || x > 0) ? "━" : "") +
            '")',
          x < 0 && reflect ? blue : rust,
          white,
          12,
        ];
      });
      fixed(
        7,
        2,
        reflect
          ? "The dashed normal is perpendicular to the mirror."
          : "Measure anticlockwise from the right-hand baseline.",
      );
      row(29, 3, a + '&" degrees"');
      break;
    }
    case "loop":
      answer = a + "+" + b + "*" + d;
      row(6, 2, '"Start at "&' + a + '&". Add "&' + b + '&" each turn."');
      for (let i = 0; i <= 8; i++)
        row(
          9 + i * 2,
          2,
          "IF(" +
            i +
            ">" +
            c +
            ',"",IF(' +
            i +
            ">" +
            d +
            ',"Turn ' +
            i +
            '   ·   ?","Turn ' +
            i +
            '   ·   "&(' +
            a +
            "+" +
            i +
            "*" +
            b +
            ")))",
          i % 2 ? pale : white,
          ink,
          13,
        );
      row(29, 3, '"Still to run    "&(' + c + "-" + d + ")");
      break;
    case "condition":
      answer = "IF(" + a + ">=" + b + ',"Ring bell","Keep playing")';
      row(7, 4, '"Is "&' + a + '&" at least "&' + b + '&"?"');
      row(14, 4, "IF(" + a + ">=" + b + ',"YES","NO")', cream, ink, 18);
      row(21, 4, "B12", pale, teal, 17);
      break;
    case "sheet":
      answer =
        "CHOOSE(" +
        c +
        "+1," +
        a +
        "+" +
        b +
        "," +
        a +
        "-" +
        b +
        "," +
        a +
        "*" +
        b +
        ",AVERAGE(" +
        a +
        "," +
        b +
        "))";
      fixed(6, 2, "A small spreadsheet inside this sheet");
      row(10, 3, pick(c, ["=A1+B1", "=A1-B1", "=A1*B1", "=AVERAGE(A1:B1)"]));
      for (let i = 0; i < 3; i++) {
        block(
          16,
          7 + i * 8,
          18,
          14 + i * 8,
          "ABC"[i] + "1",
          ink,
          white,
          15,
          true,
        );
        block(
          19,
          7 + i * 8,
          23,
          14 + i * 8,
          fx([a, b, "B12"][i]),
          pale,
          teal,
          22,
          true,
        );
      }
      fixed(27, 2, "Predict how C1 changes if you increase A1 by one.");
      break;
    case "circuit":
      answer =
        "IF(AND(" + a + "=1," + b + "=1," + c + '=0),"Bulb on","Bulb off")';
      m.fields.forEach((f, i) =>
        row(
          6 + i * 5,
          4,
          quote(f.name + "   ·   ") + "&C" + (6 + i),
          pale,
          ink,
        ),
      );
      row(
        23,
        5,
        'IF(B12="Bulb on","●  Complete path","○  Broken path")',
        cream,
        rust,
        19,
      );
      break;
    case "magnet":
      answer = "IF(" + b + "=" + c + ',"Repulsion","Attraction")';
      fixed(7, 2, "Compare the two facing poles.");
      row(
        13,
        5,
        "IF(" +
          b +
          '=0,"S  N","N  S")&REPT(" ",INT(' +
          a +
          "/5)+3)&IF(" +
          c +
          '=0,"N  S","S  N")',
        pale,
        ink,
        16,
      );
      row(
        20,
        4,
        "IF(" + b + "=" + c + ',"←      →","→      ←")',
        white,
        teal,
        22,
      );
      fixed(27, 2, "Arrows show direction. The gap changes the spacing.");
      break;
    case "particles":
      answer =
        "IF(" +
        a +
        '<0,"Ice",IF(' +
        a +
        '=0,"Melting or freezing",IF(' +
        a +
        '<100,"Liquid water",IF(' +
        a +
        '=100,"Boiling or condensing","Water vapour"))))';
      fixed(6, 3, "Water at normal atmospheric pressure");
      row(12, 4, a + '&" °C"');
      row(19, 4, "B12", cream, ink);
      fixed(27, 3, "At 0 °C and 100 °C, two states can coexist.");
      break;
    case "orbit":
      answer = a + '&" days"';
      fixed(6, 3, "Approximate days per orbit");
      for (const [i, name, days] of [
        [0, "Earth", 365.25],
        [1, "Mars", 687],
      ]) {
        fixed(10 + i * 9, 2, name + "   ·   " + days + " days");
        row(
          13 + i * 9,
          4,
          "IF(" +
            b +
            '=1,REPT("●",ROUND(20*MOD(' +
            a +
            "/" +
            days +
            ',1),0)),"")&"  "&TEXT(' +
            a +
            "/" +
            days +
            ',"0.00")&" orbits"',
          pale,
          teal,
          12,
        );
      }
      fixed(29, 2, "Dots show the fraction of the current orbit completed.");
      break;
    case "body":
    case "river":
    case "water":
    case "plant":
    case "cell":
    case "devices":
    case "words": {
      const cfg = {
        body: [
          "Coordinates activity and receives signals",
          "Exchange oxygen and carbon dioxide",
          "Pumps blood around the body",
          "Mixes food with digestive juices",
          "Absorbs nutrients from digested food",
        ],
        river: ["Source", "Meander", "Mouth"],
        water: [
          "Liquid water becomes vapour",
          "Vapour forms tiny water drops",
          "Water falls from clouds",
          "Water gathers on land or in water bodies",
        ],
        plant: [
          "Helps the plant reproduce",
          "Uses light to make food",
          "Supports the plant and transports water",
          "Take up water and minerals",
        ],
        cell: [
          "Contains genetic material",
          "Controls entry and exit",
          "Site of many chemical reactions",
          "Provides shape and support",
          "Uses light for photosynthesis",
          "Stores cell sap",
        ],
        devices: [
          "Input · type",
          "Input · point",
          "Input · record",
          "Output · display",
          "Output · print",
          "Output · play sound",
        ],
        words: [
          "Article",
          "Adjective",
          "Noun",
          "Verb",
          "Preposition",
          "Article",
          "Noun",
        ],
      };
      const k = m.id === "cell" ? 1 : 0;

      answer = pick(k ? b : a, cfg[m.id]);
      fixed(
        6,
        3,
        m.id === "words" ? "The little fox jumps over a log." : m.name,
      );
      row(12, 4, "C" + (6 + k), pale, ink, 19);
      row(18, 4, "B12", cream, teal, 13);
      fixed(25, 3, "Change the highlighted choice and predict the result.");
      break;
    }
    case "timeline":
      answer =
        "IF(" +
        a +
        '<1961,"Sputnik 1",IF(' +
        a +
        '<1969,"First human in space","First Moon landing"))';
      for (const [i, year, label] of [
        [0, 1957, "Sputnik 1"],
        [1, 1961, "First human in space"],
        [2, 1969, "First Moon landing"],
      ]) {
        row(
          7 + i * 7,
          5,
          "IF(" + a + ">=" + year + ',"' + year + "   ·   " + label + '","?")',
        );
      }
      fixed(29, 3, "The result shows the most recent event in this timeline.");
      break;
    case "money":
      answer =
        "TEXT((" + a + "+5*" + b + "+10*" + c + "+25*" + d + ')/100,"$0.00")';
      [1, 5, 10, 25].forEach((n, i) => {
        const ref = [a, b, c, d][i];
        row(
          7 + i * 6,
          4,
          repeat("● ", ref) +
            '&"  "&' +
            ref +
            '&" × ' +
            n +
            '¢ = "&(' +
            ref +
            "*" +
            n +
            ')&"¢"',
          i % 2 ? pale : cream,
          ink,
        );
      });
      break;
    case "probability":
      answer = a + '&"/8 = "&TEXT(' + a + '/8,"0.0%")';
      fixed(6, 3, "Each of the eight sections is equally likely.");
      for (let i = 0; i < 8; i++) {
        const x = 7 + i * 3;
        block(
          13,
          x,
          16,
          x + 2,
          fx("IF(" + a + ">" + i + ',"T","G")'),
          pale,
          ink,
          16,
          true,
        );
        block(
          17,
          x,
          19,
          x + 2,
          fx("IF(" + b + "=" + (i + 1) + ',"▲","")'),
          white,
          rust,
          16,
          true,
        );
      }
      row(
        22,
        4,
        "IF(" +
          b +
          "<=" +
          a +
          ',"Selected section is teal","Selected section is gold")',
      );
      fixed(28, 2, "T = teal    ·    G = gold");
      break;
    case "sound":
      answer = a + '&" Hz"';
      grid(29, 21, (i, j) => [
        "IF(ROUND(" +
          b +
          "*SIN(2*PI()*" +
          a +
          "*" +
          i +
          "/28),0)=" +
          (10 - j) +
          ',"●","")',
        blue,
        j === 10 ? "D5EAE4" : white,
        12,
      ]);
      fixed(31, 2, "One second from left to right. Count the cycles.");
      break;
    case "columns":
      answer = "IF(" + c + "=1," + a + "-" + b + "," + a + "+" + b + ")";
      row(7, 3, a, white, ink, 20);
      row(11, 3, "IF(" + c + '=1,"− ","+ ")&' + b, white, ink, 20);
      row(
        16,
        4,
        "IF(AND(B12<0," +
          d +
          '=4),"−","")&REPT("·",4-' +
          d +
          ')&RIGHT(TEXT(ABS(B12),"0000"),' +
          d +
          ")",
        pale,
        teal,
        22,
      );
      fixed(24, 3, "Increase digits solved to reveal one column at a time.");
      break;
    case "sentence":
    case "algorithm": {
      const order = [
        [0, 1, 2],
        [0, 2, 1],
        [1, 0, 2],
        [1, 2, 0],
        [2, 0, 1],
        [2, 1, 0],
      ];
      const sentence = m.id === "sentence";
      const words = sentence
        ? [
            "IF(" + c + '=0,"The bird","The tiny bird")',
            pick(b, ["ate", "eats", "will eat"]),
            "IF(" + c + '=0,"a seed","a golden seed")',
          ]
        : ["Take 2 steps", "Turn right", "Take 1 step"].map(quote);
      const part = (i) =>
        "CHOOSE(" + a + "+1," + order.map((p) => words[p[i]]).join(",") + ")";
      for (let i = 0; i < 3; i++)
        row(
          6 + i * 6,
          4,
          quote(i + 1 + "   ·   ") + "&" + part(i),
          i === 1 ? cream : pale,
          ink,
          14,
        );
      if (sentence) {
        answer =
          "IF(" +
          a +
          '=0,"Subject, verb, object","Try starting with the subject, then the verb.")';
        row(
          26,
          4,
          part(0) + '&" "&' + part(1) + '&" "&' + part(2) + '&"."',
          white,
          ink,
          13,
        );
      } else {
        const position = (p, n) => {
          let x = 1,
            y = 1,
            turn = false;
          for (const i of p.slice(0, n)) {
            if (i === 1) turn = true;
            else if (turn) y += i === 0 ? 2 : 1;
            else x += i === 0 ? 2 : 1;
          }
          return "Column " + x + " · Row " + y;
        };
        answer =
          "CHOOSE(" +
          a +
          "+1," +
          order
            .map((p) =>
              pick(
                b,
                [0, 1, 2, 3].map((n) => position(p, n)),
              ),
            )
            .join(",") +
          ")";
        fixed(
          26,
          4,
          "Start at column 1, row 1, facing right. Reach column 3, row 2.",
        );
      }
      break;
    }
    case "ipo": {
      const actions = [
        ["Press A", "Read key code", "Display A"],
        ["Click Print", "Prepare page", "Print page"],
        ["Say hello", "Encode audio", "Play sound"],
      ];
      answer = pick(b, ["Input", "Process", "Output"]);
      for (let i = 0; i < 3; i++)
        row(
          7 + 8 * i,
          5,
          "IF(" +
            b +
            "=" +
            i +
            ',"▶  ","")&' +
            pick(
              a,
              actions.map((r) => r[i]),
            ),
          i === 1 ? cream : pale,
          ink,
        );
      break;
    }
    case "network":
      answer =
        "IF(" +
        a +
        '=10,"Delivered",IF(AND(' +
        a +
        "=5," +
        b +
        '=0),"Cable disconnected","Moving to printer"))';
      fixed(
        7,
        3,
        "Laptop                      Switch                       Printer",
      );
      for (let i = 0; i <= 10; i++)
        block(
          13,
          8 + 2 * i,
          16,
          9 + 2 * i,
          fx(
            "IF(" +
              a +
              "=" +
              i +
              ',"●",IF(AND(' +
              b +
              "=0," +
              i +
              '>5),"×","–"))',
          ),
          pale,
          ink,
          16,
          true,
        );
      row(
        21,
        4,
        "IF(" +
          b +
          '=0,"Printer cable disconnected","Printer cable connected")',
        cream,
        ink,
      );
      fixed(
        27,
        3,
        "When the cable is unplugged, the packet stops at position 5.",
      );
      break;
    case "map":
      answer = "(ABS(" + a + ")+ABS(" + b + '))&" km by grid"';
      grid(21, 21, (i, j) =>
        i % 3 || j % 3
          ? null
          : [
              "IF(AND(" +
                a +
                "=" +
                (i / 3 - 3) +
                "," +
                b +
                "=" +
                (3 - j / 3) +
                '),"●","' +
                (i === 9 && j === 9 ? "S" : "·") +
                '")',
              i === 9 && j === 9 ? blue : rust,
              pale,
              15,
            ],
      );
      fixed(5, 2, "North ↑");
      fixed(
        30,
        3,
        "S is school. Each interval is 1 km. Negative values point west or south.",
      );
      break;
    case "day":
      answer =
        "IF(" +
        a +
        '=6,"Sunrise",IF(' +
        a +
        '=18,"Sunset",IF(AND(' +
        a +
        ">6," +
        a +
        '<18),"Day","Night")))';
      fixed(6, 3, "Sunlight arrives from the left.");
      grid(19, 19, (i, j) => {
        const x = i - 9,
          y = 9 - j;
        if (x * x + y * y > 85) return;
        return [
          "IF(AND(ROUND(7*COS(RADIANS(15*" +
            a +
            ")),0)=" +
            x +
            ",ROUND(7*SIN(RADIANS(15*" +
            a +
            ")),0)=" +
            y +
            '),"●","")',
          rust,
          x < 0 ? cream : "BCDDEB",
          15,
        ];
      });
      row(30, 3, a + '&":00 solar time"');
      break;
    case "seasons":
      answer = pick("MOD(" + a + "+2*" + b + ",4)", [
        "Spring",
        "Summer",
        "Autumn",
        "Winter",
      ]);
      for (let i = 0; i < 4; i++)
        row(
          6 + i * 6,
          4,
          "IF(" +
            a +
            "=" +
            i +
            ',"▶  ","")&' +
            quote(m.fields[0].options[i]) +
            '&"  ·  "&' +
            pick("MOD(" + i + "+2*" + b + ",4)", [
              "Spring",
              "Summer",
              "Autumn",
              "Winter",
            ]),
          i % 2 ? pale : white,
          ink,
          14,
        );
      fixed(31, 2, "A simplified four-season model for temperate latitudes.");
      break;
    case "plates":
      answer = pick(a, ["Move together", "Move apart", "Slide past"]);
      fixed(6, 3, "View from above");
      row(
        13,
        6,
        "CHOOSE(" +
          a +
          '+1,"→"&REPT(" ",22-2*' +
          b +
          ')&"←","←"&REPT(" ",2+2*' +
          b +
          ')&"→","↑     ↓")',
        pale,
        ink,
        24,
      );
      row(23, 4, "B12", cream, ink);
      break;
    case "food":
      answer = pick(a, [
        "Grass feeds rabbits. Rabbits feed foxes.",
        "The rabbit loses a food source.",
        "The fox loses a food source.",
        "The rabbit loses a predator.",
      ]);
      for (let i = 0; i < 3; i++) {
        row(
          6 + i * 8,
          4,
          "IF(" +
            a +
            "=" +
            (i + 1) +
            ',"Removed","' +
            ["Grass", "Rabbit", "Fox"][i] +
            '")',
          pale,
          ink,
        );
        if (i < 2)
          row(
            10 + i * 8,
            3,
            "IF(OR(" +
              a +
              "=" +
              (i + 1) +
              "," +
              a +
              "=" +
              (i + 2) +
              '),"","↓")',
            white,
            teal,
            19,
          );
      }
      break;
    case "growth":
      answer =
        "IF(" +
        a +
        '=0,"Start",IF(' +
        b +
        '=0,"Dry soil limits growth",IF(' +
        c +
        '=0,"Light limits growth","Water and light available")))';
      fixed(6, 3, "Illustrative growth, not a measured height");
      for (let i = 1; i <= 14; i++)
        block(
          25 - i,
          17,
          25 - i,
          21,
          fx(
            "IF(AND(" +
              b +
              "=1," +
              a +
              ">=" +
              i +
              ",OR(" +
              c +
              "=1," +
              i +
              '<=3)),"◆","")',
          ),
          white,
          teal,
          14,
          true,
        );
      fixed(25, 2, "Soil");
      row(28, 3, '"Day "&' + a + '&" · "&C7&" · "&C8');
      break;
    case "transform":
      answer =
        "CHOOSE(" +
        a +
        "+1," +
        b +
        '&" units right","Mirror in y-axis",' +
        c +
        '*90&"° clockwise")';
      fixed(6, 3, "Follow the vertices of a triangle.");
      for (const [i, [x, y]] of [
        [-4, 1],
        [-4, 3],
        [-2, 1],
      ].entries()) {
        const pair = (u, w) => "(" + u + ", " + w + ")";
        const next =
          "CHOOSE(" +
          a +
          '+1,"("&(' +
          x +
          "+" +
          b +
          ')&", ' +
          y +
          ')",' +
          quote(pair(-x, y)) +
          "," +
          pick(c, [pair(x, y), pair(y, -x), pair(-x, -y), pair(-y, x)]) +
          ")";
        row(
          11 + i * 6,
          4,
          quote("ABC"[i] + "   " + pair(x, y) + "   →   ") + "&" + next,
          pale,
          ink,
          15,
        );
      }
      break;
    case "compound":
      answer = "C6&C7";
      row(8, 5, 'C6&"   +   "&C7');
      row(16, 5, "B12", cream, ink, 20);
      row(25, 3, "IF(" + a + "=" + b + ',"Target word","Try another pair")');
      break;

    default:
      throw new Error("Unknown model");
  }
  panel(
    12,
    14,
    {
      formula:
        "IF(" +
        correct +
        "," +
        answer +
        ',"Check inputs. ' +
        (extra?.[1] || "Use the highlighted cells.") +
        '")',
    },
    pale,
    teal,
    13,
    true,
  );
  return book;
}
async function workbook(body, options) {
  return Buffer.from(await build(body, options).xlsx.writeBuffer());
}
module.exports = { validate, build, workbook };
