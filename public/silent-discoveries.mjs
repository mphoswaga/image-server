// Silent Ecosystem. Only credited quiet milliseconds advance the expedition.
// Its random stream is independent of construction, mic calibration and scoring.
const paths = {
 ants: [
  ['Amber tunnels','amber','Amber catches the light','scarab','A jewel scarab explores'],
  ['Crystal caves','crystal','A crystal cave opens','snail','A woodland snail visits'],
  ['Ancient forest','fossil','A spiral fossil emerges','beetle','A ladybird visits']
 ],
 bees: [
  ['Willow shore','rainbow','A rainbow over the pond','heron','A heron goes fishing'],
  ['Orchard','petals','A shower of blossoms','deer','A deer stops for a drink'],
  ['Moon garden','stars','A meteor shower','moths','Moon moths take flight']
 ]
};
const seasons=['Spring blossoms','Summer fireflies','Autumn leaves','Winter snow'];
const pick=(a,r)=>a[Math.floor(r()*a.length)];
export function expedition(theme,r=Math.random,length=120000) {
 const ants=theme==='ants', route=pick(paths[theme],r), rare=r()<.05;
 const hatchlings=ants?['scarab','beetle','snail']:['moths','heron','duck'];
 const names={scarab:'A sapphire scarab',beetle:'A ladybird',snail:'A striped snail',moths:'A moon moth',heron:'A baby heron',duck:'A duckling'};
 const special=ants?['gold','Rare · Golden stag beetle']:['swan','Rare · Silver swan'];
 const legend=ants?['guardian','Legend · The crystal guardian']:['phoenix','Legend · The sun phoenix'];
 let due=length*(.24+r()*.02), season=Math.floor(r()*4), streak=0, last=0, legendary=false;
 let bag=[],intro=true,first=true,previous='';
 function refill(){
  const pool=paths[theme].flatMap(a=>[a.slice(1,3),a.slice(3)]);
  pool.push(...(ants?[['stars','Shooting stars']]:[]),['lights',ants?'The tunnel lights up':'Fireflies by the pond'],
   ants?['roots','A secret root chamber']:['flight','Butterfly migration']);
  bag=[];
  while(pool.length)bag.push(pool.splice(Math.floor(r()*pool.length),1)[0]);
  if(bag[0][0]===previous)bag.reverse();
 }
 let count=0;
 return {route:route[0],next(ms,healthy,busy){
  const delta=Math.max(0,ms-last); last=ms;
  streak=healthy?streak+delta:0;
  if(!healthy||busy||ms<due)return null;
  let item;
  if(intro){intro=false;item=[route[1],route[2]];}
  else if(!first&&!legendary&&streak>=Math.max(180000,length*.70)){legendary=true;item=legend;}
  else if(first){first=false;item=rare?special:route.slice(3);}
  else if(count===2||count%7===0){const egg=pick(hatchlings,r);item=['egg',names[egg],egg];}
  else if(count%3===0){season=(season+1)%4;item=['season',seasons[season],season];}
  else {if(!bag.length)refill();item=bag.shift();}
  previous=item[0];count++;
  const duration=count===1?6500:9500;
  due=ms+duration+Math.max(count===1?13000:8500,length*(.18+r()*.025));
  if(count===1)due=Math.max(due,length*.45);
  return {id:item[0],title:item[1],variant:item[2],start:ms,duration,ants,seed:r()*20};
 }};
}

