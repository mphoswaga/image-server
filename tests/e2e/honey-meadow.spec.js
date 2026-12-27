const { test, expect } = require('@playwright/test');

async function enter(page) {
  await page.goto('/class-cup.html?art=classic');
  await page.fill('#nickname', 'Willow');
  await page.press('#nickname', 'Enter');
  await page.click('#pickBee');
  await expect(page.locator('#hive .queen')).toBeHidden();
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
  await page.goto('/class-cup.html?art=classic');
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

test('recovered meadow loads its art files and respects reduced motion', async ({
  page,
}) => {
  const fetched = [];
  page.on('response', (r) => {
    if (r.ok() && r.url().includes('/honey-kingdom/'))
      fetched.push(r.url().split('/').pop());
  });
  await enter(page);
  await page.evaluate(async () => {
    const { hiveMap } = await import('/class-cup-hive.mjs');
    const el = document.createElement('div');
    document.body.append(el);
    hiveMap(el, 1800000);
  });
  await page.waitForLoadState('networkidle');
  await expect.poll(() => fetched, { timeout: 15000 }).toEqual(
    expect.arrayContaining(
      [
        'dry-valley',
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

test('earned quiet restores one species at a time, with fish first and bees last', async ({
  page,
}) => {
  await enter(page);
  await expect(page.locator('#watch')).toBeHidden();
  await page.evaluate(async () => {
    const { createHive } = await import('/class-cup-hive.mjs');
    const el = document.createElement('div');
    el.id = 'timeline';
    document.body.append(el);
    window.timeline = createHive(el);
  });
  for (const [time, count, flowers, bees] of [
    [0, 0, false, false],
    [14500, 0, false, false],
    [16000, 1, false, false],
    [20500, 2, false, false],
    [26000, 3, false, false],
    [31000, 4, false, false],
    [36000, 5, false, false],
    [43000, 5, true, false],
    [49999, 5, true, false],
    [51000, 5, true, true],
    [0, 0, false, false],
  ]) {
    await page.evaluate((ms) => timeline.show(ms, 'preview', 0), time);
    const scene = page.locator('#timeline');
    await expect(
      scene.locator(':is(.fish,.frog,.dragon,.butterfly):visible'),
    ).toHaveCount(count);
    if (count === 1)
      await expect(scene.locator('.fish:visible')).toHaveCount(1);
    await expect(scene.locator('.orchard i').first()).toBeVisible({
      visible: flowers,
    });
    await expect(scene.locator('.queen')).toBeVisible({ visible: bees });
    await expect(scene.locator('.flight:visible')).toHaveCount(bees ? 1 : 0);
  }
});
