import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PAINTS,VEHICLE_TIERS} from './catalog.mjs';
import {frameFor} from './fleet.mjs';
import {buildWorld,CitySimulation,WORLD_LIST} from './world-model.mjs';
import {terminal} from './trips.mjs';
import {balance,createDemo,buyCityAsset,cityInventory,loadDemo,preferredAssets,repaint,sellAsset,saleValue,teacherAward,assetPrice} from './economy.mjs';

const premium=VEHICLE_TIERS.filter(a=>a.domain);
const person={id:'avery',name:'Test companion',speciesId:'03-orbit',isLearner:true};
function funded(){
 let s=createDemo();
 for(let n=0;n<160;n++)s=teacherAward(s,{key:'task-'+n,scope:'individual',target:'avery',amount:50,reason:'Excellent teamwork'}).state;
 return s;
}
test('all eight paints have front and back views and both reflections, with valid packed artwork',()=>{
 const get=f=>readFileSync(new URL(f,import.meta.url)),pack=get('art3.bin'),manifest=JSON.parse(get('art.json'));
 assert.equal(Object.keys(PAINTS).length,8);
 const seen=new Set();
 for(const a of [...VEHICLE_TIERS,{tier:'ferry'},{tier:'launch'}])for(const paint of Object.keys(PAINTS)){
  const v={...a,paint},front=frameFor(v,1,0),back=frameFor(v,-1,0);
  assert.notDeepEqual(front.rect,back.rect);
  assert(!front.flip&&frameFor(v,0,1).flip&&frameFor(v,0,-1).flip);
  assert.deepEqual(back.rect,frameFor(v,0,-1).rect);
  const [part,start,len]=manifest['city-art/'+front.sheet+'.webp'];
  assert.equal(part,3);assert(start+len<=pack.length);assert.equal(pack.toString('ascii',start+8,start+12),'WEBP');
  assert.equal(pack.readUInt32LE(start+4)+8,len);seen.add(start);
 }
 assert.equal(seen.size,17);
});
test('each owner keeps their own finish across reloads, sales and subsequent purchases',()=>{
 let s=funded();
 assert(!repaint(s,'avery','city-bike','jade').ok);
 for(const a of VEHICLE_TIERS)s=buyCityAsset(s,'avery',a.id,'rose').state;
 const coins=balance(s,'avery');
 assert(!repaint(s,'avery','city-bike','../').ok);
 assert(!repaint(s,'sam','city-bike','gold').ok);
 s=repaint(s,'avery','city-bike','violet').state;
 assert.equal(balance(s,'avery'),coins);
 s=loadDemo({getItem:()=>JSON.stringify(s)});
 const inv=cityInventory(s,'avery');
 for(const a of inv)assert.equal(a.paint,a.tier==='bicycle'?'violet':'rose');
 s=sellAsset(s,'avery','city-bike').state;
 assert(!repaint(s,'avery','city-bike','jade').ok);
 s=buyCityAsset(s,'avery','city-bike').state;
 assert.equal(cityInventory(s,'avery').find(a=>a.tier==='bicycle').paint,'jade');
 delete s.paints;
 assert.equal(preferredAssets(s,'avery','london').vehicle.paint,'ocean');
});
test('premium travel respects wallet, teacher pricing, repeated purchase and resale rules and keeps the normal commute',()=>{
 let s=funded();
 assert.deepEqual(premium.map(a=>a.cost),[1250,2000,3000]);
 for(const a of premium){
  assert(!buyCityAsset(createDemo(),'avery',a.id).ok);
  const before=balance(s,'avery');
  assert.equal(assetPrice({...s,settings:{pace:150}},a),Math.round(a.cost*1.5));
  s=buyCityAsset(s,'avery',a.id,'gold').state;
  assert.equal(balance(s,'avery'),before-a.cost);
  assert.equal(preferredAssets(s,'avery','nyc').vehicle,null);
  assert(!buyCityAsset(s,'avery',a.id).ok);
  assert.equal(saleValue(s,'avery',a.id),a.cost*.6);
  assert(!sellAsset(s,'avery',a.id,{reviewed:true}).ok);
 }
 s=buyCityAsset(s,'avery','city-car','coral').state;
 const assets=preferredAssets(s,'avery','nyc');
 assert.equal(assets.vehicle.tier,'car');assert.equal(assets.craft.length,3);
});
for(const {id} of WORLD_LIST)test(id+' routes stay in the correct lane, fly, land and return to the pavement',()=>{
 const w=buildWorld(id),sim=new CitySimulation(w,[person]),r=sim.active[0];
 for(const a of premium){
  sim.setOwnership({});
  assert(!sim.launch(r,a));
  sim.setOwnership({avery:{craft:[a]}});
  if(a.domain==='water'&&!w.river){assert.equal(terminal(w,a),null);assert(!sim.launch(r,a));continue}
  assert(sim.launch(r,a));let height=0;
  const gate=r.voyage.gate;
  assert(gate.node);assert(w.walkX.includes(gate.point.x));assert(w.walkY.includes(gate.point.y));
  sim.paused=true;sim.step(.2);assert.equal(r.voyage.time,0);sim.paused=false;
  for(let i=0;i<350&&r.voyage;i++){
   assert(Number.isFinite(r.x+r.y+r.z+r.dx+r.dy));assert.equal(r.tripVehicle,null);
   if(a.domain==='water'){
    assert.equal(r.z,0);
    if(w.river==='east')assert(r.x>=55&&r.x<57&&r.y>25.5&&r.y<45);
    else assert(r.y>=49&&r.y<51);
   }else height=Math.max(height,r.z);
   sim.step(.1);
  }
  if(a.domain==='air')assert(height>=8);
  assert.equal(r.voyage,null);assert.equal(r.z,0);assert.equal(r.x,gate.point.x);assert.equal(r.y,gate.point.y);
  assert(sim.launch(r,a));sim.step(.25);
  sim.setOwnership({avery:{craft:[{...a,paint:'ocean'}]}});assert.equal(r.voyage.asset.paint,'ocean');
  sim.setOwnership({avery:{craft:[]}});assert.equal(r.voyage,null);
 }
});
test('owners can walk to their terminal, travel on a routine day and return to normal city life',()=>{
 for(const a of premium){
  const w=buildWorld('london'),sim=new CitySimulation(w,[person]),r=sim.active[0];
  sim.setOwnership({avery:{craft:[a]}});sim.clock=600;
  r.next=1;sim.nextDestination(r);assert.equal(r.target.launch.id,a.id);
  let boarded=false,returned=false;
  for(let i=0;i<1800;i++){
   sim.step(.1);
   if(r.voyage)boarded=true;
   else if(boarded&&r.target&&!r.target.launch){returned=true;break}
  }
  assert(boarded&&returned,a.name);
 }
});
