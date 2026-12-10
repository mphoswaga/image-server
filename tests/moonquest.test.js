const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createStore, validateGame } = require('../moonquest');
const { generateQuestions } = require('../moonquest-ai');
function fixture() {
  const regions = ['a','b','c'].map((id,i) => ({ id, label:'Region '+id, points:[[i*.3,0],[i*.3+.2,0],[i*.3+.2,.2],[i*.3,.2]] }));
  return { title:'Test mission',grade:'Grade 2',reviewed:true,diagrams:[{id:'body',asset:'00000000-0000-0000-0000-000000000000',regions}],questions:Array.from({length:5},(_,i)=>({id:'q'+i,diagramId:'body',prompt:'Question '+i,concept:'Identify a sense',accepted:['a'],explanation:'A is correct.'})),timing:{automatic:false,choose:30,discuss:20,reconsider:8} };
}
function setup(t, count=10) {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'moonquest-test-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));let now=100000;
  const store=createStore(dir,()=>now);const game=store.saveGame('teacher',fixture());const s=store.createSession('teacher',game.id,{id:'class',name:'Class',students:Array.from({length:count},(_,i)=>({id:'s'+i,name:'Student '+i}))});
  for(let i=0;i<count;i++)store.join(s.id,'s'+i);
  const cmd=(action,body={})=>store.command(s.id,'teacher',action,{seq:store.session(s.id).seq,...body});
  const answer=(i,region='a',eventId='e'+Math.random())=>{const live=store.session(s.id);return store.answer(s.id,'s'+i,{round:live.round,phase:live.phase,regionId:region,eventId});};
  return {store,game,id:s.id,dir,cmd,answer,clock:()=>now,step:ms=>{now+=ms;}};
}
test('requires reviewed, valid questions and bounded image coordinates',()=>{
  const g=fixture();assert.equal(validateGame(g).questions.length,5);
  assert.throws(()=>validateGame({...g,reviewed:false}),/Review/);
  g.diagrams[0].regions[0].points[0][0]=-1;assert.throws(()=>validateGame(g),/inside/);
});
test('first and final choices survive refresh without leaking keys or learner identities',t=>{
  const {store,id,cmd,answer}=setup(t);cmd('next');cmd('open');answer(0,'b');
  const publicView=store.snapshot(id,'board');assert.equal(publicView.question.accepted,undefined);assert.equal(publicView.stats,null);assert.equal(publicView.learners,undefined);assert.equal(publicView.queue,undefined);
  assert.equal(store.snapshot(id,'student','s0').mine.first,'b');cmd('advance');assert.throws(()=>answer(0,'a'),/closed/);
  cmd('advance');answer(0,'a');cmd('advance');const revealed=store.snapshot(id,'board');assert.deepEqual(revealed.question.accepted,['a']);assert.equal(revealed.stats.improved,1);assert.equal(revealed.stats.unanswered,9);
  const report=store.report(id,'teacher');assert.equal(report.students[0].rounds[0].initial,'Region b');assert.equal(report.students[0].rounds[0].revised,'Region a');assert.throws(()=>store.report(id,'other'),/another/);
});
test('timer rejects late answers, locks discussion, and pause preserves remaining time',t=>{
  const {store,id,cmd,answer,step}=setup(t);cmd('next');cmd('open');step(10000);cmd('pause');step(90000);assert.throws(()=>answer(0),/closed/);cmd('pause');
  assert.equal(store.snapshot(id,'student','s0').phase,'choose');step(20001);assert.throws(()=>answer(0),/closed/);assert.equal(store.snapshot(id,'board').phase,'discuss');
  step(20001);assert.equal(store.snapshot(id,'board').phase,'reconsider');step(8001);assert.equal(store.snapshot(id,'board').phase,'reveal');
});
test('duplicate submissions are idempotent even after stage closes',t=>{
  const {store,id,cmd,answer}=setup(t);cmd('next');cmd('open');answer(0,'a','same');answer(0,'a','same');cmd('advance');
  store.answer(id,'s0',{eventId:'same',round:0,phase:'choose',regionId:'a'});
  assert.equal(store.session(id).rounds[0].events.length,1);
});
test('strict greater-than 70 percent trigger and unanswered denominator',t=>{
  const a=setup(t);a.cmd('next');a.cmd('open');for(let i=0;i<10;i++)a.answer(i,i<7?'b':'a');a.cmd('advance');a.cmd('advance');assert.equal(a.store.session(a.id).queue.length,0);
  const b=setup(t);b.cmd('next');b.cmd('open');for(let i=0;i<4;i++)b.answer(i,'b');b.cmd('advance');b.cmd('advance');b.cmd('advance');
  const queue=b.store.session(b.id).queue;assert.equal(queue.length,1);assert.equal(queue[0].lowParticipation,true);assert.equal(b.store.stats(b.store.session(b.id)).unanswered,6);
});
test('delayed challenge preserves answer key and waits two other rounds',t=>{
  const {store,id,cmd,answer}=setup(t);cmd('next');cmd('open');for(let i=0;i<10;i++)answer(i,'b');cmd('advance');cmd('advance');
  const q=store.session(id).queue[0];store.review(id,'teacher',q.id,{prompt:'A different situation',explanation:'A remains correct',accepted:['b']});
  assert.throws(()=>cmd('challenge',{queueId:q.id}),/two other/);
  for(let i=0;i<2;i++){cmd('next');cmd('open');cmd('advance');cmd('advance');cmd('advance');}
  cmd('challenge',{queueId:q.id});const s=store.session(id);assert.equal(s.rounds[3].question.parentId,'q0');assert.deepEqual(s.rounds[3].question.accepted,['a']);assert.equal(s.queue[0].status,'asked');
});
test('server restart restores paused with acknowledged answers and immutable game snapshot',t=>{
  const {store,game,id,dir,cmd,answer,clock}=setup(t);cmd('next');cmd('open');answer(0,'b');store.saveGame('teacher',{...game,title:'Changed later'});
  const restarted=createStore(dir,clock);const state=restarted.snapshot(id,'student','s0');assert.equal(state.paused,true);assert.equal(state.recovered,true);assert.equal(state.mine.first,'b');assert.equal(state.title,'Test mission');
  assert.throws(()=>restarted.saveGame('other',{...game,title:'Stolen'}),/another/);
});
test('late learner joins next round, not current response count',t=>{
  const {store,id,cmd}=setup(t);let s=store.session(id);s.students.push({id:'late',name:'Late learner'});store.saveSession(s);cmd('next');store.join(id,'late');
  assert.equal(store.snapshot(id,'student','late').canAnswer,false);cmd('open');cmd('advance');cmd('advance');cmd('advance');cmd('next');assert.equal(store.snapshot(id,'student','late').canAnswer,true);
});
test('AI validates fixed answer key and sends only anonymous evidence',async()=>{
  const g=fixture();let sent;
  const ai={chat:{completions:{create:async args=>{sent=args;return {choices:[{message:{content:JSON.stringify({questions:[{...g.questions[0],prompt:'New context'}]})}}]};}}}};
  const q=await generateQuestions({...g,original:g.questions[0],evidence:{correct:2,wrong:8}},ai);assert.equal(q[0].prompt,'New context');assert.ok(sent.messages.at(-1).content.includes('"wrong":8'));
  const bad={chat:{completions:{create:async()=>({choices:[{message:{content:JSON.stringify({questions:[{...g.questions[0],accepted:['b']}]})}}]})}}};
  await assert.rejects(generateQuestions({...g,original:g.questions[0]},bad),/changed the answer key/);
});
test('QR test entry claims independent practice seats, resumes and never joins a live class',t=>{
  const {store,game,id}=setup(t);
  const testRoom=store.createSession('teacher',game.id,null,true);
  const key='00000000-0000-0000-0000-000000000001';
  assert.throws(()=>store.joinPractice(id,key),/not an active/);
  const a=store.joinPractice(testRoom.id,key);
  assert.deepEqual(store.joinPractice(testRoom.id,key),a);
  const b=store.joinPractice(testRoom.id,'00000000-0000-0000-0000-000000000002');
  assert.notEqual(a.studentId,b.studentId);
  assert.equal(store.session(testRoom.id).rosterId,null);
  for(let i=3;i<=6;i++)store.joinPractice(testRoom.id,'00000000-0000-0000-0000-00000000000'+i);
  assert.throws(()=>store.joinPractice(testRoom.id,'00000000-0000-0000-0000-000000000007'),/six practice/);
  store.command(testRoom.id,'teacher','end',{seq:store.session(testRoom.id).seq});
  assert.throws(()=>store.joinPractice(testRoom.id,key),/not an active/);
});
function automatic(t,count=2) {
  const f=setup(t,count);let s=f.store.session(f.id);
  s.game.timing={automatic:true,choose:12,discuss:15,reconsider:5,reveal:10};f.store.saveSession(s);return f;
}
test('automatic round opens immediately, keeps discussion time and finishes without teacher clicks',t=>{
  const f=automatic(t);f.cmd('next');assert.equal(f.store.snapshot(f.id,'board').phase,'choose');
  f.answer(0);assert.throws(()=>f.answer(0,'b'),/first choice/);f.answer(1);
  assert.equal(f.store.snapshot(f.id,'board').phase,'discuss');
  assert.throws(()=>f.answer(0),/closed/);f.step(14999);assert.equal(f.store.snapshot(f.id,'board').phase,'discuss');
  f.step(1);assert.equal(f.store.snapshot(f.id,'board').phase,'reconsider');
  f.answer(0);f.answer(1);assert.equal(f.store.snapshot(f.id,'board').phase,'reconsider');
  f.step(5000);assert.equal(f.store.snapshot(f.id,'board').phase,'reveal');
  f.step(10000);assert.equal(f.store.snapshot(f.id,'board').round,1);
  for(let round=1;round<5;round++){
    f.answer(0);f.answer(1);f.step(15000);f.store.snapshot(f.id,'board');f.step(5000);f.store.snapshot(f.id,'board');f.step(10000);f.store.snapshot(f.id,'board');
  }
  assert.equal(f.store.snapshot(f.id,'board').phase,'ended');assert.equal(f.store.report(f.id,'teacher').rounds.length,5);
});
test('automatic teaching pause retains evidence and resumes reveal before next question',t=>{
  const f=automatic(t);f.cmd('next');f.answer(0,'b');f.answer(1,'b');f.step(15000);f.store.snapshot(f.id,'board');f.step(5000);
  const v=f.store.snapshot(f.id,'teacher');assert.equal(v.teachingPause,'misconception');assert.equal(v.paused,true);assert.equal(v.stats.wrong,2);
  f.step(60000);assert.equal(f.store.snapshot(f.id,'board').phase,'reveal');f.cmd('pause');f.step(9999);assert.equal(f.store.snapshot(f.id,'board').phase,'reveal');f.step(1);assert.equal(f.store.snapshot(f.id,'board').round,1);
});
test('live dashboard distribution is teacher-only until reveal and missing responses trigger support',t=>{
  const f=automatic(t);f.cmd('next');f.answer(0,'b');
  assert.equal(f.store.snapshot(f.id,'teacher').liveStats.distribution.b,1);
  for(const role of ['board','student']){const v=f.store.snapshot(f.id,role,'s0');assert.equal(v.liveStats,undefined);assert.equal(v.stats,null);assert.equal(v.learners,undefined);}
  f.step(12000);f.store.snapshot(f.id,'board');f.step(15000);f.store.snapshot(f.id,'board');f.answer(0,'a');f.step(5000);
  const v=f.store.snapshot(f.id,'board');assert.equal(v.teachingPause,'participation');assert.equal(v.stats.unanswered,1);assert.equal(v.stats.improved,1);
});
test('automatic rounds insert only reviewed follow-ups after two intervening rounds',t=>{
  const f=automatic(t);f.cmd('next');f.answer(0,'b');f.answer(1,'b');f.step(15000);f.store.snapshot(f.id,'board');f.step(5000);f.store.snapshot(f.id,'board');
  const q=f.store.session(f.id).queue[0];f.store.review(f.id,'teacher',q.id,{prompt:'Reviewed new context',explanation:'Reason'});f.cmd('pause');f.step(10000);f.store.snapshot(f.id,'board');
  for(let i=0;i<2;i++){f.answer(0);f.answer(1);f.step(15000);f.store.snapshot(f.id,'board');f.step(5000);f.store.snapshot(f.id,'board');f.step(10000);f.store.snapshot(f.id,'board');}
  assert.equal(f.store.snapshot(f.id,'board').question.prompt,'Reviewed new context');assert.equal(f.store.session(f.id).queue[0].status,'asked');
});
test('new sessions upgrade older saved games to bounded automatic timing, explicit manual is preserved',t=>{
  const f=setup(t);const game={...f.game,timing:{choose:30,discuss:20,reconsider:8}};f.store.saveGame('teacher',game);
  const s=f.store.createSession('teacher',game.id,null,true);assert.deepEqual(s.game.timing,{automatic:true,choose:25,discuss:20,reconsider:8,flow:'single',reveal:8});
  const saved=f.store.read('game',game.id);f.store.saveGame('teacher',{...saved,timing:{automatic:false,choose:30,discuss:20,reconsider:8}});
  assert.equal(f.store.createSession('teacher',game.id,null,true).game.timing.automatic,false);
});
test('automatic restart and pause preserve stage time and saved first choices',t=>{
  const f=automatic(t);f.cmd('next');f.answer(0,'b');f.step(3000);f.cmd('pause');f.step(60000);f.cmd('pause');
  assert.equal(f.store.snapshot(f.id,'board').deadline-f.clock(),9000);
  const restart=createStore(f.dir,f.clock);const v=restart.snapshot(f.id,'student','s0');assert.equal(v.paused,true);assert.equal(v.mine.first,'b');
  restart.command(f.id,'teacher','pause',{seq:v.seq});assert.equal(restart.snapshot(f.id,'board').deadline-f.clock(),9000);
});
test('automatic rooms with nobody included pause instead of looping or losing results',t=>{
  const f=automatic(t);f.cmd('next');f.answer(0);f.answer(1);f.step(15000);f.store.snapshot(f.id,'board');f.step(5000);f.store.snapshot(f.id,'board');
  f.cmd('absent',{studentId:'s0',absent:true});f.cmd('absent',{studentId:'s1',absent:true});f.step(10000);
  assert.equal(f.store.snapshot(f.id,'teacher').teachingPause,'attendance');
  assert.equal(f.store.report(f.id,'teacher').rounds[0].stats.correct,2);
  f.cmd('absent',{studentId:'s0',absent:false});f.cmd('pause');f.step(10000);assert.equal(f.store.snapshot(f.id,'board').expected,1);
});
test('automatic QR rehearsal counts actual devices rather than unclaimed simulation seats',t=>{
  const f=setup(t);const g=f.store.saveGame('teacher',{...f.game,timing:{automatic:true}});const room=f.store.createSession('teacher',g.id,null,true);
  for(const st of room.students)f.store.join(room.id,st.id);
  const first=f.store.joinPractice(room.id,'00000000-0000-0000-0000-000000000001');
  const second=f.store.joinPractice(room.id,'00000000-0000-0000-0000-000000000002');
  const s=f.store.session(room.id);assert.equal(Object.keys(s.members).length,2);
  f.store.command(room.id,'teacher','next',{seq:s.seq});
  for(const id of [first.studentId,second.studentId])f.store.answer(room.id,id,{round:0,phase:'choose',regionId:'a',eventId:id});
  assert.equal(f.store.snapshot(room.id,'board').phase,'choose');assert.equal(f.store.snapshot(room.id,'board').expected,2);
});
test('starting automatic play before anyone joins does not trap the lobby in pause',t=>{
  const f=setup(t);const g=f.store.saveGame('teacher',{...f.game,timing:{automatic:true}});const s=f.store.createSession('teacher',g.id,{id:'new',name:'New class',students:[{id:'new',name:'New'}]});
  assert.throws(()=>f.store.command(s.id,'teacher','next',{seq:s.seq}),/Wait for learners/);
  assert.equal(f.store.snapshot(s.id,'teacher').paused,false);
});
test('cinematic introduction is synchronized, pausable, and starts the first round automatically',t=>{
  const f=automatic(t);f.cmd('launch');assert.equal(f.store.snapshot(f.id,'board').phase,'intro');
  assert.equal(f.store.snapshot(f.id,'student','s0').question,null);
  f.step(8000);f.cmd('pause');assert.equal(f.store.snapshot(f.id,'board').introElapsedMs,8000);
  f.step(60000);assert.equal(f.store.snapshot(f.id,'board').introElapsedMs,8000);
  f.cmd('pause');f.step(16000);assert.equal(f.store.snapshot(f.id,'board').phase,'choose');
  assert.equal(f.store.snapshot(f.id,'board').round,0);
});
test('intro skip is teacher-owned and roll call contains status without individual answers',t=>{
  const f=automatic(t);f.cmd('launch');assert.throws(()=>f.store.command(f.id,'other','skip-intro',{seq:f.store.session(f.id).seq}),/another teacher/);
  f.cmd('skip-intro');f.answer(0,'b');const view=f.store.snapshot(f.id,'board');
  assert.deepEqual(view.crew,[{name:'Student 0',answered:true,confirmed:false},{name:'Student 1',answered:false,confirmed:false}]);
  assert.equal(view.stats,null);assert.equal(view.learners,undefined);assert.equal(f.store.snapshot(f.id,'student','s0').crew,undefined);
  assert.equal(f.store.snapshot(f.id,'teacher').learners[0].choice,undefined);
});

