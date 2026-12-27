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

const { test, expect } = require('@playwright/test');

test('standalone guest rounds', async ({ page }, info) => {
  test.setTimeout(90000);
  const unexpected = [];
  page.on('pageerror', (e) => unexpected.push(e.message));
  page.on('request', (req) => {
    if (
      req.method() !== 'GET' ||
      !/^\/(class-cup\.html\?art=classic|class-cup(-hive|-nest|-ecosystem|-nature)?\.mjs\?v=[a-f0-9]{8}|class-cup\.css\?v=[a-f0-9]{8}|class-cup-(round|nest|art|growth)\.mjs|assets\/honey-kingdom\/founders\.webp|assets\/colonyquest\/ecosystem\/[a-z-]+\.webp|assets\/colonyquest\/(living-underground|living-chamber|pip-worker|queen|guardian)\.webp|lessonscope-logo\.svg)$/.test(
        new URL(req.url()).pathname + new URL(req.url()).search,
      )
    )
      unexpected.push(req.url());
  });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.clock.install();
  await page.addInitScript(mockDevice);
  const snap = async (name) => {
    if (process.env.CUP_SHOTS)
      await page.screenshot({
        path: info.outputPath(name + '.png'),
        fullPage: true,
      });
    expect(
      await page.evaluate(() => document.body.scrollWidth <= innerWidth),
    ).toBe(true);
  };
  await page.setViewportSize({ width: 1280, height: 720 });
  const res = await page.goto('/class-cup.html?art=classic');
  expect(res.headers()['permissions-policy']).toContain('microphone=(self)');
  const click = (id) => page.locator('#' + id).click();
  const create = async (name) => {
    await page.fill('#nickname', name);
    await page.press('#nickname', 'Enter');
  };
  await create('Mint Orbit');
  await click('add');
  await create('Amber Kite');
  await click('rename');
  await create('Copper Kite');
  await page.selectOption('#classes', '0');
  await page.reload();
  await expect(page.locator('#classes')).toHaveValue('0');
  await expect(page.locator('#classes option').last()).toHaveText(
    'Copper Kite',
  );
  expect(await page.evaluate(() => window.calls)).toBe(0);
  await snap('setup');
  await click('confirmHabitat');
  await click('start');
  await expect(page.locator('#notice')).toContainText('unavailable');
  expect(await page.evaluate(() => window.calls)).toBe(1);
  await click('manual');
  await click('toggle');
  await page.clock.runFor(1500);
  await expect(page.locator('#earned')).toHaveText('0s');
  await click('void');
  await click('calibrate');
  await expect(page.locator('#check')).toBeVisible();
  await click('start');
  await page.clock.runFor(1500);
  await snap('live');
  await click('void');
  expect(await page.evaluate(() => window.stops)).toBe(1);
  await click('start');
  await page.clock.runFor(120100);
  await expect(page.locator('#score')).toHaveText('120s within target');
  await expect(page.locator('.built')).toHaveCount(1);
  expect(
    await page
      .locator('.newRoom .interior')
      .first()
      .evaluate((el) => getComputedStyle(el).animationName),
  ).toBe('none');
  expect(await page.evaluate(() => window.stops)).toBe(2);
  await snap('finish');
  await page.setViewportSize({ width: 390, height: 844 });
  await snap('phonefinish');
  await click('again');
  await snap('phone');
  await click('manual');
  await snap('practice');
  await page.clock.runFor(120100);
  await expect(page.locator('#kind')).toContainText('UNRANKED');
  await click('again');
  await page.evaluate(() => (window.input = 0.15));
  await click('start');
  await page.clock.runFor(120100);
  await click('summary');
  await expect(page.locator('#ranking tbody td')).toHaveText([
    '1',
    'Mint Orbit',
    '500',
    '50%',
    '1',
  ]);
  await expect(page.locator('#latest tbody td')).toHaveText([
    'Mint Orbit',
    '0s',
    '120s',
    'Copper Kite',
    'Not played',
    'Not played',
  ]);
  await page.keyboard.press('Escape');
  await click('again');
  await click('start');
  await page.evaluate(() =>
    window.dispatchEvent(new PageTransitionEvent('pagehide')),
  );
  expect(await page.evaluate(() => window.stops)).toBe(4);
  expect(unexpected).toEqual([]);
});