const tau=Math.PI*2, {sin,cos}=Math;
function illustrate(c,event,u,still){
 const {ants,seed,id,variant}=event;
 const t=still?4:u*9;
 const fill=(d,color)=>{c.fillStyle=color;c.fill(new Path2D(d));};
 const oval=(x,y,w,h,color,a=0)=>{c.fillStyle=color;c.beginPath();c.ellipse(x,y,w,h,a,0,tau);c.fill();};
 const line=(d,color,width)=>{c.lineWidth=width;c.strokeStyle=color;c.lineCap='round';c.stroke(new Path2D(d));};
 const light=(x,y,size,color)=>{
  const g=c.createRadialGradient(x,y,0,x,y,size);g.addColorStop(0,color);g.addColorStop(1,'transparent');
  oval(x,y,size,size,g);
 };
 function star(x,y,k){
  c.save();c.translate(x,y);c.scale(k,k);
  fill('M0 -11 Q1 -1 8 0 Q1 1 0 11 Q-1 1 -8 0 Q-1 -1 0 -11','#fffcd1');c.restore();
 }
 function visitor(kind,x,y,k){
  c.save();c.translate(x,y);c.scale(k,k);
  oval(0,32,59,7,'#0d1c2560');
  const dark='#172938', gold='#ffbe47', ivory='#fff5d2';
  if(kind==='deer'){
   for(let i=0;i<4;i++){
    const a=i<2?-32:29, b=a+12*sin(t*4+i*3);
    line('M'+a+' -13 L'+b+' 28',i%2?'#854329':'#bd713c',7);
   }
   oval(-48,-21,14,6,ivory,.5);oval(0,-22,51,25,'#c57b45');
   oval(0,-11,36,12,'#ffe0a7');
   for(let i=0;i<7;i++)oval(i*8-33,-31+4*sin(i*4),3,2,ivory);
   c.translate(33,-27);c.rotate(.9+.87*sin(t*1.6));
   line('M0 0 L12 -41','#bc6e37',22);oval(11,-44,17,16,'#ce854c');
   oval(-1,-61,6,15,'#915331',-.8);oval(19,-63,6,14,'#b7713e',.5);
   oval(26,-40,13,8,'#f5ca8d');oval(37,-41,5,4,dark);oval(17,-49,4,4,dark);
  }else if(['heron','duck','swan'].includes(kind)){
   const duck=kind==='duck',body=duck?'#ffe373':'#f4fbff';
   if(kind==='heron')for(const x of [-10,9])line('M'+x+' 0 l5 18 -7 15 10 0',gold,3);
   else c.translate(0,15+sin(t*3)*3);
   oval(0,-9,44,22,body);oval(-10,-11,34,14,duck?gold:'#a7cadc',.24);
   c.translate(23,-14);c.rotate(.22*sin(t*3));if(duck)c.scale(.74,.6);
   line('M0 0 C-5 -21 32 -23 15 -49 Q5 -67 30 -65',body,15);
   oval(29,-65,15,12,body);fill('M39 -68 L'+(duck?61:82)+' -62 L39 -58Z',gold);oval(33,-68,3,3,dark);
  }else if(kind==='snail'){
   oval(0,21,52,11,'#ffca88');oval(38,10,14,20,'#ffca88');
   for(const x of [32,47]){line('M38 4 L'+x+' -16',ivory,3);oval(x,-16,4,4,dark);}
   oval(-10,-6,33,33,'#995774');line('M-9 -5 c9 -14 18 8 1 11 C-35 9 -32 -31 -6 -28 Q23 -24 16 5',ivory,5);
  }else if(['moths','flight','phoenix','guardian'].includes(kind)){
   const fire=kind==='phoenix',a=fire?'#ff802b':kind==='guardian'?'#50efec':'#a1eadd';
   if(fire)for(let i=-1;i<=1;i++)line('M0 0 q'+(i*36)+' 65 '+(-90+i*25)+' 84',i?gold:a,8);
   for(const side of [-1,1]){
    c.save();c.scale(side*(.65+.32*sin(10*t)),1);
    fill('M0 3 Q14 -55 68 -57 Q62 -13 33 0 Q56 26 20 37 Q3 27 0 3',dark);
    fill('M4 0 Q17 -47 62 -52 Q54 -14 4 0 M5 5 Q47 -7 25 32 Q9 26 5 5',a);
    oval(35,-28,9,10,gold);oval(35,-28,5,5,dark);line('M0 -9 Q5 -24 14 -25',ivory,2);c.restore();
   }
   oval(0,0,6,22,fire?gold:dark);
  }else{
   const color=kind==='gold'?gold:kind==='scarab'?'#13bfb3':'#fd5841';
   for(const side of [-1,1]){
    c.save();c.scale(1,side);
    for(let i=-1;i<=1;i++){const a=i*22+6*sin(8*t+i*3+side);line('M0 10 L'+a+' 31 l-9 8',dark,5);}
    line('M30 0 Q47 4 52 20',dark,3);
    if(kind==='gold')line('M32 3 Q57 24 66 6 M52 14 l3 -9',gold,5);
    c.restore();
   }
   oval(27,0,16,19,dark);oval(-4,0,37,27,dark);oval(-6,0,32,24,color);
   line('M-36 0 H26',dark,2);
   for(let i=0;i<6;i++)oval(17*(i%3-1)-5,i<3?-11:11,5,5,kind==='beetle'?dark:ivory);
  }
  c.restore();
 }
 const y=ants?233:326;
 if(id==='rainbow'){
  for(let i=0;i<6;i++){c.beginPath();c.arc(445,307,260-11*i,Math.PI,2*Math.PI);c.strokeStyle=['#ff7969','#ffb653','#ffe876','#8dfa98','#60cbff','#d5abff'][i]+'ac';c.lineWidth=11;c.stroke();}
 }else if(['amber','crystal','fossil','roots'].includes(id)){
  c.save();c.translate(208,375);c.scale(.55,.55*Math.min(1,u*3));
  light(0,-40,173,id==='crystal'?'#70efff':'#ffbe5e');
  oval(0,0,125,20,'#42231699');
  if(id==='fossil'){
   oval(0,-51,64,58,'#c5844f');for(let i=0;i<24;i++)oval(54*cos(i*tau/24),-51+48*sin(i*tau/24),12,5,'#ffe2a0',i*tau/24);
   line('M0 -50 C18 -75 33 -34 4 -30 C-43 -25 -47 -89 0 -91 Q42 -92 45 -53','#733c28',8);
  }else if(id==='roots'){
   for(let i=-2;i<=2;i++)line('M0 -145 Q'+(i*70)+' -104 '+(i*43)+' 0','#efc885',7);
   for(let i=-2;i<=2;i++)oval(i*43,-7,11,18,'#f7ff95');
  }else for(let i=-2;i<=2;i++){
   c.save();c.translate(i*35,0);c.rotate(i*.26);c.scale(.89,1-.18*Math.abs(i));
   fill('M-21 0 L-24 -99 L0 -143 L23 -99 L18 0Z',id==='amber'?'#fb9319':'#44cddf');
   fill('M0 -143 L-24 -99 L-21 0 L-7 -4 L-9 -91 L23 -99Z','#ffffff9c');
   fill('M-9 -91 L23 -99 L18 0Z','#34125547');star(0,-133,1+.5*sin(4*t+i));c.restore();
  }
  c.restore();
 }else if(['season','petals','stars','lights'].includes(id)){
  const n=id==='season'?variant:id==='lights'?1:0;
  c.fillStyle=id==='stars'?'#15164283':['#ffacd02e','#142b5360','#f88c303d','#b4e8ff55'][n];c.fillRect(0,0,960,540);
  for(let i=0;i<62;i++){
   const x=(i*359+seed*79+36*sin(t+i)+960)%960, h=(i*97+40*t)%540;
   if(id==='stars'){
    if(i<6){const d=(i*.37+t*.47)%1;const a=1100-d*1280,b=15+i*26+d*205;
    line('M'+a+' '+b+' l95 -16','#ffefd57a',3);star(a,b,1.4);}
    else star(x,h*.46,.4+.3*sin(t+i));
   }else if(n===1){const b=(ants?290:140)+i%10*17+34*sin(t+i);light(x,b,17+7*sin(t*3+i),'#fbff6d');oval(x,b,2,2,'#fffdd7');}
   else if(n===3)oval(x,h,3,3,'#ffffffcc');
   else oval(x,h,n===2?12:8,4,n===2?['#e66a24','#ffbe46','#b74219'][i%3]:'#ffd2e8',t+i);
  }
 }else if(id==='egg'&&u<.46){
  c.save();c.translate(ants?315:480,y);if(ants)c.scale(.4,.4);c.rotate(.14*sin(19*t));light(0,0,112,'#ffeb86');
  oval(0,0,37,48,'#fff5d0');for(let i=0;i<9;i++)oval(24*cos(i*4),i*8-32,4,3,'#c99350');
  if(u>.25)line('M-36 0 l13 -12 15 15 14 -17 14 16 15 -9','#62462c',4);c.restore();
 }else{
  const kind=id==='egg'?variant:id,fly=['moths','flight','guardian','phoenix'].includes(kind);
  const p=id==='egg'?(u-.46)/.54:u;
  const x=ants?(id==='egg'?315+p*182:205+508*(p+.03*sin(p*tau*3))):id==='egg'?480+p*182:105+750*p,b=fly?(ants?126:179)+52*sin(t*2):ants?y+3*sin(x*.032):y+3*sin(t*5);
  if(['gold','guardian','phoenix','swan'].includes(id)||id==='egg'){
   light(x,b,135,'#ffe087aa');for(let i=0;i<13;i++)star(x+93*cos(i*5+t),b+73*sin(i*5+t),.8+.5*sin(i+t*3));
  }
  if(id==='egg'&&p<.55){c.save();c.translate(ants?315:480,y);if(ants)c.scale(.4,.4);c.globalAlpha*=1-p/.55;for(const side of [-1,1]){c.save();c.translate(side*p*132,30*p);c.rotate(side*p*3);c.scale(side,1);fill('M0 -46 Q68 0 0 46 L8 21 L-3 7 L9 -12 Z','#fff5d0');c.restore();}c.restore();}
  if(id==='flight'||id==='moths')for(let i=1;i<7;i++)visitor(kind,x-i*57,b+sin(i*4+t)*70,.42+i*.035);
  visitor(kind,x,b,ants?(fly?.8:id==='egg'?.25+.27*Math.min(1,p*4):.52):id==='egg'?.3+.56*Math.min(1,p*4):id==='phoenix'||id==='guardian'?1.55:1);
 }
}