function single(t,count=10) { const f=setup(t,count);const s=f.store.session(f.id);s.game.timing={automatic:true,flow:'single',choose:35,reveal:8};f.store.saveSession(s);return f; }
test('single timer keeps 35 seconds even with all answers, locks changes, and preserves both attempts',t=>{
  const f=single(t,2);f.cmd('next');f.answer(0,'b');f.answer(1,'a');
  assert.equal(f.store.snapshot(f.id,'board').phase,'choose');assert.throws(()=>f.answer(0,'a'),/locked/);
  f.step(34000);assert.equal(f.store.snapshot(f.id,'board').phase,'choose');
  f.store.answer(f.id,'s0',{round:0,phase:'choose',regionId:'a',changeConfirmed:true,eventId:'revision'});
  assert.equal(f.store.snapshot(f.id,'student','s0').mine.first,'b');
  f.step(1000);const v=f.store.snapshot(f.id,'board');assert.equal(v.phase,'reveal');assert.equal(v.paused,false);assert.equal(v.stats.improved,1);
  assert.throws(()=>f.answer(0,'b'),/closed/);f.step(8000);assert.equal(f.store.snapshot(f.id,'board').round,1);
});
test('class meeting is strictly above 30 percent of included learners and waits for teacher',t=>{
  for(const wrong of [3,4]){
    const f=single(t);f.cmd('next');for(let i=0;i<10;i++)f.answer(i,i<wrong?'b':'a');f.step(35000);
    const v=f.store.snapshot(f.id,'board');assert.equal(v.paused,wrong>3);assert.equal(v.stats.wrong,wrong);
    if(wrong>3){assert.equal(v.teachingPause,'misconception');f.step(300000);assert.equal(f.store.snapshot(f.id,'student','s0').teachingPause,'misconception');assert.throws(()=>f.store.command(f.id,'other','continue-meeting',{seq:v.seq}),/another/);f.cmd('continue-meeting');assert.equal(f.store.snapshot(f.id,'board').round,1);assert.equal(f.store.snapshot(f.id,'board').paused,false);}
  }
  const f=single(t);f.cmd('next');f.answer(0,'b');f.step(35000);const v=f.store.snapshot(f.id,'board');assert.equal(v.stats.unanswered,9);assert.equal(v.paused,false); // Missing responses are not wrong answers.
});
test('alternative correct areas require one answer, all mode requires an exact complete set',t=>{
  const f=single(t,2);const s=f.store.session(f.id);s.game.questions[0].accepted=['a','b'];s.game.questions[1].accepted=['a','b'];s.game.questions[1].answerMode='all';f.store.saveSession(s);f.cmd('next');
  let v=f.store.snapshot(f.id,'student','s0');assert.equal(v.question.selectionCount,1);assert.equal(v.question.accepted,undefined);
  f.answer(0,'b');f.answer(1,'a');f.step(35000);assert.equal(f.store.snapshot(f.id,'board').stats.correct,2);f.step(8000);
  v=f.store.snapshot(f.id,'student','s0');assert.equal(v.question.selectionCount,2);assert.equal(v.question.accepted,undefined);
  assert.throws(()=>f.answer(0,'a'),/Choose 2/);
  const send=(id,ids,event)=>f.store.answer(f.id,id,{round:1,phase:'choose',regionIds:ids,eventId:event});
  assert.throws(()=>send('s0',['a','a'],'dup'),/different/);send('s0',['b','a'],'correct');send('s1',['a','c'],'wrong');f.step(35000);
  v=f.store.snapshot(f.id,'board');assert.equal(v.stats.correct,1);assert.equal(v.stats.wrong,1);assert.equal(f.store.snapshot(f.id,'student','s0').myCorrect,true);assert.equal(f.store.snapshot(f.id,'student','s1').myCorrect,false);
  assert.equal(f.store.report(f.id,'teacher').students[0].rounds[1].revised,'Region b + Region a');
});

