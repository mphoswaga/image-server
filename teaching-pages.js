// Build a portable copy from the already verified, server-generated PPTX.
// Keep the final frame in its original part so existing IDs and media survive.
// Insert earlier states in presentation order, each with its own notes and IDs.
const Zip = require("pizzip");
const { DOMParser, XMLSerializer } = require("@xmldom/xmldom");
const assert = require("node:assert/strict");
const xml = (s) => new DOMParser().parseFromString(s, "application/xml");
const write = (node) => new XMLSerializer().serializeToString(node);
const list = (root, name) => Array.from(root.getElementsByTagName(name));
const slidePath = (n) => "ppt/slides/slide" + n + ".xml";
const notePath = (n) => "ppt/notesSlides/notesSlide" + n + ".xml";
const slideRels = (n) => "ppt/slides/_rels/slide" + n + ".xml.rels";
const noteRels = (n) => "ppt/notesSlides/_rels/notesSlide" + n + ".xml.rels";
const countPages = (plans) =>
  plans[0].count + plans.reduce((n, p) => n + p.frames.length - 1, 0);
function portable(buffer, plans) {
  const total = countPages(plans);
  assert.ok(total <= 160 && plans.length > 0 && plans.length <= 8);
  const zip = new Zip(buffer, { checkCRC32: true });
  const get = (path) => zip.file(path).asText();
  const path = "ppt/presentation.xml",
    rels = "ppt/_rels/presentation.xml.rels",
    types = "[Content_Types].xml";
  const doc = xml(get(path)),
    refs = xml(get(rels)),
    manifest = xml(get(types));
  const ids = list(doc, "p:sldId"),
    links = list(refs, "Relationship");
  assert.equal(ids.length, plans[0].count);
  let serial = ids.length,
    id = Math.max(...ids.map((x) => +x.getAttribute("id")));
  const selected = new Map(plans.map((p) => [p.page, p]));
  assert.equal(selected.size, plans.length);
  const expected = [];
  const relationship = (n, original) => {
    const rid = "rIdTeaching" + n;
    assert.ok(!links.some((x) => x.getAttribute("Id") === rid));
    const link = original.cloneNode(false);
    link.setAttribute("Id", rid);
    link.setAttribute("Target", "slides/slide" + n + ".xml");
    refs.documentElement.appendChild(link);
    for (const [file, type] of [
      [slidePath(n), "slide"],
      [notePath(n), "notesSlide"],
    ]) {
      assert.ok(!zip.file(file));
      const entry = manifest.createElementNS(
        manifest.documentElement.namespaceURI,
        "Override",
      );
      entry.setAttribute("PartName", "/" + file);
      entry.setAttribute(
        "ContentType",
        "application/vnd.openxmlformats-officedocument.presentationml." +
          type +
          "+xml",
      );
      manifest.documentElement.appendChild(entry);
    }
    return rid;
  };
  for (const [i, ref] of ids.entries()) {
    const source = i + 1;
    const orig = links.find(
      (x) => x.getAttribute("Id") === ref.getAttribute("r:id"),
    );
    assert.equal(orig.getAttribute("Target"), "slides/slide" + source + ".xml");
    const plan = selected.get(i);
    if (!plan) {
      expected.push([source, null]);
      continue;
    }
    assert.equal(plan.count, ids.length);
    const original = get(slidePath(source)),
      prior = get(notePath(source));
    const sr = get(slideRels(source)),
      nr = get(noteRels(source));
    const state = xml(original);
    // Only the selected teaching models use this shape naming scheme.
    for (const name of ["p:timing", "p:transition"])
      for (const el of list(state, name)) el.parentNode.removeChild(el);
    const shapes = list(state, "p:sp"),
      tree = list(state, "p:spTree")[0];
    const need = plan.frames.flatMap((f) => f.objects);
    assert.equal(shapes.length, need.length);
    for (const el of shapes) tree.removeChild(el);
    let offset = 0;
    for (const [step, frame] of plan.frames.entries()) {
      const final = step === plan.frames.length - 1,
        n = final ? source : ++serial;
      if (!final) {
        const rid = relationship(n, orig),
          entry = ref.cloneNode(false);
        entry.setAttribute("id", String(++id));
        entry.setAttribute("r:id", rid);
        ref.parentNode.insertBefore(entry, ref);
        assert.ok(
          sr.includes("../notesSlides/notesSlide" + source + ".xml") &&
            nr.includes("../slides/slide" + source + ".xml"),
        );
        zip.file(
          slideRels(n),
          sr.replace(
            "../notesSlides/notesSlide" + source + ".xml",
            "../notesSlides/notesSlide" + n + ".xml",
          ),
        );
        zip.file(
          noteRels(n),
          nr.replace(
            "../slides/slide" + source + ".xml",
            "../slides/slide" + n + ".xml",
          ),
        );
      }
      for (const [k, o] of frame.objects.entries()) {
        const shape = shapes[offset++];
        if (step)
          assert.equal(
            list(shape, "p:cNvPr")[0].getAttribute("name"),
            "ls-reveal-" + step + "-" + k,
          );
        assert.equal(
          list(shape, "a:t")
            .map((x) => x.textContent)
            .join(""),
          o.text || "",
        );
        tree.appendChild(shape);
      }
      const notes = xml(prior);
      const body = list(notes, "p:sp").find((e) =>
        list(e, "p:ph").some((ph) => ph.getAttribute("type") === "body"),
      );
      assert.ok(body);
      const paragraphs = list(body, "a:p");
      const single = paragraphs.length === 1;
      if (single)
        assert.ok(list(body, "a:t")[0].textContent.startsWith("Start — "));
      else assert.ok(paragraphs.length > plan.frames.length);
      for (const [k, el] of paragraphs.slice(-plan.frames.length).entries()) {
        if (!single && k !== step) el.parentNode.removeChild(el);
        else
          list(el, "a:t")[0].textContent =
            "Stage " +
            (step + 1) +
            " of " +
            plan.frames.length +
            " — " +
            frame.prompt;
      }
      for (const el of list(body, "a:t"))
        el.textContent = el.textContent.replace(
          /Presentation: \d+ clicks\. Pause at each step for pupils to respond\./,
          "Advance one page at a time.",
        );
      for (const el of list(notes, "a:fld"))
        if (el.getAttribute("type") === "slidenum")
          list(el, "a:t")[0].textContent = String(expected.length + 1);
      if (!final)
        for (const el of list(notes, "p14:creationId"))
          el.setAttribute("val", String(1400000000 + n));
      zip.file(slidePath(n), write(state));
      zip.file(notePath(n), write(notes));
      expected.push([n, offset]);
    }
  }
  assert.equal(expected.length, total);
  zip.file(path, write(doc));
  zip.file(rels, write(refs));
  zip.file(types, write(manifest));
  const app = "docProps/app.xml";
  if (zip.file(app)) {
    const props = xml(get(app));
    for (const key of ["Slides", "Notes"])
      for (const el of list(props, key)) el.textContent = String(total);
    for (const key of ["HeadingPairs", "TitlesOfParts"])
      for (const el of list(props, key)) el.parentNode.removeChild(el);
    zip.file(app, write(props));
  }
  const file = zip.generate({ type: "nodebuffer", compression: "DEFLATE" });
  assert.ok(file.length <= 24 * 1024 * 1024);
  const after = new Zip(file, { checkCRC32: true });
  const ordered = list(xml(after.file(path).asText()), "p:sldId");
  const relationships = new Map(
    list(xml(after.file(rels).asText()), "Relationship").map((e) => [
      e.getAttribute("Id"),
      e.getAttribute("Target"),
    ]),
  );
  assert.equal(ordered.length, total);
  expected.forEach(([n, length], i) => {
    assert.equal(
      relationships.get(ordered[i].getAttribute("r:id")),
      "slides/slide" + n + ".xml",
    );
    if (length !== null) {
      const slide = xml(after.file(slidePath(n)).asText());
      assert.equal(list(slide, "p:sp").length, length);
      assert.equal(list(slide, "p:timing").length, 0);
    }
  });
  return file;
}
module.exports = { portable, countPages };
