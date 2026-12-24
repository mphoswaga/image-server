// Add an external link to the existing title run, without inserting shapes,
// changing text or making a new click in the animation sequence.
const Zip = require("pizzip");
const { DOMParser, XMLSerializer } = require("@xmldom/xmldom");
const { modelFor, link } = require("./public/teaching-lab");
const xml = (s) => new DOMParser().parseFromString(s, "application/xml");
const all = (doc, key) => Array.from(doc.getElementsByTagName(key));
const write = (e) => new XMLSerializer().serializeToString(e);
const R = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const A = "http://schemas.openxmlformats.org/drawingml/2006/main";
function interactiveLinks(buffer, plans, pages = false) {
  if (!plans.some(modelFor)) return buffer;
  const zip = new Zip(buffer),
    get = (name) => zip.file(name)?.asText();
  const rels = new Map(
    all(xml(get("ppt/_rels/presentation.xml.rels")), "Relationship").map(
      (n) => [n.getAttribute("Id"), n.getAttribute("Target")],
    ),
  );
  const order = all(xml(get("ppt/presentation.xml")), "p:sldId").map((n) =>
    rels.get(n.getAttribute("r:id")),
  );
  let offset = 0,
    modified = false;
  for (const plan of [...plans].sort((a, b) => a.page - b.page)) {
    const count = pages ? plan.frames.length : 1;
    const launch = modelFor(plan);
    for (let k = 0; launch && k < count; k++) {
      const target = order[plan.page + offset + k];
      if (!/^slides\/slide\d+\.xml$/.test(target)) continue;
      const file = "ppt/" + target,
        rel = "ppt/slides/_rels/" + target.slice(7) + ".rels";
      if (!get(file) || !get(rel)) continue;
      const doc = xml(get(file)),
        refs = xml(get(rel));
      // Some layouts have a decorative header. Only link a real initial title.
      const title = plan.frames[0].objects.find((o) => o.text)?.text;
      const shape = all(doc, "p:sp").find(
        (n) =>
          all(n, "a:t")
            .map((t) => t.textContent)
            .join("") === title,
      );
      if (!shape || all(shape, "a:hlinkClick").length) continue;
      const runs = all(shape, "a:rPr");
      if (!runs.length) continue;
      const id = "rIdLessonScopeBoard";
      if (all(refs, "Relationship").some((n) => n.getAttribute("Id") === id))
        continue;
      const relation = refs.createElementNS(
        refs.documentElement.namespaceURI,
        "Relationship",
      );
      relation.setAttribute("Id", id);
      relation.setAttribute("Type", R + "/hyperlink");
      relation.setAttribute("TargetMode", "External");
      relation.setAttribute("Target", link(launch.id, launch.v));
      refs.documentElement.appendChild(relation);
      for (const run of runs) {
        const node = doc.createElementNS(A, "a:hlinkClick");
        node.setAttributeNS(R, "r:id", id);
        node.setAttribute(
          "tooltip",
          "Open the interactive LessonScope example",
        );
        run.setAttribute("u", "sng");
        run.insertBefore(node, all(run, "a:extLst")[0] || null);
      }
      zip.file(file, write(doc));
      zip.file(rel, write(refs));
      modified = true;
    }
    offset += count - 1;
  }
  return modified
    ? zip.generate({ type: "nodebuffer", compression: "DEFLATE" })
    : buffer;
}
module.exports = { interactiveLinks };
