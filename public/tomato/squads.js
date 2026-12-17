// One lobby, isolated arenas. Player objects survive assignment and reconnect.
(function (root) {
  const { Match } =
    typeof module === "object" ? require("./engine") : root.Tomato;
  const names = [
    "Aurora",
    "Phoenix",
    "Orion",
    "Nebula",
    "Solar",
    "Comet",
    "Lunar",
    "Atlas",
    "Vega",
    "Cosmos",
  ];
  function configure(s, mode, count = 0) {
    if (!["defense", "squad"].includes(mode)) return;
    if (!Number.isInteger(count) || count < 0 || count > 10)
      throw Error("Choose up to ten squads.");
    s.squadMode = mode;
    s.requested = count;
  }
  function number(s, n) {
    return s.squadMode
      ? Math.max(
          1,
          Math.min(Math.floor(n / 2), s.requested || Math.ceil(n / 5)),
        )
      : 1;
  }
  function start(s) {
    s.start();
    const n = number(s, s.players.length);
    if (n === 1) return;
    const groups = (s.groups = Array.from({ length: n }, (_, i) => {
      const g = new Match(
        s.bank,
        s.lives,
        s.defense ? 5 : s.minutes,
        s.controls,
        s.squadMode,
      );
      g.index = i;
      g.onTag = (event) => s.onTag?.({ ...event, group: i });
      return g;
    }));
    s.players.forEach((p, i) => {
      p.group = i % n;
      groups[p.group].players.push(p);
    });
    for (const g of groups) g.start();
  }
  function arena(s, p, index = 0) {
    return s.groups?.[p?.group ?? index] || s;
  }
  function join(s, key, name) {
    if (!s.groups) return s.join(key, name);
    const known = s.players.find((p) => p.key === key);
    if (known) return arena(s, known).join(key, name);
    if (s.players.length >= 48 || s.phase === "ended")
      throw Error("This arena is full or finished.");
    const active = s.groups.filter((g) => g.phase !== "ended");
    const g = active.sort(
      (a, b) =>
        a.players.filter((p) => p.online).length -
          b.players.filter((p) => p.online).length ||
        a.players.length - b.players.length,
    )[0];
    if (!g) throw Error("Match finished.");
    const p = g.join(key, name);
    p.group = g.index;
    s.players.push(p);
    return p;
  }
  function tick(s) {
    if (!s.groups) return s.tick();
    if (s.phase !== "play") return;
    for (const g of s.groups) g.tick();
    if (s.groups.every((g) => g.phase === "ended")) s.phase = "ended";
  }
  // End on the ordinary spawn tick so guards, shields and the first packet
  // are identical to natural playback. Ignore stale or duplicated commands.
  function skipOrigin(s, stage) {
    if (s.phase !== "play" || !Number.isInteger(stage)) return false;
    const active = (s.groups || [s]).filter(g => g.phase === "play");
    if (!active.length || !active.every(g =>
      g.defense?.stage === stage && g.defense.remaining > 50)) return false;
    for (const g of active) g.defense.remaining = 50;
    return true;
  }
  // A teacher may be following a finished squad when the next film starts.
  // Keep the results and shield values local, but broadcast the active film.
  function defenseStatus(s, g) {
    const status = g.defense?.status();
    if (status && g.phase === "ended" && s.phase !== "ended") {
      const active = s.groups?.find(other => other.phase === "play")?.defense;
      if (active?.remaining) {
        status.stage = active.stage;
        status.remaining = active.remaining;
      }
    }
    return status;
  }
  function record(p) {
    return {
      name: p.name,
      online: p.online,
      score: p.score,
      asked: p.asked,
      correct: p.correct,
      thrown: p.thrown,
      lives: p.lives,
      damage: p.damage || 0,
      hits: p.hits || 0,
      team: p.team || 0,
    };
  }
  function tally(g) {
    const a = g.players,
      n = a.length;
    const average = (fn) => a.reduce((v, p) => v + fn(p), 0) / n;
    const accuracy = average((p) => p.correct / Math.max(1, p.asked));
    const boss = g.defense?.enemies.find((e) => !e.id);
    const battle = g.defense
      ? (g.defense.defeated + (boss ? 1 - boss.hp / boss.max : 0)) / 5
      : average((p) => Math.min(1, (p.tags || 0) / (g.minutes * 2)));
    const teamwork = average((p) =>
      Math.min(1, (p.team || 0) / Math.max(1, Math.ceil(g.time / 60000))),
    );
    const survival = average((p) =>
      p.activeTicks ? p.safeTicks / p.activeTicks : 0,
    );
    const parts = [
      accuracy * 400,
      battle * 300,
      teamwork * 200,
      survival * 100,
    ].map(Math.round);
    return {
      name: names[g.index],
      score: parts.reduce((x, y) => x + y),
      parts,
      finished: g.phase === "ended",
      won: g.defense?.won,
    };
  }
  function summary(s, final = false) {
    return s.groups?.map((g) => ({
      ...tally(g),
      ...(final ? { pilots: g.players.map(record) } : {}),
    }));
  }
  function previews(s) {
    return s.groups.map((g) => ({
      ...tally(g),
      w: g.w,
      h: g.h,
      time: g.time,
      stage: g.defense?.stage,
      ships: g.players
        .filter((p) => p.online && p.lives)
        .map((p) => [Math.round(p.x), Math.round(p.y), p.id]),
      enemies: g.defense?.enemies.map((e) => [
        Math.round(e.x),
        Math.round(e.y),
        e.id,
      ]),
      shots: g.shots
        .slice(0, 40)
        .map((b) => [
          Math.round(b.x),
          Math.round(b.y),
          b.owner === 255 ? 1 : 0,
        ]),
    }));
  }
  const api = {
    names,
    configure,
    start,
    arena,
    join,
    tick,
    skipOrigin,
    defenseStatus,
    record,
    summary,
    previews,
    number,
    tally,
  };
  if (typeof module === "object") module.exports = api;
  else root.Squads = api;
})(globalThis);
