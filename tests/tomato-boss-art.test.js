const {test}=require("node:test");
const assert=require("node:assert/strict");
const sharp=require("sharp");
const art=require("../public/tomato/boss-art");
const orders=["UL LR UR LL","LR LL UL UR","LL UR LR UL","UR LL UL LR","LR UL LL UR"];
for(let i=0;i<5;i++)test("Boss "+i+" has four correctly aligned detachable parts and five damage states",async()=>{
  const file=require.resolve("../public/tomato/fleet/boss"+i+".webp");
  const meta=await sharp(file).metadata();
  const image={naturalWidth:meta.width,naturalHeight:meta.height};
  assert.ok(art.valid(image)&&meta.hasAlpha);
  const ctx={drawImage(){},save(){},restore(){},translate(){},rotate(){},scale(){}};
  const canvas=(width,height)=>({width,height,getContext:()=>ctx});
  const fleet=art.prepare(image,canvas,()=>new Float32Array(128),i);
  assert.equal(fleet.states.length,5);
  assert.equal(fleet.pieces.map(p=>(p.upper?"U":"L")+(p.side>0?"R":"L")).join(" "),orders[i]);
  for(let j=0;j<4;j++){
    const p=fleet.pieces[j],n=j+2;
    const a=await sharp(file).extract({left:n%3*420,top:Math.floor(n/3)*322,width:420,height:322}).extractChannel(3).raw().toBuffer();
    let opaque=0;
    for(let k=0;k<a.length;k++)if(a[k]>12){
      opaque++;
      assert.ok(Math.abs(k%420-210-p.x*420)<=p.chip.width/2+1);
      assert.ok(Math.abs(Math.floor(k/420)-161-p.y*420)<=p.chip.height/2+1);
    }
    assert.ok(opaque>500);
  }
});
test("Titan's armour is invisible until the crystal wakes, then locks into place",()=>{
  for(let j=0;j<4;j++){
    assert.equal(art.assembly(8,j),0);assert.equal(art.assembly(13,j),1);
  }
  assert.ok(art.assembly(10,0)>art.assembly(10,1));
  assert.equal(art.chooseFace(200,100,{at:120}),art.faces.wince);
  assert.equal(art.chooseFace(500,40,{at:200,break:true}),art.faces.shock);
  assert.equal(art.chooseFace(1000,39),art.faces.rage);
  assert.equal(art.chooseFace(1000,10),art.faces.panic);
  assert.equal(art.chooseFace(3701,100),art.faces.blink);
});
