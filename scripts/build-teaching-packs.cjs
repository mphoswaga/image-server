// node scripts/build-teaching-packs.cjs /path/to/new-archive.zip
const { entries, starter, pack } = require("../teaching-starters");
const Zip = require("pizzip"),
  fs = require("node:fs"),
  assert = require("node:assert/strict");
async function build(target) {
  const archive = new Zip();
  let clicks = 0;
  const stepZip = new Zip(),
    index = ["Subject,Topic,File,First page,Last page"];
  const subjects = new Set(entries.map((r) => r.subject));
  const rows = ["Subject,Slide,Topic,Clicks,PowerPoint"];
  for (const subject of subjects) {
    const selected = entries.filter((e) => e.subject === subject);
    if (process.argv[3]) {
      const { portable } = require("../teaching-pages");
      for (let start = 0; start < selected.length; start += 8) {
        const group = selected.slice(start, start + 8);
        const filename =
          subject.replaceAll(" ", "-") +
          "-" +
          String(1 + start / 8).padStart(2, "0") +
          ".pptx";
        let first = 1;
        const plans = group.map((e, page) => {
          const p = starter(e.index);
          index.push(
            [
              subject,
              e.title,
              filename,
              first,
              first + p.frames.length - 1,
            ].join(","),
          );
          first += p.frames.length;
          return { ...p, page, count: group.length };
        });
        stepZip.file(
          filename,
          portable(await pack(group.map((e) => e.index)), plans),
        );
      }
    }
    const name = "LessonScope-" + subject.replaceAll(" ", "-") + ".pptx";
    const file = await pack(selected.map((e) => e.index));
    archive.file(name, file);
    selected.forEach((e, i) => {
      const n = starter(e.index).frames.length - 1;
      clicks += n;
      rows.push([subject, i + 1, e.title, n, name].join(","));
    });
  }
  archive.file("Topic-index.csv", rows.join("\r\n"));
  const out = archive.generate({ type: "nodebuffer" });
  const check = new Zip(out, { checkCRC32: true });
  assert.equal(Object.keys(check.files).length, subjects.size + 1);
  fs.writeFileSync(target, out, { flag: "wx" });
  if (process.argv[3]) {
    stepZip.file("Page-index.csv", index.join("\r\n"));
    fs.writeFileSync(
      process.argv[3],
      stepZip.generate({ type: "nodebuffer" }),
      { flag: "wx" },
    );
  }
  console.log({ subjects: subjects.size, slides: entries.length, clicks });
}
build(process.argv[2]).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
