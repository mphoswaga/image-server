const { test, expect } = require("@playwright/test"),
  pptxgen = require("pptxgenjs");
const { signInDisposableTeacher, expectNoPageOverflow } = require("./helpers");
async function create(page, rosterIds = []) {
  if (!rosterIds.length) await signInDisposableTeacher(page, "-tomato");
  const pptx = new pptxgen();
  pptx
    .addSlide()
    .addText("Computers have screens.", { x: 1, y: 1, w: 5, h: 1 });
  const r = await page.request.post("/api/game/from-pptx", {
    multipart: {
      file: {
        name: "devices.pptx",
        mimeType:
          "application/vnd.openxmlformats-officedocument.presentationml.presentation",
        buffer: await pptx.write({ outputType: "nodebuffer" }),
      },
      subject: "ICT",
      topic: "Devices",
      grade: "Grade 2",
      questionCount: "4",
      mode: "arcade",
      rosterIds: JSON.stringify(rosterIds),
    },
  });
  expect(r.ok(), await r.text()).toBeTruthy();
  const { gameId } = await r.json();
  expect(
    (
      await page.request.patch(`/api/game/${gameId}/questions`, {
        data: {
          questions: [
            {
              question: "Which device shows pictures?",
              options: ["Monitor", "Keyboard"],
              correctIndex: 0,
              explanation: "A monitor shows pictures.",
            },
            {
              question: "Which device types letters?",
              options: ["Mouse", "Keyboard"],
              correctIndex: 1,
            },
          ],
        },
      })
    ).ok(),
  ).toBeTruthy();
  return gameId;
}
const pastCutoff = "2025-01-01T00:00:00.000Z";
async function expireSet(page, id) {
  const response = await page.request.patch("/api/game/" + id + "/cutoff", {
    data: { cutoffAt: pastCutoff },
  });
  expect(response.ok(), await response.text()).toBeTruthy();
}
test("expired question set supports a class lobby, pilot controls, pause, reconnect and finish", async ({
  page,
  browser,
  baseURL,
}) => {
  const id = await create(page);
  await expireSet(page, id);
  await page.goto("/tomato/?game=" + id);
  await expect(page.locator("#pastCutoff")).toBeVisible();
  const opening = page.waitForResponse((r) =>
    r.url().endsWith("/api/game/" + id + "/tomato"),
  );
  await page.click("#open");
  const response = await opening;
  expect(response.ok(), await response.text()).toBeTruthy();
  await expect(page.locator("#start")).toBeDisabled();
  const students = [];
  try {
    for (const name of ["Mia", "Sam"]) {
      const p = await browser.newPage({ baseURL });
      students.push(p);
      const res = await p.request.post("/api/game/" + id + "/enter", {
        data: { studentId: "TAG-" + name, name, pin: "1234" },
      });
      expect(res.ok(), await res.text()).toBeTruthy();
      await p.goto("/play/" + id);
      await expect(p.locator("#lobby")).toBeVisible();
    }
    await page.click("#start");
    const p = students[0];
    await expect(p.locator("#briefing")).toBeVisible();
    await expect(p.locator("#skip")).toBeHidden();
    await expect(page.locator("#caption")).toContainText("Captain Sol");
    await page.click("#skip");
    await expect(p.locator("#identity")).toContainText("Mia");
    await expect(p.locator("#present")).toBeHidden();
    await expect(page.locator("#leaders li")).toHaveCount(2);
    await page.selectOption("#follow", "0");
    await expect.poll(() => page.evaluate(() => arena.follow)).toBe(0);
    await p.keyboard.down("Space");
    await expect(page.locator("#events")).toContainText("Mia tagged Sam");
    await p.keyboard.up("Space");
    await expect(students[1].locator("#quizKind")).toHaveText(
      "YOU WERE TAGGED!",
    );
    await expect(students[1].locator(".hitMark")).toBeVisible();
    await expect(page.locator("#effects")).toBeHidden();
    await expect(p.locator("#events")).toBeEmpty();
    await page.click("#pause");
    await expect(p.locator("#paused")).toBeVisible();
    await p.reload();
    await expect(p.locator("#paused")).toBeVisible();
    await page.click("#pause");
    await expect(p.locator("#identity")).toContainText("Mia");
    await p.keyboard.down("ArrowRight");
    await p.waitForFunction(() => arena.frame.players[0].x > 510);
    await p.keyboard.up("ArrowRight");
    page.once("dialog", (d) => d.accept());
    await page.click("[data-action=end]:visible");
    await expect(p.locator("#scores li")).toHaveCount(2);
    await page.click("#again");
    await expect(page.locator("#setup")).toBeVisible();
    const { games } = await (await page.request.get("/api/games")).json();
    expect(games.find((g) => g.id === id).cutoffAt).toBe(pastCutoff);
    await page.click("#open");
    await expect(page.locator("#ready")).toContainText("2 connected");
    await expect(page.locator("#fleetReadiness")).toContainText(
      "2 of 2 devices ready",
    );
  } finally {
    for (const p of students) await p.close();
  }
});
test("local practice and protected crate quiz", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/tomato/?demo=1");
  await page.click("#testConnection");
  await expect(page.locator("#connectionResult")).toContainText(
    "ms peak (5 requests)",
  );
  await page.click("#open");
  await page.click("#start");
  await page.waitForFunction(() => score.currentTime > 0.15 && !score.paused);
  await page.click("#sound");
  expect(await page.evaluate(() => score.muted)).toBeTruthy();
  await page.click("#skip");
  await expect(page.locator("#identity")).toContainText("You");
  await page.keyboard.down("ArrowRight");
  await expect(page.locator("#question")).toBeVisible();
  await page.keyboard.up("ArrowRight");
  await expect(page.locator(".hitMark")).toBeHidden();
  await expect(page.locator("#quizKind")).toHaveText("CRATE COLLECTED!");
  await expect(page.locator("#crateSlot .crate")).toHaveCSS(
    "animation-name",
    "pickupSpin",
  );
  await expect(page.locator("#power")).toBeHidden();
  await page
    .locator("#answers button")
    .nth(await page.evaluate(() => local.players[0].quiz.q.correctIndex))
    .click();
  await expect(page.locator("#power")).toBeVisible();
});
test("reduced motion keeps the pickup confirmation without spinning", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/tomato/?demo=1");
  await page.click("#open");
  await page.uncheck("#story");
  await page.click("#start");
  await expect(page.locator("#identity")).toContainText("You");
  await page.keyboard.down("ArrowRight");
  await expect(page.locator("#quizKind")).toHaveText("CRATE COLLECTED!");
  await page.keyboard.up("ArrowRight");
  await expect(page.locator("#crateSlot .crate")).toHaveCSS(
    "animation-name",
    "none",
  );
  await expect(page.locator("#answers button").first()).toBeEnabled();
});

