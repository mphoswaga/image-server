const {test}=require('node:test');
const assert=require('node:assert/strict');
const mod=import('../public/class-cup-nature.mjs');
test('first life cycles precede the live adult, fish first and bees/ants last',async()=>{
 const {natureEvents,natureDiscoveries}=await mod;
 assert.deepEqual(natureDiscoveries('bees',40000).map(e=>e.id),['fish','fish2','frog','dragonfly','butterfly','flowers']);
 assert.deepEqual(natureDiscoveries('ants',45000).map(e=>e.id),['worm','woodlouse','millipede','beetle','glowworm','mole','fungus']);
 assert.equal(natureDiscoveries('bees',50000).at(-1).id,'bee-founding');
 assert.equal(natureDiscoveries('ants',50000).at(-1).id,'ant-founding');
 for(const theme of ['ants','bees']){
  for(const e of natureEvents(theme).filter(e=>e.kind==='cycle')){
   assert.ok(e.first);assert.ok(e.lifeDuration>3000);assert.ok(e.duration-e.lifeDuration>=1800);
   assert.ok(e.revealText);assert.ok(e.actor);
  }
  assert.ok(natureEvents(theme).some(e=>e.kind==='focus'));
 }
 assert.ok(natureEvents('bees').find(e=>e.id==='dragonfly').labels.every(s=>!s.toLowerCase().includes('pupa')));
 assert.ok(natureEvents('bees').find(e=>e.id==='frog').labels.includes('Hind legs'));
});
test('first arrivals are never skipped, even if the celebration queue has a backlog',async()=>{
 const {createEventScheduler}=await mod;
 const sch=createEventScheduler('ants',0);
 const update=(quiet,rank,now,extras={})=>sch.update({quiet,rank,now,...extras});
 assert.equal(update(14999,1,14999),null);
 const first=update(15000,2,15000);assert.equal(first.id,'worm');assert.equal(first.kind,'cycle');
 assert.equal(update(50000,10,15001,{active:true}),null);
 sch.ended(22000);
 assert.equal(update(50000,10,22100,{healthy:false}),null);
 assert.equal(update(50000,1,22100),null);
 const woodlouse=update(50000,10,22100);assert.equal(woodlouse.id,'woodlouse');
 sch.retry(woodlouse);sch.ended(22100);
 assert.equal(update(50000,10,22200).id,'woodlouse');
 sch.ended(28000);
 assert.equal(update(50000,10,28100).id,'millipede');
 sch.ended(34000);
 assert.equal(update(90000,10,35000,{mode:'fixed'}),null);
 assert.equal(update(90000,10,42000,{mode:'full'}),null);
});
test('saved discoveries do not trigger automatically when opening a new round',async()=>{
 const {createEventScheduler}=await mod;
 const s=createEventScheduler('bees',210000);
 assert.equal(s.update({quiet:212000,rank:13,now:1000}),null);
 assert.equal(s.update({quiet:270000,rank:13,now:59000}).id,'bee-expansion');
});
test('frog hops translate on land and settle on a bank, and path distance follows tunnel turns',async()=>{
 const {frogPose,pathPoint}=await mod;
 const rest=frogPose(0),crouch=frogPose(.96),mid=frogPose(1.76),land=frogPose(2.7);
 assert.equal(rest[0],crouch[0]);assert.equal(rest[3].frame,3);
 assert.ok(mid[0]>rest[0]&&mid[0]<land[0]);assert.ok(mid[1]<mid[3].base);
 assert.ok(land[0]>=489);assert.equal(land[3].air,Math.sin(Math.PI));assert.equal(land[3].frame,3);
 // At half of an L-shaped path, the worker is on the long horizontal section,
 // not outside the tunnel or half-way through the short segment.
 assert.deepEqual(pathPoint([[0,0],[100,0],[100,20]],.5),[60,0,0]);
});
test('ant cutaway lighting lifts dark chitin and preserves transparent space',async()=>{
 const {enhanceAntPixels}=await mod;
 const w=9,h=9,source=new Uint8ClampedArray(w*h*4);
 const index=(x,y)=>(y*w+x)*4;
 source.set([48,38,28,255],index(4,4));
 source.set([205,190,175,255],index(4,5));
 const before=source.slice(),result=enhanceAntPixels(source,w,h);
 assert.deepEqual(source,before);
 assert.equal(result[index(4,4)+3],255);
 assert.ok(result[index(4,4)]>=95);
 assert.ok(result[index(4,4)]>result[index(4,4)+1]);
 assert.ok(result[index(4,5)]>result[index(4,4)]);
 assert.ok(result[index(3,4)+3]>0&&result[index(3,4)+3]<170);
 assert.equal(result[index(0,0)+3],0);
});
