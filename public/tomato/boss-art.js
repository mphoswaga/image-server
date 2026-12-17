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
  const clamp=x=>Math.max(0,Math.min(1,x));
  const palette=[
    ["#ff52a5","#ffdf77",.22,2.9],
    ["#ff6128","#ffae42",.28,3.7],
    ["#25ffcf","#8affff",.12,4.1],
    ["#55baff","#ffd861",.31,2.6],
    ["#fc234d","#ff5373",.32,3.3],
  ];
  // Continuous channels allow the eyes, mouth and body to act independently.
  function pose(i,t,hp,hit,gaze=0,speech=0) {
    const s=t*.001, age=hit&&t>=hit.at?t-hit.at:Infinity;
    const panic=clamp((25-hp)/13), rage=clamp((65-hp)/30)*(1-panic);
    const beat=s*(2.7+i*.18+panic*2.4)+i*1.7;
    const breath=Math.sin(beat), side=hit?.side||0;
    const duration=(hit?.break?820:520)*[.91,1.09,.88,1,1.08][i];
    const fade=clamp(1-age/duration);
    const wince=hit?.blocked?0:clamp((170-age)/95);
    const shock=hit?.blocked?0:clamp((age-90)/110)*clamp((duration-age)/(duration-235))*(hit?.break?1:.67);
    const smug=hit?.blocked?fade:0;
    const blink=fade?0:clamp(1-Math.abs((s+i*.38)%palette[i][3]-.63)/.105);
    const scan=Math.tanh(3*Math.sin(s*1.95+i))*Math.cos(s*.62);
    const look=Math.max(-1,Math.min(1,(gaze*.82+scan*.38)*(1-fade)+side*fade));
    const sneer=Math.pow(Math.max(0,Math.sin(beat*.56)),3);
    const talk=clamp(speech);
    const jaw=clamp(.07+.06*breath+.26*sneer+.25*rage+.29*panic+.76*shock+.92*talk-.2*wince);
    const tilt=.052*Math.sin(beat*.66)+.045*look-side*.15*wince+.09*smug;
    return {s,breath,wince,shock,smug,blink,look,sneer,jaw,tilt,panic,rage,side,talk};
  }
  function oval(c,x,y,w,h,color) {
    c.beginPath();c.ellipse(x,y,w,h,0,0,Math.PI*2);c.fillStyle=color;c.fill();
  }
  function gradient(c,y,h,a,b) {
    const g=c.createLinearGradient(0,y,0,y+h);
    g.addColorStop(0,a);g.addColorStop(1,b);return g;
  }
  function face(c,i,p) {
    const {s,breath,wince,shock,smug,blink,look,sneer,jaw,tilt,panic,rage,side,talk}=p;
    const [light,trim,angle]=palette[i];
    if(i===4){
      // The oracle blinks independently of the two lower eyes.
      c.save();c.translate(300,133);
      oval(c,0,0,23,23,"#340921");
      c.scale(1,1-.93*Math.pow(Math.max(0,Math.cos(s*1.65)),45));
      oval(c,0,0,22,22,light);oval(c,look*9,1,8+shock*4,20,"#260b28");
      oval(c,look*9-2,-5,2.6,10,"#fff7ad");c.restore();
    }
    c.save();c.translate(300+look*6-side*wince*7,(i===4?232:222)+breath*3+wince*8-shock*5);
    c.rotate(tilt);
    const mask=c.createRadialGradient(-23,-46,4,0,-9,99);
    mask.addColorStop(0,"#47435c");mask.addColorStop(.54,"#191831");mask.addColorStop(1,"#080717");
    oval(c,0,0,98,75+7*jaw,mask);
    c.strokeStyle="#080616";c.lineWidth=4;c.stroke();
    for(const d of [-1,1]){
      const near=d*side>0;
      const shut=Math.max(blink,wince*(near?1:.63));
      const arch=smug*d*10+sneer*d*6;
      const h=(i===2?13:18)+shock*11+panic*5+breath*1.8-rage*3;
      const slant=angle+.13*rage-.44*shock-.52*panic+.075*Math.sin(s*3+i)+arch*.012;
      c.save();c.translate(d*43,-14+breath*1.6+arch*.32);
      c.scale(d,1);c.rotate(-slant);
      c.save();c.scale(1,Math.max(.055,1-shut));
      oval(c,0,0,37,h+3,"#040416");
      oval(c,0,0,35,h,gradient(c,-h,h*2,light,"#fffce4"));c.clip();
      const px=d*look*15-3,py=2+Math.sin(s*2.4)*4;
      oval(c,px,py,13-5*shock,h+2,light);
      oval(c,px,py,Math.max(3,8-shock*4+panic*2),h,"#110821");
      oval(c,px-3*d,py-6,3.4,4.2,"#ffffff");
      c.restore();
      c.translate(0,-h-3+shut*11-shock*6-arch*.5);
      c.beginPath();c.moveTo(-40,6);c.quadraticCurveTo(-5,-12,43,-7);
      c.lineTo(32,2);c.quadraticCurveTo(5,-1,-35,12);c.closePath();
      c.fillStyle=gradient(c,-9,20,trim,"#572342");c.fill();
      c.strokeStyle="#100c22";c.lineWidth=2.4;c.stroke();c.restore();
      if(i===0||i===4)for(let j=0;j<2;j++)oval(c,d*(72+j*11),13-j*8,4.5,4.5,light);
    }
    c.save();c.translate(look*4,30+breath*2+4*jaw);
    const w=53+9*sneer+7*smug-22*shock-13*talk-7*panic;
    const gap=5+jaw*[24,19,21,26,30][i],curve=[14,3,10,6,13][i]+8*sneer-20*panic-14*shock-11*wince;
    c.beginPath();c.moveTo(-w,-curve);
    c.quadraticCurveTo(0,curve*.38-gap,w,-curve-smug*11);
    c.quadraticCurveTo(0,curve+gap*1.85,-w,-curve);
    c.fillStyle="#090313";c.fill();c.strokeStyle=i===2?light:"#68253d";c.lineWidth=3;c.stroke();
    c.clip();oval(c,0,gap+9,w*.63,gap*.62,light);
    if(i!==2){
      const count=[8,7,0,6,10][i],step=w*2/count;
      for(let j=0;j<count;j++){
        const x=-w+step*(j+.5),a=x/w;
        const top=-curve*a*a+(1-a*a)*(.19*curve-gap*.5-curve*.5);
        const bottom=(1-a*a)*gap*.925-curve*a*a;
        const length=(j===1||j===count-2?18:10)+3*rage;
        c.fillStyle=i===1?"#ffcc78":"#fff1d7";
        for(const sign of [1,-1]){
          const y=sign===1?top:bottom;
          c.beginPath();c.moveTo(x-step*.47,y-sign*5);c.lineTo(x+step*.47,y-sign*5);
          if(i===1)c.lineTo(x+step*.38,y+sign*7);
          c.lineTo(x-(i===1?step*.38:2*a),y+sign*(i===1?7:length*(sign===1?1:.58)));
          c.closePath();c.fill();
        }
      }
    }
    c.restore();c.restore();
  }
  function assembly(seconds,j) {
    const u=Math.min(1,Math.max(0,(seconds-9.6-j*.48)/1.25));
    return u*u*(3-2*u);
  }
  function draw(c,rig,damage,t,hp,reaction,gaze,speech,film=false,moving=true) {
    const {index:i,image,pieces}=rig;
    const seconds=t/1000;
    const p0=moving?pose(i,t,hp,reaction,gaze,speech):null;
    if(moving){
      c.save();
      c.translate(300,230+p0.breath*4-8*p0.shock);
      c.rotate(p0.tilt*.55);
      // Accents layer onto the shared impact timing without moving hitboxes.
      if(i===0)c.translate(0,-12*p0.shock);
      if(i===1)c.rotate(-.09*p0.side*p0.wince);
      if(i===2)c.translate(13*Math.sin(seconds*26)*p0.shock,0);
      if(i===3)c.rotate(.085*Math.sin(seconds*21)*p0.shock);
      if(i===4)c.scale(1+.06*p0.shock,1+.06*p0.shock);
      const lift=.021*p0.breath+.054*p0.shock-.063*p0.wince+.025*p0.talk;
      c.scale(1-lift*.52,1+lift);c.translate(-300,-230);
    }
    if(i===1) tile(c,image,1);
    for(let j=damage;j<4;j++){
      const p=pieces[j], side=p.side;
      const u=film&&i===1?assembly(seconds,j):1;
      if(!u)continue;
      const phase=seconds*[12,3,4,6,2.4][i]+(p.upper?0:1.1)+side*.35;
      const wave=moving?Math.sin(phase):0;
      const x=p.edgeX*600,y=p.edgeY*600;
      const w=p.widthRatio*600,h=p.heightRatio*600;
      c.save();
      c.globalAlpha*=Math.min(1,u*3);
      c.translate(300+x+side*(1-u)*340,230+y+(p.upper?-1:1)*(1-u)*155);
      c.rotate(side*((1-u)*1.28+wave*[.21,.095,.17,.12,.13][i]+(moving?.23*p0.shock-.16*p0.wince:0)));
      if(i===0)c.scale(1-.33*Math.abs(wave),1);
      if(i===2)c.translate(side*wave*12,0);
      if(i===1&&!p.upper)c.translate(0,wave*14);
      if(i===4&&!p.upper)c.rotate(side*.15*wave);
      c.drawImage(p.chip,p.x*600-x-w/2,p.y*600-y-h/2,w,h);
      c.restore();
    }
    if(i!==1)tile(c,image,1);
    if(moving){face(c,i,p0);c.restore();}
    else tile(c,image,faces.neutral);
  }
  return {valid,tile,prepare,pose,face,assembly,draw,faces};
})();
if(typeof module==="object")module.exports=BossArt;