test('cancel permission, lose signal, switch applications and recover without backfill', async ({
  page,
}) => {
  const base = Date.now();
  await page.clock.install({ time: new Date(base) });
  await page.clock.pauseAt(new Date(base + 5000));
  await page.addInitScript(mockDevice);
  await page.goto('/class-cup.html?art=classic');
  await page.fill('#nickname', 'Cloud Mint');
  await page.press('#nickname', 'Enter');
  await page.click('#confirmHabitat');
  await page.evaluate(() => {
    window.calls = 1;
    window.pending = true;
  });
  await page.click('#start');
  await page.click('#calibrate');
  await page.evaluate(() => window.allow());
  expect(await page.evaluate(() => window.stops)).toBe(1);
  await expect(page.locator('#setup')).toBeVisible();
  await page.evaluate(() => {
    window.pending = false;
    window.input = 0.000001;
  });
  await page.click('#start');
  await page.clock.runFor(1300);
  await expect(page.locator('#earned')).toHaveText('1s');
  const progress = () => page.locator('progress').evaluate((el) => el.value);
  const before = await progress();
  for (const change of [
    () => (window.track.muted = true),
    () => Object.assign(window.track, { muted: false, enabled: false }),
    () => {
      window.track.enabled = true;
      window.stream.active = false;
    },
    () => {
      window.stream.active = true;
      window.input = 0;
    },
    () => {
      window.input = 0.000001;
      window.frozen = true;
    },
    () => {
      window.frozen = false;
      window.dispatchEvent(new Event('blur'));
    },
    () => {
      window.dispatchEvent(new Event('focus'));
      Object.defineProperty(document, 'hidden', {
        configurable: true,
        value: true,
      });
      document.dispatchEvent(new Event('visibilitychange'));
    },
    () => {
      delete document.hidden;
      document.dispatchEvent(new Event('visibilitychange'));
      window.track.readyState = 'ended';
    },
  ]) {
    await page.evaluate(change);
    await page.clock.runFor(450);
    expect(await progress()).toBe(before);
  }
  await page.evaluate(() => window.track.onended());
  await expect(page.locator('#notice')).toContainText('unavailable');
  expect(await page.evaluate(() => window.stops)).toBe(2);
  await page.click('#start');
  await page.clock.runFor(1100);
  const initial = await progress();
  await page.clock.fastForward(30000);
  expect(await progress()).toBe(initial);
  await page.clock.runFor(1300);
  expect(await progress()).toBeGreaterThan(initial + 1000);
  await expect(page.locator('#clock')).toHaveText('1:28');
  await page.click('#void');
  expect(await page.evaluate(() => window.stops)).toBe(3);
});

test('live low-level Web Audio signal earns time without hardware', async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'mediaDevices', {
      value: {
        async getUserMedia() {
          const source = new AudioContext();
          await source.resume();
          const tone = source.createOscillator();
          const gain = source.createGain();
          gain.gain.value = 0.0001;
          const sink = source.createMediaStreamDestination();
          tone.connect(gain).connect(sink);
          tone.start();
          window.source = source;
          window.track = sink.stream.getAudioTracks()[0];
          return sink.stream;
        },
      },
    });
  });
  await page.goto('/class-cup.html?art=classic');
  await page.fill('#nickname', 'Blue Pebble');
  await page.press('#nickname', 'Enter');
  await page.click('#confirmHabitat');
  await page.click('#start');
  await expect(page.locator('#earned')).toHaveText('1s');
  await page.evaluate(() => (window.track.enabled = false));
  await expect(page.locator('#caption')).toHaveText('No signal');
  await page.click('#void');
  expect(await page.evaluate(() => window.track.readyState)).toBe('ended');
  await page.evaluate(() => window.source.close());
});

test('optional local saving, map, long practice and removal', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.clock.install();
  await page.goto('/class-cup.html?art=classic');
  await page.fill('#nickname', 'Honeydew');
  await page.press('#nickname', 'Enter');
  await page.check('#keep');
  await page.selectOption('#minutes', '5');
  await page.evaluate(() => sessionStorage.clear());
  await page.reload();
  await expect(page.locator('#classes option')).toHaveText('Honeydew');
  await page.click('#map');
  await expect(page.locator('#road li')).toHaveCount(6);
  await page.keyboard.press('Escape');
  await page.click('#manual');
  await expect(page.locator('#goal')).toHaveText('3m 45s');
  await page.click('#void');
  await page.uncheck('#keep');
  expect(
    await page.evaluate(() => localStorage.getItem('lessonscope.class-cup.v1')),
  ).toBeNull();
});

