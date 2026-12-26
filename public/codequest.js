(()=>{'use strict';const C=CodeQuest,$=id=>document.getElementById(id),q=new URLSearchParams(location.search),game=q.get('game'),suffix=new URLSearchParams();for(const k of ['test','as'])if(q.has(k))suffix.set(k,q.get(k));const endpoint='/api/game/'+encodeURIComponent(game)+'/codequest'+(suffix.size?'?'+suffix:'');
const assessmentMode = q.has('assessment') && window.parent !== window;
let assessment;
let commandVersion = 0;
let failedTest=false;let predictionChoice=null,grouping=null,challengeRenderKey='';let meta,state,program=[],roundKey='',dirty=false,version=0,busy=false,polling=false,revision=0,offset=0,selectedPair='',testRun=null,testAt=0,lastScene='',replayNodes=[],sound=true,lastFrame=-1,celebrated=false,settingUp=false,saveTimer,training=false,selectedStep=-1,debugStep=-1,lastCue='',trainingPausedAt=null,pairPickerKey='',fitCode=false,layoutFrame=0,lastLayoutKey='';
const levelBriefing=new CodeQuestBriefing();
const opening=new PirateOpening(()=>state,()=>command('start'));let lastBuildSecond=null,previousCodingPhase='';
const shortLabels={move:'↑ Move',left:'↶ Left',right:'↷ Right',collect:'💰 Collect'};
const labels={move:'↑ Move 1 square',left:'↶ Turn left',right:'↷ Turn right',collect:'💰 Collect',repeat:'↻ Repeat'},esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),now=()=>Date.now()+offset;
const soundtrack=(()=>{if(assessmentMode)return {sync(){},toggle(){}};try{if(typeof CodeQuestMusic==='function'&&typeof ColonyMusic==='function')return new CodeQuestMusic($('music'));}catch{}$('music').textContent='Music unavailable';$('music').disabled=true;return {sync(){},toggle(){}};})();
const attention=typeof CodeQuestBell==='function'?new CodeQuestBell():{sync(){},unlock(){return null;}};
const voyage = assessmentMode || typeof CodeVoyage === 'undefined' || typeof Kraken === 'undefined'
  ? null : CodeVoyage.create(() => attention.unlock());
const practiceMission={...C.missions[0],title:'Practice voyage',hint:'Collect the treasure, then bring it home. Take your time.',chest:[1,4],rocks:[[2,4]],water:[]};
const mission=()=>training?{...practiceMission,requireReturn:state?.requireReturn!==false,hint:state?.requireReturn===false?'Reach the chest and Collect. Take your time.':practiceMission.hint}:state?.mission;
function leavePractice(){training=false;testRun=null;debugStep=-1;program=structuredClone(me()?.program||[]);renderProgram();drawOwn();render();}
function openStep(i){if(!editable())return;selectedStep=i;const block=program[i],allowed=mission().blocks.includes('repeat');$('stepRepeat').disabled=!allowed;$('stepRepeat').title=allowed?'Replace this step with Repeat':'Repeat unlocks in round 3';$('stepError').textContent='';$('editRepeat').hidden=block.op!=='repeat'||!allowed;$('editRepeatCount').value=block.op==='repeat'?block.count:2;$('editRepeatOp').value=block.op==='repeat'?block.body[0].op:block.op==='collect'?'move':block.op;$('stepTitle').textContent='Step '+(i+1)+' · choose a block';$('earlier').disabled=i===0;$('later').disabled=i===program.length-1;$('stepEditor').showModal();}
function editingMission(){return !training&&state?.challenge?.kind==='simplify'?{...mission(),blockLimit:undefined}:mission();}
function editStep(fn){if(!editable()||selectedStep<0||selectedStep>=program.length)return;const previous=structuredClone(program);fn(selectedStep);try{C.checkBudget(editingMission(),program);C.expand(program);}catch(e){program=previous;$('status').textContent=e.message;$('stepError').textContent=e.message;return;}$('stepEditor').close();selectedStep=-1;changed();}
function controlHelp(){
 if(predictionRound())return 'Follow the supplied steps in your head. Tap the final square, then Ready.';
 if(training)return 'Move follows the arrow. Turning changes direction on the same square.';
 if(assessment&&!assessment.practice)return 'Tap to add or edit. Drag to insert, reorder or remove.';
 if(!assessment&&me()?.ready)return 'Your code is locked. Watch for the replay.';
 if(!program.length)return 'Follow the arrow. Tap a block to add it, then Test my code.';
 if(debugStep>=0)return 'Tap step '+(debugStep+1)+' to change it, then test again.';
 return assessment?'Tap a step to edit it. Collect while on the chest.':'Test first. Tap a step to edit it. Ready locks your code.';
}
function tile(op,handler){const b=document.createElement('button'),parts=labels[op].split(' ');b.className='command block-'+op;b.dataset.op=op;b.innerHTML='<i class="brickSurface" aria-hidden="true"></i><span aria-hidden="true">'+esc(parts.shift())+'</span><b>'+esc(parts.join(' '))+'</b>';b.setAttribute('aria-label',labels[op]);b.onclick=handler;const explain={move:'Move: go one square in the direction your pirate faces.',left:'Turn left: change direction without moving squares.',right:'Turn right: change direction without moving squares.',collect:'Collect: pick up treasure on your pirate’s square.',repeat:'Repeat: run an action several times using fewer blocks.'};b.onfocus=b.onpointerenter=()=>{$('controlHint').textContent=explain[op];};b.onblur=b.onpointerleave=()=>{$('controlHint').textContent=controlHelp();};return b;}
function countdownTone(seconds){if(!sound)return;try{const a=attention.unlock();if(!a)return;const o=a.createOscillator(),g=a.createGain(),duration=seconds===0?.55:.16;o.connect(g);g.connect(a.destination);o.frequency.setValueAtTime(seconds===0?220:650+(5-seconds)*90,a.currentTime);g.gain.setValueAtTime(.12,a.currentTime);g.gain.exponentialRampToValueAtTime(.001,a.currentTime+duration);o.start();o.stop(a.currentTime+duration+.01);}catch{}}
function tone(win=false){if(!sound)return;try{const audio=attention.unlock();if(!audio)return;const o=audio.createOscillator(),g=audio.createGain();o.connect(g);g.connect(audio.destination);o.frequency.setValueAtTime(win?523:330,audio.currentTime);o.frequency.exponentialRampToValueAtTime(win?784:440,audio.currentTime+.15);g.gain.setValueAtTime(.06,audio.currentTime);g.gain.exponentialRampToValueAtTime(.001,audio.currentTime+.25);o.start();o.stop(audio.currentTime+.26);}catch{}}
async function request(opts){const r=await fetch(endpoint,{...opts,signal:opts?.signal||AbortSignal.timeout(10000)}),d=await r.json();if(!r.ok){const error=Error(d.error||'Please try again.');error.status=r.status;throw error;}return d;}
async function command(action,extra={}){if(busy)return false;busy=true;commandVersion++;try{const d=await request({method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,session:state?.id,round:state?.round,revision,...extra})});apply(d);$('status').textContent='';return true;}catch(e){if(action==='save'){try{apply(await request());if(state?.phase!=='build'||me()?.ready){if(me()?.ready)dirty=false;$('saveState').textContent=state?.phase==='paused'?'Paused · changes save when the game resumes.':'Code locked for the shared reveal.';return false;}}catch{}}$('status').textContent=e.message;return false;}finally{busy=false;}}
function sectionPayload(){const valid=grouping&&Number.isInteger(grouping.collect)&&(!state?.requireReturn||Number.isInteger(grouping.return));return state?.challenge?.kind==='sections'?{sections:valid?grouping:null}:{};}
async function save(){if(!dirty||busy||state?.phase!=='build')return;const v=version;const ok=await command('save',{program,...sectionPayload()});if(ok&&version===v){dirty=false;$('saveState').textContent='Program saved';}if(dirty)saveTimer=setTimeout(save,400);}
function changed(){predictionChoice=null;grouping=null;challengeRenderKey='';$('status').textContent='';version++;dirty=!training;testRun=null;debugStep=-1;$('testResult').textContent='';renderProgram();drawOwn();$('saveState').textContent=training?'Practice only · no duel score or timer':'Saving…';clearTimeout(saveTimer);
  if (assessment) {
    dirty = false;
    $('saveState').textContent = '';
    assessment.onChange(structuredClone(program));
  } else if (!training) saveTimer=setTimeout(save,450);}