for (const grouped of [false, true])
  test(
    "30 simultaneous student connections receive live frames" +
      (grouped ? " in six squads" : ""),
    async ({ page, baseURL, playwright }, info) => {
      test.skip(
        info.project.name !== "windows-100",
        "One local load test per suite",
      );
      const WebSocket = require("ws");
      const { unpack } = require("../../public/tomato/wire");
      const id = await create(page);
      await page.goto("/tomato/?game=" + id);
      await page.getByRole("button", { name: "Mouse only" }).click();
      if (grouped)
        await page.getByRole("button", { name: "Earth Defenders" }).click();
      await page.click("#open");
      await expect(page.locator("#lobby")).toBeVisible();
      const peers = [];
      try {
        for (let i = 0; i < 30; i++) {
          const ctx = await playwright.request.newContext({ baseURL });
          const auth = await ctx.post("/api/game/" + id + "/enter", {
            data: {
              studentId: "TAG-CLASS-" + i,
              name: "Pilot " + i,
              pin: "1234",
            },
          });
          expect(auth.ok(), await auth.text()).toBeTruthy();
          const r = await ctx.post("/api/game/" + id + "/tomato", {
            data: { action: "setup" },
          });
          const { key } = await r.json();
          await ctx.dispose();
          const ws = new WebSocket(
            baseURL.replace("http", "ws") + "/ws/tomato",
            key,
            { origin: baseURL },
          );
          const peer = { ws, frames: 0 };
          peers.push(peer);
          ws.on("message", (data, binary) => {
            if (!binary) {
              const message = JSON.parse(data);
              if (message.type === "room") peer.controls = message.controls;
              if (message.type === "probe")
                ws.send(
                  JSON.stringify({
                    type: "reading",
                    stamp: message.stamp,
                    fps: 60,
                  }),
                );
              return;
            }
            const snap = unpack(
              data.buffer.slice(data.byteOffset, data.byteOffset + data.length),
            );
            if (snap.players.length === (grouped ? 5 : 30)) peer.frames++;
            ws.send(
              JSON.stringify({
                type: "move",
                x: 1,
                y: 0,
                angle: i,
                fire: true,
              }),
            );
          });
        }
        await expect(page.locator("#ready")).toContainText("30 connected");
        await page.uncheck("#story");
        await page.click("#start");
        await expect
          .poll(() => Math.min(...peers.map((p) => p.frames)))
          .toBeGreaterThanOrEqual(20);
        expect(peers.every((p) => p.controls === "mouse")).toBe(true);
        if (grouped) {
          await expect(page.locator("#command button")).toHaveCount(6);
          await page.click("#devices");
          await expect(page.locator("#healthSummary")).toContainText(
            "30 pilots across 6 squads",
          );
          await expect(page.locator("#deviceRows tr")).toHaveCount(30);
          await expect(
            page.locator("#deviceRows small").filter({ hasText: "Orion" }),
          ).toHaveCount(5);
          await page.locator("#health button").click();
          await page.locator("#command button").nth(2).click();
          await expect(page.locator("#broadcastName")).toContainText("Orion");
          await expect(page.locator("#follow option")).toHaveCount(7);
          await page.click("#pause");
          await expect(page.locator("#paused")).toBeVisible();
          await page.click("#pause");
          await expect(page.locator("#paused")).toBeHidden();
          page.once("dialog", (d) => d.accept());
          await page.click("[data-action=end]:visible");
          await expect(page.locator("#scores li")).toHaveCount(6);
          return;
        }
        await expect(page.locator("#points")).toContainText("30 answering");
        await page.click("#devices");
        await expect(page.locator("#deviceRows tr")).toHaveCount(30);
        await expect(
          page.locator("#deviceRows tr").filter({ hasText: "Answering" }),
        ).toHaveCount(30);
        await expect(
          page.locator("#deviceRows tr").first().locator("td").nth(2),
        ).toContainText("ms");
        await page.locator("#health button").click();
        page.once("dialog", (d) => d.accept());
        await page.click("[data-action=end]:visible");
        await expect(page.locator("#scores li")).toHaveCount(30);
      } finally {
        for (const peer of peers) peer.ws.close();
      }
    },
  );
