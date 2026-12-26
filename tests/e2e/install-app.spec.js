const { test, expect } = require("@playwright/test");
const express = require("express");
const { once } = require("node:events");
const { registerWebApp } = require("../../lessonscope-web-app");
const { signInDisposableTeacher, expectNoPageOverflow } = require("./helpers");

test("teacher launcher opens the requested workspace section", async ({
  page,
}) => {
  await signInDisposableTeacher(page, "-install");
  for (const panel of ["lessons", "games"]) {
    await page.goto("/?launch=" + panel);
    await expect(page.locator("#" + panel + "Panel")).toBeVisible();
    await expect(page).toHaveURL(/\/$/);
  }
});

test("student PIN session launches student home and never opens the teacher workspace", async ({
  page,
}) => {
  await page.route("**/api/student/me", (route) =>
    route.fulfill({ json: { studentId: "TEST123", name: "Test Learner" } }),
  );
  await page.route("**/api/student/activities", (route) =>
    route.fulfill({ json: { live: [], todo: [] } }),
  );
  await page.route("**/api/student/my-work", (route) =>
    route.fulfill({ json: { work: [] } }),
  );
  await page.goto("/?launch=app", { waitUntil: "commit" });
  await expect(page).toHaveURL(/\/start$/);
  await expect(page.locator("#dashboard")).toBeVisible();
});

test("the install guide fits a phone and the classroom still opens after the server goes away", async ({
  page,
}) => {
  // A separate origin lets us really disconnect, including worker fetches.
  const app = express();
  registerWebApp(app);
  const server = app.listen(0, "127.0.0.1");
  const disconnect = () =>
    new Promise((resolve) => {
      server.close(resolve);
      server.closeAllConnections();
    });
  try {
    await once(server, "listening");
    const origin = "http://127.0.0.1:" + server.address().port;
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto(origin + "/install");
    await expect(page.locator("#modelStatus")).toContainText(
      "ready for offline use",
      { timeout: 15000 },
    );
    await expect(page.locator("#installAction")).toBeVisible();
    await page.locator("#installGuide summary").click();
    await expectNoPageOverflow(page);
    await page.evaluate(async () => {
      const sw = navigator.serviceWorker;
      await sw.ready;
      if (!sw.controller)
        await new Promise((resolve) =>
          sw.addEventListener("controllerchange", resolve, { once: true }),
        );
    });
    await disconnect();
    await page.goto(origin + "/?launch=app");
    await expect(
      page.getByRole("heading", { name: /reach LessonScope/ }),
    ).toBeVisible();
    await page.getByRole("link", { name: "Open classroom models" }).click();
    await expect(
      page.locator("dialog.ls-board[open] svg[role=img]"),
    ).toBeVisible();
    await page.goto(origin + "/codequest-academy.html?grade=2");
    await expect(page.locator("#academy")).toBeVisible();
    await expect(page.getByRole("button", {name:"Ask Captain Finn for a tip"})).toBeVisible();
  } finally {
    if (server.listening) await disconnect();
  }
});