test('focus view digs, sleeps and resumes without banking practice', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.clock.install();
  await page.goto('/class-cup.html?art=classic');
  await page.fill('#nickname', 'Builders');
  await page.press('#nickname', 'Enter');
  await page.click('#manual');
  const tunnel = page.locator('#garden .bore').first();
  const reach = () => tunnel.getAttribute('stroke-dasharray');
  const start = await reach();
  await page.clock.runFor(6000);
  expect(await reach()).not.toEqual(start);
  await page.click('#toggle');
  await page.clock.runFor(300);
  await expect(page.locator('#garden')).toHaveAttribute('data-speed', '0');
  const asleep = await reach();
  await page.clock.runFor(3000);
  expect(await reach()).toEqual(asleep);
  for (const [width, height] of [
    [1366, 768],
    [390, 844],
    [844, 390],
  ]) {
    await page.setViewportSize({ width, height });
    const bounds = await page.locator('#garden').boundingBox();
    expect(bounds.height).toBeGreaterThan(height * 0.66);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  }
  await page.click('#toggle');
  await page.clock.runFor(1400);
  expect(await reach()).not.toEqual(asleep);
  await page.click('#void');
  await expect(page.locator('#map')).toContainText('Level 0');
});

test('workers carry soil, sleep when noisy and wake on a real animation frame', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.addInitScript(mockDevice);
  await page.addInitScript(() =>
    sessionStorage.setItem(
      'lessonscope.class-cup.v1',
      JSON.stringify({
        classes: [{ name: 'Oak', total: 130000, work: 130000, weeks: {} }],
        selected: 0,
        target: 25,
      }),
    ),
  );
  await page.goto('/class-cup.html?art=classic');
  await page.click('#confirmHabitat');
  await page.evaluate(() => {
    window.calls = 1;
  });
  await page.click('#start');
  const field = page.locator('#garden');
  const worker = field.locator('.runner:visible');
  const position = () => worker.getAttribute('transform');
  const first = await position();
  await expect.poll(position).not.toEqual(first);
  await page.evaluate(() => {
    window.input = 0.15;
  });
  await expect(field).toHaveAttribute('data-state', 'out');
  await expect(worker.locator('.zzz')).toBeVisible();
  const paused = await position();
  await expect(page.locator('#clock')).not.toHaveText(
    await page.locator('#clock').textContent(),
  );
  expect(await position()).toBe(paused);
  await page.evaluate(() => {
    window.input = 0.005;
  });
  await expect(field).toHaveAttribute('data-state', 'rest');
  await expect(page.locator('#caption')).toContainText('Stay quiet');
  await expect(page.locator('#reading')).toContainText('target');
  await expect(field).toHaveAttribute('data-state', 'lit', { timeout: 19000 });
  await expect.poll(position).not.toEqual(paused);
  await page.click('#void');
});

test('an egg opens, a helper joins the dig and paused practice cannot hatch more', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const base = Date.now();
  await page.clock.install({ time: new Date(base) });
  await page.clock.pauseAt(new Date(base + 5000));
  await page.goto('/class-cup.html?art=classic');
  await page.fill('#nickname', 'Builders');
  await page.press('#nickname', 'Enter');
  await page.click('#manual');
  await expect(page.locator('#garden .queen')).toHaveCount(1);
  await expect(page.locator('#garden .runner:visible')).toHaveCount(0);
  await page.clock.runFor(51000);
  await expect(page.locator('#garden .runner:visible')).toHaveCount(1);
  await page.clock.runFor(8000);
  await expect(page.locator('#crew')).toContainText('1 worker · 1.0×');
  await page.clock.runFor(1100);
  await expect(page.locator('#crew')).toContainText('2 workers · 1.1×');
  const helper = page.locator('.helper').first();
  await expect(helper.locator('.egg')).toHaveCSS('opacity', '1');
  await page.clock.runFor(3000);
  await expect(helper.locator('.egg')).toHaveCSS('opacity', '0');
  await expect(helper.locator('.newAnt')).toBeVisible();
  await page.click('#toggle');
  await page.clock.runFor(21000);
  await expect(page.locator('#crew')).toContainText('2 workers · 1.1×');
  await page.click('#void');
  await expect(page.locator('#map')).toContainText('Dry earth');
});

