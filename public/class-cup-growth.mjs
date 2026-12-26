export const milestones = [
  [2, 'Scout tunnel'],
  [5, 'Food store'],
  [10, 'Nursery'],
  [15, 'Mushroom garden'],
  [20, 'Underground district'],
  [30, 'Golden queen'],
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

// Map elapsed quiet time to construction units. Integrate at hatch boundaries,
// so a fast frame, a slow frame and two saved rounds yield the same progress.
export const helperLimit = 10;
const interval = 20000,
  district = 1800000;
const thresholds = [0];
for (let i = 0; i < helperLimit; i++)
  thresholds.push(thresholds[i] + (interval * (10 + i)) / 10);
const cycle = helperLimit * interval + (district - thresholds[helperLimit]) / 2;
function elapsed(work) {
  const local = work % district;
  const helpers = thresholds.filter((n) => n <= local).length - 1;
  return (
    Math.floor(work / district) * cycle +
    helpers * interval +
    ((local - thresholds[helpers]) * 10) / (10 + helpers)
  );
}
export function construction(c = {}, quiet = 0) {
  // Old saves have only actual quiet time. Preserve every room they earned.
  const saved = c.work ?? c.total ?? 0;
  const clock = elapsed(saved) + quiet;
  const local = clock % cycle;
  const helpers = Math.min(helperLimit, Math.floor(local / interval));
  const multiplier = (10 + helpers) / 10;
  const work =
    quiet === 0
      ? saved
      : Math.floor(clock / cycle) * district +
        thresholds[helpers] +
        (local - helpers * interval) * multiplier;
  const g = growth(work);
  return {
    ...g,
    work,
    helpers,
    multiplier,
    nextHatch: helpers === helperLimit ? null : interval - (local % interval),
    left: elapsed(work + g.left) - clock,
  };
}
