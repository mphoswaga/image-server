const test=require('node:test');
const assert=require('node:assert/strict');
test('Residents travel to distinct feeding and resting places without crossing the pond or nest',async()=>{
 const {habitatPose}=await import('../public/class-cup-nature.mjs');
 for(const id of ['worm','mole','woodlouse','millipede','beetle','glowworm']){
  let prior,opened=0,travel=0;
  const rests=new Set();
  for(let i=0;i<3600;i++){
   const [x,y,dir,a]=habitatPose(id,i/20);
   assert.ok(Number.isFinite(a.angle)&&Math.abs(dir)===1);
   assert.ok(x>=0&&x<=960&&y>=0&&y<=540);
   if(id==='worm')assert.ok(x<220&&y>=299);
   else if(id==='mole')assert.ok(x>=670&&y>350);
   else assert.ok(y<=256&&(x<45||x>=170||y<231));
   if(prior){
    const step=Math.hypot(x-prior[0],y-prior[1]);
    assert.ok(step<3,id+' jumped '+step);travel+=step;
   }
   if(a.rest)rests.add(Math.round(a.f*100));
   assert.ok(a.opened>=opened&&a.f<=a.opened);opened=a.opened;
   prior=[x,y];
  }
  assert.ok(rests.size>=4&&travel>500&&opened===1,id);
 }
});
