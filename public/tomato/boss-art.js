// Blender layers: full portrait, core, four breakable parts, nine expressions.
// Crops are measured in the exported atlas. Order follows ImpactFX.patterns.
const BossArt = (() => {
  const W=420,H=322,COLS=3;
  const bounds = [[[4,33,143,130],[268,161,129,108],[273,33,143,130],[23,161,129,108]],[[288,173,103,104],[28,173,104,104],[37,53,107,105],[276,53,107,105]],[[21,149,123,114],[276,44,123,112],[276,149,123,114],[21,44,123,112]],[[276,37,130,119],[14,166,130,120],[14,37,130,120],[276,166,131,120]],[[273,166,118,136],[27,12,140,152],[29,166,118,136],[253,12,140,152]]];
  const faces = Object.freeze({neutral:6,blink:7,wince:8,shock:9,rage:10,
    panic:11,lookL:12,lookR:13,speak:14});
  function valid(image) {
    return image?.naturalWidth===W*COLS && image.naturalHeight===H*5;
  }
  function tile(c,image,n,x=0,y=0,w=600,h=460) {
    c.drawImage(image,n%COLS*W,Math.floor(n/COLS)*H,W,H,x,y,w,h);
  }
  function prepare(image,canvas,hull,index) {
    if(!valid(image)||!bounds[index]) throw new Error("Invalid boss artwork");
    const pieces=bounds[index].map(([x,y,w,h],j)=>{
      const chip=canvas(w,h), n=j+2;
      chip.getContext("2d").drawImage(image,n%COLS*W+x,Math.floor(n/COLS)*H+y,w,h,0,0,w,h);
      const side=x>W/2?1:-1, upper=y+h/2<H/2;
      return {chip,side,upper,x:(x+w/2-W/2)/W,y:(y+h/2-H/2)/W,
        edgeX:side*(index===1?.20:.178),edgeY:(upper?-1:1)*.095,
        widthRatio:w/W,heightRatio:h/W};
    });
    const rig={image,index,pieces};
    const states=Array.from({length:5},(_,damage)=>{
      const sprite=canvas(W,H),c=sprite.getContext("2d");
      draw(c,rig,damage,0,100,null,0,0,false,false);
      return {sprite,hull:hull(sprite),rig};
    });
    return {states,pieces,rig};
  }
  function chooseFace(t,hp,reaction,gaze=0,speech=0) {
    const age = reaction ? t-reaction.at : Infinity;
    if (age>=0 && age<150) return faces.wince;
    if (age>=0 && age<460 && reaction.break) return faces.shock;
    if (speech>.4 && Math.floor(t/110)%2 === 0) return faces.speak;
    if (hp<=18) return faces.panic;
    if (hp<=40) return faces.rage;
    if (t%3700<115) return faces.blink;
    if(gaze<-.45) return faces.lookL;
    if(gaze>.45) return faces.lookR;
    return faces.neutral;
  }

  function face(c,image,t,hp,reaction,gaze,speech) {
    tile(c,image,chooseFace(t,hp,reaction,gaze,speech));
  }
  function assembly(seconds,j) {
    const u=Math.min(1,Math.max(0,(seconds-9.6-j*.48)/1.25));
    return u*u*(3-2*u);
  }
  function draw(c,rig,damage,t,hp,reaction,gaze,speech,film=false,moving=true) {
    const {index:i,image,pieces}=rig;
    const seconds=t/1000;
    if(i===1) tile(c,image,1);
    for(let j=damage;j<4;j++){
      const p=pieces[j], side=p.side;
      const u=film&&i===1?assembly(seconds,j):1;
      if(!u)continue;
      const phase=seconds*[12,3,4,6,2.4][i]+(p.upper?0:1.1);
      const wave=moving?Math.sin(phase):0;
      const x=p.edgeX*600,y=p.edgeY*600;
      const w=p.widthRatio*600,h=p.heightRatio*600;
      c.save();
      c.globalAlpha*=Math.min(1,u*3);
      c.translate(300+x+side*(1-u)*340,230+y+(p.upper?-1:1)*(1-u)*155);
      c.rotate(side*((1-u)*1.28+wave*[.095,.04,.075,.035,.08][i]));
      if(i===0)c.scale(1-.18*Math.abs(wave),1);
      if(i===2)c.translate(side*wave*8,0);
      if(i===1&&!p.upper)c.translate(0,wave*7);
      if(i===4&&!p.upper)c.rotate(side*.1*wave);
      c.drawImage(p.chip,p.x*600-x-w/2,p.y*600-y-h/2,w,h);
      c.restore();
    }
    if(i!==1)tile(c,image,1);
    if(moving)face(c,image,t,hp,reaction,gaze,speech);
    else tile(c,image,faces.neutral);
  }
  return {valid,tile,prepare,chooseFace,face,assembly,draw,faces};
})();
if(typeof module==="object")module.exports=BossArt;
