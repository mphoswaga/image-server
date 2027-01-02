const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=file=>fs.readFileSync(require('node:path').join(__dirname,'../public',file),'utf8');

test('Audio rendering clock maintains live sampling without browser timer callbacks',async()=>{
 const {Round}=await import('../public/class-cup-round.mjs');
 const {roundHabitat}=await import('../public/habitat-time.mjs');
 const {colonyRank}=await import('../public/class-cup-ecosystem.mjs');
 const {visibleRank}=await import('../public/class-cup-hive.mjs');
 const round=new Round(0,25);
 round.sample(0,4);
 let pulse;
 const bus={currentFrame:0,currentTime:0,sampleRate:48000,
  AudioWorkletProcessor:class{constructor(){this.port={postMessage(stamp){
   assert.equal(typeof stamp,'number');
   round.sample(stamp*1000,stamp<17?4:75);
  }};}},
  registerProcessor(name,Processor){assert.equal(name,'habitat-pulse');pulse=new Processor();}
 };
 vm.runInNewContext(source('habitat-pulse.js'),bus);
 for(;bus.currentFrame<48000*20;bus.currentFrame+=128){
  bus.currentTime=bus.currentFrame/bus.sampleRate;
  const output=new Float32Array(128);
  pulse.process([],[[output]]);
  assert.ok(output.every(n=>n===0));
 }
 assert.ok(round.earned>=17000&&round.earned<18000);
 assert.equal(round.state,'out');
 const g=roundHabitat(round.earned,round.length);
 assert.equal(colonyRank(g.work,g.helpers),2);
 assert.equal(visibleRank(g.work,g.helpers),2);
});
test('No credit for stalled, muted or disconnected mic intervals',async()=>{
 const {Round}=await import('../public/class-cup-round.mjs');
 const r=new Round(0,25);
 for(const t of [0,80,160,2000])r.sample(t,4);
 assert.equal(r.earned,160);
 r.sample(2080,null);r.sample(2160,null);r.sample(2240,4);
 assert.equal(r.earned,160);
 r.sample(2320,4);
 assert.equal(r.earned,240);
});
test('Unranked practice respects the pause button across slow timer ticks',async()=>{
 const {Round}=await import('../public/class-cup-round.mjs');
 const r=new Round(0,25,true);
 r.sample(0,0);r.sample(1000,0);r.sample(2000,1000);
 r.sample(9000,0);r.sample(12000,0);
 assert.equal(r.earned,5000);
});
