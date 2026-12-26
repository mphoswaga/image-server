const { test, expect } = require("@playwright/test");
const { offline } = require("../../scripts/build-teach-live.cjs");

test("Teach live keeps a reveal through a class check and review, then clears on exit", async ({
  page,
}) => {
  await page.setContent(offline());
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  await click("▶ Teach live");
  const presenter = page.locator(".tl-live");
  await click("Reveal →");
  await click("Ask class");
  await expect(
    page.getByRole("button", { name: "Open device voting" }),
  ).toHaveCount(0);
  await click("Count hands");
  await click("Review responses");
  await expect(page.getByText(/No responses yet/)).toBeVisible();
  for (const [key, n] of Object.entries({ A: 4, B: 16, C: 5 }))
    await page.getByLabel("Votes for " + key).fill(String(n));
  await click("Review responses");
  await expect(page.getByText("16 of 25 correct")).toBeVisible();
  await expect(page.getByText("16 · 64%")).toBeVisible();
  await click("Close");
  await click("Reveal →");
  await click("Review class checks");
  await expect(page.getByText("Practise together")).toBeVisible();
  await click("Return to slide 1");
  await expect(presenter.locator(".tl-bottom span")).toHaveText(
    /1 of 3 reveals/,
  );
  await click("Exit");
  await click("Exit without saving");
  await expect(presenter).toHaveCount(0);
  await click("▶ Teach live");
  await expect(
    page.getByRole("button", { name: "Guide", exact: true }),
  ).toBeVisible();
});

test("Ink is isolated by step and a timer can be paused and reset", async ({
  page,
}) => {
  await page.setContent(offline());
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  await click("▶ Teach live");
  await click("Draw");
  const ink = page.locator(".tl-ink");
  const rect = await ink.boundingBox();
  const x = rect.x + rect.width / 2,
    y = rect.y + rect.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 40, y + 20, { steps: 8 });
  await page.mouse.up();
  await expect(ink.locator("polyline")).toHaveCount(1);
  await click("Done");
  await click("Reveal →");
  await expect(ink.locator("polyline")).toHaveCount(0);
  await click("Previous");
  await expect(ink.locator("polyline")).toHaveCount(1);
  await click("Draw");
  await click("Undo");
  await expect(ink.locator("polyline")).toHaveCount(0);
  await click("Timer");
  await click("30 sec");
  await click("Pause");
  await click("Resume");
  await click("Reset");
  await click("Done");
  await expect(
    page.getByRole("button", { name: "Timer", exact: true }),
  ).toBeVisible();
});

test("Food chain reveals organisms and arrows in order and resets cleanly", async ({ page }) => {
  const { automaticPlans } = require("../../teaching-layout");
  const chain = ["Grass", "Grasshopper", "Frog", "Snake"];
  const slides = [
    { type:"content", modelStage:"i_do", title:"Food chain", bullets:[],
      visual:{type:"steps",items:chain}, picturePurpose:"none" },
    { type:"content", modelStage:"practice", title:"Try your own food chain", bullets:[] },
  ];
  const options = automaticPlans({ subject:"Science",grade:"Grade 3",presetId:"forest-classic",slides,images:[null,null] });
  expect(options[0]?.kind).toBe("Food chain");
  await page.setContent(offline());
  await page.evaluate(({slides,options})=>window.launchTeachLive(async()=>[{subject:"Science",slides,options}]),{slides,options});
  const screen = page.locator(".tl-screen");
  await expect(screen.getByText("Grass", { exact:true })).toHaveCount(0);
  for (let i=0;i<chain.length;i++) {
    await page.getByRole("button",{name:"Reveal →",exact:true}).click();
    await expect(screen.getByText(chain[i],{exact:true})).toBeVisible();
    if (chain[i+1]) await expect(screen.getByText(chain[i+1],{exact:true})).toHaveCount(0);
  }
  await page.getByRole("button",{name:"Restart slide",exact:true}).click();
  await expect(screen.getByText("Grass",{exact:true})).toHaveCount(0);
  await expect(screen.getByText("Snake",{exact:true})).toHaveCount(0);
});

