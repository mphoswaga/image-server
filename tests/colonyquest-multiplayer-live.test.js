const test = require('node:test'),
  assert = require('node:assert/strict');
const fs = require('node:fs'),
  os = require('node:os'),
  path = require('node:path'),
  http = require('node:http');
const { once } = require('node:events'),
  express = require('express'),
  jwt = require('jsonwebtoken'),
  WebSocket = require('ws');
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'colony-live-test-'));
process.env.DATA_DIR = temp;
const { createColonyQuestMultiplayer } = require('../colonyquest-multiplayer-live');
const { createFishQuestLive } = require('../fishquest-live');
const secret = 'colony-test-secret';
async function fixture(t, id, { withFish = false, individual = false } = {}) {
  const game = {
    id,
    teacherId: 'teacher',
    lessonTitle: 'Meadow',
    rosterIds: ['classA'],
    questions: [
      { question: 'A habitat?', options: ['Forest', 'Pen'], correctIndex: 0 },
      { question: 'Plants need?', options: ['Water', 'Plastic'], correctIndex: 0 },
    ],
  };
  const records = {
    classA: {
      id: 'classA',
      name: 'Class A',
      students: Array.from({ length: 30 }, (_, i) => ({ id: 'S' + i, name: 'Learner ' + i })),
    },
    classB: { id: 'classB', name: 'Class B', students: [{ id: 'Other', name: 'Other' }] },
  };
  const removed = new Set(),
    writes = [];
  const games = {
    getGame: (key) => (key === id ? game : null),
    getRosterIds: (g) => g.rosterIds,
    normalizeStudentId: (s) => String(s).toUpperCase(),
    isStudentRemoved: (_g, id) => removed.has(id),
    recordResult: (_id, r) => {
      if (!writes.some((w) => w.resultId === r.resultId)) writes.push(r);
    },
  };
  const app = express();
  app.use(express.json());
  const requireAuth = (req, res, next) => {
    req.userId = req.headers['x-teacher'] || 'teacher';
    next();
  };
  const requireGameAccess = (req, res, next) => {
    if (req.headers['x-teacher']) req.userId = req.headers['x-teacher'];
    else
      req.gameSession = {
        gameId: id,
        studentId: req.headers['x-student'] || 'S0',
        name: 'Learner',
        rosterId: req.headers['x-roster'] || 'classA',
      };
    next();
  };
  const args = {
    app,
    games,
    roster: { getRoster: (_t, id) => records[id] },
    requireAuth,
    requireGameAccess,
    jwtSecret: secret,
  };
  const fish = withFish ? createFishQuestLive(args) : null,
    live = createColonyQuestMultiplayer(args),
    server = http.createServer(app);
  if (!individual) {
    const open = live.openMatch;
    live.openMatch = (game, options) => open(game, {...options, pacing:'synchronised'});
  }
  const fishWss = fish?.attach(server),
    wss = live.attach(server),
    sockets = [];
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`,
    api = base + `/api/game/${id}/colonyquest-live`;
  t.after(async () => {
    for (const ws of sockets) ws.terminate();
    for (const ws of wss.clients) ws.terminate();
    for (const ws of fishWss?.clients || []) ws.terminate();
    await new Promise((r) => wss.close(r));
    if (fishWss) await new Promise((r) => fishWss.close(r));
    await new Promise((r) => server.close(r));
  });
  async function join(student = 'S0', token = null, frames = 0) {
    const m = live.getMatch(id),
      ws = new WebSocket(base.replace('http', 'ws') + '/ws/colonyquest-live');
    sockets.push(ws);
    ws.states = [];
    ws.messages = [];
    ws.on('message', (raw) => {
      const msg = JSON.parse(raw);
      ws.messages.push(msg);
      if (msg.type === 'state' || msg.type === 'patch') {
        ws.baseline = require('../public/colonyquest-frames').receive(ws.baseline, msg);
        ws.states.push(ws.baseline.state);
      }
    });
    await once(ws, 'open');
    ws.send(
      JSON.stringify({
        type: 'auth', frames,
        token:
          token ||
          jwt.sign(
            {
              type: 'colonyquest-live',
              gameId: id,
              key: id,
              matchId: m.state.id,
              studentId: student,
              name: student,
              rosterId: 'classA',
              preview: false,
            },
            secret,
          ),
      }),
    );
    return ws;
  }
  return { game, games, live, api, base, join, writes, removed, records, server, sockets };
}
async function until(fn, timeout = 10000) {
  const start = Date.now();
  while (!fn()) {
    if (Date.now() - start > timeout) throw Error('Timed out waiting for state');
    await new Promise((r) => setTimeout(r, 20));
  }
}
test(
  '30 real learners submit at once, with durable acknowledgements, reconnect and report history',
  { timeout: 30000 },
  async (t) => {
    const f = await fixture(t, 'classroom', { withFish: true }),
      m = await f.live.openMatch(f.game, { rosterIds: ['classA'] });
    const clients = await Promise.all(Array.from({ length: 30 }, (_, i) => f.join('S' + i)));
    await until(() => clients.every((ws) => ws.states.length));
    assert.equal(m.active().length, 30);
    await f.live.mutate(f.game.id, (m) => { m.state.storyVersion = 0; m.start(); });
    await until(() => m.state.phase === 'answer');
    const originalWrite = fs.promises.writeFile;
    let commandWrites = 0;
    fs.promises.writeFile = async (name, ...args) => {
      if (String(name).includes(`classroom.${m.state.id}.json.`)) {
        commandWrites++;
        await new Promise(resolve => setTimeout(resolve, 40));
      }
      return originalWrite.call(fs.promises, name, ...args);
    };
    t.after(() => { fs.promises.writeFile = originalWrite; });
    const began = Date.now();
    for (const ws of clients) {
      ws.send('null');
      ws.send('{broken');
      ws.send(
        JSON.stringify({ type: 'answer', commandId: 'answer', matchId: m.state.id, round: 0, choice: 0 }),
      );
    }
    await until(() => clients.every((ws) => ws.messages.some((x) => x.type === 'ack' && x.accepted)));
    const latency = Date.now() - began;
    t.diagnostic(`30 simultaneous answer acknowledgements: ${latency} ms`);
    fs.promises.writeFile = originalWrite;
    t.diagnostic(`Durable writes for the classroom answer burst: ${commandWrites}`);
    assert.ok(commandWrites <= 3, 'simultaneous answers share durable writes');
    assert.ok(latency < 1000, 'slow storage should not create a per-learner save backlog');
    assert.equal(m.active().filter((p) => p.answers.length === 1).length, 30);
    const stored = JSON.parse(
      fs.readFileSync(path.join(temp, 'colonyquest-multiplayer', `classroom.${m.state.id}.json`)),
    );
    assert.equal(stored.players.filter((p) => p.answers.length === 1).length, 30);
    const oldClosed = once(clients[0], 'close'),
      replacement = await f.join('S0');
    assert.equal((await oldClosed)[0], 4002);
    await until(() => replacement.states.length);
    assert.equal(replacement.states.at(-1).me.choice, 0);
    await f.live.mutate(f.game.id, (m) => m.pause());
    await until(() => replacement.states.at(-1).phase === 'paused');
    await f.live.mutate(f.game.id, (m) => m.resume());
    const closed = once(clients[1], 'close');
    f.removed.add('S1');
    f.live.removeStudent(f.game.id, 'S1');
    assert.equal((await closed)[0], 4003);
    await until(() => m.player(clients[1].states.at(-1).me.id).removed);
    const premature = await fetch(f.api + '/report', { headers: { 'x-teacher': 'someone-else' } });
    assert.equal(premature.status, 403);
    await f.live.mutate(f.game.id, (m) => m.end());
    await f.live.finalize(f.game.id, m);
    assert.equal(f.writes.length, 30);
    assert.ok(f.writes.every((w) => w.score === 1 && w.total === 2 && w.answers[1] === -1));
    const report = await (await fetch(f.api + '/report?match=' + m.state.id)).json();
    assert.equal(report.learners.length, 30);
    assert.equal(report.questions[0].correct, 30);
    const next = await f.live.openMatch(f.game, { rosterIds: ['classA'] });
    assert.notEqual(next.state.id, m.state.id);
    const oldReport = await (await fetch(f.api + '/report?match=' + m.state.id)).json();
    assert.equal(oldReport.learners.length, 30);
    const stale = await f.join(
      'S2',
      jwt.sign(
        {
          type: 'colonyquest-live',
          gameId: f.game.id,
          key: f.game.id,
          matchId: m.state.id,
          studentId: 'S2',
          name: 'S2',
          rosterId: 'classA',
          preview: false,
        },
        secret,
      ),
    );
    assert.equal((await once(stale, 'close'))[0], 4003);
  },
);
test('class restrictions, isolated computer preview, non-owner and stale credentials', async (t) => {
  const f = await fixture(t, 'permissions');
  f.game.rosterIds = ['classA', 'classB'];
  const m = await f.live.openMatch(f.game, { rosterIds: ['classA'] });
  const other = await fetch(f.api + '/ticket', {
    method: 'POST',
    headers: { 'x-student': 'Other', 'x-roster': 'classB' },
  });
  assert.equal(other.status, 403);
  const forged = await fetch(f.api + '/ticket', {
    method: 'POST',
    headers: { 'x-student': 'Other', 'x-roster': 'classA' },
  });
  assert.equal(forged.status, 403);
  const denied = await fetch(f.api + '/start', { method: 'POST', headers: { 'x-teacher': 'intruder' } });
  assert.equal(denied.status, 403);
  const preview = await (
    await fetch(f.api + '/ticket', { method: 'POST', headers: { 'x-teacher': 'teacher' } })
  ).json();
  const claims = jwt.verify(preview.token, secret);
  assert.notEqual(claims.key, f.game.id);
  const ws = await f.join('teacher', preview.token);
  await until(() => ws.states.length);
  assert.equal(ws.states.at(-1).players.length, 11);
  assert.equal(ws.states.at(-1).preview, true);
  assert.equal(m.state.phase, 'lobby');
  assert.equal(m.state.players.length, 0);
  const previewMatch = f.live.getMatch(claims.key, f.game.id);
  assert.equal(previewMatch.state.players.filter(p => p.npc).length, 10);
  assert.equal(previewMatch.state.pacing, 'individual');
  await f.live.mutate(claims.key, (m) => m.end());
  await f.live.finalize(claims.key, previewMatch);
  assert.equal(f.writes.length, 0);
});
test('server recovery pauses persisted running rounds with answer state intact', async (t) => {
  const f = await fixture(t, 'recovery');
  const m = await f.live.openMatch(f.game, { rosterIds: ['classA'] });
  const ws = await f.join();
  await until(() => ws.states.length);
  await f.live.mutate(f.game.id, (m) => {
    m.state.storyVersion = 0;
    m.start();
  });
  await until(() => m.state.phase === 'answer');
  await f.live.mutate(f.game.id, (m) => {
    m.answer(m.active()[0].id, 0, 0);
  });
  const app = express(),
    restored = createColonyQuestMultiplayer({
      app,
      games: f.games,
      roster: {},
      requireAuth: () => {},
      requireGameAccess: () => {},
      jwtSecret: secret,
    });
  const recovered = restored.getMatch(f.game.id);
  assert.equal(recovered.state.phase, 'paused');
  assert.equal(recovered.active()[0].answers[0].choice, 0);
  assert.equal(recovered.active()[0].connected, false);
  f.removed.add('S0');
  restored.removeStudent(f.game.id, 'S0');
  await until(() => recovered.state.players[0].removed);
  assert.equal(recovered.state.players[0].answers[0].choice, 0);
});
test('raid command runs once over the socket, add-back restores access and result failures retry', async (t) => {
  const f = await fixture(t, 'raid-room'),
    m = await f.live.openMatch(f.game, { rosterIds: ['classA'] });
  const a = await f.join('S0'),
    b = await f.join('S1');
  await until(() => a.states.length && b.states.length);
  await f.live.mutate(f.game.id, (m) => {
    m.state.storyVersion = 0;
    m.start();
  });
  await until(() => m.state.phase === 'answer');
  await f.live.mutate(f.game.id, (m) => {
    m.active()[0].colony.soldiers = 3;
    m.active()[1].colony.food = 12;
    for (const p of m.active()) m.answer(p.id, 0, 0);
    m.settleAnswers();
    m.setPhase('upgrade', 12, Date.now());
  });
  const raid = {
    type: 'upgrade',
    commandId: 'raid',
    matchId: m.state.id,
    round: 0,
    key: 'raid',
    target: m.active()[1].id,
  };
  a.send(JSON.stringify(raid));
  a.send(JSON.stringify(raid));
  await until(() => a.messages.some((x) => x.type === 'ack' && x.commandId === 'raid' && x.accepted));
  assert.equal(m.state.events.filter((e) => e.kind === 'raid').length, 1);
  assert.equal(m.active()[1].colony.food, 7);
  f.removed.add('S1');
  const closed = once(b, 'close');
  f.live.removeStudent(f.game.id, 'S1');
  await closed;
  await until(() => m.state.players[1].removed);
  f.removed.delete('S1');
  const back = await f.join('S1');
  await until(() => back.states.length);
  assert.equal(m.state.players[1].removed, false);
  assert.equal(m.state.players[1].answers.length, 1);
  const original = f.games.recordResult;
  let attempts = 0;
  f.games.recordResult = (...args) => {
    if (++attempts === 1) throw Error('temporary storage failure');
    return original(...args);
  };
  await f.live.mutate(f.game.id, (m) => m.end());
  await assert.rejects(f.live.finalize(f.game.id, m), /temporary/);
  assert.equal(m.state.resultsSavedAt, undefined);
  await f.live.finalize(f.game.id, m);
  assert.equal(f.writes.length, 2);
  assert.ok(m.state.resultsSavedAt);
});

test('batched choices reject failed saves and can retry without losing other learners', async t => {
  const f = await fixture(t, 'batch-failure');
  const m = await f.live.openMatch(f.game, {rosterIds:['classA']});
  const clients = await Promise.all([f.join('S0'), f.join('S1'), f.join('S2')]);
  await until(()=>clients.every(ws=>ws.states.length));
  await f.live.mutate(f.game.id, match=>{match.state.storyVersion=0;match.start();});
  const original = fs.promises.writeFile;
  fs.promises.writeFile = async (name,...args)=>{
    if(String(name).includes(`batch-failure.${m.state.id}.json.`))throw Error('Simulated disk failure');
    return original.call(fs.promises,name,...args);
  };
  t.after(()=>{fs.promises.writeFile=original;});
  const choose=(ws,commandId,choice)=>ws.send(JSON.stringify({type:'answer',commandId,matchId:m.state.id,round:0,choice}));
  clients.forEach((ws,i)=>choose(ws,'failed',i===2?99:0));
  await until(()=>clients.every(ws=>ws.messages.some(msg=>msg.type==='ack'&&msg.commandId==='failed')));
  assert.ok(clients.every(ws=>ws.messages.find(msg=>msg.type==='ack'&&msg.commandId==='failed').accepted===false));
  assert.ok(m.active().every(p=>p.answers.length===0));
  fs.promises.writeFile=original;
  clients.forEach(ws=>choose(ws,'retry',0));
  await until(()=>clients.every(ws=>ws.messages.some(msg=>msg.type==='ack'&&msg.commandId==='retry'&&msg.accepted)));
  assert.ok(m.active().every(p=>p.answers.length===1));
  const stored=JSON.parse(fs.readFileSync(path.join(temp,'colonyquest-multiplayer',`batch-failure.${m.state.id}.json`)));
  assert.ok(stored.players.every(p=>p.answers.length===1));
});

test('individual socket flow advances one learner, persists feedback and reconnects at their own question', async t => {
 const f=await fixture(t,'individual-sockets',{individual:true});
 const m=await f.live.openMatch(f.game,{rosterIds:['classA']});
 assert.equal(m.state.pacing,'individual');
 const a=await f.join('S0'),b=await f.join('S1');
 await until(()=>a.states.length&&b.states.length);
 await f.live.mutate(f.game.id,m=>{m.state.storyVersion=0;m.start();});
 const send=(ws,body)=>ws.send(JSON.stringify({matchId:m.state.id,round:0,...body}));
 send(a,{type:'answer',choice:0,commandId:'a-answer'});
 await until(()=>a.states.at(-1)?.phase==='upgrade');
 assert.equal(m.player(b.states.at(-1).me.id).phase,'answer');
 assert.equal(b.states.at(-1).question?.correctIndex,undefined);
 send(a,{type:'upgrade',key:'food',commandId:'a-upgrade'});
 await until(()=>a.states.at(-1)?.phase==='reveal');
 await until(()=>a.states.at(-1)?.round===1,5000);
 assert.equal(b.states.at(-1).round,0);
 const replacement=await f.join('S0');await until(()=>replacement.states.length);
 assert.equal(replacement.states.at(-1).round,1);assert.equal(replacement.states.at(-1).phase,'answer');
 const saved=JSON.parse(fs.readFileSync(path.join(temp,'colonyquest-multiplayer',`individual-sockets.${m.state.id}.json`)));
 assert.equal(saved.players.find(p=>p.studentId==='S0').round,1);
 assert.equal(saved.players.find(p=>p.studentId==='S1').answers.length,0);
});

test('individual classroom burst persists feedback and continues into practice without changing marks', async t => {
  const f = await fixture(t, 'individual-classroom', {individual:true});
  const m = await f.live.openMatch(f.game, {rosterIds:['classA']});
  const clients = await Promise.all(Array.from({length:30}, (_,i)=>f.join('S'+i)));
  await until(()=>clients.every(ws=>ws.states.length));
  await f.live.mutate(f.game.id, match=>{match.state.storyVersion=0;match.start();});
  const target=m.active()[1].id;
  clients[0].send(JSON.stringify({type:'watch',matchId:m.state.id,target,commandId:'early-watch'}));
  await until(()=>clients[0].messages.some(msg=>msg.commandId==='early-watch'));
  assert.equal(clients[0].messages.find(msg=>msg.commandId==='early-watch').accepted,false);
  for(const ws of clients)ws.send(JSON.stringify({type:'answer',matchId:m.state.id,round:0,choice:0,commandId:'answer'}));
  await until(()=>clients.every(ws=>ws.messages.some(msg=>msg.commandId==='answer'&&msg.accepted)));
  assert.ok(clients.every(ws=>ws.states.at(-1).phase==='upgrade'));
  const stored=JSON.parse(fs.readFileSync(path.join(temp,'colonyquest-multiplayer',`individual-classroom.${m.state.id}.json`)));
  assert.equal(stored.players.length,30);
  assert.ok(stored.players.every(p=>p.answers.length===1 && p.phase==='upgrade'));
  const spectator=m.player(clients[0].states.at(-1).me.id);
  await f.live.mutate(f.game.id, match=>{
    const now=Date.now();
    match.upgrade(spectator.id,0,'food',null,now);
    match.finishPersonalQuestion(spectator,now);
    match.answer(spectator.id,1,0,now);
    match.upgrade(spectator.id,1,'food',null,now);
    match.finishPersonalQuestion(spectator,now);
  });
  await until(()=>clients[0].states.at(-1)?.freeBuild===true);
  const view=clients[0].states.at(-1);
  assert.equal(view.phase,'upgrade');assert.equal(view.freeBuild,true);
  assert.equal(view.question.correctIndex,undefined);
  clients[0].send(JSON.stringify({type:'upgrade',matchId:m.state.id,round:2,key:'food',commandId:'practice-answer'}));
  await until(()=>clients[0].messages.some(msg=>msg.commandId==='practice-answer'&&msg.accepted));
  const persisted=JSON.parse(fs.readFileSync(path.join(temp,'colonyquest-multiplayer',`individual-classroom.${m.state.id}.json`)));
  assert.equal(persisted.players.find(p=>p.id===spectator.id).answers.length,2);
  assert.equal(m.report().learners.find(p=>p.studentId===spectator.studentId).correct,2);
  clients[0].send(JSON.stringify({type:'watch',matchId:m.state.id,target,commandId:'practice-watch'}));
  await until(()=>clients[0].messages.some(msg=>msg.commandId==='practice-watch'));
  assert.equal(clients[0].messages.find(msg=>msg.commandId==='practice-watch').accepted,false);
});
test('only owning teacher can pause a learner in the current match',async t=>{
 const f=await fixture(t,'teacher-pause',{individual:true});const m=await f.live.openMatch(f.game,{rosterIds:['classA'],storyEnabled:false});
 const p=m.join({studentId:'S0',name:'Learner 0'},Date.now());m.start();m.state.phase='answer';m.startIndividual(Date.now());
 const post=(body,teacher='teacher')=>fetch(f.api+'/player-pause',{method:'POST',headers:{'content-type':'application/json','x-teacher':teacher},body:JSON.stringify(body)});
 const body={playerId:p.id,paused:true,matchId:m.state.id};
 assert.equal((await post(body,'other')).status,403);
 assert.equal((await post({...body,matchId:'stale'})).status,409);
 assert.equal((await post(body)).status,200);
 assert.equal(f.live.getMatch(f.game.id).player(p.id).teacherPaused,true);
 assert.equal((await post({...body,paused:false})).status,200);
 assert.equal(f.live.getMatch(f.game.id).player(p.id).teacherPaused,false);
});

test('learner solo rooms isolate one NPC, resume, and save only learner accuracy', async t => {
 const f=await fixture(t,'solo-private',{individual:true});
 const ticket=async student=>fetch(f.api+'/ticket',{method:'POST',headers:{'Content-Type':'application/json','x-student':student},body:JSON.stringify({solo:true})});
 assert.equal((await ticket('Other')).status,403);
 const a=await(await ticket('S0')).json(),b=await(await ticket('S1')).json();
 const ca=jwt.verify(a.token,secret),cb=jwt.verify(b.token,secret);
 assert.notEqual(ca.key,cb.key);assert.equal(f.live.getMatch(f.game.id),null);
 const ws=await f.join('S0',a.token);await until(()=>ws.states.length);
 const m=f.live.getMatch(ca.key,f.game.id);
 assert.equal(m.state.players.length,2);assert.equal(m.state.players.filter(p=>p.npc).length,1);
 assert.equal(m.state.players.find(p=>p.npc).name,'Computer colony');
 assert.equal(ws.states.at(-1).solo,true);assert.equal(m.state.preview,false);
 assert.equal(m.state.pacing,'individual');
 const thief=await f.join('S1',jwt.sign({...ca,studentId:'S1'},secret));
 await until(()=>thief.readyState===WebSocket.CLOSED);assert.equal(m.state.players.length,2);
 await f.live.mutate(ca.key,m=>{m.state.storyVersion=0;m.startIndividual(Date.now());const p=m.state.players.find(p=>!p.npc);m.answer(p.id,0,0);m.pause();});
 const again=await(await ticket('S0')).json();assert.equal(jwt.verify(again.token,secret).matchId,m.state.id);
 const resumed=await f.join('S0',again.token);await until(()=>resumed.states.length);
 assert.notEqual(m.state.phase,'paused');assert.equal(m.state.players.length,2);
 await f.live.mutate(ca.key,m=>m.end());await f.live.finalize(ca.key,m);
 assert.equal(f.writes.length,1);assert.equal(f.writes[0].studentId,'S0');
 assert.equal(f.writes[0].score,1);assert.equal(f.writes[0].total,2);
 assert.equal(f.writes[0].gameType,'colonyquest-solo');
 assert.equal(f.live.getMatch(cb.key,f.game.id).state.players.length,0);
});
test('paired duels open through teacher HTTP, use authoritative roster genders and synchronise raids over real sockets',{timeout:20000},async t=>{const f=await fixture(t,'paired-network',{individual:true});f.records.classA.students[0].gender='Male';f.records.classA.students[1].gender='Female';let response=await fetch(f.api+'/open',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({rosterIds:['classA'],duels:true,duelMinutes:3,teamMode:'gender'})});assert.equal(response.status,200);const sockets=await Promise.all([f.join('S0'),f.join('S1')]);await until(()=>sockets.every(s=>s.states.length));const m=f.live.getMatch(f.game.id);await f.live.mutate(f.game.id,m=>{m.state.storyVersion=0;m.start(Date.now()-5001);m.tick(Date.now());const [a,b]=m.active();a.colony.soldiers=3;b.colony.food=30;});const [a,b]=m.active();assert.equal(a.duelTeam,'Boys');assert.equal(b.duelTeam,'Girls');function send(ws,type,extra){const commandId=require('node:crypto').randomUUID();ws.send(JSON.stringify({type,matchId:m.state.id,round:0,commandId,...extra}));return commandId;}let id=send(sockets[0],'answer',{choice:0});await until(()=>sockets[0].messages.some(msg=>msg.type==='ack'&&msg.commandId===id));id=send(sockets[0],'upgrade',{key:'raid',target:b.id});await until(()=>m.state.duels.pairs[0].queue);assert.equal(b.phase,'answer');assert.equal(m.state.events.filter(e=>e.kind==='raid').length,0);send(sockets[1],'answer',{choice:0});await until(()=>b.phase==='upgrade');send(sockets[1],'upgrade',{key:'food'});await until(()=>m.state.duels.pairs[0].raid);await until(()=>sockets.every(ws=>ws.states.at(-1)?.duel?.raid));const views=sockets.map(ws=>ws.states.at(-1));assert.equal(views[0].duel.raid.startedAt,views[1].duel.raid.startedAt);assert.equal(views[0].duel.raid.event.id,views[1].duel.raid.event.id);assert.equal(views[0].duel.rival.answers,undefined);assert.equal(views[1].question,null);response=await fetch(f.api+'/end',{method:'POST'});assert.equal(response.status,200);const report=await(await fetch(f.api+'/report')).json();assert.equal(report.duels.history.length,1);assert.ok(report.learners.every(p=>p.correct===1));await until(()=>f.writes.length===2);assert.ok(f.writes.every(w=>w.score===1));});

test('opening story skip is teacher-controlled and broadcasts fresh question clocks',async t=>{
 const f=await fixture(t,'skip-intro',{individual:true});await f.live.openMatch(f.game,{rosterIds:['classA']});
 const ws=await f.join();await until(()=>ws.states.length);
 let r=await fetch(f.api+'/start',{method:'POST'});assert.equal(r.status,200);
 const m=f.live.getMatch(f.game.id);assert.equal(m.state.story.key,'intro');
 ws.send(JSON.stringify({type:'skipStory',matchId:m.state.id,commandId:'deny-skip'}));
 await until(()=>ws.messages.some(x=>x.commandId==='deny-skip'));assert.equal(ws.messages.find(x=>x.commandId==='deny-skip').accepted,false);assert.equal(m.state.phase,'story');
 r=await fetch(f.api+'/skipStory',{method:'POST',headers:{'x-teacher':'other'}});assert.equal(r.status,403);
 r=await fetch(f.api+'/skipStory',{method:'POST'});assert.equal(r.status,200);
 await until(()=>ws.states.at(-1)?.phase==='answer');assert.equal(m.state.story,null);assert.equal(m.active()[0].answers.length,0);assert.ok(m.active()[0].deadline>Date.now()+20000);
 r=await fetch(f.api+'/skipStory',{method:'POST'});assert.equal(r.status,409);
});

test('thirty paired-duel learners can answer together with durable acknowledgements',{timeout:20000},async t=>{
 const f=await fixture(t,'duel-classroom-burst',{individual:true});const m=await f.live.openMatch(f.game,{rosterIds:['classA'],duels:true});
 const sockets=await Promise.all(Array.from({length:30},(_,i)=>f.join('S'+i)));await until(()=>sockets.every(ws=>ws.states.length));
 await f.live.mutate(f.game.id,match=>{match.state.storyVersion=0;match.start(Date.now()-5001);match.tick(Date.now());});
 const start=Date.now();sockets.forEach((ws,i)=>ws.send(JSON.stringify({type:'answer',matchId:m.state.id,round:0,choice:0,commandId:'duel-burst-'+i})));
 await until(()=>sockets.every((ws,i)=>ws.messages.some(msg=>msg.type==='ack'&&msg.commandId==='duel-burst-'+i&&msg.accepted)));
 t.diagnostic('30 paired-duel answer acknowledgements: '+(Date.now()-start)+' ms');
 assert.equal(m.state.duels.pairs.length,15);assert.ok(m.active().every(p=>p.answers.length===1&&p.answers[0].correct));
 const saved=JSON.parse(fs.readFileSync(path.join(temp,'colonyquest-multiplayer',f.game.id+'.'+m.state.id+'.json'),'utf8'));assert.ok(saved.players.every(p=>p.answers.length===1));
});

test("a duel learner can request the current question without restarting the room", async t => {
  const f = await fixture(t, "duel-state-refresh", {individual:true});
  const m = await f.live.openMatch(f.game, {rosterIds:["classA"], duels:true});
  const [learner, rival] = await Promise.all([f.join("S0"), f.join("S1")]);
  await until(() => learner.states.length && rival.states.length);
  await f.live.mutate(f.game.id, match => {
    match.state.storyVersion = 0;
    match.start(Date.now() - 5001);
    match.tick(Date.now());
  });
  await until(() => learner.states.at(-1)?.phase === "answer");
  const previous = learner.states.at(-1);
  learner.send(JSON.stringify({type:"syncState", matchId:m.state.id}));
  await until(() => learner.states.at(-1) !== previous, 800);
  const current = learner.states.at(-1);
  assert.equal(current.me.id, previous.me.id);
  assert.equal(current.deadline, previous.deadline);
  assert.deepEqual(current.question, previous.question);
});

for (const duels of [false, true]) test('mixed clients and selected work with duels=' + duels, async t => {
  const f = await fixture(t, 'mixed-' + duels, {individual:true});
  const m = await f.live.openMatch(f.game, {rosterIds:['classA'],duels});
  const modern = await f.join('S0', null, 1), old = await f.join('S1');
  await until(() => modern.states.length && old.states.length);
  const matchId = m.state.id, player = modern.states.at(-1).me.id;
  modern.send(JSON.stringify({type:'device',matchId,status:'ready'}));
  await f.live.mutate(f.game.id, match => {
    match.state.storyVersion = 0;
    match.start(Date.now() - (duels ? 5001 : 0));
    match.tick(Date.now());
  });
  await until(() => modern.states.at(-1).phase === 'answer' && old.states.at(-1).phase === 'answer');
  modern.send(JSON.stringify({type:'answer',matchId,choice:0,round:0,commandId:'one'}));
  await until(() => modern.messages.some(msg => msg.type === 'ack' && msg.accepted));
  assert.equal(modern.states.at(-1).phase, 'upgrade');
  assert.ok(modern.messages.some(msg => msg.type === 'patch'));
  assert.ok(!old.messages.some(msg => msg.type === 'patch'));
  const dashboard = async watch => (await (await fetch(f.api,{headers:{'X-Colony-Watch':watch}})).json()).match;
  const summary = await dashboard('-');
  assert.equal(summary.players.find(p => p.id === player).device, 'ready');
  assert.deepEqual(summary.studentWork, []);
  const selected = await dashboard(player);
  assert.equal(selected.studentWork.length, 1);
  assert.equal(selected.studentWork[0].answers[0].choice, 0);
  assert.equal(old.states.at(-1).studentWork, undefined);
  assert.equal(old.states.at(-1).question.correctIndex, undefined);
  assert.ok(!old.states.at(-1).players.some(p => p.device));
  const full = modern.messages.filter(m => m.type === 'state').length;
  modern.send(JSON.stringify({type:'syncState',matchId}));
  await until(() => modern.messages.filter(m => m.type === 'state').length > full);
  assert.equal(modern.states.at(-1).me.choice, 0);
  modern.terminate();
  await until(() => !m.player(player).connected);
  const back = await f.join('S0', null, 1);
  await until(() => back.states.length);
  assert.equal(back.messages[0].type,'state');
  assert.equal(back.states[0].me.choice,0);
  assert.equal(m.player(player).answers.length,1);
});
