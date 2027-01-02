import {doorwayPose,boardingPose,carCabin,drawEntrance,welcomeHome,balcony} from './life.mjs';
import {drawFleet,fleetPreview} from './fleet.mjs';
import {oriented} from './trips.mjs';
import {propertyArt} from './streets.mjs?v=11';
import {rects,sheets} from './sprites.mjs?v=11';
import {trafficPosition,clamp} from './world-model.mjs?v=11';
import {cityFraming,labelLayout,pointInPolygon} from './world-view.mjs?v=11';
const waveFrames=[0,1,2,3,4,5,2,3,4,5,2,3,4,5,6,0];
const tw=24,th=12,zh=24,TAU=Math.PI*2;
export const residentHeight=r=>r.isLearner?31.5:30;
export const project=(x,y,z=0)=>({x:(x-y)*tw,y:(x+y)*th-z*zh});
const P=(x,y,z=0)=>{const p=project(x,y,z);return [p.x,p.y]};
const shade=(c,f)=>{let h=c.replace('#','');if(h.length!==6)return c;let a=[0,2,4].map(i=>Math.max(0,Math.min(255,Math.round(parseInt(h.slice(i,i+2),16)*f))).toString(16).padStart(2,'0'));return '#'+a.join('')};
function poly(ctx,pts,fill,stroke=null,line=1){ctx.beginPath();pts.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();ctx.fillStyle=fill;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=line;ctx.stroke()}}
function line(ctx,pts,color,width=1){ctx.beginPath();pts.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.strokeStyle=color;ctx.lineWidth=width;ctx.lineCap='round';ctx.stroke()}
function ellipse(ctx,x,y,rx,ry,c,stroke=null,l=1){ctx.beginPath();ctx.ellipse(x,y,Math.max(.1,rx),Math.max(.1,ry),0,0,TAU);ctx.fillStyle=c;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=l;ctx.stroke()}}
function tile(ctx,x,y,w,d,color,z=0){poly(ctx,[P(x,y,z),P(x+w,y,z),P(x+w,y+d,z),P(x,y+d,z)],color)}
function box(ctx,b,{windows=true,shadow=true,roof=true}={}){
 let {x,y,w,d,h,color,roof:rc}=b;
 if(shadow)poly(ctx,[P(x+.2,y+.15),P(x+w+.6,y+.2),P(x+w+.6,y+d+.5),P(x+.2,y+d+.5)],'rgba(26,48,48,.14)');
 const front=[P(x,y+d),P(x+w,y+d),P(x+w,y+d,h),P(x,y+d,h)],side=[P(x+w,y),P(x+w,y+d),P(x+w,y+d,h),P(x+w,y,h)];
 const gradient=(pts,a,b)=>{const g=ctx.createLinearGradient(pts[3][0],pts[3][1],pts[0][0],pts[0][1]);g.addColorStop(0,a);g.addColorStop(1,b);return g};
 poly(ctx,front,gradient(front,shade(color,1.06),shade(color,.90)),'#52615b',.42);poly(ctx,side,gradient(side,shade(color,.85),shade(color,.69)),'#52615b',.42);
 const cap=Math.min(.11,h*.06);poly(ctx,[P(x,y+d+.018,h-cap),P(x+w,y+d+.018,h-cap),P(x+w,y+d+.018,h),P(x,y+d+.018,h)],shade(color,1.16));poly(ctx,[P(x+w+.018,y,h-cap),P(x+w+.018,y+d,h-cap),P(x+w+.018,y+d,h),P(x+w+.018,y,h)],shade(color,.99));

 poly(ctx,[P(x,y,h),P(x+w,y,h),P(x+w,y+d,h),P(x,y+d,h)],rc||shade(color,1.10),'#56696b',.40);
 if(windows){
  const rows=Math.max(1,Math.floor(h/.73)),cols=Math.max(1,Math.floor(w/.66)),scols=Math.max(1,Math.floor(d/.69));
  for(let k=0;k<rows;k++){let z=.26+k*(h-.21)/rows,wh=Math.min(.34,(h-.25)/rows*.52);
   for(let i=0;i<cols;i++){let l=x+w*(i+.18)/cols,r=x+w*(i+.72)/cols;poly(ctx,[P(l,y+d+.012,z),P(r,y+d+.012,z),P(r,y+d+.012,z+wh),P(l,y+d+.012,z+wh)],'#35687c','#a5cbd2',.65);line(ctx,[P(l,y+d+.015,z+wh),P(r,y+d+.015,z+wh)],'#d7eddb',.65);line(ctx,[P((l+r)/2,y+d+.02,z),P((l+r)/2,y+d+.02,z+wh)],'#a0c6c8',.5);line(ctx,[P(l-.04,y+d+.03,z-.025),P(r+.04,y+d+.03,z-.025)],shade(color,1.2),1.0)}
   for(let j=0;j<scols;j++){let a=y+d*(j+.18)/scols,c=y+d*(j+.72)/scols;poly(ctx,[P(x+w+.012,a,z),P(x+w+.012,c,z),P(x+w+.012,c,z+wh),P(x+w+.012,a,z+wh)],'#30576b','#8eb3bc',.65);line(ctx,[P(x+w+.015,a,z+wh),P(x+w+.015,c,z+wh)],'#b9d2d0',.55);line(ctx,[P(x+w+.025,(a+c)/2,z),P(x+w+.025,(a+c)/2,z+wh)],'#95b3b9',.5)}
  }
  let door=x+w*.46;poly(ctx,[P(door,y+d+.016,0),P(door+w*.18,y+d+.016,0),P(door+w*.18,y+d+.016,Math.min(.52,h*.68)),P(door,y+d+.016,Math.min(.52,h*.68))],'#6e6b54')
 }
 if(roof&&h>=2&&b.type!=='house')tile(ctx,x+.15,y+.15,Math.max(.15,w-.30),Math.max(.15,d-.30),shade(rc||color,1.11),h+.035)
}
function pitched(ctx,b){
 box(ctx,b,{roof:false});const {x,y,w,d,h,roof}=b,peak=h+.45+Math.min(w,d)*.25;
 poly(ctx,[P(x,y,h),P(x+w/2,y,peak),P(x+w/2,y+d,peak),P(x,y+d,h)],shade(roof,1.08),'#685c59',.55);
 poly(ctx,[P(x+w/2,y,peak),P(x+w,y,h),P(x+w,y+d,h),P(x+w/2,y+d,peak)],roof,'#685c59',.55);
 poly(ctx,[P(x,y+d,h),P(x+w/2,y+d,peak),P(x+w,y+d,h)],shade(roof,.91),'#685c59',.55);
 for(let j=.15;j<d;j+=.17){line(ctx,[P(x,y+j,h+.015),P(x+w/2,y+j,peak+.015)],shade(roof,.94),.55);line(ctx,[P(x+w/2,y+j,peak+.015),P(x+w,y+j,h+.015)],shade(roof,.88),.55)}
 for(let j=.1;j<w/2;j+=.25){let z=h+(peak-h)*j/(w/2);line(ctx,[P(x+j,y,z+.015),P(x+j,y+d,z+.015)],shade(roof,1.10),.55);line(ctx,[P(x+w-j,y,z+.015),P(x+w-j,y+d,z+.015)],shade(roof,1.03),.55)}
 line(ctx,[P(x+w/2,y,peak),P(x+w/2,y+d,peak)],shade(roof,1.22),1.4);
}
function tower(ctx,b,kind){
 const {x,y,w,d,h,color,roof}=b;
 if(kind==='kingdom'){
  const leg=w*.24;
  box(ctx,{...b,h:h*.70,color:'#a2c2cc',roof:'#7ca3b0'});
  for(const xx of [x,x+w-leg])box(ctx,{...b,x:xx,w:leg,h:h*.99,color:'#a4c1cb',roof:'#87b0b8'},{shadow:false,windows:true});
  const z=h*.70;
  poly(ctx,[P(x+leg,y+d,z),P(x+w-leg,y+d,z),P(x+w*.71,y+d,h*.80),P(x+w*.29,y+d,h*.80)],'#89acb8','#c5dadd',.7);
  const bridge=.23;
  poly(ctx,[P(x,y+d,h-bridge),P(x+w,y+d,h-bridge),P(x+w,y+d,h),P(x,y+d,h)],'#b4ced5','#668f9d',1.2);
  line(ctx,[P(x,y+d,h+.02),P(x+w,y+d,h+.02)],'#e5ece0',2);
  return
 }
 if(kind==='bitexco'){
  box(ctx,{...b,h:h*.76,color:'#86aebd',roof:'#6f92a2'});
  const narrow={...b,x:x+w*.14,y:y+d*.12,w:w*.72,d:d*.76,h:h,color:'#9cbbc6',roof:'#8eabb0'};box(ctx,narrow,{shadow:false});
  const p=project(x+w*1.18,y+d*.55,h*.60);ellipse(ctx,p.x,p.y,tw*.74,th*.53,'#bfcad0','#77929a',1.3);ellipse(ctx,p.x,p.y,tw*.45,th*.28,'#76978c');return
 }
 const count=kind==='landmark81'?5:kind==='empire'?4:kind==='faisaliah'?3:2;
 for(let i=0;i<count;i++){const f=i/(count-1),inset=(kind==='faisaliah'?.37:.30)*f;box(ctx,{...b,x:x+w*inset,y:y+d*inset,w:w*(1-2*inset),d:d*(1-2*inset),h:h*(.46+.54*f),color:shade(color,.91+.10*f),roof:shade(roof,1.05+f*.09)},{shadow:i===0})}
 const p=project(x+w*.5,y+d*.5,h);
 if(kind==='empire'||kind==='landmark81'){line(ctx,[[p.x,p.y],[p.x,p.y-zh*.63]],'#b9d7dd',2.5);ellipse(ctx,p.x,p.y-zh*.65,2,2,'#f5d88a')}
 if(kind==='faisaliah')ellipse(ctx,p.x,p.y+4,5,6,'#d5ae63','#ab8c5e',1);
}
function clockTower(ctx,b){
 const base={...b,h:b.h*.5};box(ctx,base);const top={...b,x:b.x+b.w*.24,y:b.y+b.d*.24,w:b.w*.52,d:b.d*.52,h:b.h*1.8,color:'#d5bd93',roof:'#687d77'};box(ctx,top,{shadow:false});const p=project(top.x+top.w*.5,top.y+top.d+.04,top.h-.28);ellipse(ctx,p.x,p.y,5,7,'#f9e7c2','#8a7350',1);line(ctx,[[p.x,p.y],[p.x+2,p.y-4]],'#4a5747',1.1);line(ctx,[[p.x,p.y],[p.x-2,p.y+1]],'#4a5747',1);const tip=project(top.x+top.w*.5,top.y+top.d*.5,top.h+.7);poly(ctx,[P(top.x,top.y,top.h),P(top.x+top.w,top.y+top.d,top.h),[tip.x,tip.y]],'#657c78');
}
function wheel(ctx,b){
 const p=project(b.x+b.w*.50,b.y+b.d*.58,2.3),g=project(b.x+b.w*.50,b.y+b.d*.58,.1);
 const r=40;line(ctx,[[g.x-19,g.y],[p.x,p.y],[g.x+19,g.y]],'#e2ded1',4);
 ctx.beginPath();ctx.arc(p.x,p.y,r,0,TAU);ctx.strokeStyle='#f0e9dd';ctx.lineWidth=3;ctx.stroke();
 for(let j=0;j<12;j++){let a=j*TAU/12,x=p.x+Math.cos(a)*r,y=p.y+Math.sin(a)*r;line(ctx,[[p.x,p.y],[x,y]],'#dce1d8',.7);ellipse(ctx,x,y,4,3,'#8cbac2','#f5f1df',1)}
 ellipse(ctx,p.x,p.y,4,4,'#d7dad3');ellipse(ctx,g.x,g.y,31,10,'rgba(33,55,55,.15)')
}
function stadium(ctx,b){
 let p=project(b.x+b.w*.5,b.y+b.d*.5,.4),rx=tw*(b.w+b.d)*.44,ry=th*(b.w+b.d)*.45;
 ellipse(ctx,p.x,p.y+12,rx+4,ry+3,'#4f77663b');ellipse(ctx,p.x,p.y+4,rx,ry,'#b0bdb3','#809087',1.5);
 for(let i=0;i<22;i++){const a=i*TAU/22,x=p.x+rx*.98*Math.cos(a),y=p.y+ry*.96*Math.sin(a);line(ctx,[[x,y+7],[x,y-2]],'#dce5d9',2.6)}
 ellipse(ctx,p.x,p.y-7,rx,ry,'#f0ebd9','#728f8d',1.7);ellipse(ctx,p.x,p.y-7,rx*.78,ry*.72,'#a7beb2','#849995',1.2);
 ellipse(ctx,p.x,p.y-7,rx*.60,ry*.55,'#66a46b','#cddbb3',1);for(let i=0;i<10;i++){const a=(.13+i*.077)*TAU;line(ctx,[[p.x+rx*.79*Math.cos(a),p.y-7+ry*.72*Math.sin(a)],[p.x+rx*.94*Math.cos(a),p.y-7+ry*.89*Math.sin(a)]],'#d4dcd0',.8)}
 line(ctx,[[p.x-rx*.48,p.y-7],[p.x+rx*.48,p.y-7]],'#fff3d1',1.3);ellipse(ctx,p.x,p.y-7,6,3.7,'#ffffff00','#fff3d1',1)
}
function drawBridge(ctx,b,world){
 const {x,y,w,d,h}=b;
 tile(ctx,x,y,w,d,'#788f8f',.12);
 const color=world.id==='london'?'#b2c3c5':'#b9d7d5';
 for(const dx of [.18,w-.50]){box(ctx,{x:x+dx,y:y-.10,w:.36,d:d+.20,h:world.id==='london'?1.7:1.38,color,roof:'#6e8d8f',type:'bridge'},{windows:world.id==='london',shadow:false})}
 for(const dy of [0,d]){line(ctx,[P(x+.36,y+dy,.9),P(x+w*.50,y+dy,.39),P(x+w-.32,y+dy,.9)],'#e5e8d6',1.4);
  for(let k=1;k<6;k++){const xx=x+.35+(w-.7)*k/6;line(ctx,[P(xx,y+dy,.14),P(xx,y+dy,.42+Math.abs(k-3)*.15)],'#d0ddcf',.75)}
 }
 if(world.id==='london'){line(ctx,[P(x+.52,y+d*.5,1.24),P(x+w-.33,y+d*.5,1.24)],'#91aeb3',3)}
}
function drawStatue(ctx,b){
 box(ctx,{...b,h:.6,color:'#c3c5aa',roof:'#a2b39b'},{windows:false,shadow:false});
 const p=project(b.x+b.w*.5,b.y+b.d*.5,1.44);
 poly(ctx,[[p.x-6,p.y+17],[p.x+6,p.y+17],[p.x+3,p.y-5],[p.x-4,p.y-5]],'#76ab99');ellipse(ctx,p.x,p.y-10,4,5,'#93c9b1');line(ctx,[[p.x+3,p.y-5],[p.x+9,p.y-19]],'#8fbdab',3);ellipse(ctx,p.x+9,p.y-20,2.8,3.1,'#f4d284');for(let i=0;i<5;i++)line(ctx,[[p.x,p.y-13],[p.x-6+i*3,p.y-17]],'#82b9a9',1.3)
}
function facade(ctx,b){
 pitched(ctx,b);const {x,y,w,d,h,type}=b;
 const p=project(x+w*.5,y+d+.025,h*.72);
 if(type==='market'){const trim={x:x+w*.35,y:y+d*.73,w:w*.3,d:d*.25,h:h+.42,color:'#e5c993',roof:'#aa6d54',type:'market'};pitched(ctx,trim);const cl=project(trim.x+trim.w*.5,trim.y+trim.d+.02,trim.h-.22);ellipse(ctx,cl.x,cl.y,3.5,4.5,'#f7e8be','#866b50',.8);line(ctx,[[cl.x,cl.y],[cl.x+1.5,cl.y-2.6]],'#675744',.7)}
 if(type==='post'){for(let j=0;j<4;j++){const a=project(x+w*(j+.5)/4,y+d+.02,h*.40);ctx.beginPath();ctx.ellipse(a.x,a.y,3,5,0,Math.PI,TAU);ctx.strokeStyle='#fff0d0';ctx.lineWidth=1.6;ctx.stroke()}}
}
// Distinct, softly lit city architecture with usable front doors. The door
// coordinates are the same ones used by the simulation, rather than decoration.
function entranceBuilding(c,b){
 const {x,y,w,d,h,type,color,roof}=b;
 const front=y+d+.035,doorX=b.entrance.x,doorW=type==='mall'?1.70:1.15,doorH=type==='mall'?1.65:1.48;
 const isMall=type==='mall',isMuseum=type==='museum',isSchool=type==='school',isCinema=type==='cinema';
 if(isMuseum||isSchool)pitched(c,b);else box(c,b,{windows:true});
 // Stone forecourt, three steps, door mat, display glass and warm doorway.
 tile(c,x-.13,y+d+.08,w+.26,.58,'#dbd0b6',.028);
 for(let j=0;j<3;j++)tile(c,doorX-doorW*.65,y+d+.10+j*.12,doorW*1.3,.12,shade('#d4ccb8',1-j*.035),.055-j*.012);
 const dLeft=doorX-doorW/2,dRight=doorX+doorW/2;
 function panel(l,r,z1,z2,color,stroke='#688a91'){poly(c,[P(l,front,z1),P(r,front,z1),P(r,front,z2),P(l,front,z2)],color,stroke,1.1)}
 panel(dLeft-.07,dRight+.07,0,doorH+.12,'#f3d8a8','#947c60');
 panel(dLeft,dRight,.02,doorH,'#193840','#5f7b79');
 panel(dLeft+.06,dLeft+.25,.09,doorH-.09,'#8eaeb2','#cbe6d8');
 panel(dRight-.25,dRight-.06,.09,doorH-.09,'#8eaeb2','#cbe6d8');
 line(c,[P(doorX,front,0),P(doorX,front,doorH)],'#b9d4ce',1);
 for(const [l,r] of [[x+.19,dLeft-.16],[dRight+.16,x+w-.19]])if(r-l>.18){
  panel(l,r,.17,Math.min(h*.65,1.28),isCinema?'#bd7e8f':'#5493a6','#dfd6b8');line(c,[P((l+r)/2,front,.17),P((l+r)/2,front,Math.min(h*.65,1.28))],'#bbd1ca',1);
  for(let k=0;k<3;k++)ellipse(c,...P(l+(r-l)*(k+.5)/3,front,.30),2.4,4.0,['#edb36d','#d0dc9c','#eab8b0'][k]);
 }
 const awnZ=Math.min(h-.24,doorH+.16);
 poly(c,[P(x+.12,front,awnZ+.13),P(x+w-.12,front,awnZ+.13),P(x+w-.10,front+.42,awnZ-.05),P(x+.10,front+.42,awnZ-.05)],isMall?'#82bbc5':isCinema?'#9f647b':isMuseum?'#d7be8b':'#d19a68','#667b73',.85);
 if(type==='shop')for(let k=0;k<Math.floor(w/.36);k+=2){let l=x+.12+k*.36,r=Math.min(x+w-.12,l+.32);poly(c,[P(l,front,awnZ+.13),P(r,front,awnZ+.13),P(r,front+.42,awnZ-.05),P(l,front+.42,awnZ-.05)],'#f4dbb1')}
 const sign=project(x+w*.51,front+.025,Math.min(h-.12,awnZ+.44));
 c.font='800 '+(isMall?11:8.5)+'px system-ui';c.textAlign='center';const width=Math.min(w*tw*.9,c.measureText(b.label).width+13);
 rounded(c,sign.x-width/2,sign.y-8,width,13,3,'#355e65','#d1e1ca');c.fillStyle='#fff6dc';c.save();c.translate(sign.x,sign.y+1.4);c.scale(Math.min(1,(width-5)/c.measureText(b.label).width),1);c.fillText(b.label,0,0);c.restore();
 if(isMall){
  // Rooftop atrium and glass skylights.
  for(let j=0;j<3;j++){const xx=x+.35+j*(w-.7)/3;const ww=(w-.85)/3;tile(c,xx,y+.35,ww,d-.7,'#93c5cb',h+.14);poly(c,[P(xx,y+d-.35,h),P(xx+ww,y+d-.35,h),P(xx+ww,y+d-.35,h+.14),P(xx,y+d-.35,h+.14)],'#6c9da9','#d0e4de',.6);poly(c,[P(xx+ww,y+.35,h),P(xx+ww,y+d-.35,h),P(xx+ww,y+d-.35,h+.14),P(xx+ww,y+.35,h+.14)],'#739eaa','#d0e4de',.6);for(let k=.25;k<d-.7;k+=.48)line(c,[P(xx,y+.35+k,h+.16),P(xx+(w-.85)/3,y+.35+k,h+.16)],'#e1eee5',1.1)}
  for(const xx of [x+.35,x+w-.35]){const q=project(xx,front+.50);ellipse(c,q.x,q.y,9,4,'#c2bdb0');ellipse(c,q.x,q.y-6,7,8,'#6ea67a');ellipse(c,q.x-2,q.y-9,4,5,'#9bc58b')}
 }
 if(isMuseum){for(let k=0;k<4;k++){let a=x+.25+(w-.5)*k/3;line(c,[P(a,front+.17,0),P(a,front+.17,Math.min(h-.2,1.28))],'#f4e3b4',4)}}
 if(isSchool){const q=project(x+w*.22,front+.20,h+.06);line(c,[[q.x,q.y],[q.x,q.y-20]],'#8b9b9a',1.6);poly(c,[[q.x,q.y-20],[q.x+16,q.y-17],[q.x+16,q.y-11],[q.x,q.y-13]],'#eaa66c')}
 if(isCinema){for(let k=0;k<6;k++){const q=project(x+.30+(w-.6)*k/5,front+.43,awnZ-.05);ellipse(c,q.x,q.y,1.8,1.8,'#fff2a3')}}
}
function mountain(c,b){
 const {x,y,w,d,h}=b;
 // Chunky sandstone cliffs, a recognizable flat top, layered slopes.
 const ridge=[P(x+.15,y+.35,0),P(x+w*.20,y+d*.08,h*.56),P(x+w*.36,y+d*.18,h),P(x+w*.68,y+d*.12,h),P(x+w*.83,y+d*.63,h*.97),P(x+w*.65,y+d*.88,h*.97),P(x+w*.2,y+d*.99,h*.30),P(x+w*.05,y+d,.06)];
 const face=c.createLinearGradient(ridge[3][0],ridge[3][1],ridge[6][0],ridge[6][1]);face.addColorStop(0,'#a9b5a4');face.addColorStop(.42,'#7e9690');face.addColorStop(1,'#446f65');poly(c,ridge,face,'#71877e',1);
 poly(c,[P(x+w*.36,y+d*.18,h),P(x+w*.68,y+d*.12,h),P(x+w*.83,y+d*.63,h*.97),P(x+w*.65,y+d*.88,h*.97)],'#afbc9b','#9cac94',.9);
 for(let j=0;j<9;j++){const f=j/9,xx=x+w*(.32+f*.32),yy=y+d*(.23+f*.64);line(c,[P(xx,yy,h*.96),P(xx-w*.14,yy+.3,h*.70),P(xx-w*.22,yy+.5,h*.30)],j%2?'#829e8f':'#bbc4a7',1.4)}
 for(let j=0;j<18;j++){const f=j/18,q=project(x+w*(.07+f*.32),y+d*f,h*.17);ellipse(c,q.x,q.y,8,5,j%2?'#668e63':'#87a774')}
}
function propertyBuilding(c,b){
 const {x,y,w,d,h,tier,color,roof}=b,front=y+d+.035;
 // Connected landscaped parcel, real entrance and distinct architecture.
 tile(c,x-.25,y-.25,w+.5,d+.85,'#8eb47b',.01);
 for(const [xx,yy] of [[x+.10,front+.36],[x+w-.12,front+.36]]){const p=project(xx,yy);ellipse(c,p.x,p.y,7,4,'#466d48');ellipse(c,p.x,p.y-4,6,7,'#6da16a');ellipse(c,p.x-2,p.y-7,3,4,'#a9cb86')}
 if(tier==='apartment'){
  box(c,b);tile(c,x+.12,y+.12,w-.24,d-.24,'#789d9b',h+.10);
  for(let f=1;f<=3;f++){const z=h*f/4;for(let i=0;i<2;i++){
   const l=x+w*(.12+i*.46),r=l+w*.27;
   poly(c,[P(l,front,z),P(r,front,z),P(r,front+.3,z-.05),P(l,front+.3,z-.05)],'#d4dccc','#678d8c',.75);
   line(c,[P(l,front+.30,z+.24),P(r,front+.30,z+.24)],'#dcebdd',1.5);
   for(let j=0;j<4;j++){const xx=l+(r-l)*j/3;line(c,[P(xx,front+.3,z-.04),P(xx,front+.3,z+.24)],'#9fb7ae',.8)}
  }}
 }else if(tier==='villa'){
  pitched(c,b);const L={...b,x:x+w*.06,y:y+.08,w:w*.31,d:d*.49,h:h*.76};box(c,L,{windows:true,shadow:false});
  tile(c,x+.12,front+.08,w*.33,.45,'#ccb38c',.055);for(let i=0;i<3;i++)line(c,[P(x+.14+i*w*.1,front+.02,.72),P(x+.14+i*w*.1,front+.47,.72)],'#835e42',1.2);
  line(c,[P(x+.10,front+.48,.73),P(x+w*.40,front+.48,.73)],'#8a6245',2.2);
 }else{
  // Mansion: symmetrical wings, a classical portico and illuminated pool.
  pitched(c,b);for(const xx of [x+.12,x+w*.72]){const wing={...b,x:xx,y:y+.15,w:w*.24,d:d*.83,h:h*.80,color:'#e6d0aa',roof, type:'house'};pitched(c,wing)}
  const mid=x+w*.50;
  poly(c,[P(mid-.62,front,1.47),P(mid+.62,front,1.47),P(mid+.79,front+.62,1.39),P(mid-.79,front+.62,1.39)],'#d7bd92','#8c8062',1.2);
  for(const xx of [mid-.64,mid+.64])line(c,[P(xx,front+.56,.06),P(xx,front+.56,1.4)],'#fbf0ce',4);
  tile(c,x+w*.74,front+.18,w*.24,.63,'#e7e1c7',.035);
  tile(c,x+w*.76,front+.22,w*.20,.51,'#64babb',.06);line(c,[P(x+w*.77,front+.27,.07),P(x+w*.94,front+.27,.07)],'#cdeded',1.4);
 }
 const door=b.entrance?.x??x+w*.52,dw=tier==='mansion'?.38:.35,dh=tier==='apartment'?.66:.72;
 const panel=(l,r,z1,z2,col)=>poly(c,[P(l,front,z1),P(r,front,z1),P(r,front,z2),P(l,front,z2)],col,'#d9c6a0',1);
 panel(door-dw,door+dw,0,dh,'#2b5155');panel(door-dw+.07,door+dw-.07,.07,dh-.08,'#739da1');
 line(c,[P(door,front+.015,.07),P(door,front+.015,dh-.08)],'#d6e1c5',1);
 tile(c,door-.48,front+.01,.96,.6,'#ded4b4',.04);
 const label=project(door,front+.03,dh+.15);c.font='700 7px system-ui';c.textAlign='center';c.fillStyle='#244e4e';
 if(b.id==='community-home')c.fillText('RESIDENCE',label.x,label.y);
}
function drawBuilding(ctx,b,world,ownership){
 const t=b.type;
 if(b.property)propertyBuilding(ctx,b);
 else if(b.indoor)entranceBuilding(ctx,b);
 else if(t==='mountain')mountain(ctx,b);
 else if(['kingdom','bitexco','empire','tower','landmark81','faisaliah'].includes(t))tower(ctx,b,t);
 else if(t==='cathedral'){pitched(ctx,b);for(const xx of [b.x,b.x+b.w-.33]){const tower={...b,x:xx,y:b.y+b.d-.65,w:.35,d:.55,h:3.3,color:'#dfa788',roof:'#ae6a59'};box(ctx,tower,{shadow:false});poly(ctx,[P(xx,b.y+b.d-.65,3.3),P(xx+.35,b.y+b.d-.65,3.3),P(xx+.175,b.y+b.d-.4,4.0)],'#aa6455');}}
 else if(t==='clock')clockTower(ctx,b);
 else if(t==='wheel')wheel(ctx,b);
 else if(t==='bridge')drawBridge(ctx,b,world);
 else if(t==='statue')drawStatue(ctx,b);
 else if(t==='stadium')stadium(ctx,b);
 else if(t==='fort'){
  box(ctx,b);for(const [dx,dy] of [[0,0],[b.w-.4,0],[0,b.d-.4],[b.w-.4,b.d-.4]])box(ctx,{...b,x:b.x+dx,y:b.y+dy,w:.4,d:.4,h:b.h+.4,color:'#d2a97b',roof:'#b18b62'},{windows:false,shadow:false});
 }
 else if(t==='market'||t==='post')facade(ctx,b);
 else if(t==='house'||t==='waterfront')pitched(ctx,b);
 else box(ctx,b);
 if(b.id&&ownership?.[b.id]){
  const p=project(b.x+b.w*.46,b.y+b.d*.9,b.h+.32);ellipse(ctx,p.x,p.y,4.2,4.2,ownership[b.id]==='mine'?'#f7d364':'#8ccdb3','#fff7d7',1.3);
 }
 if(t==='station'){const p=project(b.x+b.w*.5,b.y+b.d+.035,b.h*.66);ctx.fillStyle='#f5e9c4';ctx.font='700 8px system-ui';ctx.textAlign='center';ctx.fillText('STATION',p.x,p.y)}
}
function tree(ctx,t){
 const p=project(t.x,t.y),x=p.x,y=p.y;
 ellipse(ctx,x+4,y+2,10,4,'rgba(40,65,40,.17)');
 if(t.kind==='palm'){line(ctx,[[x,y],[x+1,y-15],[x-2,y-29]],'#ac865c',3);for(let j=0;j<6;j++)line(ctx,[[x-.6,y-j*4.5],[x+1.6,y-j*4.5]],'#886f4e',.6);
 for(let i=0;i<18;i++){let a=i*TAU/8;ctx.save();ctx.translate(x-2,y-29);ctx.rotate(a);const g=ctx.createLinearGradient(0,0,19,2);g.addColorStop(0,'#467944');g.addColorStop(1,i%2?'#7bab63':'#96c77a');ctx.beginPath();ctx.moveTo(0,0);ctx.quadraticCurveTo(11,-6,21,2);ctx.quadraticCurveTo(13,7,0,0);ctx.fillStyle=g;ctx.fill();line(ctx,[[0,0],[12,1],[20,2]],'#5e8d53',.55);ctx.restore()}ellipse(ctx,x-1,y-29,4.3,3.4,'#619d6c')}
 else{line(ctx,[[x,y],[x,y-18]],'#967954',3);ellipse(ctx,x-4,y-21,10,12,'#59986c');ellipse(ctx,x+7,y-20,9,10,'#639d70');ellipse(ctx,x,y-30,10,10,'#81b77b');ellipse(ctx,x-3,y-33,6,5,'#a6cf99')}
}
function drawVehicle(ctx,v,theme,index){
 const p=project(v.x,v.y,.03),len=v.bus?1.32:.60,wd=v.bus?.39:.30,tall=v.bus?.91:.37,f=[v.dx,v.dy],r=[-v.dy,v.dx];
 if(r[0]+r[1]<0){r[0]*=-1;r[1]*=-1}const pt=(a,b,z=0)=>P(v.x+a*f[0]+b*r[0],v.y+a*f[1]+b*r[1],z);
 const color=v.color||(v.bus?theme.bus:['#e9bc64','#70ada8','#d78e80','#9caccd'][index%4]);
 ellipse(ctx,p.x+1,p.y+2,v.bus?24:14,v.bus?7:5,'rgba(22,55,58,.18)');
 poly(ctx,[pt(-len,-wd),pt(len,-wd),pt(len,wd),pt(-len,wd)],shade(color,.72));
 poly(ctx,[pt(-len,wd),pt(len,wd),pt(len,wd,tall),pt(-len,wd,tall)],shade(color,.82));poly(ctx,[pt(len,-wd),pt(len,wd),pt(len,wd,tall),pt(len,-wd,tall)],shade(color,.89));
 poly(ctx,[pt(-len,-wd,tall),pt(len,-wd,tall),pt(len,wd,tall),pt(-len,wd,tall)],color,'#466b70',.7);
 poly(ctx,[pt(len*.37,-wd*.85,tall+.01),pt(len*.74,-wd*.85,tall+.01),pt(len*.74,wd*.85,tall+.01),pt(len*.37,wd*.85,tall+.01)],'#d2e4da');
 for(const a of [-len*.66,len*.65]){const q=pt(a,wd+.015,.08);ellipse(ctx,q[0],q[1],v.bus?5:3.4,v.bus?4:3,'#283a43');ellipse(ctx,q[0],q[1],1.7,1.5,'#b0c1be')}

 if(v.bus){
  poly(ctx,[pt(-len,wd+.012,.24),pt(len,wd+.012,.24),pt(len,wd+.012,.30),pt(-len,wd+.012,.30)],'#ffe1a3');
  const end=(v.dx+v.dy)>0?len:-len;
  poly(ctx,[pt(end,-wd+.045,.38),pt(end,wd-.045,.38),pt(end,wd-.045,.81),pt(end,-wd+.045,.81)],'#244c63','#d1e5dc',.75);
  for(const sign of [-1,1])ellipse(ctx,...pt(end,sign*.25,.19),1.9,1.45,'#fff5bc');
 }
 if(v.bus)for(let i=0;i<4;i++){const a=-len*.85+i*len*.42;poly(ctx,[pt(a,wd+.01,tall*.38),pt(a+len*.32,wd+.01,tall*.38),pt(a+len*.32,wd+.01,tall*.84),pt(a,wd+.01,tall*.84)],'#c5e3dd')}
 if(v.door){ctx.save();ctx.globalAlpha*=v.door;poly(ctx,[pt(-.2,wd+.025,0),pt(.37,wd+.025,0),pt(.37,wd+.025,tall*.87),pt(-.2,wd+.025,tall*.87)],'#203c46');line(ctx,[pt(.36,wd+.035,0),pt(.36,wd+.035,tall*.87)],'#ffe8ad',1.5);tile(ctx,v.x+.05,v.y+.39,.32,.33,'#cdd6ca',.04);ctx.restore()}
}
const cityFleet={
 hcmc:[61,62,61,67,66],nyc:[60,61,60,62,60],capetown:[67,61,66,67,62],
 london:[68,62,68,66,61],riyadh:[66,67,61,66,62]
};
// Each bus and car has matching front and rear artwork. A horizontal
// reflection switches the isometric axis while preserving upright windows.
export function trafficSprite(v,city,index){
 const away=v.dx+v.dy<0;
 const front=v.bus?54+(city==='london'?1:city==='nyc'?2:0):cityFleet[city][index%5];
 return {art:front+(away?3:0),flip:Math.abs(v.dy)>Math.abs(v.dx)};
}
function transit(c,v,w,index,arrival=false){
 const {art,flip}=trafficSprite(v,w.id,index),a=sprite(art);
 if(!a){drawVehicle(c,v,w.theme,index);return}
 const p=project(v.x,v.y);
 const width=v.bus?(arrival?85:74):43,height=width*a.height/a.width;

 c.save();c.translate(p.x,p.y);c.scale(flip?-1:1,1);
 ellipse(c,1,0,width*.50,width*.145,'#17334b38');
 stamp(c,a,-width*.5,-height+width*.177,width,height);
 if(arrival&&v.door>.01){
  c.save();c.globalAlpha*=v.door;c.transform(1,.5,0,1,0,0);
  const dx=w.id==="london"?-8:3,dh=height*.36;
  rounded(c,dx,-dh+3,Math.max(1,12*v.door),dh,1.2,'#253943','#f6c27b');
  line(c,[[dx,-1],[dx+12*v.door,-1]],'#fff1ae',1.2);c.restore();
 }
 c.restore();
}
function drawBoat(c,v){
 const a=v.asset||{tier:v.tier},dx=v.dx??(v.east?0:v.dir),dy=v.dy??(v.east?v.dir:0);
 const p=project(v.x,v.y,.035),length=a.tier==='boat'?1.22:a.tier==='ferry'?1:.7;
 if(v.moving!==false){
  const wake=(d,b)=>P(v.x-dx*d+dy*b,v.y-dy*d-dx*b);
  for(const sign of [-1,1])for(let i=0;i<4;i++){
   const d=length*(.58+i*.39),f=sign*(.31+i*.115);
   line(c,[wake(d,f),wake(d+.34,f*1.37)],['#e6ffffe0','#e6ffff9a','#e6ffff77','#e6ffff4a'][i],1.9-i*.26);
  }
 }
 drawFleet(c,a,p,{dx,dy});
}
function airfield(c,w){
 const swap=w.river==='north',edge=swap?52:46;
 const slab=(u,v,du,dv,color)=>swap?tile(c,edge+v,u,dv,du,color):tile(c,u,edge+v,du,dv,color);
 const point=(u,v)=>swap?P(edge+v,u):P(u,edge+v);
 slab(9,.38,34,5.68,'#829880');
 slab(10,.36,32,5.2,'#babeb5');
 slab(10,.36,32,.18,'#f6e4b7');
 for(let j=11;j<42;j+=1.5)slab(j,.54,.025,2.1,'#899d99');
 slab(11,2.62,30,2.71,'#465963');
 for(const v of [2.8,5.14]){
  slab(11.17,v,29.66,.04,'#e5e4cd');
  for(let i=11.25;i<41;i+=1.38){
   const [x,y]=point(i,v);ellipse(c,x,y,1.7,1.4,'#fef6b4','#ffcb6655',1.7);
  }
 }
 for(let i=13;i<39;i+=1.38)slab(i,3.955,.76,.09,'#fff6dd');
 for(const i of [11.6,39.3])for(let j=0;j<7;j++)slab(i,3+j*.295,1.03,.145,'#f3eee4');
 const [x,y]=point(18,1.95);
 ellipse(c,x,y,35,17.5,'#305b60','#f9cf72',2);
 ellipse(c,x,y,28,14,'#427777','#fff8e1',1);
 for(const i of [-1,1])line(c,[[x+i*8,y-7],[x+i*8,y+7]],'#fffaea',3.6);
 line(c,[[x-8,y],[x+8,y]],'#fffaea',3.6);
 for(let u=20;u<40;u+=3){
  slab(u,.76,1.95,1.37,'#a4afa6');
  slab(u,.74,1.96,.048,'#fef0b3');
 }
}
function terminals(c,w,queue){
 const cape=w.river==='north';
 function building(p,tier){
  const q=project(p.x,p.y);
  queue.push({depth:p.x+p.y,draw:()=>drawFleet(c,{tier},q)});
 }
 building(oriented(w,false,13.7,cape?53.5:47.5),'tower');
 if(w.river){
  const east=w.river==='east';
  building(oriented(w,true,(east?w.ys:w.xs)[3]+4.27,east?52.77:46.77),'marina');
 }
}
// The river bends behind the towers. The cape has a wider bay beyond
// its mountain. The northern ridge is also visible on landmark close-ups.
function hinterland(c,w){
 const desert=w.id==='riyadh',cape=w.id==='capetown';
 if(!desert){
  const coast=cape?-6.2:-2.15;
  const bank=i=>coast+(cape?1.65:.78)*Math.sin(i*.22)+Math.cos(i*.34)*.27;
  const bankPoints=(offset)=>Array.from({length:84},(_,n)=>P(n-19,bank(n-19)+offset));
  const bay=(offset,color)=>poly(c,[P(-19,-34),P(64,-34),...bankPoints(offset).reverse()],color);
  bay(.33,cape?'#d8cb97':'#98b993');bay(.21,'#c8e0b7');bay(.04,'#8cd7cd');bay(-.38,w.theme.water);
  for(let i=0;i<460;i++){
   const x=-16+(i*3.817)%76,y=bank(x)-.65-(i*4.27)%13,q=project(x,y);
   ellipse(c,q.x,q.y,3+i%15,.32+i%4*.14,i%3?'#faffee5c':'#0b709c19');
  }
  if(!cape){
   const land=bankPoints(-6.6);
   poly(c,[P(-19,-34),P(64,-34),...land.reverse()],'#85ac89','#efe4bb',3);
   for(let k=0;k<35;k++){
    const i=k*2.2-15,q=project(i,bank(i)-8.5);
    const art=sprite(w.id==='london'?[7,16][k%2]:w.id==='nyc'?[6,15][k%2]:[0,1,2,15][k%4]);
    if(art){const h=67+k%5*12;c.save();c.globalAlpha=.85;stamp(c,art,q.x-35,q.y-h,76,h);c.restore()}
   }
  }else{
   const q=project(-5.65,11.4);
   const g=c.createRadialGradient(q.x,q.y,65,q.x,q.y,337);
   g.addColorStop(0,'#405f3d');g.addColorStop(.56,'#6b8c52');g.addColorStop(1,'#7ca36200');
   c.fillStyle=g;c.fillRect(q.x-340,q.y-340,680,680);
  }
 }else{
  for(let n=0;n<4;n++){
   const pts=[];
   for(let k=-24;k<88;k++)pts.push(P(k,-14+3*n+1.35*Math.sin((k+3*n)*.23)));
   poly(c,[P(-24,-28),P(88,-28),...pts.reverse()],['#d3ae78','#e6c389','#caa370','#dfbd86'][n]);
   line(c,pts,'#efdaa0',2.2);
  }
 }
}