function predictionRound(){return !training&&!!state?.challenge?.hiddenTreasure;}
function editable(){if(assessment)return true;if(me()?.eliminated)return false;if(predictionRound())return false;return !meta?.teacher&&(training&&['lobby','results'].includes(state?.phase)||state?.phase==='build'&&!me()?.ready&&state.pairs.some(p=>[p.a,p.b].includes(state.me)));}
function me(){return state?.players.find(p=>p.id===state.me);}function pair(){return state?.pairs.find(p=>p.id===selectedPair)||state?.pairs[0];}
function add(b){if(!editable())return;if(program.length>=32){$('status').textContent='Use up to 32 blocks.';return;}try{C.checkBudget(editingMission(),[...program,b]);C.expand([...program,b]);}catch(e){$('status').textContent=e.message;return;}program.push(b);$('status').textContent='';changed();}
function name(p){return p?.name||'Pirate';}
function blockText(b){return b.op==='repeat'?`↻ Repeat ${b.count} × (${b.body.map(c=>labels[c.op]).join(', ')})`:labels[b.op];}
// Pointer-based dragging works with mouse, touch and classroom smartboards.
let blockDrag=null,suppressBlockClick=false;
function clearBlockDrop(){document.querySelectorAll('.dropBefore,.dropAfter,.dragSource').forEach(el=>el.classList.remove('dropBefore','dropAfter','dragSource'));$('codeCanvas').classList.remove('dropEnd');}
function blockDropTarget(x,y){
 const canvas=$('codeCanvas'),r=canvas.getBoundingClientRect();
 if(x<r.left||x>r.right||y<r.top||y>r.bottom)return null;
 const rows=[...$('program').children];
 if(y<=$('codeStart').getBoundingClientRect().bottom)return {index:0,row:rows[0],after:false};
 const row=rows.find(el=>{const b=el.getBoundingClientRect();return x>=b.left&&x<=b.right&&y>=b.top-5&&y<=b.bottom+5;});
 if(row){const after=y>row.getBoundingClientRect().top+row.getBoundingClientRect().height/2;return {index:Number(row.dataset.index)+(after?1:0),row,after};}
 return {index:program.length};
}
function finishBlockDrag(cancel=false){
 const drag=blockDrag;if(!drag)return;blockDrag=null;drag.ghost?.remove();clearBlockDrop();document.body.classList.remove('draggingCode');$('blockTrash').hidden=true;
 if(!drag.moved)return;
 suppressBlockClick=true;setTimeout(()=>suppressBlockClick=false,0);
 if(cancel||!editable())return;
 const previous=structuredClone(program);
 if(drag.target){
  let index=drag.target.index;
  const block=drag.from===null?{op:drag.op}:program[drag.from];
  if(drag.from!==null){program.splice(drag.from,1);if(drag.from<index)index--;}
  program.splice(index,0,block);
 }else if(drag.from!==null){program.splice(drag.from,1);}else return;
 try{C.checkBudget(editingMission(),program);C.expand(program);changed();}
 catch(error){program=previous;$('status').textContent=error.message;}
}
$('editor').addEventListener('click',e=>{if(suppressBlockClick){e.preventDefault();e.stopImmediatePropagation();}},true);
$('editor').addEventListener('pointerdown',e=>{
 if(e.button!==0||!editable()||e.target.closest('input,select'))return;
 const row=e.target.closest('#program>li'),tile=e.target.closest('#palette .command');if(!row&&!tile)return;
 blockDrag={id:e.pointerId,x:e.clientX,y:e.clientY,from:row?Number(row.dataset.index):null,op:tile?.dataset.op,source:row||tile,moved:false,target:null};
});
document.addEventListener('pointermove',e=>{
 const drag=blockDrag;if(!drag||drag.id!==e.pointerId)return;
 if(!drag.moved&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<7)return;
 e.preventDefault();
 if(!drag.moved){drag.moved=true;drag.ghost=document.createElement('div');drag.ghost.className='blockDragGhost';drag.ghost.textContent=drag.from===null?labels[drag.op]:blockText(program[drag.from]);document.body.append(drag.ghost);document.body.classList.add('draggingCode');$('blockTrash').hidden=false;}
 drag.ghost.style.left=(e.clientX+12)+'px';drag.ghost.style.top=(e.clientY+12)+'px';
 clearBlockDrop();drag.source.classList.add('dragSource');
 const canvas=$('codeCanvas'),r=canvas.getBoundingClientRect();
 if(e.clientX>=r.left&&e.clientX<=r.right){if(e.clientY<r.top+25)canvas.scrollTop-=12;else if(e.clientY>r.bottom-25)canvas.scrollTop+=12;}
 drag.target=blockDropTarget(e.clientX,e.clientY);
 if(drag.target?.row)drag.target.row.classList.add(drag.target.after?'dropAfter':'dropBefore');else if(drag.target)canvas.classList.add('dropEnd');
 $('blockTrash').textContent=drag.from===null?'Drop into My code to add':'Drop outside My code to remove';
},{passive:false});
document.addEventListener('pointerup',e=>{if(blockDrag?.id===e.pointerId)finishBlockDrag();});
document.addEventListener('pointercancel',()=>finishBlockDrag(true));
window.addEventListener('blur',()=>finishBlockDrag(true));
document.addEventListener('keydown',e=>{if(e.key==='Escape')finishBlockDrag(true);});
function repeatControl(block,i){
 const label=document.createElement('label');label.className='inlineRepeat';label.textContent='× ';
 const input=document.createElement('input');input.type='number';input.min=block.op==='repeat'&&block.body.length>1?'2':'1';input.max='5';input.step='1';input.value=block.op==='repeat'?block.count:1;
 input.setAttribute('aria-label','Times for step '+(i+1));input.disabled=!editable()||!mission()?.blocks.includes('repeat');
 input.title=mission()?.blocks.includes('repeat')?'Run this block 1–5 times':'Repeat is not available in this round';
 input.onpointerdown=e=>e.stopPropagation();input.ondragstart=e=>e.preventDefault();
 input.onchange=()=>{
  if(!editable()||!mission()?.blocks.includes('repeat'))return;
  const count=Number(input.value),previous=structuredClone(program);
  try{
   if(!Number.isInteger(count)||count<Number(input.min)||count>5)throw Error('Choose a whole number from '+input.min+' to 5.');
   program[i]=count===1?(block.op==='repeat'?{...block.body[0]}:{...block}):{op:'repeat',count,body:block.op==='repeat'?structuredClone(block.body):[{op:block.op}]};
   C.checkBudget(editingMission(),program);C.expand(program);changed();
   $('program').querySelectorAll('.inlineRepeat input')[i]?.focus({preventScroll:true});
  }catch(error){program=previous;input.value=block.op==='repeat'?block.count:1;$('status').textContent=error.message;}
 };
 label.append(input);return label;
}
function renderProgram(){if(!assessment||assessment.practice)$('controlHint').textContent=controlHelp();const list=$('program');list.replaceChildren();program.forEach((block,i)=>{const li=document.createElement('li');li.className='block-'+block.op;li.classList.toggle('singleRepeat',block.op==='repeat'&&block.body.length===1);li.classList.toggle('debug',i===debugStep);li.classList.toggle('repeatHint',!!state?.challenge?.supported&&state.challenge.highlightSteps?.includes(i)&&block.op==='move');li.draggable=false;li.dataset.index=i;const button=document.createElement('button');button.className='codeStep';if(block.op==='repeat'){const head=document.createElement('span');head.className='repeatHeading';head.textContent='↻ Repeat '+block.count+' times';const body=document.createElement('span');body.className='repeatBody';block.body.forEach((child,index)=>{const line=document.createElement('span');line.className='repeatChild';const full=document.createElement('span');full.className='longLabel';full.textContent=(block.body.length>1?(index+1)+'. ':'')+labels[child.op];const short=document.createElement('span');short.className='shortLabel';short.textContent=shortLabels[child.op];line.append(full,short);body.append(line);});button.append(head,body);}else {const full=document.createElement('span');full.className='longLabel';full.textContent=blockText(block);const short=document.createElement('span');short.className='shortLabel';short.textContent=shortLabels[block.op];button.append(full,short);}button.setAttribute('aria-label','Step '+(i+1)+': '+blockText(block)+(predictionRound()?'':'. Tap to edit'));button.disabled=!editable();button.onclick=()=>openStep(i);const surface=document.createElement('span');surface.className='brickSurface';surface.setAttribute('aria-hidden','true');li.append(surface,button,repeatControl(block,i));list.append(li);});const budget=predictionRound()?null:mission()?.blockLimit;$('codeCount').textContent=predictionRound()?'Read the supplied blocks, choose a treasure square, then press Ready.':budget?C.blockCount(program)+' / '+budget+' blocks · '+(C.blockCount(program)>budget?'remove '+(C.blockCount(program)-budget)+' before Ready':(budget-C.blockCount(program))+' left')+' · Use Repeat. Container and inside blocks each count once.':program.length?program.length+' steps · read down, then across':'Tap Move to begin your code.';$('codeCount').classList.toggle('budget-full',!!budget&&C.blockCount(program)>=budget);renderChallenge();scheduleLayout();}

function scheduleLayout(){cancelAnimationFrame(layoutFrame);layoutFrame=requestAnimationFrame(layoutWorkspace);}
function layoutWorkspace(){const workspace=$('workspace'),canvas=$('codeCanvas');if(!state||meta?.teacher||workspace.hidden||$('game').hidden)return;const wide=window.innerWidth>=720;
 if(wide){const height=Math.max(280,window.innerHeight-workspace.getBoundingClientRect().top-12);workspace.style.setProperty('--work-height',height+'px');const panel=workspace.querySelector('.islandPanel'),size=Math.max(160,Math.min(panel.clientWidth-28,height-110));workspace.style.setProperty('--stage-size',Math.floor(size)+'px');}
 const width=canvas.clientWidth,max=Math.max(1,Math.floor((width-16)/(fitCode?115:150))),key=[width,canvas.clientHeight,version,fitCode,program.length].join(':');if(key===lastLayoutKey)return;lastLayoutKey=key;const list=$('program');if(fitCode&&wide){for(let columns=1;columns<=max;columns++){list.style.columnCount=columns;if(list.getBoundingClientRect().height<=canvas.clientHeight-16-($('codeStart')?.offsetHeight||0))break;}}else{const desired=program.length<=7?1:fitCode?max:Math.ceil(program.length/8);let columns=Math.min(max,desired,Math.max(1,program.length));list.style.columnCount=columns;if(wide)while(columns<max&&list.getBoundingClientRect().height>canvas.clientHeight-16-($('codeStart')?.offsetHeight||0)){list.style.columnCount=++columns;}}
 const overflowing=canvas.scrollHeight>canvas.clientHeight+2;canvas.dataset.overflow=String(overflowing);canvas.setAttribute('aria-label',overflowing?'Your complete program. Scroll down for more steps, or use Fit all code.':'Your complete program. Read down each numbered column, then across.');
}
function workspaceMode(){const visible=!!state&&!meta.teacher&&(training||state.phase==='build'||state.phase==='paused'&&state.beforePause==='build');document.body.classList.toggle('workspace-mode',visible);document.body.classList.toggle('fit-code',visible&&fitCode);$('fitCode').textContent=fitCode?'Standard view':'Fit all code';$('fitCode').setAttribute('aria-pressed',String(fitCode));scheduleLayout();}
function keepStepVisible(li){const canvas=$('codeCanvas'),a=li.getBoundingClientRect(),b=canvas.getBoundingClientRect();if(a.top<b.top||a.bottom>b.bottom)canvas.scrollTop+=a.top-b.top-8;}

