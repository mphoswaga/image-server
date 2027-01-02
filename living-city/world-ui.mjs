import {WORLD_LIST,buildWorld,CitySimulation,residentSet,classProgress,recordRound,clamp} from './world-model.mjs?v=11';
import {WorldRenderer,project,overviewBounds} from './world-render.mjs?v=11';
import {cityFraming,zoomAnchor} from './world-view.mjs?v=11';
import {LEARNERS,cityOwner,ownsCity,preferredAssets,MEAL_INTERVAL,mealInterval,participantsFor} from './economy.mjs?v=11';
const nodes=new Map([...document.querySelectorAll("[id]")].map(n=>[n.id,n]));
const $=id=>nodes.get(id);
const key='lessonscope-living-city-progress-v1'+(globalThis.cityRoom?.scope||'');
function loadProgress(){try{const p=JSON.parse(localStorage.getItem(key)||'{}');return p&&typeof p==='object'?p:{}}catch{return {}}}
function saveProgress(p){try{localStorage.setItem(key,JSON.stringify(p))}catch{}}
const clockText=minutes=>String(Math.floor(minutes/60)%24).padStart(2,'0')+':'+String(Math.floor(minutes%60)).padStart(2,'0');
const durationText=s=>{const n=Math.max(0,Math.ceil(s));return String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0')};
const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n};
export function createLiveWorld({species,renderer,loadReaction,getDemo,economyTick=()=>[],showCity=()=>{}}){
 const canvas=$('world-canvas'),assets=new Map(),wave={},wavePromises=new Map(),residents=residentSet(species,LEARNERS);
 const demoClass=!!globalThis.cityDemo&&!globalThis.cityRoom;
 let opening=demoClass||!!globalThis.cityRoom;
 let progress=loadProgress(),world=buildWorld('hcmc'),sim=new CitySimulation(world,residents),draw=new WorldRenderer(canvas,renderer,assets),active=false,follow=null,showAll=false,zoomFactor=1,last=0,lastUi=0,reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches,camera='cinematic',reportedRound=null,stream=null,audio=null,analyser=null,buffer=null,silentSince=0,micGeneration=0,roundMode=null,worldPaused=false,loopGeneration=0,spotlight=null,nextSpotlight=3,spotlightIndex=0,lastArrivalShot=-1,tourStart=0,pan=null,inspected=null,notice=null,lastEventSeq=0;
 function resize(){const rect=canvas.getBoundingClientRect();if(rect.width>0&&rect.height>0)draw.resize(rect.width,rect.height)}
 new ResizeObserver(resize).observe(canvas);$('world-reduce').checked=reduced;
 function hydrate(){for(const s of species)if(!assets.has(s.id))renderer.load(s.id).then(im=>assets.set(s.id,im)).catch(()=>{})}
 async function loadWave(id){if(wavePromises.has(id))return wavePromises.get(id);
  const p=Promise.all(Array.from({length:7},(_,i)=>{const im=new Image();im.src='assets/reactions/'+id+'-wave'+i+'.webp';return im.decode().then(()=>im)})).then(frames=>{wave[id]=frames;return frames}).catch(()=>{wavePromises.delete(id);return []});wavePromises.set(id,p);return p}
 // Only fetch close-up expressions on demand. The companion studio shares this cache.
 const expressions=new Map();
 function expressionFor(r){
  if(!r||r.inside||r.greet>0||!loadReaction)return;
  const name=r.joy>0?'excited':reduced?null:'blink';
  if(!name)return;
  const key=r.speciesId+'-'+name;
  if(!expressions.has(key)){
   expressions.set(key,null);
   loadReaction({id:r.speciesId},name).then(im=>expressions.set(key,im)).catch(()=>{});
  }
  if(name==='blink'&&(r.time+r.index*.3)%4.7<4.50)return;
  return expressions.get(key);
 }
 let lastLedger=null,lastWorld=null,ownedMarks={},residentAssets={};
 function getOwnership(){
  const demo=getDemo();
  if(lastLedger===demo.ledger&&lastWorld===world.id)return ownedMarks;
  lastLedger=demo.ledger;lastWorld=world.id;ownedMarks={};residentAssets={};
  for(const id of world.homeIds){const owner=cityOwner(demo,id);if(owner)ownedMarks[id]=ownsCity(demo,demo.selected,id)?'mine':'other'}
  for(const p of LEARNERS)residentAssets[p.id]=preferredAssets(demo,p.id,world.id);
  sim.setOwnership(residentAssets);return ownedMarks;
 }
 function updateCityHeading(){const c=world;$('world-heading').textContent=c.name+' · '+c.country;$('world-landmarks').textContent=c.landmarks.join(' · ');const p=classProgress(progress,c.id);$('world-growth').textContent='Community garden · '+p.gardens+' upgrades';$('world-growth-description').textContent=p.rounds?p.rounds+' measured quiet round'+(p.rounds===1?'':'s')+' saved in this browser · '+Math.floor(p.quietSeconds)+' quiet seconds.':'Measured quiet rounds restore shared gardens. Practice does not change saved progress.'}
 for(const w of WORLD_LIST){const opt=el('option','',w.name);opt.value=w.id;$('world-city').append(opt)}
 const rosterNodes=new Map();
 function buildRoster(){const r=$('world-roster');r.replaceChildren();rosterNodes.clear();
  for(const p of sim.round?sim.roundRoster:showAll?residents:residents.slice(0,8)){
   const s=species.find(s=>s.id===p.speciesId),b=el('button','world-resident');b.type='button';const im=el('img');im.src=s.asset;im.alt='';im.loading='lazy';const text=el('div');text.append(el('strong','',p.name),el('small','','Waiting'));b.append(im,text);b.onclick=()=>focus(p.id,true);r.append(b);rosterNodes.set(p.id,b)
  }
 }
 function focus(id,greet=false){const r=sim.active.find(a=>a.id===id);if(!r)return;
  if(drawer.open)drawer.close();pan=null;inspected=null;zoomFactor=1;follow=id;if(camera!=='follow'){camera='follow';$('world-camera').value='follow'}
  if(greet){loadWave(r.speciesId).catch(()=>{});sim.greet(id)}
  $('world-focus-label').textContent=r.name+' · '+r.activity;updateRoster()
 }
 function clearCinema(){inspected=null;pan=null;spotlight=null;nextSpotlight=sim.time+3;spotlightIndex=0;lastArrivalShot=-1}
 function cinema(){
  const t=sim.time;
  if(camera==='landmarks'){
   const list=world.buildings.filter(b=>b.label&&['mountain','landmark81','bitexco','empire','kingdom','faisaliah','clock','bridge','wheel','stadium','market','post','cathedral','fort','statue'].includes(b.type));
   const primary={hcmc:'Landmark 81',capetown:'Table Mountain',nyc:'Empire State Building',riyadh:'Kingdom Centre',london:'Elizabeth Tower'}[world.id];list.sort((a,b)=>Number(b.label===primary)-Number(a.label===primary));const b=list[Math.floor(Math.max(0,t-tourStart)/11)%list.length];return {follow:b?'building:'+b.label:null,label:b?.label||'Landmark tour'};
  }
  if(camera==='shopping'){const list=world.buildings.filter(b=>b.indoor&&!b.property);const b=list[Math.floor(Math.max(0,t-tourStart)/10)%list.length];return {follow:b?'building:'+b.label:null,label:b?.label||'Shopping district'}}
  if(reduced||camera!=='cinematic'){const r=sim.active.find(r=>r.id===follow);return {follow:camera==='follow'?follow:null,label:camera==='follow'&&r?r.name+' · '+r.activity:''}};
  // Spotlight the first bus and allow at least 14 seconds between arrival
  // features, so the children are not watching a constant camera switch.
  if(sim.lastArrival&&sim.lastArrival.transport!=='bus'&&t-sim.lastArrival.t<3.25){
   const rider=sim.active.find(r=>r.id===sim.lastArrival.id);
   if(rider)return {follow:rider.id,label:rider.name+' · '+rider.activity};
  }
  if(sim.arrival&&sim.arrival.index!==lastArrivalShot&&(sim.arrival.index===0||t>=nextSpotlight)&&!spotlight){
   lastArrivalShot=sim.arrival.index;spotlight={kind:'arrival',id:sim.arrival.resident?.id,until:t+sim.arrival.duration+16.0};
  }
  if(spotlight?.kind==='activity'){
   const person=sim.active.find(r=>r.id===spotlight.id);
   if(person&&world.homeIds.includes(person.placeId)&&person.doorPhase==='enter')
    spotlight.until=Math.max(spotlight.until,t+person.doorTime+4.7);
   if(person?.transfer)spotlight.until=Math.max(spotlight.until,t+person.transfer.duration-person.transfer.time+1.5);
  }
  if(spotlight&&t>=spotlight.until){spotlight=null;nextSpotlight=t+7;}
  if(spotlight?.kind==='arrival'){
   const a=sim.active.find(r=>r.id===spotlight.id);if(a){if(a.greet)loadWave(a.speciesId).catch(()=>{});return {follow:a.id,label:a.name+' · '+a.activity}}
   return {follow:'arrival',label:'A bus is arriving at the station'};
  }
  if(!spotlight&&t>=nextSpotlight&&spotlightIndex%4===0&&(!sim.round||sim.round.completed)){
   const keys={hcmc:['landmark81','market','bridge'],nyc:['empire','statue','bridge'],capetown:['mountain','stadium','waterfront'],london:['clock','wheel','bridge'],riyadh:['kingdom','fort','faisaliah']};
   const kind=keys[world.id][(spotlightIndex/4)%3];spotlightIndex++;
   const b=world.buildings.find(b=>b.type===kind);
   if(b)spotlight={kind:'landmark',name:b.label,until:t+8.5};
  }
  if(spotlight?.kind==='landmark')return {follow:'building:'+spotlight.name,label:spotlight.name};
  if(!spotlight&&t>=nextSpotlight&&(!sim.round||sim.round.completed)){
   const actions=['bakery','football','garden','cycle','book','cafe','bench','inside'];
   const moment=sim.active.find(r=>r.doorPhase==='enter'&&world.homeIds.includes(r.placeId))
    ||sim.active.find(r=>r.transfer||r.path[r.segment]?.mode==='board'||r.path[r.segment]?.park)
    ||sim.active.find(r=>r.target?.privateHome&&r.segment>=r.path.length-2);
   if(moment)spotlightIndex++;
   let choice=moment||sim.active.find(r=>r.voyage&&r.voyage.time<7);
   for(let i=0;!choice&&i<actions.length;i++){const a=actions[(spotlightIndex+i)%actions.length];choice=sim.active.find(r=>a==='inside'?r.doorPhase==='enter'||r.inside&&r.doorTime>=3:r.action===a&&r.wait>=3);if(choice){spotlightIndex++;break}}
   if(!choice){choice=sim.active.find(r=>r.traveling)||sim.active.find(r=>r.motion==='walk')||sim.active[0];spotlightIndex++}
   if(choice&&!choice.inside)spotlight={kind:'activity',id:choice.id,until:t+7.5};else nextSpotlight=t+3;
  }
  if(spotlight){const r=sim.active.find(a=>a.id===spotlight.id);if(r)return {follow:r.id,label:r.name+' · '+r.activity}}
  return {follow:null,label:''}
 }
 function updateRoster(){for(const [id,b] of rosterNodes){const r=sim.active.find(x=>x.id===id);b.disabled=!r;b.setAttribute('aria-pressed',String(id===follow));b.querySelector('small').textContent=r?r.greet>0?'Waving hello!':r.activity:'Waiting to arrive'}
  if(follow){const r=sim.active.find(x=>x.id===follow);if(r)$('world-focus-label').textContent=r.name+' · '+(r.greet>0?'Waving hello!':r.activity)}else $('world-focus-label').textContent=sim.active.length?'Choose a companion to follow.':'Waiting for residents to arrive.'
 }
 function stopMic(){micGeneration++;if(stream){stream.getTracks().forEach(t=>t.stop());stream=null}if(audio){audio.close().catch(()=>{});audio=null}analyser=null;buffer=null}
 async function enableMic(){stopMic();const generation=micGeneration;
  try{
   if(!navigator.mediaDevices?.getUserMedia)throw Error('Microphone is unavailable in this browser.');
   const next=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,autoGainControl:false,noiseSuppression:false},video:false});
   if(generation!==micGeneration||(!active&&document.body.dataset.screen!=='teacher')){next.getTracks().forEach(t=>t.stop());return false}
   stream=next;audio=new (window.AudioContext||window.webkitAudioContext)();await audio.resume();
   if(generation!==micGeneration||(!active&&document.body.dataset.screen!=='teacher')){stopMic();return false}
   analyser=audio.createAnalyser();analyser.fftSize=1024;audio.createMediaStreamSource(stream).connect(analyser);buffer=new Float32Array(analyser.fftSize);silentSince=performance.now();return true
  }catch(e){stopMic();$('round-mic-status').textContent='Microphone unavailable. You can still try the practice round.';return false}
 }
 function micSample(now){
  if(!stream||!audio||!analyser||!buffer)return {valid:false,level:0,status:'Microphone off or disconnected'};
  const track=stream.getAudioTracks()[0];if(!track||track.readyState!=='live'||track.muted||!track.enabled||audio.state!=='running')return {valid:false,level:0,status:'No valid microphone input'};
  analyser.getFloatTimeDomainData(buffer);let sum=0;for(const f of buffer)sum+=f*f;const rms=Math.sqrt(sum/buffer.length);
  if(rms>1e-7)silentSince=now;
  const valid=now-silentSince<750,db=20*Math.log10(Math.max(1e-7,rms));const level=clamp((db+68)/68*100,0,100);
  return {valid,level,status:valid?'Microphone active · level relative to your device':'Input gap or device mute · no quiet credit'};
 }
 function resetRound(){stopMic();notice=null;lastEventSeq=0;zoomFactor=1;sim.explore();clearCinema();roundMode=null;worldPaused=false;sim.paused=false;reportedRound=null;follow=null;camera='cinematic';$('world-camera').value='cinematic';$('world-freeze').textContent='Pause city';$('world-city').disabled=false;$('round-practice').disabled=false;$('round-mic').disabled=false;$('round-summary').hidden=true;$('round-mic-status').textContent='Microphone is off. Practice uses no microphone or saved scores.';$('round-meter').style.width='0%';showAll=false;buildRoster();updateRoster()}
 function beginRound(practice,overridePresent=null){if(!board&&!active)showCity();pan=null;inspected=null;notice=null;lastEventSeq=0;zoomFactor=1;follow=null;camera='cinematic';$('world-camera').value='cinematic';worldPaused=false;sim.paused=false;roundMode=practice?'practice':'mic';reportedRound=null;$('world-freeze').textContent='Pause city';
  const preview=demoClass&&practice&&overridePresent!==null;
  const entry=preview||(practice&&!!globalThis.cityRoom);
  const participants=(!practice||entry)&&getDemo().lesson.started?participantsFor(getDemo()):null;
  if(entry)overridePresent=residents.length;
  sim.startRound({duration:entry?Math.max(10,(participants?.length||residents.length)*4.4):practice?30:Number($('round-duration').value),present:participants?participants.length:overridePresent||Number($('round-present').value),practice,participants});if(sim.round)sim.round.classEntry=entry;
  if(preview&&sim.round){
   getOwnership();
   sim.arrangeDemo();
  }
  clearCinema();
  $('world-city').disabled=!preview;$('round-practice').disabled=true;$('round-mic').disabled=true;$('round-summary').hidden=false;buildRoster();updateUi(performance.now(),{valid:false,level:0});
 }
 $('round-practice').onclick=()=>{stopMic();beginRound(true)};
 $('round-mic').onclick=async()=>{$('round-mic').disabled=true;$('round-practice').disabled=true;$('round-mic-status').textContent='Waiting for microphone permission…';if(await enableMic())beginRound(false);else{$('round-mic').disabled=false;$('round-practice').disabled=false}};
 $('round-stop').onclick=resetRound;
 $('world-city').onchange=()=>{const preview=demoClass&&sim.round?.classEntry;if(!preview&&sim.round&&!sim.round.completed)return;stopMic();world=buildWorld($('world-city').value);pan=null;inspected=null;lastWorld=null;sim=new CitySimulation(world,residents);notice=null;lastEventSeq=0;clearCinema();draw=new WorldRenderer(canvas,renderer,assets);resize();follow=null;camera='cinematic';zoomFactor=1;roundMode=null;reportedRound=null;worldPaused=false;$('world-day').value='auto';$('world-weather').value='sun';$('world-camera').value='cinematic';$('world-freeze').textContent='Pause city';$('round-summary').hidden=true;$('round-practice').disabled=false;$('round-mic').disabled=false;updateCityHeading();buildRoster();updateRoster();if(preview)beginRound(true,residents.length)};
 $('world-camera').onchange=()=>{pan=null;inspected=null;zoomFactor=1;camera=$('world-camera').value;tourStart=sim.time;if(camera==='cinematic')clearCinema();if(camera==='follow'&&!follow&&sim.active.length)follow=getDemo().selected;if(camera==='follow'&&!sim.active.some(r=>r.id===follow))follow=sim.active[0]?.id||null};
 $('world-day').onchange=()=>{sim.dayMode=$('world-day').value;if(sim.dayMode==='day')sim.clock=12*60;if(sim.dayMode==='night')sim.clock=20*60};
 $('world-weather').onchange=()=>{sim.weather=$('world-weather').value==='auto'?'sun':$('world-weather').value};
 $('world-reduce').onchange=()=>{reduced=$('world-reduce').checked};
 $('world-find').onclick=()=>{let target=getDemo().selected;if(!sim.active.some(r=>r.id===target))target=sim.active[0]?.id;if(target)focus(target,true);else $('world-focus-label').textContent='Wait for the first resident to arrive.'};
 $('world-view-all').onclick=()=>{showAll=!showAll;$('world-view-all').textContent=showAll?'Show fewer':'Show all '+residents.length;buildRoster();updateRoster()};
 const stage=canvas.closest('.world-stage'),full=$('world-fullscreen');
 const panel=$('world-panel'),drawer=$('city-drawer');
 const openPanel=roster=>{
  $('companions').hidden=!roster;$('view-options').hidden=roster;
  $('drawer-name').textContent=roster?'Companions':'City view';
  drawer.showModal();
 };
 $('show-roster').onclick=()=>openPanel(true);
 $('show-options').onclick=()=>openPanel(false);
 $('drawer-close').onclick=()=>drawer.close();
 drawer.addEventListener('click',e=>{if(e.target===drawer)drawer.close()});
 function exitExpanded(){
  stage.classList.remove('world-expanded');stage.ownerDocument.body.classList.remove('world-full-open');resize();
 }
 full.onclick=async()=>{
  const doc=stage.ownerDocument;
  if(doc.fullscreenElement===stage){await doc.exitFullscreen();return}
  if(stage.classList.contains('world-expanded')){exitExpanded();return}
  try{if(stage.requestFullscreen){await stage.requestFullscreen();return}}catch{}
  stage.classList.add('world-expanded');doc.body.classList.add('world-full-open');resize();
 };
 const escape=e=>{if(e.key==='Escape'&&stage.classList.contains('world-expanded'))exitExpanded()};
 document.addEventListener('fullscreenchange',resize);
 document.addEventListener('keydown',escape);
 // Move only the presentation surface. There is still just one simulation,
 // audio stream and economy clock. The detached document has no wallet,
 // desk, profile panel, scripts, or storage sync of its own.
 const boardButton=$('detach-board'),boardStatus=$('board-status');
 let board=null;
 function stop(){
  if(!active)return;active=false;loopGeneration++;lastUi=0;
  if(roundMode==='mic'&&!sim.round?.completed){worldPaused=true;sim.paused=true;stopMic();$('world-freeze').textContent='Resume city';$('round-mic-status').textContent='Round paused while you visit another view.'}
 }
 function start(){
  if(active)return;active=true;last=0;hydrate();resize();
  if(opening){
   opening=false;getOwnership();
   $('world-view-all').textContent='Show all '+residents.length;
   if(!demoClass)$('round-present').replaceChildren(new Option(String(residents.length),String(residents.length)));
   beginRound(true,residents.length);
  }
  const generation=++loopGeneration;(board||window).requestAnimationFrame(t=>frame(t,generation));
 }
 function returnBoard(close=true){
  if(!board)return;
  const win=board;board=null;
  panel.prepend(stage);exitExpanded();boardButton.textContent='Open smartboard';boardStatus.hidden=true;
  if(close&&!win.closed)win.close();
  stop();if(!panel.hidden)start();
 }
 function openBoard(){
  if(board){returnBoard();return}
  const win=window.open('','_blank','popup,width=1280,height=800');
  boardStatus.hidden=false;
  if(!win){boardStatus.textContent='Allow pop-ups for a separate smartboard, or use Live City in fullscreen.';return}
  const doc=win.document;
  doc.title='Living City · Smartboard';
  for(const n of document.head.querySelectorAll('style,link[rel=stylesheet]'))doc.head.append(n.cloneNode(true));
  doc.body.className='board';doc.body.append(stage);board=win;
  doc.addEventListener('fullscreenchange',resize);doc.addEventListener('keydown',escape);
  doc.addEventListener('visibilitychange',visibility);
  win.addEventListener('resize',resize);
  win.addEventListener('pagehide',()=>{if(board===win)returnBoard(false)},{once:true});
  boardButton.textContent='Close smartboard';boardStatus.textContent='Smartboard open. Only the city is in the second window.';
  start();resize();
 }
 boardButton.onclick=openBoard;
 window.addEventListener('pagehide',()=>{stopMic();returnBoard()});
 function wideBase(){return cityFraming(canvas.width,canvas.height,(world.size.x+world.size.y)*24+160,(world.size.x+world.size.y)*12+130)}
 const zoomRange=f=>clamp(f,Math.min(.25,canvas.width/(3000*wideBase())),Math.max(6,Math.min(canvas.width/190,canvas.height/155)/wideBase()));
 function zoomAt(factor,before,after=before){
  takeMapControl();
  const scale=wideBase(),next=zoomRange(zoomFactor*factor);
  pan=zoomAnchor(pan,before,after,zoomFactor*scale,next*scale);
  zoomFactor=next;
  panBy(0,0);
 }
 function takeMapControl(){if(camera!=='wide'||!pan){pan={x:draw.cx,y:draw.cy};zoomFactor=zoomRange(draw.zoom/wideBase());camera='wide';follow=null;inspected=null;$('world-camera').value='wide'} }
 function panBy(dx,dy){const factor=wideBase()*zoomFactor;pan={x:clamp(pan.x-dx/factor,-world.size.y*24*.72,world.size.x*24*.72),y:clamp(pan.y-dy/factor,-100,(world.size.x+world.size.y)*12+100)}}
 $('world-zoom-in').onclick=()=>{takeMapControl();zoomFactor=zoomRange(zoomFactor*1.22)};
 $('world-zoom-out').onclick=()=>{takeMapControl();zoomFactor=zoomRange(zoomFactor/1.22)};
 $('world-fit').onclick=()=>{camera='wide';follow=null;inspected=null;pan=null;$('world-camera').value='wide';const b=overviewBounds(world);zoomFactor=cityFraming(canvas.width,canvas.height,b.width,b.height,true)/wideBase();pan={x:b.x,y:b.y};};

 $('round-threshold').oninput=()=>{$('round-target').textContent=$('round-threshold').value+'%';$('round-marker').style.left=$('round-threshold').value+'%'};
 $('world-freeze').onclick=async()=>{worldPaused=!worldPaused;sim.paused=worldPaused;$('world-freeze').textContent=worldPaused?'Resume city':'Pause city';
  if(worldPaused){if(roundMode==='mic')stopMic();$('round-mic-status').textContent='Paused. No quiet credit and no microphone capture.'}
  else if(roundMode==='mic'&&!sim.round?.completed){sim.paused=true;if(await enableMic())sim.paused=false;else{worldPaused=true;$('world-freeze').textContent='Resume city'}}
 };
 // Drag the world like a strategy-game map. Pinching changes the camera
 // scale; tapping a creature or real building reveals its context.
 const pointers=new Map();let moved=false;
 function pointerPoint(e){const rect=canvas.getBoundingClientRect();return{x:(e.clientX-rect.left)*canvas.width/rect.width,y:(e.clientY-rect.top)*canvas.height/rect.height}}
 function inspectAt(p){
  const id=draw.pick(p.x,p.y);
  if(id){focus(id,true);return}
  const b=draw.pickBuilding(p.x,p.y);
  if(b){const name=b.label||(b.type==='house'?'Neighbourhood home':'Residential building');inspected={name,until:performance.now()+4800};notice=null}
 }
 canvas.addEventListener('pointerdown',e=>{if(e.button!==0&&e.pointerType==='mouse')return;const p=pointerPoint(e);if(!pointers.size)moved=false;else moved=true;pointers.set(e.pointerId,{...p,start:p});canvas.setPointerCapture(e.pointerId)});
 canvas.addEventListener('pointermove',e=>{if(!pointers.has(e.pointerId))return;const p=pointerPoint(e),prev=pointers.get(e.pointerId),other=[...pointers.entries()].find(([id])=>id!==e.pointerId)?.[1];
  const ratio=canvas.width/canvas.clientWidth;
  if(other){
   const before=Math.hypot(prev.x-other.x,prev.y-other.y),after=Math.hypot(p.x-other.x,p.y-other.y);
   const centre=q=>({x:(q.x+other.x-canvas.width)/2,y:(q.y+other.y-canvas.height)/2});
   if(before>5&&after>5)zoomAt(after/before,centre(prev),centre(p));
   moved=true;
  }
  else if(moved||Math.hypot(p.x-prev.start.x,p.y-prev.start.y)>5*ratio){takeMapControl();if(!moved)moved=true;panBy(p.x-prev.x,p.y-prev.y);canvas.classList.add('dragging')}
  pointers.set(e.pointerId,{...prev,...p});
 });
 canvas.addEventListener('pointerup',e=>{if(pointers.has(e.pointerId)&&!moved&&pointers.size===1)inspectAt(pointerPoint(e));pointers.delete(e.pointerId);if(!pointers.size)canvas.classList.remove('dragging')});
 canvas.addEventListener('pointercancel',e=>{pointers.delete(e.pointerId);moved=true;if(!pointers.size)canvas.classList.remove('dragging')});
 canvas.addEventListener('wheel',e=>{if(!e.ctrlKey&&!e.metaKey)return;e.preventDefault();const p=pointerPoint(e);zoomAt(Math.exp(-e.deltaY*.002),{x:p.x-canvas.width/2,y:p.y-canvas.height/2})},{passive:false});

 function chooseCamera(next){
  $('world-camera').value=next;$('world-camera').onchange();syncDock();
 }
 $('cinema-mode').onclick=()=>chooseCamera('cinematic');
 $('world-project-practice').onclick=()=>{
  if(sim.round?.completed)resetRound();
  else if(!sim.round){stopMic();beginRound(true,4)}
  else if(sim.round.practice)resetRound();
 };
 $('world-project-landmarks').onclick=()=>chooseCamera(camera==='landmarks'?'cinematic':'landmarks');
 $('world-project-shopping').onclick=()=>chooseCamera(camera==='shopping'?'cinematic':'shopping');
 $('world-project-pause').onclick=()=> $('world-freeze').click();
 $('world-project-wide').onclick=()=>chooseCamera(camera==='wide'?'cinematic':'wide');
 function syncDock(){
  for(const [id,mode] of [['cinema-mode','cinematic'],['world-project-wide','wide'],['world-project-landmarks','landmarks'],['world-project-shopping','shopping']])$(id).setAttribute('aria-pressed',String(camera===mode));
  $('world-project-pause').setAttribute('aria-label',worldPaused?'Resume city':'Pause city');
  const practice=$('world-project-practice');practice.disabled=!!sim.round&&!sim.round.practice&&!sim.round.completed;
  practice.setAttribute('aria-pressed',String(!!sim.round?.practice&&!sim.round.completed));
  practice.querySelector('span').textContent=sim.round?.completed?'Explore':sim.round?.classEntry?'Skip arrivals':sim.round?.practice?'End demo':'Arrivals';
  practice.title=sim.round?.completed?'Return to the whole city':sim.round?.classEntry?'Skip arrivals':sim.round?.practice?'End arrival demo':'Watch arrivals';
 }
 syncDock();
 function updateUi(now,m){
  syncDock();
  $('world-project-status').hidden=!sim.round;$('world-project-status').textContent=sim.round?.classEntry?(demoClass?'Demo class':'Class arrivals')+' · '+sim.round.arrived+' of '+sim.round.present+' arrived':sim.round?Math.max(0,Math.ceil(sim.round.duration-sim.round.elapsed))+'s · '+sim.round.arrived+'/'+sim.round.present+' arrived':'Exploring · '+sim.active.length+' residents';
  const e=getDemo().lesson,clock=$('economy-city-clock');clock.hidden=!e?.active;clock.textContent=e?.active?(sim.round?.practice&&!sim.round.completed?'Economy paused for practice':'Meal in '+durationText(mealInterval(getDemo())-e.elapsed%mealInterval(getDemo()))):'';
  $('world-clock').textContent=clockText(sim.clock);$('world-weather-badge').textContent=sim.weather==='rain'?'Rain':'Sunny';$('world-count').textContent=sim.active.length+' resident'+(sim.active.length===1?'':'s');
  const arrivals=$('world-arrival'),last=sim.lastArrival,event=sim.event;
  if(event&&event.seq!==lastEventSeq){lastEventSeq=event.seq;if(event.action==='inside'&&(!notice||sim.time>=notice.until)){const r=sim.active.find(x=>x.id===event.id),b=world.buildings.find(b=>b.id===r?.inside);if(r&&b)notice={text:r.name+' entered '+b.label,until:sim.time+3.5}}}
  const arrivalName=last&&sim.time-last.t<2.8?sim.active.find(x=>x.id===last.id)?.name:null;
  const text=arrivalName?arrivalName+' has arrived!':notice&&sim.time<notice.until?notice.text:'';
  arrivals.hidden=!text||!$('world-labels').checked||camera==='landmarks'||camera==='shopping';arrivals.textContent=text;
  updateRoster();
  if(sim.round){
   const r=sim.round;const left=Math.max(0,Math.ceil(r.duration-r.elapsed));$('round-time').textContent=String(Math.floor(left/60)).padStart(2,'0')+':'+String(left%60).padStart(2,'0');$('round-quiet').textContent=Math.floor(r.quietSeconds)+'s';$('round-arrived').textContent=r.arrived+'/'+r.present;$('round-progress').style.width=100*r.arrived/r.present+'%';
   if(r.classEntry)$('round-mic-status').textContent=r.completed?'Class arrivals complete.':'Class arrivals · microphone off';
   else if(r.practice)$('round-mic-status').textContent=r.completed?'Practice complete. No score or garden progress was saved.':'Practice: automatic arrivals; no microphone, no saved rewards.';
   else if(!r.completed&&!worldPaused)$('round-mic-status').textContent=m.status+(m.valid?(m.level<=Number($('round-threshold').value)?' · Quiet time counting':' · Noise delays arrivals'):'');
   if(r.completed&&reportedRound!==r){reportedRound=r;stopMic();$('world-city').disabled=false;
    if(r.classEntry){sim.round=null;roundMode=null;$('round-summary').hidden=true;buildRoster()}
    if(!r.practice){progress=recordRound(progress,world.id,r);saveProgress(progress);updateCityHeading();$('round-mic-status').textContent=r.validSeconds<1?'Round ended without valid input. No progress saved.':'Round complete · '+Math.floor(r.quietSeconds)+' measured quiet seconds; '+Math.floor(r.validSeconds)+' seconds of valid input.'}
   }
  }
  $('round-meter').style.width=(m.valid?m.level:0)+'%';$('round-meter').parentElement.classList.toggle('loud',m.valid&&m.level>Number($('round-threshold').value));
 }
 function frame(now,generation){
  if(!active||generation!==loopGeneration)return;
  // A detached window has its own animation-frame time origin. Use the desk clock for both.
  if(board)now=performance.now();
  const dt=last?Math.min(.21,Math.max(0,(now-last)/1000)):0;last=now;
  const m=roundMode==='mic'&&!sim.round?.completed?micSample(now):{valid:false,level:0,status:'Microphone off'};
  getOwnership();if(stage.ownerDocument.visibilityState!=='hidden'){sim.step(dt,{validAudio:m.valid,quiet:m.valid&&m.level<=Number($('round-threshold').value)});const meals=economyTick(dt,sim.active.filter(r=>r.isLearner).map(r=>r.id),!worldPaused&&(!sim.round?.practice||sim.round.completed&&sim.round.classEntry));if(meals.length){sim.scheduleMeals(meals);notice={text:'Meal time · companions are heading to the café',until:sim.time+3.5}}}
  if($('world-weather').value==='auto')sim.weather=(Math.floor(sim.time/35)%4===3)?'rain':'sun';
  if(!reduced){
   if(sim.arrival)loadWave(sim.arrival.resident.speciesId);
   for(const r of sim.active)if(r.doorPhase==='enter'&&world.homeIds.includes(r.placeId)&&!wavePromises.has(r.speciesId))loadWave(r.speciesId);
  }
  const demo=getDemo(),view=cinema();const sceneCaption=$('world-scene-caption');
  if(inspected&&performance.now()>inspected.until)inspected=null;
  if(sceneCaption){const label=inspected?.name||view.label;sceneCaption.hidden=!label||(!$('world-labels').checked&&!inspected);if(sceneCaption.textContent!==label)sceneCaption.textContent=label}

  draw.draw(sim,{camera,follow:view.follow,labels:$('world-labels').checked,reduce:reduced,ownership:{},expression:expressionFor(sim.active.find(r=>r.id===view.follow)),outfits:demo.outfits,progress:classProgress(progress,world.id),wave,zoomFactor,pan});
  if(now-lastUi>250){lastUi=now;updateUi(now,m)}
  if(active)(board||window).requestAnimationFrame(t=>frame(t,generation))
 }
 function visibility(){if(stage.ownerDocument.hidden&&active&&roundMode==='mic'&&!sim.round?.completed){worldPaused=true;sim.paused=true;stopMic();$('world-freeze').textContent='Resume city';$('round-mic-status').textContent='Paused while the city was hidden. Resume to continue measuring.'}}
 document.addEventListener('visibilitychange',visibility);
 updateCityHeading();buildRoster();updateRoster();
 return {start(){if(board)returnBoard();start()},stop(){if(!board)stop()},isDetached:()=>!!board,
  celebrate(ids){
   if(!ids.length||sim.round&&!sim.round.completed)return;
   const r=sim.active.find(r=>ids.includes(r.id)&&!r.inside&&!r.traveling&&!r.doorPhase&&!r.voyage&&!r.transfer);
   if(!r)return;
   r.joy=3.8;r.wait=Math.max(r.wait,3.8);
   if(!reduced&&camera==='cinematic'){spotlight={kind:'activity',id:r.id,until:sim.time+4.5};r.activity='Celebrating!'}
  },
  visitBlock(a){
   const round=sim.round,id=getDemo().selected;
   if(round&&!round.completed&&!round.classEntry)return 'Finish the quiet round before starting a trip.';
   if(round?.classEntry&&!sim.roundRoster.some(r=>r.id===id))return 'This companion is absent from the current lesson.';
   if(round?.classEntry&&!demoClass&&!round.completed){
    if(!sim.active.some(r=>r.id===id))return 'Wait for this companion to arrive before starting a trip.';
    if(a.city&&a.city!==world.id||a.domain==='water'&&!world.river)return 'Wait for class arrivals to finish before changing cities.';
   }
   return null;
  },
  visitAsset(a){
   const id=getDemo().selected,destination=a.domain==='water'&&!world.river?'capetown':a.city;
   const changing=destination&&world.id!==destination;
   if(sim.round&&(sim.round.completed&&!sim.round.classEntry||demoClass&&sim.round.classEntry&&(changing||!sim.active.some(r=>r.id===id))))resetRound();
   if(changing){$('world-city').value=destination;$('world-city').onchange()}
   getOwnership();
   const r=sim.active.find(x=>x.id===id),owned=sim.ownership[id];if(!r||!owned)return;
   if(a.domain){if(!sim.launch(r,a,true))return}
   else{
    const p=world.places.find(p=>p.id===(a.kind==='home'?a.id:'mall'));
    const ride=a.kind==='vehicle'?owned.rides.find(v=>v.id===a.id):owned.vehicle;
    if(!p||a.kind==='vehicle'&&!ride)return;
    sim.visit(r,p,ride);
    if(!r.request){
     r.wait=1.1;r.joy=1.05;r.activity=ride?'Heading to the '+ride.tier:'Heading home';
    }
   }
   if(worldPaused)$('world-freeze').click();
   draw.frame=0;focus(r.id,false);
  },getState:()=>({world:world.id,count:sim.active.length,round:sim.round})};
}
