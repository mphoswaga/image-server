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
  antqueen:['ant-life-stages',[1],86], antworker:['ant-and-beetle-poses',[3,4,5],69],
  fish:['pond-and-dragonfly-poses',[0,1],56], fish2:['pond-and-dragonfly-poses',[0,1],43],
  frog:['pond-and-dragonfly-poses',[3],72], dragonfly:['pond-and-dragonfly-poses',[7,8],59],
  butterfly:['butterfly-and-honeybee-poses',[0,1,2],54], beequeen:['honeybee-life-stages',[6],86],
  beeworker:['butterfly-and-honeybee-poses',[3,4,5],64],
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
// The first appearance is one atomic presentation: development, then an
// unobstructed shot of the adult in the actual habitat. The visual gate never
// changes the round's earned time, construction, or competition score.
const lifeFor={
 ants:{worm:'worm-cycle',woodlouse:'woodlouse-cycle',millipede:'millipede-cycle',beetle:'beetle-cycle',glowworm:'glowworm-cycle',mole:'mole-cycle',fungus:'fungi-cycle'},
 bees:{fish:'fish-cycle',frog:'frog-cycle',dragonfly:'dragonfly-cycle',butterfly:'butterfly-cycle'}
};
const names={worm:'Earthworm emerges',woodlouse:'Young woodlouse emerges',millipede:'Millipede enters the soil',beetle:'Adult ground beetle emerges',glowworm:'Adult glowworm emerges',mole:'Mole explores its burrow',fungus:'Mushrooms appear',fish:'Fish swims into the pond',frog:'Frog hops onto the bank',dragonfly:'Dragonfly takes flight',butterfly:'Butterfly takes flight','ant-founding':'First ant worker emerges','bee-founding':'Honeybee workers join the colony'};
const firstCycle=(theme,id,at,rank,source,actor=id)=>{
 const e=cycles[theme].find(c=>c.id===source);
 const lifeDuration=Math.max(3450,e.labels.length*900+500);
 return {...e,id,at,rank,first:true,actor,revealText:names[id],lifeDuration,duration:lifeDuration+(id.endsWith('founding')?3100:2100)};
};
const focus=(at,id,title,rank,x,y)=>({at,id,title,rank,kind:'focus',x,y,duration:5200});
export function natureEvents(theme) {
 const first=opening[theme].map(([at,id,title,rank])=>lifeFor[theme][id]
  ?firstCycle(theme,id,at,rank,lifeFor[theme][id])
  :{at,id,title,rank,first:true,actor:id,kind:'arrival',duration:2100});
 if(theme==='ants') {
  first.push(firstCycle(theme,'ant-founding',50000,9,'ant-founding','antworker'));
  return [...first,
   focus(80000,'ant-excavation','Workers excavate a food-store tunnel',10,535,330),
   focus(120000,'ant-nursery','Workers tend the brood',10,370,377),
   focus(190000,'ant-food','Foraging ants bring food to the nest',10,620,330),
   focus(330000,'ant-expansion','A growing network of rooms and burrows',10,482,390)];
 }
 first.push(firstCycle(theme,'bee-founding',50000,8,'bee-cycle','beeworker'));
 return [...first,
  focus(80000,'bee-foraging','Foragers visit wildflowers and return with pollen',9,620,255),
  focus(120000,'bee-nursery','The queen and nurse bees tend the brood',9,841,218),
  focus(190000,'bee-stores','Honey and pollen accumulate in storage cells',9,839,190),
  focus(270000,'bee-expansion','Workers maintain and enlarge the comb',9,841,214)];
}
export function natureDiscoveries(theme, quiet) {
 return natureEvents(theme).filter(e=>e.at<=quiet);
}
// First arrivals are never coalesced or discarded. One short reveal follows
// every lifecycle, before the next arrival can claim the camera.
export function createEventScheduler(theme, initialQuiet=0) {
 const all=natureEvents(theme);
 let prior=initialQuiet, pending=[], lastEnd=-Infinity;
 return {
  update({quiet,rank,now,enabled=true,healthy=true,mode='full',active=false}) {
   if(quiet<prior){prior=quiet;pending=[];}
   if(quiet>prior) {pending.push(...all.filter(e=>e.at>prior&&e.at<=quiet));prior=quiet;}
   pending=pending.filter(e=>e.first||quiet-e.at<90000);
   if(!enabled||mode==='fixed'||mode==='classic'){pending=[];return null;}
   if(!healthy||active)return null;
   const first=pending.find(e=>e.first);
   if(first){
    if(first.rank>rank||now-lastEnd<100)return null;
    pending=pending.filter(e=>e.id!==first.id);return first;
   }
   if(now-lastEnd<(mode==='subtle'?18000:6500))return null;
   const event=pending.find(e=>e.rank<=rank);
   if(event)pending=pending.filter(e=>e.id!==event.id);
   return event||null;
  },
  retry(e){if(e?.first&&!pending.some(p=>p.id===e.id))pending.unshift(e);},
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
const extras=theme=>[...new Set(['weather-and-particles',...natureEvents(theme).filter(e=>e.kind==='cycle').flatMap(e=>[e.bg,e.art,e.hero].filter(Boolean))])];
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
// Natural cutaway lighting for the main colony inhabitants. Raise the dark
// chitin midtones while retaining its black/brown colour, texture and legs.
// A soft, narrow reflected-light edge separates transparent sprites from
// similarly coloured soil. Process the existing artwork once per pose.
export function enhanceAntPixels(source,width,height){
 const output=new Uint8ClampedArray(source.length);
 const near=Math.max(1,Math.round(width/143)),far=near*2;
 const offsets=r=>[[r,0],[-r,0],[0,r],[0,-r],[r,r],[r,-r],[-r,r],[-r,-r]];
 const n1=offsets(near),n2=offsets(far);
 function nearby(x,y,points){
  let a=0;
  for(const [dx,dy] of points){
   const nx=x+dx,ny=y+dy;
   if(nx>=0&&nx<width&&ny>=0&&ny<height)a=Math.max(a,source[(ny*width+nx)*4+3]);
  }
  return a/255;
 }
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const i=(y*width+x)*4,a=source[i+3]/255;
  const rim=a===1?0:(1-a)*Math.max(nearby(x,y,n1)*.38,nearby(x,y,n2)*.12);
  const opacity=a+rim;
  if(!opacity)continue;
  const luma=.2126*source[i]+.7152*source[i+1]+.0722*source[i+2];
  const lift=(255*Math.pow(luma/255,.63)-luma)*1.03+8*(1-luma/255);
  // Very slightly neutralise colour noise; keep the species' dark chitin.
  const lit=[clamp(source[i]*.85+luma*.15+lift+9,0,255),clamp(source[i+1]*.85+luma*.15+lift+3,0,255),clamp(source[i+2]*.85+luma*.15+lift-5,0,255)];
  const light=[190,155,118];
  for(let c=0;c<3;c++)output[i+c]=(lit[c]*a+light[c]*rim)/opacity;
  output[i+3]=opacity*255;
 }
 return output;
}
const enhancedAntFrames=new Map();
function enhancedAntFrame(name,n,im,sx,sy,sw,sh){
 const key=name+':'+n;
 if(!enhancedAntFrames.has(key)){
  const tile=document.createElement('canvas');
  tile.width=Math.ceil(sw);tile.height=Math.ceil(sh);
  const c=tile.getContext('2d',{willReadFrequently:true});
  c.drawImage(im,sx,sy,sw,sh,0,0,tile.width,tile.height);
  const data=c.getImageData(0,0,tile.width,tile.height);
  data.data.set(enhanceAntPixels(data.data,tile.width,tile.height));c.putImageData(data,0,0);
  enhancedAntFrames.set(key,tile);
 }
 return enhancedAntFrames.get(key);
}
function sprite(ctx,name,n,x,y,w,dir=1,angle=0,alpha=1,antLight=false){
 const im=loaded.get(name);if(!im||!w)return;
 const [sx,sy,sw,sh]=section(im,name,n);
 const h=w*sh/sw;
 ctx.save();ctx.globalAlpha=alpha;ctx.translate(x,y);ctx.rotate(angle);ctx.scale(dir,1);
 if(antLight){
  const tile=enhancedAntFrame(name,n,im,sx,sy,sw,sh);
  ctx.drawImage(tile,-w/2,-h/2,w,h);
 }else ctx.drawImage(im,sx,sy,sw,sh,-w/2,-h/2,w,h);
 ctx.restore();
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
const queenRoom=[480,325], entrance=[[469,257],[471,267],[488,286],queenRoom];
// One common path definition controls the excavated tunnel AND the worker.
// Occupants can never run through the surrounding soil.
const roomPlans=[
 {name:'Brood nursery',at:50000,end:78000,path:[queenRoom,[440,340],[408,366],[354,374]],rx:50,ry:31,job:'brood'},
 {name:'Food store',at:78000,end:155000,path:[queenRoom,[526,323],[570,341],[622,338]],rx:55,ry:31,job:'food'},
 {name:'Nursery',at:155000,end:300000,path:[queenRoom,[482,380],[463,420],[431,458]],rx:53,ry:29,job:'brood'},
 {name:'Seed store',at:300000,end:600000,path:[queenRoom,[529,369],[568,410],[622,449]],rx:54,ry:29,job:'food'},
 {name:'Deep chamber',at:600000,end:900000,path:[[354,374],[317,410],[281,467]],rx:46,ry:29,job:'dig'},
 {name:'Lower chamber',at:900000,end:1200000,path:[[622,338],[659,377],[689,452]],rx:43,ry:30,job:'dig'},
];
function nestLayout(s){
 return roomPlans.map(r=>({...r,f:clamp((s.work-r.at)/(r.end-r.at))})).filter(r=>r.f>0);
}
export function pathPoint(points,f){
 const lengths=points.slice(1).map((p,i)=>Math.hypot(p[0]-points[i][0],p[1]-points[i][1]));
 let distance=clamp(f)*lengths.reduce((sum,n)=>sum+n,0);
 for(let i=0;i<lengths.length;i++){
  if(distance<=lengths[i]||i===lengths.length-1){
   const u=lengths[i]?clamp(distance/lengths[i]):0,a=points[i],b=points[i+1];
   return [lerp(a[0],b[0],u),lerp(a[1],b[1],u),Math.atan2(b[1]-a[1],b[0]-a[0])];
  }
  distance-=lengths[i];
 }
 return [...points[0],0];
}
// Actual bank coordinates, not a bobbing sprite. The frog crouches, pushes
// off, travels horizontally along its arc, lands, rests, and turns.
export function frogPose(t){
 const bank=[[454,303],[490,313],[530,338],[569,357],[530,338],[490,313]];
 const n=Math.floor(t/3.2),phase=(t/3.2)%1,from=bank[n%bank.length],to=bank[(n+1)%bank.length];
 const u=clamp((phase-.38)/.36),x=lerp(from[0],to[0],u),base=lerp(from[1],to[1],u),air=Math.sin(u*Math.PI);
 return [x,base-25*air,to[0]>=from[0]?1:-1,{frame:phase<.29||phase>.8?3:phase<.38||phase>.74?4:5,air,base}];
}
function antWorkerPose(a,t,s){
 const available=nestLayout(s),newest=available.at(-1),complete=available.filter(r=>r.f>=.95);
 const role=a.i%4, trip=Math.floor((t+a.i*2.1)/13), phase=((t+a.i*2.1)%13)/13;
 let plan;
 if((a.i===0&&trip%3===0)||role===3||!newest)plan={path:[...entrance].reverse(),f:1,job:'forage'};
 else if(role===1&&complete.length)plan=complete[a.i%complete.length];
 else if(role===2&&complete.length>1)plan=complete.find(r=>r.job==='food')||complete[0];
 else plan=newest;
 plan=plan||{path:[...entrance].reverse(),f:1,job:'forage'};
 // Later chambers branch from existing rooms; route via their parent.
 let path=plan.path;
 if(path[0]!==queenRoom&&plan.job!=='forage'){
  const parent=roomPlans.find(r=>r.path.at(-1)===path[0]||r.path.at(-1)[0]===path[0][0]&&r.path.at(-1)[1]===path[0][1]);
  if(parent){
   const end=pathPoint(path,plan.f);
   path=[...parent.path,end.slice(0,2)];
   plan={...plan,f:1};
  }
 }
 const moving=phase<.43||phase>.57, f=phase<.43?ease(phase/.43):phase<.57?1:ease((1-phase)/.43);
 const [x,y,theta]=pathPoint(path,f*plan.f);
 const outbound=phase<.5,heading=theta+(outbound?0:Math.PI);
 const dig=plan.f<.995&&phase>=.43&&phase<=.57;
 const carrying=!outbound&&!dig&&plan.job!=='brood';
 const brood=outbound&&plan.job==='brood'&&!dig&&plan.f>.94;
 return [x,y,Math.cos(heading)>=0?1:-1,{angle:Math.atan2(Math.sin(heading),Math.abs(Math.cos(heading))),job:dig?'dig':brood?'brood':carrying?'carry':'walk',moving}];
}
function beeWorkerPose(a,t,s){
 // Young nurse/builders remain on the cutaway comb; foragers actually leave,
 // land on a flower, collect pollen, and return to a visible storage cell.
 const loop=18,p=((t+a.i*3.8)%loop)/loop,land=blooms[a.i%blooms.length];
 const hive=[827+(a.i%3)*21,223+(a.i%2)*33];
 const indoor=a.i>0&&a.i%3!==0;
 if(indoor){
  const q=(t*.065+a.i*.23)%1,x=804+Math.sin(q*TAU)*35,y=213+Math.cos(q*TAU)*42;
  return [x,y,Math.cos(q*TAU)>0?1:-1,{job:a.i%3===1?'nurse':'wax',p}];
 }
 const f=p<.35?ease(p/.35):p<.48?1:p<.86?ease((.86-p)/.38):0;
 const x=lerp(hive[0],land[0],f),y=lerp(hive[1],land[1]-28,f)-Math.sin(f*Math.PI)*65;
 return [x,y,p<.42?-1:1,{job:p>=.35&&p<.48?'collect':p>=.48&&p<.86?'pollen':p>=.86?'deposit':'fly',p}];
}
// Contact points in the 960 x 540 cutaway. Ground dwellers use their feet
// as anchors. Burrowers excavate the same centreline they follow.
const trails={
 worm:{width:59,depth:24,speed:17,job:'loosen soil',path:[[79,300],[131,304],[169,322],[180,357],[153,391],[99,409],[63,448],[88,485],[162,500],[213,477]]},
 mole:{width:79,depth:58,speed:24,job:'dig',path:[[679,507],[765,499],[783,451],[829,433],[886,438],[916,405],[894,370],[846,358],[797,373],[784,410]]},
 woodlouse:{width:32,speed:15,job:'eat litter',path:[[185,255],[226,255],[276,253],[315,251],[362,250],[409,252]]},
 millipede:{width:58,speed:19,job:'shred leaves',path:[[853,224],[808,236],[768,241],[734,248],[696,249],[640,248],[588,252],[538,252]]},
 beetle:{width:38,speed:32,job:'search under stones',path:[[18,238],[28,234],[40,230],[75,222],[112,218],[146,220],[169,229],[181,242],[207,247],[246,243],[285,245]]},
 glowworm:{width:35,speed:12,job:'glow',path:[[736,235],[695,232],[660,237],[623,239],[577,242],[526,241],[482,242],[443,239],[395,238]]},
};
for(const tr of Object.values(trails)){
 tr.length=tr.path.slice(1).reduce((n,[x,y],i)=>n+Math.hypot(x-tr.path[i][0],y-tr.path[i][1]),0);
 // Different destinations and pauses on successive trips. A full traversal
 // opens a burrow before any shorter side trips use it.
 let prev=0,end=0;
 tr.legs=[1,.18,.68,0,.82,.39,1,0].map((to,i)=>{
  const start=end, duration=tr.length*Math.abs(to-prev)/(tr.speed*(1+.19*Math.sin(i*3.9+tr.speed)));
  end+=duration+1.7+(i*1.47+tr.width)%3;
  const leg={from:prev,to,start,duration,end};prev=to;return leg;
 });
 tr.period=end;
}
export function habitatPose(id,t){
 const tr=trails[id],time=t%tr.period,leg=tr.legs.find(l=>time<l.end)||tr.legs[0];
 const u=clamp((time-leg.start)/leg.duration),rest=u>=1;
 const f=lerp(leg.from,leg.to,u*.64+ease(u)*.36);
 const [x,y]=pathPoint(tr.path,f),a=pathPoint(tr.path,f-.045),b=pathPoint(tr.path,f+.045);
 const dir=Math.sign(b[0]-a[0]||1)*Math.sign(leg.to-leg.from);
 const angle=Math.atan2((b[1]-a[1])*Math.sign(b[0]-a[0]||1),Math.abs(b[0]-a[0]));
 const opened=t>=tr.legs[0].duration?1:f;
 const job=rest?tr.job:tr.depth&&opened<1?'excavate':'travel';
 return [x,y,dir,{angle,job,rest,f,opened,phase:rest?(time-leg.start-leg.duration)/(leg.end-leg.start-leg.duration):u}];
}
// Cache the opaque footprint once per pose. Transparent atlas margins differ
// between walking frames and otherwise make feet hover or sink.
const footprints=new Map();
function footprint(sheet,frame){
 const key=sheet+':'+frame;
 if(footprints.has(key))return footprints.get(key);
 const im=loaded.get(sheet);if(!im)return null;
 const [sx,sy,sw,sh]=section(im,sheet,frame);
 const tile=document.createElement('canvas');tile.width=160;tile.height=Math.round(160*sh/sw);
 const c=tile.getContext('2d');c.drawImage(im,sx,sy,sw,sh,0,0,tile.width,tile.height);
 const data=c.getImageData(0,0,tile.width,tile.height).data;
 let l=tile.width,r=0,top=tile.height,bottom=0;
 for(let j=0;j<tile.height;j++)for(let i=0;i<tile.width;i++)if(data[(j*tile.width+i)*4+3]>64){
  l=Math.min(l,i);r=Math.max(r,i);top=Math.min(top,j);bottom=Math.max(bottom,j);
 }
 if(r<=l||bottom<=top)return null;
 const crop=[sx+sw*Math.max(0,l-2)/160,sy+sh*Math.max(0,top-2)/tile.height,
  sw*(Math.min(160,r+3)-Math.max(0,l-2))/160,sh*(Math.min(tile.height,bottom+3)-Math.max(0,top-2))/tile.height];
 footprints.set(key,crop);return crop;
}
function drawResident(ctx,id,t,pos,opts){
 const [x,y,dir,act]=pos,tr=trails[id],[sheet,frames]=sprites[id];
 const frame=opts.frame??frames[act?.rest?0:Math.floor(t*(id==='beetle'?7:3.3))%frames.length];
 const crop=footprint(sheet,frame);if(!crop)return;
 const alpha=opts.alpha??1,phase=act?.phase||0;
 const stretch=id==='worm'&&!act?.rest?1+.09*Math.sin(5*t):1;
 const w=tr.width*stretch,h=Math.min(tr.width*crop[3]/crop[2]/stretch,tr.depth||35);
 const floor=tr.depth?tr.depth*.43:0;
 ctx.save();ctx.translate(x,y);ctx.rotate(act?.angle||0);ctx.globalAlpha=alpha;
 ctx.fillStyle='rgba(16,10,4,.52)';ctx.beginPath();ctx.ellipse(0,floor,w*.46,Math.max(2,h*.09),0,0,TAU);ctx.fill();
 ctx.scale(dir,1);
 if(id==='glowworm'){
  const r=(act?.rest?49:25)+9*Math.sin(t*3);
  const g=ctx.createRadialGradient(-11,-5,0,-11,-5,r);
  g.addColorStop(0,'#ebff88cf');g.addColorStop(1,'#b8ff4800');ctx.fillStyle=g;ctx.fillRect(-11-r,-5-r,2*r,2*r);
 }
 if(id==='beetle'&&act?.rest){
  ctx.fillStyle='#78624a';ctx.beginPath();ctx.ellipse(19,-3,10,5,-.25,0,TAU);ctx.fill();
  ctx.translate(3*Math.sin(phase*Math.PI),2*Math.sin(phase*Math.PI));
 }
 if(act?.rest&&['woodlouse','millipede'].includes(id)){
  ctx.save();ctx.translate(w*.47,-3);ctx.rotate(-.38);ctx.scale(1-.75*phase,1);
  ctx.fillStyle='#b88135';ctx.beginPath();ctx.ellipse(7,0,12,4,0,0,TAU);ctx.fill();
  ctx.strokeStyle='#71461e';ctx.beginPath();ctx.moveTo(-5,0);ctx.lineTo(18,0);ctx.stroke();ctx.restore();
 }
 ctx.translate(0,floor);
 if(act?.rest)ctx.rotate(.065*Math.sin(7*t));
 if(id==='worm'||id==='glowworm')ctx.scale(-1,1);
 ctx.drawImage(loaded.get(sheet),...crop,-w/2,-h,w,h);
 ctx.restore();
 if(tr.depth&&act?.job==='excavate'){
  const [dx,dy]=pathPoint(tr.path,act.opened);
  for(let i=0;i<8;i++){
   const u=(t*1.7+i*.37)%1;
   circle(ctx,dx+dir*w*.39-dir*u*w*.45,dy+floor-4-Math.sin(u*Math.PI)*(5+i*1.3),1+i%3,'#b98b60',alpha*(1-u));
  }
 }
}
// Repaint small pieces of the actual foreground over feet, stones and
// roots. The mask stays fixed in world space during close-ups.
function foreground(ctx,wet){
 ctx.save();ctx.beginPath();
 for(const [x,y,rx,ry,a] of [[77,226,11,5,-.19],[125,225,13,5,.05],[168,237,9,5,.36],[804,235,43,6,-.36],[735,250,36,5,-.22],[196,257,20,5,0]]){
  ctx.moveTo(x+rx*Math.cos(a),y+rx*Math.sin(a));ctx.ellipse(x,y,rx,ry,a,0,TAU);ctx.closePath();
 }
 for(let x=185;x<720;x+=9){
  const y=253+3*Math.sin(x*.032);ctx.moveTo(x,y+3);ctx.lineTo(x+5*Math.sin(x),y-5-7*Math.sin(x*.37));ctx.lineTo(x+3,y+3);ctx.closePath();
 }
 ctx.clip();plate(ctx,'ant-colony-dry');plate(ctx,'ant-colony-restored',0,1,.5,.5,wet);ctx.restore();
}
function position(a,t,s){
 if(trails[a.id])return habitatPose(a.id,t);
 const sin=Math.sin,cos=Math.cos;
 switch(a.id){
  case 'antqueen':return [480+sin(t*.22)*5,319,1];
  case 'antworker':return antWorkerPose(a,t,s);
  case 'fish':return [120+sin(t*.52)*72,418+sin(t*.73)*7,cos(t*.52)<0?-1:1];
  case 'fish2':return [262+sin(t*.69+2)*62,442+sin(t*.66+1)*12,cos(t*.69+2)<0?-1:1];
  case 'frog':return frogPose(t);
  case 'dragonfly':return [215+sin(t*.74)*125,271+sin(t*1.0)*26,cos(t*.74)<0?-1:1];
  case 'butterfly':return [475+sin(t*.56)*105,274+sin(t*.94)*36,cos(t*.56)<0?-1:1];
  case 'beequeen':return [842+sin(t*.21)*12,201+sin(t*.17)*7,-1];
  case 'beeworker':return beeWorkerPose(a,t,s);
  default:return [480,270,1];
 }
}
function renderActor(ctx,a,t,s,pos,opts={}){
 if(trails[a.id])return drawResident(ctx,a.id,t,pos,opts);
 const [sheet,frames,w]=sprites[a.id], [x,y,dir,action]=pos;
 let frame=frames[Math.floor(t*(a.id==='beeworker'||a.id==='butterfly'||a.id==='dragonfly'?12:3))%frames.length];
 let useSheet=sheet, flip=1, angle=0;
 if(a.id==='antworker'){
  const job=action?.job;
  if(job==='dig'){useSheet='ant-life-stages';frame=2;}
  else if(job==='brood'){useSheet='ant-life-stages';frame=7;}
  else if(job==='carry'){frame=Math.floor(t*7)%3;}
  else {frame=3+Math.floor(t*7)%3;flip=-1;}
  angle=(action?.angle||0)*dir;
 }
 if(a.id==='beeworker'){
  if(action?.job==='collect'){frame=7; }
  if(action?.job==='pollen')frame=7;
  if(['deposit','nurse','wax'].includes(action?.job)){
   useSheet='honeybee-life-stages';frame=action.job==='nurse'?7:action.job==='wax'?8:5;flip=-1;
  }
 }
 if(a.id==='frog'){frame=action?.frame??3;angle=action?.air?-.22*action.air*dir:0;}
 if(opts.frame!=null){frame=opts.frame;if(a.id==='antworker'){useSheet=sheet;flip=frame>=3?-1:1;}}
 if(opts.sheet)useSheet=opts.sheet;
 if(a.id==='glowworm'||a.id==='beequeen')flip=-1;
 if(a.id==='beeworker'&&frame===8&&useSheet===sheet)flip=-1;
 sprite(ctx,useSheet,frame,x,y,w*(opts.scale||1),flip*dir,opts.angle??angle,opts.alpha??1,a.id==='antworker'||a.id==='antqueen');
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
 for(const [size,col,alpha] of [[width+8,'#392318',.85],[width+5,texture(ctx)||'#806044',1],[width,'#392819',.96],[width-5,texture(ctx)||'#59402d',.42]]){
  const lens=points.slice(1).map((p,i)=>Math.hypot(p[0]-points[i][0],p[1]-points[i][1]));
  let remaining=clamp(f)*lens.reduce((a,b)=>a+b,0);
  ctx.beginPath();ctx.moveTo(...points[0]);
  for(let i=0;i<lens.length;i++){
   const v=clamp(remaining/lens[i]);
   ctx.lineTo(lerp(points[i][0],points[i+1][0],v),lerp(points[i][1],points[i+1][1],v));remaining-=lens[i];if(remaining<=0)break;
  }
  ctx.globalAlpha=alpha;ctx.lineWidth=size;ctx.strokeStyle=col;ctx.stroke();
 }ctx.restore();
}
let chamberImage=null;
function chamberStamp(){
 if(!chamberImage&&loaded.has('ant-chamber-and-fungi-stages')){
  const im=loaded.get('ant-chamber-and-fungi-stages'),[x,y,w,h]=section(im,'ant-chamber-and-fungi-stages',0);
  const tile=document.createElement('canvas');tile.width=256;tile.height=160;
  const c=tile.getContext('2d');
  // Close crop of a real illustrated soil chamber, feathered around the
  // perimeter at runtime so it blends with the underground panorama.
  c.drawImage(im,x+w*.265,y+h*.385,w*.47,h*.32,0,0,256,160);
  c.globalCompositeOperation='destination-in';c.save();c.translate(128,80);c.scale(128,80);
  const mask=c.createRadialGradient(0,0,.74,0,0,1);
  mask.addColorStop(0,'#fff');mask.addColorStop(.83,'#fff');mask.addColorStop(1,'#ffffff00');
  c.fillStyle=mask;c.fillRect(-1,-1,2,2);c.restore();chamberImage=tile;
 }
 return chamberImage;
}
function chamber(ctx,x,y,rx,ry){
 const stamp=chamberStamp();
 const g=ctx.createRadialGradient(x,y-ry*.48,3,x,y,rx);
 g.addColorStop(0,'#2b1a0f');g.addColorStop(.72,'#44301f');g.addColorStop(1,'#6f5135');
 ctx.save();ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,TAU);ctx.clip();
 ctx.fillStyle=g;ctx.fillRect(x-rx,y-ry,rx*2,ry*2);
 if(stamp){ctx.drawImage(stamp,x-rx,y-ry,rx*2,ry*2);}
 else{ctx.globalAlpha=.32;ctx.fillStyle=texture(ctx)||'#765138';ctx.fillRect(x-rx,y-ry,rx*2,ry*2);}
 ctx.restore();
}
function roomCaption(ctx,x,y,text){
 ctx.save();ctx.font='600 11px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';
 ctx.shadowColor='#140d08';ctx.shadowBlur=4;ctx.fillStyle='#f5e0bc';ctx.fillText(text,x,y);ctx.restore();
}
function seed(ctx,x,y,r,angle){
 ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.fillStyle='#cba76c';ctx.strokeStyle='#684729';ctx.lineWidth=.8;ctx.beginPath();ctx.ellipse(0,0,r,r*.55,0,0,TAU);ctx.fill();ctx.stroke();ctx.restore();
}
function nestArt(ctx,s,t){
 if(s.rank<9)return;
 const layout=nestLayout(s);
 strokeTunnel(ctx,entrance,1,27);
 for(const r of layout){
  strokeTunnel(ctx,r.path,r.f,35);
  if(r.f>.64){const q=r.path.at(-1),u=ease((r.f-.64)/.35);chamber(ctx,q[0],q[1],Math.max(8,r.rx*u),Math.max(6,r.ry*u));}
 }
 // Founding chamber is deliberately large enough to see the queen and brood.
 chamber(ctx,queenRoom[0],queenRoom[1],66,38);
 sprite(ctx,'ant-life-stages',3,455,343,38);
 sprite(ctx,'ant-life-stages',4,505,343,37);
 if(s.work>=72000)sprite(ctx,'ant-life-stages',5,491,351,28);
 roomCaption(ctx,480,292,'Queen & brood');
 for(const r of layout){
  const [x,y]=r.path.at(-1);
  if(r.f>.94){
   if(r.job==='brood'){
    sprite(ctx,'ant-life-stages',3,x-20,y+7,34);sprite(ctx,'ant-life-stages',4,x+11,y+7,35);
    sprite(ctx,'ant-life-stages',5,x+32,y+12,26);
   }else if(r.job==='food'){
    const n=Math.min(15,4+Math.floor(Math.max(0,s.work-r.end)/9000));
    for(let i=0;i<n;i++)seed(ctx,x-28+(i%6)*10,y+5+Math.floor(i/6)*8,4.5+(i%3),i**2);
    if(s.work>180000)sprite(ctx,'vegetation-and-fungi',7,x+23,y+8,40);
   }
   if(r.job!=='dig')roomCaption(ctx,x,y-r.ry+3,r.name);
  }else if(r.f<.96&&s.rank>=10){
   const [dx,dy]=pathPoint(r.path,r.f);
   for(let i=0;i<6;i++){
    const u=(t*.9+i*.17)%1;circle(ctx,dx+Math.cos(i*2.3)*u*15,dy+Math.sin(i*2.3)*u*9,1.3+(i%3)*.4,'#b88a60',(1-u)*.7);
   }
  }
 }
}
function combArt(ctx,s,t){
 if(s.rank<8)return;
 const stage=s.work<105000?0:s.work<240000?1:2;
 // The hollow is a natural cutaway: real wax modules, actual honey,
 // pollen and exposed brood instead of opaque decorative rooms.
 const size=stage===0?175:stage===1?210:226;
 sprite(ctx,'honeycomb-modules',stage,836,171,size);
 const strength=clamp((s.work-50000)/16000);
 sprite(ctx,'honeycomb-modules',5,808,242,82,1,0,Math.max(.82,strength));
 sprite(ctx,'honeybee-life-stages',0,783,227,31);
 if(s.work>=65000)sprite(ctx,'honeybee-life-stages',1,814,251,33);
 if(s.work>=80000)sprite(ctx,'honeycomb-modules',4,875,244,75,1,0,.95);
 if(s.work>=110000)sprite(ctx,'honeycomb-modules',3,870,183,78,1,0,.96);
 roomCaption(ctx,803,278,'Brood');
 if(s.work>=80000)roomCaption(ctx,877,274,'Pollen');
 if(s.work>=110000)roomCaption(ctx,875,143,'Honey');
 // Golden pollen turns up on the stores after a forager's return, not at
 // arbitrary times in open air.
 if(s.work>=80000&&s.rank>=9){
  const f=(t%18)/18;if(f>.86)for(let i=0;i<6;i++)circle(ctx,861+i*3,243+Math.sin(i)*4,1.4,'#f8c957',Math.sin((f-.86)/.14*Math.PI)*.9);
 }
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
 for(const [x,y,w] of [[203,243,47],[334,234,48],[691,234,50]])sprite(ctx,props[0],8,x,y,w);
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
 if(a.id==='frog')return [625,391];
 if(a.id==='worm')return [x-52,y+45];
 if(a.id==='mole')return [x+102,y+40];
 if(a.id==='antworker'||a.id==='antqueen')return [480,420];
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
 let oldRank,firsts=[],seen=new Set(),departures=[],arrivals=new Map(),lastPos=new Map(),cam={x:W/2,y:H/2,z:1},wet=0,lastMs=0,clock=0,labelKey='';
 function resize(){
  const box=host.getBoundingClientRect();
  if(box.width<1||box.height<1)return;
  const cssW=Math.min(box.width,box.height*W/H),cssH=cssW*H/W;
  canvas.style.width=cssW+'px';canvas.style.height=cssH+'px';
  // Use empty portrait letterbox space for the educational caption instead
  // of covering the animal, while preserving the full wide habitat.
  const verticalGap=(box.height-cssH)/2;
  host.dataset.letterbox=verticalGap>=76?'vertical':'none';
  host.style.setProperty('--nature-half-height',(cssH/2)+'px');
  const w=Math.min(1672,Math.max(480,Math.round(cssW*Math.min(1.6,devicePixelRatio||1))));
  if(canvas.width!==w){canvas.width=w;canvas.height=Math.round(w*H/W);}
 }
 const ro=new ResizeObserver(resize);ro.observe(host);
 function reset(){
  event=null;oldRank=undefined;firsts=[];seen.clear();departures=[];arrivals.clear();lastPos.clear();scheduler=null;cam={x:W/2,y:H/2,z:1};wet=0;clock=0;lastMs=0;label.hidden=true;labelKey='';for(const key of ['event','phase','alerts','retreats','zoom','species','visibleRank','rooms','jobs','frogX','frogY'])delete host.dataset[key];
 }
 function setLabel(e,stage=''){
  const key=e?e.id+'|'+e.phase+'|'+stage:'';
  if(key===labelKey)return;labelKey=key;
  label.hidden=!e;
  if(e){
   title.textContent=e.phase==='reveal'&&e.revealText?e.revealText:e.kind==='focus'?e.title:labelOf(e);
   subtitle.textContent=stage|| (e.phase==='reveal'?'Now in the habitat':e.kind==='cycle'?e.detail:'');
  }
 }
 function revealEvent(e){
  if(e.phase==='reveal')return;
  e.phase='reveal';
  if(e.first&&!e.manual)seen.add(e.id);
  host.dataset.phase='reveal';
  setLabel(e);
 }
 function beginEvent(e,now,manual=false){
  event={...e,start:now,manual,phase:e.kind==='cycle'?'life':e.kind==='focus'?'focus':'arrival'};
  host.dataset.event=e.id;host.dataset.phase=event.phase;
  if(e.kind==='arrival'&&e.first&&!manual)seen.add(e.id);
  setLabel(event);
 }
 function finishEvent(now,interrupted=false){
  if(!event)return;
  if(interrupted&&event.first&&!event.manual&&!seen.has(event.id))scheduler?.retry(event);
  scheduler?.ended(now);event=null;delete host.dataset.event;delete host.dataset.phase;setLabel(null);
 }
 function visualRank(s){
  const blocked=firsts.find(e=>!seen.has(e.id)&&e.rank<=s.rank);
  return blocked?Math.min(s.rank,blocked.rank-1):s.rank;
 }
 function actorTime(a,now,t){
  const born=arrivals.get(actorKey(a));return born==null||preference.matches?t:Math.max(0,(now-born)/1000);
 }
 function syncVisible(s,now){
  const rank=visualRank(s);
  if(s.playing&&oldRank!==undefined&&rank<oldRank&&s.missing){
   const present=actorList(s.theme,oldRank).filter(a=>a.rank>rank);
   for(const [i,a] of present.reverse().entries()){
    const pos=lastPos.get(actorKey(a))||position(a,clock,s);
    departures.push({a,pos,start:now+Math.min(1100,i*110),end:retreatPoint(a,pos)});
    arrivals.delete(actorKey(a));
   }
  }
  for(const a of actorList(s.theme,rank))if(oldRank!==undefined&&a.rank>oldRank)arrivals.set(actorKey(a),now);
  oldRank=rank;host.dataset.visibleRank=String(rank);
  return {...s,rank};
 }
 function show(s){
  requestedTheme=s.theme;
  if(!ready.has(s.theme)){
   if(!loading.has(s.theme))prepare(s.theme).then(()=>{if(requestedTheme===s.theme)onReady();}).catch(e=>onError(s.theme,e));
   return false;
  }
  const now=performance.now();
  if(!state||state.theme!==s.theme||s.quiet<state.quiet||(!state.playing&&s.playing)){
   reset();scheduler=createEventScheduler(s.theme,s.quiet);
   firsts=natureEvents(s.theme).filter(e=>e.first);
   // Previously banked discoveries need not hatch again every lesson.
   for(const e of firsts)if(e.at<=s.quiet||e.rank<=s.rank)seen.add(e.id);
  }
  if(!scheduler)scheduler=createEventScheduler(s.theme,s.quiet);
  if(!s.healthy&&s.playing&&event)finishEvent(now,true);
  const skip=preference.matches||s.camera==='fixed'||s.camera==='classic';
  if(skip){
   if(event&&!event.manual)finishEvent(now);
   for(const e of firsts)if(e.at<=s.quiet||e.rank<=s.rank)seen.add(e.id);
  }
  if(oldRank===undefined)wet=s.wet;
  state=s;active=true;
  host.hidden=false;host.dataset.rank=String(s.rank);
  if(host.dataset.theme!==s.theme)host.dataset.theme=s.theme;
  const moisture=s.rank>=1?'restored':'dry';if(host.dataset.moisture!==moisture)host.dataset.moisture=moisture;
  if(!shown){shown=true;resize();}
  if(s.playing&&(!event||!event.manual)){
   const next=scheduler.update({quiet:s.quiet,rank:s.rank,now,enabled:!skip,healthy:s.healthy,mode:s.camera,active:!!event});
   if(next)beginEvent(next,now);
  }
  syncVisible(s,now);
  if(!frame)frame=requestAnimationFrame(draw);
  return true;
 }
 function replay(e){
  if(!state||!e||!active)return false;
  if(e.kind==='cycle')for(const n of [e.bg,e.art,e.hero].filter(Boolean))image(n).catch(()=>{});
  if(event)finishEvent(performance.now(),true);
  beginEvent(e,performance.now(),true);return true;
 }
 function stop(){
  active=false;shown=false;requestedTheme=null;cancelAnimationFrame(frame);frame=0;state=null;reset();host.hidden=true;
 }
 function draw(now){
  frame=0;if(!active||!state||!host.isConnected)return;
  if(lastMs&&now-lastMs<28){frame=requestAnimationFrame(draw);return;}
  const dt=lastMs?clamp((now-lastMs)/1000,0,.12):0;lastMs=now;
  const reduced=preference.matches;
  if(!reduced)clock+=dt;
  const t=reduced?0:clock;
  wet=lerp(wet,state.wet,reduced?1:clamp(dt*2.8));
  if(Math.abs(wet-state.wet)<.005)wet=state.wet;
  let age=event?now-event.start:0;
  if(event?.kind==='cycle'&&age>=event.lifeDuration&&event.phase==='life')revealEvent(event);
  if(event&&(age>=event.duration||(!event.manual&&state.playing&&!state.healthy)))finishEvent(now,age<event.duration);
  const s=syncVisible(state,now);
  let target={x:W/2,y:H/2,z:1};
  if(event&&!reduced){
   let progress=Math.min(ease(age/450),ease((event.duration-age)/580));
   if(event.kind==='cycle'&&event.phase==='life'){
    const p=event.actor==='fish'?[160,425]:event.actor==='frog'?[470,303]:event.actor==='dragonfly'?[215,270]:event.actor==='butterfly'?[490,260]:state.theme==='ants'?[480,325]:[836,205];
    target={x:lerp(W/2,p[0],progress),y:lerp(H/2,p[1],progress),z:1+.45*progress};
   }else if(event.kind==='focus'){
    const jobs={'ant-excavation':['dig'],'ant-nursery':['brood'],'ant-food':['carry'],'bee-foraging':['collect','pollen'],'bee-nursery':['nurse'],'bee-stores':['deposit'],'bee-expansion':['wax']};
    const matches=jobs[event.id]||[];
    const workers=actorList(s.theme,s.rank).filter(a=>a.id.endsWith('worker')).map(a=>position(a,actorTime(a,now,t),s));
    const worker=workers.filter(p=>matches.includes(p[3]?.job)).sort((a,b)=>Math.hypot(a[0]-event.x,a[1]-event.y)-Math.hypot(b[0]-event.x,b[1]-event.y))[0];
    // Hold both the room and relevant worker in the shot. The wide habitat
    // is always restored before the next quiet/noise interaction.
    const x=worker?lerp(event.x,worker[0],.50):event.x,y=worker?lerp(event.y,worker[1],.48):event.y;
    target={x,y,z:1+(event.id==='bee-foraging'?.55:1.18)*progress};
   }else{
    const id=event.actor||event.id,a=actorList(s.theme,s.rank).find(a=>a.id===id);
    const p=a?position(a,actorTime(a,now,t),s):id==='flowers'?[490,315]:id==='fungus'?[95,255]:[480,325];
    // Return from the macro plate to the actual live newcomer. Track its
    // movement closely for the whole reveal, including the landing.
    target={x:p[0],y:p[1],z:1+(event.phase==='reveal'?1.03:.65)*progress};
   }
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
  if(s.theme==='ants'){
   for(const a of actorList(s.theme,s.rank)){
    const tr=trails[a.id];if(!tr?.depth)continue;
    const p=habitatPose(a.id,actorTime(a,now,t));
    strokeTunnel(ctx,tr.path,p[3].opened,tr.depth);
   }
   for(const d of departures){
    const tr=trails[d.a.id];if(tr?.depth)strokeTunnel(ctx,tr.path,d.pos[3].opened,tr.depth);
   }
   fungiArt(ctx,s);nestArt(ctx,s,t);
  }
  else {flowersArt(ctx,s,t);combArt(ctx,s,t);}
  effects(ctx,s,t,!reduced);
  const list=actorList(s.theme,s.rank);
  for(const a of list){
   const time=actorTime(a,now,t);let p=position(a,time,s),entered=arrivals.get(actorKey(a)),fraction=entered==null||reduced?1:ease((now-entered)/850);
   if(fraction<1&&!trails[a.id]&&!['antworker','antqueen','beequeen','beeworker','frog'].includes(a.id)){
    // A newly hatched ant starts in the chamber; other newcomers enter
    // from their natural habitat edges. The queen is already in her chamber.
    const from=a.id==='antworker'?queenRoom:a.id==='antqueen'||a.id==='beequeen'?p:a.id==='beeworker'?[837,208]:a.id==='frog'?[454,303]:retreatPoint(a,p);
    p=[lerp(from[0],p[0],fraction),lerp(from[1],p[1],fraction),p[2],p[3],p[4]];
   }
   if(a.id==='frog'){
    const base=p[3]?.base??p[1];ctx.save();ctx.globalAlpha=.25;ctx.fillStyle='#222016';ctx.beginPath();ctx.ellipse(p[0],base+12,17,4,0,0,TAU);ctx.fill();ctx.restore();
   }
   lastPos.set(actorKey(a),p);
   renderActor(ctx,a,time,s,p,{alpha:trails[a.id]?fraction:Math.max(.65,fraction)});
  }
  departures=departures.filter(d=>{
   const age=now-d.start;
   if(age>3000)return false;
   const [x,y,dir]=d.pos,a=d.a;
   if(age<1000){renderActor(ctx,a,0,s,d.pos,{frame:sprites[a.id][1][0]});if(age>=0)badge(ctx,x,y-sprites[a.id][2]*.34-8);return true;}
   const u=ease((age-1000)/2000);
   if(reduced){renderActor(ctx,a,0,s,d.pos,{alpha:1-u});return true;}
   if(trails[a.id]){
    const tr=trails[a.id],act=d.pos[3];
    const f=lerp(act.f,act.f>.5&&!tr.depth?1:0,u);
    const [px,py,angle]=pathPoint(tr.path,f);
    const right=Math.cos(angle)>=0;
    const slope=right?angle:angle-Math.sign(angle)*Math.PI;
    renderActor(ctx,a,t,s,[px,py,(right?1:-1)*(act.f>.5&&!tr.depth?1:-1),{angle:slope}],{alpha:1-ease((u-.65)/.35)});
    return true;
   }
   const [tx,ty]=d.end;const p=[lerp(x,tx,u),lerp(y,ty,u),tx>=x?1:-1];
   let opts={alpha:u>.8?1-(u-.8)*5:1};
   if(a.id==='frog'){p[1]-=Math.abs(Math.sin(u*Math.PI*2))*23;opts.frame=5;}
   if(a.id==='woodlouse'&&u<.35){p[0]=x;p[1]=y;opts.frame=5;}
   if(a.id==='millipede'&&u<.35){p[0]=x;p[1]=y;opts.frame=8;}
   if(a.id==='mole')opts.frame=5;
   if(a.id==='beetle')opts.frame=8;
   if(a.id==='beeworker')opts.frame=8;
   renderActor(ctx,a,t,s,p,opts);return true;
  });
  if(s.theme==='ants'&&s.rank>=2)foreground(ctx,wet);
  ctx.restore();
  if(event?.kind==='cycle'&&event.phase==='life'){
   // Each biological stage is its own illustration, never an artificial morph.
   // Camera moves through the habitat, crossfades to macro art, then returns.
   const u=clamp(age/event.lifeDuration),alpha=Math.min(ease(age/300),ease((event.lifeDuration-age)/350));
   const ending=!!event.hero&&u>.86;
   let step=Math.min(event.frames.length-1,Math.floor(clamp((u-.04)/.81)*event.frames.length));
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
     const stageProgress=clamp((u-.04)/.81)*event.frames.length-step, blend=step>0?ease(stageProgress/.16):1;
     const size=Math.min(470,380+35*Math.sin(u*Math.PI)),angle=reduced?0:Math.sin(u*TAU)*.012;
     if(blend<1)sprite(ctx,event.art,event.frames[step-1],W/2,285,size,1,angle,alpha*(1-blend));
     sprite(ctx,event.art,event.frames[step],W/2,285,size,1,angle,alpha*blend);
    }
    setLabel(event,stage+' · accelerated development');
   }
   ctx.restore();
  }else if(event)setLabel(event,event.phase==='reveal'?'Now in the habitat':'');
  host.dataset.rooms=String(s.theme==='ants'&&s.rank>=9?1+nestLayout(s).filter(r=>r.f>.94).length:s.theme==='bees'&&s.rank>=8?1+Number(s.work>=80000)+Number(s.work>=110000):0);
  host.dataset.jobs=list.filter(a=>a.id.endsWith('worker')).map(a=>lastPos.get(actorKey(a))?.[3]?.job||'walk').join(',');
  const frog=lastPos.get('frog:0');if(list.some(a=>a.id==='frog')&&frog){host.dataset.frogX=frog[0].toFixed(2);host.dataset.frogY=frog[1].toFixed(2);}else{delete host.dataset.frogX;delete host.dataset.frogY;}
  host.dataset.animals=String(list.length);host.dataset.species=list.map(a=>a.id).join(',');
  host.dataset.retreats=String(departures.length);
  host.dataset.alerts=String(departures.filter(d=>now-d.start>=0&&now-d.start<1000).length);
  frame=requestAnimationFrame(draw);
 }
 return {show,stop,replay,reset,prepare,isReady:t=>ready.has(t)};
}
