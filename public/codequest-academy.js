(() => {
 'use strict';
 const C=CodeQuestLab, curriculum=CodeQuestCurriculum,$=id=>document.getElementById(id);
 const node=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;};
 const button=(text,handler,cls='secondary')=>{const b=node('button',text,cls);b.type='button';b.onclick=handler;return b;};
 const mem=new Map();
 const read=key=>{try{return localStorage.getItem(key)??mem.get(key)??null;}catch{return mem.get(key)??null;}};
 const write=(key,value)=>{mem.set(key,value);try{localStorage.setItem(key,value);}catch{}};
 const completeKey=id=>'cq-academy:complete:'+id;
 const islandCount=m=>[0,1,2].filter(i=>read(`cq-academy:island:${m.grade}:${m.topic}:${i}`)==='1').length;
 const done=m=>m.kind==='island'?islandCount(m)===3:read(completeKey(m.id))==='1';
 const reduceMotion=matchMedia('(prefers-reduced-motion: reduce)');
 let grade=2,lesson=null,program={start:[],signal:[]},target=['start'],running=false,runToken=0,sandboxEvents=[],sandboxRun=null,boardScene=null,actor=null,visited=new Set(),predictionFields=[];
 const coordinates=(x,y)=>String.fromCharCode(65+x)+(y+1);
 function setURL(m,replace=false){const url=new URL(location.href);url.searchParams.set('grade',grade);if(m)url.searchParams.set('mission',m.id);else url.searchParams.delete('mission');history[replace?'replaceState':'pushState']({},'',url);}
 function initial(){const p=new URLSearchParams(location.search),g=Number(p.get('grade'));grade=curriculum.grades.includes(g)?g:2;const id=p.get('mission'),m=id==='sandbox'?curriculum.sandbox:curriculum.path(grade).find(l=>l.id===id&&l.kind!=='island');if(m)open(m,false);else hub(false);}
 function hub(update=true){stop();lesson=null;$('hub').hidden=false;$('workshop').hidden=true;if(update)setURL(null);renderHub();}
 function renderHub(){
  $('grades').replaceChildren();for(const g of curriculum.grades){const b=button('',()=>{grade=g;hub();},'');b.append(node('b','Grade '+g),node('span',curriculum.gradeInfo[g].name));b.setAttribute('aria-current',String(grade===g));$('grades').append(b);}
  const info=curriculum.gradeInfo[grade],path=curriculum.path(grade),count=path.filter(done).length;
  $('gradeTitle').textContent=`Grade ${grade} · ${info.name}`;$('gradeIntro').textContent=info.intro;
  $('progressLabel').textContent=`${count} of ${path.length} missions complete`;$('progressBar').max=path.length;$('progressBar').value=count;
  $('path').replaceChildren();for(const m of path){const card=node('article',undefined,'mission-card'),meta=node('div',undefined,'meta');
   meta.append(node('span',curriculum.strands[m.strand]),node('span',done(m)?'✓ Complete':m.kind==='island'?islandCount(m)+' / 3 islands':'',done(m)?'completed':''));card.append(meta,node('h3',m.title),node('p',m.description));
   if(m.kind==='island'){const a=node('a',done(m)?'Practise again →':'Explore islands →');a.href=m.href;card.append(a);}else card.append(button(done(m)?'Practise again →':'Open mission →',()=>open(m),''));$('path').append(card);
  }
 }
 function fresh(){return {start:[],signal:[]};}
 function allowedHandlers(){return lesson.handlers||['start'];}
 function loadDraft(){try{const raw=JSON.parse(read('cq-academy:draft:'+lesson.id)||'null');if(raw){const p=C.normalize(raw,lesson.allowed);for(const e of C.events)if(!allowedHandlers().includes(e))p[e]=[];return p;}}catch{}return fresh();}
 function saveDraft(){if(lesson&&lesson.kind!=='predict')write('cq-academy:draft:'+lesson.id,JSON.stringify(program));}
 function open(m,update=true){stop();lesson=m;program=loadDraft();target=['start'];sandboxEvents=[];sandboxRun=null;
  $('hub').hidden=true;$('workshop').hidden=false;if(update)setURL(m);$('missionTitle').textContent=m.title;$('missionStrand').textContent=curriculum.strands[m.strand]||'Programming';$('missionGoal').textContent=m.goal;$('missionStatus').textContent=m.kind!=='sandbox'&&done(m)?'✓ Complete':'';
  $('editor').hidden=m.kind==='predict';$('prediction').hidden=m.kind!=='predict';$('resetCode').hidden=m.kind==='predict';$('sandboxControls').hidden=m.kind!=='sandbox';$('sendGreen').disabled=$('sendRed').disabled=true;
  $('run').textContent=m.kind==='predict'?'Check predictions':m.kind==='sandbox'?'▶ Launch program':'▶ Run & test';$('run').disabled=false;$('next').hidden=true;
  clearFeedback(m.kind==='predict'?'Choose both squares, then check your predictions.':m.kind==='sandbox'?'Launch your program, then send an input signal.':'Build your program, then run a test.');
  setupBoard(m.scenarios[0],0);if(m.kind==='predict')renderPrediction();else renderEditor();window.scrollTo({top:0,behavior:'instant'});
 }
 function clearFeedback(text){$('result').className='result';$('result').textContent=text;$('testResults').replaceChildren();$('next').hidden=true;}
 function result(text,kind){$('result').className='result'+(kind?' '+kind:'');$('result').textContent=text;}
 function getList(path){return path.reduce((obj,key)=>obj[key],program);}
 function isTarget(path){return JSON.stringify(target)===JSON.stringify(path);}
 function labelTarget(path){if(path.length===1)return path[0]==='start'?'When launched':'When a signal arrives';return 'the '+(path.at(-1)==='otherwise'?'otherwise':'inner')+' blocks';}
 function blockCount(list){return list.reduce((n,b)=>n+1+blockCount(b.body||[])+blockCount(b.otherwise||[]),0);}
 function setTarget(path){target=path;renderEditor();$('palette').querySelector('button')?.focus({preventScroll:true});}
 function add(op){if(running)return;const depth=(target.length-1)/2;if((op==='repeat'||op==='if')&&depth>=3){result('Choose a shallower place for this control block.','error');return;}
  if(blockCount(program.start)+blockCount(program.signal)>=48){result('Use up to 48 blocks. Remove a block before adding another.','error');return;}
  try{const block=C.make(op);if(op==='if'&&lesson.branches?.length&&!lesson.branches.some(v=>v.startsWith('clear:')))block.test='green';getList(target).push(block);changed();}catch(e){result(e.message,'error');}
 }
 function changed(){stop();saveDraft();sandboxEvents=[];sandboxRun=null;$('sendGreen').disabled=$('sendRed').disabled=true;clearFeedback('Code updated. Run a test to see what happens.');renderEditor();setupBoard(lesson.scenarios[0],0);}
 function editParam(){stop();saveDraft();sandboxEvents=[];sandboxRun=null;$('sendGreen').disabled=$('sendRed').disabled=true;clearFeedback('Code updated. Run a test to see what happens.');setupBoard(lesson.scenarios[0],0);}
 function select(values,current,change,label){const el=node('select');el.setAttribute('aria-label',label);for(const [value,name] of values)el.add(new Option(name,String(value)));el.value=String(current);el.onchange=()=>change(el.value);return el;}
 function field(b){const input=node('input');input.type='number';input.min=-20;input.max=20;input.step=1;input.value=b.value;input.setAttribute('aria-label','Number');input.onchange=()=>{const value=Number(input.value);b.value=Number.isFinite(value)?Math.max(-20,Math.min(20,Math.round(value))):0;input.value=b.value;editParam();};return input;}
 function targetButton(path){const b=button('Add blocks here',()=>setTarget(path),'target');b.setAttribute('aria-pressed',String(isTarget(path)));return b;}
 function listView(list,path){const ul=node('ol',undefined,'block-list');if(!list.length)ul.append(node('li','No blocks yet. Select “Add blocks here”, then choose a block.','empty'));
  list.forEach((b,index)=>{const current=[...path,index],li=node('li',undefined,'block '+C.ops[b.op].group);li.dataset.path=JSON.stringify(current);const row=node('div',undefined,'block-title');row.append(node('span',String(index+1)+'.','ordinal'),node('span',C.ops[b.op].name));
   if(b.op==='repeat')row.append(select([2,3,4,5,6].map(n=>[n,n+' times']),b.count,v=>{b.count=Number(v);editParam();},'Repeat count'));
   if(b.op==='lamp')row.append(select([['true','On'],['false','Off']],b.value,v=>{b.value=v==='true';editParam();},'Beacon state'));
   if(b.op==='if'){row.append(select(Object.entries(C.tests),b.test,v=>{b.test=v;editParam();renderEditor();},'Condition'));if(b.test==='threshold')row.append(field(b));}
   if(['set','change'].includes(b.op))row.append(field(b));
   const actions=node('div',undefined,'block-actions');for(const [icon,title,dy] of [['↑','Move block earlier',-1],['↓','Move block later',1]]){const control=button(icon,()=>{[list[index],list[index+dy]]=[list[index+dy],list[index]];target=[path[0]];changed();},'');control.setAttribute('aria-label',title);control.disabled=index+dy<0||index+dy>=list.length;actions.append(control);}
   const remove=button('×',()=>{list.splice(index,1);target=[path[0]];changed();},'');remove.setAttribute('aria-label','Remove '+C.ops[b.op].name);actions.append(remove);row.append(actions);li.append(row);
   for(const [key,name] of b.op==='repeat'?[['body','Repeat these blocks']]:b.op==='if'?[['body','If true'],['otherwise','Otherwise']]:[]){const sub=node('div',undefined,'nested'),head=node('div'),p=[...current,key];head.append(node('span',name),targetButton(p));sub.append(head,listView(b[key],p));li.append(sub);}ul.append(li);
  });return ul;}
 function renderEditor(){const palette=$('palette'),focused=document.activeElement?.dataset?.op;palette.replaceChildren();for(const op of lesson.allowed){const b=button('+ '+C.ops[op].name,()=>add(op),'block-picker '+C.ops[op].group);b.dataset.op=op;b.disabled=running;palette.append(b);}
  $('insertHelp').textContent='Adding blocks to: '+labelTarget(target)+'.';$('scripts').replaceChildren();for(const e of allowedHandlers()){const box=node('section',undefined,'script'),head=node('div',undefined,'script-header');head.append(node('span',e==='start'?'▶ When launched':'◉ When a signal arrives'),targetButton([e]));box.append(head,listView(program[e],[e]));$('scripts').append(box);}
  $('editor').inert=running;$('resetCode').disabled=running;if(focused)palette.querySelector(`[data-op="${focused}"]`)?.focus({preventScroll:true});
 }
 function renderPrediction(){const wrap=$('prediction');wrap.replaceChildren();predictionFields=[];lesson.programs.forEach((p,i)=>{const card=node('section',undefined,'prediction-card');card.append(node('h3',i===0?'Original program':'Edited program'));const list=node('ol');p.start.forEach((b,j)=>{const item=node('li',C.ops[b.op].name,i===1&&b.op!==lesson.programs[0].start[j].op?'changed':'');list.append(item);});card.append(list);const label=node('label','Predict the final square');const choices=[['','Choose a square']];for(let y=0;y<5;y++)for(let x=0;x<5;x++)choices.push([`${x},${y}`,coordinates(x,y)]);const field=select(choices,'',()=>clearFeedback('Choose both squares, then check your predictions.'),'Final square of '+(i===0?'original':'edited')+' program');label.append(field);predictionFields.push(field);card.append(label);wrap.append(card);});}
 function setupBoard(s,index){boardScene=s;visited=new Set();const board=$('board'),size=s.size||5;board.style.gridTemplateColumns=`repeat(${size},minmax(0,1fr))`;board.replaceChildren();for(let y=0;y<size;y++)for(let x=0;x<size;x++){const tile=node('div',undefined,'tile');tile.dataset.cell=`${x},${y}`;tile.append(node('small',coordinates(x,y)));if((s.rocks||[]).some(r=>r[0]===x&&r[1]===y)){const rock=node('img');rock.src='/assets/codequest/rock.svg';rock.alt='';tile.append(rock);}if(s.expect?.x===x&&s.expect?.y===y)tile.classList.add('flag');
   if(s.visits?.some(([a,b])=>a===x&&b===y))tile.classList.add('checkpoint');
   if(x===size-1&&y===0&&lesson.allowed.includes('lamp')){const beacon=node('span',undefined,'scene-beacon');beacon.setAttribute('aria-hidden','true');beacon.append(node('i'),node('i'),node('i'));tile.append(beacon);}board.append(tile);}
  actor=node('div',undefined,'explorer');actor.style.width=actor.style.height=100/size+'%';const avatar=node('img');avatar.src='/assets/codequest/assessment-pirate.svg';avatar.alt='';actor.append(avatar,node('span','→','facing'));board.append(actor);
  const [x,y,d]=s.start||[0,2,1];draw({x,y,d,lamp:!!s.lamp,counter:s.counter??0,signal:null});$('scenarioLabel').textContent=lesson.kind==='sandbox'?'Free play':lesson.kind==='predict'?'Predict first':`Test ${index+1} of ${lesson.scenarios.length}`;$('scenarioHint').textContent=s.expect?.x!==undefined&&s.expect?.y!==undefined? (s.visits?.length?'Visit the four ringed squares. The flag marks the final square.':'The flag marks the required final square. The arrow shows the explorer’s direction.'):'Use the beacon and counter to observe the program’s output.';
 }
 function draw(frame){const size=boardScene.size||5;actor.style.left=frame.x*100/size+'%';actor.style.top=frame.y*100/size+'%';actor.lastChild.textContent=['↑','→','↓','←'][frame.d];$('lamp').classList.toggle('on',frame.lamp);$('board').querySelector('.scene-beacon')?.classList.toggle('on',frame.lamp);$('lampText').textContent=frame.lamp?'On':'Off';$('counter').textContent=String(frame.counter);$('signal').textContent=frame.signal?frame.signal[0].toUpperCase()+frame.signal.slice(1):'None';$('board').setAttribute('aria-label',`Explorer at ${coordinates(frame.x,frame.y)}, facing ${['up','right','down','left'][frame.d]}; beacon ${frame.lamp?'on':'off'}; counter ${frame.counter}.`);if(frame.op==='move'){const key=`${frame.x},${frame.y}`;if(!visited.has(key)){visited.add(key);$('board').querySelector(`[data-cell="${key}"]`)?.classList.add('visited');}}
  $('scripts').querySelectorAll('.active').forEach(el=>el.classList.remove('active'));if(frame.path){const key=JSON.stringify(frame.path);for(const el of $('scripts').querySelectorAll('[data-path]'))if(el.dataset.path===key){el.classList.add('active');break;}}
 }
 function lock(value){running=value;$('run').disabled=value;$('stop').disabled=!value;$('editor').inert=value;$('prediction').inert=value;$('testResults').inert=value;$('resetCode').disabled=value;$('sendGreen').disabled=$('sendRed').disabled=value||!sandboxEvents.length;}
 function stop(){++runToken;if(running){lock(false);$('scripts').querySelectorAll('.active').forEach(el=>el.classList.remove('active'));}}
 async function animate(frames,token){const delay=reduceMotion.matches?0:Math.max(22,Math.min(240,Math.floor(4500/Math.max(frames.length,1))));for(const f of frames){if(token!==runToken)return false;draw(f);if(delay)await new Promise(r=>setTimeout(r,delay));}return token===runToken;}
 function markComplete(){write(completeKey(lesson.id),'1');$('missionStatus').textContent='✓ Complete';$('next').hidden=false;}
 async function runMission(){if(running)return;clearFeedback('Testing your program…');const token=++runToken;lock(true);
  try{
   if(lesson.kind==='predict'){const answers=predictionFields.map(el=>el.value);if(answers.some(v=>!v)){result('Choose both squares before checking.','error');return;}
    const correct=C.predict(lesson,answers);const runs=lesson.programs.map(p=>C.run(p,lesson.scenarios[0],lesson.allowed));
    result(correct?'Both predictions are correct! Watch the difference.':'Compare your predictions with the actual routes.','');
    for(let i=0;i<runs.length;i++){setupBoard(lesson.scenarios[0],0);$('scenarioLabel').textContent=i===0?'Original program':'Edited program';if(!await animate(runs[i].frames,token))return;const actual=runs[i].state;const item=node('li',`${i===0?'Original':'Edited'}: ${coordinates(actual.x,actual.y)}`,answers[i]===`${actual.x},${actual.y}`?'pass':'fail');$('testResults').append(item);}
    if(correct){result('Correct! Changing one turn changed the final square.','success');markComplete();}else result('Try again. Think about the direction after the changed turn.','error');return;
   }
   if(lesson.kind==='sandbox'){sandboxEvents=[{type:'start'}];sandboxRun=null;await runSandbox(token,false);return;}
   const outcome=C.check(lesson,program),i=Math.max(0,outcome.runs.length-1);setupBoard(lesson.scenarios[i],i);
   if(!await animate(outcome.runs[i].frames,token))return;
   outcome.runs.forEach((r,j)=>{const passed=!r.error&&Object.entries(lesson.scenarios[j].expect||{}).every(([k,v])=>r.state[k]===v)&&!(lesson.scenarios[j].checkpoints||[]).some((g,n)=>Object.entries(g).some(([k,v])=>r.snapshots[n]?.[k]!==v))&&!(lesson.scenarios[j].visits||[]).some(([x,y])=>!r.frames.some(f=>f.op==='move'&&f.x===x&&f.y===y));const item=node('li',undefined,passed?'pass':'fail');item.append(node('span',`Test ${j+1}: ${passed?'goal reached':'try again'}`));if(outcome.runs.length>1)item.append(button('Replay',()=>replayTest(r,j),'replay-test'));$('testResults').append(item);});
   result(outcome.message,outcome.complete?'success':'error');if(outcome.complete)markComplete();
  }catch(e){if(token===runToken)result(e.message,'error');}finally{if(token===runToken)lock(false);}
 }
 async function replayTest(r,index){if(running)return;const token=++runToken;lock(true);try{setupBoard(lesson.scenarios[index],index);await animate(r.frames,token);}finally{if(token===runToken)lock(false);}}
 async function runSandbox(token,incremental){const s={...lesson.scenarios[0],events:sandboxEvents},r=C.run(program,s,lesson.allowed);if(!incremental||!sandboxRun)setupBoard(s,0);const frames=incremental&&sandboxRun?r.frames.slice(sandboxRun.frames.length):r.frames;if(!await animate(frames,token))return;sandboxRun=r;result(r.error||'Program ran. Send another signal or edit your code.',r.error?'error':'success');if(r.error)sandboxEvents=[];}
 async function sendSignal(value){if(running||!sandboxEvents.length)return;if(sandboxEvents.length>=12){result('Launch again to start a fresh test.','error');return;}sandboxEvents.push({type:'signal',value});const token=++runToken;lock(true);try{await runSandbox(token,true);}catch(e){if(token===runToken)result(e.message,'error');}finally{if(token===runToken)lock(false);}}
 $('sandbox').onclick=()=>open(curriculum.sandbox);$('back').onclick=()=>hub();$('run').onclick=runMission;$('stop').onclick=()=>{stop();result('Test stopped. Your code is unchanged.','');sandboxEvents=[];sandboxRun=null;$('sendGreen').disabled=$('sendRed').disabled=true;};$('sendGreen').onclick=()=>sendSignal('green');$('sendRed').onclick=()=>sendSignal('red');
 $('resetCode').onclick=()=>{if(!blockCount(program.start)&&!blockCount(program.signal))return;if(confirm('Reset this mission’s code? Your completed missions will stay saved.')){program=fresh();target=['start'];changed();}};
 $('next').onclick=()=>{const path=curriculum.path(grade),i=path.findIndex(m=>m.id===lesson.id),next=path[i+1];if(next?.kind==='island')location.href=next.href;else if(next)open(next);else hub();};
 window.addEventListener('popstate',initial);window.addEventListener('pageshow',()=>{if(!lesson)renderHub();});window.addEventListener('storage',()=>{if(!lesson)renderHub();});document.addEventListener('visibilitychange',()=>{if(document.hidden&&running){stop();result('Test paused. Run again to restart.','');sandboxRun=null;sandboxEvents=[];$('sendGreen').disabled=$('sendRed').disabled=true;}});
 initial();
})();
