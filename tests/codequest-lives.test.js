const test=require('node:test'),assert=require('node:assert/strict'),E=require('../codequest-engine'),C=require('../public/codequest-core');
function create(livesEnabled=true,n=2){const s=E.create({students:Array.from({length:n},(_,i)=>({id:String(i),name:'Pirate '+i})),livesEnabled,rounds:10,staged:false,generated:false},1000);Object.values(s.players).forEach(p=>p.joined=true);return s;}
function lose(s,id){E.start(s,(s.replayEnd||1000)+1);const pair=s.pairs.find(p=>[p.a,p.b].includes(id)),other=pair.a===id?pair.b:pair.a;s.players[other].program=C.solve(E.view(s,other,false).mission);E.tick(s,s.deadline);E.tick(s,s.replayEnd);}
test('three losses eliminate once, persist across reload, block rejoining, and end a two-player competition',()=>{let s=create();for(let i=1;i<=3;i++){lose(s,'0');assert.equal(s.players['0'].livesRemaining,3-i);E.tick(s,s.replayEnd+500);assert.equal(s.players['0'].livesRemaining,3-i);s=JSON.parse(JSON.stringify(s));}assert.equal(s.phase,'ended');assert.equal(s.players['0'].eliminatedRound,3);assert.equal(E.view(s,'0',false).players.find(p=>p.id==='0').eliminated,true);assert.throws(()=>E.action(s,'0',{action:'join'},s.replayEnd+1),/all your lives/);assert.equal(s.players['1'].wins,3);});
test('draws and failed practice attempts cost no lives; off stays off',()=>{const s=create();E.start(s,2000);E.action(s,'0',{action:'test',round:s.round,program:[]},2001);E.tick(s,s.deadline);E.tick(s,s.replayEnd);assert.ok(Object.values(s.players).every(p=>p.livesRemaining===3));const off=create(false);for(let i=0;i<3;i++)lose(off,'0');assert.equal(off.phase,'results');assert.equal(off.players['0'].livesRemaining,undefined);assert.equal(E.view(off,'0',false).players[0].eliminated,false);});
test('eliminated learners cannot be selected, paired or submit code; sitting out keeps lives',()=>{const s=create(true,4);s.players['0'].livesRemaining=1;lose(s,'0');assert.equal(s.phase,'results');assert.throws(()=>E.selectPlayers(s,['0','1']),/Choose students/);E.selectPlayers(s,['1','2']);const left=s.players['3'].livesRemaining;E.start(s,s.replayEnd+1);assert.ok(s.pairs.every(p=>![p.a,p.b].includes('0')));assert.equal(s.players['3'].livesRemaining,left);assert.throws(()=>E.action(s,'0',{action:'save',round:s.round,revision:0,program:[]},s.buildAt+1),/all your lives/);});
test('lives mode validates its input and a fresh game restores three lives',()=>{assert.throws(()=>create('yes'),/three lives/);assert.equal(create().players['0'].livesRemaining,3);});

test('configurable lives and first correct submission decide the duel',()=>{
 const E=require('../codequest-engine'),C=require('../public/codequest-core');
 for(const startingLives of [3,5,10]){
  const s=E.create({students:[{id:'a'},{id:'b'}],startingLives,livesEnabled:true,preview:true,staged:false},0);
  E.start(s,0);
  const program=C.solve(E.view(s,'a',false).mission);
  E.action(s,'a',{action:'ready',round:1,revision:0,program},100);
  E.action(s,'b',{action:'ready',round:1,revision:0,program},200);
  assert.equal(s.pairs[0].winner,'a');
  assert.equal(s.players.b.livesRemaining,startingLives-1);
  assert.equal(E.view(s,'a',false).startingLives,startingLives);
 }
});

test('teacher can inspect live code and test frames without exposing them to opponents',()=>{
 const s=create();E.start(s,2000);const program=[{op:'move'}];
 E.action(s,'0',{action:'save',round:s.round,revision:0,program},2001);
 E.action(s,'0',{action:'test',round:s.round,program},2002);
 const teacher=E.view(s,null,true).players.find(p=>p.id==='0');
 assert.deepEqual(teacher.program,program);assert.ok(teacher.lastTest.result.frames.length>1);
 const rival=E.view(s,'1',false).players.find(p=>p.id==='0');
 assert.equal(rival.program,undefined);assert.equal(rival.lastTest,undefined);
});
