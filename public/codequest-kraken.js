// The server sends one verdict. Each screen reconstructs the same volley locally.
const Kraken = (() => {
  const clamp = x => Math.min(1, Math.max(0,x));
  function battle(raid, now) {
    const age = now - raid.fireAt;
    const spacing = 3200 / Math.max(1, raid.hits - 1);
    const landed = Math.min(raid.hits, Math.max(0, 1 + Math.floor((age-930)/spacing + 1e-7)));
    return {
      age, landed, spacing, life: Math.max(0, raid.target-landed),
      impact: landed ? age-930-(landed-1)*spacing : Infinity,
      sinking: raid.won ? clamp((age-4170)/1190) : 0
    };
  }
  function create(layer, cue) {
    const ctx = layer.querySelector('canvas').getContext('2d');
    const title = layer.querySelector('strong'), bar = layer.querySelector('progress');
    let last = -Infinity, roundKey, lastSound, previous;
    const {sin,cos,PI} = Math;
    function disc(x,y,r,color,h=r) {
      ctx.beginPath();ctx.ellipse(x,y,r,h,0,0,2*PI);ctx.fillStyle=color;ctx.fill();
    }
    function path(d,fill,line,w=3) {
      const p = new Path2D(d);
      if(fill){ctx.fillStyle=fill;ctx.fill(p);}
      if(line){ctx.lineWidth=w;ctx.strokeStyle=line;ctx.stroke(p);}
    }
    function gradient(top,bottom,...colors) {
      const g=ctx.createLinearGradient(0,top,0,bottom);
      colors.forEach((c,i)=>g.addColorStop(i/(colors.length-1),c));
      return g;
    }
    function sea(y,t,color) {
      ctx.beginPath();ctx.moveTo(0,450);
      for(let x=0;x<=900;x+=5)ctx.lineTo(x,y+6*sin(x*.046+t)+4*cos(x*.08-t*.6));
      ctx.lineTo(900,450);ctx.closePath();ctx.fillStyle=color;ctx.fill();
    }
    function ship(side,t) {
      ctx.save();ctx.translate(450+side*347,326+5*sin(t+side));
      ctx.scale(-side,1);ctx.rotate(sin(t)*.036);
      path('M-44 -12V-132M-85 -109H-3',null,'#301e42',6);
      path('M-42 -131L6 -122L-42 -110Z','#f54d65');
      path('M-80 -106Q-96 -78 -79 -50L-1 -50Q-21 -77 -4 -106Z','#ffe4a6','#46234f');
      path('M-43 -93L-31 -78L-43 -63L-56 -78Z','#d63d54');
      path('M-93 -26H51L95 -44L64 21H-65Z','#90412c','#321938',6);
      path('M-82 -13H52L78 -25',null,'#ffbc57',6);
      for(let j=-1;j<=1;j++)disc(j*32,3,6,'#ffd999');
      path('M-8 -29L66 -73L78 -48L10 -17Z','#352653','#151730',5);
      path('M64 -73L77 -48',null,'#e8ad68',10);
      disc(8,-25,15,'#e49b5b');disc(8,-25,8,'#663a4d');ctx.restore();
    }
    function monster(t,b,raid,quiet) {
      const hurt = !quiet && b.impact<190;
      const health = b.life/raid.target;
      ctx.save();ctx.translate(450+(hurt?6*sin(t*41):0),205+8*sin(t)+b.sinking**2*280);
      const ink='#341d58';
      for(let side of [-1,1])for(let i=0;i<3;i++){
        ctx.save();ctx.scale(side,1);ctx.translate(40+i*13,74-i*10);
        ctx.rotate(.16*sin(t+i*2)+.46*(1-health));
        const x=112+36*i,y=8-i*52;
        const d='M0 0 Q'+x+' 92 '+x+' '+y+' q-4 -60 -46 -25';
        path(d,null,ink,41);path(d,null,'#ad3479',32);
        path(d,null,'#ee6c99',16);
        for(let k=0;k<5;k++){
          const u=(k+1)/6;
          disc(x*(2*u-u*u),184*u*(1-u)+y*u*u,5,'#ffccc3');
        }
        ctx.restore();
      }
      path('M-93 59C-151 -151 151 -151 93 59Q86 112 0 108Q-88 105 -93 59Z',
        hurt?'#ffe8b5':gradient(-100,102,'#ff8aaf','#d84086','#7e2975'),ink,6);
      for(const side of [-1,1]){
        ctx.save();ctx.scale(side,1);
        for(let j=0;j<3;j++)disc(77+j*6,43-j*13,4,'#ffb69f');
        const blink=hurt?.22:1;
        disc(43,12,31,ink,33*blink);disc(43,12,27,'#fff4bf',28*blink);
        disc(45+sin(t)*9,15,14,'#342051',18*blink);disc(48+sin(t)*9,11,5,'white',5*blink);
        path(health<.34?'M12 -24Q47 -41 74 -16':'M10 -5Q45 -11 75 -35',null,ink,11);
        ctx.restore();
      }
      if(hurt||health<.34)disc(0,68,23,ink,14+6*sin(t*4));
      else path('M-44 51 Q0 68 44 51 Q2 115 -44 51Z','#fff9c7',ink,5);
      path('M-91 -38L-135 -99Q-76 -72 -50 -121Q0 -178 50 -121Q76 -72 135 -99L91 -38Q0 -63 -91 -38Z','#202041',ink,6);
      path('M-126 -94Q-81 -58 -48 -111Q0 -170 48 -111Q81 -58 126 -94M-94 -40Q0 -67 94 -40',null,'#ffcb68',7);
      path('M0 -125L22 -98L0 -72L-22 -98Z','#74ffe0','#ecba62',4);
      ctx.restore();
    }
    function draw(raid,b,quiet) {
      const t=quiet?0:b.age*.003;
      ctx.lineJoin='round';ctx.lineCap='round';
      ctx.fillStyle=gradient(0,325,'#111537','#583e8c','#fb806e','#ffd583');
      ctx.fillRect(0,0,900,450);
      for(let i=1;i<60;i++)disc(i*137%900,i*61%158,1+i%3*.45,'#fceaffad');
      for(let i=3;i>0;i--)disc(707,108,i*36,'#feeccc18');
      disc(707,108,44,'#fff2ce');
      sea(276,t,'#4c6888');sea(297,-t,'#1c405e');
      monster(t,b,raid,quiet);
      sea(315,t,gradient(310,450,'#34aebe','#133062'));
      ship(-1,t);ship(1,t+1);
      sea(347,t+2,'#68d6dc');sea(351,t+2,gradient(350,450,'#187694','#0e224c'));
      for(let j=0;j<26;j++){
        const x=j*149%900+sin(t+j)*6,y=370+j*31%74;
        disc(x,y,6+j%4*7,'#76ffff54',1.5);
      }
      if(quiet)return;
      // Only visit projectiles currently in flight or within their impact fade.
      const stride=Math.max(1,Math.ceil(82/b.spacing));
      for(let i=Math.max(0,Math.ceil((b.age-1400)/b.spacing));i<raid.hits && i*b.spacing<=b.age;i++){
        if(i%stride && i!==raid.hits-1)continue;
        const side=i%2?1:-1,u=(b.age-i*b.spacing)/930;
        const x=450+side*(276+(32+i*23%53-276)*u),y=264-82*u+u*(i*41%92)-447*u*(1-u);
        if(u<1){
          disc(x,y,17,'#ffad3955');disc(x,y,11,'#ff8b36');disc(x,y,7,'#fff7a0');
          if(u<.18)disc(450+side*276,264,25-90*u,'#fff3c3aa');
        }else{
          const p=(u-1)*2;
          for(let j=0;j<12;j++){
            const a=j*PI/6+i,r=(43+j%3*32)*p;
            disc(450+side*(32+i*23%53)+r*cos(a),182+i*41%92+r*sin(a)+48*p*p,7*clamp(1-p),j%2?'#ff9846':'#fff7a9');
          }
        }
      }
      if(b.sinking)for(let i=0;i<42;i++){
        const u=b.sinking,x=450+sin(i*84)*(110+u*190),y=324-4*u*(1-u)*(51+i*17%95);
        disc(x,y,3+i%6,'#a6fcff',6+i%9);
      }
    }
    return (s,now,quiet) => {
      const raid=s?.raid;
      const active=raid && now>=raid.fireAt && now<raid.endAt &&
        (s.phase==='replay'||s.phase==='paused'&&s.beforePause==='replay');
      if(!active){if(!layer.hidden)layer.hidden=true;return;}
      const key=s.id+'/'+s.round;
      if(key!==roundKey){last=lastSound=-Infinity;roundKey=key;previous=0;}
      layer.hidden=false;
      const age=now-raid.fireAt;
      if(age>=last && age-last<(quiet?120:33))return;
      last=age;
      const b=battle(raid,now);
      if(b.landed>previous && age-lastSound>175 && b.impact<120 && s.phase!=='paused'){
        cue('boom');lastSound=age;
      }
      previous=b.landed;
      const caption=age>=4170?(raid.won?'The crew beat the Kraken!':'The Kraken escaped!') :
        raid.hits ? b.landed+(b.landed===1?' hit':' hits')+(b.life?' · '+b.life+' more needed':' · Victory!') : 'No cannon fire this time';
      if(title.textContent!==caption)title.textContent=caption;
      bar.max=raid.target;bar.value=b.life;
      if(ctx)draw(raid,b,quiet);
    };
  }
  return {create,battle};
})();
if(typeof module==='object')module.exports=Kraken;
