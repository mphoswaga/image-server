/* CodeQuest's local, bounded event-driven interpreter. Learner programs are
   data, never JavaScript. The treasure-duel interpreter is deliberately separate. */
(function(root,factory){if(typeof module==='object')module.exports=factory();else root.CodeQuestLab=factory();})(typeof globalThis!=='undefined'?globalThis:this,()=>{
 'use strict';
 const events=['start','signal'];
 const directions=[[0,-1],[1,0],[0,1],[-1,0]];
 const ops={move:{name:'Move forward',group:'motion'},left:{name:'Turn left',group:'motion'},right:{name:'Turn right',group:'motion'},
  lamp:{name:'Set beacon',group:'output'},repeat:{name:'Repeat',group:'control'},if:{name:'If / otherwise',group:'control'},
  set:{name:'Set counter',group:'data'},change:{name:'Change counter',group:'data'}};
 const tests={clear:'Path ahead is clear',green:'Signal is green',threshold:'Counter is at least'};
 const integer=(v,min,max)=>Number.isInteger(v)&&v>=min&&v<=max;
 const make=(op)=>{if(!Object.hasOwn(ops,op))throw Error('Choose a valid block.');return ({lamp:{op,value:true},repeat:{op,count:3,body:[]},if:{op,test:'clear',value:3,body:[],otherwise:[]},set:{op,value:0},change:{op,value:1}})[op]||{op};};
 const clone=v=>JSON.parse(JSON.stringify(v));
 function normalize(program,allowed=Object.keys(ops)){
  if(!program||typeof program!=='object'||Array.isArray(program)||Object.keys(program).some(k=>!events.includes(k)))throw Error('Choose a valid event.');
  let count=0;
  function walk(list,depth){
   if(!Array.isArray(list)||depth>3)throw Error('Use at most three levels of blocks.');
   return list.map(b=>{
    if(!b||!Object.hasOwn(ops,b.op)||!allowed.includes(b.op))throw Error('That block is not available in this lesson.');
    if(++count>48)throw Error('Use up to 48 blocks in your program.');
    if(b.op==='lamp'){if(typeof b.value!=='boolean')throw Error('Set the beacon on or off.');return {op:b.op,value:b.value};}
    if(b.op==='set'||b.op==='change'){if(!integer(b.value,-20,20))throw Error('Choose a whole number from −20 to 20.');return {op:b.op,value:b.value};}
    if(b.op==='repeat'){if(!integer(b.count,2,6))throw Error('Repeat 2–6 times.');return {op:b.op,count:b.count,body:walk(b.body,depth+1)};}
    if(b.op==='if'){if(!Object.hasOwn(tests,b.test))throw Error('Choose a condition.');if(b.test==='threshold'&&!integer(b.value,-20,20))throw Error('Choose a whole number from −20 to 20.');return {op:b.op,test:b.test,value:b.test==='threshold'?b.value:0,body:walk(b.body,depth+1),otherwise:walk(b.otherwise,depth+1)};}
    return {op:b.op};
   });
  }
  return Object.fromEntries(events.map(e=>[e,walk(program[e]??[],0)]));
 }
 function run(program,scenario={},allowed){
  const p=normalize(program,allowed),size=scenario.size||5,[x,y,d]=scenario.start||[0,2,1],rocks=scenario.rocks||[];
  const state={x,y,d,counter:scenario.counter??0,lamp:!!scenario.lamp,signal:null};
  const frames=[],snapshots=[],executed=new Set(),branches=new Set();let actions=0,error='',loopGroup=false;
  const frame=(path,op)=>frames.push({...state,path,op});
  const clear=()=>{const [dx,dy]=directions[state.d],nx=state.x+dx,ny=state.y+dy;return nx>=0&&ny>=0&&nx<size&&ny<size&&!rocks.some(r=>r[0]===nx&&r[1]===ny);};
  function walk(list,prefix){for(const [i,b] of list.entries()){
   if(error)return;const path=[...prefix,i];if(++actions>180){error='Program stopped: too many actions in this test.';frame(path,'limit');return;}
   if(b.op!=='repeat')executed.add(b.op);
   if(b.op==='move'){if(!clear()){error='The explorer met a rock or the edge. Check the path before moving.';frame(path,'blocked');return;}const [dx,dy]=directions[state.d];state.x+=dx;state.y+=dy;}
   else if(b.op==='left')state.d=(state.d+3)%4;
   else if(b.op==='right')state.d=(state.d+1)%4;
   else if(b.op==='lamp')state.lamp=b.value;
   else if(b.op==='set')state.counter=b.value;
   else if(b.op==='change')state.counter+=b.value;
   else if(b.op==='repeat'){
    frame(path,'repeat');let activeIterations=0;
    for(let n=0;n<b.count&&!error;n++){
     const before=frames.length;walk(b.body,[...path,'body']);
     const simple=frames.slice(before).filter(f=>['move','left','right','lamp','set','change'].includes(f.op));
     if(simple.length)activeIterations++;
     if(new Set(simple.map(f=>f.op)).size>=2)loopGroup=true;
    }
    if(activeIterations>=2)executed.add('repeat');continue;
   }
   else if(b.op==='if'){const yes=b.test==='clear'?clear():b.test==='green'?state.signal==='green':state.counter>=b.value;branches.add(b.test+':'+yes);frame(path,yes?'then':'otherwise');walk(yes?b.body:b.otherwise,[...path,yes?'body':'otherwise']);continue;}
   frame(path,b.op);
  }}
  frame(null,'reset');
  const sequence=scenario.events||[{type:'start'}];
  if(sequence.length>12)throw Error('Use at most 12 input events per test.');
  for(const event of sequence){if(error)break;if(!events.includes(event?.type)||event.type==='signal'&&!['green','red'].includes(event.value))throw Error('Invalid input event.');
   if(event.type==='signal')state.signal=event.value;frame(null,event.type);walk(p[event.type],[event.type]);snapshots.push({...state});
  }
  return {state:{...state},frames,snapshots,executed:[...executed],branches:[...branches],loopGroup,error,actions};
 }
 const matches=(state,wanted)=>!!state&&Object.entries(wanted||{}).every(([k,v])=>state[k]===v);
 function check(mission,program){
  const runs=[];
  for(const scenario of mission.scenarios){
   const result=run(program,scenario,mission.allowed);runs.push(result);
   if(result.error)return {complete:false,message:result.error,runs};
   if(!matches(result.state,scenario.expect)||scenario.checkpoints?.some((goal,i)=>!matches(result.snapshots[i],goal)))return {complete:false,message:scenario.feedback||'Not quite yet. Check the goal and test your code again.',runs};
   if(scenario.visits?.some(([x,y])=>!result.frames.some(f=>f.op==='move'&&f.x===x&&f.y===y)))return {complete:false,message:'The route ends correctly, but it must visit every marked point.',runs};
  }
  const used=new Set(runs.flatMap(r=>r.executed)),branches=new Set(runs.flatMap(r=>r.branches));
  if(mission.requires?.some(op=>!used.has(op)))return {complete:false,message:'The result works! Now use '+mission.requires.filter(op=>!used.has(op)).map(op=>ops[op].name).join(' and ')+' so you practise this skill.',runs};
  if(mission.requiresGroup&&!runs.some(r=>r.loopGroup))return {complete:false,message:'Put a group of different actions inside Repeat.',runs};
  if(mission.branches?.some(b=>!branches.has(b)))return {complete:false,message:'Use a decision that actually tests both possible outcomes.',runs};
  return {complete:true,message:'Mission complete! Your program passed every test.',runs};
 }
 function predict(mission,answers){const endpoints=mission.programs.map(p=>run(p,mission.scenarios[0],mission.allowed).state);return endpoints.every((s,i)=>answers[i]===`${s.x},${s.y}`);}
 return {ops,events,tests,make,clone,normalize,run,check,predict};
});
