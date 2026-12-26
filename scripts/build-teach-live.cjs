const fs = require("node:fs"),
  path = require("node:path");
const { entries, starter } = require("../teaching-starters");
const read = (file) =>
  fs.readFileSync(path.join(__dirname, "../public", file), "utf8");
function offline() {
  const options = [
    "Telling the time",
    "Fractions",
    "Angles",
    "Water cycle",
    "Verbs",
    "Networks",
  ].map((title, index) => {
    const plan = starter(entries.find((e) => e.title === title).index);
    return {
      ...plan,
      index,
      coach: require("../teaching-coach").coach(plan, plan.level, "Grade 3"),
    };
  });
  const data = { slides: options.map((p) => ({ title: p.task })), options };
  const js = [
    "teaching-lab",
    "teaching-preview",
    "teaching-board",
    "teaching-checks",
    "live-tools",
    "teach-live",
  ]
    .map((n) => read(n + ".js"))
    .join("\n;\n");
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Teach live · LessonScope</title>
<style>${read("teaching-board.css")}${read("teach-live.css")}
body{background:#fbf7ec;color:#143f42;font:19px/1.5 system-ui}main{width:min(90%,720px);margin:12vh auto}main h1{font:bold clamp(38px,6vw,68px)/1.1 Georgia;margin:20px 0}main button{background:#096556;color:white;cursor:pointer;border:0;font:700 21px system-ui;padding:16px 30px;border-radius:12px}main small{font-weight:700;letter-spacing:.1em;color:#056055}main p{margin-bottom:32px}main footer{margin-top:34px;border-top:1px solid #a3b7ab;padding-top:18px;font-size:16px}</style>
<main><small>LESSONSCOPE · CLASSROOM DEMO</small><h1>What time will it be in 15 minutes?</h1>
<p>Start with the clock. Choose <b>Reveal</b> to show each hand, then <b>Interact</b> to move them. Tap <b>Done</b> to return to the same step.</p>
<button id="launch">▶ Teach live</button><footer>Use the slide menu to try fractions, angles, the water cycle, verbs and networks.</footer></main>
<script>${js}
document.getElementById('launch').onclick=()=>window.launchTeachLive(()=>[${JSON.stringify(data).replaceAll("<", "\\u003c")}]);
</script></html>`;
}
if (require.main === module)
  fs.writeFileSync(process.argv[2], offline(), { flag: "wx" });
module.exports = { offline };
