const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  colonyRank,
  colonyRestoration,
  colonyResponse,
  colonyView,
} = require('../public/class-cup-ecosystem.mjs');
function model(work = 600000, helpers = 8) {
  const response = colonyResponse();
  let now = -100;
  return (input, n = 1) => {
    let v;
    for (let i = 0; i < n; i++)
      v = response((now += 100), input, 25, work, helpers);
    return v;
  };
}
test('dry beginning, then water and six distinct animals, fungi, queen and worker last', () => {
  const milestones = [
    0, 10000, 15000, 20000, 25000, 30000, 35000, 40000, 45000, 50000,
  ];
  milestones.forEach((t, i) => assert.equal(colonyRank(t), i === 9 ? 10 : i));
  assert.equal(colonyRestoration(0).name, 'Water');
  assert.equal(colonyRestoration(49999).name, 'Queen and worker');
  assert.equal(colonyRestoration(50000), null);
  assert.equal(colonyView(0).wet, 0);
  assert.equal(colonyView(15000).wet, 1);
  assert.equal(colonyRank(10000000, 100), 34);
});
test('brief noise removes just one ant; quiet recovery rearm handles a second spike', () => {
  const feed = model();
  assert.equal(feed(5).rank, 18);
  assert.equal(feed(55).rank, 17);
  assert.equal(feed(5, 100).rank, 17);
  assert.equal(feed(55).rank, 16);
  assert.equal(feed(5, 150).rank, 17);
  assert.equal(feed(5, 50).rank, 18);
});
test('prolonged noise evacuates workers, fungi, mole, glowworm, beetle, millipede, woodlouse, worm and water', () => {
  const feed = model();
  assert.equal(feed(55).rank, 17);
  assert.equal(feed(55, 50).rank, 16);
  assert.equal(feed(55, 50).rank, 8);
  for (let rank = 7; rank >= 0; rank--) assert.equal(feed(55, 50).rank, rank);
  assert.equal(feed(55, 50).wet, 0);
  assert.equal(feed(55, 600).wet, 0);
  assert.equal(feed(5, 150).rank, 1);
  for (let rank = 2; rank <= 18; rank++) assert.equal(feed(5, 50).rank, rank);
});
test('signal interruption cannot remove or return animals and recovery never grants unearned progress', () => {
  const feed = model(23000, 0);
  assert.equal(feed(null, 100).rank, 3);
  assert.equal(feed(55).rank, 2);
  assert.equal(feed(null, 800).rank, 2);
  assert.equal(feed(5, 150).rank, 3);
  assert.equal(feed(5, 500).rank, 3);
});
