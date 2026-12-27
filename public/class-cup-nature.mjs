// Class Cup nature renderer. All inputs are read-only visual state from the
// existing round, construction and noise response functions.
const BASE = '/assets/class-cup-nature/';
const W = 960, H = 540;
const clamp = (v, lo=0, hi=1) => Math.max(lo, Math.min(hi, v));
const ease = v => { v=clamp(v); return v*v*(3-2*v); };
const lerp=(a,b,t)=>a+(b-a)*t;
const TAU=Math.PI*2;
const sheets = {
  'ant-life-stages':[3,3], 'earthworm-woodlouse-millipede-life-stages':[3,3],
  'ground-beetle-glowworm-life-stages':[3,3], 'mole-life-stages-and-action':[3,2],
  'fish-frog-life-stages':[3,3], 'dragonfly-butterfly-life-stages':[3,3], 'honeybee-life-stages':[3,3],
  'underground-defense':[3,3], 'ant-and-beetle-poses':[3,3], 'pond-and-dragonfly-poses':[3,3],
  'butterfly-and-honeybee-poses':[3,3], 'honeycomb-modules':[3,2], 'vegetation-and-fungi':[3,3],
  'weather-and-particles':[3,3], 'ant-colony-macro-plates':[2,2], 'honey-kingdom-macro-plates':[2,2],
  'ant-chamber-and-fungi-stages':[3,2], 'winged-insects-fry-glowworm':[2,2], 'underground-births':[2,2],
  'frog-metamorphosis-and-fish-nest':[2,2],
};
const sprites = {
  worm:['underground-defense',[0,1],105], woodlouse:['underground-defense',[3,4],51],
  millipede:['underground-defense',[6,7],93], beetle:['ant-and-beetle-poses',[6,7],57],
  glowworm:['ground-beetle-glowworm-life-stages',[8],62], mole:['mole-life-stages-and-action',[2,3],132],
  antqueen:['ant-life-stages',[1],72], antworker:['ant-life-stages',[8],43],
  fish:['pond-and-dragonfly-poses',[0,1],56], fish2:['pond-and-dragonfly-poses',[0,1],43],
  frog:['pond-and-dragonfly-poses',[3,4],59], dragonfly:['pond-and-dragonfly-poses',[7,8],59],
  butterfly:['butterfly-and-honeybee-poses',[0,1,2],54], beequeen:['honeybee-life-stages',[6],65],
  beeworker:['butterfly-and-honeybee-poses',[3,4,5],47],
};
const antActors=['worm','woodlouse','millipede','beetle','glowworm','mole'];
const honeyActors=['fish','fish2','frog','dragonfly','butterfly'];
const opening = {
  ants:[[15000,'worm','Earthworm arrives',2],[20000,'woodlouse','Woodlouse arrives',3],[25000,'millipede','Millipede arrives',4],
    [30000,'beetle','Ground beetle arrives',5],[35000,'glowworm','Glowworm arrives',6],[40000,'mole','Mole arrives',7],
    [45000,'fungus','Fungi appear',8]],
  bees:[[15000,'fish','First fish arrives',2],[20000,'fish2','Another fish arrives',3],[25000,'frog','Frog arrives',4],
    [30000,'dragonfly','Dragonfly arrives',5],[35000,'butterfly','Butterfly arrives',6],[40000,'flowers','Wildflowers open',7]],
};
const cycle=(at,id,title,rank,bg,bgCell,art,frames,labels,hero,heroCell,detail)=>({
  at,id,title,rank,kind:'cycle',bg,bgCell,art,frames,labels,hero,heroCell,detail,duration:10000,
});
// Real development is deliberately separate from classroom seconds. The
// times below are reward unlocks, not durations of biological development.
const cycles={
 ants:[
  cycle(50000,'ant-founding','Founding the ant colony',9,'ant-colony-macro-plates',2,'ant-life-stages',[1,3,4,5,6,8],['Wingless queen','Eggs','Larvae','Cocoons (pupae)','First worker emerges','Workers explore'],'ant-queen-and-first-worker',null,'A mated black garden ant queen raises her first brood in a founding chamber.'),
  cycle(90000,'worm-cycle','An earthworm hatches',2,'ant-colony-macro-plates',0,'earthworm-woodlouse-millipede-life-stages',[0,1,2],['Cocoon','Hatchling','Adult'],'underground-births',0,'Earthworms develop within cocoons and hatch as small worms.'),
  cycle(120000,'woodlouse-cycle','Young woodlice emerge',3,'ant-colony-macro-plates',1,'earthworm-woodlouse-millipede-life-stages',[3,4,5],['Mother with brood pouch','Young woodlice','Adult'],'underground-births',1,'Woodlice are crustaceans that carry developing young in a brood pouch.'),
  cycle(150000,'millipede-cycle','Millipede grows through molts',4,'ant-colony-macro-plates',1,'earthworm-woodlouse-millipede-life-stages',[6,7,8],['Eggs','Juvenile','Adult'],null,null,'Many millipedes add segments and legs through successive molts.'),
  cycle(180000,'beetle-cycle','Ground beetle transforms',5,'ant-colony-macro-plates',1,'ground-beetle-glowworm-life-stages',[0,1,2,3],['Eggs','Larva','Pupa','Adult beetle'],'underground-births',3,'The adult emerges from the pupal stage and its outer covering hardens.'),
  cycle(210000,'glowworm-cycle','Glowworm metamorphosis',6,'ant-colony-macro-plates',1,'ground-beetle-glowworm-life-stages',[4,5,6,8],['Eggs','Larva','Pupa','Glowing adult female'],'winged-insects-fry-glowworm',3,'A European common glowworm is a beetle. The wingless adult female glows at dusk.'),
  cycle(240000,'mole-cycle','Mole family in its nest',7,'ant-colony-macro-plates',3,'mole-life-stages-and-action',[0,1,2],['Newborn','Juvenile','Adult'],'underground-births',2,'Moles are mammals: their young are born alive and nurse in the nest.'),
  cycle(270000,'fungi-cycle','Fungi recycle dead material',8,'ant-colony-macro-plates',1,'ant-chamber-and-fungi-stages',[3,4,5],['Mycelium','Young fruiting bodies','Mushrooms'],null,null,'Fungi decompose organic matter. Mushrooms are fruiting bodies.'),
  cycle(330000,'ant-expansion','The ant nest expands',9,'ant-colony-macro-plates',2,'ant-life-stages',[7,8],['Workers carry brood','Workers expand the nest'],'ant-chamber-and-fungi-stages',2,'Workers excavate tunnels and move brood to suitable conditions.'),
 ],
 bees:[
  cycle(50000,'bee-founding','Honeybees establish a home',8,'honey-kingdom-macro-plates',3,'honeycomb-modules',[0,1,2],['Fresh wax cells','Comb expands','Brood and storage cells'],'honeybee-worker-emergence',null,'A honeybee swarm establishes a nest with a queen and adult workers. The queen lays in wax cells.'),
  cycle(90000,'fish-cycle','A fish hatches',2,'honey-kingdom-macro-plates',0,'fish-frog-life-stages',[0,1,2],['Eggs in nest','Fry','Adult fish'],'frog-metamorphosis-and-fish-nest',3,'Male three-spined sticklebacks build underwater nests containing eggs.'),
  cycle(120000,'frog-cycle','Tadpole becomes a frog',4,'honey-kingdom-macro-plates',0,'fish-frog-life-stages',[3,4,5,6,7,8],['Frogspawn','Tadpole','Hind legs','Four legs','Froglet','Adult frog'],'frog-metamorphosis-and-fish-nest',2,'Hind legs develop first, then front legs. The tail is gradually absorbed.'),
  cycle(150000,'dragonfly-cycle','Dragonfly emerges',5,'honey-kingdom-macro-plates',1,'dragonfly-butterfly-life-stages',[1,2,3],['Aquatic nymph','Emerging adult','Adult dragonfly'],'winged-insects-fry-glowworm',1,'A dragonfly grows through aquatic nymph stages and emerges without a pupal stage.'),
  cycle(180000,'butterfly-cycle','Butterfly opens its wings',6,'honey-kingdom-macro-plates',2,'dragonfly-butterfly-life-stages',[4,5,6,7,8],['Eggs','Caterpillar','Chrysalis','New butterfly','Adult butterfly'],'winged-insects-fry-glowworm',0,'The adult butterfly emerges from its chrysalis and expands its wings.'),
  cycle(210000,'bee-cycle','A new worker honeybee emerges',8,'honey-kingdom-macro-plates',3,'honeybee-life-stages',[0,1,2,3,4],['Egg in wax cell','Larva','Pupa (cutaway)','New adult emerges','Worker bee'],'honeybee-worker-emergence',null,'A worker honeybee develops from egg to adult in about 21 days.'),
  cycle(270000,'bee-foraging','A forager brings pollen home',9,'honey-kingdom-macro-plates',2,'honeybee-life-stages',[4,5,7,8],['Adult worker','Pollen baskets','Nurse feeding larva','Wax construction'],'honeycomb-modules',4,'Older workers forage; younger workers tend brood and build wax comb.'),
 ],
};
export function natureEvents(theme) {
 return [...opening[theme].map(([at,id,title,rank])=>({at,id,title,rank,kind:'arrival',duration:3200})),...cycles[theme]].sort((a,b)=>a.at-b.at);
}
export function natureDiscoveries(theme, quiet) {
 return natureEvents(theme).filter(e=>e.at<=quiet);
}
// Queue is deliberately bounded; newer events can supersede stale arrivals,
// while biological milestones have priority. Never replay a retreat/recovery.
export function createEventScheduler(theme, initialQuiet=0) {
 const all=natureEvents(theme);
 let prior=initialQuiet, pending=[], lastEnd=-Infinity;
 return {
  update({quiet,rank,now,enabled=true,healthy=true,mode='full',active=false}) {
   if(quiet<prior){prior=quiet;pending=[];}
   if(quiet>prior) {
    pending.push(...all.filter(e=>e.at>prior&&e.at<=quiet));
    prior=quiet;
   }
   pending=pending.filter(e=>quiet-e.at< (e.kind==='cycle'?120000:18000));
   if(!enabled||mode==='fixed'||mode==='classic'){pending=[];return null;}
   if(!healthy||active||now-lastEnd<(mode==='subtle'?12000:4500))return null;
   const available=pending.filter(e=>e.rank<=rank && (mode!=='subtle'||e.kind==='cycle'||['worm','fish','mole','frog'].includes(e.id)));
   const event=available.find(e=>e.kind==='cycle')||available.at(-1);
   if(event){pending=pending.filter(e=>e!==event && !(e.kind==='arrival'&&e.at<=event.at));return event;}
   return null;
  },
  ended(now){lastEnd=now;},
 };
}
const loaded=new Map(), loads=new Map();
function image(name){
 if(!loads.has(name))loads.set(name,new Promise((resolve,reject)=>{
  const im=new Image();im.decoding='async';
  im.onload=()=>{loaded.set(name,im);resolve(im);};im.onerror=()=>{loads.delete(name);reject(Error('Missing nature art: '+name));};
  im.src=BASE+name+'.webp';
 }));
 return loads.get(name);
}
const baseFiles={
 ants:['ant-colony-dry','ant-colony-restored','underground-defense','ground-beetle-glowworm-life-stages','mole-life-stages-and-action','ant-life-stages','ant-and-beetle-poses','vegetation-and-fungi'],
 bees:['honey-kingdom-dry','honey-kingdom-restored','pond-and-dragonfly-poses','butterfly-and-honeybee-poses','honeybee-life-stages','honeycomb-modules','vegetation-and-fungi'],
};
const extras=theme=>[...new Set(['weather-and-particles',...cycles[theme].flatMap(e=>[e.bg,e.art,e.hero].filter(Boolean))])];
const loading=new Map(),ready=new Set();
function prepare(theme){
 if(!loading.has(theme)){
  loading.set(theme,Promise.all(baseFiles[theme].map(image)).then(()=>{
   ready.add(theme);
   // Keep initial-load budget limited to the active habitat.
   for(const n of extras(theme))image(n).catch(()=>{});
  }).catch(e=>{loading.delete(theme);throw e;}));
 }
 return loading.get(theme);
}
function section(im, name, n){
 const [cols,rows]=sheets[name]||[1,1];
 const sw=im.width/cols,sh=im.height/rows;
 return [(n%cols)*sw,Math.floor(n/cols)*sh,sw,sh];
}
function plate(ctx,name,n=0,zoom=1,cx=.5,cy=.5,alpha=1){
 const im=loaded.get(name);if(!im)return false;
 const [x,y,sw,sh]=section(im,name,n??0);
 // Fill the frame while preserving the source aspect ratio.
 const s=Math.min(sw/W,sh/H)/zoom,cw=W*s,ch=H*s;
 const sx=clamp(x+sw*cx-cw/2,x,x+sw-cw), sy=clamp(y+sh*cy-ch/2,y,y+sh-ch);
 ctx.save();ctx.globalAlpha=alpha;ctx.drawImage(im,sx,sy,cw,ch,0,0,W,H);ctx.restore();return true;
}
function sprite(ctx,name,n,x,y,w,dir=1,angle=0,alpha=1){
 const im=loaded.get(name);if(!im||!w)return;
 const [sx,sy,sw,sh]=section(im,name,n);
 const h=w*sh/sw;
 ctx.save();ctx.globalAlpha=alpha;ctx.translate(x,y);ctx.rotate(angle);ctx.scale(dir,1);
 ctx.drawImage(im,sx,sy,sw,sh,-w/2,-h/2,w,h);ctx.restore();
}
const props=['vegetation-and-fungi','weather-and-particles'];
const blooms=[[445,315],[488,334],[520,306],[548,345],[586,320],[410,300]];
function actorList(theme,rank){
 const list=[];
 if(theme==='ants'){
  antActors.forEach((id,i)=>{if(rank>=i+2)list.push({id,rank:i+2,i:0});});
  if(rank>=9)list.push({id:'antqueen',rank:9,i:0});
  for(let i=0;i<Math.max(0,Math.min(12,rank-9));i++)list.push({id:'antworker',rank:i+10,i});
 }else{
  honeyActors.forEach((id,i)=>{if(rank>=i+2)list.push({id,rank:i+2,i:0});});
  if(rank>=8)list.push({id:'beequeen',rank:8,i:0});
  for(let i=0;i<Math.max(0,Math.min(9,rank-8));i++)list.push({id:'beeworker',rank:i+9,i});
 }
 return list;
}
const actorKey=a=>a.id+':'+a.i;
function position(a,t,work){
 const u=t/4+a.i*.7, sin=Math.sin,cos=Math.cos;
 switch(a.id){
  case 'worm':return [180+sin(t*.65)*90,278+sin(t*.86)*10,cos(t*.65)<0?-1:1];
  case 'woodlouse':return [190+sin(t*.7+1)*100,234+sin(t*.6)*4,cos(t*.7+1)<0?-1:1];
  case 'millipede':return [720+sin(t*.43)*92,280+sin(t*.75)*17,cos(t*.43)<0?-1:1];
  case 'beetle':return [100+sin(t*.94+2)*61,355+sin(t*.93)*12,cos(t*.94+2)<0?-1:1];
  case 'glowworm':return [294+sin(t*.36)*72,240+sin(t*.59)*8,cos(t*.36)<0?-1:1];
  case 'mole':return [720+sin(t*.38+1)*98,426+sin(t*.31)*10,cos(t*.38+1)<0?-1:1];
  case 'antqueen':return [473+sin(t*.22)*9,351,1];
  case 'antworker': {let p=(t*.135+a.i*.137)%1;let f=(1-cos(p*TAU))/2;return [473+((a.i%2?1:-1)*(85+(a.i%4)*28))*f,350+(a.i%3)*53*f+sin(p*TAU)*4,p<.5?(a.i%2?1:-1):(a.i%2?-1:1)];}
  case 'fish':return [120+sin(t*.52)*72,418+sin(t*.73)*7,cos(t*.52)<0?-1:1];
  case 'fish2':return [262+sin(t*.69+2)*62,442+sin(t*.66+1)*12,cos(t*.69+2)<0?-1:1];
  case 'frog':return [272+sin(t*.31)*8,361+Math.max(0,sin(t*.9))**10*-8,1];
  case 'dragonfly':return [215+sin(t*.74)*125,271+sin(t*1.0)*26,cos(t*.74)<0?-1:1];
  case 'butterfly':return [475+sin(t*.56)*105,274+sin(t*.94)*36,cos(t*.56)<0?-1:1];
  case 'beequeen':return [846+sin(t*.31)*9,262+sin(t*.23)*7,-1];
  case 'beeworker':{
   const p=(u/2.6)%1, f=(1-cos(p*TAU))/2, land=blooms[a.i%blooms.length];
   return [lerp(818-a.i%3*17,land[0],f),lerp(205+a.i%3*28,land[1]-25,f)-Math.sin(f*Math.PI)*(48+a.i%3*9),p<.5?-1:1,f,p];
  }
  default:return [480,270,1];
 }
}
function renderActor(ctx,a,t,work,pos,opts={}){
 const [sheet,frames,w]=sprites[a.id], [x,y,dir]=pos;
 let frame=frames[Math.floor(t*(a.id==='beeworker'||a.id==='butterfly'||a.id==='dragonfly'?12:3))%frames.length];
 let useSheet=sheet;
 if(a.id==='beeworker'&&pos[3]>.87&&pos[4]>.5)frame=7;
 if(a.id==='frog'&&Math.sin(t*.9)>.94)frame=5;
 if(opts.frame!=null)frame=opts.frame;
 if(opts.sheet)useSheet=opts.sheet;
 // Natural side-orientation: fish and ant sprites face right in the source;
 // bee queen and adult glowworm are sourced facing left.
 const face=(a.id==='glowworm'||a.id==='beequeen'?-1:1)*dir;
 sprite(ctx,useSheet,frame,x,y,w*(opts.scale||1),face,opts.angle||0,opts.alpha??1);
}
function circle(ctx,x,y,r,color,alpha=1){ctx.save();ctx.globalAlpha=alpha;ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.fillStyle=color;ctx.fill();ctx.restore();}
let soilTexture=null;
function texture(ctx){
 if(!soilTexture&&loaded.has('ant-colony-restored')){
  const im=loaded.get('ant-colony-restored'),tile=document.createElement('canvas');tile.width=160;tile.height=160;
  const c=tile.getContext('2d');c.drawImage(im,im.width*.08,im.height*.72,im.width*.12,im.height*.21,0,0,160,160);
  soilTexture=ctx.createPattern(tile,'repeat');
 }
 return soilTexture;
}
function strokeTunnel(ctx,points,f,width=26){
 ctx.save();ctx.lineCap='round';ctx.lineJoin='round';
 for(const [size,col,alpha] of [[width+8,'#392318',.85],[width+5,texture(ctx)||'#806044',1],[width,'#26170f',.95],[width-5,texture(ctx)||'#59402d',.32]]){
  ctx.beginPath();ctx.moveTo(...points[0]);let u=clamp(f)*(points.length-1),i=0;
  while(i<Math.floor(u)){i++;ctx.lineTo(...points[i]);}
  if(i<points.length-1)ctx.lineTo(lerp(points[i][0],points[i+1][0],u-i),lerp(points[i][1],points[i+1][1],u-i));
  ctx.globalAlpha=alpha;ctx.lineWidth=size;ctx.strokeStyle=col;ctx.stroke();
 }ctx.restore();
}
function chamber(ctx,x,y,rx,ry){
 const g=ctx.createRadialGradient(x,y,3,x,y,rx);g.addColorStop(0,'#29180e');g.addColorStop(.7,'#3e2718');g.addColorStop(1,'#90613d');
 ctx.save();ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,TAU);ctx.clip();
 ctx.fillStyle=g;ctx.fillRect(x-rx,y-ry,rx*2,ry*2);
 ctx.globalAlpha=.32;ctx.fillStyle=texture(ctx)||'#765138';ctx.fillRect(x-rx,y-ry,rx*2,ry*2);
 ctx.restore();
}
function nestArt(ctx,s){
 if(s.rank<9)return;
 const n=Math.min(6,1+s.level), f=clamp(s.fraction);
 strokeTunnel(ctx,[[465,236],[475,285],[473,351]],1,20);
 chamber(ctx,473,351,56,31);
 sprite(ctx,'ant-life-stages',3,454,365,27,1,0,1);
 if(s.quiet>=60000)sprite(ctx,'ant-life-stages',4,492,365,28);
 const branches=[
  [[473,351],[430,353],[384,365]],[[473,351],[523,355],[580,370]],
  [[473,351],[465,409],[398,422]],[[473,351],[485,408],[565,432]],
  [[473,351],[474,415],[472,489]],[[473,351],[541,407],[625,486]],
 ];
 for(let i=0;i<n;i++){
  const p=i===n-1?clamp(.24+.76*f):1;
  strokeTunnel(ctx,branches[i],p,16);
  if(p>.58){const q=branches[i].at(-1);chamber(ctx,q[0],q[1],28*p,18*p);}
 }
}
function combArt(ctx,s){
 if(s.rank<8)return;
 let stage=s.work<120000?0:s.work<420000?1:2;
 const size=stage===0?100:stage===1?145:180;
 sprite(ctx,'honeycomb-modules',stage,833,194,size);
 // A separate, smaller brood patch appears as quiet construction progresses.
 if(s.level>1)sprite(ctx,'honeycomb-modules',3,871,277,75);
 if(s.level>2)sprite(ctx,'honeycomb-modules',4,793,278,68);
}
function flowersArt(ctx,s,t){
 if(s.rank<7)return;
 const order=clamp((s.shown-40000)/6500);
 for(let i=0;i<blooms.length;i++){
  const [x,y]=blooms[i],f=clamp(order*2-i*.07);
  if(f>0)sprite(ctx,props[0],[1,2,3][i%3],x,y-17*f,65*f,1,Math.sin(t*1.4+i)*.05,f);
 }
}
function fungiArt(ctx,s){
 if(s.rank<8)return;
 for(const [x,y,w] of [[95,258,69],[334,231,58],[691,242,61]])sprite(ctx,props[0],8,x,y,w);
}
function effects(ctx,s,t,motion){
 if(!motion||s.rank<1)return;
 if(s.theme==='bees'){
  for(let i=0;i<4;i++){
   const f=(t*.36+i*.27)%1;
   ctx.save();ctx.globalAlpha=.42*(1-f);ctx.strokeStyle='#d4edca';ctx.lineWidth=1;ctx.beginPath();ctx.ellipse(90+i*54,347+i%2*5,5+f*18,1+f*5,0,0,TAU);ctx.stroke();ctx.restore();
  }
  if(s.rank>=7){for(let i=0;i<36;i++){const f=(t*.18+i*.141)%1,[x,y]=blooms[i%6];circle(ctx,x+f*(45+i%8*7),y-29-Math.sin(f*Math.PI)*35,1+(i%3)*.35,'#ffe4a0',Math.sin(f*Math.PI)*.63);}}
 }else if(Math.floor(s.quiet/90000)%3===2&&s.quiet%90000<10000){
  ctx.strokeStyle='#dcedec';ctx.lineWidth=1;
  for(let i=0;i<35;i++){let x=(i*137+t*39)%W,y=(t*130+i*37)%225;ctx.globalAlpha=.5;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x-7,y+14);ctx.stroke();}
  ctx.globalAlpha=1;
 }
 if(loaded.has(props[1])){
  let f=(t*.067)%1;
  sprite(ctx,props[1],1,45+f*650,100+f*85,23,1,f*6,Math.sin(f*Math.PI)*.7);
 }
}
function badge(ctx,x,y){
 ctx.save();ctx.fillStyle='#f8d74c';ctx.strokeStyle='#fff6ce';ctx.lineWidth=2;ctx.beginPath();ctx.arc(x,y,13,0,TAU);ctx.fill();ctx.stroke();ctx.font='bold 22px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#502908';ctx.fillText('!',x,y+1);ctx.restore();
}
function retreatPoint(a,pos){
 const [x,y]=pos;
 if(a.id==='fish'||a.id==='fish2')return [x<170?42:366,462];
 if(a.id==='frog')return [155,385];
 if(a.id==='worm')return [x-52,y+45];
 if(a.id==='mole')return [x+102,y+40];
 if(a.id==='antworker'||a.id==='antqueen')return [473,405];
 if(a.id==='woodlouse'||a.id==='millipede'||a.id==='beetle'||a.id==='glowworm')return [x<W/2?x-100:x+100,y+22];
 return [x<W/2?-60:W+60,Math.max(30,y-100)];
}
function labelOf(event){
 if(event.kind==='arrival')return event.title;
 return 'Nature time-lapse · '+event.title;
}
export function createNatureView(host,{onReady=()=>{},onError=()=>{}}={}){
 const canvas=host.querySelector('canvas'), label=host.querySelector('.nature-event'), title=label.querySelector('strong'), subtitle=label.querySelector('span'), ctx=canvas.getContext('2d',{alpha:false});
 const preference=matchMedia('(prefers-reduced-motion: reduce)');
 let state,frame=0,requestedTheme=null,scheduler=null,event=null,active=false,shown=false;
 let oldRank,departures=[],arrivals=new Map(),lastPos=new Map(),cam={x:W/2,y:H/2,z:1},wet=0,lastMs=0,clock=0,labelKey='';
 function resize(){
  const box=host.getBoundingClientRect();let w=Math.min(1672,Math.max(480,Math.round(Math.min(box.width,box.height*W/H||box.width)*Math.min(1.6,devicePixelRatio||1))));
  if(canvas.width!==w){canvas.width=w;canvas.height=Math.round(w*H/W);}
 }
 const ro=new ResizeObserver(resize);ro.observe(host);
 function reset(){
  event=null;oldRank=undefined;departures=[];arrivals.clear();lastPos.clear();scheduler=null;cam={x:W/2,y:H/2,z:1};wet=0;clock=0;lastMs=0;label.hidden=true;labelKey='';for(const key of ['event','alerts','retreats','zoom','species'])delete host.dataset[key];
 }
 function setLabel(e,stage=''){
  const key=e?e.id+'|'+stage:'';
  if(key===labelKey)return;labelKey=key;
  label.hidden=!e;
  if(e){title.textContent=labelOf(e);subtitle.textContent=stage|| (e.kind==='cycle'?e.detail:'');}
 }
 function beginEvent(e,now,manual=false){event={...e,start:now,manual};host.dataset.event=e.id;setLabel(e);}
 function finishEvent(now){if(event)scheduler?.ended(now);event=null;delete host.dataset.event;setLabel(null);}
 function show(s){
  requestedTheme=s.theme;
  if(!ready.has(s.theme)){
   if(!loading.has(s.theme))prepare(s.theme).then(()=>{if(requestedTheme===s.theme)onReady();}).catch(e=>onError(s.theme,e));
   return false;
  }
  const now=performance.now();
  if(!state||state.theme!==s.theme||s.quiet<state.quiet||(!state.playing&&s.playing)){
   reset();scheduler=createEventScheduler(s.theme,s.quiet);
  }
  if(!scheduler)scheduler=createEventScheduler(s.theme,s.quiet);
  if(!s.healthy&&s.playing)finishEvent(now);
  if(s.playing&&oldRank!==undefined&&s.rank<oldRank&&s.missing){
   const present=actorList(s.theme,oldRank).filter(a=>a.rank>s.rank);
   for(const [i,a] of present.reverse().entries()){
    const pos=lastPos.get(actorKey(a))||position(a,clock,s.work);
    departures.push({a,pos,start:now+Math.min(1100,i*110),end:retreatPoint(a,pos)});
   }
  }
  for(const a of actorList(s.theme,s.rank))if(oldRank!==undefined&&a.rank>oldRank)arrivals.set(actorKey(a),now);
  if(oldRank===undefined)wet=s.wet;
  oldRank=s.rank;state=s;active=true;
  host.hidden=false;host.dataset.rank=String(s.rank);
  if(!shown){shown=true;resize();}
  if(s.playing&&(!event||!event.manual)){
   const next=scheduler.update({quiet:s.quiet,rank:s.rank,now,enabled:true,healthy:s.healthy,mode:s.camera,active:!!event});
   if(next&&!preference.matches)beginEvent(next,now);
  }
  if(!frame)frame=requestAnimationFrame(draw);
  return true;
 }
 function replay(e){
  if(!state||!e||!active)return false;
  if(e.kind==='cycle')for(const n of [e.bg,e.art,e.hero].filter(Boolean))image(n).catch(()=>{});
  beginEvent(e,performance.now(),true);return true;
 }
 function stop(){
  active=false;shown=false;requestedTheme=null;cancelAnimationFrame(frame);frame=0;state=null;reset();host.hidden=true;
 }
 function draw(now){
  frame=0;if(!active||!state||!host.isConnected)return;
  if(lastMs&&now-lastMs<28){frame=requestAnimationFrame(draw);return;}
  const s=state,dt=lastMs?clamp((now-lastMs)/1000,0,.12):0;lastMs=now;
  const reduced=preference.matches;
  if(!reduced)clock+=dt;
  const t=reduced?0:clock;
  wet=lerp(wet,s.wet,reduced?1:clamp(dt*2.8));
  if(Math.abs(wet-s.wet)<.005)wet=s.wet;
  let age=event?now-event.start:0;
  if(event&&(age>=event.duration||(!event.manual&&s.playing&&!s.healthy)))finishEvent(now);
  let target={x:W/2,y:H/2,z:1};
  if(event&&event.kind==='arrival'&&!reduced){
   const id=event.id,a=actorList(s.theme,s.rank).find(a=>a.id===id);
   const p=a?position(a,t,s.work):id==='flowers'?[490,350]:id==='fungus'?[95,255]:[480,270];
   const progress=Math.min(ease(age/750),ease((event.duration-age)/750));
   target={x:lerp(W/2,p[0],progress),y:lerp(H/2,p[1],progress),z:1+.65*progress};
  }else if(event&&event.kind==='cycle'&&!reduced) {
   const p=s.theme==='ants'?[473,351]:[818,220],progress=Math.min(ease(age/800),ease((event.duration-age)/650));
   target={x:lerp(W/2,p[0],progress),y:lerp(H/2,p[1],progress),z:1+.45*progress};
  }
  const k=reduced?1:clamp(dt*8);
  cam={x:lerp(cam.x,target.x,k),y:lerp(cam.y,target.y,k),z:lerp(cam.z,target.z,k)};
  host.dataset.zoom=cam.z.toFixed(2);
  ctx.setTransform(canvas.width/W,0,0,canvas.height/H,0,0);
  ctx.fillStyle='#241b12';ctx.fillRect(0,0,W,H);
  const halfW=W/(2*cam.z),halfH=H/(2*cam.z);
  ctx.save();ctx.translate(W/2,H/2);ctx.scale(cam.z,cam.z);ctx.translate(-clamp(cam.x,halfW,W-halfW),-clamp(cam.y,halfH,H-halfH));
  const themeName=s.theme==='ants'?'ant-colony':'honey-kingdom';
  plate(ctx,themeName+'-dry');
  plate(ctx,themeName+'-restored',0,1,.5,.5,wet);
  if(s.theme==='ants'){fungiArt(ctx,s);nestArt(ctx,s);}
  else {flowersArt(ctx,s,t);combArt(ctx,s);}
  effects(ctx,s,t,!reduced);
  const list=actorList(s.theme,s.rank);
  for(const a of list){
   let p=position(a,t,s.work),entered=arrivals.get(actorKey(a)),fraction=entered==null||reduced?1:ease((now-entered)/1250);
   if(fraction<1){const from=retreatPoint(a,p);p=[lerp(from[0],p[0],fraction),lerp(from[1],p[1],fraction),p[2],p[3],p[4]];}
   lastPos.set(actorKey(a),p);
   renderActor(ctx,a,t,s.work,p,{alpha:Math.max(.5,fraction)});
  }
  departures=departures.filter(d=>{
   const age=now-d.start;
   if(age>3000)return false;
   const [x,y,dir]=d.pos,a=d.a;
   if(age<1000){renderActor(ctx,a,0,s.work,d.pos,{frame:sprites[a.id][1][0]});if(age>=0)badge(ctx,x,y-sprites[a.id][2]*.34-8);return true;}
   const u=ease((age-1000)/2000);
   if(reduced){renderActor(ctx,a,0,s.work,d.pos,{alpha:1-u});return true;}
   const [tx,ty]=d.end;const p=[lerp(x,tx,u),lerp(y,ty,u),tx>=x?1:-1];
   let opts={alpha:u>.8?1-(u-.8)*5:1};
   if(a.id==='frog'){p[1]-=Math.abs(Math.sin(u*Math.PI*2))*23;opts.frame=5;}
   if(a.id==='woodlouse'&&u<.35){p[0]=x;p[1]=y;opts.frame=5;}
   if(a.id==='millipede'&&u<.35){p[0]=x;p[1]=y;opts.frame=8;}
   if(a.id==='mole')opts.frame=5;
   if(a.id==='beetle')opts.frame=8;
   if(a.id==='beeworker')opts.frame=8;
   renderActor(ctx,a,t,s.work,p,opts);return true;
  });
  ctx.restore();
  if(event?.kind==='cycle'){
   // Each biological stage is its own illustration, never an artificial morph.
   // Camera moves through the habitat, crossfades to macro art, then returns.
   const u=clamp(age/event.duration),alpha=Math.min(ease(age/850),ease((event.duration-age)/850));
   const ending=!!event.hero&&u>.78;
   let step=Math.min(event.frames.length-1,Math.floor(clamp((u-.08)/.70)*event.frames.length));
   const stage=event.labels[step]||'';
   ctx.save();ctx.globalAlpha=1;
   if(ending&&loaded.has(event.hero)){
    plate(ctx,event.hero,event.heroCell??0,1.02+(u-.78)*.18,.5,.49,alpha);
    setLabel(event,event.id==='bee-cycle'?'Worker development · about 21 days':event.detail);
   }else {
    plate(ctx,event.bg,event.bgCell,1.05,.5,.5,alpha);
    ctx.fillStyle='rgba(16,17,10,'+(.15*alpha)+')';ctx.fillRect(0,0,W,H);
    const artIsPlate=event.art==='ant-chamber-and-fungi-stages';
    if(artIsPlate)plate(ctx,event.art,event.frames[step],1.05,.5,.5,alpha);
    else {
     const stageProgress=clamp((u-.08)/.70)*event.frames.length-step, blend=step>0?ease(stageProgress/.16):1;
     const size=Math.min(470,380+35*Math.sin(u*Math.PI)),angle=reduced?0:Math.sin(u*TAU)*.012;
     if(blend<1)sprite(ctx,event.art,event.frames[step-1],W/2,285,size,1,angle,alpha*(1-blend));
     sprite(ctx,event.art,event.frames[step],W/2,285,size,1,angle,alpha*blend);
    }
    setLabel(event,stage+' · accelerated development');
   }
   ctx.restore();
  }else if(event)setLabel(event);
  host.dataset.animals=String(list.length);host.dataset.species=list.map(a=>a.id).join(',');
  host.dataset.retreats=String(departures.length);
  host.dataset.alerts=String(departures.filter(d=>now-d.start>=0&&now-d.start<1000).length);
  frame=requestAnimationFrame(draw);
 }
 return {show,stop,replay,reset,prepare,isReady:t=>ready.has(t)};
}
