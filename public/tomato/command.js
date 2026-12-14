const Command = (() => {
  const colors = [
    "#57dbff",
    "#ff856c",
    "#5cfdad",
    "#cd9aff",
    "#ffdb54",
    "#ff91d0",
    "#aae5ff",
    "#ffc997",
    "#92aaff",
    "#bef45f",
  ];
  let view = "grid",
    next = 0,
    tiles = [],
    timer;
  function choose(value) {
    view = value;
    next = 0;
    $("sector").value = value;
    $("command").hidden = value !== "grid";
    $("follow").hidden = value === "grid";
    if (value === "auto") next = (tiles[0]?.time || 0) + 15000;
    else if (value !== "grid") send({ type: "focus", index: Number(value) });
  }
  function setup(m) {
    const enabled = m.squads && m.you < 0;
    $("sector").hidden = !enabled;
    $("waiting").hidden = !m.waiting;
    if (m.waiting) {
      $("question").hidden = true;
      $("order").hidden = true;
      $("missionBar").hidden = true;
    }
    if (!enabled) {
      $("command").hidden = true;
      return;
    }
    const s = $("sector");
    if (s.options.length !== m.squads.length + 2) {
      s.replaceChildren(
        new Option("Command Centre", "grid"),
        new Option("Auto · 15 seconds", "auto"),
        ...m.squads.map((g, i) => new Option(g.name, i)),
      );
    }
    s.onchange = () => choose(s.value);
    s.value = view;
    $("command").hidden = view !== "grid";
    $("follow").hidden = view === "grid";
    $("broadcastName").textContent = " " + m.squads[m.group].name;
  }
  function refresh(list) {
    tiles = list;
    if (view === "auto" && arena.room.phase === "play") {
      const now = Math.max(...list.map((g) => g.time));
      if (now >= next) {
        next = now + 15000;
        send({ type: "focus", index: (arena.room.group + 1) % list.length });
      }
    }
    if ($("command").hidden) return;
    const grid = $("command");
    const seconds = Math.ceil(
      (arena.room.minutes * 60000 - Math.max(...list.map((g) => g.time))) /
        1000,
    );
    const top = list.slice().sort((a, b) => b.score - a.score);
    const lead =
      top[0].score === top[1].score ? "Level scores" : top[0].name + " leads";
    grid.dataset.title =
      "COMMAND CENTRE　 /　 " +
      list.length +
      " SQUADS　 ·　 " +
      Math.floor(seconds / 60) +
      ":" +
      String(seconds % 60).padStart(2, "0") +
      "　 ·　 " +
      lead;

    grid.style.setProperty(
      "--columns",
      list.length <= 4 ? 2 : list.length <= 9 ? 3 : 4,
    );
    list.forEach((g, i) => {
      let card = grid.children[i];
      if (!card) {
        card = el("button", "");
        card.style.setProperty("--color", colors[i]);
        const canvas = el("canvas", "");
        canvas.width = 440;
        canvas.height = 260;
        card.append(
          el("strong", g.name),
          el("span", ""),
          canvas,
          el("small", ""),
        );
        card.onclick = () => choose(String(i));
        grid.append(card);
      }
      card.children[1].textContent = g.score + " / 1000";
      card.lastChild.textContent = g.finished
        ? "Sector complete"
        : g.ships.length +
          " flying" +
          (g.stage && g.enemies.some((e) => e[2] === 0)
            ? " · " + Mission.chapters[g.stage - 1][0]
            : "");
      const c = card.children[2].getContext("2d");
      c.clearRect(0, 0, 440, 260);
      const dot = ([x, y], color, r) => {
        c.fillStyle = color;
        c.beginPath();
        c.arc((x * 440) / g.w, (y * 260) / g.h, r, 0, Math.PI * 2);
        c.fill();
      };
      for (const p of g.ships) {
        const im = arena.assets["pilot" + (p[2] % 6)];
        if (im?.width)
          c.drawImage(
            im,
            (p[0] * 440) / g.w - 13,
            (p[1] * 260) / g.h - 13,
            26,
            26,
          );
        else dot(p, colors[i], 7);
      }
      for (const e of g.enemies || []) {
        const im = arena.assets["fleet" + (e[2] ? 5 : g.stage - 1)],
          r = e[2] ? 10 : 30;
        if (im?.width)
          c.drawImage(
            im,
            (e[0] * 440) / g.w - r,
            (e[1] * 260) / g.h - r,
            r * 2,
            r * 2,
          );
        else dot(e, "#ff6895", r);
      }
      for (const b of g.shots) dot(b, b[2] ? "#da91ff" : "#ff744f", 3);
    });
  }
  function reset() {
    clearInterval(timer);
    $("command").replaceChildren();
    view = "grid";
    next = 0;
    tiles = [];
    $("results").classList.remove("squadFinal");
    $("awards").replaceChildren();
  }
  function finish(m) {
    const ranked = m.squads.slice().sort((a, b) => b.score - a.score);
    const pilots = ranked.flatMap((g) => g.pilots);
    const rank = (g) => ranked.findIndex((q) => q.score === g.score) + 1;
    const winners = ranked.filter((g) => rank(g) === 1);
    const title = !ranked[0].score
      ? "Flight complete"
      : winners.map((g) => g.name).join(" & ") +
        (winners.length > 1 ? " share first place!" : " wins!");
    $("results").classList.add("ceremony", "squadFinal");
    $("winner").textContent = title;
    $("awards").hidden = false;
    for (const [name, fn] of [
      ["Quiz Genius", (p) => p.correct],
      ["Boss Breaker", (p) => p.damage],
      ["Most Accurate Pilot", (p) => (p.thrown ? p.hits / p.thrown : 0)],
      ["Team Hero", (p) => p.team],
    ]) {
      const best = Math.max(...pilots.map(fn));
      if (best)
        $("awards").append(
          el(
            "p",
            name +
              " · " +
              pilots
                .filter((p) => fn(p) === best)
                .map((p) => p.name)
                .join(", "),
          ),
        );
    }
    $("podium").className = "formation";
    for (const g of ranked.filter((g) => rank(g) <= 3)) {
      const card = el("article", "");
      card.dataset.rank = rank(g);
      card.style.setProperty("--delay", (3 - rank(g)) * 2 + "s");
      const row = el("span", "");
      row.className = "fleet";
      row.append(...g.pilots.map((_, i) => pilot(i)));
      const box = el("div", "");
      box.append(
        el("h3", "#" + rank(g) + " · " + g.name),
        g.score + " / 1000",
        el("small", g.pilots.map((p) => p.name).join(" · ")),
      );
      card.append(row, box);
      $("podium").append(card);
    }
    $("scores").replaceChildren(
      ...ranked.map((g) => {
        const li = el("li", "");
        li.append(
          el("b", "#" + rank(g) + " " + g.name + " · " + g.score),
          el(
            "span",
            g.pilots.map((p) => p.name + " (" + p.score + " pts)").join(", "),
          ),
          el(
            "small",
            ["Quiz", "Battle", "Team", "Survival"]
              .map((n, i) => n + " " + g.parts[i])
              .join(" · "),
          ),
        );
        return li;
      }),
    );
    let step = 0;
    clearInterval(timer);
    timer = setInterval(() => {
      Battle.music(step % 6, false, true);
      if (++step >= 24) clearInterval(timer);
    }, 250);
  }
  return { setup, refresh, finish, reset };
})();
