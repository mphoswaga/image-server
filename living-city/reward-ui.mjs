import {createLiveWorld} from './world-ui.mjs?v=11';
import {createCity} from './city-ui.mjs?v=11';
import {LEARNERS,ITEMS,TASKS,REASONS,loadDemo,persistDemo,selectLearner,balance,owns,inventory,completed,equip,clearOutfit,earnTask,purchase,rewardTargets,teacherAward,reverseAward,debt,startLesson,pauseLesson,finishLesson,nextNoiseCharge,teacherCharge,reverseCharge,advanceEconomy,debtAge,cityInventory,saleValue,sellAsset,MEAL_INTERVAL,settingsFor,mealInterval,participantsFor,configureEconomy} from './economy.mjs?v=11';
const $=id=>document.getElementById(id);
const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n};
const option=(v,label)=>{const o=el('option','',label);o.value=v;return o};
const coinTag=n=>{const tag=el('span','coin-tag'),coin=el('span','coin-mini','C');coin.setAttribute('aria-hidden','true');tag.append(coin,document.createTextNode(String(n)));return tag};
const button=(name,cls,fn)=>{const b=el('button',cls,name);b.type='button';b.onclick=fn;return b};
export function setupRewards({species,renderer,loadReaction,showView,updateOutfit,celebrate}){
 let storage=null;
 try{storage=globalThis.cityRoom?.storage||window.localStorage}catch{}
 let pendingConfirm=null,mealAccumulator=0,demo=loadDemo(storage),view='world',shopFilter='all',renderToken=0,awardKey=newAwardKey(),awardLocked=false;
 function dress(){
  if(!globalThis.cityRoom)return;
  for(const p of LEARNERS){
   const chosen=demo.outfits[p.id]||{},outfit={};
   for(const i of inventory(demo,p.id))if(!outfit[i.slot]||chosen[i.slot]===i.id)outfit[i.slot]=i.id;
   demo.outfits[p.id]=outfit;
  }
 }
 dress();
 if(globalThis.cityRoom?.storage.getItem()&&demo.ledger.length===0&&JSON.parse(storage.getItem()).ledger.length)throw Error('Unable to restore class purchases. Please reload.');
 function newAwardKey(){return typeof crypto.randomUUID==='function'?crypto.randomUUID():Date.now()+'-'+Math.random().toString(36).slice(2)}
 function confirm(title,details,action){
  const d=$('economy-dialog');$('economy-dialog-title').textContent=title;$('economy-dialog-text').textContent=details;pendingConfirm=action;
  if(typeof d.showModal==='function')d.showModal();else d.setAttribute('open','');
 }
 function closeConfirm(){const d=$('economy-dialog');if(typeof d.close==='function')d.close();else d.removeAttribute('open');pendingConfirm=null}
 $('economy-cancel').onclick=closeConfirm;$('economy-confirm').onclick=()=>{const fn=pendingConfirm;closeConfirm();fn?.()};$('economy-dialog').addEventListener('cancel',()=>{pendingConfirm=null});
 function profile(){return LEARNERS.find(p=>p.id===demo.selected)}
 function feedback(message,error=false){if(!message)return;const n=$('demo-feedback');n.hidden=false;n.textContent=message;n.classList.toggle('error',error)}
 function clearFeedback(){$('demo-feedback').hidden=true;$('demo-feedback').textContent=''}
 function apply(result,{celebration=false,refresh=true}={}){
  if(!result.ok){feedback(result.message,true);return false}
  demo=result.state;dress();const saved=persistDemo(storage,demo);
  if(refresh)render();
  if(view==='teacher'){const old=$('charge-learner').value;const present=participantsFor(demo);$('charge-learner').replaceChildren(...LEARNERS.filter(p=>present.includes(p.id)).map(p=>option(p.id,p.alias||p.name)));if(present.includes(old))$('charge-learner').value=old}
  if(view==='student')updateOutfit(demo.outfits[demo.selected],inventory(demo,demo.selected));
  feedback(result.message||'Saved.');
  if(!saved)feedback('Your changes work for this session, but browser storage is unavailable.',true);
  if(celebration&&view==='student')celebrate();
  return true;
 }
 function renderWallet(){
  const p=profile(),s=species.find(s=>s.id===p.species);
  $('learner-picker').value=p.id;$('profile-detail').textContent=(p.alias||s.name)+' companion';
  $('coin-balance').textContent=balance(demo,p.id);const d=debt(demo,p.id);$('wallet-debt').hidden=!d;$('wallet-debt').textContent=d?d+' C debt':'';
 }
 function renderTasks(){
  const grid=$('task-grid');grid.replaceChildren();
  for(const t of TASKS){
   const done=completed(demo,demo.selected,t.id),card=el('article','task-card');
   card.append(el('h3','',t.name),el('p','',t.description),coinTag('+'+t.coins));
   const b=button(done?'Completed ✓':'Complete mission','primary-btn',()=>apply(earnTask(demo,demo.selected,t.id),{celebration:true}));b.disabled=done;card.append(b);grid.append(card);
  }
 }
 async function renderShop(){
  const token=++renderToken,p=profile(),s=species.find(s=>s.id===p.species),grid=$('shop-grid');grid.replaceChildren();
  const canvases=[];
  for(const b of $('shop-filters').querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.filter===shopFilter));
  const filtered=ITEMS.filter(i=>shopFilter==='all'||shopFilter===i.slot||(shopFilter==='owned'&&owns(demo,p.id,i.id)));
  if(!filtered.length){grid.append(el('p','sub','Nothing owned in this category yet. Earn coins to unlock items.'));return}
  for(const i of filtered){
   const owned=owns(demo,p.id,i.id),wearing=demo.outfits[p.id][i.slot]===i.id,available=balance(demo,p.id)>=i.cost&&debt(demo,p.id)===0;
   const card=el('article','shop-card'),c=el('canvas');c.width=320;c.height=240;c.setAttribute('aria-label',s.name+' wearing '+i.name);canvases.push([c,i]);card.append(c);
   const box=el('div','shop-info');box.append(el('h3','',i.name),el('p','',i.description),owned?el('span','owned-tag',wearing?'Owned · Wearing':'Owned'):coinTag(i.cost));
   const action=owned?(wearing?(globalThis.cityRoom?'Wearing':'Remove'):'Wear'):(available?'Buy & wear':debt(demo,p.id)>0?'Debt outstanding':'Need '+(i.cost-balance(demo,p.id))+' more');
   const b=button(action,'primary-btn',()=>apply(owned?equip(demo,p.id,i.id,!wearing):purchase(demo,p.id,i.id)));b.disabled=!!(globalThis.cityRoom&&wearing)||(!owned&&!available);b.setAttribute('aria-label',action+' '+i.name);box.append(b);card.append(box);grid.append(card);
  }
  try{const art=await renderer.load(s.id);if(token!==renderToken)return;
   for(const [c,i] of canvases)renderer.draw(c.getContext('2d'),s,art,{x:160,y:214,height:176,state:'idle',equipment:{[i.slot]:i.id},reducedMotion:true,detail:'high'});
  }catch(e){if(token===renderToken)feedback('Unable to load the accessory previews.',true)}
 }
 function renderRoster(){
  const r=$('learner-roster');r.replaceChildren();
  for(const p of LEARNERS){const row=el('button','learner-row'),s=species.find(x=>x.id===p.species),img=el('img');img.src=s.asset;img.alt='';const body=el('div');body.append(el('strong','',p.name),el('small','',p.group+' · '+(p.alias||s.name)));if(debt(demo,p.id)>0)body.append(el('small','debt-text',debt(demo,p.id)+' C debt'));row.type='button';row.disabled=demo.lesson.started&&!participantsFor(demo).includes(p.id);
   row.setAttribute('aria-pressed',String($('award-scope').value==='individual'&&$('award-target').value===p.id));
   row.onclick=()=>{$('award-scope').value='individual';loadTargets();$('award-target').value=p.id;unlockAward();for(const cell of r.children)cell.setAttribute('aria-pressed',String(cell===row));$('award-amount').focus()};
   row.append(img,body,coinTag(balance(demo,p.id)));r.append(row)}
 }
 function renderHistory(){
  const h=$('award-history');h.replaceChildren();
  const groups=new Set();const awards=demo.ledger.filter(e=>e.kind==='award'||e.kind==='charge'&&!groups.has(e.group)&&groups.add(e.group)).slice().reverse();
  if(!awards.length){h.append(el('p','sub','Teacher rewards and confirmed charges will appear here.'));return}
  for(const a of awards){
   const isCharge=a.kind==='charge',reversed=demo.ledger.some(e=>isCharge?e.kind==='charge-reversal'&&e.group===a.group:e.kind==='reversal'&&e.original===a.key),row=el('div','history-row'),body=el('div');
   const count=isCharge?demo.ledger.filter(e=>e.kind==='charge'&&e.group===a.group).length:a.recipients.length;
   const desc=isCharge?a.label+' · −'+a.amount+' coins each':a.label+' · +'+a.delta+' coins each';
   body.append(el('strong','',desc),el('small','',count+' learner'+(count===1?'':'s')+(reversed?' · Corrected':'')));
   row.append(body);if(!reversed)row.append(button(isCharge?'Reverse charge':'Correct award','small-btn',()=>confirm('Correct this transaction?',desc+' will be reversed when possible.',()=>apply(isCharge?reverseCharge(demo,a.group):reverseAward(demo,a.key)))));h.append(row);
  }
 }
 function targetSummary(){
  const ids=rewardTargets($('award-scope').value,$('award-target').value).filter(id=>!demo.lesson.started||participantsFor(demo).includes(id)),amount=Number($('award-amount').value);
  $('award-summary').textContent=ids.length+' learner'+(ids.length===1?'':'s')+' × '+amount+' coins = '+ids.length*amount+' coins total';
 }
 function loadTargets(){
  const scope=$('award-scope').value,target=$('award-target');target.replaceChildren();
  if(scope==='individual'){for(const p of LEARNERS)if(!demo.lesson.started||participantsFor(demo).includes(p.id))target.append(option(p.id,p.name+' · '+p.group));}
  else if(scope==='group')for(const g of [...new Set(LEARNERS.map(p=>p.group))])target.append(option(g,g));
  else target.append(option('all',demo.lesson.started?participantsFor(demo).length+' present companions':'All '+LEARNERS.length+' companions'));
  $('target-label').textContent=scope==='individual'?'Learner':scope==='group'?'Group':'Class';targetSummary();
 }
 function unlockAward(){awardLocked=false;awardKey=newAwardKey();$('award-submit').disabled=false;$('award-again').hidden=true;targetSummary()}
 function timeText(n){const s=Math.max(0,Math.ceil(n));return String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0')}
 function renderSession(){
  const l=demo.lesson,noise=nextNoiseCharge(demo);
  $('lesson-title').textContent='Lesson '+l.number;
  $('lesson-state').textContent=l.active?'Economy active · counts time in Live City':l.started?'Paused · no meal charges':'Ready to begin a classroom session';
  const settings=settingsFor(demo),interval=mealInterval(demo);
  $('lesson-timer').textContent=timeText(interval-(l.elapsed%interval));
  $('lesson-meal-policy').textContent=settings.mealCost+' coin'+(settings.mealCost===1?'':'s')+' per meal every '+settings.mealMinutes+' active minutes in Live City.';
  $('settings-pace').value=String(settings.pace);$('settings-meal-minutes').value=String(settings.mealMinutes);$('settings-meal-cost').value=String(settings.mealCost);$('settings-class-charges').checked=settings.classCharges;
  for(const id of ['settings-pace','settings-meal-minutes','settings-meal-cost','settings-class-charges','settings-save','attendance-all'])$(id).disabled=l.started;
  const attendance=$('attendance-list');attendance.replaceChildren();for(const p of LEARNERS){const label=el('label','attendance-item'),cb=el('input');cb.type='checkbox';cb.value=p.id;cb.checked=participantsFor(demo).includes(p.id);cb.disabled=l.started;cb.onchange=countAttendance;label.append(cb,el('span','',p.name));attendance.append(label)}countAttendance();
  $('lesson-start').textContent=l.started?'Resume economy':'Start lesson';$('lesson-start').disabled=l.active;
  $('lesson-pause').disabled=!l.active;$('lesson-end').disabled=!l.started;
  $('noise-charge').disabled=!l.started||!noise.amount;$('charge-submit').disabled=!l.started;
  const steps=$('noise-steps');steps.replaceChildren();for(let i=0;i<3;i++){const n=el('span',i<noise.index?'used':i===noise.index?'next':'',String([3,5,7][i])+' C');steps.append(n)}
  $('noise-description').textContent=!settings.classCharges?'Class noise charges are turned off.':noise.amount?'Next confirmed class charge: '+noise.amount+' coins per learner.':'Maximum class noise charge reached.';
  $('noise-charge').textContent=!settings.classCharges?'Class charges off':noise.amount?'Review '+noise.amount+' C class charge':'Lesson cap reached';
  const container=$('debt-review');container.replaceChildren();
  for(const p of LEARNERS.filter(p=>debt(demo,p.id)>0)){
   const age=debtAge(demo,p.id),row=el('article','debt-card'),details=el('div');details.append(el('strong','',p.name+' · '+debt(demo,p.id)+' C debt'),el('p','sub',age+'/2 completed lessons with outstanding debt'));row.append(details);
   const owned=cityInventory(demo,p.id).filter(a=>a.kind==='home'&&a.tier!=='apartment'||a.kind==='vehicle'&&a.tier!=='bicycle');
   if(age>=2&&owned.length){for(const a of owned){const value=saleValue(demo,p.id,a.id);row.append(button('Review '+a.name+' sale · '+value+' C','small-btn',()=>confirm('Review sale for '+p.name,'Sell '+a.name+' for '+value+' City Coins to repay debt. Basic residence and meals remain available.',()=>apply(sellAsset(demo,p.id,a.id,{reviewed:true})))));}}
   else row.append(el('small','sub',age<2?'Recovery period: allow time to earn and repay.':'No luxury assets available for review.'));
   container.append(row)
  }
  if(!container.children.length)container.append(el('p','estate-empty','No outstanding debt.'))
 }
 function countAttendance(){$('attendance-count').textContent=$('attendance-list').querySelectorAll('input:checked').length+' present'}
 $('attendance-all').onclick=()=>{for(const i of $('attendance-list').querySelectorAll('input'))i.checked=true;countAttendance()};
 const settingsDraft=()=>configureEconomy(demo,{pace:Number($('settings-pace').value),mealMinutes:Number($('settings-meal-minutes').value),mealCost:Number($('settings-meal-cost').value),classCharges:$('settings-class-charges').checked},[...$('attendance-list').querySelectorAll('input:checked')].map(x=>x.value));
 $('settings-save').onclick=()=>apply(settingsDraft());
 function economyTick(dt,ids,eligible){
  if(!demo.lesson.active||!eligible){mealAccumulator=0;return []}
  mealAccumulator+=dt;if(mealAccumulator<1)return [];
  const seconds=mealAccumulator;mealAccumulator=0;const r=advanceEconomy(demo,seconds,ids);
  demo=r.state;persistDemo(storage,demo);
  if(view==='teacher'){$('lesson-timer').textContent=timeText(mealInterval(demo)-demo.lesson.elapsed%mealInterval(demo));if(r.meals.length)renderRoster()}
  if(r.meals.length&&['city','student','shop'].includes(view))render();
  return r.meals.map(x=>x.id)
 }
 function render(){renderWallet();city.renderMoment(view);if(view==='student')renderTasks();if(view==='shop')renderShop();if(view==='city')city.render();if(view==='teacher'){renderRoster();renderHistory();renderSession();targetSummary()}}
 function switchView(next){
  if(!['student','shop','city','world','teacher','playground'].includes(next))return;
  $('reset').hidden=!!globalThis.cityRoom&&next==='student';const previous=view;view=next;document.body.dataset.screen=next;clearFeedback();
  for(const b of document.querySelectorAll('[data-view]'))b.setAttribute('aria-pressed',String(b.dataset.view===view));
  $('wallet-panel').hidden=!['student','shop','city'].includes(view);$('reward-home').hidden=view!=='student';$('reward-shop').hidden=view!=='shop';$('city-panel').hidden=view!=='city';$('world-panel').hidden=view!=='world';if(view==='world')liveWorld.start();else liveWorld.stop();$('teacher-panel').hidden=view!=='teacher';
  $('studio').hidden=!['student','playground'].includes(view);$('collection').hidden=view!=='playground';$('free-nav').hidden=view!=='playground';$('wardrobe-shop').hidden=view!=='student';
  $('wardrobe-title').textContent=view==='student'?'My wardrobe':'Try on accessories';
  $('wardrobe-help').textContent=view==='student'?'Choose a purchased accessory for each slot.':'Original characters start without accessories. These pieces are shaped for each species and remain removable.';
  showView(view,profile(),demo.outfits[demo.selected],inventory(demo,demo.selected),previous);
  render();if(previous!==view)window.scrollTo({top:0,behavior:'instant'});
 }
 const liveWorld=createLiveWorld({species,renderer,loadReaction,getDemo:()=>demo,economyTick,showCity:()=>switchView("world")});
 const city=createCity({getState:()=>demo,apply,feedback,confirm,visit:a=>{
  const reason=liveWorld.visitBlock(a);
  if(reason){feedback(reason,true);$('demo-feedback').scrollIntoView?.({block:'center'});return}
  if(!liveWorld.isDetached())switchView('world');
  liveWorld.visitAsset(a)
 }});
 const tabs=document.querySelectorAll('[data-tool]');
 function teacherTab(name){
  for(const tab of tabs)tab.setAttribute('aria-pressed',String(tab.dataset.tool===name));
  for(const area of document.querySelectorAll('[data-area]'))area.hidden=area.dataset.area!==name;
  clearFeedback()
 }
 for(const tab of tabs)tab.onclick=()=>teacherTab(tab.dataset.tool);
 teacherTab('session');
 $('lesson-start').onclick=()=>{
  let s=demo;
  if(!s.lesson.started){
   const cfg=settingsDraft();
   if(!cfg.ok){feedback(cfg.message,true);return}
   s=cfg.state;
  }
  if(apply(startLesson(s))){loadTargets();unlockAward();$('attendance-list').closest('details').open=false}
 };
 $('lesson-pause').onclick=()=>apply(pauseLesson(demo));
 $('lesson-end').onclick=()=>confirm('Close lesson '+demo.lesson.number+'?','Meal charging stops and the next lesson starts with a fresh class noise allowance. Outstanding balances and debt are preserved.',()=>{if(apply(finishLesson(demo))){loadTargets();unlockAward()}});
 $('charge-learner').replaceChildren(...LEARNERS.map(p=>option(p.id,p.alias||p.name)));
 $('charge-form').onsubmit=e=>{e.preventDefault();const target=$('charge-learner').value,reason=$('charge-reason').value,who=LEARNERS.find(p=>p.id===target);confirm('Confirm charge for '+who.name,$('charge-reason').selectedOptions[0].textContent+'. Unpaid coins become private debt.',()=>apply(teacherCharge(demo,{key:newAwardKey(),scope:'individual',target,reason})))};
 $('noise-charge').onclick=()=>{const n=nextNoiseCharge(demo);if(!n.amount)return;confirm('Confirm whole-class noise charge?',n.amount+' coins per learner ('+participantsFor(demo).length+' present companions). Record only after a warning and a chance to settle. The class charge cap is 15 coins per lesson.',()=>apply(teacherCharge(demo,{key:newAwardKey(),scope:'class',target:'all',reason:'noise'})))};

 const filters=[['all','All'],['head','Headwear'],['eyes','Eyewear'],['neck','Neckwear'],['back','Bags'],['owned','Owned']];
 for(const [f,label] of filters){const b=button(label,'',()=>{shopFilter=f;renderShop()});b.dataset.filter=f;b.setAttribute('aria-pressed',String(f===shopFilter));$('shop-filters').append(b)}
 $('learner-picker').replaceChildren(...LEARNERS.map(p=>option(p.id,p.alias||p.name)));
 $('learner-picker').onchange=()=>{const r=selectLearner(demo,$('learner-picker').value);if(!r.ok)return;demo=r.state;persistDemo(storage,demo);clearFeedback();showView(view,profile(),demo.outfits[demo.selected],inventory(demo,demo.selected),view);render()};
 for(const b of document.querySelectorAll('[data-view]'))b.onclick=()=>switchView(b.dataset.view);
 for(const b of document.querySelectorAll('[data-open-view]'))b.onclick=()=>switchView(b.dataset.openView);
 $('award-reason').replaceChildren(...REASONS.map(r=>option(r,r)));
 $('award-scope').onchange=()=>{loadTargets();unlockAward()};
 for(const id of ['award-target','award-amount','award-reason'])$(id).onchange=unlockAward;
 $('award-again').onclick=unlockAward;
 $('award-form').onsubmit=e=>{
  e.preventDefault();if(awardLocked)return;
  const r=teacherAward(demo,{key:awardKey,scope:$('award-scope').value,target:$('award-target').value,amount:Number($('award-amount').value),reason:$('award-reason').value});
  if(apply(r)){liveWorld.celebrate(r.state.ledger.find(e=>e.key==='award:'+awardKey)?.recipients||[]);awardLocked=true;$('award-submit').disabled=true;$('award-again').hidden=false}
 };
 loadTargets();
 return {start:()=>switchView('world'),view:()=>view,state:()=>demo,open:switchView,toggle:(it,on)=>apply(equip(demo,demo.selected,it,on)),clear:()=>apply(clearOutfit(demo,demo.selected)),profile};
}