test('teacher can remove joined and unjoined learners, preserve answers and add back for the next round',t=>{
 const {store,id,cmd,answer}=setup(t,3);cmd('next');cmd('open');answer(0,'a');
 cmd('remove-learner',{studentId:'s0',removed:true});
 assert.throws(()=>store.join(id,'s0'),/removed/);assert.throws(()=>answer(0),/removed/);
 const snap=store.snapshot(id,'teacher');assert.equal(snap.expected,2);assert.equal(snap.answered,0);assert.equal(snap.learners[0].removed,true);
 assert.equal(store.report(id,'teacher').students[0].rounds[0].initial,'Region a');
 cmd('remove-learner',{studentId:'s0',removed:false});store.join(id,'s0');
 assert.equal(store.snapshot(id,'student','s0').canAnswer,false);
 cmd('advance');cmd('advance');cmd('advance');cmd('next');
 assert.equal(store.snapshot(id,'student','s0').canAnswer,true);
 assert.throws(()=>store.command(id,'other','remove-learner',{seq:store.session(id).seq,studentId:'s1',removed:true}),/another teacher/);
});

test('empty diagram error names the affected diagram rather than blaming part labels',()=>{
 const g=fixture();g.diagrams.push({id:'second',title:'Second picture',asset:g.diagrams[0].asset,regions:[]});
 assert.throws(()=>validateGame(g),/Second picture.*no saved answer areas/);
 g.diagrams.pop();g.diagrams[0].regions[1].label=g.diagrams[0].regions[0].label;
 assert.equal(validateGame(g).diagrams[0].regions.length,3);
});

