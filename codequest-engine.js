const Voyage=require('./codequest-voyage');
const Report=require('./codequest-report'),Challenges=require('./codequest-challenges');
const crypto=require('node:crypto'),C=require('./public/codequest-core'),Maps=require('./codequest-maps'),{normalizeGender}=require('./roster');
const shuffle=a=>{a=[...a];for(let i=a.length-1;i>0;i--){const j=crypto.randomInt(i+1);[a[i],a[j]]=[a[j],a[i]];}return a;};
function avatarForGender(value){const gender=normalizeGender(value);return gender==='female'?'female':gender==='male'?'male':'neutral';}
function syncRosterAvatars(s,students){const rows=new Map(students.map(p=>[String(p.id),p]));let changed=false;for(const p of Object.values(s.players)){if(p.bot)continue;const row=rows.get(String(p.id)),avatar=row?avatarForGender(row.gender):p.avatar||'neutral';if(p.avatar!==avatar){p.avatar=avatar;changed=true;}}return changed;}
function create({students,rosterId,rosterName='',seconds=90,rounds=3,preview=false,staged=true,generated=true,recentMaps=[],requireReturn=true,learningChallenges=false,challengeMode=null,grade='',livesEnabled=false,startingLives=3,scoring,raids},now=Date.now()){
 if(challengeMode!==null&&!['auto','off','supported','full'].includes(challengeMode))throw Error('Choose a challenge setting.');
 const grade2=/(?:grade|year)\s*2(?=\b|[a-z]\d)|^2(?:[ab]\d|\b)/i.test(String(grade||rosterName));
 const selectedMode=challengeMode===null?(learningChallenges?'full':'off'):challengeMode==='auto'?(grade2?'off':'full'):challengeMode;
 if(!Number.isInteger(startingLives)||startingLives<3||startingLives>10)throw Error('Choose 3–10 lives.');
 if(typeof livesEnabled!=='boolean')throw Error('Choose whether to use three lives.');
 if(typeof requireReturn!=='boolean')throw Error('Choose Collect treasure or Collect and return.');
 if(![60,90,120,180].includes(Number(seconds)))throw Error('Choose 60, 90, 120 or 180 seconds.');if(!Number.isInteger(Number(rounds))||rounds<1||rounds>20)throw Error('Choose 1–20 rounds.');if(students.length<2||students.length>100)throw Error('Choose a class of 2–100 learners.');
 return {...Voyage.options(scoring,raids),id:crypto.randomUUID(),rosterId,rosterName,staged,generated,requireReturn,livesEnabled,startingLives,learningChallenges:selectedMode!=='off',challengeMode:selectedMode,grade2,recentMaps:[...new Set(recentMaps)].slice(-100),seconds:Number(seconds),rounds:Number(rounds),preview,phase:'lobby',round:0,players:Object.fromEntries(students.map(p=>[p.id,{id:p.id,name:p.name,avatar:avatarForGender(p.gender),joined:preview,bot:!!p.bot,wins:0,solved:0,...(livesEnabled?{livesRemaining:startingLives}:{}),program:[],revision:0,ready:false}])),pairs:[],history:[],createdAt:now};
}
function mission(s){const m=s.map||C.missions[s.mission||0];const easy=s.grade2&&s.challengeMode!=='full'||s.challenge?.supported;return {...m,...(easy?{blockLimit:undefined,repeatRequired:false}:{}),requireReturn:s.challenge?.hiddenTreasure?false:s.requireReturn!==false,...(s.challenge?.hiddenTreasure?{hideTreasure:true}:{}),hint:s.challenge?.hiddenTreasure?'Read the code and choose where the treasure is hiding.':s.requireReturn===false?'Reach the chest and use Collect. You do not need to return to the ship.':'Collect the treasure and bring it back to the ship. Follow your pirate’s direction arrow.'};}
function eliminated(s,p){return s.livesEnabled===true&&!p.bot&&p.livesRemaining<=0;}
function selectPlayers(s,ids){
 if(!['lobby','results'].includes(s.phase))throw Error('Choose players between duels.');
 if(!Array.isArray(ids)||ids.some(id=>!s.players[id]||s.players[id].bot||eliminated(s,s.players[id])))throw Error('Choose students from this class.');
 const selected=new Set(ids.map(String));
 for(const p of Object.values(s.players))if(!p.bot)p.selected=selected.has(String(p.id));
}
function start(s,now){const players=shuffle(Object.values(s.players).filter(p=>p.joined&&!p.bot&&p.selected!==false&&!eliminated(s,p)));if(players.length<1||players.length<2&&!s.preview)throw Error('Select at least two joined learners for the next duel.');
 const next=s.round+1,fresh=s.generated?Maps.generate({level:Math.min(5,next),seed:s.id+':'+next,requireReturn:s.requireReturn!==false,exclude:s.recentMaps||[]}):null;
 // Prepare a validated map before changing the existing round or deleting bots.
 for(const p of Object.values(s.players))if(p.bot)delete s.players[p.id];s.round=next;s.mission=(s.round-1)%C.missions.length;if(fresh){s.map=fresh.map;s.recentMaps=[...(s.recentMaps||[]),s.map.id].slice(-100);s.mapSource=fresh.source;}
 if(s.challengeMode==='supported'&&s.round===Math.max(3,s.rounds-1)&&s.rounds>=3){s.map={id:'supported-three-moves',size:6,start:[1,4,1],chest:[4,4],rocks:[],water:[],blocks:['move','left','right','collect','repeat'],title:'Three steps to treasure',hint:'Reach the chest and Collect.'};}
 s.challenge=null;Voyage.start(s,players.length);s.challenge=Challenges.prepare(s,mission(s));s.roundSeconds=s.challenge?.supported?Math.max(120,s.seconds+30):s.seconds;s.phase=s.staged?'countdown':'build';s.buildAt=now+(s.staged?5000:0);s.deadline=s.buildAt+s.roundSeconds*1000;s.startedAt=now;s.pairs=[];
 for(const p of Object.values(s.players)){delete p.lastTest;delete p.lastActivity;p.predictions=[];p.sections=null;p.program=s.challenge?.reference?structuredClone(s.challenge.reference):[];p.attempts=[];p.testCount=0;delete p.readyElapsed;delete p.submittedAt;p.ready=false;p.revision=0;delete p.result;}
 for(let i=0;i<players.length;i+=2){const a=players[i];let b=players[i+1];if(!b){const id='npc-'+s.round;b={id,name:'Captain Byte · computer',avatar:'male',joined:true,bot:true,wins:0,solved:0,program:[],revision:0};s.players[id]=b;}s.pairs.push({id:crypto.randomUUID(),a:a.id,b:b.id});if(b.bot){b.program=C.solve(mission(s));if(s.challenge?.hiddenTreasure)b.predictions=[{program:structuredClone(b.program),cell:[...mission(s).chest],at:now,verified:false}];b.ready=true;}}
}
function compareRound(s,a,b) {
 if(a.result.success!==b.result.success)return a.result.success?1:-1;
 if(a.result.success){
  const first=a.submittedAt??Infinity,second=b.submittedAt??Infinity;
  return first===second?0:first<second?1:-1;
 }
 const chest=mission(s).chest;
 const distance=p=>{
  if(s.challenge?.hiddenTreasure){
   const cell=p.predictions?.at(-1)?.cell;
   return cell?Math.abs(cell[0]-chest[0])+Math.abs(cell[1]-chest[1]):Infinity;
  }
  if(p.result.carrying)return 0;
  const f=p.result.frames.at(-1);
  return Math.abs(f.x-chest[0])+Math.abs(f.y-chest[1]);
 };
 const first=distance(a),second=distance(b);
 return first===second?0:first<second?1:-1;
}
function reveal(s, now) {
  s.phase = 'replay';
  s.replayAt = now;
  s.replayStepMs = 325;
  if (s.raid) s.raid.hits = 0;
  let length = 1;
  for (const pair of s.pairs) {
    for (const id of [pair.a, pair.b]) {
      const p = s.players[id];
      p.result = Challenges.run(s, mission(s), p.program, true);
      Challenges.verify(p, p.program, p.result);
      if (s.challenge?.hiddenTreasure) {
        const prediction = Challenges.checkPrediction(p, p.program);
        p.result.success = !!prediction?.correct;
        p.result.reason = prediction?.correct ? 'You found the hidden treasure!' :
          prediction ? 'The treasure was on another square. Follow the highlighted code to see why.' :
          'No treasure prediction was submitted.';
      }
      length = Math.max(length, p.result.frames.length);
      if (p.result.success) p.solved++;
    }
    Voyage.settle(s, pair, s.players[pair.a], s.players[pair.b], compareRound);
  }
  Voyage.finish(s, now, length);
  Report.capture(s, now, true);
}
function tick(s,now=Date.now()){
 if(s.phase==='countdown'&&now>=s.buildAt)s.phase='build';
 if(s.phase==='build'&&(now>=s.deadline||s.pairs.length&&s.pairs.every(pair=>[pair.a,pair.b].every(id=>s.players[id].ready)))){
  if(s.staged){const allReady=s.pairs.length&&s.pairs.every(pair=>[pair.a,pair.b].every(id=>s.players[id].ready));s.phase='launch';s.allReadyLaunch=!!allReady;s.launchAt=(now>=s.deadline?s.deadline:now)+(allReady?2000:5000);}else reveal(s,now);
 }
 if(s.phase==='launch'&&now>=s.launchAt)reveal(s,s.launchAt);
 if(s.phase==='replay'&&now>=s.replayEnd){s.phase='results';s.history.push({round:s.round,pairs:structuredClone(s.pairs)});if(s.livesEnabled&&Object.values(s.players).filter(p=>p.joined&&!p.bot&&!eliminated(s,p)).length<=1){s.phase='ended';s.endReason='last-pirate';}}return s;
}
function action(s,id,b,now=Date.now()){tick(s,now);const p=s.players[id];if(!p||p.bot)throw Error('Join this class first.');if(eliminated(s,p))throw Error('You have used all your lives. Wait for the next competition.');if(b.action==='join'){if(!['lobby','results'].includes(s.phase))throw Error('Join between rounds.');p.joined=true;return;}
 if(s.phase!=='build'||!s.pairs.some(pair=>[pair.a,pair.b].includes(id)))throw Error('Wait for your next coding round.');if(p.ready)throw Error('Your program is locked for the reveal.');if(s.challenge?.hiddenTreasure){if(b.round!==s.round||b.action!=='ready')throw Error('Read the supplied code, choose a treasure square and press Ready.');if(!Array.isArray(b.cell)||b.cell.length!==2||!b.cell.every(n=>Number.isInteger(n)&&n>=0&&n<mission(s).size))throw Error('Choose where the treasure is hiding.');p.predictions=[{program:structuredClone(p.program),cell:[...b.cell],at:now,verified:false}];p.ready=true;p.submittedAt=now;p.readyElapsed=Report.elapsed(s,now);p.revision++;p.lastActivity={kind:'locked a treasure prediction',at:now};tick(s,now);return;}if(b.round!==s.round||!['test','predict'].includes(b.action)&&b.revision!==p.revision)throw Error('Your program changed. Refresh and try again.');if(!['save','ready','test','predict'].includes(b.action))throw Error('Unknown action.');const code=C.normalize(b.program);C.expand(code);const allowed=mission(s).blocks;if(code.some(block=>!allowed.includes(block.op)||block.op==='repeat'&&block.body.some(child=>!allowed.includes(child.op))))throw Error('This block unlocks in a later round.');if(b.action==='predict'){if(s.challenge?.kind!=='predict')throw Error('This is not a prediction round.');C.checkBudget(mission(s),code);if(!Array.isArray(b.cell)||b.cell.length!==2||!b.cell.every(n=>Number.isInteger(n)&&n>=0&&n<mission(s).size))throw Error('Choose an ending square.');if(Challenges.checkPrediction(p,code))throw Error('This program already has a prediction. Edit the code to make a new prediction.');p.predictions=p.predictions||[];p.predictions.push({program:code,cell:[...b.cell],at:now,verified:false});p.predictions=p.predictions.slice(-50);return;}if(b.action==='test'&&s.challenge?.kind==='predict'&&!Challenges.checkPrediction(p,code))throw Error('Predict your ending square before testing.');if(b.action==='test'){const result=Challenges.run(s,mission(s),code);Challenges.verify(p,code,result);p.lastTest={program:code,result,at:now};p.lastActivity={kind:'tested code',at:now};p.testCount=(p.testCount||0)+1;p.attempts=p.attempts||[];p.attempts.push({program:code,result:{success:result.success,reason:result.reason,steps:result.steps},elapsed:Report.elapsed(s,now)});p.attempts=p.attempts.slice(-50);return;}if((b.action!=='save'||s.challenge?.kind!=='simplify')&&!s.challenge?.supported)C.checkBudget(mission(s),code);const grouping=s.challenge?.kind==='sections'?Challenges.sections(b.sections,code,mission(s)):null;if(b.action==='ready'&&s.challenge?.kind==='sections'&&!grouping)throw Error('Mark your voyage sections before Ready.');if(b.action==='ready'&&s.challenge?.kind==='predict'&&!Challenges.checkPrediction(p,code))throw Error('Predict your ending square before Ready.');p.sections=grouping;p.lastActivity={kind:b.action==='ready'?'is ready':'updated code',at:now};p.program=code;p.revision++;if(b.action==='ready'){p.ready=true;p.submittedAt=now;p.readyElapsed=Report.elapsed(s,now);}else if(b.action!=='save')throw Error('Unknown action.');tick(s,now);}
