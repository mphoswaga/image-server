const { WebSocketServer } = require("ws");
const { randomUUID } = require("node:crypto");
const { registerAssets } = require("./tomato-assets");
const { briefingDuration } = require("./public/tomato/defense");
const { Match, stepMs } = require("./public/tomato/engine");
const { classCode, prepareClass } = require("./tomato-voices");
const Squads = require("./public/tomato/squads");
const { encode } = require("./public/tomato/frames");
const { prepare, unpackMove } = require("./public/tomato/wire");

// Keep the game page in sync with its scripts even when an edge cache
// still has the previous release. Unchanged assets retain their URLs.
function registerPage(app) {
  const cast = require("./tomato-voices").loadCast();
  const page = registerAssets(app);
  app.get(/^\/tomato\/(?:index\.html)?$/, (_req, res) => {
    const clips = JSON.stringify(cast).replace(/</g, "\\u003c");
    res
      .set("Cache-Control", "no-store")
      .type("html")
      .send(
        page.replace(
          "<head>",
          '<head><script type="application/json" id="voiceCast">' +
            clips +
            "</script>",
        ),
      );
  });
}

function register({
  app,
  games,
  roster,
  requireGameAccess,
  gameSessionCanAccess,
  recordClass = prepareClass,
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
  // Small, uncached preflight. Return only a known broad location.
  const region = process.env.RAILWAY_REPLICA_REGION || "";
  const location = [
    ["asia-southeast1", "Singapore"],
    ["us-west2", "California"],
    ["us-east4", "Virginia"],
    ["europe-west4", "Amsterdam"],
  ].find(([code]) => region === code || region.startsWith(code + "-"))?.[1];
  app.get("/tomato/connection", (_req, res) => {
    res.set("Cache-Control", "no-store").json({ location: location || null });
  });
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
        return issue(res, { room, student, frameVersion: b.frameVersion });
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
        const code = classCode(
          classes.find((r) => r.id === room.rosterId)?.name,
        );
        room.sectionCode = code;
        if (code)
          recordClass(code, !!match.defense, (ready, done) => {
            if (rooms.get(g.id) !== room || match.phase === "ended") return;
            const clips = { ...ready };
            // Never change the active briefing or an entrance already in progress.
            if (
              (room.launchAt || match.phase !== "lobby") &&
              !room.voices?.clips.captain
            )
              delete clips.captain;
            for (let i = 0; i < ((match.groups?.find(g => g.phase !== "ended") || match).defense?.stage || 0); i++)
              if (!room.voices?.clips["boss" + i]) delete clips["boss" + i];
            room.voices = {
              type: "voices",
              code,
              clips,
              done,
              total: match.defense ? 7 : 2,
            };
            for (const ws of room.clients) send(ws, room.voices);
          });
      }
      if (!room || (b.action === "setup" && room.match.phase === "ended"))
        return res.json({
          setup: true,
          pastCutoff: Date.parse(g.cutoffAt) <= Date.now(),
          title: g.lessonTitle,
          classes,
          count: g.questions.length,
        });
      issue(res, { teacher: true, room, frameVersion: b.frameVersion });
    } catch (e) {
      res.status(400).json({ error: e.message });
    }
  });
  function prepared(room) {
    const states = [];
    for (const ws of room.clients)
      if (ws.p && ws.artState) states[ws.p.id] = ws.artState;
    return states;
  }
  function sync(room, only) {
    if (!only) room.rosterChanged = false;
    const all = room.match,
      squads = Squads.summary(all, all.phase === "ended");
    // Build the shared player list just once per arena for this broadcast.
    const rosters = new Map();
    for (const ws of room.clients) {
      if (only && ws !== only) continue;
      const s = Squads.arena(all, ws.p, ws.focus);
      if (!rosters.has(s)) rosters.set(s, s.players.map(Squads.record));
      ws.baseFrame = null;
      send(ws, {
        type: "room",
        prepared: !ws.p && all.phase === "lobby" ? prepared(room) : undefined,
        phase: all.phase,
        teacherEnded: !!all.teacherEnded,
        group: s.index,
        squads,
        squadMode: all.squadMode,
        requested: all.requested,
        waiting: all.phase !== "ended" && s.phase === "ended",
        defense: Squads.defenseStatus(all, s),
        briefingMs: room.launchAt ? Math.max(1, room.launchAt - Date.now()) : 0,
        w: s.w,
        h: s.h,
        players: rosters.get(s),
        code: room.code,
        sectionCode: room.sectionCode,
        lives: s.lives,
        minutes: s.minutes,
        controls: s.controls,
        compactMoves: true,
        you: ws.p?.id ?? -1,
      });
    }
    if ((!only || !only.p) && ["play", "paused"].includes(all.phase))
      reportDevices(room, Date.now(), only);
  }
  // Each socket holds at most five recent round trips. No device history is
  // saved on a game or shared with other pilots.
  function sample(ws, m, now) {
    const ms = Math.max(0, now - ws.probe);
    const recent = (ws.recent || []).filter((r) => now - r.at < 15000);
    recent.push({ at: now, ms });
    ws.recent = recent.slice(-5);
    const sorted = ws.recent.map((r) => r.ms).sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    ws.sample = {
      at: now,
      ms,
      typical:
        sorted.length < 3
          ? null
          : sorted.length % 2
            ? sorted[mid]
            : Math.round((sorted[mid - 1] + sorted[mid]) / 2),
      fps: Number.isInteger(m.fps) && m.fps >= 0 && m.fps <= 500 ? m.fps : null,
      reduced: m.reduced === true,
      hidden: m.hidden === true,
    };
    ws.probe = 0;
  }
  function reportDevices(room, now, only) {
    const readings = new Map();
    for (const ws of room.clients) {
      if (!ws.p || ws.readyState !== 1) continue;
      if (ws.sample && now - ws.sample.at < 7500) readings.set(ws.p, ws.sample);
      else if (ws.firstProbe && now - ws.firstProbe > 7500)
        readings.set(ws.p, { stale: true });
    }
    // Squad-local player IDs repeat. Key by player object, then send the
    // complete class to the teacher independently of the camera selection.
    const rows = room.match.players.map((p) => ({
      name: p.name,
      squad: Squads.names[p.group],
      online: p.online,
      answering: !!p.quiz,
      finished: room.match.groups?.[p.group]?.phase === "ended",
      ...readings.get(p),
    }));
    for (const ws of room.clients)
      if (!ws.p && (!only || ws === only) && ws.bufferedAmount < 4096)
        send(ws, { type: "devices", rows });
  }
  function checkDevices(room, now) {
    // Stagger the probes over one second to avoid a class-wide reply burst.
    const slot = ticks % 60;
    if (slot < 20) {
      let i = 0;
      for (const ws of room.clients) {
        if (!ws.p || ws.readyState !== 1) continue;
        if (i++ % 20 !== slot) continue;
        ws.firstProbe ||= now;
        if (ws.bufferedAmount > 2048) continue;
        const stamp = Date.now();
        ws.probe = stamp;
        send(ws, { type: "probe", stamp });
      }
    }
    if (slot === 40) reportDevices(room, now);
  }
  function frame(room) {
    const s = room.match;
    const snapshots = [];
    const tiles = s.groups && ticks % 10 === 0 ? Squads.previews(s) : null;
    for (const ws of room.clients) {
      if (ws.readyState !== 1 || ws.bufferedAmount > 8192) continue;
      const g = Squads.arena(s, ws.p, ws.focus);
      if (tiles && !ws.p) send(ws, { type: "tiles", tiles });
      if (tiles && ws.p && ticks % 20 === 0)
        send(ws, { type: "total", score: tiles[g.index].score });
      if (g.phase === "ended") continue;
      const quiz = ws.p?.quiz;
      if (ws.quiz === quiz?.id) {
        // Full snapshots supersede each other. Do not pile them up behind
        // a queued write. Alternate squads (or pilots in a single arena)
        // across 50 ms ticks, keeping 10 Hz for active play.
        const slot = g.index ?? ws.p?.id ?? 0;
        if (ws.bufferedAmount > 0 || (ticks + slot) % 2 !== 0) continue;
        // A covered arena needs just the shield countdown. Send the first
        // frame on each quiz transition immediately, even on the other tick.
        if (quiz && ws.nextQuizFrame > ticks) continue;
      }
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
      if (quiz) ws.nextQuizFrame = ticks + 20;
      const slot = (g.index || 0) * 2 + Number(ws.stacks);
      const snapshot = (snapshots[slot] ??= prepare(g, ws.stacks));
      const raw = snapshot(ws.p);
      // Reference only a frame sent on this connection. A skipped tick,
      // room switch or quiz must never create a dependency on unseen data.
      if (!ws.compact || quiz) {
        ws.baseFrame = null;
        ws.send(raw);
        continue;
      }
      const packet = ticks >= ws.refreshAt ? raw : encode(ws.baseFrame, raw, ws.compactMotion);
      ws.send(packet);
      if (packet === raw) ws.refreshAt = ticks + 40;
      ws.baseFrame = raw;
    }
  }
  function connect(ws, { room, student, teacher, frameVersion }) {
    ws.compactMotion = frameVersion === 3;
    ws.stacks = frameVersion === 2 || ws.compactMotion;
    ws.compact = frameVersion === 1 || ws.stacks;
    ws.refreshAt = 0;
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
    if (room.voices) send(ws, room.voices);
    room.updated = Date.now();
    // After a Wi-Fi interruption, initialise the returning pilot immediately,
    // but invalidate the rest of the class's delta frames only once per tick.
    if (ws.p && (s.phase === "play" || s.phase === "paused")) {
      sync(room, ws);
      room.rosterChanged = true;
    } else sync(room);
    ws.on("close", () => {
      if (!room.clients.delete(ws)) return;
      if (ws.p) {
        ws.p.online = false;
        ws.p.input = null;
      }
      room.updated = Date.now();
      if (ws.p && (s.phase === "play" || s.phase === "paused")) room.rosterChanged = true;
      else sync(room);
    });
    let windowStart = 0,
      count = 0,
      movements = 0,
      packets = 0;
    ws.on("message", (raw, binary) => {
      const now = Date.now();
      if (now - windowStart > 1000) {
        windowStart = now;
        count = movements = packets = 0;
      }
      // Reserve headroom for quiz answers and probes when buffered steering
      // packets arrive in a burst. Keep separate bounded per-second budgets.
      if (!room.clients.has(ws) || ++packets > (teacher ? 40 : 60)) return;
      try {
        const m = binary ? unpackMove(raw) : JSON.parse(raw);
        if (!m) return;
        if (!teacher) {
          if (m.type === "move" ? ++movements > 40 : ++count > 10) return;
          if (m.type === "prepared" && s.phase === "lobby") {
            if ((m.state === "ready" || m.state === "simple") &&
                ws.artState !== m.state && ws.artState !== "ready") {
              ws.artState = m.state;
              room.artChanged = true;
            }
            return;
          }
          if (m.type === "reading" && ws.probe && m.stamp === ws.probe) {
            sample(ws, m, now);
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
        if (m.type === "skipOrigin") {
          Squads.skipOrigin(s, m.stage);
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
          room.launchAt = Date.now() + briefingDuration(s.defense);
        else if (m.type === "start" && s.phase === "lobby") {
          room.launchAt = 0;
          if (s.players.filter((p) => p.online).length >= 2) Squads.start(s);
        } else if (m.type === "pause" && s.phase === "play") s.phase = "paused";
        else if (m.type === "resume" && s.phase === "paused") s.phase = "play";
        else if (m.type === "end") {
          s.teacherEnded = true;
          s.phase = "ended";
          room.launchAt = 0;
        }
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
      // Coalesce simultaneous arrivals. Never gate the class clock on a
      // client report or send other pupils' device states to students.
      if (r.artChanged && s.phase === "lobby" && ticks % 5 === 0) {
        r.artChanged = false;
        const states = prepared(r);
        for (const ws of r.clients)
          if (!ws.p) send(ws, { type: "prepared", states });
      }
      if (s.phase === "lobby" && r.launchAt && now >= r.launchAt) {
        r.launchAt = 0;
        if (s.players.filter((p) => p.online).length >= 2) Squads.start(s);
        sync(r);
      }
      if (r.rosterChanged) sync(r);
      if (s.phase === "play" || s.phase === "paused") checkDevices(r, now);
      if (s.phase !== "play") continue;
      const first = s.groups?.find(g => g.phase !== "ended") || s,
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
      frame(r);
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
module.exports = { register, registerPage };
