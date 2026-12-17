const {test}=require("node:test");
const assert=require("node:assert/strict");
const path=require("node:path");
const sharp=require("sharp");
const art=require("../public/tomato/crusher-art");

test("Blender atlas has 30 independently rendered frames and transparent artwork",async()=>{
  const file=path.join(__dirname,"../public/tomato/fleet/crusher.webp");
  const meta=await sharp(file).metadata();
  assert.equal(meta.width,2160);
  assert.equal(meta.height,1380);
  assert.ok(meta.hasAlpha);
  assert.ok(art.valid({naturalWidth:meta.width,naturalHeight:meta.height}));
  assert.ok(!art.valid({naturalWidth:600,naturalHeight:460}));
});
test("Titan assembles over the Mars scene and reacts to damage",()=>{
  assert.equal(art.entranceIndex(1),18);
  assert.equal(art.entranceIndex(20),29);
  assert.ok(art.entranceIndex(11)>18);
  assert.equal(art.chooseFace(200,100,{at:120}),art.faces.wince);
  assert.equal(art.chooseFace(500,40,{at:200,break:true}),art.faces.shock);
  assert.equal(art.chooseFace(1000,39),art.faces.rage);
  assert.equal(art.chooseFace(1000,10),art.faces.panic);
  assert.equal(art.chooseFace(3701,100),art.faces.blink);
});
test("The five hulls and four detached plates use the existing damage order",()=>{
  const calls=[];
  const canvas=(width,height)=>({width,height,getContext:()=>({drawImage:(...a)=>calls.push(a)})});
  const image={naturalWidth:2160,naturalHeight:1380};
  const fleet=art.prepare(image,canvas,()=>new Float32Array(128));
  assert.equal(fleet.states.length,5);
  assert.deepEqual(fleet.pieces.map(p=>[p.side,p.upper]),[[1,false],[-1,false],[-1,true],[1,true]]);
  assert.ok(fleet.states.every(s=>s.crusher===image));
  assert.equal(calls.length,9);
  assert.ok(fleet.pieces.every(p=>p.widthRatio<.3 && p.heightRatio<.3));
});