test('unfinished drafts persist separately with ownership and version checks',t=>{
 const {store}=setup(t);const payload={title:'Work in progress',diagrams:[],questions:[],reviewed:false};
 const draft=store.saveDraft('teacher',{payload,editor:{label:'Ear',drawn:[[.1,.1]]}});
 assert.equal(store.read('draft',draft.id).editor.label,'Ear');assert.equal(store.list('draft','teacher').length,1);
 assert.throws(()=>store.saveDraft('other',{id:draft.id,version:1,payload}),/another teacher/);
 assert.throws(()=>store.saveDraft('teacher',{id:draft.id,version:0,payload}),/another tab/);
 assert.throws(()=>store.createSession('teacher',draft.id,{students:[]}),/not found/);
 assert.throws(()=>store.deleteDraft('other',draft.id),/another teacher/);
 store.deleteDraft('teacher',draft.id);assert.equal(store.list('draft','teacher').length,0);
});

function storySetup(t){const x=setup(t,3),s=x.store.session(x.id);s.game.timing={automatic:true,flow:'single',choose:35,reveal:8};s.story={enabled:true,history:[],spent:{}};x.store.saveSession(s);return x;}
test('story votes spend earned sparks once, survive reload and keep choices private',t=>{
 const x=storySetup(t);x.cmd('next');for(let round=0;round<2;round++){x.answer(0);x.answer(1);x.cmd('advance');if(round===0)x.cmd('next');}
 assert.deepEqual(x.store.snapshot(x.id,'teacher').unansweredLearners.map(s=>s.id),['s2']);assert.equal(x.store.snapshot(x.id,'board').unansweredLearners,undefined);
 x.cmd('next');let s=x.store.snapshot(x.id,'student','s0');assert.equal(s.phase,'story-vote');assert.equal(s.story.canVote,true);assert.equal(x.store.snapshot(x.id,'student','s2').story.canVote,false);
 const body={checkpoint:s.story.id,choice:s.story.options[0].id};x.store.vote(x.id,'s0',body);x.store.vote(x.id,'s0',body);assert.equal(x.store.session(x.id).story.spent.s0,1);
 assert.throws(()=>x.store.vote(x.id,'s0',{...body,choice:s.story.options[1].id}),/locked/);assert.throws(()=>x.store.vote(x.id,'s2',body),/Earn/);
 const board=x.store.snapshot(x.id,'board');assert.equal(board.story.votes,undefined);assert.equal(board.story.eligible,undefined);
 x.step(8001);s=x.store.snapshot(x.id,'student','s0');assert.equal(s.phase,'story-action');assert.equal(s.story.winner,0);assert.throws(()=>x.store.vote(x.id,'s1',body),/closed/);
 x.step(5001);assert.equal(x.store.snapshot(x.id,'board').phase,'choose');assert.equal(x.store.session(x.id).round,2);assert.equal(x.store.snapshot(x.id,'student','s0').reward.available,0);
});
test('story vote defaults without votes, pause freezes it, and ties are resolved only once',t=>{
 const x=storySetup(t);x.cmd('next');for(let round=0;round<2;round++){x.answer(0);x.answer(1);x.answer(2);x.cmd('advance');x.cmd('next');}
 x.cmd('pause');x.step(20000);assert.equal(x.store.snapshot(x.id,'board').phase,'story-vote');x.cmd('pause');x.step(8001);let s=x.store.snapshot(x.id,'board');assert.equal(s.story.noVotes,true);assert.equal(s.story.winner,0);
 x.step(5001);x.store.snapshot(x.id,'board');for(let round=0;round<2;round++){x.answer(0);x.answer(1);x.cmd('advance');x.cmd('next');}
 s=x.store.snapshot(x.id,'student','s0');for(let i=0;i<2;i++)x.store.vote(x.id,'s'+i,{checkpoint:s.story.id,choice:s.story.options[i].id});x.step(8001);s=x.store.snapshot(x.id,'board');assert.equal(s.story.tied,true);const winner=s.story.winner;assert.equal(x.store.snapshot(x.id,'board').story.winner,winner);
});
test('full 24-learner story finishes without altering assessment totals',t=>{
 const x=setup(t,24),initial=x.store.session(x.id);initial.game.timing={automatic:true,flow:'single',choose:35,reveal:8};initial.story={enabled:true,history:[],spent:{}};x.store.saveSession(initial);x.cmd('next');
 for(let round=0;round<5;round++){
  for(let i=0;i<20;i++)x.answer(i);x.step(35001);let view=x.store.snapshot(x.id,'teacher');assert.equal(view.phase,'reveal');assert.equal(view.stats.correct,20);assert.equal(view.stats.unanswered,4);assert.equal(view.unansweredLearners.length,4);
  x.step(8001);view=x.store.snapshot(x.id,'board');if(view.phase==='story-vote'){for(let i=0;i<20;i++)x.store.vote(x.id,'s'+i,{checkpoint:view.story.id,choice:view.story.options[round%2].id});x.step(8001);assert.equal(x.store.snapshot(x.id,'board').phase,'story-action');x.step(5001);view=x.store.snapshot(x.id,'board');}
 }
 assert.equal(x.store.snapshot(x.id,'board').phase,'ended');assert.equal(x.store.session(x.id).story.history.length,2);assert.equal(x.store.report(x.id,'teacher').rounds.length,5);assert.equal(x.store.snapshot(x.id,'student','s0').reward.sparks,5);
});