function drawGround(ctx,w,progress){
 const {theme,xs,ys,size}=w,desert=w.id==='riyadh';
 const road=theme.road,paving=desert?'#f0d4ad':w.id==='london'?'#dbcab3':w.id==='nyc'?'#cdcfc8':'#e7dabb';
 // Continuous base and water planes keep edge tiles seamless when zoomed.
 tile(ctx,-18,-18,96,88,theme.grass);
 for(let i=0;i<4600;i++){
  const x=(i*39.271)%82-11,y=(i*27.177)%72-10,p=project(x,y);
  ellipse(ctx,p.x,p.y,1+i%5,.6+i%3,desert?'#b7834824':'#456d3923');
 }
 hinterland(ctx,w);
 const east=w.river==='east',north=w.river==='north';
 if(east||north){
  const place=(u,v,w,d,col)=>east?tile(ctx,u,v,w,d,col):tile(ctx,v,u,d,w,col);
  const edge=east?53:47,len=east?5:30;
  place(edge,-25,len,108,theme.water);
  for(let z=0;z<6;z++)place(edge+z*.12,-25,.135,108,'rgba(22,96,119,'+(.17-z*.025)+')');
  for(let i=0;i<480;i++){
   const q=project(...(east?[53.3+(i*1.313)%4.5,(i*7.277)%74-12]:[(i*7.277)%77-11,47.32+(i*1.313)%16]));
   ellipse(ctx,q.x,q.y,1+(i%13),.33+i%3*.2,i%3?'#f3ffed42':'#0a819a2a');
  }
  for(const u of east?[edge-.8,edge+5]:[edge-.8]){
   place(u,-14,.8,82,'#cbb699');
   place(u,-14,.12,82,'#f9e6c2');
   place(u+.71,-14,.1,82,'#f8eddb');
   for(let j=-12;j<67;j+=.43)place(u+.1,j,.6,.018,'#ab977f');
  }
  for(let k=0;k<5;k++){
   const v=(east?ys:xs)[k]+2.6;
   place(edge,v,1.4,.65,'#ab8660');
   for(let j=0;j<9;j++)place(edge+.16*j,v,.118,.65,'#d6ac77');
  }
 }
 // Small parcels with clipped hedges, setts, lawns and courtyards.
 for(const b of w.buildings){
  if(b.type==='statue'){const p=project(b.x+.35,b.y+.35);ellipse(ctx,p.x,p.y,40,20,'#d8d2a5');ellipse(ctx,p.x,p.y,34,16,'#8db87c');continue}
  if(['mountain','bridge'].includes(b.type))continue;
  const pad=b.indoor?.24:.12;
  tile(ctx,b.x-pad,b.y-pad,b.w+pad*2,b.d+pad*2,shade(paving,.84));
  tile(ctx,b.x-pad+.04,b.y-pad+.04,b.w+pad*2-.08,b.d+pad*2-.08,paving);
  if(b.indoor){
   const d=b.plaza.y-b.entrance.y-.32;
   if(d>.25){
    tile(ctx,b.x-.15,b.entrance.y,b.w+.3,d,desert?'#d9bd8d':'#91be72');
    for(let k=0;k<2;k++)for(let j=.24;j<d-.05;j+=.29){
     const q=project(b.x+.06+k*(b.w-.12),b.entrance.y+j);
     ellipse(ctx,q.x,q.y,5,2.8,'#43664c');ellipse(ctx,q.x,q.y-2,4.5,3.5,'#5f924e');ellipse(ctx,q.x-1,q.y-3.2,3,2,'#95bf63');
     if(j%1<.4)ellipse(ctx,q.x,q.y-4,1.5,1.4,k?'#ffafac':'#fff199');
    }
    if(b.tier==='mansion'&&d>1){
     tile(ctx,b.x+b.w*.63,b.entrance.y+.23,b.w*.27,d-.36,'#fcf3dd');
     tile(ctx,b.x+b.w*.63+.11,b.entrance.y+.34,b.w*.27-.22,d-.58,'#47b7c4');
    }
   }
  }
 }
 for(const p of w.parks){
  tile(ctx,p.x-.10,p.y-.10,p.w+.2,p.d+.2,'#689658');
  tile(ctx,p.x,p.y,p.w,p.d,theme.park);
  for(let j=.15;j<p.d;j+=.67)tile(ctx,p.x+.04,p.y+j,p.w-.08,Math.min(.34,p.d-j),'#e0f8b317');
  tile(ctx,p.x+p.w*.44,p.y,.12*p.w,p.d,'#e9cda1');
  tile(ctx,p.x,p.y+p.d*.51,p.w,.47,'#ecd5b1');
  for(let j=.16;j<p.w-.1;j+=.28){
   const q=project(p.x+j,p.y+.18);
   ellipse(ctx,q.x,q.y,5,2.6,'#466949');ellipse(ctx,q.x,q.y-2.7,4.4,3,'#96bc61');ellipse(ctx,q.x+1,q.y-4,1.8,1.6,j%1>.4?'#fda7a0':'#ffefb0');
  }
  if(p.kind==='garden'){
   for(let i=0;i<Math.min(12,progress.gardens*2+2);i++){
    const q=project(p.x+.23+i%3*.26,p.y+.65+Math.floor(i/3)*.32);
    ellipse(ctx,q.x,q.y,4,3,'#54743f');ellipse(ctx,q.x,q.y-3,3,3,i%2?'#ffbd5e':'#fba3bd');
   }
  }
 }
 const pitch=w.places.find(p=>p.action==='football')?.point;
 if(pitch){
  const {x,y}=pitch;
  tile(ctx,x-1.48,y-.92,2.96,1.84,'#639d62');
  for(let i=0;i<4;i++)tile(ctx,x-1.4+i*.70,y-.87,.35,1.74,'#74b76f');
  line(ctx,[P(x-1.39,y-.83),P(x+1.39,y-.83),P(x+1.39,y+.83),P(x-1.39,y+.83),P(x-1.39,y-.83)],'#f8f4dd',1.15);
  line(ctx,[P(x,y-.83),P(x,y+.83)],'#f6f8db',1.05);
  const a=project(x,y);ellipse(ctx,a.x,a.y,9,5,'#ffffff00','#faffe5',1.1);
  for(const xx of [x-1.39,x+1.39])line(ctx,[P(xx,y-.32),P(xx,y-.32,.55),P(xx,y+.32,.55),P(xx,y+.32)],'#fcf9e5',1.8);
 }
 for(const p of w.paths){
  let d=p.plaza.y-p.point.y;
  if(d<=0)continue;
  tile(ctx,p.point.x-.38,p.point.y,.76,d,paving);
  for(let j=0;j<d;j+=.4)tile(ctx,p.point.x-.34,p.point.y+j,.68,.019,'#b8ab96');
 }
 // Draw complete streets in layers. The carriageway stops at the last
 // intersection, with one bridge to a turning loop on the other bank.
 for(const [r,col] of [[1.37,shade(paving,.75)],[1.32,paving],[.78,'#faf2db'],[.72,road]]){
  for(const x of xs)tile(ctx,x-r,ys[0]-r,2*r,ys.at(-1)-ys[0]+2*r,col);
  for(const y of ys)tile(ctx,xs[0]-r,y-r,(east&&y===ys[1]?61:xs.at(-1))-xs[0]+2*r,r*2,col);
  if(east){
   const p=project(61,ys[1]);ellipse(ctx,p.x,p.y,36*(r+.42),18*(r+.42),col);
  }
 }
 if(east){const p=project(61,ys[1]);ellipse(ctx,p.x,p.y,14,7,'#f2e2b7');ellipse(ctx,p.x,p.y,11,5,theme.park)}
 for(const x of xs)for(const y of ys){
  for(let m=0;m<2;m++){
   const length=m?ys[ys.indexOf(y)+1]-y:xs[xs.indexOf(x)+1]-x;
   const slab=(a,b,u,v,col)=>m?tile(ctx,x+b,y+a,v,u,col):tile(ctx,x+a,y+b,u,v,col);
   for(let j=1.62;j<length-1.58;j+=.93)slab(j,-.021,.46,.042,w.id==='nyc'?'#f7d079':'#edf0d6');
   for(let j=1.37;j<length-1.33;j+=.50)for(const k of [-1,1]){
    slab(j,k===1?.8:-1.31,.018,.51,'#938e782f');
    slab(j,k===1?.69:-.72,.45,.023,'#394a5150');
   }
   for(const sign of [-1,1]){
    const index=m?ys.indexOf(y):xs.indexOf(x);
    if((sign<0&&index===0)||(sign>0&&index===5&&!(east&&!m&&y===ys[1])))continue;
    for(let i=0;i<6;i++)slab(sign-.203,-.649+.224*i,.406,.116,'#fffbe9');
    slab(sign*1.42,-.6,.04,1.2,'#fffbe9bb');
   }
  }
 }
 airfield(ctx,w);
 for(const b of w.bays){
  tile(ctx,b.x-.87,b.y-.15,1.74,.30,'#5663695c');
  for(const d of [-.88,.88])tile(ctx,b.x+d,b.y-.14,.028,.3,'#fef5d0');
 }
 for(const x of xs)for(const y of ys){
  const p=project(x+1.45,y-1.43);
  line(ctx,[[p.x,p.y],[p.x,p.y-17]],'#385653',1.2);
  ellipse(ctx,p.x,p.y-17.8,1.9,2.6,'#fff1b2','#39605d',.8);
 }
 for(const b of w.buildings){
  if(b.type==='bridge'||b.type==='mountain')continue;
  const v=Math.min(1.36,b.h*.25);
  poly(ctx,[P(b.x,b.y),P(b.x+b.w,b.y),P(b.x+b.w+v,b.y+.2),P(b.x+b.w+v,b.y+b.d+.12),P(b.x+v,b.y+b.d+.12),P(b.x,b.y+b.d)],'#222c4428');
 }
}
function bg(ctx,w,h,world,light){
 ctx.fillStyle=world.theme.grass;ctx.fillRect(0,0,w,h);
}

