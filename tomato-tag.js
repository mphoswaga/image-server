const { WebSocketServer } = require("ws");
const { randomUUID } = require("node:crypto");
const { Match, stepMs } = require("./public/tomato/engine");
const Squads = require("./public/tomato/squads");
const { prepare } = require("./public/tomato/wire");
function register({
  app,
  games,
  roster,
  requireGameAccess,
  gameSessionCanAccess,
}) {
  const rooms = new Map(),
    passes = new Map();
  const send = (ws, data) => {
    if (ws.readyState === 1) ws.send(JSON.stringify(data));
  };
  // A teacher opens a separate live session. The saved set supplies the
  // questions and roster, while the match timer controls this session.
  function allowed(g, session, room) {
    return (
      session &&
      session.gameId === g.id &&
      !games.isStudentRemoved(g, session.studentId) &&
      gameSessionCanAccess(g, session) &&
      (!room.rosterId || room.rosterId === session.rosterId)
    );
  }
  function rosterInfo(g) {
    return games
      .getRosterIds(g)
      .map((id) => roster.getRoster(g.teacherId, id))
      .filter(Boolean)
      .map((r) => ({ id: r.id, name: r.name }));
  }
  function issue(res, pass) {
    const key = randomUUID();
    passes.set(key, { ...pass, expires: Date.now() + 20000 });
    res.json({ key });
  }
  app.post("/api/game/:id/tomato", requireGameAccess, (req, res) => {
    res.set("Cache-Control", "no-store");
    try {
      const g = games.getGame(req.params.id);
      if (!g)
        return res.status(404).json({ error: "Question set unavailable." });
      const teacher = !!req.userId && req.userId === g.teacherId;
      const b = req.body || {};
      let room = rooms.get(g.id);
      if (!teacher) {
        const student = req.gameSession;
        if (!room || !allowed(g, student, room))
          return res.status(403).json({
            error: "Ask your teacher to open Tomato Tag for your class.",
          });
        return issue(res, { room, student });
      }
      const classes = rosterInfo(g);
      if (b.action === "open") {
        if (room && room.match.phase !== "ended")
          throw Error("A match is already open. Reconnect to it first.");
        if (
          games.getRosterIds(g).length &&
          !classes.some((r) => r.id === b.rosterId)
        )
          throw Error("Choose an assigned class.");
        const match = new Match(
          g.questions,
          b.lives,
          b.minutes,
          b.controls,
          b.mode,
        );
        Squads.configure(match, b.mode, b.squads);
        if (room) for (const ws of room.clients) ws.close(4001, "New game");
        room = {
          match,
          clients: new Set(),
          rosterId: classes.length ? b.rosterId : null,
          gameId: g.id,
          code: g.roomCode,
          updated: Date.now(),
          next: 0,
        };
        match.onTag = (event) => {
          for (const ws of room.clients)
            if (
              !ws.p &&
              (event.group == null || event.group === (ws.focus || 0)) &&
              ws.bufferedAmount < 8192
            )
              send(ws, { type: "tag", ...event });
        };
        rooms.set(g.id, room);
      }
      if (!room || (b.action === "setup" && room.match.phase === "ended"))
        return res.json({
          setup: true,
          pastCutoff: Date.parse(g.cutoffAt) <= Date.now(),
          title: g.lessonTitle,
          classes,
          count: g.questions.length,
        });
      issue(res, { teacher: true, room });
    } catch (e) {
      res.status(400).json({ error: e.message });
    }
  });
  function sync(room, only) {
    const all = room.match,
      squads = Squads.summary(all, all.phase === "ended");
    for (const ws of room.clients) {
      if (only && ws !== only) continue;
      const s = Squads.arena(all, ws.p, ws.focus),
        players = s.players.map(Squads.record);
      send(ws, {
        type: "room",
        phase: all.phase,
        group: s.index,
        squads,
        squadMode: all.squadMode,
        requested: all.requested,
        waiting: all.phase !== "ended" && s.phase === "ended",
        defense: s.defense?.status(),
        briefingMs: room.launchAt ? Math.max(1, room.launchAt - Date.now()) : 0,
        w: s.w,
        h: s.h,
        players,
        code: room.code,
        lives: s.lives,
        minutes: s.minutes,
        controls: s.controls,
        you: ws.p?.id ?? -1,
      });
    }
  }
  // Only the teacher receives these short-lived readings. Never store them on a game.
  function checkDevices(room, now) {
    const rows = new Map();
    for (const ws of room.clients) {
      if (!ws.p || ws.readyState !== 1) continue;
      if (ws.sample && now - ws.sample.at < 7500) rows.set(ws.p, ws.sample);
      else if (ws.firstProbe && now - ws.firstProbe > 7500)
        rows.set(ws.p, { stale: true });
      if (ws.bufferedAmount > 2048) continue;
      ws.firstProbe ||= now;
      ws.probe = now;
      send(ws, { type: "probe", stamp: now });
    }
    for (const ws of room.clients)
      if (!ws.p && ws.bufferedAmount < 4096)
        send(ws, {
          type: "devices",
          rows: Squads.arena(room.match, null, ws.focus).players.map(
            (p) => rows.get(p) || null,
          ),
        });
  }
  function frame(room) {
    const s = room.match;
    const snapshots = (s.groups || [s]).map(prepare);
    const tiles = s.groups && ticks % 10 === 0 ? Squads.previews(s) : null;
    for (const ws of room.clients) {
      if (ws.readyState !== 1 || ws.bufferedAmount > 8192) continue;
      const g = Squads.arena(s, ws.p, ws.focus);
      if (tiles && !ws.p) send(ws, { type: "tiles", tiles });
      if (tiles && ws.p && ticks % 20 === 0)
        send(ws, { type: "total", score: tiles[g.index].score });
      if (g.phase === "ended") continue;
      const snapshot = snapshots[g.index || 0];
      const quiz = ws.p?.quiz;
      // A covered arena only needs the countdown and a slower background.
      // Always send question changes and answers immediately.
      if (quiz && ws.quiz === quiz.id && ticks % 4 !== 0) continue;
      if (ws.quiz !== quiz?.id) {
        ws.quiz = quiz?.id;
        send(
          ws,
          quiz
            ? {
                type: "quiz",
                id: quiz.id,
                tagged: quiz.tagged,
                crate: quiz.crate,
                question: quiz.q.question,
                options: quiz.q.options,
                until: quiz.until,
              }
            : { type: "quiz" },
        );
      }
      ws.send(snapshot(ws.p));
    }
  }
  function connect(ws, { room, student, teacher }) {
    const s = room.match;
    ws.alive = true;
    ws.on("pong", () => (ws.alive = true));
    ws.on("error", () => ws.terminate());
    if (!teacher) {
      try {
        ws.p = Squads.join(s, student.studentId, student.name || "Pilot");
        for (const old of room.clients)
          if (old.p === ws.p) {
            room.clients.delete(old);
            old.close(4002, "Another tab");
          }
      } catch (e) {
        send(ws, { type: "deny", error: e.message });
        ws.close(4003);
        return;
      }
    }
    room.clients.add(ws);
    room.updated = Date.now();
    sync(room);
    ws.on("close", () => {
      if (!room.clients.delete(ws)) return;
      if (ws.p) {
        ws.p.online = false;
        ws.p.input = null;
      }
      room.updated = Date.now();
      sync(room);
    });
    let windowStart = 0,
      count = 0;
    ws.on("message", (raw) => {
      const now = Date.now();
      if (now - windowStart > 1000) {
        windowStart = now;
        count = 0;
      }
      if (++count > 40 || !room.clients.has(ws)) return;
      try {
        const m = JSON.parse(raw);
        if (!teacher) {
          if (m.type === "reading" && ws.probe && m.stamp === ws.probe) {
            ws.sample = {
              at: now,
              ms: Math.max(0, now - ws.probe),
              fps:
                Number.isInteger(m.fps) && m.fps >= 0 && m.fps <= 500
                  ? m.fps
                  : null,
              reduced: m.reduced === true,
              hidden: m.hidden === true,
            };
            ws.probe = 0;
            return;
          }
          if (s.phase !== "play") return;
          const g = Squads.arena(s, ws.p);
          if (m.type === "move") g.steer(ws.p, m);
          if (m.type === "answer") {
            const ok = g.answer(ws.p, m.id, m.choice);
            if (ok !== undefined) send(ws, { type: "answer", ok });
            else if (ws.p.quiz) ws.quiz = undefined;
          }
          return;
        }
        if (
          m.type === "focus" &&
          Number.isInteger(m.index) &&
          s.groups?.[m.index]
        ) {
          ws.focus = m.index;
          sync(room, ws);
          return;
        }
        if (
          m.type === "brief" &&
          s.phase === "lobby" &&
          !room.launchAt &&
          s.players.filter((p) => p.online).length >= 2
        )
          room.launchAt = Date.now() + 28000;
        else if (m.type === "start" && s.phase === "lobby") {
          room.launchAt = 0;
          if (s.players.filter((p) => p.online).length >= 2) Squads.start(s);
        } else if (m.type === "pause" && s.phase === "play") s.phase = "paused";
        else if (m.type === "resume" && s.phase === "paused") s.phase = "play";
        else if (m.type === "end") s.phase = "ended";
        else return;
        sync(room);
      } catch (e) {
        send(ws, { type: "error", error: e.message });
      }
    });
  }
  let ticks = 0;
  const clock = setInterval(() => {
    const now = Date.now();
    ticks++;
    if (ticks % 100 === 0)
      for (const [id, p] of passes) if (now >= p.expires) passes.delete(id);
    for (const [id, r] of rooms) {
      const s = r.match;
      if (!r.clients.size && now - r.updated > 120000) {
        rooms.delete(id);
        continue;
      }
      if (ticks % 200 === 0)
        for (const ws of r.clients) {
          if (!ws.alive) ws.terminate();
          else {
            ws.alive = false;
            ws.ping();
          }
        }
      if (s.phase === "lobby" && r.launchAt && now >= r.launchAt) {
        r.launchAt = 0;
        if (s.players.filter((p) => p.online).length >= 2) Squads.start(s);
        sync(r);
      }
      if ((s.phase === "play" || s.phase === "paused") && ticks % 60 === 0)
        checkDevices(r, now);
      if (s.phase !== "play") continue;
      const first = Squads.arena(s),
        held = !!first.defense?.remaining;
      const done = s.groups?.filter((g) => g.phase === "ended").length;
      Squads.tick(s);
      if (
        s.phase === "ended" ||
        held !== !!first.defense?.remaining ||
        done !== s.groups?.filter((g) => g.phase === "ended").length
      )
        sync(r);
      if (s.phase === "ended" || first.defense?.remaining) continue;
      else if (ticks % 2 === 0) frame(r);
    }
  }, stepMs);
  clock.unref();
  return {
    active(g, session) {
      const room = rooms.get(g.id);
      return (
        !!room && room.match.phase !== "ended" && !!allowed(g, session, room)
      );
    },
    attach(server) {
      const wss = new WebSocketServer({
        noServer: true,
        maxPayload: 512,
        perMessageDeflate: false,
      });
      server.on("upgrade", (req, socket, head) => {
        if (req.url !== "/ws/tomato") return;
        try {
          if (new URL(req.headers.origin).host !== req.headers.host)
            return socket.destroy();
          const key = req.headers["sec-websocket-protocol"],
            p = passes.get(key);
          if (
            !p ||
            p.expires <= Date.now() ||
            rooms.get(p.room.gameId) !== p.room
          )
            return socket.destroy();
          passes.delete(key);
          wss.handleUpgrade(req, socket, head, (ws) => connect(ws, p));
        } catch {
          socket.destroy();
        }
      });
    },
  };
}
module.exports = { register };
