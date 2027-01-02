import {ITEMS} from './catalog.mjs?v=11';
import {setupRewards} from './reward-ui.mjs?v=11';
import {CompanionRenderer} from './companion.mjs?v=11';
const $=id=>document.getElementById(id);
const canvas=$('city'),ctx=canvas.getContext('2d');
const species=await fetch('species.json?v=11').then(r=>{if(!r.ok)throw Error('Unable to load monsters');return r.json()});
const renderer=new CompanionRenderer(species),gallery=$('gallery'),familyLabels={walk:'Walker',bounce:'Bouncer',hover:'Floater',crawl:'Crawler',glide:'Glider'};
let mode='student',rewardUI=null,celebrationAuto=false,idx=0,texture=null,state='idle',expression='natural',reactionTextures=new Map(),waveReady=false,greetingPending=false,elapsed=0,blinkClock=0,last=performance.now(),equipment={},paused=false,reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches,seq=0;
const expressionButtons=Array.from(document.querySelectorAll('[data-expression]'));
const waveSequence=[0,1,2,3,4,5,2,3,4,5,2,3,4,5,6,0], WAVE_DURATION=1.9;
const reactionNames=['happy','curious','sleepy','excited','blink',...Array.from({length:7},(_,i)=>'wave'+i)];
const reactionCache=new Map();
async function loadReaction(s,name){
 const key=s.id+'-'+name;
 if(!reactionCache.has(key)){
  const img=new Image();img.src='assets/reactions/'+key+'.webp';
  reactionCache.set(key,img.decode().then(()=>img).catch(e=>{reactionCache.delete(key);throw e}));
 }
 return reactionCache.get(key);
}
async function preloadReactions(s,token){
 const local=new Map();
 // Start with wave frames so the principal interaction is available quickly.
 await Promise.all(reactionNames.slice(5).map(async name=>local.set(name,await loadReaction(s,name))));
 if(token!==seq)return;
 local.forEach((im,name)=>reactionTextures.set(name,im));waveReady=true;
 if(greetingPending){greetingPending=false;setState('wave')}
 await Promise.all(reactionNames.slice(0,5).map(async name=>local.set(name,await loadReaction(s,name))));
 if(token===seq)local.forEach((im,name)=>reactionTextures.set(name,im));
}
function setExpression(value){
 expression=value;
 for(const b of expressionButtons)b.setAttribute('aria-pressed',String(b.dataset.expression===value));
 $('announcement').textContent=species[idx].name+' looks '+(value==='natural'?'relaxed':value)+'.';
 if(state==='wave'&&value!=='natural')setState('idle');
}
const buttons=Array.from(document.querySelectorAll('[data-motion]')),slots=Array.from(document.querySelectorAll('[data-slot]'));
const cards=species.map((s,i)=>{let b=document.createElement('button');b.className='monster';b.type='button';b.setAttribute('aria-pressed',String(i===0));b.setAttribute('aria-label','Choose '+s.name);let img=document.createElement('img');img.src=s.asset;img.alt='';img.loading=i<12?'eager':'lazy';img.decoding='async';let name=document.createElement('strong');name.textContent=s.name;let desc=document.createElement('small');desc.textContent=familyLabels[s.move];b.append(img,name,desc);b.onclick=()=>select(i,true,true);gallery.append(b);return b});
$('reduce').checked=reduced;
function syncMotion(){$('hello').hidden=state!=='wave';for(const b of buttons)b.setAttribute('aria-pressed',String(b.dataset.motion===state));$('pause').setAttribute('aria-pressed',String(paused));$('pause').textContent=paused?'Resume':'Pause';$('status').textContent=paused?'Paused':state==='idle'?'Resting':{walk:'Moving',run:'Moving faster',jump:'Jumping',celebrate:'Celebrating',wave:'Waving hello!'}[state]}
function setState(next){state=next;elapsed=0;paused=false;greetingPending=false;celebrationAuto=false;syncMotion()}
function syncWardrobe(owned=[]){
 const allowed=new Set(owned.map(x=>x.id));
 for(const n of slots){
  const available=ITEMS.filter(i=>i.slot===n.dataset.slot&&(mode!=='student'||allowed.has(i.id)));
  n.replaceChildren(new Option(mode==='student'&&!available.length?'Not unlocked':'None',''),...available.map(i=>new Option(i.name,i.id)));
  if(globalThis.cityRoom&&mode==='student'&&available.length)n.options[0].disabled=true;
  n.disabled=mode==='student'&&!available.length;
  n.value=equipment[n.dataset.slot]||'';
 }
}
function clear(){equipment={};syncWardrobe(mode==='student'&&rewardUI?ITEMS.filter(i=>rewardUI.state().ledger.some(e=>e.kind==='purchase'&&e.item===i.id&&e.recipients.includes(rewardUI.profile().id))):[])}
function applyOutfit(outfit,owned){equipment={...outfit};syncWardrobe(owned)}
function showMode(next,profile,outfit,owned,previous){
 mode=next;
 if(next==='student'){
  const selected=species.findIndex(s=>s.id===profile.species);
  if(previous!=='student'||idx!==selected||!texture)select(selected,false,false);
  applyOutfit(outfit,owned);
 }else if(next==='playground'){
  if(previous!=='playground')select(idx,false,false);
  syncWardrobe()
 }
}
async function select(i,move=false,scroll=false){
 idx=(i+species.length)%species.length;let s=species[idx];let token=++seq;texture=null;reactionTextures=new Map();waveReady=false;greetingPending=false;blinkClock=0;clear();setExpression('natural');$('name').textContent=s.name;$('family').textContent=familyLabels[s.move];$('personality').textContent=s.reaction.personality+' personality';$('actor').setAttribute('aria-label','Tap '+s.name+' to wave hello');cards.forEach((node,n)=>node.setAttribute('aria-pressed',String(n===idx)));setState(move?'walk':'idle');$('status').textContent='Loading '+s.name+'…';if(scroll)$('studio').scrollIntoView({behavior:reduced?'instant':'smooth',block:'start'});
 try{const img=await renderer.load(s.id);if(token!==seq)return;texture=img;syncMotion();preloadReactions(s,token).catch(e=>{if(token===seq){greetingPending=false;$('status').textContent='Greeting unavailable. Choose another monster.';console.error(e)}});$('announcement').textContent=s.name+' selected. Tap for a wave or try an expression.'}catch(e){if(token===seq){$('status').textContent='Character unavailable. Tap to retry.';console.error(e)}}
}
buttons.forEach(b=>b.onclick=()=>setState(b.dataset.motion));
expressionButtons.forEach(b=>b.onclick=()=>setExpression(b.dataset.expression));
$('actor').onclick=()=>{
 if(!texture){greetingPending=true;return}
 if(!waveReady){greetingPending=true;$('status').textContent='Getting ready to wave…';return}
 setState('wave');$('announcement').textContent=species[idx].name+' waves hello!';
};
$('prev').onclick=()=>select(idx-1,true,false);$('next').onclick=()=>select(idx+1,true,false);
$('pause').onclick=()=>{paused=!paused;syncMotion()};
slots.forEach(n=>n.onchange=()=>{
 const slot=n.dataset.slot,old=equipment[slot],next=n.value;
 if(mode==='student'){
  if(next)rewardUI.toggle(next,true);else if(old)rewardUI.toggle(old,false);
  return;
 }
 if(next)equipment[slot]=next;else delete equipment[slot];syncWardrobe();
});
$('reset').onclick=()=>mode==='student'?rewardUI.clear():clear();$('reduce').onchange=e=>{reduced=e.target.checked;elapsed=0};
function rect(x,y,w,h,c){ctx.fillStyle=c;ctx.fillRect(x,y,w,h)}
function ell(x,y,rx,ry,c){ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,Math.PI*2);ctx.fillStyle=c;ctx.fill()}
function poly(points,c){ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();ctx.fillStyle=c;ctx.fill()}
function tree(x,y,r){rect(x-4,y-r*.6,8,r*.63,'#927a51');ell(x,y-r*.68,r*.36,r*.49,'#639d80');ell(x-r*.15,y-r*.80,r*.26,r*.29,'#91bd90');ell(x+r*.19,y-r*.72,r*.21,r*.28,'#81b693')}
function bg(){
 const w=canvas.width,h=canvas.height;
 const sky=ctx.createLinearGradient(0,0,0,h*.7);sky.addColorStop(0,'#a5d9dd');sky.addColorStop(.8,'#e9f2ce');rect(0,0,w,h,sky);
 ell(w*.83,h*.17,w*.051,w*.051,'#fff0af');ell(w*.17,h*.14,w*.069,h*.033,'#ecf6e9c8');ell(w*.22,h*.19,w*.055,h*.026,'#f8fbf3d3');
 poly([[0,h*.56],[w*.14,h*.34],[w*.34,h*.51],[w*.51,h*.31],[w*.72,h*.5],[w*.87,h*.32],[w,h*.55],[w,h],[0,h]],'#a1c9ab');
 poly([[0,h*.61],[w*.18,h*.46],[w*.42,h*.59],[w*.7,h*.43],[w,h*.60],[w,h],[0,h]],'#7eae98');
 rect(0,h*.68,w,h*.32,'#d4e7b4');
 ell(w*.5,h*.91,w*.57,h*.20,'#ead8a9');ell(w*.5,h*.90,w*.60,h*.065,'#f2e4c3');
 tree(w*.10,h*.84,h*.19);tree(w*.89,h*.83,h*.20);
 for(const [x,y] of [[.08,.92],[.18,.81],[.84,.91],[.94,.79],[.12,.87],[.88,.83]]){ell(w*x,h*y,4,4,'#f5bb61');ell(w*x-3,h*y+3,3,3,'#fbefd4')}
}
function frame(now){
 const dt=Math.min(.04,Math.max(0,(now-last)/1000));last=now;if(!paused){elapsed+=dt;blinkClock+=dt}if(state==='wave'&&elapsed>=WAVE_DURATION){setState('idle')}if(state==='celebrate'&&celebrationAuto&&elapsed>=1.65)setState('idle');if(mode==='shop'||mode==='teacher'||mode==='city'||mode==='world'){requestAnimationFrame(frame);return}bg();if(texture){
 let s=species[idx],h=canvas.height,base=canvas.width*.5,x=base,face=1;
 if(!reduced&&['walk','run'].includes(state)){const speed=state==='run'?1.8:.9;let phase=elapsed*speed;x+=canvas.width*.13*Math.sin(phase);face=Math.cos(phase)>0?1:-1}
 let art=texture;
 if(state==='wave'&&waveReady){
  const wi=reduced?3:waveSequence[Math.min(waveSequence.length-1,Math.floor(elapsed/WAVE_DURATION*waveSequence.length))];
  art=reactionTextures.get('wave'+wi)||texture;
 }else if(state==='celebrate'&&celebrationAuto)art=reactionTextures.get('excited')||texture;else if(expression!=='natural')art=reactionTextures.get(expression)||texture;
 else if(!reduced&&!paused&&(blinkClock+idx*.47)%(4.0+(idx%4)*.55)>3.80+(idx%4)*.55)art=reactionTextures.get('blink')||texture;
 else if(state==='celebrate')art=reactionTextures.get('excited')||texture;
 renderer.draw(ctx,s,art,{x,y:h*.86,height:h*.60,state,time:elapsed,facing:face,equipment,reducedMotion:reduced,detail:'high'});
 } requestAnimationFrame(frame);
}
function resize(){let area=$('actor').getBoundingClientRect();let width=Math.max(360,Math.round(area.width*Math.min(2,devicePixelRatio||1))),h=Math.max(300,Math.round(area.height*Math.min(2,devicePixelRatio||1)));if(canvas.width!==width||canvas.height!==h){canvas.width=width;canvas.height=h}}
new ResizeObserver(resize).observe($('actor'));resize();
rewardUI=setupRewards({species,renderer,loadReaction,showView:showMode,updateOutfit:applyOutfit,celebrate:()=>{setState('celebrate');celebrationAuto=true;$('announcement').textContent=species[idx].name+' celebrates your earned City Coins!'}});
rewardUI.start();requestAnimationFrame(frame);
window.__playgroundTest={species,getState:()=>({mode,idx,state,expression,waveReady,greetingPending,equipment:{...equipment},reduced,paused,loaded:!!texture})};