test('large hatch preview works without a class or mic and replays with reduced motion', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.clock.install();
  await page.addInitScript(mockDevice);
  await page.goto('/class-cup.html?art=classic');
  const demo = page.locator('#garden .helper').last();
  await expect(demo).toBeHidden();
  await page.click('#watch');
  await page.clock.runFor(500);
  const egg = await demo.locator('.egg').boundingBox();
  expect(egg.width).toBeGreaterThan(85);
  await page.clock.runFor(2200);
  await expect(demo.locator('.egg')).toHaveCSS('opacity', '0');
  await expect(demo.locator('.newAnt')).toBeVisible();
  await page.clock.runFor(3500);
  await expect(demo).toBeHidden();
  await page.click('#watch');
  await expect(demo).toBeVisible();
  expect(await page.evaluate(() => window.calls)).toBe(0);
});

test('teacher saves a completed round and resumes a private roster without browser storage', async ({
  page,
  browser,
}) => {
  test.setTimeout(90000);
  const { signInDisposableTeacher } = require('./helpers');
  await signInDisposableTeacher(page, '-cup');
  const r = await page.request.post('/api/roster', {
    data: {
      name: 'Oak Grove',
      idCol: 'id',
      nameCol: 'name',
      rows: [{ id: 'TREE1', name: 'Private pupil' }],
    },
  });
  expect(r.ok()).toBeTruthy();
  const { id } = await r.json();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.clock.install();
  await page.addInitScript(mockDevice);
  await expect(page.locator('#deskClassCup')).toBeVisible();
  await expect(page.locator('#deskClassCup')).toHaveAttribute(
    'href',
    '/class-cup.html',
  );
  await expect(page.locator('#classCupLink')).toBeVisible();
  await page.locator('#findTask').click();
  await page.locator('#taskQuery').fill('quiet');
  await expect(page.locator('#taskResults')).toContainText('Class Cup');
  await page.locator('#taskClose').click();
  await page.locator('#classCupLink').click();
  await expect(page).toHaveURL(/\/class-cup\.html$/);
  await page.click('#accountClasses');
  await expect(page.locator('#classes option')).toHaveText('Oak Grove');
  await page.click('#pickBee');
  await page.click('#confirmHabitat');
  await expect(page.locator('#choiceNote')).toContainText('Choose again');
  await page.evaluate(() => (window.calls = 1));
  await page.click('#start');
  await expect(page.locator('#live')).toBeVisible();
  await page.clock.runFor(120150);
  await expect(page.locator('#sync')).toContainText('Saved to Oak Grove');
  await page.evaluate(() => {
    localStorage.clear();
    sessionStorage.clear();
  });
  await page.reload();
  await page.click('#accountClasses');
  await expect(page.locator('#map')).toContainText('3 workers');
  const url = '/api/rosters/class-cup';
  const saved = await (await page.request.get(url)).json();
  expect(saved.classes[0].total).toBe(120000);
  await expect(page.locator('#natureView')).toBeVisible();
  await expect(page.locator('#natureView')).toHaveAttribute('data-theme', 'bees');
  await expect(page.locator('#natureView')).toHaveAttribute('data-species', /beeworker/);
  await expect(page.locator('#hive')).toBeHidden();
  await expect(page.locator('#habitats')).toBeHidden();
  const [month] = Object.keys(saved.classes[0].habitats);
  expect(saved.classes[0].habitats[month]).toBe('bees');
  const conflict = await page.request.post(url + '/habitat', {
    data: {
      id,
      month,
      offset: await page.evaluate(() => new Date().getTimezoneOffset()),
      habitat: 'ants',
    },
  });
  expect(conflict.status()).toBe(409);
  expect(JSON.stringify(saved)).not.toContain('Private pupil');
  const other = await browser.newPage();
  try {
    await signInDisposableTeacher(other, '-other');
    expect((await (await other.request.get(url)).json()).classes).toHaveLength(
      0,
    );
    const week = await page.evaluate(() => {
      const d = new Date();
      return d.toISOString().slice(0, 10);
    });
    const response = await other.request.post(url, {
      data: {
        id,
        token: '12345678-1234-1234-1234-123456789abc',
        ms: 120000,
        length: 120000,
        week,
      },
    });
    expect(response.status()).toBe(404);
  } finally {
    await other.close();
  }
});

