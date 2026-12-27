const {test}=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path');
const mod=import('../public/class-cup-nature.mjs');
test('nature milestones begin with fish and earthworm and flowers precede bees',async()=>{
 const {natureEvents,natureDiscoveries}=await mod;
 assert.deepEqual(natureDiscoveries('bees',40000).map(e=>e.id),['fish','fish2','frog','dragonfly','butterfly','flowers']);
 assert.deepEqual(natureDiscoveries('ants',45000).map(e=>e.id),['worm','woodlouse','millipede','beetle','glowworm','mole','fungus']);
 assert.equal(natureDiscoveries('bees',50000).at(-1).id,'bee-founding');
 assert.equal(natureDiscoveries('ants',50000).at(-1).id,'ant-founding');
 assert.ok(natureEvents('bees').find(e=>e.id==='dragonfly-cycle').labels.every(s=>!s.toLowerCase().includes('pupa')));
 assert.ok(natureEvents('bees').find(e=>e.id==='frog-cycle').labels.includes('Hind legs'));
});
test('cinematic scheduler prefers major cycles, respects cooldown, health and current rank',async()=>{
 const {createEventScheduler}=await mod;
 const sch=createEventScheduler('ants',0);
 const update=(quiet,rank,now,extras={})=>sch.update({quiet,rank,now,...extras});
 assert.equal(update(14999,1,14999),null);
 assert.equal(update(15000,2,15000).id,'worm');
 sch.ended(18200);
 assert.equal(update(20000,3,20000),null);
 assert.equal(update(25000,4,25000).id,'millipede');
 sch.ended(28200);
 assert.equal(update(50000,10,50000,{healthy:false}),null);
 assert.equal(update(50000,2,51000),null);
 assert.equal(update(50000,10,52000).id,'ant-founding');
 sch.ended(62000);
 assert.equal(update(50000,10,68000),null);
 assert.equal(update(90000,10,90000,{mode:'fixed'}),null);
 assert.equal(update(90000,10,95000,{mode:'full'}),null);
});
test('saved discoveries do not trigger automatically when opening a new round',async()=>{
 const {createEventScheduler}=await mod;
 const s=createEventScheduler('bees',210000);
 assert.equal(s.update({quiet:212000,rank:13,now:1000}),null);
 assert.equal(s.update({quiet:270000,rank:13,now:59000}).id,'bee-foraging');
});