test("only the selected class joins from shared content", async ({
  page,
  browser,
  baseURL,
}, info) => {
  await signInDisposableTeacher(page, "-tomato-roster");
  const classes = [];
  for (const name of ["Green", "Gold"]) {
    const studentId =
      "TAG" + name + info.project.name.replace(/[^a-z0-9]/g, "");
    const response = await page.request.post("/api/roster", {
      data: {
        name,
        rows: [{ ID: studentId, Name: name }],
        idCol: "ID",
        nameCol: "Name",
      },
    });
    expect(response.ok(), await response.text()).toBeTruthy();
    classes.push({ id: (await response.json()).id, studentId, name });
  }
  const id = await create(
    page,
    classes.map((c) => c.id),
  );
  await expireSet(page, id);
  await page.goto("/tomato/?game=" + id);
  await page.selectOption("#rosters", classes[1].id);
  await page.click("#open");
  await expect(page.locator("#lobby")).toBeVisible();
  for (const c of classes) {
    const p = await browser.newPage({ baseURL });
    try {
      const r = await p.request.post("/api/game/" + id + "/enter", {
        data: { studentId: c.studentId, pin: "1234" },
      });
      expect(r.ok(), await r.text()).toBeTruthy();
      const response = await p.request.post("/api/game/" + id + "/tomato", {
        data: { action: "open" },
      });
      expect(response.status()).toBe(c === classes[1] ? 200 : 403);
      if (c === classes[1]) {
        await p.goto("/play/" + id);
        await expect(page.locator("#pilots")).toContainText("Gold");
        await expect(p.locator("#host")).toBeHidden();
      }
    } finally {
      await p.close();
    }
  }
});
test("projector switches views, wakes and stays in presentation for results", async ({
  page,
}, info) => {
  await page.goto("/tomato/?demo=1&watch=1");
  await page.click("#open");
  await page.uncheck("#story");
  await page.click("#start");
  await page.click("#present");
  if (info.project.name === "windows-100")
    await expect
      .poll(() => page.evaluate(() => !!document.fullscreenElement))
      .toBe(true);
  await expect(page.locator("#identity")).toHaveText("Cinematic Auto");
  await expect(page.locator("#leaders li")).toHaveCount(5);
  await expect(page.locator("#game")).toHaveClass(/idle/);
  await page.mouse.move(18, 30);
  await expect(page.locator("#game")).not.toHaveClass(/idle/);
  await page.selectOption("#follow", "-1");
  await expect(page.locator("#identity")).toHaveText("Galaxy View");
  await page.selectOption("#follow", "1");
  await expect(page.locator("#identity")).toHaveText("Kiwi");
  await expect(page.locator("#events")).toContainText("tagged");
  await page.click("[data-action=end]:visible");
  await page.click("#finishDialog .gold");
  await expect(page.locator("#awards")).toContainText("Tag accuracy");
  await expect(page.locator("#leave")).toBeVisible();
  await page.click("#leave");
  await expect(page.locator("#leave")).toBeHidden();
});

