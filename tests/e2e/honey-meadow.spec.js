const { test, expect } = require('@playwright/test');

async function enter(page) {
  await page.goto('/class-cup.html');
  await page.fill('#nickname', 'Willow');
  await page.press('#nickname', 'Enter');
  await page.click('#pickBee');
  await expect(page.locator('#hive .queen')).toBeVisible();
}

test('all flowers have reachable landings and every delivery advances the correct room', async ({
  page,
}) => {
  await enter(page);
  const data = await page.evaluate(async () => {
    const { workSite, workerFrame } = await import('/class-cup-hive.mjs');
    const landings = new Set();
    const rooms = new Set();
    for (let i = 0; i < 180; i++) {
      const ms = i * 10000;
      const site = workSite(ms + 3600);
      const bee = workerFrame(site, 0, ms + 3600);
      if (
        Math.abs(bee.x - site.flower[0]) > 0.01 ||
        Math.abs(bee.y - site.flower[1]) > 1 ||
        !bee.load
      )
        throw Error('missed flower ' + i);
      landings.add(site.flower.join());
      rooms.add(site.room);
      if (workSite(ms + 8700).delivered !== site.delivered + 1)
        throw Error('missed delivery ' + i);
      if (workerFrame(workSite(ms + 5100), 0, ms + 5100).pose !== 'pollen')
        throw Error('cargo missing');
      if (workerFrame(workSite(ms + 8850), 0, ms + 8850).pose !== 'strike')
        throw Error('hammer missing');
    }
    return [landings.size, rooms.size];
  });
  expect(data).toEqual([6, 6]);
});

test('the pond remains active at rest, and a saved map has no running flights', async ({
  page,
}) => {
  await page.goto('/class-cup.html');
  const report = await page.evaluate(async () => {
    const { createHive, hiveMap } = await import('/class-cup-hive.mjs');
    const container = document.getElementById('hive');
    const hive = createHive(container);
    hive.show(195000, 'out', 3, 3, 180000);
    const pond = container.querySelector('.fish');
    const tick = pond.getAnimations()[0].playState;
    const sleeping = container.querySelectorAll('[data-pose="sleep"]').length;
    const map = document.createElement('section');
    document.body.append(map);
    hiveMap(map, 1800000);
    const n = map.querySelectorAll('.cell[style*="opacity: 1"]').length;
    const flights = map.getAnimations({ subtree: true }).length;
    hive.stop();
    return { tick, sleeping, n, flights, hidden: container.hidden };
  });
  expect(report).toEqual({
    tick: 'running',
    sleeping: 4,
    n: 6,
    flights: 0,
    hidden: true,
  });
});

test('preview loads all eight new art files and respects reduced motion', async ({
  page,
}) => {
  const fetched = [];
  page.on('response', (r) => {
    if (r.ok() && r.url().includes('/honey-kingdom/'))
      fetched.push(r.url().split('/').pop());
  });
  await enter(page);
  await page.click('#watch');
  await page.waitForLoadState('networkidle');
  expect(fetched).toEqual(
    expect.arrayContaining(
      [
        'court',
        'queen',
        'valley',
        'plants',
        'treasures',
        'supplies',
        'pond',
        'comb',
      ].map((x) => x + '.webp'),
    ),
  );
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(page.locator('#hive .air')).toBeHidden();
  await expect
    .poll(() =>
      page
        .locator('#hive')
        .evaluate((el) => el.getAnimations({ subtree: true }).length),
    )
    .toBe(0);
});
