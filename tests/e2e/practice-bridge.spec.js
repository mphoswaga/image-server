const {test,expect}=require("@playwright/test");
const {signInDisposableTeacher}=require("./helpers");
test("reviewed intervention text stays local until accepted, without clipping",async({page})=>{
  await signInDisposableTeacher(page,"-bridge");
  await page.goto("/?from=student360");
  const draft=page.locator("#practiceDraft"), focus=page.locator("#focus");
  await expect(draft).toBeVisible();
  await draft.fill("a".repeat(401));
  await page.locator("#applyPractice").click();
  await expect(page.locator("#practiceMessage")).toContainText("400");
  await expect(focus).toHaveValue("");
  await draft.fill("Find the error in a short loop.");
  await page.locator("#applyPractice").click();
  await expect(focus).toHaveValue("Find the error in a short loop.");
  await expect(page).not.toHaveURL(/short.loop/);
});