test('learners share exactly one durable ten-second extension per question',t=>{
 const f=single(t);const room=f.store.session(f.id);room.game.timing.choose=25;f.store.saveSession(room);f.cmd('next');
 const start=f.store.snapshot(f.id,'student','s0');assert.equal(start.deadline-start.serverNow,25000);
 assert.throws(()=>f.store.requestTime(f.id,'outsider',{round:0}));
 f.store.requestTime(f.id,'s0',{round:start.round});
 for(let i=0;i<10;i++)f.store.requestTime(f.id,'s'+i,{round:start.round});
 assert.equal(f.store.snapshot(f.id,'board').deadline,start.deadline+10000);
 assert.equal(f.store.snapshot(f.id,'student','s1').extraTimeUsed,true);
 assert.throws(()=>f.cmd('extend'),/Learners/);
 f.step(35000);assert.throws(()=>f.store.requestTime(f.id,'s0',{round:start.round}),/not open/);
 f.cmd('next');assert.equal(f.store.snapshot(f.id,'board').extraTimeUsed,false);
 assert.throws(()=>f.store.requestTime(f.id,'s0',{round:start.round}),/not open/);
});
test('duel rooms preserve timing, membership, per-team votes and report evidence',t=>{
 const f=setup(t,4),s=f.store.createSession('teacher',f.game.id,{id:'class',name:'Class',students:[0,1,2,3].map(i=>({id:'d'+i,name:'Player '+i}))},false,'duels');
 const cmd=(action,body={})=>f.store.command(s.id,'teacher',action,{seq:f.store.session(s.id).seq,...body});
 for(let i=0;i<4;i++){f.store.join(s.id,'d'+i);cmd('set-team',{studentId:'d'+i,team:i%2});}
 for(const style of require('../moonquest-duels').styles){f.store.avatar(s.id,'d0',{avatar:style.id});assert.equal(f.store.snapshot(s.id,'student','d0').duels.me.avatar,style.id);}
 assert.throws(()=>f.store.avatar(s.id,'d0',{avatar:'unknown-rabbit'}));
 f.store.avatar(s.id,'d0',{avatar:'bow'});assert.equal(f.store.snapshot(s.id,'student','d0').duels.me.avatar,'bow');
 assert.throws(()=>f.store.avatar(s.id,'outsider',{avatar:'bow'}));cmd('next');
 assert.equal(f.store.snapshot(s.id,'student','d0').phase,'matchup');
 f.step(4000);assert.equal(f.store.snapshot(s.id,'student','d0').deadline-f.clock(),25000);
 assert.throws(()=>cmd('set-team',{studentId:'d0',team:1}));
 for(let n=0;n<2;n++){
  if(f.store.session(s.id).phase==='matchup'){f.step(4000);f.store.snapshot(s.id,'teacher');}
  const r=f.store.session(s.id).round;for(let i=0;i<4;i++)f.store.answer(s.id,'d'+i,{round:r,phase:'choose',regionId:'a',eventId:'r'+r+'d'+i});
  assert.equal(f.store.snapshot(s.id,'student','d0').duels.result,undefined);cmd('advance');
  assert.equal(f.store.snapshot(s.id,'student','d0').duels.result.points,120);cmd('next');
 }
 let v=f.store.snapshot(s.id,'student','d0');assert.equal(v.phase,'story-vote');
 for(let i=0;i<4;i++)f.store.vote(s.id,'d'+i,{checkpoint:v.story.id,choice:i%2?'stars':'bridge'});
 f.step(8000);v=f.store.snapshot(s.id,'teacher');assert.deepEqual(v.story.teamResults.map(t=>t.winner),[0,1]);
 assert.equal(f.store.report(s.id,'teacher').students[0].rounds[0].revisedCorrect,true);
 assert.equal(f.store.snapshot(s.id,'board').duels.assignments,undefined);
});