test("late joins, immediate flight and taps with 320 ms round trip, timed question and boost", async ({
  page,
  browser,
  baseURL,
}, info) => {
  test.skip(info.project.name !== "windows-100", "One delayed network session");
  test.setTimeout(45000);
  const id = await create(page);
  await page.goto("/tomato/?game=" + id);
  await page.click("#open");
  await page.uncheck("#story");
  const clients = [];
  async function join(name, slow = false) {
    const p = await browser.newPage({ baseURL });
    clients.push(p);
    if (slow)
      await p.addInitScript(() => {
        const Native = window.WebSocket;
        window.WebSocket = class extends Native {
          set onmessage(handler) {
            super.onmessage = (e) => setTimeout(() => handler(e), 160);
          }
          send(data) {
            setTimeout(() => {
              if (this.readyState === 1) super.send(data);
            }, 160);
          }
        };
      });
    const res = await p.request.post("/api/game/" + id + "/enter", {
      data: { studentId: "TT-DELAY-" + name, name, pin: "1234" },
    });
    expect(res.ok(), await res.text()).toBeTruthy();
    await p.goto("/play/" + id);
    return p;
  }
  try {
    const first = await join("Blue");
    await join("Red");
    await page.click("#start");
    await expect(first.locator("#identity")).toContainText("Blue");
    const late = await join("Amber", true);
    await expect(late.locator("#identity")).toContainText("Amber");
    await expect(page.locator("#points")).toContainText("3 flying");
    const trace = await late.evaluate(async () => {
      const next = () => new Promise((r) => requestAnimationFrame(r));
      const id = arena.room.you;
      const start = arena.predicted.y;
      const dir = start > arena.room.h / 2 ? "ArrowUp" : "ArrowDown";
      const at = performance.now();
      document.body.dispatchEvent(
        new KeyboardEvent("keydown", { code: dir, bubbles: true }),
      );
      const canvas = document.querySelector("canvas");
      canvas.dispatchEvent(
        new KeyboardEvent("keydown", { code: "Space", bubbles: true }),
      );
      canvas.dispatchEvent(
        new KeyboardEvent("keyup", { code: "Space", bubbles: true }),
      );
      const samples = [];
      while (performance.now() - at < 550) {
        await next();
        samples.push({
          t: performance.now() - at,
          shots: arena.ghosts.length,
          dy: Math.abs(arena.predicted.y - start),
          confirmed: arena.frame.shots.some((s) => s.owner === id),
        });
      }
      window.dispatchEvent(
        new KeyboardEvent("keyup", { code: dir, bubbles: true }),
      );
      return samples;
    });
    console.log(
      "First local shot and movement",
      trace.find((s) => s.shots && s.dy),
      "first server shot",
      trace.find((s) => s.confirmed),
    );
    expect(trace.find((s) => s.shots)?.t).toBeLessThan(150);
    expect(trace.find((s) => s.dy)?.t).toBeLessThan(150);
    expect(
      trace.some((s) => s.t < 275 && s.dy > 40 && !s.confirmed),
    ).toBeTruthy();
    expect(
      trace.filter((s) => s.t > 100 && s.t < 320).every((s) => s.shots === 1),
    ).toBeTruthy();
    await page.click("#pause");
    const paused = await join("Jade");
    await expect(paused.locator("#paused")).toBeVisible();
    await page.click("#pause");
    await expect(paused.locator("#identity")).toContainText("Jade");
    await expect(first.locator("#question")).toBeVisible({ timeout: 14000 });
    await expect(page.locator("#points")).toContainText("answering");
    await first
      .getByRole("button", { name: /Monitor|^B\. Keyboard/ })
      .first()
      .click();
    await expect(first.locator("#power")).toBeVisible();
    await expect(late.locator("#question")).toBeVisible({ timeout: 12000 });
    await expect(late.locator("#devices")).toBeHidden();
    await page.click("#devices");
    const row = page.locator("#deviceRows tr").filter({ hasText: "Amber" });
    await expect(row).toContainText("High delay");
    await expect(row).toContainText("Answering");
    await page.getByRole("button", { name: "Close", exact: true }).click();
    const previous = await late.evaluate(() => [
      arena.room.you,
      arena.until,
      document.querySelector("#prompt").textContent,
    ]);
    await late.evaluate(() => {
      window.disconnected = socket;
      socket.close();
    });
    await late.waitForFunction(
      () =>
        socket !== window.disconnected &&
        arena.frame &&
        !document.querySelector("#question").hidden,
    );
    expect(
      await late.evaluate(() => [
        arena.room.you,
        arena.until,
        document.querySelector("#prompt").textContent,
      ]),
    ).toEqual(previous);
  } finally {
    for (const p of clients) await p.close();
  }
});
test("mouse only flies without keys, throws and stops at the ship", async ({
  page,
}) => {
  await page.goto("/tomato/?demo=1");
  await page.getByRole("button", { name: "Mouse only" }).click();
  await page.click("#open");
  await page.uncheck("#story");
  await page.click("#start");
  await page.waitForFunction(() => arena.frame && Number.isFinite(arena.sx));
  const start = await page.evaluate(() => ({
    x: arena.sx,
    y: arena.sy,
    py: local.players[0].y,
  }));
  await page.keyboard.down("ArrowRight");
  await page.keyboard.down("Space");
  await page.waitForTimeout(220);
  expect(
    await page.evaluate(() => [local.players[0].x, local.players[0].thrown]),
  ).toEqual([475, 0]);
  await page.mouse.click(start.x, start.y + 170);
  await page.waitForFunction(
    (y) => local.players[0].y > y + 45 && local.players[0].thrown > 0,
    start.py,
  );
  const now = await page.evaluate(() => ({ x: arena.sx, y: arena.sy }));
  await page.mouse.move(now.x, now.y);
  await page.waitForFunction(() => !arena.dx && !arena.dy);
});

