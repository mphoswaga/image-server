// Resolve all awards once on the server. Sessions created before this release
// retain Speed scoring, with no surprise boss rounds.
function options(scoring = "speed", raids = "off") {
  if (!["speed", "efficiency", "mastery"].includes(scoring))
    throw Error("Choose a scoring rule.");
  if (!["off", "fifth", "final"].includes(raids))
    throw Error("Choose when to face the Kraken.");
  return { scoring, raids };
}

function start(s, count) {
  const active = s.raids === "fifth" && s.round % 5 === 0 ||
    s.raids === "final" && s.round === s.rounds;
  s.raid = active ? { crew: count, target: Math.ceil(count * 0.6) } : null;
}

function award(p, prediction) {
  if (!p.result.success || p.bot) return;
  const badges = p.badges ||= [];
  const earn = badge => {
    if (!badges.includes(badge)) badges.push(badge);
  };
  if (prediction) earn("Navigator");
  else {
    if (p.program.some(b => b.op === "repeat")) earn("Repeat captain");
    if (p.attempts?.some(a => !a.result.success)) earn("Bug hunter");
  }
  p.coins = (p.coins || 0) + 5;
}

function settle(s, pair, a, b, compareSpeed) {
  for (const p of [a,b]) award(p, s.challenge?.hiddenTreasure);
  pair.winner = null;
  if (s.raid) {
    for (const p of [a,b]) {
      if (!p.bot && p.result.success) s.raid.hits++;
    }
    return;
  }
  if (s.scoring === "mastery") {
    for (const p of [a,b]) if (p.result.success) p.wins++;
    pair.reason = "Every successful mission earns a star. No lives lost.";
    return;
  }
  const both = a.result.success && b.result.success;
  const neither = !a.result.success && !b.result.success;
  const efficient = s.scoring === "efficiency";
  const v = efficient && both ? b.result.steps - a.result.steps :
    efficient && neither ? 0 : compareSpeed(s,a,b);
  pair.winner = v > 0 ? a.id : v < 0 ? b.id : null;
  pair.reason = both
    ? efficient
      ? v ? "Both solved it. Fewer actions won." : "Both solved it in the same number of actions."
      : v ? "Both solved it. The first correct submission won." : "Both routes worked. Neither captain submitted earlier."
    : neither
      ? v ? "The closest finish to the treasure won." : "Neither route won. Try a new approach!"
      : s.challenge?.hiddenTreasure ? "One captain found the hidden treasure." : "One captain completed the mission.";
  if (!pair.winner) return;
  s.players[pair.winner].wins++;
  if (!s.livesEnabled) return;
  const loser = pair.winner === a.id ? b : a;
  if (loser.bot) return;
  loser.livesRemaining = Math.max(0, (loser.livesRemaining ?? s.startingLives ?? 3) - 1);
  if (!loser.livesRemaining) loser.eliminatedRound = s.round;
}

function finish(s, now, length) {
  const end = now + length * s.replayStepMs;
  if (s.raid) {
    s.raid.fireAt = end;
    s.raid.won = s.raid.hits >= s.raid.target;
    s.raid.endAt = end + 5600;
    if (s.raid.won)
      for (const p of Object.values(s.players)) {
        if (!p.result || p.bot) continue;
        const badges = p.badges ||= [];
        if (!badges.includes("Kraken crew")) badges.push("Kraken crew");
      }
  }
  s.replayEnd = (s.raid?.endAt || end) + 6000;
}
module.exports = { options, start, settle, finish };
