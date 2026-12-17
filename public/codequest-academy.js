(() => {
 'use strict';
 const G=CodeQuestGuide,C=CodeQuestLab, curriculum=CodeQuestCurriculum,$=id=>document.getElementById(id);
 const node=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;};
 const button=(text,handler,cls='secondary')=>{const b=node('button',text,cls);b.type='button';b.onclick=handler;return b;};
 const Finn=window.CaptainFinn;
 const greeting=Finn.create(()=>{
  const next=curriculum.path(grade).find(m=>!done(m));
  const tips=['My arrow shows which way I’ll move. Try Learn to play!',next?'Your next Grade '+grade+' adventure is “'+next.title+'”.':'All missions complete! Try building your own route in Open workshop.','Turn left or right to change where I face. My boots stay on the same square!'];
  $('finnTip').textContent=tips[tip++%tips.length];
 });
 let tip=0;
 greeting.setAttribute('aria-label','Ask Captain Finn for a tip');
 $('meetFinn').replaceWith(greeting);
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
  tip=0;$('finnTip').textContent='Ahoy! I’m Captain Finn. Tap me for a tip or choose your grade below.';
  Finn.react(greeting,'hello');
  $('grades').replaceChildren();for(const g of curriculum.grades){const b=button('',()=>{grade=g;hub();},'');b.append(node('b','Grade '+g),node('span',curriculum.gradeInfo[g].name));b.setAttribute('aria-current',String(grade===g));$('grades').append(b);}
  const info=curriculum.gradeInfo[grade],path=curriculum.path(grade),count=path.filter(done).length;
  const upcoming=path.find(m=>!done(m));
  $('gradeTitle').textContent=`Grade ${grade} · ${info.name}`;$('gradeIntro').textContent=info.intro;
  $('progressLabel').textContent=`${count} of ${path.length} missions complete`;$('progressBar').max=path.length;$('progressBar').value=count;
  $('path').replaceChildren();for(const m of path){const card=node('article',undefined,'mission-card'),meta=node('div',undefined,'meta');
   if(m===upcoming)card.classList.add('recommended');
   meta.append(node('span',curriculum.strands[m.strand]),node('span',done(m)?'✓ Complete':m.kind==='island'?islandCount(m)+' / 3 islands':'',done(m)?'completed':''));card.append(meta,node('h3',m.title),node('p',m.description));
   if(m.kind==='island'){const a=node('a',done(m)?'Practise again →':m===upcoming?(islandCount(m)?'Continue →':'Start here →'):'Explore islands →');a.href=m.href;card.append(a);}else card.append(button(done(m)?'Practise again →':m===upcoming?(read('cq-academy:draft:'+m.id)?'Continue →':'Start here →'):'Open mission →',()=>open(m),''));$('path').append(card);
  }
 }
 let undoStack=[],lastDraft='';
 function fresh(){return {start:[],signal:[]};}
 function allowedHandlers(){return lesson.handlers||['start'];}
 function loadDraft(){try{const raw=JSON.parse(read('cq-academy:draft:'+lesson.id)||'null');if(raw){const p=C.normalize(raw,lesson.allowed);for(const e of C.events)if(!allowedHandlers().includes(e))p[e]=[];return p;}}catch{}return G.safe(lesson)?G.starter():fresh();}
 function saveDraft(){
  if(!lesson||lesson.kind==='predict')return;
  const current=JSON.stringify(program);
  if(current!==lastDraft&&lastDraft){undoStack.push(lastDraft);if(undoStack.length>40)undoStack.shift();}
  lastDraft=current;$('undo').hidden=!undoStack.length;
  write('cq-academy:draft:'+lesson.id,current);
 }
 function coach(){
  $('helpText').textContent=G.hint(lesson,program);
  $('tryStarter').hidden=!G.safe(lesson)||(program.start.length===1&&program.start[0].op==='if'&&program.start[0].test==='clear');
 }
 $('tryStarter').onclick=()=>{program=G.starter();target=[];changed();};
 $('undo').onclick=()=>{if(!undoStack.length||running)return;lastDraft=undoStack.pop();program=JSON.parse(lastDraft);target=['start'];changed();};
 function previewCases(){
  const group=$('cases');group.replaceChildren();group.hidden=lesson.scenarios.length<2;
  lesson.scenarios.forEach((s,i)=>{
   const choice=button(G.caseName(lesson,i),()=>{
    if(running)return;
    setupBoard(s,i);
    result('Starting board. Run your code to test both situations.');
   },'case-choice');
   group.append(choice);
  });
 }

 function open(m,update=true){stop();lock(false);lesson=m;program=loadDraft();undoStack=[];lastDraft=JSON.stringify(program);$('undo').hidden=true;
  $('demo').hidden=!G.safe(m);$('workshop').classList.toggle('safe',G.safe(m));
  $('lampReadout').hidden=!m.allowed.includes('lamp');
  $('counter').parentElement.parentElement.hidden=!m.allowed.includes('set');
  $('signal').parentElement.parentElement.hidden=!m.handlers?.includes('signal');
  $('lampReadout').parentElement.hidden=!m.allowed.includes('lamp')&&!m.handlers?.includes('signal');
  previewCases();coach();target=G.safe(m)?[]:['start'];sandboxEvents=[];sandboxRun=null;
  $('hub').hidden=true;$('workshop').hidden=false;if(update)setURL(m);$('missionTitle').textContent=m.title;$('missionStrand').textContent=curriculum.strands[m.strand]||'Programming';$('missionGoal').textContent=G.safe(m)?'Write one program for both paths. Walk to the flag if the way is clear. If there’s a rock, stay still and light the beacon.':m.goal;$('missionStatus').textContent=m.kind!=='sandbox'&&done(m)?'✓ Complete':'';
  $('editor').hidden=m.kind==='predict';$('prediction').hidden=m.kind!=='predict';$('resetCode').hidden=m.kind==='predict';$('sandboxControls').hidden=m.kind!=='sandbox';$('sendGreen').disabled=$('sendRed').disabled=true;
  $('runFromEditor').textContent=m.kind==='predict'?'Check my choices':m.kind==='sandbox'?'▶ Try on island':'▶ Test on island';
  $('run').textContent=m.kind==='predict'?'Check predictions':m.kind==='sandbox'?'▶ Launch program':'▶ Run & test';$('run').disabled=false;$('next').hidden=true;
  clearFeedback(m.kind==='predict'?'Choose both squares, then check your predictions.':m.kind==='sandbox'?'Launch your program, then send an input signal.':'');
  setupBoard(m.scenarios[0],0);if(m.kind==='predict')renderPrediction();else renderEditor();window.scrollTo({top:0,behavior:'instant'});
 }
 function clearFeedback(text){$('result').className='result';$('result').textContent=text;$('testResults').replaceChildren();$('next').hidden=true;}
 function result(text,kind){if(kind&&actor)Finn.react(actor.firstChild,kind);$('result').className='result'+(kind?' '+kind:'');$('result').textContent=text;}
 function getList(path){return path.reduce((obj,key)=>obj[key],program);}
 function isTarget(path){return JSON.stringify(target)===JSON.stringify(path);}
 function blockCount(list){return list.reduce((n,b)=>n+1+blockCount(b.body||[])+blockCount(b.otherwise||[]),0);}
 function setTarget(path){target=isTarget(path)?[]:path;renderEditor();const box=$('scripts').querySelector('[data-slots="'+path.join('-')+'"]');box?.querySelector(isTarget(path)?':scope > .palette button':':scope > div > .target')?.focus({preventScroll:true});}
 function add(op,path){target=path;if(running)return;const depth=(target.length-1)/2;if((op==='repeat'||op==='if')&&depth>=3){result('Choose a shallower place for this control block.','error');return;}
  if(blockCount(program.start)+blockCount(program.signal)>=48){result('Use up to 48 blocks. Remove a block before adding another.','error');return;}
  try{const block=C.make(op);if(op==='if'&&lesson.branches?.length&&!lesson.branches.some(v=>v.startsWith('clear:')))block.test='green';getList(target).push(block);
   if((G.safe(lesson)&&path.length>1)||op==='if'||op==='repeat')target=[];
   if(lesson.allowed.length>5&&(op==='repeat'||op==='if'))target=[...path,getList(path).length-1,'body'];
   changed();
   const box=$('scripts').querySelector('[data-slots="'+path.join('-')+'"]');
   (box?.querySelector(':scope > .palette [data-op="'+op+'"]')||box?.querySelector(':scope > div > .target'))?.focus({preventScroll:true});}catch(e){result(e.message,'error');}
 }
 function changed(){stop();saveDraft();sandboxEvents=[];sandboxRun=null;$('sendGreen').disabled=$('sendRed').disabled=true;clearFeedback('');renderEditor();setupBoard(lesson.scenarios[0],0);}
 function editParam(){stop();saveDraft();coach();sandboxEvents=[];sandboxRun=null;$('sendGreen').disabled=$('sendRed').disabled=true;clearFeedback('');setupBoard(lesson.scenarios[0],0);}
 function select(values,current,change,label){const el=node('select');el.setAttribute('aria-label',label);for(const [value,name] of values)el.add(new Option(name,String(value)));el.value=String(current);el.onchange=()=>change(el.value);return el;}
 function field(b){const input=node('input');input.type='number';input.min=-20;input.max=20;input.step=1;input.value=b.value;input.setAttribute('aria-label','Number');input.onchange=()=>{const value=Number(input.value);b.value=Number.isFinite(value)?Math.max(-20,Math.min(20,Math.round(value))):0;input.value=b.value;editParam();};return input;}
 function slot(box,heading,path,list){
  box.dataset.slots=path.join('-');
  const head=node('div',undefined,path.length===1?'script-header':'branch-header');
  head.append(node('span',heading));
  const expanded=isTarget(path)||(!list.length&&(lesson.allowed.length<=5||path.length===1));
  const canToggle=list.length||lesson.allowed.length>5&&path.length>1;
  if(canToggle){
   const toggle=button(expanded?'Hide blocks':'+ Add block',()=>setTarget(path),'target');
   toggle.setAttribute('aria-expanded',String(expanded));head.append(toggle);
  }
  box.append(head,listView(list,path));
  if(expanded){
   const choices=node('div',undefined,'palette');
   choices.setAttribute('role','group');choices.setAttribute('aria-label',heading.replace(/^[▶◉] /,'')+' actions');
   const simple=G.safe(lesson)&&path.length===3&&path[1]===0&&program.start[0]?.test==='clear';
   for(const op of lesson.allowed){
    if(path.length>=7&&['repeat','if'].includes(op))continue;
    if(simple&&op==='if')continue;
    const b=button('+ '+C.ops[op].name,()=>add(op,path),'block-picker '+C.ops[op].group);
    b.title=({move:'Go one square in the direction of the arrow',left:'Turn a quarter turn left without moving',right:'Turn a quarter turn right without moving',lamp:'Switch the lighthouse light on or off',set:'Replace the number in the counter',change:'Add to the current number, or subtract with a negative value',if:'Choose between two sets of actions',repeat:'Run the actions inside several times'})[op];
    b.dataset.op=op;choices.append(b);
   }
   box.append(choices);
  }
 }
 function listView(list,path){const ul=node('ol',undefined,'block-list');
  list.forEach((b,index)=>{const current=[...path,index],li=node('li',undefined,'block '+C.ops[b.op].group);li.dataset.path=JSON.stringify(current);const row=node('div',undefined,'block-title');row.append(node('span',String(index+1)+'.','ordinal'),node('span',C.ops[b.op].name));
   if(b.op==='repeat')row.append(select([2,3,4,5,6].map(n=>[n,n+' times']),b.count,v=>{b.count=Number(v);editParam();},'Repeat count'));
   if(b.op==='lamp')row.append(select([['true','On'],['false','Off']],b.value,v=>{b.value=v==='true';editParam();},'Beacon state'));
   if(b.op==='if'){row.append(select(Object.entries(C.tests).filter(([test])=>test===b.test||test==='clear'||test==='green'&&lesson.handlers?.includes('signal')||test==='threshold'&&lesson.allowed.includes('set')),b.test,v=>{b.test=v;editParam();renderEditor();},'Condition'));if(b.test==='threshold')row.append(field(b));}
   if(['set','change'].includes(b.op))row.append(field(b));
   const actions=node('div',undefined,'block-actions');for(const [icon,title,dy] of [['↑','Move block earlier',-1],['↓','Move block later',1]]){const control=button(icon,()=>{[list[index],list[index+dy]]=[list[index+dy],list[index]];target=[path[0]];changed();},'');control.setAttribute('aria-label',title);control.disabled=index+dy<0||index+dy>=list.length;actions.append(control);}
   const remove=button('×',()=>{list.splice(index,1);target=[path[0]];changed();},'');remove.setAttribute('aria-label','Remove '+C.ops[b.op].name);actions.append(remove);row.append(actions);li.append(row);
   const labels={clear:['If the path is clear','Otherwise · rock or edge'],green:['If the signal is green','Otherwise · red signal'],threshold:['If the counter reaches the target','Otherwise · below the target']};
   const branches=b.op==='repeat'?[['body','Repeat these blocks']]:b.op==='if'?[['body',labels[b.test][0]],['otherwise',labels[b.test][1]]]:[];
   for(const [key,name] of branches){
    const sub=node('div',undefined,'nested');slot(sub,name,[...current,key],b[key]);li.append(sub);
   }
   ul.append(li);
  });return ul;
 }
 function renderEditor(){
  coach();$('scripts').replaceChildren();
  for(const e of allowedHandlers()){
   const box=node('section',undefined,'script');
   slot(box,e==='start'?'▶ When launched':'◉ When a signal arrives',[e],program[e]);
   $('scripts').append(box);
  }
  $('editor').inert=running;$('resetCode').disabled=running;
 }
 function renderPrediction(){const wrap=$('prediction');wrap.replaceChildren();predictionFields=[];lesson.programs.forEach((p,i)=>{const card=node('section',undefined,'prediction-card');card.append(node('h3',i===0?'Original program':'Edited program'));const list=node('ol');p.start.forEach((b,j)=>{const item=node('li',C.ops[b.op].name,i===1&&b.op!==lesson.programs[0].start[j].op?'changed':'');list.append(item);});card.append(list);const label=node('label','Predict the final square');const choices=[['','Choose a square']];for(let y=0;y<5;y++)for(let x=0;x<5;x++)choices.push([`${x},${y}`,coordinates(x,y)]);const field=select(choices,'',()=>clearFeedback('Choose both squares, then check your predictions.'),'Final square of '+(i===0?'original':'edited')+' program');label.append(field);predictionFields.push(field);card.append(label);wrap.append(card);});}
 function setupBoard(s,index){

  Array.from($('cases').children).forEach((b,i)=>b.setAttribute('aria-pressed',String(i===index)));
  boardScene=s;visited=new Set();const board=$('board'),size=s.size||5;board.style.gridTemplateColumns=`repeat(${size},minmax(0,1fr))`;board.replaceChildren();for(let y=0;y<size;y++)for(let x=0;x<size;x++){const tile=node('div',undefined,'tile');tile.dataset.cell=`${x},${y}`;tile.append(node('small',coordinates(x,y)));if((s.rocks||[]).some(r=>r[0]===x&&r[1]===y)){const rock=node('img');rock.src='/assets/codequest/rock.svg';rock.alt='';tile.append(rock);}if(!(G.safe(lesson)&&index===1)&&s.expect?.x===x&&s.expect?.y===y)tile.classList.add('flag');
   if(s.visits?.some(([a,b])=>a===x&&b===y))tile.classList.add('checkpoint');
   if(x===size-1&&y===0&&lesson.allowed.includes('lamp')){const beacon=node('span',undefined,'scene-beacon');beacon.setAttribute('aria-hidden','true');beacon.append(node('i'),node('i'),node('i'));tile.append(beacon);}board.append(tile);}
  actor=node('div',undefined,'explorer');actor.style.width=actor.style.height=100/size+'%';$('finnAdvice').textContent='Tap Finn to check the path ahead.';
  const avatar=Finn.create(()=>{
   if(running)return false;
   $('finnAdvice').textContent=Finn.ahead(avatar,size,(x,y)=>(s.rocks||[]).some(([a,b])=>a===x&&b===y));
  });actor.append(avatar,node('span','→','facing'));board.append(actor);
  const [x,y,d]=s.start||[0,2,1];draw({x,y,d,lamp:!!s.lamp,counter:s.counter??0,signal:null});$('scenarioLabel').textContent=lesson.kind==='sandbox'?'Free play':lesson.kind==='predict'?'Predict first':`Test ${index+1} of ${lesson.scenarios.length}`;$('scenarioHint').textContent=G.safe(lesson)?(index?'The rock blocks C3. Stay on B3 and switch on the lighthouse.':'Start on B3 facing right. The flag is one step away on C3.'):s.expect?.x!==undefined&&s.expect?.y!==undefined? (s.visits?.length?'Visit the four ringed squares. The flag marks the final square.':'The flag marks the required final square. The arrow shows the explorer’s direction.'):'Use the beacon and counter to observe the program’s output.';
 }
 function draw(frame){Finn.show(actor.firstChild,frame,240);if(frame.op)$('finnAdvice').textContent='Tap Finn to check the path ahead.';const size=boardScene.size||5;actor.style.left=frame.x*100/size+'%';actor.style.top=frame.y*100/size+'%';actor.lastChild.textContent=['↑','→','↓','←'][frame.d];$('lamp').classList.toggle('on',frame.lamp);$('board').querySelector('.scene-beacon')?.classList.toggle('on',frame.lamp);$('lampText').textContent=frame.lamp?'On':'Off';$('counter').textContent=String(frame.counter);$('signal').textContent=frame.signal?frame.signal[0].toUpperCase()+frame.signal.slice(1):'None';$('board').setAttribute('aria-label',`Explorer at ${coordinates(frame.x,frame.y)}, facing ${['up','right','down','left'][frame.d]}; beacon ${frame.lamp?'on':'off'}; counter ${frame.counter}.`);if(frame.op==='move'){const key=`${frame.x},${frame.y}`;if(!visited.has(key)){visited.add(key);$('board').querySelector(`[data-cell="${key}"]`)?.classList.add('visited');}}
  $('scripts').querySelectorAll('.active').forEach(el=>el.classList.remove('active'));
  if(frame.op==='then'||frame.op==='otherwise'){
   const selected=[...frame.path,frame.op==='then'?'body':'otherwise'].join('-');
   $('scripts').querySelector('[data-slots="'+selected+'"]')?.classList.add('active');
  }
  if(frame.path){const key=JSON.stringify(frame.path);for(const el of $('scripts').querySelectorAll('[data-path]'))if(el.dataset.path===key){el.classList.add('active');break;}}
 }
 function lock(value){running=value;$('runFromEditor').disabled=value;$('how').disabled=value;$('stop').hidden=!value;$('run').hidden=value;
  $('cases').inert=value;$('demo').disabled=value;$('tryStarter').disabled=value;$('undo').disabled=value;$('next').disabled=value;$('run').disabled=value;$('stop').disabled=!value;$('editor').inert=value;$('prediction').inert=value;$('testResults').inert=value;$('resetCode').disabled=value;$('sendGreen').disabled=$('sendRed').disabled=value||!sandboxEvents.length;}
 function stop(){++runToken;if(running){lock(false);$('scripts').querySelectorAll('.active').forEach(el=>el.classList.remove('active'));}}
 async function animate(frames,token){const delay=reduceMotion.matches?0:G.safe(lesson)?420:Math.max(22,Math.min(240,Math.floor(4500/Math.max(frames.length,1))));for(const f of frames){if(token!==runToken)return false;draw(f);if(delay)await new Promise(r=>setTimeout(r,delay));}return token===runToken;}
 function markComplete(){write(completeKey(lesson.id),'1');$('missionStatus').textContent='✓ Complete';$('next').hidden=false;}
 async function runMission(){if(running)return;
  if(matchMedia('(max-width:900px)').matches)$('playControls').scrollIntoView({block:'start'});
  clearFeedback('Testing your program…');const token=++runToken;lock(true);
  try{
   if(lesson.kind==='predict'){const answers=predictionFields.map(el=>el.value);if(answers.some(v=>!v)){result('Choose both squares before checking.','error');return;}
    const correct=C.predict(lesson,answers);const runs=lesson.programs.map(p=>C.run(p,lesson.scenarios[0],lesson.allowed));
    result(correct?'Both predictions are correct! Watch the difference.':'Compare your predictions with the actual routes.','');
    for(let i=0;i<runs.length;i++){setupBoard(lesson.scenarios[0],0);$('scenarioLabel').textContent=i===0?'Original program':'Edited program';if(!await animate(runs[i].frames,token))return;const actual=runs[i].state;const item=node('li',`${i===0?'Original':'Edited'}: ${coordinates(actual.x,actual.y)}`,answers[i]===`${actual.x},${actual.y}`?'pass':'fail');$('testResults').append(item);}
    if(correct){result('Correct! Changing one turn changed the final square.','success');markComplete();}else result('Try again. Think about the direction after the changed turn.','error');return;
   }
   if(lesson.kind==='sandbox'){sandboxEvents=[{type:'start'}];sandboxRun=null;await runSandbox(token,false);return;}
   const outcome=C.check(lesson,program),i=outcome.runs.length-1;
   // Show the same program on both maps even if the first test failed.
   const order=outcome.runs.map((_,j)=>j);
   if(G.safe(lesson)&&i===0){
    outcome.runs.push(C.run(program,lesson.scenarios[1],lesson.allowed));
    order.unshift(1);
   }
   for(const j of order){
    setupBoard(lesson.scenarios[j],j);
    if(order.length>1)result('Testing '+G.caseName(lesson,j).toLowerCase()+'…');
    if(!await animate(outcome.runs[j].frames,token))return;
   }
   outcome.runs.forEach((r,j)=>{const passed=!r.error&&Object.entries(lesson.scenarios[j].expect||{}).every(([k,v])=>r.state[k]===v)&&!(lesson.scenarios[j].checkpoints||[]).some((g,n)=>Object.entries(g).some(([k,v])=>r.snapshots[n]?.[k]!==v))&&!(lesson.scenarios[j].visits||[]).some(([x,y])=>!r.frames.some(f=>f.op==='move'&&f.x===x&&f.y===y));const item=node('li',undefined,passed?'pass':'fail');item.append(node('span',`${G.safe(lesson)?G.caseName(lesson,j):'Test '+(j+1)} · ${passed?'goal reached':'try again'}`));item.append(button('Replay',()=>replayTest(r,j),'replay-test'));$('testResults').append(item);});
   result(outcome.complete?outcome.message:G.explain(lesson,outcome.runs[i],i,outcome.message),outcome.complete?'success':'error');if(outcome.complete)markComplete();
  }catch(e){if(token===runToken)result(e.message,'error');}finally{if(token===runToken)lock(false);}
 }
 $('demo').onclick=async()=>{
  if(running||!G.safe(lesson))return;$('playControls').scrollIntoView({block:'nearest'});
  const token=++runToken;lock(true);
  const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  try{
   for(let i=0;i<2;i++){
    setupBoard(lesson.scenarios[i],i);
    result(i?'A rock blocks the way. Watch the lighthouse.':'The path is clear. Watch the arrow on the pirate.');
    await pause(1250);if(token!==runToken)return;
    draw({x:i?1:2,y:2,d:1,lamp:!!i,counter:0,signal:null,op:i?'lamp':'move'});
    result(i?'The pirate stays still and lights the beacon.':'The pirate moves one square to the flag.');
    await pause(1600);if(token!==runToken)return;
   }
   setupBoard(lesson.scenarios[0],0);result('Your turn. Choose an action for each path, then run both tests.');
  }finally{if(token===runToken)lock(false);}
 };
 async function replayTest(r,index){if(running)return;const token=++runToken;lock(true);try{setupBoard(lesson.scenarios[index],index);if(await animate(r.frames,token))result('Replay finished. '+G.caseName(lesson,index)+'. '+(r.error||'The pirate finished on '+coordinates(r.state.x,r.state.y)+'.'));}finally{if(token===runToken)lock(false);}}
 async function runSandbox(token,incremental){const s={...lesson.scenarios[0],events:sandboxEvents},r=C.run(program,s,lesson.allowed);if(!incremental||!sandboxRun)setupBoard(s,0);const frames=incremental&&sandboxRun?r.frames.slice(sandboxRun.frames.length):r.frames;if(!await animate(frames,token))return;sandboxRun=r;result(r.error||'Program ran. Send another signal or edit your code.',r.error?'error':'success');if(r.error)sandboxEvents=[];}
 async function sendSignal(value){if(running||!sandboxEvents.length)return;if(sandboxEvents.length>=12){result('Launch again to start a fresh test.','error');return;}sandboxEvents.push({type:'signal',value});const token=++runToken;lock(true);try{await runSandbox(token,true);}catch(e){if(token===runToken)result(e.message,'error');}finally{if(token===runToken)lock(false);}}
 $('sandbox').onclick=()=>open(curriculum.sandbox);$('back').onclick=()=>hub();$('runFromEditor').onclick=$('run').onclick=runMission;$('stop').onclick=()=>{stop();result('Test stopped. Your code is unchanged.','');sandboxEvents=[];sandboxRun=null;$('sendGreen').disabled=$('sendRed').disabled=true;};$('sendGreen').onclick=()=>sendSignal('green');$('sendRed').onclick=()=>sendSignal('red');
 $('resetCode').onclick=()=>{if(!G.safe(lesson)&&!blockCount(program.start)&&!blockCount(program.signal))return;if(confirm('Reset this mission’s code? Your completed missions will stay saved.')){program=G.safe(lesson)?G.starter():fresh();target=[];changed();}};
 $('next').onclick=()=>{const path=curriculum.path(grade),i=path.findIndex(m=>m.id===lesson.id),next=path[i+1];if(next?.kind==='island')location.href=next.href;else if(next)open(next);else hub();};
 window.addEventListener('popstate',initial);window.addEventListener('pageshow',()=>{if(!lesson)renderHub();});window.addEventListener('storage',()=>{if(!lesson)renderHub();});document.addEventListener('visibilitychange',()=>{if(document.hidden&&running){stop();result('Test paused. Run again to restart.','');sandboxRun=null;sandboxEvents=[];$('sendGreen').disabled=$('sendRed').disabled=true;}});
 function installTour(){
  const dialog=$('tour'),board=$('tourBoard'),choices=$('tourChoices');
  const sequence=['move','left','move'],prompts=[
   'The arrow points right. Choose Move forward to go one square.',
   'Now choose Turn left. A turn changes the arrow while the pirate stays on the same square.',
   'The pirate will face up. Choose Move forward again to reach the flag.',
   'Run your three blocks. Watch the arrow change before the last move.'
  ];
  const scene={size:3,start:[0,2,1]},steps=[];
  let generation=0,avatar;
  function position(f){Finn.show(avatar.firstChild,f,320);
   avatar.style.left=f.x*100/3+'%';avatar.style.top=f.y*100/3+'%';
   avatar.lastChild.textContent=['↑','→','↓','←'][f.d];
   board.setAttribute('aria-label','Pirate at '+coordinates(f.x,f.y)+'. Flag at B2.');
  }
  function instruct(){
   $('tourSteps').textContent=steps.length?steps.map(b=>C.ops[b.op].name).join(' → '):'Your code will appear here';
   $('tourHint').textContent=prompts[steps.length];
   $('tourRun').disabled=steps.length!==3;
   for(const b of choices.children)b.disabled=b.dataset.op!==sequence[steps.length];
  }
  function reset(){
   generation++;steps.length=0;$('tourRun').textContent='▶ Run my code';instruct();position({x:0,y:2,d:1});
  }
  for(const op of ['move','left']){
   const pick=button('+ '+C.ops[op].name,()=>{steps.push(C.make(op));instruct();},'block-picker motion');
   pick.dataset.op=op;choices.append(pick);
  }
  board.style.gridTemplateColumns='repeat(3,1fr)';
  for(let i=0;i<9;i++)board.append(node('div',undefined,'tile'+(i===4?' flag':'')));
  avatar=node('div',undefined,'explorer');avatar.style.width=avatar.style.height='33.333%';
  const img=Finn.create(()=>{
   if(steps.length===0)$('tourHint').textContent='I’m on A3. Choose Move forward to take me right to B3.';
   else if(steps.length<3)instruct();
  });
  avatar.append(img,node('span','→','facing'));board.append(avatar);
  $('how').onclick=$('introTour').onclick=()=>{if(running)return;reset();dialog.showModal();};
  $('tourClose').onclick=()=>dialog.close();dialog.onclose=()=>generation++;
  $('tourRetry').onclick=reset;
  $('tourRun').onclick=async()=>{
   if($('tourRun').textContent==='Finish'){dialog.close();return;}
   const token=++generation;$('tourRun').disabled=true;
   for(const f of C.run({start:steps},scene).frames.filter(f=>f.path)){
    position(f);$('tourHint').textContent=C.ops[f.op].name+' · '+coordinates(f.x,f.y);
    await new Promise(resolve=>setTimeout(resolve,750));if(generation!==token)return;
   }
   Finn.react(img,'success');$('tourHint').textContent='You reached the flag! In a mission, add blocks in order and test them. You can change your steps and try again.';
   $('tourRun').textContent='Finish';$('tourRun').disabled=false;
  };
 }
 installTour();initial();
})();
