const fs = require("node:fs"),
  path = require("node:path"),
  Zip = require("pizzip");
const read = (name) =>
  fs.readFileSync(path.join(__dirname, "..", name), "utf8");
function extension() {
  const zip = new Zip();
  for (const name of ["manifest.json", "overlay.js"])
    zip.file(name, read("extensions/slides/" + name));
  for (const name of ["teaching-lab.js", "teaching-board.js"])
    zip.file(name, read("public/" + name));
  zip.file(
    "style.js",
    "window.lessonScopeBoardCSS=" +
      JSON.stringify(read("public/teaching-board.css")) +
      ";",
  );
  return zip.generate({ type: "nodebuffer", compression: "DEFLATE" });
}
function demo() {
  const { entries, starter } = require("../teaching-starters");
  const titles = [
    "Telling the time",
    "Fractions",
    "Angles",
    "Water cycle",
    "Verbs",
    "Networks",
  ];
  const options = titles.map((title, page) => {
    const item = entries.find((e) => e.title === title);
    const p = starter(item.index);
    return {
      ...p,
      page,
      coach: require("../teaching-coach").coach(p, item.subject, "Grade 3"),
    };
  });
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>LessonScope · Live presentation</title>
 <style>${read("public/teaching-board.css")}
 body{background:#f9f5ea;color:#143855;font:18px/1.5 system-ui}main{margin:15vh auto;max-width:680px;padding:24px}main button{padding:14px 20px;background:#00665e;color:white;border:none;border-radius:10px;cursor:pointer;font:inherit}h1{font: bold 42px Georgia}
 </style><main><h1>Six classroom demonstrations</h1><p>Use the arrows to reveal each step. Click the underlined heading or Explore live to try the diagram. Back to slide returns to your last step. Choose another slide from the menu.</p><button id="start">Start presentation</button></main>
 <script>${["preview", "lab", "board", "checks"].map((n) => read("public/teaching-" + n + ".js")).join("\n;\n")}
 const options=${JSON.stringify(options).replaceAll("<", "\\u003c")};
 const start=document.getElementById("start");
 start.onclick=()=>{
  const dialog=window.rehearseTeaching({options,chosen:options.map(o=>o.index),example:true,present:true},()=>{});
  dialog.querySelector("[data-exit]").onclick=()=>dialog.close();
  dialog.oncancel=null;
 };
 start.click();
 </script></html>`;
}
if (require.main === module) {
  const dest = process.argv[2];
  if (!dest) throw Error("Provide an output directory");
  fs.mkdirSync(dest, { recursive: true });
  fs.writeFileSync(path.join(dest, "LessonScope-Slides.zip"), extension(), {
    flag: "wx",
  });
  fs.writeFileSync(path.join(dest, "LessonScope-Live.html"), demo(), {
    flag: "wx",
  });
}
module.exports = { extension, demo };
