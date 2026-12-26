// Only modelling slides reach this module. Never infer from private answers
// or replace a problem, a comparison, or distinct pupil-facing instructions.
const { topicVisual } = require("./teaching-topic-visuals");
const { labelled } = require("./teaching-diagrams");
const clean = (list) => (Array.isArray(list) ? list.filter(Boolean) : []);
function model(slide, subject) {
  const { title, visual, example, worked } = slide;
  const items = clean(visual?.items), bullets = clean(slide.bullets);
  const maths = /^math(?:s|ematics)?$/i.test(String(subject || "").trim());
  if (
    worked?.task ||
    clean(worked?.steps).length || clean(slide.vocab).length ||
    clean(slide.teachingVocabulary).length || clean(slide.shortcuts).length
  ) return null;
  if (maths && /\b(?:coordinates?|plot(?:ting)? (?:a )?point)\b/i.test(title)) {
    const pair = visual?.type === "diagram" && items.length === 1 && !example && !bullets.length ? items[0]
      : (!visual || visual.type === "none") && !items.length && bullets.length === 1 && !example ? bullets[0]
      : "";
    const m = /^\((10|[0-9]),\s*(10|[0-9])\)$/.exec(pair || "");
    if (!m || !+m[1] || !+m[2]) return null;
    return topicVisual("Coordinates", title, ["(" + m[1] + ", " + m[2] + ")"]);
  }
  if (example || bullets.length) return null;
  if (maths && visual?.type === "numberline" &&
      /\b(?:number lines?|equal steps|equal jumps)\b/i.test(title))
    return numberLine(title, items);
  const stages = ["evaporation", "condensation", "precipitation", "collection"];
  if (visual?.type === "diagram" && /^(?:the )?water cycle(?: diagram)?$/i.test(title) &&
      /^(?:science|geography)$/i.test(String(subject || "")) &&
      items.map(t => t.toLowerCase().trim()).join("|") === stages.join("|")) {
    const result = labelled(title, "water-cycle");
    if (!result) return null;
    // Existing board supplies the exact landscape. A click now reveals each
    // named stage, with no extra placeholder frames.
    return { ...result, kind: "Water cycle", frames: result.frames.filter((_, i) => i % 2 === 0) };
  }
  return null;
}
function numberLine(title, items) {
  if (items.length !== 3 || items.some(x => !/^\d{1,3}$/.test(x))) return null;
  const [a,b,step] = items.map(Number), n = (b-a)/step;
  if (!Number.isInteger(n) || n < 2 || n > 8) return null;
  const box = (x,y,w,h,fill) => ({x,y,w,h,fill});
  const text = (x,y,w,h,value,size=22,color="153D38") => ({x,y,w,h,text:String(value),size,color});
  const start=96,end=904,y=340,pitch=(end-start)/n;
  const base = [box(0,0,1000,562.5,"FFFCF4"),box(0,0,1000,86,"124B42"),
    text(25,12,950,64,title,25,"FFFFFF"),box(start-32,y,end-start+64,4,"153D38")];
  for(let i=0;i<=n;i++) base.push(box(start+i*pitch-2,y-12,4,26,"153D38"));
  base.push(text(start-38,y+24,76,55,a));
  const frames=[{objects:base,prompt:"Start at "+a+". What is the next equal jump?"}];
  for(let i=1;i<=n;i++) {
    const x=start+(i-1)*pitch, u=x+pitch;
    frames.push({prompt:"Add "+step+" to land on "+(a+i*step)+".",objects:[
      box(x+5,y-40,pitch-18,4,"20527A"),text(u-26,y-51,35,28,"▶",19,"20527A"),
      text(x+8,y-102,pitch-16,45,"+"+step,21,"20527A"),
      text(u-38,y+24,76,55,a+i*step)]});
  }
  return {kind:"Number line jumps",task:title,steps:items,frames};
}
module.exports = { model };
