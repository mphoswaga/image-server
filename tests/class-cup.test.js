const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Round, result } = require('../public/class-cup-round.mjs');

function feed(r, level, time, interval = 50) {
  for (let elapsed = 0; elapsed < time; elapsed += interval)
    r.sample(r.last + interval, level);
}

test('brief bumps, sustained noise and hysteresis at both thresholds', () => {
  const r = new Round(0, 10);
  r.sample(0, 5);
  feed(r, 30, 100);
  assert.ok(r.level > 5 && r.level < 30);
  feed(r, 5, 1200);
  assert.equal(r.earned, 1300);
  feed(r, 12, 1500);
  assert.equal(r.state, 'dim');
  const earned = r.earned;
  feed(r, 9.5, 1500);
  assert.equal(r.state, 'dim');
  feed(r, 22, 1500);
  assert.equal(r.state, 'out');
  feed(r, 19, 1500);
  assert.equal(r.state, 'out');
  feed(r, 16, 1500);
  assert.equal(r.state, 'dim');
  assert.equal(r.earned, earned);
  feed(r, 8, 1800);
  assert.ok(r.earned > earned);
});

test('actual elapsed time, boundaries and hard stop', () => {
  for (const interval of [16, 100, 250]) {
    const r = new Round(0, 10);
    r.sample(0, 1);
    feed(r, 1, 121000, interval);
    assert.equal(r.earned, 120000);
    assert.equal(r.remaining, 0);
  }
  for (const n of [1, 2, 3, 4]) {
    assert.equal(result(n * 30000 - 1, false).chambers, n - 1);
    assert.equal(result(n * 30000, false).chambers, n);
  }
  assert.equal(result(89999, false).reached, false);
  assert.equal(result(90000, false).reached, true);
});

test('hidden, missing and stalled intervals earn nothing and consume clock', () => {
  const r = new Round(0, 20);
  r.sample(0, null);
  feed(r, null, 1000);
  r.sample(1100, 2);
  r.sample(1200, null);
  r.sample(60000, 1);
  assert.equal(r.earned, 0);
  r.sample(60100, 2);
  r.sample(120000, 2);
  assert.equal(r.earned, 100);
  assert.equal(r.remaining, 0);
});

test('practice credits only unpaused time and preserves manual status', () => {
  const r = new Round(0, 25, true);
  r.sample(0, 0);
  r.sample(150, 1000);
  feed(r, 1000, 1000);
  r.sample(1250, 0);
  r.sample(1300, 0);
  assert.deepEqual(result(r.earned, r.manual), {
    ms: 200,
    manual: true,
    chambers: 0,
    reached: false,
  });
});

test('fractional browser timestamps preserve a perfect fourth chamber', () => {
  const r = new Round(123.1, 25);
  for (let time = r.start; time < 120250; time += 80.1) r.sample(time, 2);
  assert.equal(r.earned, 120000);
  assert.equal(result(r.earned, false).chambers, 4);
});

test('lantern reacts to the round, sleeps when hidden and respects reduced motion', (t) => {
  const { createLantern } = require('../public/class-cup-lantern.mjs');
  const attrs = {};
  let now = 0,
    next = null;
  const media = {
    matches: false,
    addEventListener(_, cb) {
      this.change = cb;
    },
  };
  const doc = {
    hidden: false,
    addEventListener(_, cb) {
      this.change = cb;
    },
  };
  t.mock.method(performance, 'now', () => now);
  for (const [key, value] of Object.entries({
    document: doc,
    matchMedia: () => media,
    requestAnimationFrame: (cb) => {
      next = cb;
      return 1;
    },
    cancelAnimationFrame: () => {
      next = null;
    },
  })) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key);
    t.after(() => {
      if (original) Object.defineProperty(globalThis, key, original);
      else delete globalThis[key];
    });
    globalThis[key] = value;
  }
  function advance(frames) {
    while (frames--) {
      now += 40;
      const cb = next;
      next = null;
      cb?.(now);
    }
  }
  const lamp = createLantern({
    querySelector: (id) => ({
      setAttribute: (key, value) => {
        (attrs[id] ??= {})[key] = value;
      },
    }),
  });
  const first = attrs['#tongue'].d;
  advance(5);
  assert.notEqual(attrs['#tongue'].d, first);
  assert.match(attrs['#tongue'].d, /^M300 306/);
  lamp.set('dim', 1.5);
  advance(25);
  assert.ok(+attrs['#lightSpill'].opacity < 0.5);
  lamp.set('out', 2);
  advance(20);
  assert.equal(+attrs['#lightSpill'].opacity, 0);
  assert.ok(+attrs['#smoke'].opacity > 0);
  advance(30);
  assert.equal(+attrs['#smoke'].opacity, 0);
  assert.equal(next, null);
  lamp.set('lit', 0);
  advance(12);
  assert.ok(+attrs['#lightSpill'].opacity > 0.8);
  doc.hidden = true;
  doc.change();
  assert.equal(next, null);
  doc.hidden = false;
  doc.change();
  assert.ok(next);
  media.matches = true;
  media.change();
  lamp.set('out', 2);
  assert.equal(+attrs['#lightSpill'].opacity, 0);
  assert.equal(next, null);
  lamp.stop();
  media.matches = false;
  media.change();
  assert.equal(next, null);
});

const {
  growth,
  record,
  standings,
  weekKey,
} = require('../public/class-cup-growth.mjs');
test('milestones accumulate across rounds and repeat in a new district', () => {
  for (const [i, min] of [2, 5, 10, 15, 20, 30].entries()) {
    assert.equal(growth(min * 60000 - 1).level, i);
    assert.equal(growth(min * 60000).level, i + 1);
    assert.equal(growth(min * 60000).fraction, 0);
  }
  assert.equal(growth(32 * 60000).level, 7);
  assert.equal(growth(60 * 60000).crowns, 2);
});
test('weekly mic totals weight elapsed time, preserve ties and exclude practice', () => {
  const a = { name: 'A' },
    b = { name: 'B' };
  const sun = weekKey(new Date(2027, 0, 3)),
    mon = weekKey(new Date(2027, 0, 4));
  assert.equal(sun, '2026-12-28');
  assert.equal(weekKey(new Date(2027, 0, 4), -1), sun);
  record(a, result(120000, false), 120000, sun);
  record(a, result(90000, false), 300000, sun);
  record(b, result(60000, false), 120000, sun);
  record(b, result(120000, true), 120000, mon);
  assert.equal(b.total, 60000);
  assert.deepEqual(
    standings([a, b], sun).map((r) => [r.rank, r.points]),
    [
      [1, 500],
      [1, 500],
    ],
  );
  assert.deepEqual(standings([a, b], mon), []);
  record(a, result(30000, false), 120000, mon);
  assert.equal(a.total, 240000);
});
test('long focus rounds stop at the configured duration and scale their goal', () => {
  const r = new Round(0, 25, false, 1800000);
  r.sample(0, 5);
  feed(r, 5, 1800200, 80);
  assert.equal(r.earned, 1800000);
  assert.equal(result(1349999, false, r.length).reached, false);
  assert.equal(result(1350000, false, r.length).reached, true);
});
