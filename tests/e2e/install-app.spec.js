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
    await expect(
      page.getByRole("button", { name: "Ask Captain Finn for a tip" }),
    ).toBeVisible();
  } finally {
    if (server.listening) await disconnect();
  }
});

test("teachers choose, update and remove a local offline lesson from My lessons", async ({
  page,
}) => {
  await signInDisposableTeacher(page, "-offline");
  const response = await page.request.post("/api/lesson-workspaces", {
    data: {
      context: {
        subject: "Maths",
        topic: "Offline test time",
        grade: "Grade 2",
        lessonPurpose: "lesson",
      },
      plan: {
        sections: [
          {
            heading: "Teaching activities",
            content: "Read the clock with a partner.",
          },
        ],
      },
      stage: "plan",
    },
  });
  expect(response.ok()).toBeTruthy();
  await page.goto("/install");
  await expect(page.locator("#modelStatus")).toContainText("ready for offline use",{timeout:15000});
  await page.goto("/?launch=lessons");
  const card = page
    .locator(".library-row")
    .filter({ hasText: "Offline test time" });
  await expect(card.getByText("Online only", { exact: false })).toBeVisible();
  await card.locator("summary").click();
  await card.getByRole("button", { name: "Make available offline" }).click();
  const dialog = page.locator("dialog.ols-password");
  await expect(dialog).toBeVisible({ timeout: 20000 });
  await dialog
    .getByLabel("Offline passphrase", { exact: true })
    .fill("Test offline password");
  await dialog.getByLabel("Repeat passphrase").fill("Test offline password");
  await dialog.getByRole("button", { name: "Continue" }).click();
  await expect(
    card.getByText("Available offline", { exact: false }),
  ).toBeVisible({ timeout: 15000 });
  await card.locator("summary").click();
  await card.getByRole("button", { name: "Remove offline copy" }).click();
  await expect(card.getByText("Online only", { exact: false })).toBeVisible();
  expect(
    (await (await page.request.get("/api/lesson-workspaces")).json()).lessons,
  ).toHaveLength(1);
});

test("saved plans are encrypted, unlock on an offline restart, and show downloaded pictures", async ({
  page,
}) => {
  const app = express();
  registerWebApp(app);
  app.get("/api/lesson-workspaces/test/offline", (_req, res) =>
    res.json({
      id: "test",
      title: "Offline time",
      subject: "Maths",
      grade: "Grade 2",
      updatedAt: "2026-12-01",
      plans: [
        {
          sections: [
            { heading: "Activity", content: "Draw the hands on a clock." },
          ],
        },
      ],
      decks: [
        {
          subject: "Maths",
          slides: [
            {
              title: "Clock",
              bullets: ["Read the clock"],
              image: "/ls-app/icon-192.png",
            },
          ],
        },
      ],
    }),
  );
  const server = app.listen(0, "127.0.0.1");
  const disconnect = () =>
    new Promise((resolve) => {
      server.close(resolve);
      server.closeAllConnections();
    });
  try {
    await once(server, "listening");
    const origin = "http://127.0.0.1:" + server.address().port;
    await page.goto(origin + "/install");
    await expect(page.locator("#modelStatus")).toContainText(
      "ready for offline use",
      { timeout: 15000 },
    );
    await page.goto(origin + "/ls-app/offline-lessons.html");
    const saving = page.evaluate(async () => {
      window.OfflineLessons.setOwner("test-owner");
      await window.OfflineLessons.save("test");
    });
    const dialog = page.locator("dialog.ols-password");
    await dialog
      .getByLabel("Offline passphrase", { exact: true })
      .fill("Test offline password");
    await dialog.getByLabel("Repeat passphrase").fill("Test offline password");
    await dialog.getByRole("button", { name: "Continue" }).click();
    await saving;
    await disconnect();
    await page.goto(origin + "/?launch=app");
    await page.getByRole("link", { name: "My offline lessons" }).click();
    await page.getByRole("button", { name: "Unlock offline lessons" }).click();
    await dialog
      .getByLabel("Offline passphrase", { exact: true })
      .fill("Test offline password");
    await dialog.getByRole("button", { name: "Continue" }).click();
    await page.getByRole("button", { name: "Open lesson plan" }).click();
    await expect(page.getByText("Draw the hands on a clock.")).toBeVisible();
    await page.getByRole("button", { name: "Back to offline lessons" }).click();
    await page.getByRole("button", { name: "Present offline" }).click();
    await expect(page.locator(".tl-picture")).toBeVisible();
    await expect
      .poll(() =>
        page.locator(".tl-picture").evaluate((img) => img.naturalWidth),
      )
      .toBeGreaterThan(0);
  } finally {
    if (server.listening) await disconnect();
  }
});