test("Teach Live reveals current and legacy answers in place, then advances", async ({page}) => {
  const { presentation } = require("../../live-lesson");
  const slides = [
    {type:"check",title:"What comes between 30 and 50?",bullets:["40"],speakerNotes:"PRIVATE DO NOT SHOW"},
    {type:"content",title:"Exit ticket",modelStage:"exit_and_reflect",
     bullets:["Go 5 units right and 3 up."], reveal:["(5, 3)"],learnerTask:{required:true,answer:"PRIVATE KEY"}},
    {type:"recap",title:"Recap",bullets:["Across before up."]},
  ];
  const record = {deckSnapshots:[{deck:{subject:"Maths",slides,images:[]}}]};
  const payload=presentation(record,s=>s);
  expect(JSON.stringify(payload)).not.toContain("PRIVATE");
  await page.setContent(offline());
  await page.evaluate(data=>{window.launchTeachLive(async()=>data)},payload);
  const d=page.getByRole("dialog",{name:"Teach live"}), click=name=>d.getByRole("button",{name,exact:true}).click();
  for(const [i,title,answer] of [[1,"What comes between 30 and 50?","40"],[2,"Exit ticket","(5, 3)"]]){
    const text=d.getByText(answer,{exact:true});
    await expect(text).toBeHidden();
    await click("Reveal →");
    await expect(d.getByRole("heading",{name:title,exact:true})).toBeVisible();
    await expect(text).toBeVisible();
    await expect(d.locator(".tl-bottom span")).toContainText(i+" / 3");
    await click("Restart slide");
    await expect(text).toBeHidden();
    await d.getByRole("button",{name:"Reveal →",exact:true}).press("ArrowRight");
    await expect(text).toBeVisible();
    await click("Next →");
  }
  await expect(d.getByRole("heading",{name:"Recap"})).toBeVisible();
});

test("Generated coordinate diagram uses the exact grid and overlay, with no stale pair",async ({page})=>{
  const {presentation}=require("../../live-lesson");
  const slides=["(4, 2)","(2, 4)"].map(pair=>({type:"content",modelStage:"i_do",
    title:"Plot a point on a grid",visual:{type:"none",items:[]},bullets:[pair]}));
  const payload=presentation({deckSnapshots:[{deck:{subject:"Maths",slides,images:[]}}]},s=>s);
  await page.setContent(offline());
  await page.evaluate(data=>{window.launchTeachLive(async()=>data)},payload);
  const d=page.getByRole("dialog",{name:"Teach live"}), click=name=>d.getByRole("button",{name,exact:true}).click();
  const grid=d.locator(".tl-screen svg");
  await expect(grid.getByText("x = 4",{exact:true})).toHaveCount(0);
  await click("Reveal →");
  await expect(grid.getByText("x = 4",{exact:true})).toBeVisible();
  await expect(grid.getByText("y = 2",{exact:true})).toHaveCount(0);
  await click("Reveal →");
  await expect(grid.getByText("y = 2",{exact:true})).toBeVisible();
  await click("Interact · Coordinate plane");
  const overlay=page.getByRole("dialog",{name:"Interactive classroom"});
  await expect(overlay.getByRole("status")).toHaveText("(4, 2)");
  await overlay.getByRole("button",{name:"Done",exact:true}).click();
  await click("Next →");
  await click("Reveal →");
  await expect(grid.getByText("x = 2",{exact:true})).toBeVisible();
  await expect(grid.getByText("x = 4",{exact:true})).toHaveCount(0);
  await click("Reveal →");
  await expect(grid.getByText("y = 4",{exact:true})).toBeVisible();
});

test("Live number-line arrows and water-cycle labels build one click at a time",async ({page})=>{
  const {presentation}=require("../../live-lesson");
  const mk=(subject,title,visual)=>({deckId:title,deck:{subject,slides:[{
    type:"content",title,modelStage:"i_do",bullets:[],visual}],images:[]}});
  const data=presentation({deckSnapshots:[
    mk("Maths","Number line",{type:"numberline",items:["0","20","5"]}),
    mk("Science","The water cycle",{type:"diagram",items:["Evaporation","Condensation","Precipitation","Collection"]})
  ]},s=>s);
  await page.setContent(offline());
  await page.evaluate(data=>{window.launchTeachLive(async()=>data)},data);
  const dlg=page.getByRole("dialog",{name:"Teach live"}), grid=dlg.locator(".tl-screen svg");
  const click=()=>dlg.getByRole("button",{name:"Reveal →",exact:true}).click();
  await expect(grid.getByText("5",{exact:true})).toHaveCount(0);
  for(const n of [5,10,15,20]){
    await click();
    await expect(grid.getByText(String(n),{exact:true})).toBeVisible();
  }
  await dlg.getByRole("combobox",{name:"Choose lesson"}).selectOption({index:1});
  for(const n of ["Evaporation","Condensation","Precipitation","Collection"]){
    await expect(grid.getByText(n,{exact:true})).toHaveCount(0);
    await click();
    await expect(grid.getByText(n,{exact:true})).toBeVisible();
  }
});
