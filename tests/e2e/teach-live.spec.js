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