function cfill(c,x,y,w,h,color){c.fillStyle=color;c.fillRect(x,y,w,h)}
function rounded(c,x,y,w,h,r,color,stroke=null){c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=color;c.fill();if(stroke){c.strokeStyle=stroke;c.lineWidth=1;c.stroke()}}
function ownerRide(c,r,parked=false){
 const a=parked?r.asset:r.tripVehicle;if(!a)return;
 return drawFleet(c,a,project(r.x,r.y),r.roadDirection||r);
}
export function renderAssetPreview(canvas,a){
 if(a.kind==='vehicle')return fleetPreview(canvas,a);
 const c=canvas.getContext('2d'),W=canvas.width,H=canvas.height;c.clearRect(0,0,W,H);
 const bg=c.createLinearGradient(0,0,0,H);bg.addColorStop(0,'#c7e1dc');bg.addColorStop(.55,'#e8efcf');bg.addColorStop(1,'#abc795');c.fillStyle=bg;c.fillRect(0,0,W,H);
 ellipse(c,W*.76,H*.20,24,24,'#fff3c6aa');poly(c,[[0,H*.50],[W*.16,H*.30],[W*.38,H*.49],[W*.66,H*.28],[W,H*.50],[W,H],[0,H]],'#a1c5aa');
 c.save();c.translate(W*.49,H*.70);
 if(a.kind==='home'){
  const images=loadSheets(),i=propertyArt[a.id.split(':').at(-1)],pic=sprite(i,images);
  if(pic){
   const height=H*.77,width=pic.width/pic.height*height;
   ellipse(c,0,24,width*.57,19,'#1c50372e');
   stamp(c,pic,-width/2,-height+36,width,height);c.restore();return;
  }
  if(i!=null&&!images[Math.floor(i/9)].complete)images[Math.floor(i/9)].addEventListener('load',()=>renderAssetPreview(canvas,a),{once:true});
  const dimensions=a.tier==='apartment'?[2.8,2.6,3.3]:a.tier==='villa'?[3.8,2.5,2]:[4.8,3.0,2.65],w=dimensions[0],d=dimensions[1],h=dimensions[2];
  c.scale(W/300*1.10,W/300*1.10);c.translate(-(w-d)*tw*.5,-(w+d)*th*.45);
  tile(c,-.7,-.7,w+1.4,d+1.7,'#80af78');tile(c,-.7,d+.8,w+1.4,.45,'#d8cfb0');
  propertyBuilding(c,{x:0,y:0,w,d,h,color:a.color,roof:a.roof,tier:a.tier,entrance:{x:w*.52,y:d+.08},property:true,id:a.id});
  tree(c,{x:-.4,y:d+.5,kind:'tree'});tree(c,{x:w+.44,y:.20,kind:'tree'});
 }c.restore();
}
function activitySet(c,p,w){
 const k=p.action,offset=k==='bakery'||k==='book'||k==='cafe'||k==='garden'?.53:0;const a=project(p.prop?.x??p.point.x-offset,p.prop?.y??p.point.y-offset),x=a.x,y=a.y;
 c.save();c.translate(x,y);c.scale(.57,.57);
 if(k==='bakery'){
  ellipse(c,0,-9,34,12,'#26403c22');
  rounded(c,-30,-36,60,23,4,'#935633','#664e3b');rounded(c,-32,-39,64,8,2,'#ead6ac');
  line(c,[[-30,-36],[-30,-70]],'#6b6b58',3);line(c,[[30,-36],[30,-70]],'#6b6b58',3);
  poly(c,[[-34,-71],[32,-71],[38,-58],[-40,-58]],'#f6dfb2','#8a6751',1);
  for(let i=0;i<6;i++)poly(c,[[-34+i*11,-71],[-29+i*11,-71],[-34+i*13,-58],[-40+i*13,-58]],'#bd6350');
  for(let j=0;j<5;j++){ellipse(c,-22+10*j,-40,5,3.4,'#bc783a','#f8ca79',.8);line(c,[[-24+10*j,-42],[-21+10*j,-40]],'#f4dc9e',1)}
  rounded(c,-22,-32,44,12,2,'#654936');c.font='bold 8px system-ui';c.textAlign='center';c.fillStyle='#fff6d9';c.fillText('BAKERY',0,-23);
 }else if(k==='book'||k==='bench'){
  ellipse(c,0,-4,25,8,'#38563a25');rounded(c,-22,-20,44,8,3,'#a97950','#74583b');rounded(c,-22,-30,44,8,2,'#bb8e62');line(c,[[-18,-12],[-18,-2]],'#61766a',3);line(c,[[18,-12],[18,-2]],'#61766a',3);
  if(k==='book'){rounded(c,-24,-57,48,23,2,'#c18b62','#79583c');for(let i=0;i<7;i++)rounded(c,-21+i*6,-54,4,14,1,['#e0b263','#6c94b2','#bb6f62'][i%3]);c.font='bold 8px system-ui';c.textAlign='center';c.fillStyle='#fff1d1';c.fillText('BOOKS',0,-59);}
 }else if(k==='garden'){
  rounded(c,-28,-17,56,17,5,'#9e7a50','#d3b786');for(let i=0;i<5;i++){ellipse(c,-21+i*10,-12,5,5,'#60936a');ellipse(c,-21+i*10,-20,4,4,['#edbe65','#dd8193','#e8d8b5'][i%3]);ellipse(c,-21+i*10,-20,1.8,1.8,'#f9e7ab')}
 }else if(k==='cafe'){
  ellipse(c,0,-3,28,10,'#23463f22');ellipse(c,0,-17,19,8,'#c79a67','#7a6549',1);line(c,[[0,-17],[0,-3]],'#7e715c',3);line(c,[[0,-25],[0,-54]],'#7e715c',2);
  poly(c,[[-29,-43],[0,-64],[29,-43],[0,-33]],'#e9b36b','#c59559',1);poly(c,[[0,-64],[0,-33],[-11,-37],[-19,-43]],'#f8d6a3');for(const dx of [-8,7]){rounded(c,dx-3,-23,6,5,2,'#fcf5da');ellipse(c,dx,-23,3,1.3,'#906237')}
 }else if(k==='busstop'){
  line(c,[[-19,0],[-19,-47]],'#536d72',3);line(c,[[17,0],[17,-47]],'#536d72',3);rounded(c,-25,-52,47,7,3,'#80adb4','#4e7477');rounded(c,-19,-43,36,38,2,'#b8ded646','#82a7a9');rounded(c,-14,-14,28,6,2,'#b4875f');c.fillStyle='#f6e9d4';c.font='bold 8px system-ui';c.textAlign='center';c.fillText('BUS STOP',0,-55);
 }else if(k==='cycle'){drawFleet(c,{tier:'bicycle',paint:'gold'},{x:-4,y:-4});drawFleet(c,{tier:'bicycle',paint:'jade'},{x:24,y:-10},{dx:-1,dy:0})}
 c.restore();
}
function drawAction(c,r,p,h,t,reduce){
 const action=r.action,x=p.x,y=p.y;const phase=reduce?0:Math.sin(t*3);
 if(action==='football'){const q=x+25+phase*17;const yy=y+6-Math.abs(phase)*13;ellipse(c,q,yy,5.6,5.6,'#f9f5e9','#475b56',1);poly(c,[[q-2,yy-3],[q+2,yy-4],[q+4,yy],[q,yy+3],[q-3,yy+1]],'#59696a')}
 if(action==='book'){const yy=y-h*.31;poly(c,[[x-13,yy],[x,yy+4],[x+13,yy],[x+13,yy-11],[x,yy-7],[x-13,yy-11]],'#fcf0c9','#8a7049',1.1);line(c,[[x,yy-7],[x,yy+4]],'#6f654d',1);for(let i=0;i<2;i++){line(c,[[x-10,yy-8+i*3],[x-3,yy-5+i*3]],'#a39474',.7);line(c,[[x+3,yy-5+i*3],[x+10,yy-8+i*3]],'#a39474',.7)}}
 if(action==='garden'){const q=x+13,yy=y-h*.33;rounded(c,q,yy,13,9,3,'#78a8b8','#426e83');line(c,[[q+13,yy+3],[q+20,yy+7+phase*2]],'#5695af',3);c.beginPath();c.arc(q+1,yy+2,5,Math.PI*.8,Math.PI*1.8);c.strokeStyle='#4d869a';c.lineWidth=1.8;c.stroke();if(!reduce)for(let i=0;i<5;i++){let f=(t*2+i*.2)%1;ellipse(c,q+20+f*7,yy+9+f*15,1.1,1.8,'#94d7ef')}}
 if(action==='bakery'){const q=x+12,yy=y-h*.30;ellipse(c,q,yy,8,5.2,'#d9954b','#9b6336',1);for(let i=0;i<3;i++)line(c,[[q-4+i*4,yy-3],[q-2+i*4,yy-1]],'#fff0c5',1.1)}
 if(action==='cafe'){const q=x+12,yy=y-h*.32;rounded(c,q,yy,9,9,2,'#fff1d0','#8d7b61');ellipse(c,q+4.5,yy,4.2,1.7,'#9c683a');c.beginPath();c.arc(q+9,yy+4,3,Math.PI*1.5,Math.PI*.5);c.strokeStyle='#b9a27e';c.stroke();if(!reduce)line(c,[[q+4,yy-3],[q+3+phase,yy-7],[q+5,yy-11]],'#ffffffbb',1.3)}
}
let atlas;
function loadSheets(){
 if(!atlas)atlas=sheets.map(name=>{const im=new Image();im.src='assets/city-art/'+name+'.webp';return im});
 return atlas;
}
function sprite(i,images=atlas){
 const im=images?.[Math.floor(i/9)];
 if(!im?.complete||!im.naturalWidth)return null;
 const [x,y,width,height]=rects[i];
 return {im,x,y,width,height};
}
function stamp(c,s,x,y,width,height){
 c.drawImage(s.im,s.x,s.y,s.width,s.height,x,y,width,height);
}
const doorUV=[[.24,.94],[.24,.93],[.21,.93],[.24,.94],[.21,.94],[.22,.94],[.25,.94],[.204,.94],[.23,.93],[.235,.929],[.211,.925],[.368,.908],[.296,.936],[.27,.935],[.26,.935]];
export function spriteBounds(b){
 const p=project(b.x+b.w/2,b.y+b.d/2);
 let width=(b.w+b.d)*tw*.97,height=width*(rects[b.art]?.[3]||1)/(rects[b.art]?.[2]||1);
 if(b.type==='mountain'){width=590;height=287}
 else if(b.type==='statue'){width=55;height=104}
 else if(b.type==='landmark81'){width=123;height=277}
 else if(b.type==='clock'){width=83;height=219}
 else if(b.type==='empire'||b.type==='kingdom'||b.type==='faisaliah'||b.type==='bitexco'){
  height=Math.max(186,b.h*39);width=height*rects[b.art][2]/rects[b.art][3];
 }else if(b.indoor){
  const q=project(b.entrance.x,b.entrance.y),[u,v]=doorUV[b.art-27];
  width=Math.min(width,Math.max(117,b.w*49));
  height=width*rects[b.art][3]/rects[b.art][2];
  return {x:q.x-u*width,y:q.y-v*height,width,height};
 }else if(b.art!=null){
  height=Math.min(height,(b.h*31+width*.52)*1.14);
  if(b.type==='house'&&b.d>b.w*1.75){width=b.w*55;height=width}
 }
 return {x:p.x-width/2,y:p.y+Math.min((b.w+b.d)*th*.49,width*.245)-height,width,height};
}
// Include the tallest skyline and mountain, even above the ground diamond.
export function overviewBounds(w){
 const rects=w.buildings.map(spriteBounds);
 const left=Math.min(-w.size.y*tw,...rects.map(b=>b.x))-32;
 const right=Math.max(w.size.x*tw,...rects.map(b=>b.x+b.width))+32;
 const top=Math.min(0,...rects.map(b=>b.y))-42;
 const bottom=Math.max((w.size.x+w.size.y)*th,...rects.map(b=>b.y+b.height))+50;
 return {x:(left+right)/2,y:(top+bottom)/2,width:right-left,height:bottom-top};
}
function softLight(c,x,y,r,inside){
 const g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,inside);g.addColorStop(1,'#ffc25600');
 c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2);
}
// Buildings keep their silhouette during tracking. Open a small soft window
// only where the tracked character is actually behind the foreground layer.
function reveal(renderer,c,q,alpha,bounds,paint){
 if(alpha<.01||!q){paint(c);return}
 const {x,y,width,height}=bounds;
 const local=renderer.aperture??=typeof OffscreenCanvas!=='undefined'?new OffscreenCanvas(1,1):document.createElement('canvas');
 const rate=1.6,W=Math.ceil(width*rate)+12,H=Math.ceil(height*rate)+12;
 if(local.width<W)local.width=W;if(local.height<H)local.height=H;
 const ctx=local.getContext('2d');ctx.clearRect(0,0,W,H);ctx.save();
 ctx.scale(rate,rate);ctx.translate(3-x,3-y);paint(ctx);
 ctx.restore();
 // Work in aperture pixels so the focus stays aligned at any zoom.
 const u=(q.x+3-x)*rate,v=(q.y+3-y)*rate,r=47*rate;
 ctx.save();ctx.globalCompositeOperation='destination-out';
 const g=ctx.createRadialGradient(u,v,20*rate,u,v,r);
 g.addColorStop(0,'rgba(0,0,0,'+alpha*.965+')');g.addColorStop(1,'rgba(0,0,0,0)');
 ctx.fillStyle=g;ctx.fillRect(u-r,v-r,r*2,r*2);ctx.restore();
 c.drawImage(local,0,0,W,H,x-3,y-3,W/rate,H/rate);
}
function sparkle(c,p,t){
 for(let i=0;i<11;i++){
  const f=(t*.85+i/11)%1,x=p.x+Math.sin(i*17)*(11+22*f),y=p.y-15-45*f,s=Math.sin(f*Math.PI)*(1.4+i%3);
  poly(c,[[x,y-s*1.55],[x+s*.35,y-s*.32],[x+s,y],[x+s*.35,y+s*.3],[x,y+s*1.55],[x-s*.32,y+s*.32],[x-s,y],[x-s*.33,y-s*.3]],i%3?'#ffe688':'#fffddd');
 }
}
function frontDepth(w,r){
 let depth=r.x+r.y+.08;
 for(const b of w.buildings){
  if((r.x>=b.x&&r.x<=b.x+b.w&&r.y>=b.y+b.d&&r.y<=b.y+b.d+1.1)||
     (r.y>=b.y&&r.y<=b.y+b.d&&r.x>=b.x+b.w&&r.x<=b.x+b.w+1.1))
   depth=Math.max(depth,b.depth+.04);
 }
 return depth;
}
function grade(c,w,W,H,sim,light,reduce,tracking){
 const twilight=sim.dayMode==='auto'?Math.max(0,1-Math.abs(sim.clock-1070)/105):0;
 const night=Math.max(0,(.70-light)*.90);
 if(night>0){
  c.fillStyle='rgba(20,37,90,'+night+')';c.fillRect(0,0,W,H);
  c.save();c.translate(W/2-this.cx*this.zoom,H/2-this.cy*this.zoom);c.scale(this.zoom,this.zoom);
  c.globalAlpha=Math.min(1,night*2.2);
  for(const b of w.buildings){
   if(!b.indoor)continue;
   const p=project(b.entrance.x,b.entrance.y,.62);
   softLight(c,p.x,p.y,33,'#ffca5ca8');
   ellipse(c,p.x,p.y+10,9,2,'#ffdb8b77');
  }
  for(const x of w.xs)for(const y of w.ys){
   const p=project(x+1.45,y-1.43,.74);softLight(c,p.x,p.y,22,'#ffbe4088');ellipse(c,p.x,p.y,2,2,'#fff2b4');
  }
  c.restore();
 }
 if(twilight){c.fillStyle='rgba(255,150,64,'+.18*twilight+')';c.fillRect(0,0,W,H)}
 if(tracking){
  const g=c.createRadialGradient(W*.5,H*.45,H*.22,W*.5,H*.45,Math.max(W,H)*.61);
  g.addColorStop(0,'#3f5d4800');g.addColorStop(1,'#1530343b');c.fillStyle=g;c.fillRect(0,0,W,H);
 }
}

