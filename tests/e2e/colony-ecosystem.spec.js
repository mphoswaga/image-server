const { test, expect } = require('@playwright/test');
async function rank(page, n) {
  await expect(page.locator('#garden')).toHaveAttribute(
    'data-eco-rank',
    String(n),
  );
}
async function checkWildlife(page, n) {
  await expect(page.locator('#garden .eco-creature:visible')).toHaveCount(n);
}
test('fresh colony is dry, water and wildlife arrive before the queen and worker', async ({
  page,
}) => {
  test.setTimeout(90000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.clock.install();
  await page.setViewportSize({ width: 390, height: 844 });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('response', (r) => {
    if (r.url().includes('/ecosystem/') && !r.ok())
      errors.push(r.status() + r.url());
  });
  await page.goto('/class-cup.html?art=classic');
  await page.fill('#nickname', 'Fresh Earth');
  await page.press('#nickname', 'Enter');
  await page.click('#manual');
  await rank(page, 0);
  await checkWildlife(page, 0);
  await expect(page.locator('#garden .queen-chamber')).toBeHidden();
  await expect(page.locator('#garden .runner:visible')).toHaveCount(0);
  await page.clock.runFor(10300);
  await rank(page, 1);
  await checkWildlife(page, 0);
  for (let n = 2; n <= 7; n++) {
    await page.clock.runFor(5000);
    await rank(page, n);
    await checkWildlife(page, n - 1);
  }
  await page.clock.runFor(5000);
  await rank(page, 8);
  await expect(page.locator('#garden .fungus').first()).toHaveAttribute(
    'opacity',
    '1.000',
  );
  await page.clock.runFor(5000);
  await rank(page, 10);
  await expect(page.locator('#garden .queen-chamber')).toBeVisible();
  await expect(page.locator('#garden .runner:visible')).toHaveCount(1);
  for (const [width, height] of [
    [390, 844],
    [1366, 768],
    [844, 390],
  ]) {
    await page.setViewportSize({ width, height });
    const box = await page.locator('#garden > svg').boundingBox();
    expect(box.width).toBeGreaterThan(100);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  }
  await page.click('#void');
  await rank(page, 0);
  expect(errors).toEqual([]);
});
test('real microphone route responds to isolated and prolonged noise without erasing progress', async ({
  page,
}) => {
  test.setTimeout(120000);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.clock.install();
  await page.addInitScript(mockDevice);
  await page.addInitScript(() =>
    sessionStorage.setItem(
      'lessonscope.class-cup.v1',
      JSON.stringify({
        classes: [{ name: 'Oak', total: 600000, work: 600000, weeks: {} }],
        selected: 0,
        target: 25,
      }),
    ),
  );
  await page.goto('/class-cup.html?art=classic');
  await page.click('#confirmHabitat');
  await page.evaluate(() => (window.calls = 1));
  await page.selectOption('#minutes', '5');
  await page.click('#start');
  await page.clock.runFor(1500);
  await rank(page, 20);
  await checkWildlife(page, 6);
  await page.evaluate(() => (window.input = 0.15));
  await page.clock.runFor(350);
  await rank(page, 19);
  await expect(page.locator('#garden .eco-startled')).toHaveCount(1);
  await page.evaluate(() => (window.input = 0.005));
  await page.clock.runFor(4000);
  await rank(page, 19);
  await page.evaluate(() => (window.input = 0.15));
  await page.clock.runFor(350);
  await rank(page, 18);
  await page.clock.runFor(57000);
  await rank(page, 0);
  await checkWildlife(page, 0);
  await expect(page.locator('#garden .eco-fertile')).toHaveAttribute(
    'opacity',
    '0.000',
  );
  await page.evaluate(() => (window.input = 0.005));
  await page.clock.runFor(20400);
  await rank(page, 2);
  await checkWildlife(page, 1);
  await page.clock.runFor(35000);
  await rank(page, 9);
  await checkWildlife(page, 6);
  await page.clock.runFor(55000);
  await expect(page.locator('#garden .runner:visible')).toHaveCount(1);
  await page.click('#void');
  expect(
    await page.evaluate(
      () =>
        JSON.parse(sessionStorage.getItem('lessonscope.class-cup.v1'))
          .classes[0].work,
    ),
  ).toBe(600000);
});
test('each animal stays in place with an exclamation mark then visibly escapes', async ({
  page,
}) => {
  test.setTimeout(90000);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/class-cup.html?art=classic');
  await page.waitForLoadState('networkidle');
  await page.clock.install();
  // Lock wall time between assertions: real browser/network overhead must
  // not count toward the one-second startled pause.
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 2000));
  await page.evaluate(async () => {
    const url = '/class-cup-nest.mjs';
    const { createNest } = await import(url);
    const host = document.createElement('div');
    host.id = 'test-nest';
    host.style.cssText =
      'position:fixed;top:0;left:0;width:390px;height:220px;z-index:9999;overflow:hidden';
    document.getElementById('garden').remove();
    document.body.append(host);
    // createNest is the same live renderer. Rank 10 starts with the queen and worker.
    window.testNest = createNest(host);
    window.ecoShow = (n) =>
      window.testNest.show(600000, 'out', 0, 0, 600000, {
        rank: n,
        wet: n >= 1 ? 1 : 0,
        missing: true,
      });
    window.ecoShow(10);
  });
  const host = page.locator('#test-nest');
  for (const [from, to] of [
    [10, 9],
    [9, 8],
    [8, 7],
    [7, 6],
    [6, 5],
    [5, 4],
    [4, 3],
    [3, 2],
    [2, 1],
  ]) {
    await page.evaluate((n) => window.ecoShow(n), to);
    if (from === 8) continue;
    const esc = host.locator('.eco-escape[data-rank="' + from + '"]');
    await expect(esc.locator('.eco-startled')).toBeVisible();
    const pos = await esc.getAttribute('transform');
    await page.clock.runFor(800);
    expect(await esc.getAttribute('transform')).toBe(pos);
    await page.clock.runFor(800);
    expect(await esc.getAttribute('transform')).not.toBe(pos);
    await page.clock.runFor(2100);
    await expect(esc).toHaveCount(0);
  }
  // The normal-motion world continues rendering even after the final animal has gone.
  await page.evaluate(() => window.ecoShow(0));
  await page.clock.runFor(2600);
  await expect(host.locator('.eco-fertile')).toHaveAttribute(
    'opacity',
    '0.000',
  );
});
function mockDevice() {
  window.calls = window.stops = 0;
  Object.defineProperty(navigator, 'mediaDevices', { value: {} });
  navigator.mediaDevices.getUserMedia = async () => {
    if (!window.calls++) throw Error('denied');
    if (window.pending)
      await new Promise((resolve) => (window.allow = resolve));
    const track = (window.track = {
      enabled: true,
      readyState: 'live',
      stop() {
        window.stops++;
      },
    });
    return (window.stream = {
      active: true,
      getTracks: () => [track],
      getAudioTracks: () => [track],
    });
  };
  window.AudioContext = class {
    state = 'running';
    get currentTime() {
      return window.frozen ? 1 : performance.now() / 1000;
    }
    async resume() {}
    async close() {}
    createMediaStreamSource() {
      return { connect() {} };
    }
    createAnalyser() {
      return {
        fftSize: 64,
        getFloatTimeDomainData(a) {
          a.fill(window.input ?? 0.005);
        },
      };
    }
  };
}