test("automatic Lite mode and recovery keep input active", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "windows-100", "Simulated slow frames");
  await page.addInitScript(() => {
    const raf = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (fn) => setTimeout(() => raf(fn), 55);
  });
  await page.goto("/tomato/?demo=1");
  await page.click("#open");
  await page.uncheck("#story");
  await page.click("#start");
  await page.waitForFunction(
    () => arena.reduced && arena.canvas.width < innerWidth,
  );
  await page.keyboard.down("Space");
  await page.waitForFunction(() => local.players[0].thrown > 0);
  await page.keyboard.up("Space");
  expect(
    await page.evaluate(() => {
      const timer = Object.create(Arena.prototype);
      Object.assign(timer, { reduced: true, smoothSamples: 0 });
      for (let t = 16; t < 16000; t += 16) {
        timer.sample(t);
        timer.lastPaint = t;
      }
      return timer.reduced;
    }),
  ).toBe(false);
});

test("learner throw sound plays once per volley and respects mute", async ({
  page,
}, info) => {
  await page.addInitScript(() => {
    window.pops = 0;
    const start = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (...args) {
      window.pops++;
      return start.apply(this, args);
    };
  });
  await page.goto("/tomato/?demo=1");
  await page.click("#open");
  await page.uncheck("#story");
  await page.click("#start");
  await page.waitForFunction(() => arena.frame?.players.length);
  await page.evaluate(() => {
    Object.assign(local.players[0], {
      firePower: 2, powerUntil: 10000, fireSpeed: 3, speedUntil: 10000,
    });
    local.players[0].shield = 10000;
  });
  await page.waitForFunction(() => arena.frame.players[0].boost);
  const fire = async () =>
    info.project.use.hasTouch
      ? page.tap("#throw")
      : page.keyboard.press("Space");
  await fire();
  await page.waitForFunction(() => local.players[0].thrown >= 3);
  expect(await page.evaluate(() => window.pops)).toBe(1);
  await page.click("#effects");
  await page.waitForTimeout(250);
  await fire();
  await page.waitForFunction(() => local.players[0].thrown >= 6);
  expect(await page.evaluate(() => window.pops)).toBe(1);
  await page.click("#effects");
  await page.waitForTimeout(250);
  await page.mouse.click(255, 210);
  await page.waitForFunction(() => window.pops === 2);
  await expect
    .poll(() => page.evaluate(() => arena.audio.state))
    .toBe("running");
});