function pause(s,now){if(s.phase==='paused'){const elapsed=now-s.pausedAt;s.phase=s.beforePause;for(const k of ['buildAt','deadline','launchAt','replayAt','replayEnd'])if(s[k])s[k]+=elapsed;if(s.raid?.fireAt){s.raid.fireAt+=elapsed;s.raid.endAt+=elapsed;}delete s.pausedAt;}else if(['countdown','build','launch','replay'].includes(s.phase)){s.beforePause=s.phase;s.phase='paused';s.pausedAt=now;}else throw Error('Pause is available during coding or replay.');}
function view(s,id,teacher,now=Date.now()){const visible=['replay','results','ended'].includes(s.phase)||s.phase==='paused'&&s.beforePause==='replay';const ids=teacher?null:s.pairs.find(p=>[p.a,p.b].includes(id));const pairs=teacher?s.pairs:s.pairs.filter(p=>p===ids);return {id:s.id,scoring:s.scoring||'speed',raids:s.raids||'off',raid:s.raid||null,phase:s.phase,livesEnabled:s.livesEnabled===true,startingLives:s.startingLives??3,endReason:s.endReason,challenge:s.challenge,allReadyLaunch:!!s.allReadyLaunch,...(teacher?{live: Object.values(s.players).filter(p=>!p.bot&&s.pairs.some(pair=>[pair.a,pair.b].includes(p.id))).map(p=>({id:p.id,name:p.name,ready:p.ready,blocks:C.blockCount(p.program),tests:p.testCount||0,repeated:p.program.some(b=>b.op==='repeat'),activity:p.lastActivity}))}:{}),beforePause:s.beforePause,pausedAt:s.pausedAt,round:s.round,rounds:s.rounds,requireReturn:s.requireReturn!==false,challengeMode:s.challengeMode,grade2:s.grade2,seconds:s.seconds,roundSeconds:s.roundSeconds,buildAt:s.buildAt,launchAt:s.launchAt,deadline:s.deadline,replayAt:s.replayAt,replayStepMs:s.replayStepMs||650,replayEnd:s.replayEnd,serverNow:now,mission:!teacher&&s.challenge?.hiddenTreasure&&!visible&&!s.players[id]?.ready?{...mission(s),chest:null}:mission(s),pairs:pairs.map(p=>({...p,winner:visible?p.winner:undefined})),players:Object.values(s.players).filter(p=>!p.bot||s.pairs.some(pair=>[pair.a,pair.b].includes(p.id))).map(p=>({id:p.id,name:p.name,avatar:p.avatar||'neutral',bot:p.bot,joined:p.joined,livesRemaining:s.livesEnabled&&!p.bot?p.livesRemaining??s.startingLives??3:null,eliminated:eliminated(s,p),eliminatedRound:p.eliminatedRound,selected:p.selected!==false,ready:p.ready,wins:p.wins,solved:p.solved,...(p.id===id?{coins:p.coins||0,badges:p.badges||[]}:{}),...(teacher?{lastTest:p.lastTest}:{}),...(teacher||p.id===id||visible&&(teacher||ids&&[ids.a,ids.b].includes(p.id))?{program:p.program,revision:p.revision,...(p.id===id?{predictions:p.predictions||[],sections:p.sections}:{}),result:visible?p.result:undefined}:{})})),classProgress:{total:s.pairs.length,ready:s.pairs.reduce((n,p)=>n+[p.a,p.b].filter(id=>s.players[id].ready).length,0),learners:s.pairs.length*2,finished:s.pairs.filter(pair=>visible&&[pair.a,pair.b].every(id=>(s.phase==='paused'?s.pausedAt:now)>=(s.replayAt??Infinity)+(s.players[id].result?.frames.length??Infinity)*(s.replayStepMs||650))).length},me:id,preview:s.preview};}
module.exports={selectPlayers,create,start,tick,action,pause,view,avatarForGender,syncRosterAvatars};