test('a complete 24 learner duel mission preserves scores on reload and assessment reports',t=>{
 const f=setup(t,24),students=Array.from({length:24},(_,i)=>({id:'p'+i,name:'Player '+i}));
 const s=f.store.createSession('teacher',f.game.id,{id:'c',name:'Class',students},false,'duels');
 const cmd=(action)=>f.store.command(s.id,'teacher',action,{seq:f.store.session(s.id).seq});
 for(const st of students)f.store.join(s.id,st.id);cmd('next');
 for(let round=0;round<5;round++){
  f.step(4000);let v=f.store.snapshot(s.id,'teacher');assert.equal(v.phase,'choose');
  const groups=f.store.session(s.id).rounds[round].duelGroups;assert.equal(new Set(groups.flat()).size,24);
  for(const st of students)f.store.answer(s.id,st.id,{round,phase:'choose',regionId:'a',eventId:'r'+round+st.id});
  cmd('advance');v=f.store.snapshot(s.id,'teacher');assert.equal(v.duels.teams[0].points,(round+1)*120);assert.equal(v.duels.teams[1].points,(round+1)*120);
  // Repeated reads and persisted records must not award the points again.
  assert.deepEqual(f.store.snapshot(s.id,'teacher').duels,v.duels);assert.equal(f.store.session(s.id).rounds.length,round+1);
  cmd('next');v=f.store.snapshot(s.id,'teacher');if(v.phase==='story-vote'){f.step(8000);f.store.snapshot(s.id,'teacher');f.step(9000);f.store.snapshot(s.id,'teacher');}
 }
 const end=f.store.snapshot(s.id,'student','p0');assert.equal(end.phase,'ended');assert.equal(end.duels.personal.points,600);assert.equal(end.duels.personal.correct,5);
 const recovered=createStore(f.dir,f.clock);assert.equal(recovered.snapshot(s.id,'student','p0').duels.personal.points,600);
 assert.equal(f.store.report(s.id,'teacher').students.length,24);
});
test('teacher reflections persist with ownership and stale-edit protection',t=>{
 const f=setup(t);f.cmd('next');f.cmd('open');f.answer(0);f.cmd('advance');f.cmd('advance');f.cmd('advance');
 const before=f.store.report(f.id,'teacher').students;
 const saved=f.store.saveReflection(f.id,'teacher',{version:0,noticed:'Some confused sound with touch.',action:'Modelled vibration.',impact:'Checked a new example.',next:'Revisit next lesson.'});assert.equal(saved.version,1);
 assert.throws(()=>f.store.saveReflection(f.id,'other',{version:1}),/another teacher/);
 assert.throws(()=>f.store.saveReflection(f.id,'teacher',{version:0}),/another tab/);
 const reopened=createStore(f.dir,f.clock).report(f.id,'teacher');assert.equal(reopened.reflection.action,'Modelled vibration.');assert.deepEqual(reopened.students,before);
});