function pirateMarkup(){return '<svg viewBox="0 0 64 74" aria-hidden="true"><g class="pirate-view face-south"><ellipse cx="32" cy="69" rx="20" ry="4" fill="#183842" opacity=".2"/><path d="M20 54h10v14H16l4-6zm14 0h10l4 14H34z" fill="#173e50"/><path d="M18 39q14-8 28 0l5 20H13z" fill="var(--pirate-coat,#cc4b43)"/><path d="M22 39h20v18H22z" fill="#fff0c9"/><path d="M22 45h20m-20 8h20" stroke="var(--pirate-coat,#cc4b43)" stroke-width="4"/><circle cx="32" cy="27" r="16" fill="var(--pirate-skin,#e4ae7a)"/><path d="M15 26q-4-24 17-23 22-1 17 23L32 19z" fill="var(--pirate-hat,#213847)"/><path d="M11 23q21-11 42 0" stroke="var(--pirate-hat,#213847)" stroke-width="7" stroke-linecap="round"/><path d="M25 12l14 4m-14 0 14-4" stroke="#fff0c9" stroke-width="2"/><circle cx="26" cy="28" r="2" fill="var(--pirate-hat,#213847)"/><path class="captain-patch" d="M35 25h9v7h-9z" fill="var(--pirate-hat,#213847)"/><g class="male-detail"><path d="M24 36q8 7 18-1-1 12-10 12-7-2-8-11z" fill="var(--pirate-hair)"/></g><g class="female-detail"><path d="M17 28v12m30-12v12" stroke="var(--pirate-hair)" stroke-width="4" stroke-linecap="round"/><circle cx="40" cy="28" r="2" fill="var(--pirate-hat)"/><circle cx="16" cy="33" r="3" fill="none" stroke="#f8c85c" stroke-width="2"/><path d="M43 15q-3-15 7-14 4 7-7 14z" fill="#f8c85c"/></g><path d="M28 36q5 4 10-1" fill="none" stroke="#754830" stroke-width="2" stroke-linecap="round"/><path d="m16 43-7 11m39-11 7 11" stroke="var(--pirate-skin,#e4ae7a)" stroke-width="7" stroke-linecap="round"/></g><g class="pirate-view face-north"><ellipse cx="32" cy="69" rx="20" ry="4" fill="#183842" opacity=".2"/><path d="M20 54h10v14H16l4-6zm14 0h10l4 14H34z" fill="#173e50"/><path d="M18 39q14-8 28 0l5 20H13z" fill="var(--pirate-coat-dark,#ac3935)"/><path d="m21 40 19 18" stroke="var(--pirate-hair,#69472e)" stroke-width="6"/><path d="M14 43 9 54m40-11 6 11" stroke="var(--pirate-skin,#e4ae7a)" stroke-width="7" stroke-linecap="round"/><circle cx="32" cy="27" r="16" fill="var(--pirate-hair,#69472e)"/><path d="M16 30q16 10 32 0v-8H16z" fill="#473b32"/><path d="M15 26q-4-24 17-23 22-1 17 23L32 19z" fill="var(--pirate-hat,#213847)"/><path d="M11 23q21-11 42 0" stroke="var(--pirate-hat,#213847)" stroke-width="7" stroke-linecap="round"/><g class="female-detail"><path d="M18 27v14m8-12v15m16-17v14" stroke="var(--pirate-hair)" stroke-width="5" stroke-linecap="round"/><path d="M43 15q-3-15 7-14 4 7-7 14z" fill="#f8c85c"/></g><path d="M23 23h18" stroke="#d8ae56" stroke-width="3"/></g><g class="pirate-view face-east"><ellipse cx="32" cy="69" rx="20" ry="4" fill="#183842" opacity=".2"/><path d="M25 53h9v11h13v5H23zm-10-2h9l-2 14h12v4H11z" fill="#173e50"/><path d="M22 38q12-6 18 3l4 18H17z" fill="var(--pirate-coat,#cc4b43)"/><path d="m34 41 5 15" stroke="#fff0c9" stroke-width="5"/><path d="m29 42 9 10 12-1" stroke="var(--pirate-skin,#e4ae7a)" stroke-width="7" stroke-linecap="round" fill="none"/><path d="M19 23q0-15 17-12 12 2 10 15l8 6-10 3q-2 8-15 6-13-3-10-18z" fill="var(--pirate-skin,#e4ae7a)"/><path d="M18 19q-8 18 5 20l1-18z" fill="var(--pirate-hair,#69472e)"/><path d="M15 22Q17-3 34 4q12-2 14 18z" fill="var(--pirate-hat,#213847)"/><path d="M12 24q22-9 41 0" stroke="var(--pirate-hat,#213847)" stroke-width="7" stroke-linecap="round"/><path d="M28 11l11 4m-11 0 11-4" stroke="#fff0c9" stroke-width="2"/><g class="male-detail"><path d="M32 37q9 5 14-3-2 12-11 12z" fill="var(--pirate-hair)"/></g><g class="female-detail"><path d="M19 25q-7 12 4 19" fill="none" stroke="var(--pirate-hair)" stroke-width="5"/><circle cx="26" cy="33" r="3" fill="none" stroke="#f8c85c" stroke-width="2"/><path d="M24 17Q15 0 23 0q10 4 1 17z" fill="#f8c85c"/></g><circle cx="42" cy="27" r="2" fill="var(--pirate-hat,#213847)"/><path d="m40 36 6-1" stroke="#754830" stroke-width="2" stroke-linecap="round"/></g><g class="pirate-view face-west" transform="translate(64 0) scale(-1 1)"><ellipse cx="32" cy="69" rx="20" ry="4" fill="#183842" opacity=".2"/><path d="M25 53h9v11h13v5H23zm-10-2h9l-2 14h12v4H11z" fill="#173e50"/><path d="M22 38q12-6 18 3l4 18H17z" fill="var(--pirate-coat,#cc4b43)"/><path d="m34 41 5 15" stroke="#fff0c9" stroke-width="5"/><path d="m29 42 9 10 12-1" stroke="var(--pirate-skin,#e4ae7a)" stroke-width="7" stroke-linecap="round" fill="none"/><path d="M19 23q0-15 17-12 12 2 10 15l8 6-10 3q-2 8-15 6-13-3-10-18z" fill="var(--pirate-skin,#e4ae7a)"/><path d="M18 19q-8 18 5 20l1-18z" fill="var(--pirate-hair,#69472e)"/><path d="M15 22Q17-3 34 4q12-2 14 18z" fill="var(--pirate-hat,#213847)"/><path d="M12 24q22-9 41 0" stroke="var(--pirate-hat,#213847)" stroke-width="7" stroke-linecap="round"/><path d="M28 11l11 4m-11 0 11-4" stroke="#fff0c9" stroke-width="2"/><g class="male-detail"><path d="M32 37q9 5 14-3-2 12-11 12z" fill="var(--pirate-hair)"/></g><g class="female-detail"><path d="M19 25q-7 12 4 19" fill="none" stroke="var(--pirate-hair)" stroke-width="5"/><circle cx="26" cy="33" r="3" fill="none" stroke="#f8c85c" stroke-width="2"/><path d="M24 17Q15 0 23 0q10 4 1 17z" fill="#f8c85c"/></g><circle cx="42" cy="27" r="2" fill="var(--pirate-hat,#213847)"/><path d="m40 36 6-1" stroke="#754830" stroke-width="2" stroke-linecap="round"/></g></svg><small aria-hidden="true"></small>';}
function variantFor(id){return state?.pairs.some(p=>p.b===id)?'navigator':'captain';}
function avatarFor(id){return state?.players.find(p=>p.id===id)?.avatar||'neutral';}
function setVariant(el,variant,avatar='neutral'){if(el.dataset.variant!==variant)el.dataset.variant=variant;if(el.dataset.avatar!==avatar)el.dataset.avatar=avatar;}
function renderFaces(a,b){const key=state.id+':'+state.round+':'+a?.id+':'+b?.id+':'+a?.avatar+':'+b?.avatar;if($('versusFaces').dataset.match===key)return;$('versusFaces').dataset.match=key;$('versusFaces').replaceChildren();for(const [index,p]of [a,b].entries()){if(index){const vs=document.createElement('strong');vs.className='duelVS';vs.textContent='VS';$('versusFaces').append(vs);}const card=document.createElement('section');card.className='fighter';const avatar=document.createElement('div');avatar.className='pirate portrait';avatar.innerHTML=pirateMarkup();avatar.dataset.facing=index?'west':'east';setVariant(avatar,variantFor(p?.id),avatarFor(p?.id));avatar.setAttribute('role','img');avatar.setAttribute('aria-label',(p?.avatar==='female'?'Female':p?.avatar==='male'?'Male':'Neutral')+' pirate');const title=document.createElement('strong');title.textContent=name(p);const character=document.createElement('span');character.textContent=index?'Teal Navigator':'Crimson Captain';card.append(avatar,title,character);$('versusFaces').append(card);}}
function makeIsland(el,m,variant='captain',avatar=avatarFor(state?.me)){if(!m.chest)m={...m,chest:[-1,-1]};el._treasureRevealed=false;el._mission=m;el._frameKey=null;if(assessment)el.style.gridTemplate = 'repeat('+m.size+', minmax(0,1fr)) / repeat('+m.size+', minmax(0,1fr))';el.replaceChildren();for(let y=0;y<m.size;y++)for(let x=0;x<m.size;x++){const tile=document.createElement('div');tile.className='tile'+(C.at(m.water,x,y)?' water':C.at(m.rocks,x,y)?' rock':'');tile.classList.toggle('treasure',!m.hideTreasure&&C.at([m.chest],x,y));tile.classList.toggle('ship',C.at([m.start],x,y));const lockedCell=predictionRound()?me()?.predictions?.[0]?.cell:null;tile.classList.toggle('predicted',!!lockedCell&&lockedCell[0]===x&&lockedCell[1]===y);if(state?.challenge?.kind==='predict'&&!training){tile.setAttribute('role','button');tile.tabIndex=0;const choose=()=>{if(!editable()&&!(predictionRound()&&state.phase==='build'&&!me()?.ready))return;predictionChoice=[x,y];el.querySelectorAll('.predicted').forEach(t=>t.classList.remove('predicted'));tile.classList.add('predicted');$('predictionStatus').textContent='Your prediction: row '+(y+1)+', column '+(x+1)+(predictionRound()?'. Press Ready to lock your choice and send your pirate.':'. Press Test my code to lock it and check.');};tile.onclick=choose;tile.onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();choose();}};}tile.dataset.x=x;tile.dataset.y=y;tile.textContent=C.at(m.rocks,x,y)?'🪨':!m.hideTreasure&&C.at([m.chest],x,y)?'💰':C.at([m.start],x,y)?'⛵':'';tile.setAttribute('aria-label',`Row ${y+1}, column ${x+1}: ${tile.textContent==='🪨'?'rock':tile.textContent==='💰'?'treasure':tile.textContent==='⛵'?'ship':C.at(m.water,x,y)?'water':'sand'}`);if (assessment && C.at(assessment.flags,x,y)) {
  const flag = document.createElement('span');
  flag.className = 'assessment-flag';
  flag.textContent = assessment.flags.length > 1 ? String(assessment.flags.findIndex(([fx,fy]) => fx === x && fy === y) + 1) : '⚑';
  flag.dataset.flag = assessment.flags.findIndex(([fx,fy]) => fx === x && fy === y);
  tile.setAttribute('aria-label', 'Row '+(y+1)+', column '+(x+1)+': lookout flag');
  tile.append(flag);
}
el.append(tile);}const pirate=document.createElement('div');pirate.className='pirate';setVariant(pirate,variant,avatar);if(assessment?.practice && window.CaptainFinn){
 let advice=$('islandAdvice');
 if(!advice){
  advice=document.createElement('div');advice.id='islandAdvice';advice.setAttribute('role','status');
  $('testResult').before(advice);
 }
 advice.textContent='Tap Finn to check the path ahead.';
 const finn=CaptainFinn.create(()=>{
  const hint=CaptainFinn.ahead(finn,m.size,(x,y)=>C.at(m.water,x,y)||C.at(m.rocks,x,y));
  advice.textContent=hint;
 });
 pirate.append(finn,document.createElement('small'));
}else pirate.innerHTML=pirateMarkup();el.append(pirate);voyage?.board(el,m);frame(el,{x:m.start[0],y:m.start[1],d:m.start[2],carrying:false},false);}
function frame(el,f,success){const key=[f.x,f.y,f.d,f.carrying,f.event,f.block,success].join(':');if(el._frameKey===key)return;el._frameKey=key;el.dataset.action=f.event||'';const p=el.querySelector('.pirate');if(!p)return;p.style.gridColumn = (f.x + 1) + ' / span 1';p.style.gridRow = (f.y + 1) + ' / span 1';p.dataset.facing=['north','east','south','west'][f.d];const finn=p.querySelector('.finn');
 if(finn){if(f.event)$('islandAdvice').textContent='Tap Finn to check the path ahead.';CaptainFinn.show(finn,f,440);if(success)CaptainFinn.react(finn,'success');}
 p.setAttribute('role',finn?'group':'img');p.setAttribute('aria-label','Pirate facing '+['up','right','down','left'][f.d]);p.querySelector('small').textContent=['↑','→','↓','←'][f.d];p.classList.toggle('carrying',f.carrying);p.classList.toggle('blocked',f.event==='blocked');voyage?.step(el,f,success,el.id!=='island');el.classList.toggle('success',success);const tiles=el.children,land=tiles[f.y*el._mission.size+f.x];if(land?.classList.contains('tile'))land.classList.add('trail');const chest=tiles[el._mission.chest[1]*el._mission.size+el._mission.chest[0]];if(chest){if(f.x===el._mission.chest[0]&&f.y===el._mission.chest[1])el._treasureRevealed=true;const show=!f.carrying&&(!el._mission.hideTreasure||el._treasureRevealed);const text=show?'💰':'';if(chest.textContent!==text)chest.textContent=text;chest.classList.toggle('treasure',show);chest.classList.toggle('treasure-collected',!!f.carrying);}}
