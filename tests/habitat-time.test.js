const {test}=require('node:test');
const assert=require('node:assert/strict');
for(const minutes of [2,5,10,15,20,30]){
 test('Both habitats follow the '+minutes+' minute timer',async()=>{
  const {roundHabitat,untilArrival,quietAt}=await import('../public/habitat-time.mjs');
  const {colonyRank,colonyRestoration}=await import('../public/class-cup-ecosystem.mjs');
  const {visibleRank,restoration}=await import('../public/class-cup-hive.mjs');
  const {expedition}=await import('../public/silent-discoveries.mjs');
  const length=minutes*60000;
  for(const [theme,rank,intro] of [['ants',colonyRank,colonyRestoration],['bees',visibleRank,restoration]]){
   const trip=expedition(theme,()=>.3,length);
   let previous=0;
   for(const stage of [10000,15000,20000,25000,30000,35000,40000,45000,50000]){
    if(theme==='bees'&&stage===45000)continue;
    const at=Math.round(quietAt(stage,length));
    const before=roundHabitat(at-1,length),after=roundHabitat(at,length);
    assert.ok(rank(before.work,before.helpers)<rank(after.work,after.helpers),theme+' '+stage+' '+after.work);
    for(let earned=previous;earned<at;earned+=317){
     const {work}=roundHabitat(earned,length);
     assert.equal(untilArrival(work,intro(work).remaining,earned,length),Math.ceil((at-earned)/1000));
    }
    previous=at;
   }
   assert.equal(roundHabitat(length*.125,length).work,15000);
   assert.equal(roundHabitat(length*.65,length).work,50000);
   assert.ok(trip.next(length*.05,true,false));
   assert.equal(trip.next(length*.12,true,false),null);
  }
 });
}
