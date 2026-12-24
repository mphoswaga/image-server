// Replace only selected model pages in the standard export. Preserve notes and relationships.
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
      if (o.shape === "line") {
        slide.addShape(ppt.ShapeType.line, {
          ...opts,
          flipH: o.flipH,
          flipV: o.flipV,
          line: { color: o.line, width: o.weight * 0.72 },
        });
        return;
      }
      if (o.rotate) opts.rotate = o.rotate;
      if (o.fill) opts.fill = { color: o.fill };
      if (o.text)
        slide.addText(o.text, {
          ...opts,
          align: o.align || "center",
          valign: "middle",
          fontFace: o.font || "Arial",
          fontSize: o.size,
          color: o.color,
          margin: 0,
          bold: o.bold !== false,
          wrap: false,
        });
      else
        slide.addShape(
          o.shape === "ellipse"
            ? ppt.ShapeType.ellipse
            : o.shape === "roundRect"
              ? ppt.ShapeType.roundRect
              : ppt.ShapeType.rect,
          {
            ...opts,
            fill: opts.fill || { color: "FFFFFF", transparency: 100 },
            line: o.line
              ? { color: o.line, width: 2 }
              : { color: "FFFFFF", transparency: 100 },
          },
        );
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
  // A correct timing tree is not enough if a label was lost or swapped.
  // Check the final serialized file in shape order, including initial givens.
  const shapes = nodes("sp");
  const expectedShapes = plan.frames.flatMap((f) => f.objects);
  check(
    shapes.length === expectedShapes.length &&
      ids.size === nodes("cNvPr").length,
  );
  shapes.forEach((shape, i) => {
    const actual = Array.from(
      shape.getElementsByTagName("a:t"),
      (n) => n.textContent,
    ).join("");
    check(actual === (expectedShapes[i].text || ""));
  });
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
    const canonical =
      plan.kind === "Label the diagram"
        ? require("./teaching-diagrams").labelled(plan.task, plan.steps[0])
        : plan.kind === "cycle" || plan.kind === "sequence"
          ? require("./teaching-steps")[plan.kind](plan.task, plan.steps)
          : plan.kind
            ? require("./teaching-topic-visuals").topicVisual(
                plan.kind,
                plan.task,
                plan.steps,
              ) ||
              require("./teaching-models-visual").visual(
                plan.kind,
                plan.task,
                plan.steps,
              ) ||
              require("./teaching-patterns").pattern(
                plan.kind,
                plan.task,
                plan.steps,
                plan.context,
              )
            : worked(plan.a, plan.op, plan.b);
    check(
      canonical &&
        plan.source &&
        isDeepStrictEqual(
          plan.frames,
          require("./teaching-layout").layout(canonical, plan.source),
        ),
    );
    draw(ppt, plan);
  }
  const extra = new Zip(
    animateBuffer(await ppt.write({ outputType: "nodebuffer" }), "middle"),
  );
  const base = new Zip(original);
  const count = Object.keys(base.files).filter((k) =>
    /^ppt\/slides\/slide\d+\.xml$/.test(k),
  ).length;
  check(
    xml(base, "ppt/presentation.xml").includes('cx="9144000" cy="5143500"'),
  );
  const changed = new Set();
  plans.forEach((plan, k) => {
    const n = plan.page + 1,
      target = "ppt/slides/slide" + n + ".xml",
      notes = "ppt/notesSlides/notesSlide" + n + ".xml";
    check(plan.count === count && !changed.has(target));
    const old = xml(base, target);
    check(!/<p:(?:pic|graphicFrame|oleObj)\b|<a:hlink|<p:extLst/.test(old));
    let content = xml(extra, "ppt/slides/slide" + (k + 1) + ".xml");
    if (plan.reducedMotion) {
      // Preserve the visibility changes and the teacher's click groups.
      content = content
        .replace(/<p:transition\b[^>]*>[\s\S]*?<\/p:transition>/, "")
        .replaceAll('dur="280"', 'dur="1"');
    }
    verifySlide(content, plan);
    // Only replace the primary renderer's trailing stock direction. Keep authored notes.
    const prior = xml(base, notes).replace(
      /Presentation: the heading appears first\. Click once for each teaching point or problem\. Wait for pupils before revealing an answer\.(?=<\/a:t>)/,
      "Presentation: " +
        (plan.frames.length - 1) +
        " clicks. Pause at each step for pupils to respond.",
    );
    const prompts = plan.frames
      .map(
        (f, i) =>
          "<a:p><a:r><a:t>" +
          (i ? "Click " + i : "Start") +
          " — " +
          f.prompt
            .replaceAll("&", "&amp;")
            .replaceAll("<", "&lt;")
            .replaceAll(">", "&gt;") +
          "</a:t></a:r></a:p>",
      )
      .join("");
    const pos = prior.indexOf("</p:txBody>", prior.indexOf('type="body"'));
    check(prior.includes('type="body"') && pos > 0);
    base.file(notes, prior.slice(0, pos) + prompts + prior.slice(pos));
    base.file(target, content);
    changed.add(notes);
    changed.add(target);
  });
  const file = base.generate({ type: "nodebuffer", compression: "DEFLATE" });
  const after = new Zip(file, { checkCRC32: true });
  for (const name of changed) check(xml(after, name) === xml(base, name));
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
module.exports = { enhance, verifySlide, demonstration, draw };
