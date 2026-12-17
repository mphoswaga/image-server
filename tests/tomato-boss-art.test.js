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
});
test("Faces react continuously through damage and speech",()=>{
  for(let i=0;i<5;i++){
    const hit={at:100,side:-1,break:true};
    assert.ok(art.pose(i,120,50,hit).wince>.9);
    assert.ok(art.pose(i,340,50,hit).shock>.9);
    assert.equal(art.pose(i,1000,50,hit).shock,0);
    assert.ok(art.pose(i,120,100,{...hit,blocked:true}).smug>.8);
    for(const hp of [100,35,10]){
      const a=art.pose(i,1200,hp,null,-1,0),b=art.pose(i,1200,hp,null,1,.8);
      assert.ok(a.look<b.look && a.jaw<b.jaw);
      assert.ok(Object.values(a).every(Number.isFinite));
    }
  }
});
