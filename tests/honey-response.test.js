const { test } = require('node:test');
const assert = require('node:assert/strict');
const { meadowResponse } = require('../public/class-cup-hive.mjs');
function scene(work = 600000, helpers = 8) {
  const sample = meadowResponse();
  let now = -100;
  return (input, steps = 1) => {
    let view;
    while (steps--) view = sample((now += 100), input, 25, work, helpers);
    return view;
  };
}
test('one sound, rearm and interrupted return', () => {
  const feed = scene();
  assert.equal(feed(5).rank, 17);
  assert.equal(feed(55).rank, 16);
  assert.equal(feed(5, 149).rank, 16);
  assert.equal(feed(55).rank, 15);
  assert.equal(feed(5, 150).rank, 16);
  assert.equal(feed(5, 50).missing, false);
});
test('50s retreat then fish before flowers before bees', () => {
  const feed = scene();
  assert.equal(feed(40).rank, 16);
  for (const rank of [15, 7, 6, 5, 4, 3, 2, 1, 0])
    assert.equal(feed(40, 50).rank, rank);
  assert.equal(feed(40, 50).shown, 0);
  assert.equal(feed(5, 150).rank, 1);
  for (let i = 2; i <= 17; i++) assert.equal(feed(5, 50).rank, i);
});
test('no signal is not noise or quiet, and only earned animals can return', () => {
  const feed = scene(17000, 0);
  assert.equal(feed(null, 500).rank, 2);
  assert.equal(feed(60).rank, 1);
  assert.equal(feed(null, 500).rank, 1);
  assert.equal(feed(5, 150).rank, 2);
  assert.equal(feed(5, 500).shown, 17000);
});
