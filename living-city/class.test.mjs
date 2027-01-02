import assert from 'node:assert/strict';
import test from 'node:test';
import {buildWorld,CitySimulation,WORLD_LIST,residentSet} from './world-model.mjs';
import {readFileSync,mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import register from './routes.cjs';
const species=JSON.parse(readFileSync(new URL('./species.json',import.meta.url)));
const students=species.slice(0,5).map((s,i)=>({id:'test'+i,name:'Private '+i,alias:s.name,species:s.id}));
for(const {id} of WORLD_LIST)test(id+' mixed arrivals, parking and privacy',()=>{
 const residents=residentSet(species,students);
 assert.equal(residents.length,5);
 assert(!JSON.stringify(residents).includes('Private'));
 const sim=new CitySimulation(buildWorld(id),residents),rides=['car','bicycle','scooter'];
 sim.setOwnership(Object.fromEntries(rides.map((tier,i)=>['test'+i,{vehicle:{tier}}])));
 sim.startRound({duration:22,present:5,practice:true});sim.round.classEntry=true;
 const arrivals=new Map(),parked=new Set();
 for(let i=0;i<1300;i++){
  sim.step(.05);
  if(sim.lastArrival)arrivals.set(sim.lastArrival.id,sim.lastArrival.transport);
  for(const r of sim.active)if(r.parkedVehicle)parked.add(r.id);
 }
 assert.equal(arrivals.size,5);
 for(const [i,s] of students.entries()){
  assert.equal(arrivals.get(s.id),rides[i]||'bus');
  if(i<3)assert(parked.has(s.id));
 }
});
test('teacher scope, stable allocation beyond 30, conflict protection, reordering and class save',()=>{
 const dir=mkdtempSync(tmpdir()+'/lesson-test-');
 try{
 const routes={},list=Array.from({length:34},(_,i)=>({id:String(i),name:'Student '+i,pin:'secret'}));
 const app={get:(url,...handlers)=>routes['GET '+url]=handlers,put:(url,...handlers)=>routes['PUT '+url]=handlers};
 register(app,{requireAuth:(_,__,next)=>next(),roster:{getRoster:(teacher,id)=>teacher==='A'&&id==='1'?{name:'Class',id,students:list}:null},DATA_DIR:dir,writeJsonAtomic:(f,v)=>writeFileSync(f,JSON.stringify(v))});
 function run(role='teacher',userId='A',body,version){
  const req={user:{role},userId,params:{id:'1'},body,get:()=>version,is:()=>true};
  const handlers=routes[(body?'PUT':'GET')+' /api/games/living-city/classes/:id'];
  const next=()=>handlers[i++](req,{sendStatus:n=>result=n,set(){},json:x=>result=x},next);
  let i=0,result;next();return result;
 }
 assert.equal(run('student'),403);assert.equal(run('teacher','B'),404);
 const first=run();assert(!JSON.stringify(first).includes('secret'));assert.equal(new Set(first.students.map(s=>s.alias)).size,34);
 const selected=first.students[0].id;
 const state={version:1,selected,lesson:{participants:[selected]},outfits:{},ledger:[{delta:-15,kind:'purchase',key:'purchase',item:'sun-visor',recipients:[selected]}]};
 assert(run('teacher','A',state,first.version).version);
 assert.equal(run('teacher','A',state,first.version),409);
 list.reverse();list.pop();list.push({id:'new',name:'Fresh'});
 const next=run();assert.equal(next.students[0].alias,first.students.at(-1).alias);
 assert.notEqual(next.students.at(-1).alias,first.students[0].alias);assert.deepEqual(next.state,state);
 }finally{rmSync(dir,{recursive:true,force:true})}
});

test('demo opens empty, starts with a bus and admits one companion at a time using owned rides',async()=>{
 const {LEARNERS,loadDemo,preferredAssets,owns,persistDemo,createDemo}=await import('./economy.mjs');
 const storage={getItem(){return this.raw},setItem(k,v){this.raw=v}};
 globalThis.cityDemo=true;
 try{
  const state=loadDemo(storage);
  const sim=new CitySimulation(buildWorld('hcmc'),residentSet(species,LEARNERS));
  sim.setOwnership(Object.fromEntries(LEARNERS.map(p=>[p.id,preferredAssets(state,p.id,'hcmc')])));
  sim.startRound({duration:132,present:30,practice:true});sim.round.classEntry=true;sim.arrangeDemo();
  assert.equal(sim.active.length,0);sim.step(.1);assert(sim.busView);
  const seen=[];
  for(let i=0;i<1400&&!sim.round.completed;i++){
   sim.step(.1);if(sim.active.length===seen.length)continue;
   assert.equal(sim.active.length,seen.length+1);
   const {id,transport}=sim.lastArrival;seen.push(transport);
   assert.equal(transport,sim.ownership[id].vehicle?.tier||'bus');
   for(const item of Object.values(state.outfits[id]))assert(owns(state,id,item));
  }
  assert.equal(new Set(sim.active.map(a=>a.id)).size,30);
  assert.deepEqual(seen.slice(0,7),['bus','bus','bicycle','bus','scooter','bus','car']);
  const blank=createDemo();persistDemo(storage,blank);assert.deepEqual(loadDemo(storage),blank);
  globalThis.cityRoom={};assert.equal(loadDemo({getItem:()=>null}).ledger.length,0);
 }finally{delete globalThis.cityDemo;delete globalThis.cityRoom}
});

test('skip arrivals retains the chosen attendance without shrinking the class',()=>{
 const sim=new CitySimulation(buildWorld('london'),residentSet(species,students));
 sim.startRound({duration:20,present:2,practice:true,participants:['test2','test4']});
 sim.round.classEntry=true;sim.arrangeDemo();sim.step(.1);sim.explore();
 assert.deepEqual(sim.active.map(r=>r.id).sort(),['test2','test4']);
 assert.equal(sim.residents.length,5);assert.equal(sim.round,null);
});