test('duel ceremony is timed, private, pauseable and shares the same verdict',t=>{
 const f=setup(t,2),s=f.store.createSession('teacher',f.game.id,{id:'c',name:'C',students:[{id:'a',name:'A'},{id:'b',name:'B'}]},false,'duels');
 const cmd=(action,body={})=>f.store.command(s.id,'teacher',action,{seq:f.store.session(s.id).seq,...body});
 for(const [i,id] of ['a','b'].entries()){f.store.join(s.id,id);cmd('set-team',{studentId:id,team:i});}cmd('next');
 assert.equal(f.store.snapshot(s.id,'student','a').duels.presentation,'matchup');
 assert.throws(()=>f.store.answer(s.id,'a',{round:0,phase:'choose',regionId:'a',eventId:'early'}));
 cmd('pause');f.step(10000);assert.equal(f.store.snapshot(s.id,'teacher').phase,'matchup');cmd('pause');f.step(4000);
 let v=f.store.snapshot(s.id,'student','a');assert.equal(v.phase,'choose');assert.equal(v.deadline-f.clock(),25000);
 f.store.answer(s.id,'a',{round:0,phase:'choose',regionId:'a',eventId:'one'});f.step(2000);f.store.answer(s.id,'b',{round:0,phase:'choose',regionId:'a',eventId:'two'});
 v=f.store.snapshot(s.id,'student','b');assert.equal(v.duels.matchups[0].players[0].answered,true);assert.equal(v.duels.matchups[0].winners,undefined);assert.equal(v.duels.matchups[0].players[0].correct,undefined);
 cmd('advance');const a=f.store.snapshot(s.id,'student','a'),b=f.store.snapshot(s.id,'student','b');assert.deepEqual(a.duels.matchups,b.duels.matchups);assert.deepEqual(a.duels.matchups[0].winners,['a']);assert.equal(a.duels.presentation,'result');
 f.step(5000);assert.equal(f.store.snapshot(s.id,'student','a').duels.presentation,'sparks');f.step(3000);assert.equal(f.store.snapshot(s.id,'student','a').phase,'matchup');
});

test('solo test duels add a labelled computer, answer once, and retire it for two people',t=>{
 const f=setup(t,2),s=f.store.createSession('teacher',f.game.id,null,true,'duels');
 const cmd=(action)=>f.store.command(s.id,'teacher',action,{seq:f.store.session(s.id).seq});
 f.store.joinPractice(s.id,'00000000-0000-0000-0000-000000000001');cmd('next');
 let v=f.store.snapshot(s.id,'student','practice-0');assert.equal(v.duels.opponents[0].name,'Pip · Computer');assert.equal(v.expected,2);
 f.step(4000);f.store.snapshot(s.id,'teacher');f.step(5000);v=f.store.snapshot(s.id,'student','practice-0');assert.equal(v.answered,0);
 cmd('pause');f.step(20000);assert.equal(f.store.snapshot(s.id,'teacher').answered,0);cmd('pause');f.step(1000);
 v=f.store.snapshot(s.id,'student','practice-0');assert.equal(v.answered,1);assert.equal(v.duels.matchups[0].winners,undefined);
 f.store.snapshot(s.id,'teacher');assert.equal(f.store.session(s.id).rounds[0].events.length,1);
 f.step(2000);f.store.answer(s.id,'practice-0',{round:0,phase:'choose',regionId:'a',eventId:'human'});cmd('advance');
 assert.equal(f.store.snapshot(s.id,'student','practice-0').duels.result.points,100);
 f.store.joinPractice(s.id,'00000000-0000-0000-0000-000000000002');cmd('next');
 assert.equal(f.store.session(s.id).rounds[1].expected.includes('practice-computer'),false);
 assert.equal(f.store.session(s.id).rounds[0].expected.includes('practice-computer'),true);
});

