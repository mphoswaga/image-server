// Effects run on the viewer's device. Match time also drives collision warnings.
const Battle = (() => {
  const taunts = [
    "My swarm returns! Protect the crown!",
    "My core is burning! Here comes the quake!",
    "Three shadows, one truth. Find me!",
    "Crystals, wake! Unleash the storm!",
    "Impossible! Now face the power of a thousand stars!",
  ];
  const rage = taunts.map((_, i) => {
    const take = FleetVoices["rage" + i];
    if (take) taunts[i] = take.lines[0][1];
    const a = new Audio();
    a.preload = "none";
    a.src = take?.src || "fleet/rage" + i + ".m4a";
    return a;
  });
  let voiced = -1,
    until = 0,
    beat = -1;
  function music(index, fast, final = false) {
    const ctx = arena.audio || director.audio;
    if (arena.muted || !ctx || ctx.state !== "running" || document.hidden)
      return;
    const osc = ctx.createOscillator(),
      gain = ctx.createGain(),
      at = ctx.currentTime;
    osc.type = final ? "triangle" : "sine";
    osc.frequency.value =
      (final ? 262 : 65.4) *
      2 **
        ((final ? [0, 4, 7, 12, 16, 19] : [0, 7, 3, 10, 0, 12, 7, 3])[
          index % (final ? 6 : 8)
        ] /
          12);
    osc.connect(gain).connect(ctx.destination);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.linearRampToValueAtTime(
      final ? 0.09 : fast ? 0.065 : 0.036,
      at + 0.03,
    );
    gain.gain.exponentialRampToValueAtTime(0.0001, at + (final ? 1.1 : 0.47));
    osc.start();
    osc.stop(at + 1.2);
  }
  function mute() {
    for (const a of rage) a.pause();
  }
  function reset() {
    voiced = -1;
    until = 0;
    beat = -1;
    mute();
    $("order").hidden = true;
  }
  function destroy(i) {
    const spark = el("div", "");
    spark.className = "nova";
    // Reuse the broken hull, so a defeated boss never regrows its wings.
    const ship =
      arena.fx.state(i + 1, 0)?.sprite ||
      arena.assets["fleet" + i] ||
      new Image();
    ship.setAttribute("aria-hidden", "true");
    spark.append(ship, el("strong", Mission.chapters[i][0] + " defeated!"));
    document.body.append(spark);
    setTimeout(() => spark.remove(), 1900);
  }
  function update(f, old) {
    const d = f.defense,
      b = d.enemies.find((e) => !e.id),
      i = d.stage - 1;
    const order = $("order");
    if (!b) {
      if (voiced === i && voiced >= 0 && !rage[i].paused) rage[i].pause();
      if (d.burst && !old?.defense?.burst) destroy(i);
      order.hidden = !d.burst;
      if (d.burst)
        order.textContent = Mission.chapters[i][0] + " defeated!  +500";
      return;
    }
    if (i !== voiced && !d.rage && rage[i].preload === "none") {
      rage[i].preload = "auto";
      rage[i].load();
    }
    if (d.rage && voiced !== i) {
      voiced = i;
      until = f.time + 3800;
      if (!arena.muted) {
        rage[i].currentTime = 0;
        rage[i].play().catch(() => {});
      }
    }
    const n = Math.floor(f.time / (d.rage ? 300 : 600));
    if (n !== beat) {
      music(n, d.rage);
      beat = n;
    }
    const a = FleetRules.pattern(d.stage, f.time, d.rage);
    let hint = [
      "Aim for the Queen’s golden core",
      a.cycle >= 4700 ? "Core exposed · double damage" : "Dodge the charge",
      "Find the golden ring on the real Phantom",
      "Dodge the lightning beam",
      "Hit together for double damage",
    ][i];
    if (b.flags & 4)
      hint = i === 0 ? "Clear the royal guards" : "Break the blue crystals";
    if (a.warning && [1, 3, 4].includes(i))
      hint = [
        "",
        "Move out of the charge lane!",
        "",
        "Move away from the beam!",
        "Dodge the vortex and meteor!",
      ][i];
    if (d.barrier)
      hint =
        "Shield locked · " +
        d.barrier +
        " more correct " +
        (d.barrier === 1 ? "answer" : "answers");
    if (d.rage && f.time < until) hint = "“" + taunts[i] + "”";
    if (order.textContent !== hint) order.textContent = hint;
    order.hidden = false;
  }
  function paint(c, f, t, received) {
    const d = f.defense,
      b = d.enemies.find((e) => !e.id);
    if (!b) return;
    const a = FleetRules.pattern(
      d.stage,
      f.time + Math.min(90, t - received),
      d.rage,
    );
    if (!a.warning && !a.active) return;
    c.save();
    c.strokeStyle = a.warning ? "#ffce68" : "#ff6d93";
    c.fillStyle = a.warning ? "#ffbd481e" : "#ff437857";
    c.lineWidth = 5;
    if (a.warning) c.setLineDash([18, 12]);
    if (d.stage === 2) {
      c.fillRect(0, a.y - 135, 2200, 270);
      c.strokeRect(0, a.y - 135, 2200, 270);
    } else if (d.stage === 4) {
      c.translate(b.x, b.y);
      c.rotate(
        a.warning
          ? Math.floor((f.time - 60000 - (d.stage - 1) * 180000) / 10000) * 2.4
          : a.beam,
      );
      c.fillRect(-2800, -34, 5600, 68);
      c.strokeRect(-2800, -34, 5600, 68);
      if (a.active) {
        c.fillStyle = "#fffbd6";
        c.fillRect(-2800, -6, 5600, 12);
      }
    } else if (d.stage === 5) {
      for (const [x, y, r] of [
        [a.x, a.y, 85],
        [2200 - a.x, 1400 - a.y, d.rage ? 205 : 150],
      ]) {
        c.beginPath();
        c.arc(x, y, r, 0, Math.PI * 2);
        c.fill();
        c.stroke();
        if (a.active) {
          c.beginPath();
          c.arc(x, y, r * 0.85, 0, Math.PI * 2);
          c.fillStyle = r === 85 ? "#090926" : "#ff904b";
          c.fill();
          c.fillStyle = "#ff437857";
        }
      }
    }
    c.restore();
  }
  return {
    update,
    paint,
    reset,
    music,
    destroy,
    taunts,
    mute,
    warmVoices: () => Mission.warmVoices(rage),
  };
})();