function drawOwn(){if(state&&!meta.teacher)makeIsland($('island'),mission(),training?'captain':variantFor(state.me));}
function apply(d){meta=d;if(settingUp&&d.state?.phase==='ended'){state=null;render();return;}const oldState=state;state=d.state;
 if (state && oldState?.id===state.id && state.round===oldState.round && state.phase!=='build' && state.phase!=='paused') {
   clearTimeout(saveTimer);
   dirty=false;
 }
if(training&&(!state||!['lobby','results'].includes(state.phase))){training=false;testRun=null;debugStep=-1;}if($('stepEditor').open&&(!state||!editable()))$('stepEditor').close();if(state){if(testRun&&oldState?.phase!=='paused'&&state.phase==='paused')trainingPausedAt=Date.now();if(testRun&&trainingPausedAt&&state.phase!=='paused'){testAt+=Date.now()-trainingPausedAt;trainingPausedAt=null;}offset=state.serverNow-Date.now();const key=state.id+':'+state.round;if(key!==roundKey){roundKey=key;failedTest=false;if(state.challenge?.supported){$('repeatCount').value='3';$('repeatOp').value='move';$('moreBlocks').open=true;}program=structuredClone(me()?.program||[]);debugStep=-1;revision=me()?.revision||0;version++;dirty=false;$('status').textContent='';predictionChoice=null;grouping=me()?.sections||null;testRun=null;lastScene='';replayNodes=[];renderProgram();drawOwn();}else revision=Math.max(revision,me()?.revision||0);}render();animate();}
let selectionKey='';
function renderPlayerSelection(s,teacher){
 const box=$('playerSelection');box.hidden=!teacher||!['lobby','results'].includes(s.phase);if(box.hidden)return;
 const students=s.players.filter(p=>!p.bot),key=JSON.stringify([s.id,s.phase,students.map(p=>[p.id,p.name,p.joined,p.selected,p.livesRemaining,p.eliminated])]);if(selectionKey===key)return;selectionKey=key;
 box.innerHTML='<h3>Players for the next duel</h3><p>Tick students to play. Untick to sit out. Scores are kept, and students can return in a later round. Selected students must join before they can play.</p><div class="toolbar"><button data-select="all">Select all</button><button data-select="none">Clear selection</button></div><div class="playerChoices">'+students.map(p=>`<label><input type="checkbox" value="${esc(p.id)}" ${p.selected!==false&&!p.eliminated?'checked':''} ${p.eliminated?'disabled':''}>${esc(p.name)} <small>${p.eliminated?'Out of lives':p.joined?'Joined':'Not joined yet'}${s.livesEnabled?' · '+p.livesRemaining+' lives':''}</small></label>`).join('')+'</div>';
}
$('playerSelection').addEventListener('change',async()=>{
 const ids=[...$('playerSelection').querySelectorAll('input:checked')].map(el=>el.value);$('playerSelection').querySelectorAll('input,button').forEach(el=>el.disabled=true);await command('participants',{studentIds:ids});selectionKey='';render();
});
$('playerSelection').addEventListener('click',async e=>{const button=e.target.closest('[data-select]');if(!button)return;const ids=button.dataset.select==='all'?state.players.filter(p=>!p.bot&&!p.eliminated).map(p=>p.id):[];$('playerSelection').querySelectorAll('input,button').forEach(el=>el.disabled=true);await command('participants',{studentIds:ids});selectionKey='';render();});
function render(){const s=state,teacher=meta.teacher;$('eliminated').hidden=true;$('livesStatus').hidden=!s?.livesEnabled||teacher||!me()?.joined;if(s?.livesEnabled&&!teacher&&me()?.joined)$('livesStatus').textContent='Lives: '+ '♥'.repeat(me().livesRemaining)+'♡'.repeat((s.startingLives??3)-me().livesRemaining)+' · '+me().livesRemaining+' / '+(s.startingLives??3)+' · A loss costs one life. Draws keep your lives.';document.body.classList.toggle('prediction-mode',predictionRound());$('codeHeading').textContent=predictionRound()?'Supplied code':'My code';$('roundTester').hidden=!teacher||!meta.preview;$('testRoundPlay').hidden=!s;$('testRoundPlay').href='/codequest.html?game='+encodeURIComponent(game)+'&test=1&as=demo-1';renderChallenge();workspaceMode();if(previousCodingPhase==='build'&&['launch','replay'].includes(s?.phase))countdownTone(0);previousCodingPhase=s?.phase;opening.sync(s,teacher);levelBriefing.sync(s,teacher,sound,training);soundtrack.sync(s,training);attention.sync(s,sound);document.body.classList.toggle('revealing',!training&&!!s&&(['replay','results'].includes(s.phase)||s.phase==='paused'&&s.beforePause==='replay'));if(dirty&&s?.phase==='build'&&!busy&&!me()?.ready){clearTimeout(saveTimer);saveTimer=setTimeout(save,250);}$('intro').hidden=!!s;$('setup').hidden=!teacher;$('introHint').textContent=teacher?'Select an assigned class. These are coding puzzles; the selected question set only supplies your class roster.':'Ask your teacher to open CodeQuest, then refresh this page.';
 if(teacher&&!s&&!$('class').options.length){for(const r of meta.classes||[]){const o=document.createElement('option');o.value=r.id;o.textContent=r.name;$('class').append(o);}$('create').disabled=!$('class').options.length;if(!$('class').options.length)$('introHint').textContent='Assign a class to this activity in My games first, or use the sample duel.';}
 $('teacher').hidden=!teacher||!s;$('lobby').hidden=teacher||!s||!['lobby','results'].includes(s.phase)&&!!s.pairs.find(p=>[p.a,p.b].includes(s.me))||s?.phase==='ended';$('game').hidden=!s||s.phase==='lobby'||s.phase==='ended'||!teacher&&!s.pairs.some(p=>[p.a,p.b].includes(s.me));$('final').hidden=!s||s.phase!=='ended';$('stage').hidden=true;if(!s){voyage?.sync(null);return;}if(training){$('lobby').hidden=true;$('game').hidden=false;}
 const joined=s.players.filter(p=>p.joined&&!p.bot);
 const readyCount=joined.filter(p=>p.selected!==false&&!p.eliminated).length;
 const minimum=s.preview?1:2;
 const closedLobby=teacher&&meta.needsReopening&&s.phase!=='ended';
 $('reopenDuel').hidden=!closedLobby;
renderLiveDeck(s);renderPlayerSelection(s,teacher);$('joined').textContent=joined.length+' learners joined · '+(s.preview?'Sample only · no marks saved':'Coding challenge · quiz marks unchanged');$('rosterNames').textContent=s.players.filter(p=>!p.bot).map(p=>p.name+' — '+(p.ready?'code locked':p.joined?'joined':'not joined')).join(' · ');$('start').hidden=s.phase!=='lobby';$('start').disabled=readyCount<minimum||closedLobby;
 if(closedLobby||(teacher&&s.phase==='lobby')) {
   $('joined').textContent=closedLobby?'The activity deadline has passed. Reopen this duel so learners can join.':
     readyCount+' ready to play · '+(readyCount>=minimum?'Ready to start':(minimum-readyCount)+' more needed to start');
 }
 $('next').disabled=$('start').disabled;$('pause').hidden=!['countdown','build','launch','replay','paused'].includes(s.phase);$('pause').textContent=s.phase==='paused'?'Resume everyone':'Pause everyone';$('next').hidden=s.phase!=='results'||s.round>=s.rounds;$('new').hidden=s.phase!=='ended';$('finish').hidden=s.phase==='ended';
 $('joinLink').value=location.origin+meta.joinUrl;$('sample').hidden=!s.preview;$('sample').href='/codequest.html?game='+encodeURIComponent(game)+'&test=1&as=demo-1';
 $('duelGuide').hidden=s.phase!=='lobby'||!me();
 $('lobbyText').textContent=me()?.joined?(s.phase==='lobby'?'You’re in. Try the practice voyage while you wait. The round starts automatically.':'Wait for your teacher to start the next round.'):'Select Join to take part in the next round.';$('join').hidden=!!me()?.joined||!me();$('practice').hidden=!me()?.joined||teacher||s.phase!=='lobby';if(me()?.selected===false)$('lobbyText').textContent='You are sitting out the next duel. Your teacher can select you again between rounds.';if(!me()&&!teacher)$('lobbyText').textContent='Your teacher selected another class. Ask them to check your class roster.';
 $('round').textContent=`ROUND ${s.round} OF ${s.rounds}${s.preview?' · SAMPLE · NO MARKS SAVED':''}`;$('missionTitle').textContent=mission().title;$('hint').textContent=mission().hint+(mission().blockLimit&&!predictionRound()?' Use Repeat: this island allows '+mission().blockLimit+' blocks.':'');if(training)$('round').textContent='PRACTICE · NO TIMER · NO SCORE';
 const pickerKey=s.id+':'+s.round+':'+s.pairs.map(p=>p.id).join(',');if(teacher&&pairPickerKey!==pickerKey){pairPickerKey=pickerKey;$('pairs').replaceChildren();if(s.pairs.length){const label=document.createElement('label');label.textContent='Watch a duel';const select=document.createElement('select');select.setAttribute('aria-label','Watch a duel');for(const p of s.pairs){const option=document.createElement('option');option.value=p.id;option.textContent=name(s.players.find(x=>x.id===p.a))+' vs '+name(s.players.find(x=>x.id===p.b));select.append(option);}select.value=pair()?.id;select.onchange=()=>{selectedPair=select.value;lastScene='';render();};label.append(select);$('pairs').append(label);}}

 const current=pair(),a=s.players.find(p=>p.id===current?.a),b=s.players.find(p=>p.id===current?.b);$('versus').textContent=current?name(a)+' ⚔ '+name(b):'';
 const replay=['replay','results'].includes(s.phase)||s.phase==='paused'&&s.beforePause==='replay';const staged=!!current&&(s.phase==='countdown'||s.phase==='launch'||s.phase==='paused'&&['countdown','launch'].includes(s.beforePause));$('stage').hidden=!staged;if(staged){renderFaces(a,b);const briefing=(s.phase==='countdown'||s.phase==='paused'&&s.beforePause==='countdown')&&((s.phase==='paused'?s.pausedAt:now())<s.buildAt-3000);$('versusFaces').hidden=briefing;$('stageLabel').textContent=s.phase==='paused'?'PAUSED TOGETHER':s.phase==='countdown'?'ALL PIRATES ON DECK':'HANDS OFF YOUR CODE';$('stageTitle').textContent=(s.phase==='countdown'||s.phase==='paused'&&s.beforePause==='countdown')?'Get ready to code!':'Pirates, set sail!';$('stageNames').textContent=s.phase==='launch'&&s.allReadyLaunch?'Everyone is ready! Setting sail now.':teacher?'Every pair starts together.':'Same island. Your own code.';if(briefing){$('stageLabel').textContent='THIS ROUND';$('stageTitle').textContent=s.mission?.blocks.includes('repeat')?(s.mission.repeatRequired?'Use Repeat this round':'Repeat is available this round'):'No Repeat this round';$('stageNames').textContent=s.mission?.blocks.includes('repeat')?'Set the × number to run an action more than once.':'Use one action at a time. Each block runs once.';}$('game').hidden=true;}$('workspace').hidden=teacher||replay&&!training;$('replay').hidden=!replay||training;$('ownName').textContent=name(me());const ownPirate=$('island').querySelector('.pirate');if(ownPirate)setVariant(ownPirate,training?'captain':variantFor(s.me),avatarFor(s.me));$('rivalStatus').textContent=(a?.id===s.me?b:a)?.ready?'Opponent ready. Their code stays hidden until the reveal.':predictionRound()?'Your opponent is choosing the hidden treasure square.':'Your opponent is planning their route.';
 $('palette').hidden=predictionRound();$('test').hidden=predictionRound();$('controlHint').textContent=controlHelp();$('moreBlocks').hidden=predictionRound()||training||s.round<3;$('practiceHint').hidden=!training;$('practiceHint').textContent=training?(s.requireReturn===false?'Test this code, then debug the highlighted step. Collect the treasure to win.':'Test this code, then debug the highlighted step. Collect the treasure and bring it home.'):'';$('ready').textContent=state.challenge?.supported?'Ready · my route works':training?'Ready for duels ⚔':'Ready ⚔';$('rivalStatus').hidden=training;$('classProgress').textContent=s.classProgress?`${s.classProgress.ready} / ${s.classProgress.learners} pirates ready · ${s.classProgress.finished} / ${s.classProgress.total} duels completed`:'';for(const id of ['test','ready','addRepeat'])$(id).disabled=!editable();if(predictionRound())$('ready').disabled=s.phase!=='build'||!!me()?.ready;$('palette').querySelectorAll('button').forEach(b=>b.disabled=!editable());$('program').querySelectorAll('button').forEach(b=>b.disabled=!editable());if(!training&&me()?.ready)$('saveState').textContent=predictionRound()?'Treasure choice locked. Watch your pirate.':'Code locked. Waiting for the shared reveal.';
 if(replay&&current){const key=s.id+':'+s.round+':'+current.id+':'+a?.avatar+':'+b?.avatar;if(lastScene!==key){lastScene=key;lastFrame=-1;celebrated=false;replayNodes=[];$('replayBoards').replaceChildren();for(const p of [a,b]){const card=document.createElement('section');card.className='replayCard';const h=document.createElement('h3');h.textContent=name(p);const island=document.createElement('div');island.className='island';makeIsland(island,s.mission,variantFor(p.id),avatarFor(p.id));const code=document.createElement('div');code.className='replayCode';p.program.forEach((block,i)=>{const line=document.createElement('span');line.className='codeLine block-'+block.op;line.dataset.index=i;line.textContent=blockText(block);code.append(line);});const result=document.createElement('p');
 const meter=document.createElement('progress');
 meter.max=Math.max(1,p.result.frames.length-1);
 meter.value=0;
 meter.setAttribute('aria-label',name(p)+' · instructions completed');
 card.append(h,meter,island,code,result);
 $('replayBoards').append(card);
 replayNodes.push({p,island,code,result,meter});}}}
 voyage?.sync(s,me(),teacher,training,sound);
 if(s.phase==='ended')renderFinal(s);else if(finalReveal){finalReveal.cancel();finalReveal=null;delete $('podium').dataset.results;}
 if(!teacher&&me()?.eliminated&&!replay&&s.phase!=='ended'){$('eliminated').hidden=false;$('lobby').hidden=true;$('game').hidden=true;$('stage').hidden=true;}
 if(!teacher&&me()?.eliminated&&s.phase==='results'){$('eliminated').hidden=false;$('lobby').hidden=true;$('game').hidden=true;}
}
function highlightExecution(root,blocks,f,index){
 const block=blocks[f.block];let iteration='';
 if(block?.op==='repeat'){const before=blocks.slice(0,f.block).reduce((n,b)=>n+(b.op==='repeat'?b.count*b.body.length:1),0);iteration='↻ '+Math.min(block.count,Math.floor(Math.max(0,index-1-before)/block.body.length)+1)+' of '+block.count;}
 root.querySelectorAll('[data-index]').forEach(el=>{const active=Number(el.dataset.index)===f.block;el.classList.toggle('active',active);el.dataset.iteration=active?iteration:'';});
}
function celebrationCaptain(p,rank){
 const card=document.createElement('section');card.className='victoryCaptain';card.dataset.player=p.id;
 if(rank){card.dataset.rank=rank;const medal=document.createElement('span');medal.className='podiumMedal';medal.textContent=['🥇','🥈','🥉'][rank-1];medal.setAttribute('aria-label','Place '+rank);card.append(medal);}
 const stage=document.createElement('div');stage.className='captainTreasure';
 const pirate=document.createElement('div');pirate.className='pirate portrait';pirate.innerHTML=pirateMarkup();setVariant(pirate,variantFor(p.id),avatarFor(p.id));pirate.dataset.facing='south';pirate.setAttribute('role','img');pirate.setAttribute('aria-label',name(p)+' pirate');
 const gold=document.createElement('span');gold.className='celebrationGold';gold.setAttribute('aria-hidden','true');gold.textContent='💰';stage.append(pirate,gold);
 const label=document.createElement('strong');label.textContent=name(p);card.append(stage,label);
 if(rank){const score=document.createElement('span');score.textContent=p.wins+(state.scoring==='mastery'?' stars · ':' wins · ')+p.solved+' solved';card.append(score);}return card;
}
let finalReveal;
function renderFinal(s){
 const teamOnly=s.rounds===1 && s.raid && s.raid.hits!=null;
 $('final').querySelector('p').textContent=teamOnly?s.raid.hits+' hits · '+s.raid.target+' needed. Every solution helped the crew!':'Three cheers for our treasure champions!';
 const ranked=s.players.filter(p=>!p.bot&&p.joined).sort((a,b)=>(s.livesEnabled?(Number(a.eliminated)-Number(b.eliminated)||(b.eliminatedRound||0)-(a.eliminatedRound||0)):0)||b.wins-a.wins||b.solved-a.solved);
 const key=JSON.stringify([s.id,ranked.map(p=>[p.id,p.name,p.avatar,p.wins,p.solved])]);if($('podium').dataset.results===key)return;$('podium').dataset.results=key;
 finalReveal?.cancel();
 $('podium').replaceChildren(...(teamOnly?[]:ranked.slice(0,3)).map((p,i)=>{const card=celebrationCaptain(p,i+1);card.dataset.name=name(p);return card;}));
 $('leaders').replaceChildren();ranked.forEach((p,i)=>{const row=document.createElement('div');row.className='leader';row.innerHTML=`<span>${teamOnly?(p.solved?'⭐':'⚓'):i<3?['🥇','🥈','🥉'][i]:i+1}</span><strong>${esc(p.name)}</strong><span>${teamOnly?'':p.wins+(s.scoring==='mastery'?' stars · ':' wins · ')}${p.solved} solved</span>`;$('leaders').append(row);});
 if(teamOnly){
   $('finalTitle').textContent=s.raid.won?'Together we beat the Kraken!':'The Kraken escaped!';
   $('final').querySelector('details').hidden=false;
   return;
 }
 finalReveal=ColonyCelebration.revealPodium({stage:$('final'),cards:[...$('podium').children],heading:$('finalTitle'),finale:ranked.length?'Our winning pirates!':'Voyage complete',extras:[$('final').querySelector('details')],onReveal:()=>{if(sound)tone(true);}});
}
function victory(s,t){
 const box=$('duelVictory'),replay=s.phase==='replay'||s.phase==='paused'&&s.beforePause==='replay';
 const show=!training&&!!pair()&&!(s.phase==='results'&&!meta.teacher&&me()?.eliminated)&&replayNodes.length>0&&(s.phase==='results'||replay&&s.replayEnd&&t>=s.replayEnd-6000);
 box.hidden=!show;for(const id of ['replayBoards','replayHeading','winner'])$(id).hidden=show;
 if(show&&!meta.teacher)$('lobby').hidden=true;
 if(!show)return;
 const match=pair(),key=s.id+':'+s.round+':'+match?.id+':'+match?.winner;
 if(box.dataset.match!==key){box.dataset.match=key;
 const winners=match?.winner?replayNodes.filter(r=>r.p.id===match.winner):replayNodes.filter(r=>r.p.result.success);
 $('victoryPirates').replaceChildren(...winners.map(r=>celebrationCaptain(r.p)));
 $('duelVictory').querySelector('.eyebrow').textContent=s.raid?'CREW CHALLENGE':s.scoring==='mastery'?'MASTERY':'TREASURE DUEL COMPLETE';
 $('victoryTitle').textContent=s.raid?(s.raid.won?'Kraken defeated!':'The Kraken escaped!'):
   s.scoring==='mastery'?(winners.length?'Mission stars earned!':'Keep exploring, captains!'):
   match?.winner?'WINNER':winners.length?'A brilliant draw!':'Keep exploring, captains!';
 const crew=s.raid;
 const detail=crew?crew.hits+' hits from '+crew.crew+' captains · '+crew.target+' needed. No lives lost.':match.reason;
 $('victoryReason').textContent=(detail||'')+(!meta.teacher&&me()?.result?.success?'  +5 coins · Open Gear to equip rewards.':'');
 }
 $('victoryNote').textContent=s.phase==='paused'?'Celebration paused — waiting for your teacher.':'Your teacher will launch the next voyage.';
}

