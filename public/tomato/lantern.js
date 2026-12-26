// The Last Lantern. Render from a clock so a late viewer sees the same shot.
// All coordinates are in the 1200 x 675 camera frame. No network work here.
const LanternArt = (() => {
  const {sin, cos, PI} = Math;
  const tau = 2 * PI;
  const unit = x => Math.max(0, Math.min(1, x));
  const ease = x => (x = unit(x), x*x*(3-2*x));
  const colors = ['#a9c6ed','#ff8258','#efdba0','#ffbc98','#42cdfa'];
  const cities = [[.47,.25],[.36,.05],[.23,.19],[.64,.4],[.62,-.19],
    [.36,-.35],[.09,-.19],[-.12,-.33],[-.24,-.49],[-.38,-.41],
    [-.45,-.2],[-.26,.12],[-.12,.48],[-.59,.04],[.63,.57],[.49,.64]];
  // A stylised night-side view from orbit centered on the Indian Ocean.
  const land = [
    'M-95 -39L-77 -52 -69 -48 -57 -67 -44 -61 -50 -43 -41 -48 -38 -70 -21 -78 -17 -61 2 -69 28 -76 51 -55 69 -60 86 -31 67 -34 75 -18 49 -1 55 22 41 23 30 -2 22 22 12 4 5 -9 -9 -9 4 5 -12 12 -23 -16 -42 -20 -62 -30 -73 -21 -85 -26Z',
    'M-71 -24L-42 -22 -32 -12 -23 -12 -13 9 0 8 -12 29 -18 55 -31 67 -40 54 -46 19 -63 17 -76 2Z',
    'M42 49L59 42 64 48 70 41 79 61 69 77 53 66 42 70Z',
    'M36 24L55 31 71 29 78 37 54 36 44 32Z M-11 36L-6 31 -8 47 -15 51Z M66 -11L77 -28 75 -16Z M-55 -47L-49 -38 -57 -38Z',
  ];
  // Rotate the visible hemisphere about its polar axis. Land and the city
  // beacons use identical coordinates so lights track their coastlines.
  const terrain=land.map(line=>Array.from(line.matchAll(/([ML])?(-?\d+) (-?\d+)/g),
    ([,op,x,y])=>[op==='M',+x,+y]));
  function east(x,y,a){
    return x*cos(a)+Math.sqrt(Math.max(0,10000-x*x-y*y))*sin(a);
  }
  function coastlines(c,a) {
    c.lineWidth=.75;c.strokeStyle='#369497';c.fillStyle='#185462';
    for(const shape of terrain){
      c.beginPath();
      for(const [move,x,y] of shape){
        const X=east(x,y,a);
        if(move)c.moveTo(X,y);else c.lineTo(X,y);
      }
      c.closePath();c.fill();c.stroke();
    }
  }
  function relay(c,from,to,u,a){
    const x=east(from[0]*100,from[1]*100,a),y=from[1]*100;
    const dx=east(to[0]*100,to[1]*100,a)-x,dy=to[1]*100-y;
    c.beginPath();c.moveTo(x,y);
    for(let j=1;j<=12;j++){
      const p=u*j/12;
      c.lineTo(x+p*dx,y+dy*p-12*sin(PI*p));
    }
    c.strokeStyle='#ffe696ae';c.lineWidth=.72;c.stroke();
    const X=x+u*dx,Y=y+u*dy-12*sin(PI*u);
    glow(c,X,Y,10,'#ffbb22');oval(c,X,Y,1.8,'#fffde2');
  }
  function sparks(c,t,strength){
    c.save();c.globalCompositeOperation='lighter';
    for(let i=0;i<66;i++){
      const a=i*2.4,u=((t*.66+i*.088)%1);
      const rad=(75+strength*495)*u;
      c.globalAlpha=(1-u)*strength;
      const x=600+cos(a)*rad,y=268+sin(a)*rad*.55-135*u*(1-u);
      c.strokeStyle=i%2?'#ffd28f':'#fff1ac';c.lineWidth=i%4+1;
      c.beginPath();c.moveTo(x,y);
      c.lineTo(x-20*cos(a)*u,y-14*sin(a)*u);c.stroke();
    }
    c.restore();
  }
  // Captain Sol's helmet, face and shoulder rig are independent joints.
  // Read the existing speech clock only. No microphone or second audio track.
  function sol(c,t,voice){
    const enter=ease(t/.6)*ease((6.4-t)/.6)+ease((t-20.85)/.6)*ease((25.4-t)/.55);
    if(!enter)return;
    const speaking=voice&&!voice.paused&&!voice.muted&&typeof BossFace!=='undefined'?BossFace.speech(voice):0;
    const blink=1-.94*Math.pow(Math.max(0,cos(t*2.48-3)),110);
    const look=sin(t*1.8)*3, smile=t>20?1:0;
    c.save();c.translate(187-230*(1-enter),240);c.globalAlpha=enter;
    oval(c,0,0,132,'#0c1638');oval(c,0,0,128,'#66e9e9');
    oval(c,0,0,122,'#123555');c.clip();glow(c,0,-48,167,'#48b9f799');
    fill(c,'M-116 160Q-100 54 -40 58H40Q107 58 116 160Z','#ee7743','#152949',7);
    fill(c,'M-72 75L-46 68 -21 138H-42Z M72 75L46 68 21 138H42Z','#fff2d7');
    oval(c,0,75,67,'#162547',27);
    c.translate(0,-12+3*sin(t*3.4)+speaking*4);c.rotate(.08*sin(t*2));
    oval(c,0,-6,91,'#c3f1ff',99);oval(c,0,-2,83,'#24375f',88);
    for(const side of [-1,1]){
      oval(c,side*82,4,18,'#152642',35);oval(c,side*85,4,11,'#fc9959',25);
      oval(c,side*87,5,5,'#81f6ff',15);
    }
    oval(c,0,-1,69,'#49243a',78);
    fill(c,'M-60 -10Q-42 -35 -28 -46Q0 -14 58 -31L60 15Q60 62 0 73Q-55 65 -60 15Z',
      shade(c,-45,122,'#9e4d37','#d77d51','#ad543c'));
    for(let j=0;j<5;j++)oval(c,-44+22*j,-48-10*cos(j-2),21,'#312039',18);
    for(const side of [-1,1]){
      c.save();c.translate(26*side,10);
      c.save();c.scale(1,blink);
      oval(c,0,0,14,'#fff5e0',13);oval(c,look,0,9,'#241735',11);oval(c,look+3,-4,3,'white');c.restore();
      c.translate(0,-20-smile*4+2*sin(t*4));c.rotate(side*(smile?.1:-.25));
      fill(c,'M-13 1Q0 -6 13 1',null,'#402038',6);c.restore();
    }
    fill(c,'M-5 23Q0 28 6 23',null,'#7a3731',3);
    c.save();c.translate(0,40);c.scale(1,.24+smile*.22+speaking*1.05);
    fill(c,'M-18 -6Q0 -1 18 -6Q15 16 0 16Q-14 16 -18 -6Z','#551c32');
    fill(c,'M-14 -5Q0 0 14 -5L11 0Q0 4 -11 0Z','#fffad9');c.restore();
    fill(c,'M-79 19Q-84 55 -31 53',null,'#172440',6);oval(c,-31,53,9,'#86fdf4',6);
    fill(c,'M-69 -26Q-53 -72 8 -82',null,'#ffffff61',8);
    c.restore();
  }

  const paths = new Map();
  function fill(c,d,color,stroke,w=2) {
    let p=d;
    if(typeof d==="string"){
      p=paths.get(d);
      if(!p){
        p=new Path2D(d);
        if(paths.size<192)paths.set(d,p);
      }
    }
    if(color){c.fillStyle=color;c.fill(p);}
    if(stroke){c.lineWidth=w;c.strokeStyle=stroke;c.stroke(p);}
  }
  function oval(c,x,y,r,color,h=r) {
    c.fillStyle=color;c.beginPath();c.ellipse(x,y,r,h,0,0,tau);c.fill();
  }
  // Keep one low-resolution colour wash behind the moving stars.
  let nebula, flagship;
  function tile(w,h,paint) {
    if(typeof document==='undefined'||!document.createElement)return null;
    const canvas=document.createElement('canvas');
    canvas.width=w;canvas.height=h;
    const ctx=canvas.getContext?.('2d');
    if(!ctx)return null;
    paint(ctx);
    return canvas;
  }
  function glow(c,x,y,r,color) {
    const g=c.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,color);g.addColorStop(1,color.slice(0,7)+'00');
    c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2);
  }
  function shade(c,y,h,...stops) {
    const g=c.createLinearGradient(0,y,0,y+h);
    stops.forEach((s,i)=>g.addColorStop(i/(stops.length-1),s));return g;
  }
  function backdrop(c) {
    c.fillStyle=shade(c,0,675,'#030a24','#172559','#431f62','#070f29');
    c.fillRect(0,-550,1200,1800);
    glow(c,328,192,445,'#1e93d350');
    glow(c,990,414,500,'#f940a238');
  }
  function sky(c,t,warp=0) {
    if(nebula===undefined)nebula=tile(480,720,ctx=>{
      ctx.scale(.4,.4);ctx.translate(0,550);backdrop(ctx);
    });
    if(nebula)c.drawImage(nebula,0,-550,1200,1800);
    else backdrop(c);
    for(let i=0;i<158;i++){
      const x=((i*743+t*(2+i%7))%1260)-30,y=(i*187.67)%675;
      const r=.55+(i%5)*.23;
      c.globalAlpha=.63+.32*sin(t*1.6+i*45);
      if(warp>.004){
        c.strokeStyle='#a6e5ff';c.lineWidth=r;
        c.beginPath();c.moveTo(x,y);
        c.lineTo(x+(x-600)*warp*.25,y+(y-260)*warp*.25);c.stroke();
      }else oval(c,x,y,r,i%7?'#cef1ff':'#ffdb92');
    }
    c.globalAlpha=1;
  }
  function earth(c,x,y,r,light,t,small=false){
    c.save();c.translate(x,y);c.scale(r/100,r/100);
    const halo=c.createRadialGradient(0,0,96,0,0,121);
    halo.addColorStop(0,'#d3ffff');halo.addColorStop(.22,'#43dfffad');
    halo.addColorStop(1,'#3bbdff00');oval(c,0,0,121,halo);
    c.save();
    oval(c,0,0,100,shade(c,-100,200,'#114a94','#0b204d','#050c24'));c.clip();
    const angle=small?0:.32*sin(t*.28-1.1);
    coastlines(c,angle);
    const night=c.createRadialGradient(-26,39,12,-20,20,126);
    night.addColorStop(0,'#020722d8');night.addColorStop(.72,'#0b123674');
    night.addColorStop(1,'#9aefff88');oval(c,0,0,101,night);
    if(!small){
      c.save();c.rotate(t*.019);
      for(let j=0;j<10;j++){
        c.rotate(.63);c.strokeStyle='#a7e8ff23';c.lineWidth=1.2+j%3;
        c.beginPath();c.arc(0,0,93-j*3,j*.87,j*.87+.25+j%3*.14);c.stroke();
      }
      c.restore();
    }
    for(let i=0;i<cities.length;i++){
      const [ax,ay]=cities[i],X=east(100*ax,100*ay,angle),Y=100*ay;
      const on=unit(light*cities.length-i);
      if(!on && i)break;
      const v=i?on:.82+.17*sin(t*5);
      c.globalAlpha=v;
      if(!small)glow(c,X,Y,16,'#ffaa2caf');
      oval(c,X,Y,small?3.6:1.65,'#fffbd4');
      if(small)continue;
      for(let k=0;k<21;k++){
        const a=k*2.4+i*3,d=1.4+Math.sqrt(k)*1.95;
        oval(c,X+cos(a)*d,Y+sin(a)*d*.69,k%3?.48:.78,k%2?'#ffbb50':'#fff9b2');
      }
      if(on>0&&on<1){
        c.strokeStyle='#fff6bb';c.lineWidth=.75;c.globalAlpha=1-on;
        c.beginPath();c.arc(X,Y,2+on*18,0,tau);c.stroke();
      }
    }
    if(!small && light>0 && light<1){
      for(let i=1;i<cities.length;i++){
        const phase=unit(light*16-i+1);
        if(phase>0 && phase<1)relay(c,cities[i-1],cities[i],phase,angle);
      }
    }
    c.restore();
    c.lineWidth=1.3;c.strokeStyle='#71ebff';c.beginPath();c.arc(0,0,100,0,tau);c.stroke();
    if(!small){
      c.save();c.rotate(-.45);
      glow(c,0,-99,48,'#81ecffce');oval(c,0,-100,33,'#d1ffff',.86);c.restore();
    }
    c.restore();
  }
  function lantern(c,t) {
    glow(c,0,0,136,'#ff903589');
    fill(c,'M-18 -37V-50Q0 -78 18 -50V-37',null,'#e49a44',5);
    fill(c,'M-35 -31L-20 -43H20L35 -31V-25H-35Z M-34 32H34L40 42H-40Z','#e39943','#532738',3);
    fill(c,'M-30 -25H30L26 32H-26Z',shade(c,-26,60,'#fb7b24','#ffe289','#ff9236'),'#76352c',4);
    fill(c,'M-21 -25L-17 31M21 -25L17 31',null,'#bd5d29',3);
    c.save();c.rotate(.085*sin(t*6));c.scale(1,1+.08*cos(t*9));
    fill(c,'M0 22Q-22 19 -9 -3L-8 4Q3 -4 0 -21Q26 12 0 22Z','#fffdd0');
    c.restore();glow(c,0,3,40,'#fffab068');
  }
  // Cache each parallax layer between the 32 city-light changes. During
  // the opening this replaces more than 2,000 window draws per frame.
  const rows=[];
  function skyline(row,lights){
    if(typeof document.createElement!=="function")return null;
    let tile=rows[row];
    if(!tile){
      tile=document.createElement("canvas");
      tile.width=1580;tile.height=500;
      rows[row]=tile;
    }
    const step=Math.ceil(lights*32);
    if(tile.lightStep!==step){
      const ctx=tile.getContext("2d");
      if(!ctx)return null;
      ctx.clearRect(0,0,tile.width,tile.height);
      ctx.save();ctx.translate(750,160);
      buildings(ctx,row,lights);
      ctx.restore();
      tile.lightStep=step;
    }
    return tile;
  }
  function buildings(c,row,lights){
    for(let i=-14;i<=14;i++){
      const x=i*53+row*8,y=60+row*65-((i+23)*197+row*67)%196;
      c.fillStyle=['#283562','#151f48','#0a1230'][row];
      c.fillRect(x,y,51,490);c.fillRect(x+6,y-12,18,12);
      for(let k=0;k<24;k++){
        const lit=Math.abs(i)+.5*(k%4)<lights*16&&((i+k+row)%5);
        c.fillStyle=lit?'#ffd488':'#445b824e';
        c.fillRect(x+5+k%4*11,y+9+Math.floor(k/4)*17,5,9);
      }
    }
  }
  function street(c,t,z,lights){
    glow(c,240,212,270,'#eb77a947');oval(c,252,161,30,'#ffe9b9');
    oval(c,264,153,28,'#24345a');
    for(let row=0;row<3;row++){
      c.save();c.translate(600,355);c.scale(1+z*(row+1)*.16,1+z*(row+1)*.16);
      const layer=skyline(row,lights);
      if(layer)c.drawImage(layer,-750,-160);
      else buildings(c,row,lights);
      c.restore();
    }
    c.save();c.translate(600,268);const s=.74+z*1.5;c.scale(s,s);
    c.fillStyle='#56354c';c.fillRect(-290,-43,580,341);
    c.fillStyle='#2e2348';c.fillRect(-292,-53,584,18);
    for(const x of [-249,-155,91,185]){
      c.fillStyle='#382136';c.fillRect(x,-19,69,113);
      c.fillStyle=lights>.03?'#ffd885':'#233965';c.fillRect(x+6,-13,57,101);
      c.fillStyle='#3a2844';c.fillRect(x+32,-13,5,101);c.fillRect(x,-1,67,5);
    }
    fill(c,'M-87 291V-83L0 -151L87 -83V291Z','#714357','#35233f',5);
    fill(c,'M-110 -76L0 -166L110 -76L100 -61L0 -138L-100 -61Z','#36729a','#181d39',5);
    oval(c,0,-101,23,'#fff2ba');fill(c,'M0 -118V-101L13 -97',null,'#462c38',4);
    fill(c,'M-61 52V-17A61 50 0 0 1 61 -17V52Z','#291b38','#efa85e',7);
    lantern(c,t);
    c.fillStyle='#342543';c.fillRect(-74,49,148,14);c.fillRect(-68,75,136,40);
    c.fillStyle='#ffdda6';c.font='bold 22px system-ui';c.textAlign='center';c.fillText('SCHOOL',0,103);
    c.restore();
    // The last firefly traces a looping path to the window.
    if(!lights && t>6){
      const u=ease((t-6.9)/5.6);
      for(let i=15;i>=0;i--){
        const v=Math.max(0,u-.005*i);
        const x=600+(1-v)*(-496+sin(13*v)*154);
        const y=268+(1-v)*(-72+cos(15*v)*90);
        if(!i)glow(c,x,y,23,'#ffe680c9');
        oval(c,x,y,3.5-i*.21,'#fff6bd');
      }
    }
    sparks(c,t,Math.sin(PI*lights));
  }
  function ship(c,t,x,y,w,angle) {
    if(!flagship){
      const source=document.querySelector('#briefing .flagship');
      if(!source?.naturalWidth)return;
      // A changing bank angle and width otherwise trigger SVG rasterisation.
      flagship=tile(640,301,ctx=>ctx.drawImage(source,0,0,640,301)) || source;
    }
    const image=flagship;
    c.save();c.translate(x,y);c.rotate(angle+.05*sin(t*2.7));
    const bank=.38*sin(t*2.1);
    c.scale(1,cos(bank));
    for(let j=0;j<3;j++){
      const plume=w*(.4+.25*sin(t*25+j*3)+j*.08);
      c.fillStyle=['#41adff38','#55deff91','#edffff'][j];
      c.beginPath();c.moveTo(-w*.195,-w*(.044-j*.01));
      c.quadraticCurveTo(-w*.3,0,-w*.2-plume*(1-j*.26),sin(t*20)*4);
      c.lineTo(-w*.195,w*(.044-j*.01));c.fill();
    }
    glow(c,-w*.25,0,w*.32,'#47f4ff99');
    c.drawImage(image,-w*.5,-w*.235+w*.006*sin(t*4),w,w*.47);
    c.restore();
  }
  function opening(c,t,assets,voice){
    const launch=ease((t-23.5)/3.1);
    sky(c,t,Math.sin(launch*PI));
    if(t<6.9){
      earth(c,600-105*ease(t/7),324,212+170*ease(t/7),1-ease((t-.4)/4.9),t);
      ship(c,t,95+t*123,197+38*sin(t*.6),180+t*34,-.1);
    }else if(t<13.2){
      street(c,t,ease((t-6.9)/6.3)*.8,0);
    }else if(t<20.7){
      earth(c,600,612,266,0,t);
      for(const i of [0,4,1,3,2]){
        const boss=assets['fleet'+i],u=ease((t-13.2-[0,2,4,3,1][i]*.56)/2.7);
        if(!boss?.width||!u)continue;
        c.save();c.translate(600+(i-2)*174,163+Math.abs(i-2)*53+6*sin(t*1.4+i));
        c.scale(u,u);c.globalAlpha=.4+.6*u;
        const w=i===2?220:183;c.rotate(.08*sin(t*2+i));
        glow(c,0,0,w*.8,'#eb508e68');c.drawImage(boss,-w*.5,-w*.383,w,w*.766);
        if(typeof BossFace!=='undefined'){
          c.translate(-w*.5,-w*.383);c.scale(w/600,w/600);
          BossFace.draw(c,i+1,t*1000,100,null,sin(t*2+i),0);
        }
        c.restore();
      }
    }else{
      earth(c,520,665,360-launch*130,0,t);
      ship(c,t,475+90*ease((t-20.7)/3)+970*launch,250-210*launch,590-311*launch,-.16);
      for(let i=0;i<4;i++){
        const p=assets['pilot'+i];
        if(p?.width){
          c.save();c.translate(246+i*109+1250*launch,369+24*sin(i+t)-235*launch);
          c.rotate(-.23+.18*sin(t*2+i));glow(c,-36,0,31,'#51e9ffbb');
          c.drawImage(p,-36,-36,72,72);c.restore();
        }
      }
    }
    sol(c,t,voice);
    for(const at of [6.9,13.2,20.7,27.99]){
      const fade=unit(1-Math.abs(t-at)/.47);
      if(fade){c.fillStyle='rgba(4,9,30,'+fade+')';c.fillRect(0,-550,1200,1800);}
    }
  }
  function gate(c,stage,t) {
    const u=ease(t/1.75);
    sky(c,t,Math.sin(u*PI));
    const x=780+u*200-5*t,y=364-u*98+14*sin(t*.48),r=75+u*108+1.8*t;
    const tint=colors[stage-1];
    if(stage===5)earth(c,x,y,r,.04,t);
    else{
      c.save();c.translate(x,y);c.rotate(-.31);
      oval(c,0,0,r,shade(c,-r,r*2,tint,'#4f3768','#101530'));c.save();c.clip();
      if(stage===1){
        for(let i=0;i<20;i++)oval(c,((i*137)%300)-150,((i*41)%290)-152,12+i%4*8,'#21335b59');
      }else{
        for(let j=-5;j<6;j++)oval(c,0,j*31,r*1.1,j%2?'#21153f52':tint+'44',6+j%4);
        if(stage===4)oval(c,65,61,58,'#c7604f',22);
      }
      c.restore();
      if(stage===3){
        for(let i=0;i<5;i++){
          c.strokeStyle='#f6d9a89c';c.lineWidth=4+i;
          c.beginPath();c.ellipse(0,0,r*1.55+i*10,r*.23+i*4,0,0,PI);c.stroke();
        }
      }
      c.restore();
    }
    // A passing moon crosses the limb after the Aurora clears the gate.
    const phase=t*.48;
    if(sin(phase)>0 || Math.abs(cos(phase))>.81){
      const mx=x+260*cos(phase),my=y-9+89*sin(phase)-69*cos(phase);
      oval(c,mx,my,22,shade(c,my-20,40,tint,'#361f56','#0c122e'));
    }
    if(t<2)ship(c,t,-170+1610*u,427-u*252,310-130*u,-.16);
  }
  function ending(c,t){
    sky(c,t);
    if(t<4.1){
      street(c,t,1-ease(t/4),ease((t-.55)/3.2));
      glow(c,600,268,55+390*ease(t/4),'#ffd56788');
    }else{
      const u=ease((t-4.1)/6.2);
      earth(c,600-135*(1-u),281+25*(1-u),205+146*(1-u),ease((t-4.1)/5.5),t);
      if(t>8.2)ship(c,t,157*(t-8.2)-80,388-39*(t-8.2),160,-.15);
    }
    if(Math.abs(t-4.1)<.6){
      c.fillStyle='rgba(255,230,176,'+(1-Math.abs(t-4.1)/.6)+')';c.fillRect(0,-550,1200,1800);
    }
  }
  return {opening,gate,ending,earth,sky,ship,oval,fill,glow,shade,ease,lantern};
})();
