const test = require('node:test');
const assert = require('node:assert/strict');
for (const theme of ['ants','bees']) {
 test('Silent Ecosystem discoveries for '+theme, async()=>{
  const {expedition}=await import('../public/silent-discoveries.mjs');
  const routes=new Set(),eggs=new Set(),seasons=new Set();
  for(const f of [.01,.2,.42,.65,.9]){
   const trip=expedition(theme,()=>f);
   routes.add(trip.route);
   assert.equal(trip.next(8000,false,false),null);
   assert.equal(trip.next(8100,true,true),null);
   const events=[];
   for(let ms=8200;ms<=600000;ms+=100){
    const e=trip.next(ms,true,false);
    if(!e)continue;
    const last=events.at(-1);
    if(last)assert.ok(e.start>=last.start+last.duration);
    events.push(e);
    if(e.id==='egg')eggs.add(e.variant);
    if(e.id==='season')seasons.add(e.variant);
   }
   assert.equal(events[1].title.startsWith('Rare'),f<.05);
   const legendary=events.filter(e=>e.title.startsWith('Legend'));
   assert.equal(legendary.length,1);
   assert.ok(legendary[0].start>=188000);
  }
  assert.equal(routes.size,3);assert.equal(eggs.size,3);assert.equal(seasons.size,4);
 });
 test('Noise resets the '+theme+' legendary streak',async()=>{
  const {expedition}=await import('../public/silent-discoveries.mjs');
  const trip=expedition(theme);
  for(let ms=0;ms<=720000;ms+=100)
   assert.ok(!trip.next(ms,ms%120000!==0,false)?.title.startsWith('Legend'));
 });
}