test("Earth Defenders stops the whole class, resumes on the same boss and admits a late pilot", async ({
  page,
  browser,
  baseURL,
}, info) => {
  test.skip(info.project.name !== "windows-100", "Shared room clock");
  test.setTimeout(165000);
  const id = await create(page);
  await page.goto("/tomato/?game=" + id);
  await page.getByRole("button", { name: "Earth Defenders" }).click();
  await page.click("#open");
  await page.uncheck("#story");
  const pilots = [];
  async function join(name) {
    const p = await browser.newPage({ baseURL });
    pilots.push(p);
    const auth = await p.request.post("/api/game/" + id + "/enter", {
      data: { studentId: "FLEET-" + name, name, pin: "1234" },
    });
    expect(auth.ok()).toBeTruthy();
    await p.goto("/play/" + id);
    return p;
  }
  try {
    const one = await join("Pip"),
      two = await join("Nova");
    await page.click("#start");
    await expect(one.locator("#missionBar")).toContainText("First boss");
    await expect(page.locator("#bossName")).toHaveText("Swarm Queen", {
      timeout: 75000,
    });
    for (const p of [page, one, two])
      await expect(p.locator("#arrival")).toBeVisible();
    await page.click("#pause");
    await expect(one.locator("#paused")).toBeVisible();
    const late = await join("Sol");
    await expect(late.locator("#bossName")).toHaveText("Swarm Queen");
    const time = await one.evaluate(() => arena.frame.time);
    await one.waitForTimeout(600);
    expect(await one.evaluate(() => arena.frame.time)).toEqual(time);
    await page.click("#pause");
    await expect(one.locator("#skipOrigin")).toBeHidden();
    await page.click("#skipOrigin");
    for (const p of [page, one, two, late]) {
      await expect(p.locator("#arrival")).toBeHidden({ timeout: 15000 });
      await expect(p.locator("#missionBar")).toContainText("Swarm Queen 100%");
      expect(await p.evaluate(() => arena.frame.defense.enemies[0].id)).toBe(0);
    }
    page.once("dialog", (d) => d.accept());
    await page.click("[data-action=end]:visible");
    await expect(page.locator("#winner")).toContainText("Mission ended");
  } finally {
    for (const p of pilots) await p.close();
  }
});
test("squad practice shows the class grid, follows a squad and awards the best score", async ({
  page,
}) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/tomato/?demo=1&watch=1");
  await page.getByRole("button", { name: "Squad Battles" }).click();
  await page.selectOption("#squadCount", "3");
  await page.click("#open");
  await page.uncheck("#story");
  await page.click("#start");
  await expect(page.locator("#command button")).toHaveCount(3);
  await page.locator("#command button").nth(1).click();
  await expect(page.locator("#broadcastName")).toContainText("Phoenix");
  await page.selectOption("#sector", "auto");
  await page.evaluate(() => league.groups.forEach((g) => (g.time += 15000)));
  await expect(page.locator("#broadcastName")).toContainText("Orion");
  await page.evaluate(() => {
    league.groups[0].players.forEach((p) => {
      p.correct = 3;
      p.asked = 3;
      p.team = 4;
    });
  });
  page.once("dialog", (d) => d.accept());
  await page.click("[data-action=end]:visible");
  await expect(page.locator("#winner")).toContainText("Aurora wins!");
  await expect(page.locator("#scores li")).toHaveCount(3);
  expect(errors).toEqual([]);
});

