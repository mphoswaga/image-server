// Only called in the beta worker. Add new slide parts before the example instead
// of rewriting the source slide, which may already contain timing and links.
const Pptx = require("pptxgenjs"),
  Zip = require("pizzip");
const { animateBuffer } = require("./animate-pptx");
const { worked } = require("./smart-maths");
const { DOMParser } = require("@xmldom/xmldom");
const { isDeepStrictEqual } = require("node:util");
function check(ok) {
  if (!ok) throw Error("Animated deck failed verification");
}
function xml(zip, key) {
  return zip.file(key).asText();
}
function draw(ppt, plan) {
  const slide = ppt.addSlide();
  plan.frames.forEach(({ objects }, step) =>
    objects.forEach((o, k) => {
      const objectName = step
        ? "ls-reveal-" + step + "-" + k
        : k
          ? "given-" + k
          : "ls-primary-design";
      const opts = {
        objectName,
        x: o.x / 100,
        y: o.y / 100,
        w: o.w / 100,
        h: o.h / 100,
      };
      if (o.fill) opts.fill = { color: o.fill };
      if (o.text)
        slide.addText(o.text, {
          ...opts,
          align: "center",
          valign: "middle",
          fontFace: "Arial",
          fontSize: o.size,
          color: o.color,
          margin: 0,
          bold: true,
          wrap: false,
        });
      else
        slide.addShape(ppt.ShapeType.rect, {
          ...opts,
          fill: opts.fill || { color: "FFFFFF", transparency: 100 },
          line: o.line
            ? { color: o.line, width: 2 }
            : { color: "FFFFFF", transparency: 100 },
        });
    }),
  );
  slide.addNotes(
    plan.frames
      .map((f, i) => (i ? "Click " + i : "Start") + " — " + f.prompt)
      .join("\n"),
  );
}
function verifySlide(content, plan) {
  const doc = new DOMParser().parseFromString(content, "text/xml");
  const nodes = (name) => Array.from(doc.getElementsByTagName("p:" + name));
  const ids = new Map(
    nodes("cNvPr").map((n) => [n.getAttribute("id"), n.getAttribute("name")]),
  );
  const effects = nodes("cTn").filter((n) => n.hasAttribute("presetClass"));
  const expected = plan.frames.flatMap((f, i) =>
    i
      ? f.objects.map((_, k) => [
          "ls-reveal-" + i + "-" + k,
          k ? "withEffect" : "clickEffect",
        ])
      : [],
  );
  check(effects.length === expected.length);
  effects.forEach((n, i) => {
    const targets = Array.from(n.getElementsByTagName("p:spTgt"));
    check(
      n.getAttribute("nodeType") === expected[i][1] &&
        targets.length === 2 &&
        targets.every(
          (t) => ids.get(t.getAttribute("spid")) === expected[i][0],
        ),
    );
  });
  check(!content.includes("advTm=") && nodes("timing").length === 1);
}
async function enhance(original, plans) {
  check(plans.length > 0 && plans.length <= 8);
  const ppt = new Pptx();
  ppt.layout = "LAYOUT_16x9";
  for (const plan of plans) {
    check(
      isDeepStrictEqual(
        plan.frames,
        ["sequence", "cycle"].includes(plan.kind)
          ? require("./teaching-steps")[plan.kind](plan.task, plan.steps)
              ?.frames
          : worked(plan.a, plan.op, plan.b).frames,
      ),
    );
    draw(ppt, plan);
  }
  const extra = new Zip(
    animateBuffer(await ppt.write({ outputType: "nodebuffer" }), "middle"),
  );
  const base = new Zip(original);
  const pres = "ppt/presentation.xml",
    rels = "ppt/_rels/presentation.xml.rels",
    types = "[Content_Types].xml",
    app = "docProps/app.xml";
  let p = xml(base, pres),
    r = xml(base, rels),
    c = xml(base, types);
  const slots = [...p.matchAll(/<p:sldId id="(\d+)" r:id="([^"]+)"\s*\/>/g)];
  const count = slots.length;
  check(
    count &&
      p.includes('cx="9144000" cy="5143500"') &&
      base.file("ppt/slideLayouts/slideLayout1.xml") &&
      base.file("ppt/notesMasters/notesMaster1.xml"),
  );
  const largest = Math.max(...slots.map((m) => +m[1]));
  const used = new Set();
  plans.forEach((plan, k) => {
    const idx = plan.page,
      part = count + k + 1,
      source = k + 1,
      rid = "rIdTeaching" + part;
    check(
      slots[idx] && !used.has(idx) && plan.count === count && !r.includes(rid),
    );
    used.add(idx);
    const target = "ppt/slides/slide" + part + ".xml",
      notes = "ppt/notesSlides/notesSlide" + part + ".xml";
    check(!base.file(target) && !base.file(notes));
    const content = xml(extra, "ppt/slides/slide" + source + ".xml");
    verifySlide(content, plan);
    base.file(target, content);
    const note = xml(extra, "ppt/notesSlides/notesSlide" + source + ".xml");
    check(plan.frames.every((f) => note.includes(f.prompt)));
    base.file(notes, note);
    for (const [dir, name, ref] of [
      ["slides", "slide", "notesSlide"],
      ["notesSlides", "notesSlide", "slide"],
    ]) {
      const file = "ppt/" + dir + "/_rels/" + name;
      const link = xml(extra, file + source + ".xml.rels");
      check(link.includes("/" + ref + source + '.xml"'));
      base.file(
        file + part + ".xml.rels",
        link.replace("/" + ref + source + '.xml"', "/" + ref + part + '.xml"'),
      );
      c = c.replace(
        "</Types>",
        '<Override PartName="/ppt/' +
          dir +
          "/" +
          name +
          part +
          '.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.' +
          name +
          '+xml"/></Types>',
      );
    }
    p = p.replace(
      slots[idx][0],
      '<p:sldId id="' +
        (largest + k + 1) +
        '" r:id="' +
        rid +
        '"/>' +
        slots[idx][0],
    );
    r = r.replace(
      "</Relationships>",
      '<Relationship Id="' +
        rid +
        '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide' +
        part +
        '.xml"/></Relationships>',
    );
    check(p.includes(rid) && r.includes(rid) && c.includes("/" + target));
  });
  base.file(pres, p);
  base.file(rels, r);
  base.file(types, c);
  const total = count + plans.length;
  base.file(
    app,
    xml(base, app)
      .replace(/<Slides>\d+<\/Slides>/, "<Slides>" + total + "</Slides>")
      .replace(/<Notes>\d+<\/Notes>/, "<Notes>" + total + "</Notes>")
      .replace(/<HeadingPairs>[\s\S]*?<\/TitlesOfParts>/, ""),
  );
  const file = base.generate({ type: "nodebuffer", compression: "DEFLATE" });
  const after = new Zip(file, { checkCRC32: true }),
    before = new Zip(original);
  for (const key of Object.keys(before.files)) {
    if (before.files[key].dir || [pres, rels, types, app].includes(key))
      continue;
    check(
      before.file(key).asNodeBuffer().equals(after.file(key).asNodeBuffer()),
    );
  }
  return file;
}
async function demonstration(examples) {
  const ppt = new Pptx();
  ppt.layout = "LAYOUT_16x9";
  ppt.author = "LessonScope";
  ppt.title = "Column addition and subtraction";
  const plans = examples.map((args) => worked(...args));
  plans.forEach((plan) => draw(ppt, plan));
  const buffer = animateBuffer(
    await ppt.write({ outputType: "nodebuffer" }),
    "middle",
  );
  const zip = new Zip(buffer);
  plans.forEach((plan, i) =>
    verifySlide(xml(zip, "ppt/slides/slide" + (i + 1) + ".xml"), plan),
  );
  return buffer;
}
module.exports = { enhance, verifySlide, demonstration };