test('new fairy-tale choices persist as distinct worlds and the finale keeps assessment evidence intact',t=>{
 const f=setup(t,2),s=f.store.createSession('teacher',f.game.id,{id:'c',name:'C',students:[{id:'a',name:'A'},{id:'b',name:'B'}]},false,'duels');
 const cmd=(action,body={})=>f.store.command(s.id,'teacher',action,{seq:f.store.session(s.id).seq,...body});
 ['a','b'].forEach((id,i)=>{f.store.join(s.id,id);cmd('set-team',{studentId:id,team:i});});cmd('next');
 let checkpoint=0;
 for(let round=0;round<5;round++){
  f.step(4000);f.store.snapshot(s.id,'teacher');
  for(const id of ['a','b'])f.store.answer(s.id,id,{round,phase:'choose',regionId:'a',eventId:'answer-'+round+id});
  cmd('advance');cmd('next');let v=f.store.snapshot(s.id,'teacher');
  if(v.phase==='story-vote'){
   for(const [i,id] of ['a','b'].entries())f.store.vote(s.id,id,{checkpoint:v.story.id,choice:v.story.options[i].id});
   f.step(8000);v=f.store.snapshot(s.id,'teacher');assert.equal(v.phase,'story-action');assert.equal(v.deadline-v.serverNow,9000);
   f.step(3000);cmd('pause');const elapsed=f.store.snapshot(s.id,'teacher').storyElapsedMs;f.step(30000);assert.equal(f.store.snapshot(s.id,'teacher').storyElapsedMs,elapsed);
   assert.throws(()=>f.store.command(s.id,'outsider','skip-story',{seq:f.store.session(s.id).seq}),/another teacher/);cmd('pause');
   const before=f.store.snapshot(s.id,'teacher').narrative;cmd('skip-story');assert.deepEqual(f.store.snapshot(s.id,'teacher').narrative.worlds,before.worlds);checkpoint++;
  }
 }
 const end=f.store.snapshot(s.id,'teacher');assert.equal(checkpoint,3);assert.equal(end.phase,'ended');assert.equal(end.narrative.complete,true);
 assert.deepEqual(end.narrative.worlds.map(w=>[w.route,w.beacon,w.celebration]),[['bridge','kite','mooncakes'],['stars','tower','drums']]);
 const reopened=createStore(f.dir,f.clock).snapshot(s.id,'teacher');assert.deepEqual(reopened.narrative,end.narrative);
 assert.equal(f.store.report(s.id,'teacher').rounds.length,5);assert.equal(end.duels.teams[0].points,600);assert.equal(end.duels.teams[1].points,600);
});
test('team preparation blocks sign-in and starting until confirmed; absent learners stay excluded',t=>{
 const {store,id,cmd}=setup(t,4);const s=store.session(id);s.duels=require('../moonquest-duels').create(s.students);s.joinOpen=false;s.members={};store.saveSession(s);
 assert.throws(()=>store.join(id,'s0'),/preparing/);assert.throws(()=>cmd('launch'),/Confirm teams/);assert.throws(()=>cmd('next'),/Confirm teams/);
 cmd('remove-learner',{studentId:'s0',removed:true});cmd('open-joining');assert.throws(()=>store.join(id,'s0'),/removed/);store.join(id,'s1');assert.equal(store.snapshot(id,'teacher').joined,1);
 assert.throws(()=>cmd('shuffle-teams'),/before opening/);
});
test('all 25 learners can answer every duel question, including previous losers',t=>{
 const {store,id,cmd,answer,step}=setup(t,25);const s=store.session(id);s.duels=require('../moonquest-duels').create(s.students);s.game.timing={automatic:true,flow:'single',choose:25,reveal:8};s.story.enabled=false;store.saveSession(s);
 for(let round=0;round<5;round++){
  cmd('next');step(4001);store.snapshot(id,'teacher');
  for(let i=0;i<25;i++){assert.equal(store.snapshot(id,'student','s'+i).canAnswer,true);answer(i,i<7?'b':'a');}
  assert.equal(store.stats(store.session(id)).correct,18);cmd('advance');
  assert.equal(store.session(id).rounds[round].expected.length,25);
 }
 cmd('end');const report=store.report(id,'teacher');assert.equal(report.summary.totals.answered,125);assert.equal(report.summary.totals.expected,125);assert.equal(report.summary.totals.missing,0);
});
test('real duel waits for every present learner before the first question',t=>{
 const {store,id,cmd}=setup(t,4);const s=store.session(id);s.duels=require('../moonquest-duels').create(s.students);delete s.members.s3;store.saveSession(s);
 assert.throws(()=>cmd('launch'),/1 learners have not signed in/);assert.throws(()=>cmd('next'),/1 learners have not signed in/);
 cmd('remove-learner',{studentId:'s3',removed:true});assert.doesNotThrow(()=>cmd('next'));
});
test('teacher assessments persist, restore, protect raw evidence and reject stale or foreign edits',t=>{
 const {store,id,cmd,answer,dir,clock}=setup(t,3);cmd('next');cmd('open');answer(0,'b');answer(1,'a');
 assert.throws(()=>store.saveAssessment(id,'teacher',{version:0,round:0,studentId:'s0',correct:true,reason:'Checked'}),/completed/);
 cmd('advance');cmd('advance');cmd('advance');
 const edit=(studentId,correct,version)=>store.saveAssessment(id,'teacher',{version,round:0,studentId,correct,reason:'Explained after discussion'});
 let r=edit('s0',true,0);assert.equal(r.summary.totals.finalCorrect,2);assert.equal(r.summary.totals.firstCorrect,1);assert.equal(r.summary.totals.improved,0);assert.equal(r.students[0].rounds[0].gameFinalCorrect,false);
 r=edit('s1',false,1);assert.equal(r.summary.totals.finalCorrect,1);
 r=edit('s2',true,2);assert.equal(r.summary.totals.assessed,3);assert.equal(r.summary.totals.answered,2);assert.equal(r.summary.totals.missing,0);assert.equal(r.summary.totals.gameMissing,1);
 assert.throws(()=>edit('s0',false,0),/another tab/);assert.throws(()=>store.saveAssessment(id,'other',{version:3}),/another teacher/);
 assert.throws(()=>edit('missing',true,3),/not included/);
 assert.equal(createStore(dir,clock).report(id,'teacher').summary.totals.finalCorrect,2);
 const service=require('../moonquest-observer').observerService(store,clock);const grant=service.issue(id,'teacher');const shared=service.read(id,grant.token);assert.equal(shared.totals.finalCorrect,2);assert.equal(shared.totals.adjusted,undefined);assert.equal(shared.rounds[0].adjusted,undefined);assert.equal(JSON.stringify(shared).includes('Teacher checked'),false);assert.equal(JSON.stringify(shared).includes('Explained after discussion'),false);
 r=edit('s2',null,3);assert.equal(r.summary.totals.assessed,2);assert.equal(r.students[2].rounds[0].assessmentHistory.length,2);assert.equal(r.students[2].rounds[0].revisedCorrect,null);
});
test('new team setup requires an explicit choice before learner sign-in',t=>{
 const {store,id,cmd}=setup(t,4),s=store.session(id);s.duels=require('../moonquest-duels').create(s.students);s.joinOpen=false;s.members={};s.teamSetup={requiresChoice:true,choice:null};store.saveSession(s);
 assert.throws(()=>cmd('open-joining'),/Choose saved/);cmd('shuffle-teams');assert.equal(store.session(id).teamSetup.choice,'random');cmd('open-joining');assert.equal(store.session(id).joinOpen,true);
});

test('deleting a MoonQuest game preserves the mission and its recorded answers', t => {
  const { store, id, game, cmd, answer } = setup(t);
  cmd('next'); cmd('open'); answer(0, 'a');
  assert.throws(() => store.deleteGame('other', game.id), /teacher/);
  const snapshot = store.session(id);
  store.deleteGame('teacher', game.id);
  assert.deepEqual(store.list('game', 'teacher'), []);
  assert.throws(() => store.createSession('teacher', game.id, null, true), /not found/);
  assert.deepEqual(store.session(id), snapshot);
});
