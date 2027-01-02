import test from 'node:test';
import assert from 'node:assert/strict';
import {buildWorld,CitySimulation,WORLD_LIST} from './world-model.mjs';
import {VEHICLE_TIERS} from './catalog.mjs';
import {createDemo,loadDemo,teacherAward,buyCityAsset,preferredAssets,savingsGoal,setSavingsGoal,
 assetPrice,balance,configureEconomy,cityInventory} from './economy.mjs';

const person={id:'avery',name:'Orbit',speciesId:'03-orbit',isLearner:true};
const car=VEHICLE_TIERS.find(a=>a.tier==='car');
function award(s,count){
 for(let i=0;i<count;i++)s=teacherAward(s,{key:'award-'+s.ledger.length,scope:'individual',target:person.id,amount:50,reason:'Excellent teamwork'}).state;
 return s;
}
function start(city='hcmc',vehicle=car){
 const world=buildWorld(city),sim=new CitySimulation(world,[person]),r=sim.active[0];
 const home=world.places.find(a=>a.privateHome);
 sim.dayMode='day';
 sim.setOwnership({avery:{vehicle,home,rides:vehicle?[vehicle]:[],homes:[home]}});
 sim.visit(r,home,vehicle);
 return {world,sim,r,home};
}
function until(sim,done,limit=125){
 for(let i=0;i<limit*10;i++){if(done())return;sim.step(.1)}
 assert.fail('Timed out during '+sim.active[0]?.activity);
}
test('one private goal per companion survives reload, respects price changes and takes no coins',()=>{
 const initial=award(createDemo(),2);
 let s=setSavingsGoal(initial,'avery','city-car','rose').state;
 assert.equal(savingsGoal(initial,'avery'),null);
 assert.equal(savingsGoal(s,'sam'),null);
 assert.deepEqual(s.ledger,initial.ledger);
 s=loadDemo({getItem:()=>JSON.stringify(s)});
 assert.equal(savingsGoal(s,'avery').paint,'rose');
 assert(!buyCityAsset(s,'avery','city-car').ok);
 s=configureEconomy(s,{pace:125}).state;
 assert.equal(assetPrice(s,savingsGoal(s,'avery'))-balance(s,'avery'),650);
 s=award(s,13);
 const goal=savingsGoal(s,'avery');
 s=buyCityAsset(s,'avery',goal.id,goal.paint).state;
 assert.equal(balance(s,'avery'),0);
 assert.equal(savingsGoal(s,'avery'),null);
 assert.equal(preferredAssets(s,'avery','hcmc').vehicle.paint,'rose');
 assert(!setSavingsGoal(s,'avery','city-car').ok);
 assert(!setSavingsGoal(s,'avery','mint-runabout').ok);
 assert(!setSavingsGoal(s,'unknown','city-bike').ok);
});
test('claiming a villa retires competing goals while apartments remain shareable',()=>{
 let s=award(createDemo(),18);
 for(const id of ['sam','avery'])s=setSavingsGoal(s,id,'willow-3').state;
 s=buyCityAsset(s,'avery','willow-3').state;
 assert.equal(savingsGoal(s,'sam'),null);
 assert(!setSavingsGoal(s,'sam','willow-3').ok);
 s=setSavingsGoal(s,'sam','willow-1').state;
 s=buyCityAsset(s,'avery','willow-1').state;
 assert.equal(savingsGoal(s,'sam').id,'willow-1');
 assert.equal(savingsGoal(setSavingsGoal(s,'sam',null).state,'sam'),null);
});
test('only a fresh fictional class gets the example home and car',()=>{
 const demo=globalThis.cityDemo;
 try{
  globalThis.cityDemo=true;
  const s=loadDemo({getItem:()=>null}),a=preferredAssets(s,'jordan','hcmc');
  assert.equal(a.home.id,'willow-1');assert.equal(a.vehicle.tier,'car');assert.equal(balance(s,'jordan'),0);
  assert.equal(cityInventory(loadDemo({getItem:()=>JSON.stringify(createDemo())}),'jordan').length,0);
 }finally{globalThis.cityDemo=demo}
});
for(const city of WORLD_LIST)test(city.id+' · board, drive, park, unlock, wave from the window and leave',()=>{
 const {sim,r,home}=start(city.id);
 until(sim,()=>r.transfer?.board);
 assert.equal(r.parkedVehicle.asset.id,car.id);
 const t=r.transfer.time;sim.paused=true;sim.step(.2);assert.equal(r.transfer.time,t);sim.paused=false;
 until(sim,()=>r.traveling);
 assert.equal(r.parkedVehicle,null);
 until(sim,()=>r.transfer&&!r.transfer.board);
 assert.equal(r.parkedVehicle.asset.id,car.id);
 until(sim,()=>r.doorPhase==='enter');
 assert.equal(r.placeId,home.id);assert.match(r.activity,/Unlocking/);
 until(sim,()=>r.inside&&r.homeTime>=1);
 assert.equal(r.inside,home.id);assert.match(r.activity,/Waving/);
 until(sim,()=>r.doorPhase==='exit');
 until(sim,()=>!r.doorPhase);
 assert.equal(r.parkedVehicle.asset.id,car.id);
 assert(Math.hypot(r.x-home.point.x,r.y-home.point.y)<.01);
});
test('a second ride from the same home uses a real street circuit even after dark',()=>{
 const {sim,r,home}=start();
 until(sim,()=>r.inside);
 sim.dayMode='night';sim.visit(r,home,car);
 until(sim,()=>r.doorPhase==='exit');
 until(sim,()=>r.transfer?.board);
 assert(r.path.filter(n=>n.mode==='ride').length>4);
 until(sim,()=>r.traveling);
 until(sim,()=>r.inside===home.id);
});
test('pedestrians can walk home and both two-wheelers stop to mount and dismount',()=>{
 const {sim,r}=start('hcmc',null);
 assert(!r.tripVehicle);until(sim,()=>r.homeTime>1);
 for(const vehicle of VEHICLE_TIERS.filter(v=>['scooter','bicycle'].includes(v.tier))){
  const {sim,r}=start('nyc',vehicle);
  until(sim,()=>r.transfer?.board);assert(!r.transfer.car);
  until(sim,()=>r.traveling);until(sim,()=>r.transfer&&!r.transfer.board);
  until(sim,()=>r.homeTime>1);
  assert.equal(r.parkedVehicle.asset.id,vehicle.id);
 }
});
test('a sale while boarding cancels the car and keeps the home journey on foot',()=>{
 const {sim,r,home}=start();
 until(sim,()=>r.transfer?.board);sim.step(.2);
 sim.setOwnership({avery:{vehicle:null,rides:[],home,homes:[home]}});
 assert(!r.transfer&&!r.parkedVehicle&&!r.tripVehicle);
 until(sim,()=>r.inside===home.id);
});
test('selling a home during a drive redirects the owner to free shelter after parking',()=>{
 const {sim,r,home}=start();
 until(sim,()=>r.traveling);
 sim.setOwnership({avery:{vehicle:car,rides:[car],home:null,homes:[]}});
 until(sim,()=>{assert.notEqual(r.placeId,home.id);return r.inside==='community-home'});
});
test('a companion with multiple addresses can use a smaller apartment and loses access on sale',()=>{
 const {sim,r,world,home}=start();
 const second=world.places.find(p=>p.id==='willow-3');
 const places={vehicle:car,rides:[car],home:second,homes:[home,second]};
 sim.setOwnership({avery:places});sim.visit(r,home,car);
 until(sim,()=>r.inside===home.id);
 sim.dayMode='night';sim.setOwnership({avery:places});sim.step(.2);
 assert.equal(r.inside,home.id);
 sim.setOwnership({avery:{...places,homes:[second]}});
 until(sim,()=>r.doorPhase==='exit',2);
});
test('through traffic leaves room for the open door and resumes after boarding',()=>{
 const w=buildWorld('hcmc'),sim=new CitySimulation(w,Array.from({length:7},(_,i)=>({...person,id:'r'+i})));
 const r=sim.active[6];
 sim.visit(r,w.places.find(p=>p.id==='willow-1'),car);r.wait=1.1;
 const parked=r.parkedVehicle;
 const traffic=sim.traffic[10];
 until(sim,()=>r.transfer?.board&&r.transfer.time>.9);
 assert(Math.hypot(traffic.x-parked.x,traffic.y-parked.y)>1.9);
 assert.equal(traffic.rate,0);
 until(sim,()=>r.traveling);until(sim,()=>traffic.rate>.5,9);
});
