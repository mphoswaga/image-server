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
  feed(r, 10.5, 1500);
  assert.equal(r.state, 'dim');
  feed(r, 22, 1500);
  assert.equal(r.state, 'out');
  feed(r, 21, 1500);
  assert.equal(r.state, 'out');
  feed(r, 16, 1500);
  assert.equal(r.state, 'dim');
  assert.equal(r.earned, earned);
  feed(r, 8, 1800);
  assert.equal(r.state,'rest');
  assert.equal(r.earned,earned);
  feed(r,8,15000);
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

const { buildState } = require('../public/class-cup-nest.mjs');
test('workers react to sound independently of earned construction', () => {
  const speeds = ['lit', 'lit', 'dim', 'out', 'waiting'].map(
    (s, i) => buildState(60000, s, i === 0 ? 0.2 : 0.9).speed,
  );
  assert.deepEqual(speeds, [1.45, 1, 0.32, 0, 0]);
  assert.equal(buildState(60000, 'out').fraction, 0.5);
  assert.equal(buildState(120000, 'lit').room, 1);
  assert.equal(buildState(1800000, 'lit').room, 6);
  assert.equal(buildState(1800001, 'lit').room, 0);
  assert.equal(buildState(1800001, 'lit').crowns, 1);
});

const { construction } = require('../public/class-cup-growth.mjs');
test('quiet minutes hatch workers even after speed caps and districts change', () => {
  assert.equal(construction({}, 59999).helpers, 0);
  assert.equal(construction({}, 60000).helpers, 1);
  assert.equal(construction({}, 60000).work, 60000);
  assert.equal(construction({}, 120000).work, 126000);
  assert.equal(construction({}, 600000).multiplier, 2);
  assert.equal(construction({}, 1800000).helpers, 30);
  assert.equal(construction({}, 1800000).multiplier, 2);
  assert.equal(construction({}, 1800000).crowns, 1);
  const c = {};
  record(c, result(45000, false), 120000, 'week');
  assert.equal(construction(c, 15000).helpers, 1);
  assert.equal(construction(c, 14999).nextHatch, 1);
});
test('old colonies keep progress and boosted building never affects Cup time', () => {
  const c = { total: 120000 };
  assert.equal(construction(c).work, 120000);
  const planned = construction(c, 60000);
  record(c, result(60000, false), 120000, 'week');
  assert.equal(c.work, planned.work);
  assert.equal(c.total, 180000);
  assert.equal(standings([c], 'week')[0].points, 500);
  record(c, result(120000, true), 120000, 'week');
  assert.equal(c.work, planned.work);
});
test('split rounds preserve progress and countdown across a district boundary', () => {
  const c = {};
  for (let i = 0; i < 10; i++) record(c, result(120000, false), 120000, 'week');
  assert.equal(c.work, construction({}, 1200000).work);
  assert.equal(construction({}, 1030000).left, 35000);
});

test('continuous recovery resets on noise and interruption', () => {
  const r = new Round(0,25);
  r.sample(0,60);
  feed(r,3,14000);
  assert.equal(r.state,'rest');
  feed(r,50,1000);
  feed(r,3,14000);
  assert.equal(r.earned,0);
  r.sample(r.last+100,null);
  feed(r,3,15000);
  assert.equal(r.state,'rest');
  assert.equal(r.earned,0);
  feed(r,3,100);
  assert.equal(r.state,'lit');
  assert.equal(r.earned,50);
});
test('permanent district upgrades, resources, events and weekly projection',()=>{
  const {settlement,roomName,cupScore}=require('../public/class-cup-growth.mjs');
  assert.equal(roomName(6),'Worker lodge');
  assert.equal(settlement(0,0).guards,0);
  assert.equal(settlement(3000000,90000).guards,1);
  assert.equal(settlement(3000000,90000).event,'Golden seed shower');
  assert.equal(settlement(3000000,180000).water,3);
  assert.equal(settlement(15000000,8000000).wall,'Stone and steel');
  const c = {};
  record(c,result(90000,false),120000,'wk');
  const predicted = cupScore(c,'wk',50000,120000);
  record(c,result(50000,false),120000,'wk');
  assert.equal(predicted,standings([c],'wk')[0].points);
});

const { monthKey, monthlyStandings } = require('../public/class-cup-growth.mjs');
test('calendar cups split New Year week, retain weekly scores and weight all rounds', () => {
  const a = { name: 'Oak' }, b = { name: 'Pine' };
  const week = '2026-12-28';
  assert.equal(monthKey(new Date(2027, 0, 31), -1), '2026-12');
  record(a, result(120000, false), 120000, week, '2026-12');
  record(a, result(0, false), 120000, week, '2027-01');
  record(a, result(300000, false), 300000, '2027-01-04', '2027-01');
  record(b, result(300000, false), 420000, '2027-01-11', '2027-01');
  record(b, result(120000, true), 120000, week, '2026-12');
  const classes = JSON.parse(JSON.stringify([a,b]));
  assert.equal(standings(classes,week)[0].points,500);
  const dec = monthlyStandings(classes,'2026-12');
  assert.equal(dec.incomplete,false);
  assert.deepEqual(dec.rows.map(r=>r.points),[1000]);
  const jan = monthlyStandings(classes,'2027-01');
  assert.deepEqual(jan.rows.map(r=>[r.rank,r.points]),[[1,714],[1,714]]);
  assert.deepEqual(monthlyStandings(classes,'2027-02').rows,[]);
});
test('older weeks spanning months are flagged without counting them twice', () => {
  const c = {};
  record(c,result(90000,false),120000,'2026-12-14');
  record(c,result(30000,false),120000,'2026-12-28');
  record(c,result(60000,false),120000,'2026-12-28','2027-01');
  const dec = monthlyStandings([c],'2026-12');
  assert.equal(dec.incomplete,true);
  assert.equal(dec.rows[0].points,750);
  assert.equal(monthlyStandings([c],'2027-01').rows[0].points,500);
  assert.equal(standings([c],'2026-12-28')[0].points,375);
});

test('bee leaves, lands, gathers, carries wax and strikes before each layer appears', () => {
  const {workSite,workerFrame} = require('../public/class-cup-hive.mjs');
  for (let start=0;start<3600000;start+=10000) {
    const site = workSite(start);
    const at = dt=>workerFrame(workSite(start+dt),0,start+dt);
    assert.equal(at(0).pose,'empty');
    const landing = at(3500);
    assert.deepEqual([landing.x,landing.y],site.flower);
    assert.equal(at(5000).pose,'pollen');
    assert.equal(at(7200).pose,'wax');
    assert.equal(at(8000).pose,'lift');
    assert.equal(at(8600).pose,'strike');
    assert.equal(workSite(start+8599).edge,site.edge);
    assert.ok(workSite(start+8600).edge<site.edge);
    assert.equal(workerFrame(site,0,start,true).pose,'sleep');
  }
});