test('ColonyQuest artwork is visible in the rendered nest', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() =>
    sessionStorage.setItem(
      'lessonscope.class-cup.v1',
      JSON.stringify({
        classes: [{ name: 'Oak', total: 130000, work: 130000, weeks: {} }],
        selected: 0,
        target: 25,
      }),
    ),
  );
  await page.goto('/class-cup.html?art=classic');
  const scene = page.locator('#garden');
  await expect(scene.locator('image[href$="pip-worker.webp"]')).toHaveCount(1);
  await expect(scene.locator('image[href$="queen.webp"]')).toHaveCount(1);
  // Check actual pixels, since an SVG reference may exist but fail to paint.
  const colours = async () => {
    const png = await scene.screenshot();
    return page.evaluate(async (encoded) => {
      const bytes = Uint8Array.from(atob(encoded), (s) => s.charCodeAt(0));
      const image = await createImageBitmap(
        new Blob([bytes], { type: 'image/png' }),
      );
      const c = document.createElement('canvas');
      c.width = image.width;
      c.height = image.height;
      const ctx = c.getContext('2d');
      ctx.drawImage(image, 0, 0);
      const pix = ctx.getImageData(0, 0, c.width, c.height).data;
      let scarf = 0,
        cape = 0;
      for (let i = 0; i < pix.length; i += 4) {
        const r = pix[i],
          g = pix[i + 1],
          b = pix[i + 2];
        if (g > r + 35 && b > r + 28 && g > 65) scarf++;
        if (b > g + 32 && r > g + 25 && b > 85) cape++;
      }
      return scarf > 8 && cape > 20;
    }, png.toString('base64'));
  };
  await expect.poll(colours).toBe(true);
});

test('saved districts, guards and live weekly target survive a reload', async ({
  page,
}) => {
  await page.addInitScript(mockDevice);
  await page.goto('/class-cup.html?art=classic');
  await page.evaluate(async () => {
    const { weekKey } = await import('/class-cup-growth.mjs');
    sessionStorage.setItem(
      'lessonscope.class-cup.v1',
      JSON.stringify({
        selected: 0,
        target: 25,
        classes: [
          { name: 'Blue', total: 1800000, work: 3100000 },
          {
            name: 'Red',
            weeks: { [weekKey()]: { length: 120000, earned: 90000 } },
          },
        ],
      }),
    );
  });
  await page.reload();
  await expect(page.locator('.guard').first()).toBeVisible();
  await page.click('#map');
  await expect(page.locator('#road')).toContainText('Barracks');
  await page.selectOption('#districtList', '0');
  await expect(page.locator('#road')).toContainText('Scout tunnel');
  await page.keyboard.press('Escape');
  await page.click('#confirmHabitat');
  await page.evaluate(() => (window.calls = 1));
  await page.click('#start');
  await expect(page.locator('#leader')).toContainText('Red · 750');
  await expect(page.locator('#gap')).toContainText('to lead');
  await expect(page.locator('#pace')).toContainText('Blue');
  await page.click('#void');
  await expect(page.locator('#hud')).toBeHidden();
});

test('teachers can view last month’s winner and switch back to the Weekly Cup', async ({
  page,
}) => {
  await page.goto('/class-cup.html?art=classic');
  await page.evaluate(async () => {
    const { weekKey, monthKey, record } = await import('/class-cup-growth.mjs');
    const today = new Date();
    const last = new Date(today.getFullYear(), today.getMonth() - 1, 15);
    const oak = { name: 'Oak' },
      pine = { name: 'Pine' };
    record(oak, { ms: 90000 }, 120000, weekKey(last), monthKey(last));
    record(pine, { ms: 120000 }, 120000, weekKey(today), monthKey(today));
    sessionStorage.setItem(
      'lessonscope.class-cup.v1',
      JSON.stringify({
        classes: [oak, pine],
        selected: 0,
        target: 25,
      }),
    );
  });
  await page.reload();
  await page.click('#summary');
  await page.click('#monthly');
  await expect(page.locator('#champion')).toContainText('Pine · 1000 points');
  await page.click('#past');
  await expect(page.locator('#champion')).toHaveText(
    'Winner · Oak · 750 points',
  );
  await expect(page.locator('#ranking tbody tr')).toHaveCount(1);
  await page.click('#weekly');
  await expect(page.locator('#champion')).toContainText(
    'Leading this week · Pine',
  );
});

