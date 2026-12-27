const { test, expect } = require('@playwright/test');
test('animals hold for one second then travel offscreen', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/class-cup.html?art=classic');
  await page.waitForLoadState('networkidle');
  const results = await page.evaluate(async () => {
    const { createHive } = await import(
      performance
        .getEntriesByType('resource')
        .find((r) => r.name.includes('class-cup-hive.mjs')).name
    );
    const host = document.createElement('div');
    host.style.cssText = 'width:390px;position:fixed;top:0;left:0;z-index:999';
    document.body.append(host);
    const hive = createHive(host);
    const show = (rank, shown) =>
      hive.show(600000, 'out', 0, 8, 600000, { rank, shown, missing: true });
    show(17, 600000);
    const results = [];
    for (const [rank, shown] of [
      [16, 600000],
      [7, 49999],
      [6, 39999],
      [5, 34999],
      [4, 29999],
      [3, 24999],
      [2, 19999],
      [1, 14000],
    ]) {
      show(rank, shown);
      for (const el of host.querySelectorAll('.departing')) {
        if (el.dataset.rank === '7') {
          el.remove();
          continue;
        }
        const anim = el.getAnimations()[0];
        const at = (t) => {
          anim.pause();
          anim.currentTime = t;
          return el.getBoundingClientRect();
        };
        const start = at(0),
          wait = at(990),
          run = at(1700),
          end = at(3500);
        results.push([
          Number(el.dataset.rank),
          el.querySelector('.startled')?.textContent,
          start.x === wait.x && start.y === wait.y,
          Math.hypot(run.x - start.x, run.y - start.y) > 2,
          end.right < 0 || end.left > 390,
          getComputedStyle(el).opacity,
        ]);
        el.remove();
      }
    }
    hive.stop();
    return results;
  });
  expect(results.map((r) => r[0])).toEqual([
    17, 16, 15, 14, 13, 12, 11, 10, 9, 8, 6, 5, 4, 3, 2,
  ]);
  for (const [rank, ...rest] of results)
    expect(rest, 'rank ' + rank).toEqual(['!', true, true, true, '1']);
});