export function surprises(scene,nature,theme,length){
 const trip=expedition(theme,Math.random,length), found=new Set();
 const layer=document.createElement('canvas');
 layer.width=960;layer.height=540;
 layer.style.cssText='position:absolute;inset:0;width:100%;height:100%;object-fit:contain;z-index:3;pointer-events:none';
 const c=layer.getContext('2d'), reduced=matchMedia('(prefers-reduced-motion: reduce)');
 layer.hidden=true;scene.append(layer);
 let e=null,elapsed=0,prev=0,frame=0,started=0,still=false;
 function paint(now){
  frame=0;
  if(layer.hidden||!e)return;
  const age=elapsed+Math.min(100,Math.max(0,now-started));
  const u=Math.min(1,age/e.duration),mystery=e.id==='egg'&&u<.46;
  c.clearRect(0,0,960,540);
  c.save();
  c.globalAlpha=Math.max(0,Math.min(1,u*6,(1-u)*6));
  illustrate(c,e,still?(mystery?.18:.68):u,still);
  const name=mystery?'What will hatch?':e.title;
  c.font='bold 26px system-ui';c.textAlign='center';
  const width=Math.max(260,c.measureText(name).width+54);
  c.fillStyle='#102724ed';c.beginPath();c.roundRect(480-width/2,16,width,76,20);c.fill();
  c.fillStyle='#fff7db';c.fillText(name,480,72);
  c.font='bold 16px system-ui';c.fillStyle='#a8e7b1';c.fillText(trip.route.toUpperCase(),480,42);
  c.restore();
  if(!still&&age<elapsed+100)frame=requestAnimationFrame(paint);
 }
 return {
  update(ms,healthy,mode){
   const busy=!nature.hidden&&!!nature.dataset.event;
   const delta=Math.max(0,ms-prev);prev=ms;
   const next=trip.next(ms,healthy,busy||!!e);
   if(next){e=next;elapsed=0;}
   else if(e&&healthy&&!busy)elapsed+=delta;
   if(e&&elapsed>e.duration*.55)found.add(e.title);
   if(e&&elapsed>=e.duration)e=null;
   cancelAnimationFrame(frame);
   layer.hidden=!e||!healthy||busy;
   if(layer.hidden){delete layer.dataset.discovery;return;}
   still=reduced.matches||mode==='fixed';
   layer.dataset.discovery=e.id;
   layer.setAttribute('aria-label',e.id==='egg'&&elapsed<e.duration*.46?'Mystery egg':e.title);
   started=performance.now();paint(started);
  },
  summary(){return found.size?' '+trip.route+' · '+[...found].join(' · '):'';},
  stop(){cancelAnimationFrame(frame);layer.remove();}
 };
}
