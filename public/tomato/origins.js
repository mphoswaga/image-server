// Five short films. Every pose is a function of the room clock, including
// debris, cloth, rain and orbits. Seeking never needs a simulation replay.
const Origins = (() => {
  const {sin,cos,PI} = Math, tau = PI*2;
  const {fill,oval,glow,ease,shade,sky,ship,earth,lantern} = LanternArt;
  const colors = ["#ff9ae9","#ffac58","#67ffe2","#95daff","#ff5778"];
  const ramp = (t,a,b) => ease((t-a)/(b-a));
  const frac = x => x-Math.floor(x);
  function place(c,x,y,s=1,a=0) {
    c.save(); c.translate(x,y); c.rotate(a); c.scale(s,s);
  }
  function band(c,x,y,w,h,angle,color,line=2,start=0,end=tau) {
    c.strokeStyle=color; c.lineWidth=line;
    c.beginPath(); c.ellipse(x,y,w,h,angle,start,end); c.stroke();
  }
  function flare(c,x,y,r,color) {
    glow(c,x,y,r,color+'b0');
    oval(c,x,y,r*.24,'#fff5cc',r*.24);
    oval(c,x,y,r*.95,'#fff8d9ac',r*.024);
    oval(c,x,y,r*.03,'#fffdf7',r*.5);
  }
  function burst(c,x,y,u,color,n=44) {
    if(u<=0||u>=1)return;
    c.save();c.globalAlpha*=1-u;
    const k=1-(1-u)**3;
    band(c,x,y,520*k,260*k,0,color,12*(1-u));
    for(let j=0;j<n;j++){
      const a=2.4*j,r=k*(100+j*79%450);
      place(c,x+r*cos(a),y+r*.76*sin(a)+u*u*100,1,a);
      c.fillStyle=j%3?color:'#fff9da';c.fillRect(0,-2,12+j%5*6,4);
      c.restore();
    }
    flare(c,x,y,350*(1-u),color); c.restore();
  }
  function bolt(c,x,y,dx,dy,t,color) {
    const p=new Path2D();p.moveTo(x,y);
    for(let j=1;j<=14;j++){
      const u=j/14,k=sin(PI*u)*sin(j*17.3+Math.floor(t*10)*7.3);
      const a=x+u*dx+dy*k*.093,b=y+u*dy-dx*k*.093;
      p.lineTo(a,b);
      if(j%4===1){
        p.lineTo(a+dy*.12,b-dx*.12);p.lineTo(a+dy*.1+dx*.08,b-dx*.1+dy*.08);
        p.moveTo(a,b);
      }
    }
    fill(c,p,null,color+'56',15); fill(c,p,null,color,6);fill(c,p,null,'#fffbe3',2);
  }
  // Mask out the original side plates to hinge them independently. The centre
  // visor stays in the same coordinate system as the in-battle expression rig.
  const centre = 'M300 100C490 100 519 362 300 381C81 362 110 100 300 100Z';
  const crests = [
    'M190 185L179 5H421L410 185Z',
    'M160 200L144 97L254 133L300 35L346 133L456 97L440 200Z'
  ];
  function character(c,i,t,art,x,y,s,voice,tilt=0) {
    if(typeof Adventure!=="undefined") return Adventure.cameo(c,i,t,art,x,y,s,tilt);
    const tile=art['portrait'+i] || art['fleet'+i];if(!tile||s<=.001)return;
    const speak=t>16.5 ? BossFace.speech(voice) : 0;
    const breath=.022*sin(t*(i===2?4.5:3)+i)+.018*speak;
    place(c,x,y,s,tilt);
    c.scale(1-breath*.55,1+breath);
    const sprite=()=>c.drawImage(tile,-300,-230,600,460);
    if(i===0||i===1){
      for(const side of [-1,1]){
        const u=i?ramp(t,10.6+(side+1)*.45,11.6+(side+1)*.45):1;
        if(!u)continue;
        c.save();c.scale(side,1);
        c.translate(110+(1-u)*540,10+(1-u)*130);
        if(i){
          c.rotate((1-u)*1.6+.13*sin(t*3+side)-.5*ramp(t,19,20)*ramp(t,22,21));
        }else{
          c.rotate(.22*sin(9*t));c.scale(.84+.16*cos(t*9),1);
        }
        c.translate(-110,-10);
        c.beginPath();c.rect(93,-180,210,398);c.clip();sprite();c.restore();
      }
      c.save();c.translate(-300,-230);
      c.clip(new Path2D(centre+crests[i]));c.drawImage(tile,0,0,600,460);c.restore();
    }else sprite();
    c.translate(-300,-230);
    BossFace.draw(c,i+1,t*1000,100,null,.72*sin(t*1.8),speak,ramp(t,15,16)*ramp(t,16.6,16),ramp(t,16.1,16.45)*ramp(t,17,16.55));
    if(i===4){
      const h=43*ramp(t,9.6,11.1)*(1-.94*ramp(Math.abs(t-18),.21,0));
      oval(c,300,134,51,'#250d36',43);
      if(h>0){
        oval(c,300+16*sin(t*1.3),134,18,'#ff4858',h*.85);
        oval(c,300+16*sin(t*1.3),134,6,'#fff7aa',h*.63);
      }
    }
    c.restore();
  }
  function bee(c,t,x,y,s) {
    place(c,x,y,s,.29*sin(5*t));
    for(const side of [-1,1]){
      place(c,side*9,-10,1,side*(.7+.48*sin(23*t)));
      oval(c,0,-10,9,'#aeffffce',20);c.restore();
    }
    oval(c,0,0,19,'#48205d',14);oval(c,2,0,10,'#ffb347',13);
    oval(c,14,-4,5,'#fffed0');c.restore();
  }
  // Two reusable paintings replace 48 buildings and 480 individual windows
  // per frame. Parallax and the order of the blackout still run on film time.
  const towers=[];
  function tower(c,on) {
    if(typeof document.createElement!=="function")return paintTower(c,on);
    let tile=towers[+on];
    if(!tile){
      tile=document.createElement("canvas");
      tile.width=192;tile.height=720;
      const brush=tile.getContext("2d");
      if(!brush)return paintTower(c,on);
      brush.scale(1.5,1.5);brush.translate(64,100);
      paintTower(brush,on);
      towers[+on]=tile;
    }
    c.drawImage(tile,-64,-100,128,480);
  }
  function paintTower(c,on) {
    fill(c,'M-54 372V25Q-53 -18 0 -66Q53 -18 54 25V372Z',
      shade(c,-64,220,on?'#ffac59':'#76468e','#5f2977','#1a153e'),'#3b1c5c',5);
    fill(c,'M-60 29Q0 -21 60 29L54 44Q0 4 -54 44Z',on?'#ffe699':'#9966ad');
    for(let row=0;row<4;row++)for(let col=-1;col<=1;col++){
      if(row%2&&col===1)continue;
      const a=col*30+row%2*15,b=60+row*26;
      place(c,a,b);
      fill(c,'M-12 -7L0 -14L12 -7V7L0 14L-12 7Z',on?'#fff6a7':'#251946');c.restore();
    }
    if(on)flare(c,0,-59,36,'#ffda55');
  }
  function hive(c,t,art,voice) {
    const night=ramp(t,4.8,8.6),rise=ramp(t,10,16);
    sky(c,t);
    c.save();c.globalAlpha=1-night;
    c.fillStyle=shade(c,0,550,'#63259e','#ff8096','#ffdd85');c.fillRect(0,-100,1200,780);
    c.restore();
    const x=823-14*t;
    glow(c,x,191,280,'#ffab50aa');oval(c,x,191,73,'#fff8b1');
    oval(c,x+196*(1-night),191,76,'#1d1545');
    for(let j=0;j<10;j++){
      const path=new Path2D();
      for(let a=-50;a<=1250;a+=50)path.lineTo(a,136+j*8+52*sin(t+a*.007+j*.16));
      fill(c,path,null,'#a5ffe830',7);
    }
    // Three parallax tiers. Lights go out from the sun-facing towers first.
    for(let layer=0;layer<3;layer++){
      for(let j=0;j<16;j++){
        const X=(j*109+1700-(layer+1)*t*6)%1744-150;
        if(X < -85 || X > 1285)continue;
        const Y=275+layer*94+54*cos(j*21.2+layer);
        const on=t<5+(1170-X)*.002+layer*.67;
        place(c,X,Y,.65+layer*.25);
        tower(c,on);
        c.restore();
      }
    }
    if(t>9.4&&t<15.6){
      place(c,835-55*rise,210+15*sin(t*2),1.18*ramp(t,9.4,10.6)*ramp(t,15.6,14));lantern(c,t);c.restore();
    }
    const qx=405+195*rise,qy=307+16*sin(2.4*t)+50*night-90*rise;
    for(let k=0;k<24;k++){
      const a=t*1.7+k*2.4,r=177+19*(k%10)+130*rise;
      bee(c,t+k,qx+cos(a)*r,qy+sin(a)*r*.45+42*sin(t+k),.33+.3*(1+sin(a)));
    }
    character(c,0,t,art,qx,qy,.39+.18*night+.52*rise,voice,.08*sin(t*2));
    burst(c,qx,qy,(t-13.7)/1.8,colors[0]);
  }
  function canyon(c,t,art,voice) {
    c.fillStyle=shade(c,-60,680,'#3b1453','#dc5539','#ffcb70','#481936');
    c.fillRect(0,-100,1200,860);
    glow(c,900,182,235,'#ffe393aa');oval(c,900,182,77,'#fff3c1');
    for(let j=0;j<3;j++){
      for(let k=0;k<10;k++){
        const x=(k*180+1900-t*9*(j+1))%1800-240,y=214+111*j+79*sin(8*k+j);
        place(c,x,y,1+.25*j);
        fill(c,'M-165 440L-96 91L-60 75L-52 0H35L70 24L82 134L159 240V440Z',
          ['#b94847','#782947','#371539'][j]);
        fill(c,'M-52 0H35L70 24L82 134L58 116L30 11Z M-90 92L-39 84L-62 108Z',
          ['#ff9d57','#ec6e3d','#a53842'][j]);c.restore();
      }
    }
    const strike=ramp(t,5.94,6.5),power=ramp(t,6.5,9.7),rise=ramp(t,9.8,14);
    const x=419+181*rise,y=351+35*strike-126*rise+8*sin(t*3);
    if(t<10){
      for(let k=0;k<3;k++){
        place(c,249-k*59-350*power,443+11*sin(t*4+k),.85,.07*sin(t*5));
        oval(c,0,0,30,'#5d2543',24);oval(c,0,-7,26,'#f7b559',20);
        fill(c,'M-30 -8L-21 -27L-15 -9M12 -9L19 -30L25 -8','#f7b559');
        for(const side of [-1,1])oval(c,side*10,-6,5,'#321545',7);
        oval(c,1,2,3,'#912e37');c.restore();
      }
      place(c,501,376,1-ramp(t,7,9),-.85-.7*ramp(t,4,5.9)+1.91*strike);
      fill(c,'M-56 -9H199V9H-56Z','#ffac4f','#511b39',5);
      fill(c,'M158 -96Q231 0 166 94L170 10L160 -12Z','#cffaff','#312652',6);
      oval(c,28,0,29,'#712e43');oval(c,26,-5,22,'#ff9152');c.restore();
    }
    fill(c,'M0 490L188 468L385 487L598 440L665 400L853 424L963 461L1200 417V720H0Z','#351438');
    const cx=704-104*rise,cy=431-132*power+85*rise;
    if(t>6.5){
      glow(c,cx,cy,204,'#ff622ac5');
      place(c,cx,cy,(.1+power)*(1-rise*.64),.16*sin(t*4));
      fill(c,'M0 -84L46 -8L0 77L-46 -8Z','#ff782d','#fff399',5);
      fill(c,'M0 -84L-10 -7L-46 -8Z M46 -8L-10 -7L0 77Z','#fff7bc');
      c.restore();
      if(t<12.6)for(const side of [-1,1])bolt(c,cx,cy,x-cx+side*200,y-cy,t+side,colors[1]);
    }
    character(c,1,t,art,x,y,.64+.42*rise,voice,.17*(strike-rise)-.11*sin(t*2));
    for(const [k,hit] of [6.5,11.6,12.5,20].entries()){
      burst(c,k===0?699:k===1?390:k===2?810:600,k===0?429:342,(t-hit)/1.35,colors[1]);
    }
    for(let k=0;k<75;k++){
      const a=frac(t*.27+k*.37),u=frac(t*.09+k*.19);
      place(c,1300-1440*u,530-a*290+(k*43%180),.5+k%4*.36,t+k);
      fill(c,'M-6 8L-10 -2L4 -10L11 3Z',k%3?'#ffae5b99':'#902139');c.restore();
    }
  }
  function rings(c,t,art,voice) {
    const fall=ramp(t,4.1,8.7),release=ramp(t,9,13.8);
    sky(c,t,fall*(1-release)*.6);
    const x=862-fall*262,y=262+48*fall,r=36+134*fall+32*sin(t*.8);
    place(c,x,y,1,-.26+.06*sin(t));
    glow(c,0,0,r*2.4,'#25ecc9af');
    for(let k=0;k<17;k++){
      const w=r+3+k*6;
      band(c,0,0,w,w,0,k%3?'#61ffe021':'#c1ffff59',5,t+k*.18,t+k*.18+4.3);
    }
    oval(c,0,0,r,'#03041a');
    band(c,0,0,r,r,0,'#d3ffff',4);
    for(let k=0;k<13;k++){
      const w=r*1.42+k*21;
      band(c,0,0,w,w*.19,0,k%2?'#fdf9c899':'#54ffe17f',k%3+2,0,PI);
    }
    for(let k=0;k<126;k++){
      const u=frac(k*.39+t*.18),a=k*2.4+u*u*6;
      const d=r+(1-u)*610;
      if(sin(a)<0&&d*Math.hypot(cos(a),sin(a)*.31)<r)continue;
      place(c,cos(a)*d,sin(a)*d*.31,1,a);
      c.fillStyle=k%2?'#70fff0':'#ffe7ac';c.fillRect(0,0,3,5+u*24);c.restore();
    }
    c.restore();
    if(t<8.7){
      const a=3.1+fall*7.5,d=(1-fall)*(810-72*t);
      ship(c,t,x+d*cos(a),y+sin(a)*d*.39,276*(1-fall),a-PI*.57);
    }
    burst(c,x,y,(t-8.65)/1.4,colors[2]);
    if(t>9){
      for(let k=0;k<12;k++){
        const a=k*PI/6+t*.44,d=release*(438+45*cos(3*t+k));
        c.save();c.globalAlpha=(.48+.28*sin(k+3*t))*ramp(t,18,14);
        if(c.globalAlpha>.01)character(c,2,t+k,art,x+cos(a)*d,y+sin(a)*d*.51,.37*release,null,.22*cos(a));
        c.restore();
      }
      character(c,2,t,art,x+sin(t*2)*43,284+sin(t*3)*17,
        .46*ramp(t,9.35,11)+.66*ramp(t,13,16.6),voice,.11*cos(t*2));
    }
  }
  function storm(c,t,art,voice) {
    const storm=ramp(t,6,11),rise=ramp(t,9,15);
    c.fillStyle=shade(c,0,555,'#2d4295','#fc9a87','#ffe48c');c.fillRect(0,-130,1200,840);
    for(let k=0;k<9;k++){
      const x=140*k+64*cos(t*.4+k),y=140+29*sin(t*.6+k);
      oval(c,x,y,175,'#ffca9a65',17);
    }
    oval(c,830,243,126,'#ffe59e');
    for(let k=0;k<4;k++){
      const a=453+k*45;
      fill(c,'M0 '+a+'q320 -141 650 -33t650 -34V720H0Z',
        ['#e97450','#b24055','#802354','#40174e'][k]);
    }
    for(let j=0;j<11;j++){
      const x=69+j*108,y=479+31*cos(j*2);
      place(c,x,y,.5+(j%4)*.2);
      oval(c,-12,4,76,'#652247',10);
      fill(c,'M-74 3Q-60 -29 -26 -20L23 -12L79 5Z','#b74e45');
      fill(c,'M-32 0V-43Q0 -101 32 -43V0Z',shade(c,-73,75,'#ffd27d','#ba4858','#70254a'),'#6d2855',3);
      fill(c,'M-37 -37L0 -47L37 -37V-32L0 -41L-37 -32Z','#ffda8f');
      oval(c,0,-74,6,'#ffef9c');
      fill(c,'M-11 0V-20Q0 -42 11 -20V0Z','#441f45');
      for(const side of [-1,1])oval(c,side*21,-18,5,'#ffd878',8);
      c.restore();
    }
    c.fillStyle='rgba(10,14,56,'+storm*.71+')';c.fillRect(0,-100,1200,850);
    // Dry shoots unfurl as the first drops reach the garden.
    for(let j=0;j<22;j++){
      const u=ramp(t,7.6+j%4*.25,9.7+j%4*.25);
      place(c,15+j*57,533+13*sin(j),.36+.42*u,.12*sin(t*5+j)*storm);
      fill(c,'M0 0Q-4 -44 -34 -63Q3 -61 4 -20Q11 -51 42 -43Q24 -23 0 0Z',u>.3?'#56d6a0':'#f2a55c');
      if(u>.75)oval(c,0,-54,10,'#ffdb69');
      c.restore();
    }
    const w=ramp(t,4.4,6.4)*.25+.86*storm;
    if(w){
      place(c,600,202-storm*145,w);
      const shadeCloud=shade(c,-230,345,'#13133d','#474175','#9696c7');
      for(let j=0;j<30;j++){
        const a=j*2.4+t*.85;
        oval(c,cos(a)*(j%7)*94,45*sin(a)-j%4*63,142,shadeCloud,83);
      }
      c.restore();
      for(let k=0;k<178;k++){
        const a=frac(t*(.78+k%4*.1)+k*.357);
        const x=600+(k*199%1200-600)*w-76*a;
        place(c,x,173+a*372,1,.1+storm*.25);
        c.fillStyle='#b1eaffaa';c.fillRect(0,0,1.8,9+10*storm);
        c.restore();
      }
    }
    for(let k=0;k<20;k++){
      const a=frac(.45*t+k/20),r=rise*(49+329*a);
      if(r>0)band(c,600+39*sin(a*6+t*3),504-a*450,r,r*.11,.09*sin(t+a),k%2?'#76fff681':'#b0aaff83',6,k+t*6,k+t*6+4);
    }
    const x=600+43*sin(t*2),y=391-116*rise+16*sin(t*3);
    const pulse=frac((t-9)/2);
    if(t>=9 && pulse<.42){
      for(const side of [-1,1]){
        const spread=side*(358+133*cos(Math.floor(t)*7));
        bolt(c,x+spread,56,-spread,y-78,t+side,'#8bcaff');
      }
      glow(c,x,y,426,'#a2d6ffab');
    }
    character(c,3,t,art,x,y,.36+.72*rise,voice,.14*sin(t*2));
    burst(c,x,y,(t-13)/1.75,colors[3]);
  }
  function eclipse(c,t,art,voice) {
    const fall=ramp(t,3.4,5.8),wake=ramp(t,5.85,10),turn=ramp(t,12.5,16.7);
    sky(c,t,.51*fall);
    const x=600-192*turn,y=284;
    const r=195-168*fall+wake*197+9*sin(t*5);
    glow(c,x,y,r*2.42,'#ff422ec4');
    place(c,x,y,r/200,t*.12);
    for(let k=0;k<48;k++){
      c.rotate(tau/48);
      const h=279+35*sin(k*193+t*3)+32*sin(k+t);
      fill(c,'M-24 -184Q32 -227 -17 -'+h+'Q65 -225 21 -173Z',
        k%3?'#ff543bc2':'#ffac3da8');
    }
    oval(c,0,0,202,shade(c,-200,400,'#fff5b9','#ff9e21','#ed3546'));
    for(let j=0;j<8;j++)band(c,0,0,61+16*j,61+16*j,0,'#ffdf8266',9,-t+j,-t+j+3.6);
    oval(c,0,0,198*wake,'#190b32');c.restore();
    burst(c,600,284,(t-5.8)/2.5,'#ffa94d',84);
    for(let j=0;j<4;j++){
      const u=ramp(t,5.8+j*1.36,9+j*1.36);
      if(u>=1)continue;
      const a=j*2.4+.41*t+u*u*3,d=(1-u)*(693-j*60);
      place(c,x+d*cos(a),y+.48*d*sin(a),1-u,a);
      oval(c,0,0,58,shade(c,-56,113,['#7ffffc','#b7fe66','#ffdb49','#bcadfe'][j],'#391e5a'));
      band(c,0,0,92,17,0,'#ffdc93',6,0,PI);c.restore();
    }
    if(turn){
      earth(c,1310-376*turn,308,157*turn,.07,t);
      glow(c,928,277,99,'#ffd54b77');
      flare(c,928,277,37*turn,'#ffd577');
    }
    character(c,4,t,art,x,y+10*sin(t*2),wake*(.75+.45*ramp(t,10,15)),voice,.09*sin(t)+.16*turn);
  }
  const worlds=[hive,canyon,rings,storm,eclipse];
  function draw(c,i,time,art,voice,quiet) {
    const t=quiet?(time<2.2?1.9:time<5?4:time<10?7.4:time<15?12.9:18):Math.min(25,time);
    const color=colors[i];
    if(t<2.2){
      // Follow the Aurora towards the limb, then let the horizon fill the lens.
      const dive=ramp(t,1.35,2.2);
      place(c,600-338*dive,295,1+1.85*dive,-.13*dive);
      c.translate(-600,-295);LanternArt.gate(c,i+1,t);c.restore();
    }else{
      const zoom=1+.075*ramp(t,2.2,7)-.075*ramp(t,10,13)+.16*ramp(t,16,21);
      place(c,600,280,zoom);c.translate(-600,-280);
      worlds[i](c,t,art,voice);c.restore();
    }
    if(!quiet && Math.abs(t-2.2)<.48){
      c.save();c.globalAlpha=1-Math.abs(t-2.2)/.48;
      c.fillStyle=color;c.fillRect(0,-100,1200,875);c.restore();
    }
    if(!quiet && t>22.7){
      const u=ramp(t,22.7,25);
      c.save();c.globalAlpha=u;
      c.fillStyle='#040822';c.fillRect(0,-180,1200,1050);
      for(let k=0;k<74;k++){
        const r=frac(k*.284+t*.81)*730;
        place(c,600,290,1,k*2.4);
        c.fillStyle=k%3?color:'#ffffff';c.fillRect(r,0,32+r*.2,2);c.restore();
      }
      character(c,i,t,art,600,292,1.15-.82*u,voice);c.restore();
    }
  }
  function reunion(c,t,art) {
    sky(c,t);
    earth(c,600,248,138,.99,t);
    for(let i=0;i<5;i++){
      const u=ramp(t,.58*i,.58*i+1.24),a=i*tau/5-PI/2+.16*sin(t*.7);
      const x=600+403*cos(a),y=247+165*sin(a);
      const dx=x-600,dy=y-248;
      place(c,600,248,1,Math.atan2(dy,dx));
      c.fillStyle='#ffe0a5aa';c.fillRect(0,-2,Math.hypot(dx,dy)*u,4);c.restore();
      glow(c,x,y,139,colors[i]+'9a');
      oval(c,x,y,64,shade(c,y-64,128,colors[i],'#321947'));
      if(i===2)band(c,x,y,106,23,-.4,'#fff2ba',5,0,PI);
      if(u>0){
        flare(c,600+dx*u,248+dy*u,99*ease(u*2),'#ffda73');
        character(c,i,t+15,art,x,y+sin(t*3+i)*9,.31*u,null);
      }
    }
  }
  return {draw,colors,reunion};
})();
