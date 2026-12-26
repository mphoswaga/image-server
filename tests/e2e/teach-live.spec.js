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