export class WorldRenderer{
 constructor(canvas,companion,assets){this.buildingCache=new Map();this.sheets=loadSheets();this.veils=new WeakMap();this.landmarkArt={};for(const [type,file] of [['landmark81','landmark81.png'],['mountain','table-mountain.png']]){const im=new Image();im.src='assets/city-art/'+file;this.landmarkArt[type]=im}this.canvas=canvas;this.ctx=canvas.getContext('2d');this.companion=companion;this.assets=assets;this.cache=null;this.hit=[];this.cx=60;this.cy=340;this.zoom=1;this.frame=0}
 resize(w,h){const ratio=Math.min(2,window.devicePixelRatio||1);const W=Math.round(w*ratio),H=Math.round(h*ratio);if(this.canvas.width!==W||this.canvas.height!==H){this.canvas.width=W;this.canvas.height=H;this.frame=0}}
 groundFor(w,progress){
  const key=w.id+':'+progress.gardens+':'+this.sheets.slice(0,2).every(i=>i.complete);if(this.cache?.key===key)return this.cache.canvas;
  const ox=w.size.y*tw+310,oy=510,gw=(w.size.x+w.size.y)*tw+750,gh=(w.size.x+w.size.y)*th+740;const c=typeof OffscreenCanvas!=='undefined'?new OffscreenCanvas(gw,gh):document.createElement('canvas');c.width=gw;c.height=gh;const ctx=c.getContext('2d');ctx.translate(ox,oy);
  drawGround(ctx,w,progress);this.cache={key,canvas:c,ox,oy};return c;
 }
 buildingSprite(b,w,ownership){
  const key=b.x+':'+b.y+':'+b.type+':'+(ownership[b.id]||'');
  if(this.buildingCache.has(key))return this.buildingCache.get(key);
  const projected=[P(b.x,b.y),P(b.x+b.w,b.y),P(b.x,b.y+b.d),P(b.x+b.w,b.y+b.d)];
  const loX=Math.floor(Math.min(...projected.map(p=>p[0]))-70),hiX=Math.ceil(Math.max(...projected.map(p=>p[0]))+70),loY=Math.floor(Math.min(...projected.map(p=>p[1]))-Math.max(b.h*zh+75,140)),hiY=Math.ceil(Math.max(...projected.map(p=>p[1]))+60);
  const raster=1.5,ww=Math.ceil((hiX-loX)*raster),hh=Math.ceil((hiY-loY)*raster);
  const cv=typeof OffscreenCanvas!=='undefined'?new OffscreenCanvas(ww,hh):document.createElement('canvas');cv.width=ww;cv.height=hh;
  const cc=cv.getContext('2d');cc.scale(raster,raster);cc.translate(-loX,-loY);drawBuilding(cc,b,w,ownership);const result={cv,x:loX,y:loY,w:ww/raster,h:hh/raster};this.buildingCache.set(key,result);return result;
 }
 draw(sim,{camera='wide',follow=null,labels=true,reduce=false,ownership={},outfits={},progress={gardens:0},wave={},expression=null,zoomFactor=1,pan=null}={}){
  const c=this.ctx,C=this.canvas,W=C.width,H=C.height,w=sim.world,light=sim.daylight;
  bg(c,W,H,w,light);
  const worldWidth=(w.size.x+w.size.y)*tw+160,worldHeight=(w.size.x+w.size.y)*th+130;
  const base=cityFraming(W,H,worldWidth,worldHeight),target=sim.active.find(r=>r.id===follow),buildingFocus=typeof follow==='string'&&follow.startsWith('building:')?w.buildings.find(b=>b.label===follow.slice(9)):null,arrival=camera==='cinematic'&&sim.arrival&&follow==='arrival',tracking=camera!=='wide'&&(target||arrival||buildingFocus);
  const station=w.station.point;
  const aim=buildingFocus&&spriteBounds(buildingFocus),moving=target?.motion==='walk'||target?.traveling;
  const focusTarget=arrival?{x:station.x-.5,y:station.y-.3}:target;
  const detail=target?.transfer?198:target?.doorPhase?(target.inside?279:232):target?.voyage?(408+target.z*17):arrival?402:target?.greet||target?.joy?292:target?.traveling?384:398;
  const frameW=aim?Math.max(335,aim.width*1.55):detail;
  const frameH=aim?Math.max(294,aim.height*1.48+45):detail*.69;
  const zoom=(tracking?Math.min(W/(W<H?frameW*.76:frameW),H/frameH):base)*zoomFactor;
  let t=aim?{x:aim.x+aim.width*.5,y:aim.y+aim.height*.5}:tracking?project(focusTarget.x,focusTarget.y,focusTarget.voyage?focusTarget.z+1.12:focusTarget.inside?1.92:focusTarget.doorPhase?1.25:.76):pan||{x:W<H*.90?0:(w.size.x-w.size.y)*tw*.5,y:(w.size.x+w.size.y)*th*(W<H*.90?.43:.48)};
  const residence=tracking&&target?.inside?w.buildings.find(b=>b.property&&b.id===target.inside):null;
  const windowSeat=residence&&balcony(residence,spriteBounds(residence));
  if(windowSeat)t={x:windowSeat.x,y:windowSeat.y-6};
  if(aim&&buildingFocus.type==='mountain'){t.y+=38;t.x+=28}
  if(tracking&&moving&&target?.roadDirection&&!target.doorPhase&&!target.transfer&&!reduce){
   const d=project(target.roadDirection.dx,target.roadDirection.dy);t.x+=d.x*.72;t.y+=d.y*.72;
  }
  const dt=Math.min(.12,Math.max(.001,sim.time-(this.lastTime??0)))||.016;
  const frameTime=sim.paused?1/60:dt;this.lastTime=sim.time;
  const changed=this.shot!==follow;this.shot=follow;
  if(changed)this.since=sim.time;
  const elapsed=sim.time-(this.since??0);
  if(!reduce&&camera==='cinematic'&&!tracking&&!pan){
   t=project(23+3*Math.sin(sim.time*.066),17+1.15*Math.cos(sim.time*.096));
  }
  const goal=zoom*(camera==='cinematic'&&!tracking&&!pan&&!reduce?(W<H?1.26:1.65):1);
  const cut=!this.frame++||reduce||pan&&!tracking;
  const travel=cut?1:1-Math.exp(-frameTime*(elapsed<1.25?2.65:5.4));
  this.cx+=(t.x-this.cx)*travel;this.cy+=(t.y-this.cy)*travel;
  this.zoom+=(goal-this.zoom)*(cut?1:1-Math.exp(-frameTime*(elapsed<.36?1.25:2.8)));
  c.save();c.translate(W/2-this.cx*this.zoom,H/2-this.cy*this.zoom);c.scale(this.zoom,this.zoom);
  this.buildingHits=[];const screen=p=>({x:W/2+(p.x-this.cx)*this.zoom,y:H/2+(p.y-this.cy)*this.zoom});
  const g=this.groundFor(w,progress);c.drawImage(g,-this.cache.ox,-this.cache.oy);
  // All foreground objects share a single ordered scene; buildings occlude
  // residents behind their front corner, and paw/wing equipment follows sprite.
  const queue=[];
  const inFrame=(x,y,width,height)=>x+width>this.cx-W/(2*this.zoom)&&x<this.cx+W/(2*this.zoom)&&y+height>this.cy-H/(2*this.zoom)&&y<this.cy+H/(2*this.zoom);
  const q=windowSeat?{x:windowSeat.x,y:windowSeat.y-10}:tracking&&target&&!target.inside&&!target.voyage?project(target.x,target.y,.57):null;
  const trackedDepth=residence?residence.depth+.1:target?frontDepth(w,target):0;
  for(const b of w.buildings){
   const bounds=spriteBounds(b),{x,y,width,height}=bounds;
   if(!inFrame(x-58,y-92,width+116,height+158))continue;
   const art=sprite(b.art,this.sheets),im=this.landmarkArt[b.type];
   const isPainted=!!art||!!im?.naturalWidth;
   const [a,d,e,f]=[project(b.x,b.y),project(b.x+b.w,b.y),project(b.x+b.w,b.y+b.d),project(b.x,b.y+b.d)];
   const roofHeight=b.h*zh+(b.type==='house'?12:0);
   const shape=isPainted?
    [[.03,.22],[.45,0],[.96,.17],[.98,.86],[.54,1],[.025,.86]].map(([u,v])=>({x:x+u*width,y:y+v*height})):
    [{x:a.x,y:a.y-roofHeight},{x:d.x,y:d.y-roofHeight},{x:d.x,y:d.y},{x:e.x,y:e.y},{x:f.x,y:f.y},{x:f.x,y:f.y-roofHeight}];
   const behind=q&&target.placeId!==b.id&&b.depth>trackedDepth&&(pointInPolygon(q.x,q.y,shape)||target.traveling&&[-14,14].some(dx=>pointInPolygon(q.x+dx,q.y,shape)));
   const fade=this.veils.get(b)||0,alpha=reduce||this.frame===1?Number(!!behind):fade+(Number(!!behind)-fade)*(1-Math.exp(-10*frameTime));this.veils.set(b,alpha);
   this.buildingHits.push({building:b,shape:shape.map(screen)});
   queue.push({depth:b.depth,draw:()=>{
    if(isPainted){
     reveal(this,c,q,alpha,bounds,cc=>art?stamp(cc,art,x,y,width,height):cc.drawImage(im,x,y,width,height));
    }else{
     const a=this.buildingSprite(b,w,ownership);
     reveal(this,c,q,alpha,{x:a.x,y:a.y,width:a.w,height:a.h},cc=>cc.drawImage(a.cv,a.x,a.y,a.w,a.h));
    }
    if(b.indoor){
     const door=sim.active.find(r=>r.placeId===b.id&&(r.doorPhase==='enter'||r.doorPhase==='exit'));
     if(door)drawEntrance(c,b,bounds,art,door,project(b.entrance.x,b.entrance.y),stamp);
     if(b.property){
      const guest=target?.inside===b.id?target:sim.active.find(r=>r.inside===b.id&&r.homeTime<4.65)||sim.active.find(r=>r.inside===b.id);
      if(guest){
       const clips=wave[guest.speciesId],time=guest.homeTime||0;
       const frame=clips?.[reduce?3:waveFrames[Math.floor(time*8)%waveFrames.length]]||this.assets.get(guest.speciesId);
       welcomeHome(c,b,bounds,guest,(x,y,height)=>{
        if(frame)this.companion.draw(c,guest.speciesId,frame,{x,y,height,state:'wave',time,equipment:outfits[guest.id]||{},reducedMotion:reduce,detail:'low'});
       },reduce);
      }
     }
    }
   }});
  }
  this.buildingHits.sort((a,b)=>a.building.depth-b.building.depth);
  terminals(c,w,queue);
  for(const tr of w.trees){
   if(w.river==='north'?tr.x>52.35&&tr.y>9&&tr.y<43:tr.y>46.35&&tr.x>9&&tr.x<43)continue;
   if(w.river){
    const east=w.river==='east',edge=east?tr.x:tr.y,v=east?tr.y:tr.x;
    if(Math.abs(edge-(east?52.8:46.8))<1.2&&Math.abs(v-(east?w.ys:w.xs)[3]-4.27)<1.4)continue;
   }
   const p=project(tr.x,tr.y),art=sprite(tr.art,this.sheets),height=tr.scale*(tr.art===26?55:44),width=art?height*art.width/art.height:37,x=p.x-width/2,y=p.y-height;
   if(!inFrame(x,y,width,height+10))continue;
   queue.push({depth:tr.depth+.05,draw:()=>{
    ellipse(c,p.x+4,p.y+1,width*.38,height*.092,'#123b3436');
    if(!art){tree(c,tr);return}
    const margin=target?.traveling||target?.transfer?18:4;
    const behind=q&&tr.depth>trackedDepth&&Math.abs(q.x-p.x)<width*.45+margin&&q.y>y-margin&&q.y<p.y+margin;
    const prev=this.veils.get(tr)||0,alpha=reduce||this.frame===1?Number(!!behind):prev+(Number(!!behind)-prev)*(1-Math.exp(-16*frameTime));this.veils.set(tr,alpha);
    // A small tree should clear the entire vehicle, including its wheels.
    if((target?.traveling||target?.transfer)&&alpha>.01){
     c.save();c.globalAlpha=1-.88*alpha;stamp(c,art,x,y,width,height);c.restore();
    }else reveal(this,c,q,alpha,{x,y,width,height},cc=>stamp(cc,art,x,y,width,height));
   }});
  }
  for(const p of w.features){
   const a=sprite(p.art,this.sheets),q=project(p.x,p.y);
   if(a&&inFrame(q.x-50,q.y-82,100,94))queue.push({depth:p.x+p.y,draw:()=>{
    ellipse(c,q.x,q.y,p.scale*21,p.scale*6,'#15392e30');stamp(c,a,q.x-p.scale*24,q.y-p.scale*45,48*p.scale,47*p.scale);
   }});
  }
  for(let i=0;i<18;i++){
   const car=reduce?trafficPosition(w,i,0):sim.traffic?.[i]||trafficPosition(w,i,sim.time);
   const p=project(car.x,car.y);if(!inFrame(p.x-50,p.y-56,100,94))continue;
   if(sim.busView&&Math.hypot(sim.busView.x-car.x,sim.busView.y-car.y)<2.7)continue;
   queue.push({depth:car.x+car.y,draw:()=>{
    transit(c,car,w,i);
   }});
  }
  if(w.river){
   if(w.river==='east')for(let i=0;i<4;i++){
    const v={x:((reduce?0:sim.time)*.51+i*15)%60-6,y:-5.7+Math.sin(i)*.84,tier:i%2?'launch':'ferry',dir:1,east:false};
    queue.push({depth:v.x+v.y,draw:()=>drawBoat(c,v)});
   }
   const east=w.river==='east';
   // Separate the long-distance ferry lane from the yacht berths.
   for(let j=0;j<5;j++){
    const l=((reduce?0:sim.time)*.84+j*12)%60-4;
    const v={x:east?57.18:52-l,y:east?52-l:51.4,dir:-1,east,tier:j%2?'ferry':'launch'};
    if(east&&Math.abs(v.y-w.ys[1])<1.32)continue;
    queue.push({depth:v.x+v.y,draw:()=>drawBoat(c,v)});
   }
  }
  if(sim.busView){const v=sim.busView;queue.push({depth:v.x+v.y,draw:()=>{c.save();c.globalAlpha=v.opacity;transit(c,v,w,0,true);c.restore()}})}
  for(const p of w.props)queue.push({depth:p.prop.x+p.prop.y,draw:()=>activitySet(c,p,w)});
  this.hit=[];
  if(tracking&&target?.voyage&&target.z>0){
   // Aerial perspective sits above the roofs and below the tracked craft.
   queue.push({depth:199,draw:()=>{
    c.save();c.globalAlpha=Math.min(.26,target.z*.028);
    c.fillStyle='#c0e5f6';c.fillRect(this.cx-W/this.zoom,this.cy-H/this.zoom,2*W/this.zoom,2*H/this.zoom);
    c.restore();
   }});
  }
  for(const r of sim.active){
   if(r.moored){
    const m=r.moored,q=project(m.x,m.y);
    queue.push({depth:m.x+m.y,draw:()=>{
     c.save();c.globalAlpha=Math.min(1,m.left*.6);
     drawFleet(c,m.asset,q,m);c.restore();
    }});
   }
   if(r.parkedVehicle&&!r.transfer&&(!r.traveling||r.onHire))queue.push({depth:r.parkedVehicle.x+r.parkedVehicle.y,draw:()=>ownerRide(c,r.parkedVehicle,true)});
   if(r.voyage){
    const a=r.voyage.asset,water=a.domain==='water';
    const p=project(r.x,r.y,r.z),foot=project(r.x,r.y),depth=r.z>.1?200+r.z:r.x+r.y;
    if(r.z>.1)queue.push({depth:r.x+r.y-.1,draw:()=>ellipse(c,foot.x+3*r.z,foot.y+r.z,30-r.z,10-r.z*.35,'#15344538')});
    queue.push({depth,draw:()=>{
     if(water)drawBoat(c,{...r,asset:a});
     else{
      if(a.tier==='plane'&&r.z>4&&r.moving&&!reduce){
       const d=project(r.dx,r.dy),l=Math.hypot(d.x,d.y),vx=d.x/l,vy=d.y/l;
       c.save();c.globalAlpha=Math.min(.62,(r.z-4)*.10);
       for(const side of [-1,1]){
        const point=k=>[p.x-vx*k+side*vy*12,p.y-18-vy*k-side*vx*12];
        const g=c.createLinearGradient(...point(22),...point(109));
        g.addColorStop(0,'#ffffff');g.addColorStop(1,'#ffffff00');
        line(c,[point(22),point(109)],g,2.2);
       }
       c.restore();
      }
      drawFleet(c,a,p,r,reduce?null:r.time);
     }
     const aim=screen({x:p.x,y:p.y-18});
     this.hit.push({...aim,id:r.id,r:Math.max(12,(water?29:37)*this.zoom),depth});
    }});
    continue;
   }
   let a=this.assets.get(r.speciesId);if(!a||r.inside)continue;const p=project(r.x,r.y);if(!inFrame(p.x-45,p.y-68,90,98))continue;
   const door=r.doorPhase&&w.buildings.find(b=>b.id===r.placeId);
   const depth=door?door.depth+.09:frontDepth(w,r);
   if(door)Object.assign(p,project(door.entrance.x,door.entrance.y));
   queue.push({depth,draw:()=>{
    const h=residentHeight(r),frames=wave[r.speciesId],art=r.greet>0&&frames?.length?
     (frames[reduce?3:waveFrames[Math.min(15,Math.floor((1.9-r.greet)*16/1.9))]]||a):
     (r===target&&expression||a);
    c.save();
    const actor=(x,y,height,state='idle',facing=r.facing,detail='low')=>
     this.companion.draw(c,r.speciesId,art,{x,y,height,state,time:state==='walk'?(r.stride??r.time):r.greet>0?1.9-r.greet:r.time,facing,equipment:outfits[r.id]||{},reducedMotion:reduce,detail});
    const transfer=r.transfer,car=r.tripVehicle?.tier==='car';
    const seat=transfer?ownerRide(c,r.parkedVehicle,true):r.traveling?ownerRide(c,r):null;
    const driver=(x,y,h)=>actor(x,y,h,'idle',seat.away?-1:1);
    if(transfer&&seat){
     const pos=boardingPose(r,p,seat,h,reduce);
     if(car)carCabin(c,seat,pos.open,pos.seated,driver);
     c.save();c.globalAlpha*=pos.alpha;
     actor(pos.x,pos.y,pos.h,'idle',pos.facing);c.restore();
     if(car&&pos.open>.01)carCabin(c,seat,pos.open,pos.seated,driver,true);
    }else if(r.traveling&&car&&seat){
     if(r===target||this.zoom>1.1)carCabin(c,seat,0,1,driver);
    }else{
     const pose=r.doorPhase?doorwayPose(r,p,h,reduce):{x:seat?.x??p.x,y:seat?.y??p.y,h:seat?h*.85:h,alpha:1};
     c.globalAlpha*=pose.alpha;
     actor(pose.x,pose.y,pose.h,r.joy>0?'celebrate':r.motion,r.facing,r===target?'high':'low');
    }
    if(!reduce&&(r.joy>0||r.greet>0&&r.arrivalAge===1))sparkle(c,p,r.time);
    if(!r.doorPhase&&!r.traveling&&!transfer){c.save();c.translate(p.x,p.y);c.scale(.75,.75);drawAction(c,r,{x:0,y:0},h/.75,r.time,reduce);c.restore()}
    c.restore();
    this.hit.push({id:r.id,x:W/2+(p.x-this.cx)*this.zoom,y:H/2+(p.y-h*.45-this.cy)*this.zoom,r:Math.max(8*Math.min(2,window.devicePixelRatio||1),h*.50*this.zoom),depth});
   }})
  }
  queue.sort((a,b)=>a.depth-b.depth);for(const o of queue)o.draw();
  c.restore();
  // No labels or tap targets on creatures fully obscured by foreground roofs.
  this.hit=this.hit.filter(h=>h.id===follow||!this.buildingHits.some(b=>b.building.depth>h.depth&&pointInPolygon(h.x,h.y,b.shape)));
  const visible=new Set(this.hit.map(h=>h.id));
  grade.call(this,c,w,W,H,sim,light,reduce,tracking);
  if(labels){
   // Names are anchored near the actual sprite, not staggered across the sky.
   // Low zoom uses a restrained font and a strict collision budget. A hidden
   // label is always available by tapping its character or the resident list.
   const dpr=Math.min(2,window.devicePixelRatio||1),scale=this.zoom;
   const focused=sim.active.find(r=>r.id===follow),wide=scale/dpr<.60,small=W/dpr<600;
   const font=(wide?(small?11:12):14)*dpr,candidates=[];
   c.font='700 '+font+'px system-ui';
   for(const [order,r] of sim.active.entries()){
    if(r.inside||!visible.has(r.id))continue;
    const selected=r.id===follow,h=residentHeight(r),q=screen(project(r.x,r.y,r.z||0));if(!selected&&h*scale<7*dpr)continue;q.y-=(r.voyage?(r.voyage.asset.tier==='boat'?44:59):r.traveling?(r.tripVehicle?.tier==='car'?30:42):h)*scale;
    const text=r.name,priority=(selected?100:0)+(r.greet>0?30:0)+(r.doorPhase?20:0)+(r.isLearner?4:0);
    candidates.push({x:q.x,y:q.y,w:c.measureText(text).width+8*dpr,h:font+3*dpr,text,priority,order,selected});
   }
   for(const [order,b] of w.buildings.filter(b=>b.indoor).entries()){
    const r=focused?.inside===b.id?focused:null;
    if(r){const pt=b.property?balcony(b,spriteBounds(b)):null;
     const q=screen(pt?{x:pt.x,y:pt.y-33}:project(b.entrance.x,b.entrance.y,1.0)),text=r.name+(b.property?' · home':' · inside');candidates.push({x:q.x,y:q.y,w:c.measureText(text).width+10*dpr,h:font+5*dpr,text,priority:110,order,selected:true,inside:true})}
   }
   const placed=labelLayout(candidates,{width:W,height:H,dpr,top:small?78:62,bottom:small?116:76,limit:tracking?(small?3:6):wide?(small?6:13):16});
   for(const q of placed){
    c.textAlign='center';c.textBaseline='middle';
    const x=q.x+q.w/2,y=q.y+q.h/2;
    if(q.selected){rounded(c,q.x,q.y,q.w,q.h,4*dpr,q.inside?'#254b5ce8':'#214a40ef');c.fillStyle='#fff5dd';c.fillText(q.text,x,y)}
    else {c.lineWidth=2.7*dpr;c.strokeStyle='#203b30df';c.lineJoin='round';c.strokeText(q.text,x,y);c.fillStyle='#fff9ea';c.fillText(q.text,x,y)}
   }
   c.textBaseline='alphabetic';
  }

  if(sim.weather==='rain'){
   c.strokeStyle='rgba(221,246,249,.65)';c.lineWidth=Math.max(1,W/1100);let n=Math.min(130,Math.floor(W/8));c.beginPath();for(let i=0;i<n;i++){let x=(i*83+sim.time*97)%W,y=(i*47+sim.time*290)%H;c.moveTo(x,y);c.lineTo(x-7,y+14)}c.stroke();
  }
 }
 pick(px,py){return this.hit.slice().reverse().find(h=>Math.hypot(px-h.x,py-h.y)<h.r)?.id||null}
 pickBuilding(px,py){const h=this.buildingHits?.slice().reverse().find(h=>pointInPolygon(px,py,h.shape));return h?.building||null}

}