function animate(){if(!state||document.hidden)return;const s=state,t=s.phase==='paused'?s.pausedAt:now();if(!assessment){victory(state,state.phase==='paused'?state.pausedAt:now());const stageTime=(s.phase==='countdown'||s.phase==='paused'&&s.beforePause==='countdown')?s.buildAt:s.launchAt;const count=Math.ceil((stageTime-t)/1000);if(meta.teacher)$('deckClock').textContent=s.phase==='paused'?'Paused':s.phase==='build'?Math.max(0,Math.ceil((s.deadline-t)/1000))+'s':s.phase==='countdown'||s.phase==='launch'?Math.max(0,count)+'s':s.phase==='replay'?'Sailing!':s.phase==='results'?'Round complete':'On deck';$('stageCount').textContent=s.phase==='paused'?'Ⅱ':count>3?'⚓':Math.max(1,count);$('clock').textContent=training?'Practice':s.phase==='paused'?'Paused':s.phase==='build'?Math.max(0,Math.ceil((s.deadline-t)/1000))+'s':s.phase==='replay'?'Set sail!':s.phase==='results'?'Results':'On deck';$('fitClock').textContent=$('clock').textContent;$('clock').classList.toggle('urgent',s.phase==='build'&&s.deadline-t<11000);const remaining=Math.ceil((s.deadline-t)/1000),buildKey=s.id+':'+s.round+':'+remaining;if(s.phase==='build'&&!training&&remaining>0&&remaining<=5&&buildKey!==lastBuildSecond){lastBuildSecond=buildKey;countdownTone(remaining);}const cue=['countdown','launch'].includes(s.phase)&&count<=3&&count>0?s.id+':'+s.round+':'+s.phase+':'+count:'';if(cue&&cue!==lastCue){lastCue=cue;tone();}}
 if(testRun&&(training||s.phase==='build')){const i=Math.max(0,Math.min(testRun.frames.length-1,Math.floor((now()-testAt)/650))),f=testRun.frames[i];if(testRun.shown===i)return;testRun.shown=i;frame($('island'),f,i===testRun.frames.length-1&&testRun.success);
 if (testRun.flagVisits) for (const visit of testRun.flagVisits) visit.tile.classList.toggle('flag-visited',visit.at >= 0 && visit.at <= i);
 highlightExecution($('program'),program,f,i);$('program').querySelectorAll('li').forEach((li,k)=>{li.classList.toggle('active',k===f.block);if(k===f.block){keepStepVisible(li);}});if(i===testRun.frames.length-1){
 if (assessment && testRun.success && !testRun.completionShown) {
   testRun.completionShown = true;
   assessment.onFinished?.();
 }
 if(!assessment&&!predictionRound()&&testRun.success&&failedTest){voyage?.play('debug');failedTest=false;}
 if(!assessment&&!testRun.success)failedTest=true;
 const reason=voyage?CodeVoyage.feedback(testRun,mission()):testRun.reason;
 const failed=testRun.frames.find(f=>['blocked','miss'].includes(f.event));debugStep=testRun.success?-1:failed?.block??-1;$('program').querySelectorAll('li').forEach((li,k)=>li.classList.toggle('debug',k===debugStep));$('testResult').textContent=testRun.assessmentReport || (predictionRound()?testRun.reason:testRun.success?(!training&&state.challenge?.supported?'Your route works! Try Repeat as an optional bonus, or press Ready.':!training&&state.challenge?.kind==='simplify'&&!state.challenge.supported&&C.blockCount(program)>mission().blockLimit?'The route works! Reduce it to '+mission().blockLimit+' blocks before Ready.':mission().requireReturn===false?'Code tested — treasure collected!':'Code tested — treasure safely home!'):training?(testRun.carrying?'Treasure found! Add two left turns and a move to go home.':debugStep===1?'Let’s debug! Tap step 2 and change it to Collect.':testRun.reason):debugStep>=0?'Let’s debug! Tap step '+(debugStep+1)+' to change it. '+reason:'Let’s debug! '+reason);}}
 if(!training&&pair()&&(['replay','results'].includes(s.phase)||s.phase==='paused'&&s.beforePause==='replay')){const index=Math.max(0,Math.floor((t-s.replayAt)/(s.replayStepMs||650)));for(const r of replayNodes){const i=Math.min(index,r.p.result.frames.length-1),f=r.p.result.frames[i],done=index>=r.p.result.frames.length;if (r.lastIndex===i && r.done===done) continue;
 r.lastIndex=i;r.done=done;r.meter.value=i;
 frame(r.island,f,done&&r.p.result.success);highlightExecution(r.code,r.p.program,f,i);r.code.querySelectorAll('.codeLine').forEach((n,k)=>{n.classList.toggle('active',k===f.block&&!done);if(k===f.block&&!done&&r.activeBlock!==f.block){r.activeBlock=f.block;r.code.scrollTop=Math.max(0,n.offsetTop-r.code.clientHeight/2+n.offsetHeight/2);}});r.result.textContent=done?r.p.result.reason+' · '+r.p.result.steps+' actions':'';}const finished=replayNodes.length&&replayNodes.every(r=>index>=r.p.result.frames.length);const p=pair();$('winner').textContent=finished?(s.raid?'Ready the cannons!':s.scoring==='mastery'?'Every success earns a star.':p.winner?name(s.players.find(x=>x.id===p.winner))+' wins this voyage!':replayNodes.every(r=>r.p.result.success)?(s.challenge?.hiddenTreasure?'A brilliant draw — both found the hidden treasure!':s.requireReturn===false?'A brilliant draw — both collected treasure!':'A brilliant draw — both brought treasure home!'):'No winner yet. Improve your routes next time.'):'Watch the highlighted blocks guide each pirate.';if(index!==lastFrame){lastFrame=index;if(finished&&!celebrated){celebrated=true;tone(true);}}}
}
for(const op of ['move','left','right','collect']){$('palette').append(tile(op,()=>add({op})));$('stepChoices').append(tile(op,()=>editStep(i=>program[i]={op})));}
const repeatChoice=tile('repeat',()=>{$('editRepeat').hidden=false;$('editRepeatCount').focus();});repeatChoice.id='stepRepeat';$('stepChoices').append(repeatChoice);
$('replaceRepeat').onclick=()=>editStep(i=>program[i]={op:'repeat',count:Number($('editRepeatCount').value),body:[{op:$('editRepeatOp').value}]});
$('closeStep').onclick=()=>$('stepEditor').close();$('stepEditor').addEventListener('click',e=>{if(e.target===$('stepEditor'))$('stepEditor').close();});$('earlier').onclick=()=>editStep(i=>{[program[i-1],program[i]]=[program[i],program[i-1]];});$('later').onclick=()=>editStep(i=>{[program[i+1],program[i]]=[program[i],program[i+1]];});$('removeStep').onclick=()=>editStep(i=>program.splice(i,1));
$('practice').onclick=()=>{if(!me()?.joined||state.phase!=='lobby')return;training=true;dirty=false;version++;program=[{op:'move'},{op:'move'}];testRun=null;debugStep=-1;clearTimeout(saveTimer);$('testResult').textContent='';renderProgram();drawOwn();render();};
$('addRepeat').onclick=()=>add({op:'repeat',count:Number($('repeatCount').value),body:[{op:$('repeatOp').value}]});$('test').onclick=async()=>{if(!editable())return;if(!training&&state.challenge?.kind==='predict'&&!me()?.predictions?.some(p=>JSON.stringify(p.program)===JSON.stringify(program))){if(!predictionChoice){$('status').textContent='Tap the square where your pirate will finish before testing.';return;}const v=version;if(!await command('predict',{program:structuredClone(program),cell:predictionChoice})||v!==version)return;}try{testRun=C.run(editingMission(),program);testAt=now();debugStep=-1;$('testResult').textContent=assessment?'Testing your code…':'Testing your code… your opponent cannot see this.';makeIsland($('island'),mission(),training?'captain':variantFor(state.me));tone();if (assessment) {
  const flags = assessment.flags;
  const arrivals = flags.map(([x,y]) => testRun.frames.findIndex(frame => frame.x === x && frame.y === y));
  testRun.flagVisits = Array.from($('island').querySelectorAll('.assessment-flag'), flag => ({tile:flag.parentElement, at:arrivals[Number(flag.dataset.flag)]}));
  const visited = arrivals.filter(index => index >= 0).length;
  const count = C.blockCount(program);
  const report = [testRun.reason];
  if(assessment.practice&&!testRun.success){
    const last=testRun.frames.at(-1),bad=testRun.frames.find(f=>['miss','blocked'].includes(f.event));
    if(bad)report[0]='Tap step '+(bad.block+1)+' to fix it. '+(bad.event==='miss'?'Collect only when standing on the chest.':'The path is blocked. Turn before moving again.');
    else if(C.at([mission().chest],last.x,last.y))report[0]='You reached the chest! Add Collect and test again.';
    else report[0]='Your pirate stopped facing '+['up','right','down','left'][last.d]+'. Follow the arrow to plan your next move.';
  }
  if (flags.length) report.push(visited + ' of ' + flags.length + ' flags visited.');
  if (assessment.starterCount && mission().repeatRequired) {
    const saved = assessment.starterCount - count;
    report.push('Starting code: ' + assessment.starterCount + ' blocks. Your code: ' + count + '.' + (saved > 0 ? ' You saved ' + saved + (saved === 1 ? ' block!' : ' blocks!') : ''));
  }
  testRun.assessmentReport = report.join(' ');
  assessment.onChange(structuredClone(program));
  assessment.onRun(structuredClone(program));
} else if(!training)recordTest(structuredClone(program));}catch(e){$('status').textContent=e.message;}};
$('ready').onclick=async()=>{if(predictionRound()){if(state.phase!=='build'||me()?.ready)return;if(!predictionChoice){$('status').textContent='Choose where the treasure is hiding before Ready.';return;}const cell=[...predictionChoice];if(await command('ready',{cell})){testRun=C.run(mission(),program);testRun.success=cell[0]===mission().chest[0]&&cell[1]===mission().chest[1];testRun.reason=testRun.success?'You found the hidden treasure!':'The treasure was on another square. Follow the code to see why.';testAt=now();drawOwn();}return;}if(!training&&!state.challenge?.supported){try{C.checkBudget(mission(),program);}catch(e){$('status').textContent=e.message;return;}}if(training){leavePractice();return;}if(!editable())return;if(state.challenge?.kind==='predict'&&!me()?.predictions?.some(p=>JSON.stringify(p.program)===JSON.stringify(program))){$('status').textContent='Predict an ending square and test your code before Ready.';return;}if(!confirm('Lock your code? You cannot edit until the next round.'))return;clearTimeout(saveTimer);while(busy)await new Promise(r=>setTimeout(r,80));if(await command('ready',{program,...sectionPayload()})){dirty=false;renderProgram();}};
$('fitCode').onclick=()=>{fitCode=!fitCode;workspaceMode();};window.addEventListener('resize',scheduleLayout);if(typeof ResizeObserver==='function')new ResizeObserver(scheduleLayout).observe($('codeCanvas'));
$('loadTestRound').onclick=async()=>{if(state&&!['lobby','ended','results'].includes(state.phase)&&!confirm('Replace this sample round? Your real class game is unaffected.'))return;settingUp=false;if(await command('sampleRound',{roundNumber:Number($('testRound').value),requireReturn:$('testGoal').value==='return',scoring:$('scoring').value,raids:$('testRaid').value,challengeMode:$('challengeMode').value}))$('testRoundStatus').textContent='Round '+state.round+' loaded. Open Play selected round to try it.';};
$('reopenDuel').onclick=()=>command('reopen');
$('scoring').onchange=()=>{
  const mastery=$('scoring').value==='mastery';
  if(mastery)$('livesMode').value='off';
  $('livesMode').disabled=mastery;
  $('startingLives').disabled=mastery;
};
$('create').onclick=()=>{settingUp=false;return command('create',{rosterId:$('class').value,seconds:Number($('seconds').value),rounds:Number($('rounds').value),livesEnabled:$('livesMode').value==='on',startingLives:Number($('startingLives').value),requireReturn:$('goal').value==='return',learningChallenges:true,scoring:$('scoring').value,raids:$('raids').value,challengeMode:$('challengeMode').value});};for(const id of ['start','pause','next','finish','join'])$(id).onclick=()=>{if(id==='finish'&&!confirm('Finish this coding competition?'))return;if(id==='start'){opening.open();return;}command(id);};$('new').onclick=()=>{settingUp=true;state=null;roundKey='';$('class').replaceChildren();render();};$('copy').onclick=async()=>{try{await navigator.clipboard.writeText($('joinLink').value);$('copy').textContent='Copied';}catch{$('joinLink').select();$('status').textContent='Copy the selected joining link.';}};$('music').onclick=()=>soundtrack.toggle();$('sound').onclick=()=>{sound=!sound;voyage?.mute(!sound);$('sound').textContent=sound?'Effects on':'Effects off';$('sound').setAttribute('aria-pressed',String(sound));attention.sync(state,sound);tone();};$('fullscreen').onclick=()=>{if(document.fullscreenElement)document.exitFullscreen();else document.documentElement.requestFullscreen?.();};

