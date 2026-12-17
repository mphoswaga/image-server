// Offline max-fire stress test. Run from the repo root with
// node scripts/tomato-volley-bench.cjs. No sockets, accounts or browser needed.
const { Match, stepMs } = require("../public/tomato/engine");
const squads = require("../public/tomato/squads");
const { prepare } = require("../public/tomato/wire");
const { encode } = require("../public/tomato/frames");

function run(n, mode, count) {
  const s = new Match([{ question: "2+2", options: ["4","5"], correctIndex: 0 }],
    0, 5, "keyboard", mode);
  squads.configure(s, mode, count);
  for (let i = 0; i < n; i++) s.join(i, "Pilot " + i);
  squads.start(s);
  const groups = s.groups || [s];
  for (const g of groups) g.crates = [];
  const last = new Map(), times = [];
  let sent = 0, peak = 0;
  for (let tick = 0; tick < 600; tick++) {
    const start = performance.now();
    for (const g of groups) {
      for (const p of g.players) {
        p.firePower = p.fireSpeed = 3;
        p.powerUntil = p.speedUntil = p.shield = g.time + 10000;
        // Offset volleys so that different seats fire on different ticks.
        if ((tick + p.id) % 4 === 0)
          g.steer(p, { angle: tick * 0.017 + p.id, x: 0, y: 0, fire: true, seq: tick + 1 });
      }
      g.tick();
      if (g.index != null && (tick + g.index) % 2) continue;
      peak = Math.max(peak, g.shots.length);
      const snapshot = prepare(g);
      for (const p of g.players) {
        if (g.index == null && (tick + p.id) % 2) continue;
        const frame = snapshot(p);
        const packet = (tick >> 1) % 20 ? encode(last.get(p), frame, true) : frame;
        sent += packet.byteLength;
        last.set(p, frame);
      }
    }
    times.push(performance.now() - start);
  }
  const shots = s.players.reduce((sum, p) => sum + p.thrown, 0);
  if (shots !== n * 600) throw Error("Missing shots");
  times.sort((a,b) => a-b);
  return { mode, pilots: n, arenas: groups.length, shots, peak,
    bytesPerPilotPerSecond: Math.round(sent / n / (600 * stepMs / 1000)),
    tickMsP99: +times[593].toFixed(3) };
}
for (const args of [[30,"defense",0],[30,"defense",1],[48,"tag",0]])
  console.log(JSON.stringify(run(...args)));
