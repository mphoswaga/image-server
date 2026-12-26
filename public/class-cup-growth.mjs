export const milestones = [
  [2, 'Scout tunnel'],
  [5, 'Food store'],
  [10, 'Nursery'],
  [15, 'Mushroom garden'],
  [20, 'Underground district'],
  [30, 'Royal garden'],
];
export function growth(ms) {
  const crowns = Math.floor(ms / 1800000);
  const local = ms % 1800000;
  const next = milestones.findIndex(([min]) => local < min * 60000);
  const [min, name] = milestones[next];
  const start = next ? milestones[next - 1][0] * 60000 : 0;
  return {
    crowns,
    level: crowns * 6 + next,
    next: name,
    left: min * 60000 - local,
    fraction: (local - start) / (min * 60000 - start),
  };
}

// Local calendar dates keep Monday boundaries stable across daylight saving.
export function weekKey(date = new Date(), offset = 0) {
  const d = new Date(date);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7) + 7 * offset);
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0'),
  ].join('-');
}
export function record(c, score, length, week) {
  if (score.manual) {
    c.practice = score;
    return;
  }
  c.work = construction(c, score.ms).work;
  c.mic = score;
  c.total = (c.total || 0) + score.ms;
  c.weeks ??= {};
  const w = (c.weeks[week] ??= { earned: 0, length: 0 });
  w.earned += score.ms;
  w.length += length;
}
export function standings(classes, week) {
  const rows = classes
    .filter((c) => c.weeks?.[week]?.length)
    .map((c) => {
      const w = c.weeks[week];
      return {
        name: c.name,
        level: construction(c).level,
        points: Math.round((1000 * w.earned) / w.length),
      };
    })
    .sort((a, b) => b.points - a.points);
  let rank = 0;
  return rows.map((r, i) => {
    if (r.points !== rows[i - 1]?.points) rank = i + 1;
    return { ...r, rank };
  });
}

// Keep every birth across districts. Bound the active sprites and the speed
// bonus separately so a semester-old colony stays smooth.
export const helperLimit = 24;
const interval = 60000,
  bonusLimit = 10;
function production(t) {
  const n = Math.min(bonusLimit, Math.floor(t / interval));
  return (
    interval * (n + (n * (n - 1)) / 20) + ((t - n * interval) * (10 + n)) / 10
  );
}
function quietNeeded(target) {
  let n = 0;
  while (n < bonusLimit && production((n + 1) * interval) <= target) n++;
  return n * interval + ((target - production(n * interval)) * 10) / (10 + n);
}
export function construction(c = {}, quiet = 0) {
  const start = c.total || 0,
    clock = start + quiet;
  const helpers = Math.floor(clock / interval);
  const baseline = production(start);
  const work = (c.work ?? start) + (production(clock) - baseline);
  const g = growth(work);
  return {
    ...g,
    work,
    helpers,
    multiplier: 1 + Math.min(helpers, bonusLimit) / 10,
    nextHatch: interval - (clock % interval),
    left: quietNeeded(production(clock) + g.left) - clock,
  };
}
