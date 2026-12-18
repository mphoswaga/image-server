const {test} = require("node:test");
const assert = require("node:assert/strict");
const face = require("../public/tomato/faces");
const Effects = require("../public/tomato/impacts");

for (let stage=1;stage<=5;stage++) test("2D boss "+stage+" anticipates, attacks and recovers with three sprite draws",()=>{
  const layers={sides:{width:360,height:276},core:{}};
  const pose=cycle=>{
    const ops=[];
    let depth=0, images=0;
    const c=new Proxy({}, {get:(_,key)=>(...args)=>{
      if(key==="save")depth++;
      if(key==="restore")depth--;
      if(key==="drawImage")images++;
      assert.ok(depth>=0);
      for(const arg of args)if(typeof arg==="number")assert.ok(Number.isFinite(arg));
      ops.push([key,...args]);
    }});
    face.perform(c,{layers},stage,3100,70,null,.2,0,cycle);
    assert.equal(depth,0);
    assert.equal(images,3);
    return ops;
  };
  const idle=pose(0), brace=pose(2920), attack=pose(3200);
  assert.notDeepEqual(brace,idle);
  assert.notDeepEqual(attack,brace);
  assert.deepEqual(pose(4500),idle);
});

test("damage changes reuse two buffers and select the right broken hull",()=>{
  const original=global.Path2D;
  global.Path2D=class {};
  try {
    let buffers=0;
    const ctx=new Proxy({}, {get:()=>()=>{}});
    const canvas=()=>{buffers++;return {getContext:()=>ctx};};
    const states=Array.from({length:5},()=>({sprite:{width:360,height:276}}));
    states[0].layers=face.split(states[0],1,canvas);
    const fx=Object.create(Effects.prototype);
    fx.fleet=[{states,posed:states[0]}];
    for(const i of [1,2,3,4,0]){
      assert.equal(fx.pose(1,i),states[i]);
      assert.equal(states.filter(s=>s.layers).length,1);
    }
    assert.equal(buffers,2);
  } finally {
    if(original)global.Path2D=original;
    else delete global.Path2D;
  }
});
