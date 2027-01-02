const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=file=>fs.readFileSync(require('node:path').join(__dirname,'../public',file),'utf8');

test('Delayed hidden tab receives measured levels in capture order for both games',async()=>{
 const {Round}=await import('../public/class-cup-round.mjs');
 const pace=await import('../public/habitat-time.mjs');
 const {colonyRestoration,colonyResponse}=await import('../public/class-cup-ecosystem.mjs');
 const {restoration,meadowResponse}=await import('../public/class-cup-hive.mjs');
 const src=source('class-cup.mjs'),part=(a,b)=>src.slice(src.indexOf(a),src.indexOf(b));
 for(const bees of [true,false]){
  const round=new Round(0,25,false,600000);
  round.meadow=bees?meadowResponse():colonyResponse();
  const context={currentTime:0,state:'running',audioWorklet:{addModule:async()=>{}}};
  const mic={context,stream:{active:true},track:{enabled:true,muted:false,readyState:'live'},analyser:{connect(){}}};
  let displayed,now=0,pulse;
  const env={...pace,bees,round,mic,colonyRestoration,restoration,frame:0,performance:{now:()=>now},
   clearTimeout(){},setTimeout(){},document:{hidden:true,querySelector:()=>({}),body:{dataset:{}}},
   AudioWorkletNode:class{port={};connect(){}},failure(){throw Error('tick failed')},
   $:()=>({style:{}}),seconds:String,caption:{},labels:{},visualShow(g){displayed=g.work;},expeditionView:null,dashboard(){}};
  vm.runInNewContext(part('function signalStatus','function release')+part('function tick(','function begin('),env);
  env.tick(4);await env.startPulse(mic);
  const queue=[];
  const bus={currentFrame:0,sampleRate:48000,
   AudioWorkletProcessor:class{constructor(){this.port={postMessage(data){queue.push(data)}}}},
   registerProcessor(name,Processor){assert.equal(name,'habitat-meter');pulse=new Processor();}
  };
  vm.runInNewContext(source('habitat-pulse.js'),bus);
  const output=new Float32Array(128),input=new Float32Array(128);
  function deliver(level,blocks){
   input.fill(level);
   for(let i=0;i<blocks*30;i++){
    pulse.process([[input]],[[output]]);
    bus.currentFrame+=128;
   }
   context.currentTime=bus.currentFrame/48000;
   now=context.currentTime*1000;
   for(const data of queue.splice(0))mic.pulse.port.onmessage({data});
  }
  // Timers never run. Deliver readings in two-second batches instead.
  for(let i=0;i<59;i++)deliver(.004,25);
  assert.equal(round.earned,118000);assert.ok(displayed<15000);
  deliver(.004,25);assert.equal(displayed,15000);
  deliver(.09,25);assert.equal(round.state,'out');
  const earned=round.earned;
  deliver(0,25);assert.equal(round.earned,earned);
  mic.track.muted=true;deliver(.004,25);assert.equal(round.earned,earned);
  assert.ok(output.every(n=>n===0));
 }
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

test('Ten-minute practice continues through app switches without audio',async()=>{
 const {Round}=await import('../public/class-cup-round.mjs');
 const {roundHabitat}=await import('../public/habitat-time.mjs');
 const r=new Round(0,25,true,600000);
 r.sample(0,0);
 r.sample(30000,null);
 assert.equal(r.state,'lit');
 assert.equal(r.earned,30000);
 assert.equal(r.remaining,570000);
 r.sample(120000,null);
 assert.equal(roundHabitat(r.earned,r.length).work,15000);
 r.sample(125000,1000);
 r.sample(165000,null);
 assert.equal(r.state,'out');
 r.sample(185000,0);
 r.sample(605000,null);
 assert.equal(r.remaining,0);
 assert.equal(r.earned,540000);
});
