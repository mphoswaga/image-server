// Use fictional profiles only in sandbox mode.
export const LEARNERS=Object.freeze(globalThis.cityRoom?.students || [
 {id:'avery',name:'Avery',group:'Sunflowers',species:'03-orbit'},
 {id:'sam',name:'Sam',group:'Sunflowers',species:'01-mochi'},
 {id:'riley',name:'Riley',group:'Moonbeams',species:'06-echo'},
 {id:'jordan',name:'Jordan',group:'Moonbeams',species:'18-bloop'},
 {"id":"02-pip","name":"Pip","group":"Moonbeams","species":"02-pip"},
 {"id":"04-nimbus","name":"Nimbus","group":"Riverstone","species":"04-nimbus"},
 {"id":"05-ripple","name":"Ripple","group":"Sunflowers","species":"05-ripple"},
 {"id":"07-rumble","name":"Rumble","group":"Starlights","species":"07-rumble"},
 {"id":"08-finn","name":"Finn","group":"Riverstone","species":"08-finn"},
 {"id":"09-tumble","name":"Tumble","group":"Sunflowers","species":"09-tumble"},
 {"id":"10-bud","name":"Bud","group":"Moonbeams","species":"10-bud"},
 {"id":"11-yuki","name":"Yuki","group":"Starlights","species":"11-yuki"},
 {"id":"12-ember","name":"Ember","group":"Riverstone","species":"12-ember"},
 {"id":"13-pebble","name":"Pebble","group":"Sunflowers","species":"13-pebble"},
 {"id":"14-dotty","name":"Dotty","group":"Moonbeams","species":"14-dotty"},
 {"id":"15-frost","name":"Frost","group":"Starlights","species":"15-frost"},
 {"id":"16-nib","name":"Nib","group":"Riverstone","species":"16-nib"},
 {"id":"17-boulder","name":"Boulder","group":"Sunflowers","species":"17-boulder"},
 {"id":"19-whistle","name":"Whistle","group":"Starlights","species":"19-whistle"},
 {"id":"20-chomp","name":"Chomp","group":"Riverstone","species":"20-chomp"},
 {"id":"21-ziggy","name":"Ziggy","group":"Sunflowers","species":"21-ziggy"},
 {"id":"22-swirl","name":"Swirl","group":"Moonbeams","species":"22-swirl"},
 {"id":"23-smudge","name":"Smudge","group":"Starlights","species":"23-smudge"},
 {"id":"24-mango","name":"Mango","group":"Riverstone","species":"24-mango"},
 {"id":"25-flit","name":"Flit","group":"Sunflowers","species":"25-flit"},
 {"id":"26-pogo","name":"Pogo","group":"Moonbeams","species":"26-pogo"},
 {"id":"27-clover","name":"Clover","group":"Starlights","species":"27-clover"},
 {"id":"28-buzz","name":"Buzz","group":"Riverstone","species":"28-buzz"},
 {"id":"29-luna","name":"Luna","group":"Sunflowers","species":"29-luna"},
 {"id":"30-chip","name":"Chip","group":"Moonbeams","species":"30-chip"}
]);
import {ITEMS,CITY_ASSETS,PAINTS,paintFor} from './catalog.mjs?v=11';
export {ITEMS,CITY_ASSETS};
export const TASKS=Object.freeze([
 {id:'coding',name:'Coding challenge',description:'Complete an online coding activity.',coins:20},
 {id:'research',name:'Digital research',description:'Finish a safe online research task.',coins:25},
 {id:'quiz',name:'Knowledge quiz',description:'Complete a lesson review quiz.',coins:15},
 {id:'homework',name:'Homework',description:'Finish the weekly learning assignment.',coins:15}
]);
export const REASONS=['Completed book homework','Showed improvement','Excellent teamwork','Completed a class challenge','Helped a classmate','Met the quiet target','Quiet recovery'];
export const STORAGE_KEY='lessonscope-monster-rewards-v1';
export const DEFAULT_SETTINGS=Object.freeze({pace:100,mealMinutes:4,mealCost:1,classCharges:true});
export const settingsFor=s=>({...DEFAULT_SETTINGS,...s.settings});
export const assetPrice=(s,a)=>Math.round(a.cost*settingsFor(s).pace/100);
export const mealInterval=s=>settingsFor(s).mealMinutes*60;
export const participantsFor=s=>s.lesson?.participants||LEARNERS.map(p=>p.id);
export const createDemo=()=>({version:1,selected:LEARNERS[0].id,ledger:[],settings:{...DEFAULT_SETTINGS},lesson:{number:1,completed:0,active:false,started:false,elapsed:0,mealIndex:0,participants:LEARNERS.map(p=>p.id)},outfits:Object.fromEntries(LEARNERS.map(p=>[p.id,{}]))});
const clone=s=>JSON.parse(JSON.stringify(s));
const learner=id=>LEARNERS.find(p=>p.id===id);
const item=id=>ITEMS.find(p=>p.id===id);
const task=id=>TASKS.find(t=>t.id===id);
const fail=message=>({ok:false,message});
export const debt=(s,id)=>Math.max(0,s.ledger.reduce((n,e)=>n+(e.recipients.includes(id)?(e.debtDelta||0):0),0));
export const balance=(s,id)=>s.ledger.reduce((n,e)=>n+(e.recipients.includes(id)?e.delta:0),0);
export const owns=(s,id,it)=>s.ledger.some(e=>e.kind==='purchase'&&e.recipients.includes(id)&&e.item===it);
export const inventory=(s,id)=>ITEMS.filter(it=>owns(s,id,it.id));
export const completed=(s,id,t)=>s.ledger.some(e=>e.key==='task:'+id+':'+t+':'+(s.lesson?.number||1)||((s.lesson?.number||1)===1&&e.key==='task:'+id+':'+t));
export function equip(s,id,it,on=true){
 const i=item(it);if(!learner(id)||!i||!owns(s,id,it))return fail('Buy this accessory before wearing it.');
 const n=clone(s);if(on)n.outfits[id][i.slot]=it;else if(n.outfits[id][i.slot]===it)delete n.outfits[id][i.slot];
 return {ok:true,state:n,message:on?'Accessory equipped.':'Accessory removed.'};
}
export function clearOutfit(s,id){if(!learner(id))return fail('Choose a learner.');const n=clone(s);n.outfits[id]={};return {ok:true,state:n,message:'Outfit cleared. Your accessories are still owned.'}}
export function selectLearner(s,id){if(!learner(id))return fail('Unknown learner.');const n=clone(s);n.selected=id;return {ok:true,state:n}}
function append(s,e){
 if(s.ledger.some(x=>x.key===e.key))return fail('This reward has already been recorded.');
 const n=clone(s);n.ledger.push({...e,at:new Date().toISOString()});return {ok:true,state:n};
}
export function earnTask(s,id,tid){
 const t=task(tid);if(!learner(id)||!t)return fail('Unknown learning activity.');
 if(completed(s,id,tid))return fail('This learning activity is already recorded for this lesson.');
 const r=append(s,{key:'task:'+id+':'+tid+':'+s.lesson.number,kind:'task',recipients:[id],delta:t.coins,label:t.name});
 if(r.ok)repay(r.state,id,t.coins,r.state.ledger.at(-1).key);return r.ok?{...r,message:'+'+t.coins+' City Coins earned!'}:r;
}
export function purchase(s,id,it){
 const i=item(it);if(!learner(id)||!i)return fail('Unknown accessory.');
 if(owns(s,id,it))return fail('You already own this accessory.');
 if(debt(s,id)>0)return fail('Clear outstanding City Coin debt before buying extras.');
 if(balance(s,id)<i.cost)return fail('You need '+(i.cost-balance(s,id))+' more City Coins.');
 const r=append(s,{key:'purchase:'+id+':'+it,kind:'purchase',recipients:[id],delta:-i.cost,label:i.name,item:it});
 if(!r.ok)return r;
 r.state.outfits[id][i.slot]=it;
 return {...r,message:i.name+' unlocked and equipped!'};
}
export const ownsCity=(s,id,assetId)=>{let owned=false;for(const e of s.ledger)if(e.item===assetId&&e.recipients.includes(id)){if(e.kind==='city-purchase')owned=true;if(e.kind==='city-sale')owned=false}return owned};
export const cityOwner=(s,assetId)=>LEARNERS.find(p=>ownsCity(s,p.id,assetId))?.id||null;
export const cityInventory=(s,id)=>CITY_ASSETS.filter(a=>ownsCity(s,id,a.id)).map(a=>a.kind==='vehicle'?{...a,paint:paintFor(a,s.paints?.[id]?.[a.id])}:a);
function setPaint(s,id,asset,paint){
 s.paints??={};s.paints[id]??={};s.paints[id][asset.id]=paintFor(asset,paint);
}
export function repaint(s,id,assetId,paint){
 const asset=CITY_ASSETS.find(a=>a.id===assetId&&a.kind==='vehicle');
 if(!asset||!learner(id)||!ownsCity(s,id,assetId))return fail('Choose a vehicle you own.');
 if(typeof paint!=='string'||!Object.hasOwn(PAINTS,paint))return fail('Choose an available colour.');
 const n=clone(s);setPaint(n,id,asset,paint);
 return {ok:true,state:n,message:asset.name+' repainted in '+paint+'.'};
}
export function preferredAssets(s,id,city){
 const all=cityInventory(s,id),homes=all.filter(a=>a.kind==='home'&&a.city===city).sort((a,b)=>b.cost-a.cost),vehicles=all.filter(a=>a.kind==='vehicle'&&!a.domain).sort((a,b)=>({car:3,scooter:2,bicycle:1}[b.tier]||0)-({car:3,scooter:2,bicycle:1}[a.tier]||0));
 return {homes,home:homes[0]||null,vehicle:vehicles[0]||null,rides:vehicles,craft:all.filter(a=>a.domain)};
}
// A goal is a bookmark. Only a confirmed purchase may debit the wallet.
function availableGoal(s,id,assetId){
 const a=CITY_ASSETS.find(x=>x.id===assetId&&!x.legacy);
 if(!a||ownsCity(s,id,assetId))return null;
 return a.kind==='home'&&a.tier!=='apartment'&&cityOwner(s,assetId)?null:a;
}
export function savingsGoal(s,id){
 const saved=s.goals?.[id];
 if(!saved)return null;
 const a=availableGoal(s,id,saved.id);
 return a?.kind==='vehicle'?{...a,paint:paintFor(a,saved.paint)}:a;
}
export function setSavingsGoal(s,id,assetId,paint){
 if(!learner(id))return fail('Choose a companion.');
 const a=availableGoal(s,id,assetId);
 if(assetId!==null&&!a)return fail('Choose an available home or vehicle.');
 const n=clone(s);n.goals??={};
 if(a)n.goals[id]=a.kind==='vehicle'?{id:a.id,paint:paintFor(a,paint)}:{id:a.id};
 else delete n.goals[id];
 return {ok:true,state:n,message:a?'Saving for '+a.name+'. Your coins stay in your wallet.':'Savings goal cleared.'};
}
export function buyCityAsset(s,id,assetId,paint){
 const a=CITY_ASSETS.find(x=>x.id===assetId);
 if(!learner(id)||!a||a.legacy)return fail('This asset is not currently on sale.');
 if(ownsCity(s,id,assetId))return fail('You already own this.');
 if(a.kind==='home'&&a.tier!=='apartment'&&cityOwner(s,assetId))return fail('This property is already owned.');
 if(debt(s,id)>0)return fail('Clear outstanding City Coin debt before buying property or transport.');
 const cost=assetPrice(s,a);if(balance(s,id)<cost)return fail('You need '+(cost-balance(s,id))+' more City Coins.');
 const seq=s.ledger.filter(e=>e.kind==='city-purchase'&&e.item===assetId&&e.recipients.includes(id)).length;
 const r=append(s,{key:'city:'+id+':'+assetId+':'+seq,kind:'city-purchase',recipients:[id],delta:-cost,label:a.name,item:assetId});
 if(r.ok&&a.kind==='vehicle')setPaint(r.state,id,a,paint);
 if(r.ok&&r.state.goals){
  for(const [who,goal] of Object.entries(r.state.goals)){
   if(goal?.id===assetId&&(who===id||a.kind==='home'&&a.tier!=='apartment'))delete r.state.goals[who];
  }
 }
 return r.ok?{...r,message:a.name+' is now yours!'}:r;
}
export const MEAL_INTERVAL=240;
export const NOISE_TIERS=Object.freeze([3,5,7]);
export const CHARGE_REASONS=Object.freeze({'homework':{text:'Missing homework',amount:5},'rules':{text:'Not following classroom rules',amount:3}});
function record(s,e){s.ledger.push({...e,at:new Date().toISOString(),lesson:s.lesson.number})}
function repay(s,id,credit,key){
 const amount=Math.min(credit,debt(s,id),balance(s,id));
 if(amount>0)record(s,{key:'repay:'+key+':'+id,kind:'repayment',recipients:[id],delta:-amount,debtDelta:-amount,label:'Debt repayment',original:key});
}
export function startLesson(s){const n=clone(s);if(n.lesson.active)return fail('Lesson already running.');if(!participantsFor(n).length)return fail('Choose at least one present learner.');n.lesson.active=true;n.lesson.started=true;return {ok:true,state:n,message:'City economy session active.'}}
export function pauseLesson(s){const n=clone(s);n.lesson.active=false;return{ok:true,state:n,message:'City economy paused. No meals are charged.'}}
export function finishLesson(s){if(!s.lesson.started)return fail('Start a lesson first.');const n=clone(s);n.lesson={number:s.lesson.number+1,completed:s.lesson.completed+1,active:false,started:false,elapsed:0,mealIndex:0,participants:[...participantsFor(s)]};return{ok:true,state:n,message:'Lesson closed. Meal charges and noise tiers reset.'}}
export function configureEconomy(s,changes,participants){
 if(s.lesson.started)return fail('Close the current lesson before changing economy rules or attendance.');
 const cfg={...settingsFor(s),...changes};
 if(![75,100,125,150].includes(cfg.pace)||![4,5,8].includes(cfg.mealMinutes)||![1,2,3].includes(cfg.mealCost)||typeof cfg.classCharges!=='boolean')return fail('Choose valid economy settings.');
 const ids=[...new Set(participants||participantsFor(s))].filter(id=>learner(id));if(!ids.length)return fail('Choose at least one present learner.');
 const n=clone(s);n.settings=cfg;n.lesson.participants=ids;return{ok:true,state:n,message:'Lesson economy rules and attendance saved.'}
}
export function nextNoiseCharge(s){
 const groups=new Map(s.ledger.filter(e=>e.kind==='charge'&&e.reason==='noise'&&e.lesson===s.lesson.number&&!s.ledger.some(r=>r.kind==='charge-reversal'&&r.group===e.group)).map(e=>[e.group,e.amount]));
 const remaining=Math.max(0,15-[...groups.values()].reduce((a,b)=>a+b,0));
 return {index:groups.size,amount:settingsFor(s).classCharges?Math.min(remaining,NOISE_TIERS[groups.size]||0):0,remaining};
}
export function teacherCharge(s,{key,scope,target,reason}){
 if(typeof key!=='string'||!key.trim()||s.ledger.some(e=>e.group===key))return fail('This charge was already recorded.');
 if(!s.lesson.started)return fail('Start the class economy session before issuing a charge.');
 const isNoise=reason==='noise',tier=nextNoiseCharge(s),r=CHARGE_REASONS[reason],amount=isNoise?tier.amount:r?.amount;
 if(!amount)return fail(isNoise?'The class noise charge cap has been reached for this lesson.':'Choose a valid charge reason.');
 if(isNoise&&scope!=='class')return fail('Noise charges apply only to the class, never an individual microphone reading.');
 const ids=rewardTargets(scope,target).filter(id=>participantsFor(s).includes(id));if(!ids.length)return fail('Choose a present learner.');
 if(!isNoise&&ids.some(id=>s.ledger.filter(e=>e.kind==='charge'&&e.reason===reason&&e.lesson===s.lesson.number&&e.recipients.includes(id)&&!s.ledger.some(r=>r.kind==='charge-reversal'&&r.group===e.group)).length>=(reason==='homework'?1:3)))return fail(reason==='homework'?'Homework charge already recorded this lesson.':'Classroom rules charge cap reached for this learner.');
 const n=clone(s);
 for(const id of ids){const paid=Math.min(balance(n,id),amount);record(n,{key:'charge:'+key+':'+id,group:key,kind:'charge',recipients:[id],delta:-paid,debtDelta:amount-paid,amount,reason,label:isNoise?'Class noise · step '+(tier.index+1):r.text})}
 return {ok:true,state:n,message:amount+' coins charged per learner. Any unpaid amount is recorded as debt.'};
}
export function reverseCharge(s,group){
 const originals=s.ledger.filter(e=>e.kind==='charge'&&e.group===group);if(!originals.length)return fail('Charge not found.');
 if(s.ledger.some(e=>e.kind==='charge-reversal'&&e.group===group))return fail('This charge was already corrected.');
 const n=clone(s);for(const e of originals){const id=e.recipients[0],cancel=Math.min(debt(n,id),e.debtDelta||0),refund=-e.delta+(e.debtDelta||0)-cancel;record(n,{key:'charge-reverse:'+e.key,group,kind:'charge-reversal',recipients:[id],delta:refund,debtDelta:-cancel,label:'Correction: '+e.label,original:e.key})}
 return {ok:true,state:n,message:'Charge corrected and coins/debt restored.'};
}
export function advanceEconomy(s,seconds,present=LEARNERS.map(p=>p.id)){
 if(!s.lesson.active||!Number.isFinite(seconds)||seconds<=0)return {ok:true,state:s,meals:[]};
 const n={...s,lesson:{...s.lesson,elapsed:s.lesson.elapsed+seconds}},meals=[],due=Math.floor(n.lesson.elapsed/mealInterval(s));
 if(due>n.lesson.mealIndex)n.ledger=[...s.ledger];
 for(let i=n.lesson.mealIndex+1;i<=due;i++)for(const id of [...new Set(present)] .filter(id=>learner(id)&&participantsFor(n).includes(id))){
  const cost=settingsFor(n).mealCost,paid=balance(n,id)>=cost?cost:0;record(n,{key:'meal:'+n.lesson.number+':'+i+':'+id,kind:'meal',recipients:[id],delta:-paid,label:paid?'Meal at the city café':'Community meal',amount:cost});meals.push({id,paid:!!paid})
 }
 n.lesson.mealIndex=due;return {ok:true,state:n,meals,message:meals.length?'Meal time. Every companion enjoyed a meal.':undefined};
}
export function debtAge(s,id){
 let d=0,first=0;for(const e of s.ledger){if(!e.recipients.includes(id)||!e.debtDelta)continue;if(d===0&&e.debtDelta>0)first=e.lesson||1;d+=e.debtDelta;if(d<=0){d=0;first=0}}
 return d>0?Math.max(0,s.lesson.completed-first+1):0;
}
export function saleValue(s,id,assetId){const p=s.ledger.filter(e=>e.kind==='city-purchase'&&e.item===assetId&&e.recipients.includes(id)).at(-1);return p?Math.floor(-p.delta*.60):0}
export function sellAsset(s,id,assetId,{reviewed=false}={}){
 const a=CITY_ASSETS.find(x=>x.id===assetId);
 if(!learner(id)||!a||!ownsCity(s,id,assetId))return fail('Asset not owned.');
 if(reviewed&&(debt(s,id)<=0||debtAge(s,id)<2))return fail('Debt must persist through two closed lessons before a reviewed sale.');
 const value=saleValue(s,id,assetId),n=clone(s),seq=n.ledger.filter(e=>e.kind==='city-sale'&&e.item===assetId&&e.recipients.includes(id)).length,key='sale:'+id+':'+assetId+':'+seq;
 if(n.paints?.[id])delete n.paints[id][assetId];
 record(n,{key,kind:'city-sale',recipients:[id],delta:value,label:(reviewed?'Reviewed sale: ':'Sold: ')+a.name,item:assetId});repay(n,id,value,key);
 return{ok:true,state:n,message:a.name+' sold for '+value+' coins. Outstanding debt is repaid first.'};
}
export function rewardTargets(scope,value){
 if(scope==='individual')return learner(value)?[value]:[];
 if(scope==='group')return LEARNERS.filter(p=>p.group===value).map(p=>p.id);
 if(scope==='class')return LEARNERS.map(p=>p.id);
 return [];
}
export function teacherAward(s,{key,scope,target,amount,reason}){
 const recipients=rewardTargets(scope,target).filter(id=>!s.lesson.started||participantsFor(s).includes(id));
 if(!recipients.length)return fail('Choose who receives the reward.');
 if(![10,15,20,25,30,50].includes(amount))return fail('Choose a valid coin amount.');
 if(!REASONS.includes(reason)||typeof key!=='string'||!key.trim())return fail('Choose a reason.');
 const r=append(s,{key:'award:'+key,kind:'award',scope,recipients,delta:amount,label:reason});
 if(r.ok)for(const id of recipients)repay(r.state,id,amount,r.state.ledger.find(e=>e.key==='award:'+key).key);
 return r.ok?{...r,message:'Awarded '+amount+' City Coins to '+recipients.length+' learner'+(recipients.length===1?'':'s')+'.'}:r;
}
export function reverseAward(s,key){
 const e=s.ledger.find(x=>x.key===key&&x.kind==='award');
 if(!e)return fail('Reward not found.');
 if(s.ledger.some(x=>x.key==='reverse:'+key))return fail('Reward already corrected.');
 const n=clone(s),repayments=n.ledger.filter(x=>x.kind==='repayment'&&x.original===key);
 for(const p of repayments){record(n,{key:'repay-reverse:'+p.key,kind:'repayment-reversal',recipients:[...p.recipients],delta:-p.delta,debtDelta:-p.debtDelta,label:'Restored debt after reward correction',original:p.key})}
 if(e.recipients.some(id=>balance(n,id)<e.delta))return fail('A learner has spent some of these coins; correction would create a negative balance.');
 const r=append(n,{key:'reverse:'+key,kind:'reversal',recipients:[...e.recipients],delta:-e.delta,label:'Correction: '+e.label,original:key});
 return r.ok?{...r,message:'Award corrected.'}:r;
}
// Validate saved structure before using it. This is not an authentication or
// anti-tampering boundary; live LessonScope must use a server-owned ledger.
// Only a first visit to the fictional classroom gets a sample purchase history.
function sampleClass(){
 let state=createDemo();
 for(const [id,ride,look] of [['sam','city-bike','sun-visor'],['riley','city-scooter','round-glasses'],['jordan','city-car','cosy-scarf'],['avery',null,'moon-visor']]){
  const extra={sam:'city-yacht',riley:'city-helicopter',jordan:'city-plane'}[id];
  const home=id==='jordan'?'willow-1':null;
  const funds=[ride,extra,home].reduce((n,key)=>n+(CITY_ASSETS.find(a=>a.id===key)?.cost||0),item(look).cost);
  state=append(state,{key:'award:sample-'+id,kind:'award',scope:'individual',recipients:[id],delta:funds,label:'Demo class · previous lessons'}).state;
  if(ride)state=buyCityAsset(state,id,ride).state;
  if(extra)state=buyCityAsset(state,id,extra).state;
  if(home)state=buyCityAsset(state,id,home).state;
  state=purchase(state,id,look).state;
 }
 return state;
}
export function loadDemo(storage){
 try{const raw=storage.getItem(STORAGE_KEY);if(!raw)return globalThis.cityDemo&&!globalThis.cityRoom?sampleClass():createDemo();const s=JSON.parse(raw);
 if(s.version!==1||!learner(s.selected)||!Array.isArray(s.ledger)||!s.outfits||new Set(s.ledger.map(e=>e.key)).size!==s.ledger.length)return createDemo();
 if(s.ledger.some(e=>!e||typeof e.key!=='string'||!Array.isArray(e.recipients)||!e.recipients.length||new Set(e.recipients).size!==e.recipients.length||e.recipients.some(id=>!learner(id)&&!(globalThis.cityRoom&&/^[a-f0-9]{64}$/.test(id)))||!Number.isInteger(e.delta)||!['task','purchase','award','reversal','city-purchase','city-sale','charge','charge-reversal','repayment','repayment-reversal','meal'].includes(e.kind)||(e.debtDelta!==undefined&&!Number.isInteger(e.debtDelta))))return createDemo();
 if(LEARNERS.some(p=>balance(s,p.id)<0))return createDemo();
 if(!s.lesson||!Number.isInteger(s.lesson.number)||s.lesson.number<1||!Number.isFinite(s.lesson.elapsed)||s.lesson.elapsed<0||!Number.isInteger(s.lesson.mealIndex))s.lesson=createDemo().lesson;
 if(s.lesson.active)s.lesson.active=false;
 if(typeof s.goals!=='object'||Array.isArray(s.goals))delete s.goals;
 s.settings=settingsFor(s);if(!Array.isArray(s.lesson.participants))s.lesson.participants=LEARNERS.map(p=>p.id);
 for(const p of LEARNERS){const eq=s.outfits[p.id]||{};s.outfits[p.id]={};for(const [slot,id] of Object.entries(eq))if(item(id)?.slot===slot&&owns(s,p.id,id))s.outfits[p.id][slot]=id}
 return s;
 }catch{return createDemo()}
}
export function persistDemo(storage,s){try{storage.setItem(STORAGE_KEY,JSON.stringify(s));return true}catch{return false}}
