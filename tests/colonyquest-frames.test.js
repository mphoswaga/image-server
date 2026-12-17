const test = require('node:test');
const assert = require('node:assert/strict');
const { transmit, receive } = require('../public/colonyquest-frames');
const { ColonyMatch } = require('../colonyquest-multiplayer');
const copy = x => JSON.parse(JSON.stringify(x));
test('rank changes, removed fields, dropped frames and backpressure', () => {
  const ws = {colonyFrames:true};
  let client, packet;
  const send = (_, msg) => {packet = copy(msg);return true;};
  const view = {id:'a', me:{id:'self'}, players:[{id:1},{id:2}], text:'x'.repeat(500), opt:true};
  const step = now => {
    transmit(ws,view,send,false,now);
    client = receive(client,packet);
    assert.deepEqual(client.state,copy(view));
  };
  step(0);
  const original = client.state;
  delete view.opt;
  view.players.reverse();
  view.players[0].count = 2;
  step(1000);
  assert.equal(packet.type,'patch');
  assert.equal(original.players[0].id,1);
  assert.equal(original.opt,true);
  assert.equal(receive(null,packet),null);
  assert.equal(receive(client,packet),null);
  assert.equal(transmit(ws,view,()=>false,false,1500),false);
  step(2000);
  assert.equal(packet.type,'state');
  for (let time=3000;time<=17000;time+=1000) step(time);
  assert.equal(packet.type,'state');
  view.id='b';step(18000);
  assert.equal(packet.type,'state');
  step(25000);
  assert.equal(packet.type,'state');
});
for (const duels of [false,true]) test('lossless classroom replay with duels=' + duels, () => {
  const questions = Array.from({length:32}, (_,i)=>({question:'Item '+i,options:['yes','no'],correctIndex:0}));
  const m = new ColonyMatch({id:'example',questions},{duels,storyEnabled:false,pacing:'individual'});
  const players = Array.from({length:30}, (_,i)=>m.join({studentId:'S'+i,name:'Player '+i}));
  const peers = players.map(()=>({colonyFrames:true}));
  let raw = 0, sent = 0, now = Date.now();
  m.start(now);
  for (let i=0;i<75;i++) {
    now+=1000;
    m.tick(now);
    if (i===24) m.pause(now);
    if (i===26) m.resume(now);
    if (m.state.phase==='answer') for (const [j,p] of players.entries()) {
      if ((i+j)%4) continue;
      if (p.phase==='answer') m.answer(p.id,p.round,j%5===0?1:0,now);
      else if (p.phase==='upgrade') m.upgrade(p.id,p.round,'food',null,now);
    }
    const summaries=m.playerSummaries(false);
    for (const [j,p] of players.entries()) {
      const view = m.snapshot(p.id,false,now,summaries);
      raw += Buffer.byteLength(JSON.stringify({type:'state',state:view}));
      transmit(peers[j],view,(peer,msg)=>{
        sent += Buffer.byteLength(JSON.stringify(msg));
        peer.client=receive(peer.client,copy(msg));
        assert.deepEqual(peer.client.state,copy(view));
        return true;
      },false,now);
    }
  }
  assert.ok(sent<raw*.6, 'expected a reduction in repeated state traffic');
});