test('Honey Kingdom previews, locks by class, responds to sound and reopens next month', async ({
  page,
}) => {
  test.setTimeout(90000);
  await page.clock.install({ time: new Date(2027, 0, 31, 12) });
  await page.addInitScript(mockDevice);
  await page.goto('/class-cup.html?art=classic');
  await page.fill('#nickname', 'Hive');
  await page.press('#nickname', 'Enter');
  await page.click('#pickBee');
  await expect(page.locator('#hive .flight:visible')).toHaveCount(0);
  await expect(page.locator('#start')).toBeDisabled();
  expect(
    await page
      .locator('#hive .cell')
      .first()
      .evaluate((e) => e.style.clipPath),
  ).toContain('polygon');
  await page.click('#confirmHabitat');
  await page.reload();
  await expect(page.locator('#habitats')).toBeHidden();
  await page.evaluate(() => (window.calls = 1));
  await page.click('#start');
  for (const [width, height] of [
    [390, 844],
    [844, 390],
    [1366, 768],
  ]) {
    await page.setViewportSize({ width, height });
    const rect = await page.locator('#hive .comb').boundingBox();
    expect(rect.width).toBeGreaterThan(width * 0.4);
    expect(rect.height).toBeGreaterThan(140);
    expect(rect.width).toBeLessThanOrEqual(width + 1);
  }
  const builder = page.locator('#hive .flight').first();
  const pantry = page.locator('#hive .cell').first();
  await page.clock.runFor(50000);
  await page.clock.runFor(5600);
  await expect(builder).toHaveAttribute('data-pose', 'pollen');
  await expect(pantry).toHaveCSS('opacity', '0');
  await page.clock.runFor(4400);
  expect(await pantry.evaluate((e) => e.style.opacity)).toBe('1');
  await page.clock.runFor(1000);
  await expect(page.locator('#hive .flight:visible')).toHaveCount(2);
  await page.evaluate(() => (window.input = 0.15));
  await page.clock.runFor(1500);
  await expect(page.locator('#hive .comb')).toHaveClass(/sleeping/);
  await page.evaluate(() => (window.input = 0.005));
  await expect(builder).toHaveAttribute('data-pose', 'sleep');
  const savedEdge = await pantry.evaluate(
    (e) => e.parentElement.style.clipPath,
  );
  await page.clock.runFor(10000);
  expect(await pantry.evaluate((e) => e.parentElement.style.clipPath)).toBe(
    savedEdge,
  );

  await expect(page.locator('#hive .comb')).toHaveClass(/sleeping/);
  await page.clock.runFor(7000);
  await expect(page.locator('#hive .comb')).not.toHaveClass(/sleeping/);
  await page.click('#void');
  await page.click('#add');
  await page.fill('#nickname', 'Forest');
  await page.press('#nickname', 'Enter');
  await expect(page.locator('#habitats')).toBeVisible();
  await page.click('#confirmHabitat');
  await expect(page.locator('#garden')).toBeVisible();
  await page.selectOption('#classes', '0');
  await expect(page.locator('#hive')).toBeVisible();
  await page.clock.fastForward(86400000);
  await expect(page.locator('#habitats')).toBeVisible();
});

test('returning phone loads the meadow even with stale unversioned assets', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route(/\/class-cup(?:\.css|(?:-hive)?\.mjs)$/, (route) =>
    route.abort(),
  );
  await page.goto('/class-cup.html?art=classic');
  await page.fill('#nickname', 'Meadow');
  await page.press('#nickname', 'Enter');
  await page.click('#pickBee');
  await page.click('#manual');
  await expect(page.locator('#hive .comb')).toHaveCSS(
    'background-image',
    /dry-valley\.webp/,
  );
  await expect(page.locator('#hive .honeyShell')).toBeHidden();
  await expect(page.locator('#hive .queen')).toBeHidden();
  await expect(page.locator('#hive .fish').first()).toBeHidden();
  await page.click('#void');
});
