'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const jwt = require('jsonwebtoken');
const { WebSocketServer } = require('ws');
const { DATA_DIR } = require('./storage');
const { transmit } = require('./public/colonyquest-frames');
const { send, decode } = require('./fishquest-transport');
const { ColonyMatch, ACTIVE } = require('./colonyquest-multiplayer');
const DIR = path.join(DATA_DIR, 'colonyquest-multiplayer');
const clean = (value) => String(value).replace(/[^a-zA-Z0-9._-]/g, '_');

// Like FishQuest, live rooms use one web process. State writes are ordered and
// atomic; recovering a running room pauses its clock until the teacher resumes.
function createColonyQuestMultiplayer({
  app,
  games,
  roster,
  requireAuth,
  requireGameAccess,
  gameSessionCanAccess = () => true,
  jwtSecret,
}) {
  fs.mkdirSync(DIR, { recursive: true });
  const matches = new Map(),
    queues = new Map(),
    groups = new Map(),
    broadcastTimers = new Map(),
    histories = new Map(),
    activePointers = new Map(),
    commandBatches = new Map(),
    queueDepths = new Map();
  let wss, closed = false;
  const file = (key, suffix) => path.join(DIR, `${clean(key)}.${suffix}.json`);
  const read = (name) => {
    try {
      return JSON.parse(fs.readFileSync(name, 'utf8'));
    } catch {
      return null;
    }
  };
  async function atomic(name, data) {
    const temp = name + '.' + crypto.randomUUID() + '.tmp';
    try {
      await fs.promises.writeFile(temp, JSON.stringify(data));
      await fs.promises.rename(temp, name);
    } finally {
      await fs.promises.unlink(temp).catch(() => {});
    }
  }
  async function save(key, match) {
    await atomic(file(key, match.state.id), match.state);
    if (activePointers.get(key) !== match.state.id) {
      await atomic(file(key, 'active'), { id: match.state.id });
      activePointers.set(key, match.state.id);
    }
    const cached = histories.get(key);
    if (cached) {
      const s = match.state,
        entry = { id: s.id, startedAt: s.startedAt, endedAt: s.endedAt };
      const index = cached.findIndex((h) => h.id === s.id);
      if (index < 0) cached.push(entry);
      else cached[index] = entry;
    }
  }
  function getMatch(key, gameId = key) {
    if (matches.has(key)) return matches.get(key);
    const active = read(file(key, 'active')),
      state = active && read(file(key, active.id));
    if (!state) return null;
    const game = games.getGame(gameId);
    if (!game) return null;
    const match = new ColonyMatch(game, { state });
    match.restore();
    matches.set(key, match);
    return match;
  }
  function enqueue(key, fn) {
    const depth = queueDepths.get(key) || 0;
    if (depth >= 128) return Promise.reject(Error('The room is busy. Please try your choice again.'));
    queueDepths.set(key, depth + 1);
    const task = (queues.get(key) || Promise.resolve()).then(fn);
    const tail = task.catch(() => {});
    queues.set(key, tail);
    tail.finally(() => {
      const depth = (queueDepths.get(key) || 1) - 1;
      if (depth) queueDepths.set(key, depth);
      else queueDepths.delete(key);
      if (queues.get(key) === tail) queues.delete(key);
    });
    return task;
  }
  async function mutate(key, fn) {
    return enqueue(key, async () => {
      const match = getMatch(key, key.split(/\.(?:preview|solo)\./)[0]);
      if (!match) throw Error('Open the lobby first.');
      const before = structuredClone(match.state);
      try {
        const result = fn(match);
        await save(key, match);
        broadcast(key);
        return result;
      } catch (error) {
        match.state = before;
        throw error;
      }
    });
  }
  function mutateChoice(key, fn) {
    let batch = commandBatches.get(key);
    if (batch && batch.length >= 128)
      return Promise.reject(Error('The room is busy. Please try your choice again.'));
    const first = !batch;
    if (first) { batch = []; commandBatches.set(key, batch); }
    const result = new Promise((resolve, reject) => batch.push({ fn, resolve, reject }));
    if (first) {
      enqueue(key, async () => {
        // Collect near-simultaneous classroom answers, then commit once before any acknowledgement.
        await new Promise(resolve => setTimeout(resolve, 8));
        if (commandBatches.get(key) === batch) commandBatches.delete(key);
        const match = getMatch(key, key.split(/\.(?:preview|solo)\./)[0]);
        if (!match) throw Error('Open the lobby first.');
        const before = structuredClone(match.state), accepted = [];
        for (const item of batch) {
          const checkpoint = structuredClone(match.state);
          try { item.value = item.fn(match); accepted.push(item); }
          catch (error) { match.state = checkpoint; item.reject(error); }
        }
        if (!accepted.length) return;
        try { await save(key, match); }
        catch (error) { match.state = before; throw error; }
        broadcast(key);
        for (const item of accepted) item.resolve(item.value);
      }).catch(error => {
        if (commandBatches.get(key) === batch) commandBatches.delete(key);
        for (const item of batch) item.reject(error);
      });
    }
    return result;
  }
  async function openMatch(game, { rosterIds = [], preview = false, key = game.id, pacing = 'individual', soloStudentId = null, duels=false, duelMinutes=3, gameMinutes=15, teamMode='balanced', teamNames=['Sun colony','Moon colony'] } = {}) {
    return enqueue(key, async () => {
      const old = getMatch(key, game.id);
      if (old && old.state.phase !== 'ended') return old;
      if (old) await finalize(key, old);
      const match = new ColonyMatch(game, { preview, rosterIds, pacing,duels,duelMinutes,gameMinutes,teamMode,teamNames });
      if (soloStudentId) {
        match.state.soloStudentId = soloStudentId;
        if (!duels) match.state.continuePlaying = false;
      }
      await save(key, match);
      matches.set(key, match);
      return match;
    });
  }
  function classes(game) {
    return games
      .getRosterIds(game)
      .map((id) => roster.getRoster(game.teacherId, id))
      .filter(Boolean);
  }
  function eligible(game, match, identity, assignedClasses = null) {
    if (match.state.soloStudentId && match.state.soloStudentId !== games.normalizeStudentId(identity.studentId)) return false;
    if (games.isStudentRemoved(game, identity.studentId)) return false;
    if (!gameSessionCanAccess(game, { ...identity, gameId: game.id })) return false;
    const selected = match.state.rosterIds;
    if (!selected.length) return !games.getRosterIds(game).length;
    const normalized = games.normalizeStudentId(identity.studentId);
    return (assignedClasses || classes(game))
      .filter((c) => selected.includes(String(c.id)))
      .some(
        (c) =>
          (!identity.rosterId || String(c.id) === String(identity.rosterId)) &&
          (c.students || []).some((s) => games.normalizeStudentId(s.id) === normalized),
      );
  }
  function owner(req, res) {
    const game = games.getGame(req.params.id);
    if (!game) {
      res.status(404).json({ error: 'Game not found.' });
      return null;
    }
    if (game.teacherId !== req.userId) {
      res.status(403).json({ error: 'This game belongs to another teacher.' });
      return null;
    }
    return game;
  }
  function history(gameId) {
    if (!histories.has(gameId))
      histories.set(
        gameId,
        fs
          .readdirSync(DIR)
          .filter(
            (n) =>
              n.startsWith(clean(gameId) + '.') &&
              !n.includes('.preview.') && !n.includes('.solo.') &&
              !n.endsWith('.active.json') &&
              n.endsWith('.json'),
          )
          .map((n) => read(path.join(DIR, n)))
          .filter(Boolean)
          .map((s) => ({ id: s.id, startedAt: s.startedAt, endedAt: s.endedAt })),
      );
    return [...histories.get(gameId)].sort((a, b) => (b.startedAt || 0) - (a.startedAt || 0));
  }
  function payload(game, match, req) {
    // Legacy dashboards still request every detail. New ones select at most one player.
    const watch = req.get('X-Colony-Watch') ?? null;
    const view = match?.snapshot(null, true, Date.now(), null, null, watch) || null;
    if (view) {
      const statuses = new Map();
      for (const peer of groups.get(game.id) || []) {
        if (!peer.replaced && peer.readyState === 1 && peer.identity.matchId === view.id)
          statuses.set(peer.playerId, peer.deviceStatus);
      }
      for (const player of view.players) {
        if (!player.npc) player.device = statuses.get(player.id) || (player.connected ? 'connected' : 'offline');
      }
    }
    const selected = match?.state.rosterIds || games.getRosterIds(game).map(String);
    return {
      title: game.lessonTitle,
      match: view,
      classes: classes(game).map((c) => ({ id: c.id, name: c.name, count: c.students.length })),
      rosterIds: selected,
      attendance: classes(game)
        .filter((c) => selected.includes(String(c.id)))
        .flatMap((c) =>
          c.students
            .filter((s) => !games.isStudentRemoved(game, s.id))
            .map((s) => ({
              name: s.name,
              studentId: s.id,
              className: c.name,
              joined: !!match?.state.players.some(
                (p) => !p.removed && p.studentId === games.normalizeStudentId(s.id),
              ),
            })),
        ),
      history: history(game.id),
    };
  }
  async function finalize(key, match) {
    const s = match.state;
    if (s.resultsSavedAt || s.phase !== 'ended') return;
    if (!s.preview)
      for (const p of s.players) {
        if (p.npc || !p.answers.length) continue;
        games.recordResult(s.gameId, {
          studentId: p.studentId,
          name: p.name,
          rosterId: p.rosterId,
          score: p.answers.filter((a) => a.round < s.questions.length && a.correct).length,
          total: s.questions.length,
          answers: s.questions.map((_, i) => p.answers.find((a) => a.round === i)?.choice ?? -1),
          gameType: s.soloStudentId ? 'colonyquest-solo' : 'colonyquest-live',
          arcadeScore: require('./public/colonyquest-core').colonyStrength(p.colony),
          resultId: `${s.id}:${p.studentId}`,
        });
      }
    s.resultsSavedAt = Date.now();
    try {
      await save(key, match);
    } catch (e) {
      delete s.resultsSavedAt;
      throw e;
    }
  }
  const route = '/api/game/:id/colonyquest-live';
  app.get(route, requireAuth, (req, res) => {
    const g = owner(req, res);
    if (g) res.set('Cache-Control','private, no-store').json(payload(g, getMatch(g.id), req));
  });
  app.post(route + '/open', requireAuth, async (req, res) => {
    const g = owner(req, res);
    if (!g) return;
    try {
      if (!g.questions?.length) throw Error('Add questions before opening a room.');
      const assigned = games.getRosterIds(g).map(String),
        ids = Array.isArray(req.body?.rosterIds) ? [...new Set(req.body.rosterIds.map(String))] : assigned;
      if (assigned.length && !ids.length) throw Error('Choose a class for this game.');
      if (ids.some((id) => !assigned.includes(id))) throw Error('Choose a class assigned to this game.');
      res.json(payload(g, await openMatch(g, { rosterIds: ids,duels:req.body.duels===true,duelMinutes:req.body.duelMinutes??3,gameMinutes:req.body.gameMinutes??15,teamMode:req.body.teamMode||'balanced',teamNames:req.body.teamNames||['Sun colony','Moon colony'] }), req));
    } catch (e) {
      res.status(409).json({ error: e.message });
    }
  });
  app.post(route + '/player-pause', requireAuth, async (req, res) => {
    const g = owner(req, res);
    if (!g) return;
    try {
      await mutate(g.id, m => {
        if (req.body.matchId !== m.state.id) throw Error('Refresh this game before changing a learner.');
        m.pausePlayer(req.body.playerId, req.body.paused);
      });
      res.json(payload(g, getMatch(g.id), req));
    } catch (e) { res.status(409).json({error:e.message}); }
  });
  for (const command of ['start', 'skipStory', 'pause', 'resume', 'end'])
    app.post(route + '/' + command, requireAuth, async (req, res) => {
      const g = owner(req, res);
      if (!g) return;
      try {
        await mutate(g.id, (m) => m[command]());
        if (command === 'end') await enqueue(g.id, () => finalize(g.id, getMatch(g.id)));
        res.json(payload(g, getMatch(g.id), req));
      } catch (e) {
        res.status(409).json({ error: e.message });
      }
    });
  app.get(route + '/report', requireAuth, (req, res) => {
    const g = owner(req, res);
    if (!g) return;
    const id = String(req.query.match || ''),
      state = id ? read(file(g.id, id)) : getMatch(g.id)?.state;
    if (!state || state.gameId !== g.id || state.preview)
      return res.status(404).json({ error: 'Report not found.' });
    res.json(new ColonyMatch(g, { state }).report());
  });
  app.post(route + '/ticket', requireGameAccess, async (req, res) => {
    const g = games.getGame(req.params.id);
    if (!g) return res.status(404).json({ error: 'Game not found.' });
    const preview = req.userId === g.teacherId;
    const solo = req.body?.solo === true && !preview;
    const identity = preview
      ? { studentId: `__TEACHER_${req.userId}`, name: 'Your practice colony' }
      : req.gameSession?.gameId === g.id
        ? req.gameSession
        : null;
    if (!identity) return res.status(403).json({ error: 'Please sign in to this game.' });
    identity.studentId = games.normalizeStudentId(identity.studentId);
    try {
      const key = preview
        ? `${g.id}.preview.${req.body?.duels===true?'duels'+(req.body.duelMinutes===5?'5':'3')+'.game'+(req.body.gameMinutes??15):'npc10'}.${crypto.createHash('sha256').update(req.userId).digest('hex').slice(0, 12)}`
        : solo ? `${g.id}.solo.${crypto.createHash('sha256').update(identity.studentId).digest('hex').slice(0, 24)}` : g.id;
      // A learner can create only their own assigned, private match, never a class lobby.
      if (solo && !eligible(g, {state:{rosterIds:games.getRosterIds(g).map(String)}}, identity))
        return res.status(403).json({ error: 'This game is not assigned to you.' });
      const m = preview ? await openMatch(g, { key, preview: true,duels:req.body?.duels===true,duelMinutes:req.body?.duelMinutes??3,gameMinutes:req.body?.gameMinutes??15,teamMode:'balanced' }) : solo
        ? await openMatch(g, { key, rosterIds:games.getRosterIds(g).map(String), soloStudentId:identity.studentId }) : getMatch(key);
      if (
        !m ||
        (m.state.phase === 'ended' && !m.state.players.some((p) => p.studentId === identity.studentId))
      )
        return res.status(409).json({ error: 'Waiting for your teacher to open a new ColonyQuest lobby.' });
      if (!preview && !eligible(g, m, identity))
        return res.status(403).json({ error: 'Your class is not in this room, or you have been removed.' });
      res.json({
        token: jwt.sign(
          {
            type: 'colonyquest-live',
            gameId: g.id,
            key,
            matchId: m.state.id,
            studentId: identity.studentId,
            name: identity.name,
            rosterId: identity.rosterId || null,
            preview,
            solo,
          },
          jwtSecret,
          { expiresIn: '2h' },
        ),
      });
    } catch (e) {
      res.status(409).json({ error: e.message });
    }
  });
  function broadcast(key) {
    if (closed || broadcastTimers.has(key)) return;
    const timer = setTimeout(() => {
      broadcastTimers.delete(key);
      try {
        broadcastNow(key);
      } catch (e) {
        console.error('ColonyQuest update failed:', e.message);
      }
    }, 150);
    timer.unref();
    broadcastTimers.set(key, timer);
  }
  function broadcastNow(key) {
    if (!groups.get(key)?.size) return;
    // A previous broadcast timer can fire while the next batch is still saving.
    // Do not expose the speculative answers if that write later rolls back.
    if (queues.has(key)) { broadcast(key); return; }
    const match = matches.get(key);
    if (!match) return;
    const game = games.getGame(match.state.gameId),
      assigned = game ? classes(game) : [];
    const now = Date.now(), players = match.playerSummaries(false);
    for (const ws of groups.get(key) || [])
      if (!ws.replaced) {
        if (!game || (!ws.identity.preview && !eligible(game, match, ws.identity, assigned))) {
          ws.replaced = true;
          ws.close(4003, 'Your access to this room changed');
          continue;
        }
        transmit(ws, match.snapshot(ws.playerId, false, now, players, ws.watchId), send, false, now);
      }
  }
  function attach(server) {
    wss = new WebSocketServer({ noServer: true, maxPayload: 4096, perMessageDeflate: false });
    server.on('upgrade', (req, socket, head) => {
      const url = new URL(req.url, 'http://localhost');
      if (url.pathname !== '/ws/colonyquest-live') return;
      try {
        if (req.headers.origin && new URL(req.headers.origin).host !== req.headers.host) {
          socket.destroy();
          return;
        }
      } catch {
        socket.destroy();
        return;
      }
      wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws));
    });
    wss.on('connection', (ws) => {
      ws.alive = true;
      ws.on('pong', () => {
        ws.alive = true;
      });
      ws.on('error', () => {});
      const timer = setTimeout(() => ws.close(4010, 'Joining took too long'), 12000);
      timer.unref();
      ws.on('message', async (raw) => {
        const receivedAt = Date.now(),
          message = decode(ws, raw);
        if (!message || ws.replaced) return;
        if (!ws.playerId) {
          if (message.type !== 'auth' || ws.authenticating) return;
          ws.authenticating = true;
          ws.colonyFrames = message.frames === 1;
          ws.deviceStatus = message.device === 'loading' ? 'loading' : 'connected';
          try {
            const claim = jwt.verify(message.token, jwtSecret);
            if (claim.type !== 'colonyquest-live') throw Error('Wrong ticket');
            const g = games.getGame(claim.gameId),
              m = getMatch(claim.key, claim.gameId);
            if (
              !g ||
              !m ||
              m.state.id !== claim.matchId ||
              m.state.preview !== !!claim.preview ||
              !!m.state.soloStudentId !== !!claim.solo ||
              (!claim.preview && !eligible(g, m, claim))
            )
              throw Error('Room unavailable');
            await mutate(claim.key, (match) => {
              if (ws.readyState !== 1) throw Error('Connection closed');
              if (match.state.id !== claim.matchId) throw Error('Room changed');
              const existing = match.state.players.find((p) => p.studentId === claim.studentId);
              if (existing && existing.removed) existing.removed = false; // fresh eligibility above confirms the teacher added them back
              const pupil=classes(g).flatMap(c=>c.students).find(p=>games.normalizeStudentId(p.id)===claim.studentId);const p = match.join({...claim,gender:pupil?.gender});
              ws.key = claim.key;
              ws.gameId = g.id;
              ws.playerId = p.id;
              ws.identity = claim;
              if ((claim.preview || claim.solo) && match.state.phase === 'lobby') {
                (claim.solo||match.state.duels ? ['Computer colony'] : ['Fern', 'Clover', 'Acorn', 'Willow', 'Moss', 'Maple', 'Hazel', 'Bramble', 'Poppy', 'Oak']).forEach((name, i) =>
                  match.join({ studentId: `npc-${i}`, name, npc: true }),
                );
                match.start();
              } else if ((claim.preview || claim.solo) && match.state.phase === 'paused') match.resume();
            });
            if (ws.readyState !== 1) {
              await mutate(claim.key, (m) => {
                const p = m.player(ws.playerId);
                if (p) p.connected = false;
              });
              return;
            }
            clearTimeout(timer);
            if (!groups.has(ws.key)) groups.set(ws.key, new Set());
            for (const old of groups.get(ws.key))
              if (old.playerId === ws.playerId) {
                old.replaced = true;
                old.close(4002, 'Opened on another device');
              }
            groups.get(ws.key).add(ws);
            transmit(ws, m.snapshot(ws.playerId), send, true);
          } catch {
            ws.close(4003, 'Please join the room again');
          }
          return;
        }
        if (message.type === 'ping') {
          send(ws, { type: 'pong' });
          return;
        }
        if (!['answer', 'upgrade', 'watch', 'skipStory', 'syncState', 'device'].includes(message.type)) return;
        if (!ws.commandWindow || receivedAt - ws.commandWindow > 1000) {
          ws.commandWindow = receivedAt;
          ws.commandCount = 0;
        }
        if (++ws.commandCount > 8) {
          ws.close(1008, 'Too many choices');
          return;
        }
        try {
          const g = games.getGame(ws.gameId),
            m = getMatch(ws.key, ws.gameId);
          if (!g || !m || (!ws.identity.preview && !eligible(g, m, ws.identity)))
            throw Error('Your access to this room has changed.');
          if (message.type === 'device') {
            if (message.matchId === m.state.id && ['loading', 'ready', 'limited'].includes(message.status))
              ws.deviceStatus = message.status;
            return;
          }
          if (message.type === 'syncState') {
            // Wait for in-flight answers to commit before returning their state.
            await enqueue(ws.key, () => {
              if (!ws.replaced && m.state.id === message.matchId &&
                  (ws.identity.preview || eligible(g, m, ws.identity))) {
                transmit(ws, m.snapshot(ws.playerId, false, Date.now(), null, ws.watchId), send, true);
              }
            });
            return;
          }
          if(message.type === 'watch') {
            const player=m.player(ws.playerId);
            if(ws.replaced || message.matchId !== m.state.id || m.state.pacing !== 'individual' || player?.phase !== 'spectating')
              throw Error('Finish your questions before watching another colony.');
            if(message.target && !m.active().some(p=>p.id===message.target)) throw Error('Choose a colony in this room.');
            ws.watchId=message.target || null;
            transmit(ws, m.snapshot(ws.playerId, false, Date.now(), null, ws.watchId), send, true);
            return;
          }
          await mutateChoice(ws.key, (match) => {
            if (ws.replaced || message.matchId !== match.state.id)
              throw Error('This room has changed. Join again.');
            if(message.type === 'skipStory') {
              if(!ws.identity.preview || !match.state.preview)throw Error('Only the teacher can skip the class opening story.');
              match.skipStory(receivedAt);
            } else if (message.type === 'answer')
              match.answer(ws.playerId, message.round, message.choice, receivedAt);
            else match.upgrade(ws.playerId, message.round, message.key, message.target, receivedAt);
          });
          transmit(ws, getMatch(ws.key, ws.gameId).snapshot(ws.playerId), send);
          send(ws, { type: 'ack', commandId: message.commandId, accepted: true });
        } catch (e) {
          send(ws, { type: 'ack', commandId: message.commandId, accepted: false, error: e.message });
        }
      });
      ws.on('close', () => {
        clearTimeout(timer);
        if (!ws.key) return;
        groups.get(ws.key)?.delete(ws);
        if (![...(groups.get(ws.key) || [])].some((s) => s.playerId === ws.playerId && !s.replaced)) {
          mutate(ws.key, (m) => {
            const p = m.player(ws.playerId);
            if (p) p.connected = false;
          }).catch(() => {});
        }
        if (!groups.get(ws.key)?.size) groups.delete(ws.key);
      });
    });
    const heartbeat = setInterval(() => {
      for (const ws of wss.clients) {
        if (!ws.alive) ws.terminate();
        else {
          ws.alive = false;
          ws.ping();
        }
      }
    }, 15000);
    heartbeat.unref();
    const tick = setInterval(() => {
      for (const [key, m] of matches) {
        if (queues.has(key)) continue; // never build an unbounded backlog during slow storage
        if (!ACTIVE.includes(m.state.phase) && !(m.state.phase === 'ended' && !m.state.resultsSavedAt))
          continue;
        mutate(key, (match) => {
          const connected = match.active().some((p) => p.connected && !p.npc);
          if (!connected && ACTIVE.includes(match.state.phase)) {
            match.pause();
            match.event('Connection paused. Your teacher can resume when everyone is back.');
          } else match.tick();
        })
          .then(() => enqueue(key, () => finalize(key, m)))
          .catch((e) => {
            if (ACTIVE.includes(m.state.phase)) m.pause();
            broadcast(key);
            console.error('ColonyQuest paused; storage or simulation needs attention:', e.message);
          });
      }
    }, 1000);
    tick.unref();
    wss.on('close', () => {
      closed = true;
      clearInterval(heartbeat);
      clearInterval(tick);
      for (const timer of broadcastTimers.values()) clearTimeout(timer);
    });
    return wss;
  }
  function removeStudent(gameId, studentId) {
    getMatch(gameId); // recover a persisted room even if its control page has not been opened since restart
    for (const [key, m] of matches)
      if (m.state.gameId === gameId && !m.state.preview) {
        mutate(key, (match) => {
          const p = match.state.players.find((p) => p.studentId === games.normalizeStudentId(studentId));
          if (p) {
            p.removed = true;
            p.connected = false;
          }
        }).catch((e) => console.error('ColonyQuest removal save failed:', e.message));
        for (const ws of groups.get(key) || [])
          if (ws.identity.studentId === games.normalizeStudentId(studentId)) {
            ws.replaced = true;
            ws.close(4003, 'Removed by your teacher');
          }
      }
  }
  function isPlaying(gameId, studentId) {
    const m = getMatch(gameId);
    return (
      !!m &&
      ACTIVE.concat('paused').includes(m.state.phase) &&
      m.state.players.some((p) => !p.removed && p.studentId === games.normalizeStudentId(studentId))
    );
  }
  return { attach, openMatch, getMatch, removeStudent, isPlaying, mutate, finalize };
}
module.exports = { createColonyQuestMultiplayer };
