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
    const beat=s*[3.55,2.1,2.66,2.39,1.85][i]+i*1.7+panic*.46*Math.sin(s*6);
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
  function ramp(x,a,b) {
    const u=clamp((x-a)/(b-a));
    return u*u*(3-2*u);
  }
  const pulse=(x,a,b,c,d)=>ramp(x,a,b)*(1-ramp(x,c,d));
  // Story beats are in seconds. Combat follows the same clock as the hazard.
  function direction(i,s,film,attack) {
    let focus=0,release=0,worry=0,pride=0;
    if(film){
      if(i===0){
        worry=pulse(s,4.8,6.4,9.6,12.8);
        focus=pulse(s,10,12.1,13.4,14.1);
        release=pulse(s,13.4,13.78,14.2,15.4);
      }else if(i===1){
        focus=pulse(s,4.6,6,6.25,6.58);
        worry=pulse(s,6.4,6.6,11.4,13.2);
        release=pulse(s,12.1,12.55,13,14.2);
      }else if(i===2){
        worry=pulse(s,9,9.9,11,13.2);
        pride=pulse(s,12,14,16,17);
      }else if(i===3){
        worry=pulse(s,5.6,7.4,8.8,10.6);
        release=pulse(s,8.9,9.12,9.5,10.1)+pulse(s,12.5,13,13.5,14.1);
      }else{
        release=pulse(s,6,7.7,11.9,13.5);
        focus=pulse(s,13,14.2,15,16.5);
      }
      pride=Math.max(pride,pulse(s,15.4,17.2,18.1,19.4));
      release=Math.max(release,pulse(s,19.55,20.03,20.27,20.98));
    }else if(attack){
      const ms=attack.cycle;
      if(i===1||i===3||i===4){
        focus=pulse(ms,850,2650,2900,3100);
        release=ramp(ms,2940,3140)*(1-ramp(ms,attack.end-240,attack.end+240));
      }else if(i===2){
        release=attack.phantom?1:0;
        pride=attack.clone?.8:0;
      }else if(i===0){
        pride=attack.guard?.85:0;
        release=pulse(attack.volleyAge??Infinity,0,95,220,580);
      }
    }
    return {focus,release,worry,pride};
  }

  function act(i,p,film,attack) {
    const cue=direction(i,p.s,film,attack);
    const free=1-Math.max(p.wince,p.shock);
    const focus=cue.focus*free, release=cue.release*free, worry=cue.worry*free;
    const pride=cue.pride*free;
    const tick=p.s+[0,.47,1.3,1.82,2.3][i];
    const gesture=pulse(tick%5.6,.5,1.27,1.55,2.24)*free;
    const nod=Math.sin(tick*6.7)*gesture;
    p.sneer=clamp(p.sneer*.58+pride+.35*gesture);
    p.panic=Math.max(p.panic,worry);
    p.rage=clamp(p.rage+focus*.84);
    p.smug=Math.max(p.smug,pride);
    p.jaw=clamp(p.jaw*(1-.72*focus)+release*(.83+.12*Math.sin(tick*9))+.22*worry);
    p.tilt+=gesture*[.19,-.09,-.23,.12,-.07][i]+.065*nod-.11*focus;
    p.look=p.look*(1-.85*pride);
    p.focus=focus;p.release=release;p.gesture=gesture;p.nod=nod;
    p.lunge=release*(1-.28*Math.cos(tick*6))-.58*focus;
    return p;
  }

  // Each gesture has its own pivot, anticipation and follow-through.
  function articulate(c,i,p,side,upper) {
    const {s,gesture,focus,release,nod,shock,wince}=p;
    if(i===0){
      const stroke=Math.sin(s*17+(upper?0:1.7));
      c.rotate(side*((upper?-1:1)*(.32*gesture+.12*shock)+stroke*.12));
      c.scale(.86+.14*stroke,1+.07*stroke);
    }else if(i===1&&!upper){
      const guard=focus+.55*gesture*(side<0?1:.4);
      const punch=release*(side>0?1:.42);
      c.translate(-side*guard*18+side*punch*16,-guard*49-22*punch+nod*9);
      c.rotate(side*(guard*.36-punch*.32));
      c.scale(1+.27*punch,1+.27*punch);
    }else if(i===2){
      const ripple=Math.sin(s*3.8+side*1.2+(upper?0:1.3));
      c.translate(side*(12*gesture+10*ripple),ripple*14);
      c.rotate(side*(upper?-1:1)*(.27*gesture+.11*ripple+.25*release));
    }else if(i===3){
      c.rotate(side*(upper?-1:1)*(.31*release-.27*focus+.14*gesture));
      c.translate(side*(12*release-7*focus),-12*gesture);
    }else if(i===4){
      if(!upper){
        const grab=.5+.5*Math.sin(s*3.2+side*.83);
        c.rotate(side*(.36*focus-.28*release+.19*grab+.16*wince));
        c.translate(-side*18*grab,-18*gesture+10*release);
      }else c.rotate(side*(.14*focus-.16*release));
    }
  }

  function eyeShape(c,i,h) {
    c.beginPath();
    if(i===1)c.roundRect(-34,-h,68,2*h,Math.min(9,h));
    else if(i===2||i===4){
      c.moveTo(-36,2);
      c.quadraticCurveTo(-9,-h*1.65,37,-h*.65);
      c.quadraticCurveTo(15,h*1.9,-36,2);
    }else c.ellipse(0,0,34,h,0,0,Math.PI*2);
  }
  function signature(c,i,p,light) {
    c.save();
    c.lineCap="round";
    if(i===3 && p.focus+p.release>.01){
      c.globalAlpha*=clamp(p.focus+p.release);
      for(const d of [-1,1]){
        const u=Math.sin(p.s*31+d)*8;
        c.beginPath();c.moveTo(300+d*38,205);
        c.lineTo(300+d*77,190+u);c.lineTo(300+d*65,172);
        c.lineTo(300+d*96,146+u);c.lineTo(300+d*76,115);
        c.lineTo(300+d*91,77+u);
        c.lineWidth=9;c.strokeStyle="#388bfa88";c.stroke();
        c.lineWidth=2.8;c.strokeStyle="#dcffff";c.stroke();
      }
    }
    if(i===1){
      const heat=clamp(.12+p.focus*.65+p.release*.51+p.talk*.38);
      c.globalAlpha*=heat;
      oval(c,300,344,21+heat*10,21+heat*10,"#ff5b24");
      oval(c,300,344,12+heat*8,12+heat*8,"#fff3ac");
    }
    if(i===4&&p.release>.05){
      c.globalAlpha*=p.release;
      for(let n=0;n<9;n++){
        const u=(p.s*.97+n/9)%1,a=n*2.4+u*2.1;
        const r=22+u*115;
        oval(c,300+Math.cos(a)*r,264+Math.sin(a)*r*.57,1.5+2*u,1.5+2*u,light);
      }
    }
    c.restore();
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
    const {gesture,release,focus,nod}=p;
    if(i===4){
      // The oracle blinks independently of the two lower eyes.
      c.save();c.translate(300,133);
      oval(c,0,0,23,23,"#340921");
      c.scale(1,1-.93*Math.pow(Math.max(0,Math.cos(s*1.65)),45)*(1-release));
      oval(c,0,0,22,22,light);oval(c,look*9,1,8+shock*4+release*6,20,"#260b28");
      oval(c,look*9-2,-5,2.6,10,"#fff7ad");c.restore();
    }
    c.save();c.translate(300+look*6-side*wince*7,(i===4?232:222)+breath*3+wince*8-shock*5);
    c.rotate(tilt);
    c.scale(1-.055*Math.abs(look),1+.035*nod);
    c.translate(look*4,focus*6-release*4);
    const mask=c.createRadialGradient(-23,-46,4,0,-9,99);
    mask.addColorStop(0,"#47435c");mask.addColorStop(.54,"#191831");mask.addColorStop(1,"#080717");
    oval(c,0,0,98,75+7*jaw,mask);
    c.strokeStyle="#080616";c.lineWidth=4;c.stroke();
    for(const d of [-1,1]){
      const near=d*side>0;
      const wink=i===0&&d===-1?gesture*.98:i===2&&d===1?gesture*.72:0;
      const shut=Math.max(blink,wince*(near?1:.63),wink);
      const arch=smug*d*12+sneer*d*9+gesture*d*8+talk*4;
      const h=[20,16,16,19,21][i]+shock*10+panic*5+breath*1.7-rage*3-focus*4+release*3;
      const slant=angle+.13*rage-.44*shock-.52*panic+.075*Math.sin(s*3+i)+arch*.012;
      c.save();c.translate(d*43,-14+breath*1.6+arch*.32);
      c.scale(d,1);c.rotate(-slant);
      c.save();c.scale(1,Math.max(.055,1-shut));
      oval(c,0,0,37,h+3,"#040416");
      eyeShape(c,i,h);c.fillStyle=gradient(c,-h,h*2,light,"#fffce4");c.fill();c.clip();
      const px=d*look*15-3,py=2+Math.sin(s*2.4)*4;
      oval(c,px,py,13-5*shock,h+2,light);
      const iris=Math.max(3,[9,9,5,8,6][i]-shock*4+panic*2-focus*3);
      oval(c,px,py,iris,h,"#110821");
      if(i===1){c.fillStyle="#fff6bc";c.fillRect(px-9,py-1,18,2);}
      if(i===3){c.fillStyle="#dfffff";c.fillRect(px-1,py-h,2,h*2);}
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
    const w=[51,56,56,52,60][i]+8*sneer+6*smug-19*shock-15*talk-8*panic+release*6;
    const gap=5+jaw*[28,24,23,28,34][i],curve=[14,0,13,4,11][i]+9*sneer-20*panic-14*shock-11*wince-9*release;
    c.beginPath();c.moveTo(-w,-curve);
    c.quadraticCurveTo(0,curve*.38-gap,w,-curve-smug*11);
    c.quadraticCurveTo(0,curve+gap*1.85,-w,-curve);
    c.fillStyle="#090313";c.fill();c.strokeStyle=i===2?light:"#68253d";c.lineWidth=3;c.stroke();
    c.clip();oval(c,0,gap+9,w*.63,gap*.62,light);
    if(i===2){
      // The pilot's spectral voice ripples across her visor.
      c.strokeStyle=light;c.lineWidth=2.8;c.beginPath();
      for(let j=-5;j<=5;j++){
        const x=j*w/6,amp=(.16+.78*talk+.42*shock)*gap*(1-Math.abs(j)/7);
        const y=amp*(.55+.45*Math.sin(s*19+j*2));
        c.moveTo(x,-y*.6);c.lineTo(x,y);
      }
      c.stroke();
    }else{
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
  function draw(c,rig,damage,t,hp,reaction,gaze,speech,film=false,moving=true,attack=null) {
    const {index:i,image,pieces}=rig;
    const seconds=t/1000;
    const p0=moving?act(i,pose(i,t,hp,reaction,gaze,speech),film,attack):null;
    if(moving){
      c.save();
      c.translate(300,230+p0.breath*4-8*p0.shock);
      c.rotate(p0.tilt*.55);
      c.translate(p0.look*5+p0.nod*4,p0.focus*9-p0.release*7);
      const reach=1+p0.lunge*(film?.095:.048);
      c.scale(reach,reach);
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
      if(moving)articulate(c,i,p0,side,p.upper);
      c.drawImage(p.chip,p.x*600-x-w/2,p.y*600-y-h/2,w,h);
      c.restore();
    }
    if(i!==1)tile(c,image,1);
    if(moving){face(c,i,p0);signature(c,i,p0,palette[i][0]);c.restore();}
    else tile(c,image,faces.neutral);
  }
  return {valid,tile,prepare,pose,act,direction,assembly,draw,faces};
})();
if(typeof module==="object")module.exports=BossArt;
