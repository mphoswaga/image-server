// Embed one formula template per model only when building the downloadable
// classroom player. The normal LessonScope site does not load these bytes.
const fs = require("node:fs"),
  path = require("node:path");
const { models, clean } = require("../public/teaching-lab");
const { workbook } = require("../teaching-workbook");
async function portableWorkbooks() {
  const files = {};
  for (const m of models.values()) {
    const buffer = await workbook(
      { id: m.id, values: clean(m) },
      { links: true },
    );
    files[m.id] = buffer.toString("base64");
  }
  const dir = path.dirname(require.resolve("pizzip/package.json"));
  const read = (name) => fs.readFileSync(path.join(dir, name), "utf8");
  const license =
    read("LICENSE.markdown").split("# GPL version")[0] +
    "\n" +
    read("dist/pizzip.min.js.LICENSE.txt") +
    "\n" +
    fs.readFileSync(
      path.join(
        path.dirname(require.resolve("pako/package.json", { paths: [dir] })),
        "LICENSE",
      ),
      "utf8",
    );
  const runtime = read("dist/pizzip.min.js");
  // This is the only third-party executable in the standalone export.
  return (
    "/*! " +
    license.replaceAll("*/", "* /") +
    " */\n" +
    runtime +
    "\n(" +
    install.toString() +
    ")(" +
    JSON.stringify(files) +
    ");"
  );
}
function install(templates) {
  window.downloadTeachingWorkbook = (model, raw) => {
    const v = window.teachingLab.clean(model, raw);
    const zip = new window.PizZip(templates[model.id], { base64: true });
    const file = "xl/worksheets/sheet1.xml";
    const doc = new DOMParser().parseFromString(
      zip.file(file).asText(),
      "application/xml",
    );
    const ns = doc.documentElement.namespaceURI;
    const cell = (ref) => doc.querySelector('c[r="' + ref + '"]');
    function write(ref, value) {
      const c = cell(ref),
        numeric = typeof value === "number";
      const content = doc.createElementNS(ns, numeric ? "v" : "is");
      c.setAttribute("t", numeric ? "n" : "inlineStr");
      if (numeric) content.textContent = value;
      else {
        const t = doc.createElementNS(ns, "t");
        t.textContent = value;
        content.appendChild(t);
      }
      c.replaceChildren(content);
    }
    model.fields.forEach((f, i) => {
      write("C" + (i + 6), f.options ? f.options[v[i] - f.min] : v[i]);
      cell("C" + (i + 34)).querySelector("v").textContent = v[i];
    });
    write("B23", model.challenge(v).prompt);
    zip.file(file, new XMLSerializer().serializeToString(doc));
    return new Blob(
      [zip.generate({ type: "uint8array", compression: "DEFLATE" })],
      {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      },
    );
  };
}
module.exports = { portableWorkbooks };