let watchStudentId='', watchRun=null, watchKey='';
function renderWatchStudent(s){
 if(!meta?.teacher)return;
 let panel=$('watchStudentPanel');
 if(!panel){panel=document.createElement('section');panel.id='watchStudentPanel';panel.className='panel';panel.style.cssText='background:#fff8e8;color:#173c44;padding:24px;overflow:auto';panel.innerHTML='<div class="toolbar"><h2>Watch a student live</h2><label>Student <select id="watchStudentPicker"></select></label><button id="projectStudent">⛶ Full screen</button></div><p>Live saved code and latest test run · read-only classroom view</p><h3 id="watchStudentStatus"></h3><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:24px"><div id="watchStudentIsland" class="island" style="width:100%;max-width:560px;aspect-ratio:1"></div><div><h3>Student’s code</h3><ol id="watchStudentCode"></ol><p id="watchStudentResult"></p></div></div>';$('liveDeck').after(panel);$('watchStudentPicker').onchange=e=>{watchStudentId=e.target.value;watchKey='';renderWatchStudent(state);};$('projectStudent').onclick=()=>document.fullscreenElement?document.exitFullscreen():panel.requestFullscreen().catch(()=>{});}
 const rows=s.players.filter(p=>!p.bot&&p.joined),picker=$('watchStudentPicker'),signature=JSON.stringify(rows.map(p=>[p.id,p.name]));
 if(picker.dataset.key!==signature){picker.dataset.key=signature;picker.innerHTML='<option value="">Choose a student</option>'+rows.map(p=>`<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('');}
 if(!rows.some(p=>p.id===watchStudentId))watchStudentId='';picker.value=watchStudentId;
 const p=rows.find(p=>p.id===watchStudentId);$('watchStudentIsland').hidden=!p;
 if(!p){watchRun=null;$('watchStudentStatus').textContent='Select a student to follow their gameplay.';$('watchStudentCode').replaceChildren();$('watchStudentResult').textContent='';return;}
 $('watchStudentStatus').textContent=p.name+' · Round '+s.round+' · '+(p.ready?'Submitted':s.phase==='paused'?'Paused':'Working');
 const key=JSON.stringify([s.id,s.round,p.id,p.program,p.lastTest?.at,p.result]);if(key===watchKey)return;watchKey=key;
 const result=p.result||p.lastTest?.result,blocks=p.result?p.program:p.lastTest?.program||p.program||[];
 makeIsland($('watchStudentIsland'),s.mission,variantFor(p.id),p.avatar);
 $('watchStudentIsland').style.gridTemplate='repeat('+s.mission.size+',minmax(0,1fr)) / repeat('+s.mission.size+',minmax(0,1fr))';
 $('watchStudentCode').innerHTML=(p.program||[]).map(b=>`<li style="padding:12px;margin:8px 0;background:#e4f2ee;border-radius:10px">${esc(blockText(b))}</li>`).join('')||'<li>No code saved yet.</li>';
 $('watchStudentResult').textContent=result?'Latest run: '+result.reason:'Waiting for the student to test their code.';
 watchRun=result?.frames?.length?{result,at:performance.now(),blocks}:null;
}
setInterval(()=>{if(!watchRun||!$('watchStudentIsland')||state?.phase==='paused')return;const i=Math.min(Math.floor((performance.now()-watchRun.at)/650),watchRun.result.frames.length-1);frame($('watchStudentIsland'),watchRun.result.frames[i],i===watchRun.result.frames.length-1&&watchRun.result.success);},100);
function renderLiveDeck(s){renderWatchStudent(s);const fingerprint=JSON.stringify([s.id,s.round,s.phase,s.live,s.mission.title]);if($('liveDeck').dataset.renderKey===fingerprint)return;$('liveDeck').dataset.renderKey=fingerprint;const rows=s.live||[],ready=rows.filter(p=>p.ready).length,tested=rows.filter(p=>p.tests>0).length,total=rows.length;$('deckTitle').textContent=s.phase==='lobby'?'Gather your coding crew':s.phase==='launch'&&s.allReadyLaunch?'Everyone ready — set sail!':'Round '+s.round+' · '+s.mission.title;$('deckStats').replaceChildren();for(const [value,label]of [[ready+' / '+total,'Learners ready'],[tested,'Have tested code'],[rows.reduce((n,p)=>n+p.tests,0),'Code tests'],[rows.filter(p=>p.repeated).length,'Using Repeat']]){const card=document.createElement('div'),n=document.createElement('strong'),caption=document.createElement('span');n.textContent=value;caption.textContent=label;card.append(n,caption);$('deckStats').append(card);}$('deckProgress').value=total?ready/total*100:0;$('deckInsight').textContent=s.phase==='lobby'?'Open the pirate story, then start when your crew has joined.':s.phase==='paused'?'The class is paused. Resume when everyone is ready to listen.':ready===total&&total?'Every learner has locked their code. The reveal starts promptly.':tested===0?'Encourage your crew to test their route before pressing Ready.':tested+' learner'+(tested===1?' has':'s have')+' tested code. '+(total-ready)+' still preparing — encourage them to test their route, then press Ready.';if(s.challenge?.hiddenTreasure)$('deckInsight').textContent='Learners read the supplied code and select the hidden treasure square. Ready locks their prediction and sends their pirate.';$('deckPending').textContent=rows.filter(p=>!p.ready).map(p=>p.name+(p.tests?' · '+p.tests+' tests':' · no tests yet')).join('   •   ')||(total?'All captains ready!':'Learners will appear when the round starts.');const list=$('deckActivity'),key=JSON.stringify(rows.map(p=>[p.id,p.activity]));if(list.dataset.key!==key){list.dataset.key=key;list.replaceChildren();for(const p of rows.filter(p=>p.activity).sort((a,b)=>b.activity.at-a.activity.at).slice(0,6)){const li=document.createElement('li');li.textContent=p.name+' '+p.activity.kind+' · '+new Date(p.activity.at).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit',second:'2-digit'});list.append(li);}}}
function renderChallenge(){const c=!training&&state?.challenge;$('codingChallenge').hidden=!c||meta?.teacher;if(!c)return;$('challengeTitle').textContent=c.title;$('challengeInstruction').textContent=c.kind==='sections'?(program.length?(state.requireReturn?'First build and test your route. Then choose the Collect step and the first step after Collect that starts the journey home.':'First build and test your route. Then choose the Collect step. Everything before it is Reach treasure.'):'Build your code below first. These choices will then list your numbered steps.'):c.instruction;$('challengeReference').hidden=true;$('sectionChoices').hidden=c.kind!=='sections';$('predictionStatus').hidden=c.kind!=='predict';if(c.reference)$('referenceCode').textContent=c.reference.map(blockText).join(' → ');const key=state.id+':'+state.round+':'+program.length;if(challengeRenderKey!==key){challengeRenderKey=key;for(const [id,field]of [['collectSection','collect'],['returnSection','return']]){const select=$(id);select.replaceChildren();const empty=document.createElement('option');empty.value='';empty.textContent=program.length?'Choose one of your steps':'Add code first';select.append(empty);program.forEach((b,i)=>{const option=document.createElement('option');option.value=i;option.textContent=(i+1)+'. '+blockText(b);select.append(option);});select.value=grouping?.[field]??'';select.onchange=()=>{grouping={collect:$('collectSection').value===''?null:Number($('collectSection').value),...(state.requireReturn?{return:$('returnSection').value===''?null:Number($('returnSection').value)}:{})};dirty=true;clearTimeout(saveTimer);if(Number.isInteger(grouping.collect)&&(!state.requireReturn||Number.isInteger(grouping.return)))saveTimer=setTimeout(save,300);renderSectionLabels();};}}$('returnSectionLabel').hidden=!state.requireReturn;for(const id of ['collectSection','returnSection'])$(id).disabled=!program.length||!editable();renderSectionLabels();}
function renderSectionLabels(){document.querySelectorAll('#program>li').forEach((li,i)=>{const tag=grouping&&Number.isInteger(grouping.collect)?i<grouping.collect?'Reach treasure':state.requireReturn&&Number.isInteger(grouping.return)&&i>=grouping.return?'Return':'Collect':'';li.dataset.section=tag;li.title=tag;li.querySelector('.sectionMarker')?.remove();if(tag&&(i===0||i===grouping.collect||i===grouping.return)){const marker=document.createElement('small');marker.className='sectionMarker';marker.textContent=tag;li.prepend(marker);}});}
async function recordTest(code){const session=state.id,round=state.round;try{const r=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'test',session,round,program:code})}),d=await r.json();if(!r.ok)throw Error(d.error||'Test evidence was not saved.');}catch(e){$('status').textContent='Your code test ran, but its learning evidence was not saved: '+e.message;}}
if (!assessmentMode && typeof bindCodeQuestReport === 'function') {
  bindCodeQuestReport({ $, endpoint, blockText, makeIsland, frame });
}

async function poll(){if(busy||polling||document.hidden)return;polling=true;const version=commandVersion;try{
 const data=await request();
 if(busy||version!==commandVersion)return;
 apply(data);
 if(!data.teacher&&!data.preview&&state?.phase==='lobby'&&me()&&!me().joined){
   await command('join');
 } else if($('status').dataset.pollError){
   $('status').textContent=''; delete $('status').dataset.pollError;
 }
 }catch(e){
 $('status').dataset.pollError='true';
 $('status').textContent=e.status?e.message:'Reconnecting to the game… Your current screen will update automatically.';
 }finally{polling=false;}}
window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue='';}});document.addEventListener('visibilitychange',()=>{if(!document.hidden && !assessmentMode)poll();});let retryDelay=0;window.addEventListener('online',()=>{if(!assessmentMode&&!document.hidden)poll();});
async function refreshLoop(){
 await poll();
 retryDelay=$('status').dataset.pollError?Math.min(8000,(retryDelay||650)*2):0;
 const normal=['countdown','launch'].includes(state?.phase)?400:1500;
 setTimeout(refreshLoop,document.hidden?4000:(retryDelay||normal)+Math.random()*140);
}let animationHandle=0,lastAnimationAt=0;function animationLoop(time){
 if (!document.hidden && voyage && state) {
   voyage.sample(time);
   if (state.raid || !$('kraken').hidden)
     voyage.animate(state,state.phase==='paused'?state.pausedAt:now());
 }
 if(!document.hidden&&time-lastAnimationAt>=70){lastAnimationAt=time;animate();}animationHandle=requestAnimationFrame(animationLoop);}animationHandle=requestAnimationFrame(animationLoop);window.addEventListener('pagehide',()=>cancelAnimationFrame(animationHandle));window.addEventListener('pageshow',()=>{cancelAnimationFrame(animationHandle);animationHandle=requestAnimationFrame(animationLoop);});
if (assessmentMode) {
  window.mountAssessmentStage = (task, saved, onChange, onRun, onFinished) => {
    testRun = null; debugStep = -1; selectedStep = -1; version++;
    if ($('stepEditor').open) $('stepEditor').close();
    $('restoreAssessmentCode')?.remove();
    levelBriefing.panel.hidden = true;
    $('testResult').textContent = '';
    assessment = { practice:task.homePractice===true, flags: [task.checkpoint, task.secondCheckpoint].filter(Boolean), starterCount: C.blockCount(task.starter || []), onChange, onRun, onFinished };
    const map = task.mission;
    meta = { teacher: false };
    state = { mission: { size: 6, ...map, blocks: map.blocks || ['move','left','right','collect'] },
      phase: 'build', players: [], pairs: [] };
    program = structuredClone(Array.isArray(saved) ? saved : task.starter || []);
    for (const id of ['intro','lobby','replay','versus','rivalStatus','ready','clock']) $(id).hidden = true;
    document.querySelector('header').hidden = true;
    document.body.classList.add('assessment-workspace');
    $('game').hidden = false;
    $('moreBlocks').hidden = !state.mission.blocks.includes('repeat');
    $('hint').textContent = state.mission.repeatRequired
      ? 'Use Repeat' + (state.mission.blockLimit ? ' · ' + state.mission.blockLimit + ' blocks maximum' : '')
      : state.mission.blocks.includes('repeat') ? 'Repeat is available' : 'No Repeat';
    if (task.targetBlocks && map.repeatRequired) $('hint').textContent += ' · Aim for ' + task.targetBlocks + ' blocks or fewer';
    if (task.starter?.length) {
      const restore = document.createElement('button');
      restore.id = 'restoreAssessmentCode';
      restore.textContent = 'Restore starting code';
      restore.onclick = () => { program = structuredClone(task.starter); changed(); };
      $('test').parentElement.append(restore);
    }
    sound = false;
    workspaceMode();
    drawOwn();
    renderProgram();
  };
  window.frameElement?.dispatchEvent(new Event('codequest-ready'));
 } else {
  function summarise(){
   const choice=id=>$(id).selectedOptions[0]?.textContent.split(' · ')[0]||'';
   $('roundSummary').textContent=[
    $('rounds').value+($('rounds').value==='1'?' round':' rounds'),
    choice('seconds')+' each',choice('goal'),choice('scoring'),
    $('livesMode').value==='off'?'Unlimited lives':choice('startingLives'),
    $('raids').value==='off'||$('raids').value==='fifth'&&Number($('rounds').value)<5?'No team battle':choice('raids'),
    choice('challengeMode')
   ].join(' · ');
  }
  $('setup').addEventListener('change',summarise);
  $('beginner').onclick=()=>{
   const preset={seconds:'180',goal:'collect',scoring:'mastery',raids:'off',livesMode:'off',rounds:'3',challengeMode:'off'};
   for(const [id,value] of Object.entries(preset))$(id).value=value;
   $('scoring').dispatchEvent(new Event('change',{bubbles:true}));
   summarise();
  };
  summarise();
  const learn=document.createElement('a');learn.href='/codequest-academy.html';learn.textContent='Practise in CodeQuest Academy';$('setup').append(learn);
  const assessmentLink = document.createElement('a');
  assessmentLink.href = '/activity-templates';
  assessmentLink.textContent = 'Choose stages for an assessment';
  $('setup').append(assessmentLink);
  refreshLoop();
}
})();