test("Earth Defenders previews the same entrances and reactions as the game and stops them on exit", async ({
  page,
}) => {
  await page.goto("/tomato/?demo=1");
  await expect(page.locator("#castPreview")).toBeHidden();
  await page.getByRole("button", { name: "Earth Defenders" }).click();
  await page.locator("#castChoice").selectOption("1");
  await page.click("#previewOrigin");
  await expect(page.locator("#lanternGate")).toBeVisible();
  await expect(page.locator("#bossName")).toHaveText("Titan Crusher");
  await page.click("#skipOrigin");
  await expect(page.locator("#setup")).toBeVisible();
  await page.click("#listenIntro");
  await expect(page.locator("#castQuote")).toContainText(
    await page.evaluate(() => Mission.chapters[1][2]),
  );
  await expect(page.locator("#listenIntro")).toHaveText("Stop");
  await page.click("#listenRage");
  await expect(page.locator("#castQuote")).toContainText(
    await page.evaluate(() => Battle.taunts[1]),
  );
  await expect(page.locator("#listenIntro")).toHaveText("Entrance");
  await page.click("#open");
  await expect(page.locator("#castQuote")).toHaveText("");
  await expect(page.locator("#voiceNote")).toBeVisible();
});

test("The Last Lantern preview closes without opening a match or revealing scores", async ({page})=>{
  await page.goto("/tomato/?demo=1");
  await expect(page.locator("#previewEnd")).toBeHidden();
  await page.getByRole("button", {name:"Earth Defenders"}).click();
  await page.getByRole("button", {name:"Preview ending"}).click();
  await expect(page.locator("#lanternEnd")).toBeVisible();
  await expect(page.locator("#homeTitle")).toHaveText(/last lantern|window|City/i);
  await page.getByRole("button",{name:"Close preview"}).click();
  await expect(page.locator("#setup")).toBeVisible();
  await expect(page.locator("#heroes")).toBeHidden();
  await expect(page.locator("#game")).toBeHidden();
  await page.click("#open");
  await page.click("#start");
  await expect(page.locator("#lanternOpen")).toBeVisible();
  await page.click("#skip");
  await expect(page.locator("#nightEarth")).toBeVisible();
  await expect(page.locator("#lanternOpen")).toBeHidden();
});
