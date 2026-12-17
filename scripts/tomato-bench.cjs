// Run with node scripts/tomato-bench.cjs [seconds] [CPU slowdown] [pilot|teacher].
// Local practice only. Repeatable busy scene, no school accounts or network traffic.
const { chromium } = require("playwright"),
  { pathToFileURL } = require("node:url"),
  path = require("node:path");
(async () => {
  const b = await chromium.launch();
  try {
    const page = await b.newPage({ viewport: { width: 1366, height: 768 } });
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Emulation.setCPUThrottlingRate", {
      rate: Number(process.argv[3] || 4),
    });
    const teacher = process.argv[4] === "teacher";
    await page.goto(
      pathToFileURL(path.resolve(__dirname, "../public/tomato/index.html"))
        .href +
        "?demo=1" +
        (teacher ? "&watch=1" : ""),
    );
    await page.click("#lives button:last-child");
    await page.click("#minutes button:last-child");
    await page.click("#open");
    await page.uncheck("#story");
    await page.evaluate(() => {
      for (let i = local.players.length; i < 30; i++)
        local.join(i, "Pilot " + i);
      practiceRoom();
    });
    await page.click("#start");
    await page.waitForFunction(() => arena.frame?.players.length === 30);
    await page.evaluate(() => {
      clearInterval(loop);
      local.crates = [];
      local.players.forEach((p, i) => {
        p.x = 1800 + (i % 6) * 195;
        p.y = 1250 + Math.floor(i / 6) * 155;
        p.nextQuiz = Infinity;
      });
      loop = setInterval(() => {
        for (const p of local.players) {
          p.shield = local.time + 2000;
          p.fireSpeed = p.firePower = 3;
          p.speedUntil = p.powerUntil = local.time + 5000;
          const angle = local.time * 0.001 + p.id;
          local.steer(p, {
            x: Math.cos(angle),
            y: Math.sin(angle),
            angle,
            fire: true,
          });
        }
        local.tick();
        if (local.time % 100 === 0)
          arena.update(TagWire.pack(local, watch ? null : local.players[0]));
      }, 50);
    });
    await page.waitForTimeout(2000);
    const heap = async () => {
      await cdp.send("HeapProfiler.collectGarbage");
      return Math.round(
        (await cdp.send("Runtime.getHeapUsage")).usedSize / 1024,
      );
    };
    const start = await heap();
    const sample = await page.evaluate(
      async (seconds) => {
        let prev = performance.now(),
          first = prev,
          d = [],
          peak = 0;
        do {
          const t = await new Promise(requestAnimationFrame);
          d.push(t - prev);
          prev = t;
          peak = Math.max(peak, arena.frame.shots.length);
        } while (prev - first < seconds * 1000);
        d.sort((a, b) => a - b);
        return {
          fps: Math.round((d.length * 1000) / (prev - first)),
          p95Ms: +d[Math.floor(0.95 * d.length)].toFixed(1),
          over50: d.filter((x) => x > 50).length,
          peakShots: peak,
          canvas: arena.canvas.width,
          elapsedGameMs: local.time,
          labelCount: arena.labels.size,
        };
      },
      Number(process.argv[2] || 30),
    );
    console.log({ ...sample, heapKiB: [start, await heap()] });
  } finally {
    await b.close();
  }
})();
