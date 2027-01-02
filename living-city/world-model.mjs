import {itinerary,travelPose,terminal} from './trips.mjs';
import {districts,roadRoute,planJourney,busPose,advanceJourney,roundedRoad,hireRoute} from './streets.mjs?v=11';
import {HOME_PLOTS,HOME_TIERS,cityHomeId} from './catalog.mjs?v=11';
// Living City: shared navigable map and deterministic simulation. Pure model so
// the production app can use it without a browser or fictional reward data.
export const WORLD_LIST = [
 {id:'hcmc',name:'Ho Chi Minh City',country:'Vietnam',xs:[6,15,25],ys:[5,13,23],river:'east',landmarks:['Bến Thành Market','Central Post Office','Bitexco Tower','Landmark 81','Saigon River'],theme:{grass:'#87ba83',park:'#72a975',sand:'#c8c6a0',water:'#66b5c5',road:'#5f7678',roof:'#b96c4e',building:'#edcc96',bus:'#54a488',sky:'#b6e6e7',mountain:'#9dc4b3'},style:'tropical'},
 {id:'nyc',name:'New York City',country:'USA',xs:[5,14,25],ys:[5,14,23],river:'east',landmarks:['Empire State Building','Central Park','Brooklyn Bridge','Harbour & Statue of Liberty'],theme:{grass:'#90b27a',park:'#729c68',sand:'#c5c8b7',water:'#79afc5',road:'#596c78',roof:'#698598',building:'#d1d6d4',bus:'#eec35a',sky:'#b6d9ee',mountain:'#a6bdc9'},style:'metro'},
 {id:'capetown',name:'Cape Town',country:'South Africa',xs:[6,16,26],ys:[5,14,23],river:'north',landmarks:['Table Mountain','V&A Waterfront','Bo-Kaap','Cape Town Stadium'],theme:{grass:'#9bba7a',park:'#79a46e',sand:'#d4c9ab',water:'#68b7d4',road:'#637d83',roof:'#dd9264',building:'#f2d2a3',bus:'#c6644c',sky:'#b6e0eb',mountain:'#75999b'},style:'coast'},
 {id:'riyadh',name:'Riyadh',country:'Saudi Arabia',xs:[5,15,26],ys:[5,13,23],river:null,landmarks:['Kingdom Centre','Al Faisaliah Tower','Masmak Fortress','Palm Square'],theme:{grass:'#cbb78b',park:'#9cbe83',sand:'#e3cfac',water:'#83c4c0',road:'#857c70',roof:'#ad875e',building:'#efdbc0',bus:'#55a37d',sky:'#f6deba',mountain:'#d4bda0'},style:'desert'},
 {id:'london',name:'London',country:'United Kingdom',xs:[6,16,25],ys:[5,13,23],river:'east',landmarks:['Elizabeth Tower','Tower Bridge','London Eye','Thames','Red buses'],theme:{grass:'#91b18a',park:'#77a27c',sand:'#c1c7b8',water:'#84b6c6',road:'#65767d',roof:'#b7786d',building:'#d7b8a4',bus:'#d84d55',sky:'#cbdbe6',mountain:'#aabdc0'},style:'heritage'}
];
export const SIZE={x:58,y:50};
const homeIds=HOME_PLOTS.map(p=>p.id);
export const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const nodeId=(x,y)=>x+':'+y;
const sizeEast=c=>SIZE.x-5;
export function buildWorld(id){
 const original=WORLD_LIST.find(x=>x.id===id)||WORLD_LIST[0],c={...original,xs:[...original.xs,...districts[original.id].east],ys:[...original.ys,...districts[original.id].south]}, {xs,ys}=c;
 const streetNodes=[];for(let i=0;i<xs.length;i++)for(let j=0;j<ys.length;j++)streetNodes.push({id:nodeId(i,j),x:xs[i]+1,y:ys[j]+1,i,j});
 const places=[
 {id:'station',name:c.style==='metro'?'Subway station':c.style==='desert'?'Metro station':'City bus station',i:0,j:2,activity:'Arriving'},
 {id:'market',name:c.landmarks[0],i:0,j:0,activity:'Shopping'},
 {id:'library',name:c.style==='tropical'?'Post Office':'City library',i:1,j:0,activity:'Reading'},
 {id:'park',name:c.id==='nyc'?'Central Park':c.id==='riyadh'?'Palm Square':'City park',i:1,j:1,activity:'Playing'},
 {id:'cafe',name:'Café & friends',i:2,j:0,activity:'Meeting friends'},
 {id:'waterfront',name:c.river?'Waterfront promenade':'Shaded square',i:2,j:1,activity:'Exploring'},
 {id:'garden',name:'Community garden',i:0,j:1,activity:'Watering plants'},
 {id:'home',name:'Home neighbourhood',i:2,j:2,activity:'Going home'},
 {id:'garage',name:'City garage',i:1,j:2,activity:'Travel'}
 ].map(p=>({...p,node:nodeId(p.i,p.j)}));
 for(const id of ['bakery','books','flowers','friends','sports','transit','street'])places.push({id});
 for(const p of places)if(p.node){const n=streetNodes.find(n=>n.id===p.node);p.point={x:n.x,y:n.y}}

 const landmarks=[], buildings=[], parks=[], trees=[];
 const block=(i,j)=>({x:(i===0?1:xs[i-1]+1.6),y:(j===0?1:ys[j-1]+1.6),w:Math.max(1.1,(i===0?xs[0]-1.4:xs[i]-1.4)-(i===0?1:xs[i-1]+1.6)),d:Math.max(1.1,(j===0?ys[0]-1.4:ys[j]-1.4)-(j===0?1:ys[j-1]+1.6))});
 const make=(x,y,w,d,h,color,roof,type='block',label='',id=null)=>({x,y,w,d,h,color,roof,type,label,id,depth:x+y+w+d});
 const b00=block(0,0),b10=block(1,0),b20=block(2,0),b01=block(0,1),b11=block(1,1),b21=block(2,1),b02=block(0,2),b12=block(1,2),b22=block(2,2);
 const fillBlock=(b,scaleHeight=2,offset=0)=>{
  const cols=Math.max(1,Math.round(b.w/districts[c.id].lot)),rows=Math.max(1,Math.round(b.d/districts[c.id].lot));
  const ww=b.w/cols-.24,dd=b.d/rows-.26;
  for(let i=0;i<cols;i++)for(let j=0;j<rows;j++){
   const k=(i+3*j+offset)%4;
   buildings.push(make(b.x+i*b.w/cols,b.y+j*b.d/rows,ww,dd,scaleHeight*(.67+k*.18),[c.theme.building,'#b5d0cc','#d5b2a1','#e7ce9c'][k],c.theme.roof,k===0?'house':'block',''));
  }
 };
 // Landmarks are geometry, not a distant flat background. Their labels can be
 // shown with the city locator, and they don't occupy the pedestrian graph.
 const first=c.id==='hcmc'?['market','Bến Thành Market',1.55]:c.id==='nyc'?['empire','Empire State Building',5.8]:c.id==='riyadh'?['fort','Masmak Fortress',2.2]:c.id==='london'?['clock','Elizabeth Tower',3.0]:['waterfront','V&A Waterfront',1.45];
 const second=c.id==='hcmc'?['post','Central Post Office',1.6]:c.id==='nyc'?['tower','Manhattan skyline',3.6]:c.id==='riyadh'?['kingdom','Kingdom Centre',5.4]:c.id==='london'?['post','Westminster',2.1]:['house','Bo-Kaap',1.65];
 const third=c.id==='hcmc'?['bitexco','Bitexco Tower',6.1]:c.id==='nyc'?['tower','Harbour skyline',4.5]:c.id==='riyadh'?['faisaliah','Al Faisaliah Tower',5.3]:c.id==='london'?['wheel','London Eye',2.7]:['stadium','Cape Town Stadium',2.2];
 for(const [b,d] of [[b00,first],[b10,second],[b20,third]]){
  let ww=Math.min(b.w-.24,d[2]>3?2.5:4.0),dd=Math.min(b.d-.24,d[2]>3?2.6:3.5);
  landmarks.push(make(b.x+.12,b.y+.12,ww,dd,d[2],c.theme.building,c.theme.roof,d[0],d[1]));
  if(b.w-ww>1.70)fillBlock({x:b.x+ww+.45,y:b.y,w:b.w-ww-.45,d:b.d},1.9,2);
  if(b.d-dd>1.1)fillBlock({x:b.x,y:b.y+dd+.35,w:ww,d:b.d-dd-.35},1.6,1);
 }
 if(c.river==='east'){
  landmarks.push(make(sizeEast(c),ys[1]-.72,5.2,1.44,1.75,'#b7c6c4','#76929a','bridge',c.id==='london'?'Tower Bridge':c.id==='nyc'?'Brooklyn Bridge':'Ba Son Bridge'));
  if(c.id==='nyc')landmarks.push(make(SIZE.x-2.2,ys[2]+.8,.7,.7,3.25,'#8bbbab','#729d97','statue','Statue of Liberty'));
 }
 if(c.id==='hcmc')fillBlock(b21,2.3,2);
 else fillBlock(b21,1.8,1);
 parks.push({...b01,name:'Community garden',kind:'garden'},{...b11,name:c.id==='nyc'?'Central Park':c.id==='riyadh'?'Palm Square':'City park',kind:'park'});
 if(c.id==='capetown'){for(let k=0;k<3;k++)buildings.push(make(b02.x+k*(b02.w/3),b02.y+.3,Math.max(.5,b02.w/3-.18),b02.d-.5,1.2,['#e99a9d','#8bcfbf','#f4ca6d'][k],'#8b8f8a','house','Bo-Kaap'))}
 else fillBlock(b02,1.65,0);
 const station=make(b12.x+.15,b12.y+.2,Math.min(b12.w-.3,4.4),Math.min(b12.d-.4,1.8),1.05,'#d3c4a2','#5f9197','station','City station');buildings.push(station);
 // Real property parcels: apartments share the central residential block;
 // villas and estates have separate landscaped plots outside the dense core.
 const propertyLocations=[[2,2],[2,2],[5,2],[5,4],[0,5],[4,5]];
 for(const [k,p] of HOME_PLOTS.entries()){
  const tier=HOME_TIERS.find(t=>t.id===p.tier),[i,j]=propertyLocations[k],b=block(i,j),apart=p.tier==='apartment';
  const ww=apart?Math.min(2.7,b.w*.42):Math.min(p.tier==='villa'?4.30:5.8,b.w-.35),dd=apart?Math.min(3.5,b.d-.8):Math.min(p.tier==='villa'?3.1:4.35,b.d-.8);
  const x=apart?b.x+.18+k*(b.w*.50):b.x+(b.w-ww)*.5,y=b.y+.30;
  const h=p.tier==='apartment'?3.3:p.tier==='villa'?2.0:2.65,id=cityHomeId(c.id,p.id);
  const home=make(x,y,ww,dd,h,p.color||tier.color,p.roof||tier.roof,p.tier,p.name,id);
  home.property=true;home.tier=p.tier;home.indoor=true;home.entrance={x:x+ww*.52,y:y+dd+.08};home.plaza={x:home.entrance.x,y:ys[j]+.85};buildings.push(home);
  places.push({id,name:p.name,i,j,node:nodeId(i,j),point:home.entrance,plaza:home.plaza,interior:{x:home.entrance.x,y:home.entrance.y-.50},indoor:true,privateHome:true,activity:'At home',action:'inside'});
 }
 // Everyone has a community residence regardless of cash or debt.
 const shelterBlock=block(5,5),shelter=make(shelterBlock.x+.30,shelterBlock.y+.22,Math.min(4.6,shelterBlock.w-.6),Math.min(3.5,shelterBlock.d-.6),2.5,'#d3d8bd','#6b927b','apartment','Community Residence','community-home');
 shelter.property=true;shelter.tier='apartment';shelter.indoor=true;shelter.entrance={x:shelter.x+shelter.w*.52,y:shelter.y+shelter.d+.08};shelter.plaza={x:shelter.entrance.x,y:ys[5]+.85};buildings.push(shelter);
 places.push({id:'community-home',name:'Community Residence',i:5,j:5,node:nodeId(5,5),point:shelter.entrance,plaza:shelter.plaza,interior:{x:shelter.entrance.x,y:shelter.entrance.y-.55},indoor:true,communityHome:true,activity:'Resting at home',action:'inside'});
 for(const p of parks){
  for(const [dx,dy] of [[.3,.35],[p.w-.3,.4],[.35,p.d-.3],[p.w-.35,p.d-.3]])trees.push({x:p.x+dx,y:p.y+dy,kind:c.style==='desert'||c.style==='tropical'?'palm':'tree',depth:p.x+dx+p.y+dy});
 }

 // Each destination has a clear front, flanked by planting rather than furniture
 // on the walkway. Furniture is a separate footprint behind the activity.
 const activitySpots=[
  ['bakery','bakery',0,1, .32,'Buying a pastry','Pastry cart'],
  ['books','book',1,1,.78,'Reading a book','Reading corner'],
  ['flowers','garden',0,1,.75,'Watering flowers','Flower beds'],
  ['friends','cafe',1,1,.26,'Meeting friends','Meeting square'],
  ['sports','football',1,1,.53,'Playing football','Playground'],
  ['transit','busstop',0,2,.74,'Waiting for a bus','Bus stop'],
  ['street','cycle',2,2,.50,'Riding a bicycle','Cycle hire'],
  ['park','bench',1,1,.15,'Relaxing on a bench'],
  ['garden','garden',0,1,.48,'Watering plants'],
  ['cafe','cafe',2,3,.82,'Having a coffee'],
  ['library','book',2,4,.78,'Reading a book'],
  ['market','bakery',1,3,.25,'Buying food'],
  ['garage',null,1,2,.72,'Choosing a ride'],
  ['home',null,2,2,.75,'Going home'],
  ['waterfront',null,5,3,.60,'Exploring']
 ];
 for(const [id,action,i,j,percent,activity,name] of activitySpots){
  const dest=places.find(p=>p.id===id),b=block(i,j),x=b.x+b.w*percent;
  const y=id==='sports'?b.y+1.14:ys[j]-1;
  Object.assign(dest,{i,j,node:nodeId(i,j),point:{x,y},action,activity,name:name||dest.name});
 }
 const st=places[0];st.point={x:xs[0]+2.6,y:ys[2]+1};
 if(c.id==='hcmc'){
  const b=block(3,0);
  landmarks.push(make(b.x+.05,b.y+.10,2.0,2.35,2.2,'#e0a49c','#a85f4e','cathedral','Notre-Dame Cathedral'));
  landmarks.push(make(b.x+2.33,b.y+.10,2.4,2.3,1.5,'#f3d3a2','#a79473','post','City Hall'));
 }
 // Expanded 25-intersection city. Each commercial building has a real
 // doorway, a forecourt and a dedicated indoor activity, connected to a sidewalk.
 const publicBuildings=[
  {id:'mall',i:3,j:1,name:c.id==='hcmc'?'Vincom Centre':c.id==='capetown'?'V&A Shopping Centre':c.id==='riyadh'?'Riyadh Gallery':c.id==='nyc'?'City Galleria':'Westfield',type:'mall',h:2.75,color:'#c6d9dc',roof:'#8da9b0',activity:'Shopping inside the mall'},
  {id:'supermarket',i:3,j:2,name:'Fresh Market',type:'shop',h:2.12,color:'#f0cca3',roof:'#88ad83',activity:'Buying groceries'},
  {id:'school',i:1,j:3,name:'Community School',type:'school',h:2.35,color:'#efc789',roof:'#b87b61',activity:'Learning at school'},
  {id:'cinema',i:4,j:2,name:'City Cinema',type:'cinema',h:2.55,color:'#c4a3b7',roof:'#8b749d',activity:'Watching a film'},
  {id:'museum',i:0,j:3,name:'City Museum',type:'museum',h:2.5,color:'#f1d6ad',roof:'#87998b',activity:'Exploring the museum'},
  {id:'restaurant',i:2,j:3,name:'Corner Restaurant',type:'shop',h:2.12,color:'#e3ae80',roof:'#ac665e',activity:'Eating lunch'},
  {id:'toyshop',i:4,j:3,name:'Toy & Gift Shop',type:'shop',h:2.05,color:'#e6b7ce',roof:'#a57eaf',activity:'Shopping for gifts'},
  {id:'bakeryInside',i:1,j:2,name:'Sunrise Bakery',type:'shop',h:2.02,color:'#f3cc8d',roof:'#ab7151',activity:'Picking up fresh bread'},
  {id:'libraryInside',i:2,j:4,name:'City Library',type:'museum',h:2.30,color:'#cfc9aa',roof:'#719598',activity:'Reading inside the library'}
 ];
 const schoolLot={nyc:[4,4],hcmc:[3,4],london:[1,4],riyadh:[4,1],capetown:[4,4]}[id]||[3,4];
 const rotate={nyc:['museum','toyshop','restaurant'],london:['museum','cinema','supermarket'],capetown:['restaurant','toyshop','cinema'],riyadh:['cinema','restaurant','supermarket']}[id];
 if(rotate){
  const entries=rotate.map(id=>publicBuildings.find(b=>b.id===id));
  const sites=entries.map(({i,j})=>({i,j}));entries.forEach((b,k)=>Object.assign(b,sites[(k+1)%sites.length]));
 }
 for(const p of publicBuildings){
  if(p.id==='school')[p.i,p.j]=schoolLot;
  const b=block(p.i,p.j),w=Math.min(b.w-.5,p.id==='mall'?6.4:p.type==='museum'?4.5:3.8),d=Math.min(b.d-.65,p.id==='mall'?4.6:3.3);
  let xx=b.x+(b.w-w)*.5,yy=b.y+.12;let bw=w,bd=d;if(p.id==='bakeryInside'){xx=xs[0]+1.83;yy=ys[2]-4.12;bw=3.15;bd=2.04}
  const shop=make(xx,yy,bw,bd,p.h,p.color,p.roof,p.type,p.name,p.id);
  shop.entrance={x:xx+bw*.53,y:yy+bd+.075};shop.plaza={x:shop.entrance.x,y:ys[p.j]+.85};shop.indoor=true;buildings.push(shop);
  places.push({id:p.id,name:p.name,i:p.i,j:p.j,node:p.id==='bakeryInside'?nodeId(0,2):nodeId(p.i,p.j),point:shop.entrance,plaza:shop.plaza,interior:{x:shop.entrance.x,y:shop.entrance.y-.55},indoor:true,activity:p.activity,action:'inside'});
  if(p.id==='mall'){trees.push({x:xx-.22,y:yy+d+.3,kind:c.style==='tropical'||c.style==='desert'?'palm':'tree',depth:xx+yy+d+.1},{x:xx+w+.25,y:yy+d+.3,kind:'tree',depth:xx+w+yy+d+.55})}
 }
 // Outer districts leave room for smaller inhabitants, open plazas and a
 // connected loop beyond the original 25 intersections.
 for(const [i,j,height] of [[5,0,2.0],[2,5,1.6]]){
  const b=block(i,j);fillBlock(b,height,i+j);
 }
 for(const [i,j,id,name,action,activity] of [[5,1,'eastPark','East gardens','garden','Watering the garden'],[5,3,'promenadePark','Promenade park','bench','Resting in the park'],[1,5,'outerCafe','Garden café','cafe','Meeting friends'],[3,5,'outerBooks','Neighbourhood library','book','Reading outdoors']]){
  const b=block(i,j);parks.push({...b,kind:'park',name});
  const n=streetNodes.find(n=>n.id===nodeId(i,j));
  const point={x:b.x+b.w*.55,y:b.y+b.d*.65};
  places.push({id,name,i,j,node:n.id,point,action,activity});
 }
 // Additional skyline, parks, neighbourhoods and a sporting district.
 for(const [i,j,height] of [[3,0,3.9],[4,0,4.4],[4,1,2.5],[1,4,1.5],[3,4,2.25],[4,4,1.9]]){
  if(i===schoolLot[0]&&j===schoolLot[1])continue;const b=block(i,j);if(c.id==='hcmc'&&i===3&&j===0)continue;
  if(districts[c.id].gardens.includes(i+':'+j))parks.push({...b,kind:'park',name:districts[c.id].park});else fillBlock(b,height,i+j);
 }
 const lawn=block(1,3);parks.push({...lawn,name:'Station gardens',kind:'park'});
 const extra=block(3,3);parks.push({x:extra.x+.1,y:extra.y+.1,w:extra.w-.2,d:extra.d-.2,kind:'park',name:'Riverside gardens'});
 if(c.id==='capetown'){
  // The actual mountain occupies a dedicated landscape beyond the western blocks.
  landmarks.push(make(-10.8,5.4,10.3,12.0,5.9,'#758c82','#a9b7a0','mountain','Table Mountain','table-mountain'));
 }
 if(c.id==='hcmc'){
  const b=block(4,0);const tower=make(b.x+.92,b.y+.12,2.4,2.35,12.9,'#a2c8d8','#6f9cb4','landmark81','Landmark 81','landmark-81');

  for(let k=buildings.length-1;k>=0;k--){const q=buildings[k];if(q.x<tower.x+tower.w+.2&&q.x+q.w>tower.x-.2&&q.y<tower.y+tower.d+.2&&q.y+q.d>tower.y-.2)buildings.splice(k,1)}
  landmarks.push(tower);
 }
 // Fill safe roadside planting pockets and promenade trees without obscuring doors.
 for(const x of xs)for(const y of ys)for(const [dx,dy] of [[-1.75,-1.79],[1.87,-1.78],[-1.76,1.85],[1.8,1.76]]){
  const xx=x+dx,yy=y+dy;if(xx<0||yy<0||xx>=SIZE.x-1||yy>=SIZE.y-1||(c.river==='east'&&xx>SIZE.x-5)||(c.river==='north'&&yy>SIZE.y-3))continue;
  if([...buildings,...landmarks].some(b=>xx>b.x-.5&&xx<b.x+b.w+.5&&yy>b.y-.5&&yy<b.y+b.d+.5))continue;
  if(places.some(p=>Math.hypot(p.point.x-xx,p.point.y-yy)<1.35))continue;
  if(trees.some(t=>Math.hypot(t.x-xx,t.y-yy)<.8))continue;
  trees.push({x:xx,y:yy,kind:c.style==='tropical'||c.style==='desert'?'palm':'tree',depth:xx+yy})
 }
 for(const p of parks)for(const [dx,dy] of [[.55,p.d*.5],[p.w-.55,p.d*.5],[p.w*.5,.5],[p.w*.5,p.d-.5]]){
  if(p.w<1.6||p.d<1.6)continue;const xx=p.x+dx,yy=p.y+dy;
  if(!places.some(q=>Math.hypot(q.point.x-xx,q.point.y-yy)<1.2))trees.push({x:xx,y:yy,kind:c.style==='tropical'?'palm':'tree',depth:xx+yy})
 }
 // Looser, natural tree belts break up the grid and frame the outskirts.
 // Keep trees off navigable streets, commercial forecourts and waterways.
 for(let k=0;k<45;k++){
  const x=k%2===0?-1.8+Math.sin(k*2.1)*1.4:2+(k*11.73)%48,
        y=k%2===0?2+(k*9.77)%44:-1.8+Math.cos(k*1.67)*1.5;
  if(c.id==='capetown'&&x<0&&y>3&&y<18)continue;
  if(c.river==='east'&&x>SIZE.x-6||c.river==='north'&&y>SIZE.y-4)continue;
  if([...buildings,...landmarks].some(b=>x>b.x-.6&&x<b.x+b.w+.6&&y>b.y-.6&&y<b.y+b.d+.6))continue;
  if(trees.some(t=>Math.hypot(t.x-x,t.y-y)<1.25))continue;
  trees.push({x,y,kind:c.style==='desert'||c.style==='tropical'?'palm':'tree',depth:x+y});
 }
 const w={...c,size:SIZE,streetNodes,places,buildings:[...buildings,...landmarks],parks,trees,station:places[0],homeIds:homeIds.map(id=>cityHomeId(c.id,id))};
 return districts.prepare(w,block);
}
export function route(world,from,to){
 const ns=world.streetNodes,a=ns.find(n=>n.id===from),b=ns.find(n=>n.id===to);if(!a||!b)return [];
 let i=a.i,j=a.j,out=[a];while(i!==b.i){i+=Math.sign(b.i-i);out.push(ns.find(n=>n.i===i&&n.j===j))}
 while(j!==b.j){j+=Math.sign(b.j-j);out.push(ns.find(n=>n.i===i&&n.j===j))}return out.map(n=>({...n}));
}
const random=(seed)=>{let h=2166136261;for(const ch of String(seed)){h^=ch.charCodeAt(0);h=Math.imul(h,16777619)}return (h>>>0)/4294967296}
export const classProgress=(p,id)=>p?.[id]||{rounds:0,quietSeconds:0,gardens:0};
export function recordRound(p,id,result){
 if(result.practice||!result.completed||result.validSeconds<1)return p;
 const old=classProgress(p,id),total=old.quietSeconds+result.quietSeconds;
 return {...p,[id]:{rounds:old.rounds+1,quietSeconds:total,gardens:Math.min(5,Math.floor(total/45))}};
}
export function residentSet(species,learners){
 if(learners[0]?.alias)return learners.map(p=>({id:p.id,name:p.alias,speciesId:p.species,isLearner:true}));
 const ids=new Set(learners.map(p=>p.species)),used=new Set(learners.map(p=>p.name.toLowerCase()));
 const aliases={sam:'Sami',nimbus:'Cloud',pip:'Pippin'};
 const locals=species.filter(s=>!ids.has(s.id)).map(s=>{
  let name=s.name;
  if(used.has(name.toLowerCase()))name=aliases[name.toLowerCase()]||name+' (local)';
  let n=2,base=name;while(used.has(name.toLowerCase()))name=base+' '+n++;
  used.add(name.toLowerCase());return{id:s.id,name,speciesId:s.id,isLearner:false};
 });
 return [...learners.map(p=>({id:p.id,name:p.name,speciesId:p.species,isLearner:true})),...locals];
}
export class CitySimulation{
 constructor(world,residents){
  this.world=world;this.bus=null;this.traffic=Array.from({length:18},(_,i)=>({...trafficPosition(world,i,0),clock:0}));this.residents=residents;this.time=0;this.clock=8*60;this.dayMode='auto';this.weather='sun';this.active=[];this.arrival=null;this.lastArrival=null;this.round=null;this.event=null;this.eventSeq=0;this.roundRoster=[];this.paused=false;this.ownership={};this.explore();
 }
 makeResident(d,index){
  const station=this.world.streetNodes.find(x=>x.id===this.world.station.node),r={...d,index,x:station.x+(index%3-.9)*.16,y:station.y+(index%4-.9)*.12,node:station.id,target:null,path:[],segment:0,speed:.77+random(d.id)*.49,wait:index*.22,activity:'Arriving',motion:'idle',time:0,facing:1,greet:0,next:0,action:null,placeId:null,activitySince:0,arrivalAge:0,inside:null,doorPhase:null,doorTime:0,traveling:false,tripVehicle:null,parkedVehicle:null,travelEnd:0,mealPending:false};
  return r;
 }
 explore(){
  const present=this.round?.classEntry?this.roundRoster:this.residents;
  this.bus=null;this.busView=null;this.lastArrival=null;this.round=null;this.arrival=null;this.event=null;this.active=present.map((d,i)=>this.makeResident(d,i));const exploring=this.world.places.filter(p=>p.id!=='station'&&!p.privateHome&&!p.communityHome);for(const r of this.active){const a=exploring[r.index%exploring.length],n=this.world.streetNodes.find(n=>n.id===a.node);
   if(r.index>=exploring.length){
    // Additional residents walk in from distinct points on the station pavement.
    r.x=this.world.station.point.x+1.2*(r.index-exploring.length+1);
    r.y=this.world.station.point.y;r.node=this.world.station.node;
    this.visit(r,a);continue;
   }
   r.x=a.point.x;r.y=a.point.y;r.node=n.id;r.wait=6+random(r.id)*5;r.activity=a.activity;r.action=a.action||null;r.placeId=a.id;r.activitySince=this.time;
   if(a.indoor){r.x=a.plaza.x;r.y=a.plaza.y;r.wait=0;r.action=null;r.placeId=null;r.target=a;r.path=[{id:a.node,...a.point}];r.segment=0;r.activity='Walking to '+a.name}
  }
 }
 arriveByVehicle(d,index,vehicle){
  const a=this.makeResident(d,index),w=this.world;
  const bay=w.bays.filter(b=>!this.active.some(r=>r.parkedVehicle?.bay===b||r.destinationBay===b))
   .sort((x,y)=>dist(x,w.station.point)-dist(y,w.station.point))[0];
  // Enter on the opposite side of the street and pull into a free kerb space.
  const road=bay?.road??w.ys[1],x=!bay||bay.x>w.xs[1]?w.xs[0]:w.xs.at(-1);
  const sign=bay&&x>bay.x?-1:1,start={x,y:road+sign*.28,road};
  const end=bay||{x:w.xs[1]+2.4,y:road+.62,road,curb:road+1,sign:1};
  Object.assign(a,{x,y:start.y,facing:sign,traveling:true,tripVehicle:vehicle,wait:0,arrivalRide:true,
   target:{name:'the city'},destinationBay:bay,roadDirection:{dx:sign,dy:0},path:roadRoute(w,start,end)});
  if(bay)a.path.at(-1).park=bay;else a.path.at(-1).returnBike=true;
  a.path.push({x:end.x,y:end.curb,mode:'alight'});
  return a;
 }
 // Start the demo with bus passengers, then feature one of each owned ride.
 arrangeDemo(){
  const pool=this.roundRoster.slice(),ordered=[];
  const take=tier=>{
   const i=pool.findIndex(p=>(this.ownership[p.id]?.vehicle?.tier||'bus')===tier);
   if(i>=0)ordered.push(...pool.splice(i,1));
  };
  for(const tier of ['bus','bus','bicycle','bus','scooter','bus','car'])take(tier);
  this.roundRoster=ordered.concat(pool);
  this.round.demoEntry=true;
 }
 startRound({duration,present,practice,participants=null}){
  duration=clamp(Number(duration)||120,10,1800);present=clamp(Math.floor(Number(present)||4),1,this.residents.length);
  const candidates=participants?this.residents.filter(r=>participants.includes(r.id)):this.residents;present=Math.min(present,candidates.length);if(!present)return;const pool=candidates.slice(0,present);
  for(let i=pool.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[pool[i],pool[j]]=[pool[j],pool[i]]}this.roundRoster=pool;
  this.bus=null;this.busView=null;this.event=null;this.round={duration,present,practice:!!practice,elapsed:0,quietSeconds:0,validSeconds:0,completed:false,arrived:0,lastCredit:null};this.active=[];this.lastArrival=null;this.arrival=null;this.paused=false;
 }
 isNight(){return this.dayMode==='night'||(this.dayMode==='auto'&&(this.clock>=19*60||this.clock<6*60))}
 homeFor(r){const owned=this.ownership[r.id]?.home;return this.world.places.find(p=>p.id===owned?.id)||this.world.places.find(p=>p.id==='community-home')}
 setOwnership(ownership){
  const prior=this.ownership;this.ownership=ownership||{};
  if(this.round?.practice&&!this.round.classEntry)return;
  for(const r of this.active){const a=this.ownership[r.id],old=prior[r.id];
   const current=item=>a?.rides?.find(v=>v.id===item.id)||(a?.vehicle?.id===item.id?a.vehicle:null);
   if(r.moored){
    const asset=a?.craft?.find(v=>v.id===r.moored.asset.id);
    if(asset)r.moored.asset=asset;else r.moored=null;
   }
   if(r.voyage){
    const craft=a?.craft?.find(v=>v.id===r.voyage.asset.id);
    if(craft)r.voyage.asset=craft;else this.disembark(r);
   }
   if(r.parkedVehicle&&a?.rides){
    const paint=current(r.parkedVehicle.asset);
    if(paint)r.parkedVehicle.asset=paint;else r.parkedVehicle=null;
   }
   if(r.request?.vehicle?.id&&a?.rides)r.request.vehicle=current(r.request.vehicle);
   if(r.tripVehicle?.id&&a?.rides&&current(r.tripVehicle))r.tripVehicle=current(r.tripVehicle);
   const lostRide=old?.vehicle?.id!==a?.vehicle?.id&&!a?.vehicle;
   const soldTrip=a?.rides&&r.tripVehicle?.id&&!current(r.tripVehicle);
   if((lostRide||soldTrip)&&!r.onHire){
    r.transfer=null;r.parkedVehicle=null;
    if(r.traveling)r.retiring=true;
    else{
     r.tripVehicle=null;
     if(r.arrivalRide){
      r.arrivalRide=false;r.arrivalAge=1;r.greet=1.9;r.target=null;
      const kerb=r.path.at(-1);if(kerb){r.x=kerb.x;r.y=kerb.y}
     }else if(r.target)this.visit(r,r.target);
    }
   }
   // A companion may visit any home it owns, including a less expensive one.
   const sold=id=>this.world.homeIds.includes(id)&&!(a?.homes||[a?.home]).some(h=>h?.id===id);
   if(sold(r.request?.place.id))r.request=null;
   if(sold(r.target?.id)){
    // Finish the current road leg safely. Redirect from the pavement.
    if(r.transfer||r.traveling)r.redirectHome=true;
    else this.visit(r,this.homeFor(r));
   }
   if(r.doorPhase&&sold(r.placeId)){
    if(r.doorPhase==='inside'){r.forceExit=true;r.doorTime=Math.min(.5,r.doorTime)}
    if(r.doorPhase==='enter'){
     const place=this.world.places.find(p=>p.id===r.placeId);
     r.doorPhase=null;r.placeId=null;r.exitPlaza=place.plaza;
     this.visit(r,this.homeFor(r));
    }
   }
   if(a?.home&&old?.home?.id!==a.home.id&&!r.inside&&!r.doorPhase&&!r.redirectHome){
    const home=this.homeFor(r);if(home)this.visit(r,home);
   }
  }
 }
 launch(r,item,manual=false){
  const asset=this.ownership[r.id]?.craft?.find(a=>a.id===item.id);
  if(!asset)return false;
  const voyage=itinerary(this.world,asset);
  if(!voyage)return false;
  const busy=this.active.find(p=>p!==r&&p.voyage?.asset.domain===asset.domain);
  if(busy&&!manual)return false;
  if(busy)this.disembark(busy);
  for(const other of this.active)if(other.moored?.asset.domain===asset.domain)other.moored=null;
  Object.assign(r,{voyage,transfer:null,traveling:false,tripVehicle:null,roadDirection:null,onHire:false,
   target:null,placeId:null,inside:null,doorPhase:null,forceExit:false,exitPlaza:null,
   path:[],segment:0,destinationBay:null,request:null,action:null,greet:0,wait:0,joy:0,
   retiring:false,redirectHome:false,arrivalRide:false,arrivalAge:2,disembark:0,motion:'idle',
   activity:asset.domain==='water'?'Sailing · '+asset.name:'Flying · '+asset.name});
  Object.assign(r,travelPose(this.world,voyage));
  return true;
 }
 disembark(r){
  const {gate}=r.voyage;
  Object.assign(r,gate.point,{node:gate.node,voyage:null,z:0,dx:0,dy:0,moving:false,wait:1.6,greet:1.45,
   activity:'Back at '+gate.name,action:null,motion:'wave',joy:1.2});
 }
 scheduleMeals(ids){for(const r of this.active)if(ids.includes(r.id))r.mealPending=true}
 nextDestination(r){
  if(r.request){const req=r.request;r.request=null;this.visit(r,req.place,req.vehicle);return}
  const evening=this.isNight(),home=this.homeFor(r);let list=this.world.places.filter(p=>p.id!=='station'&&!p.privateHome&&!p.communityHome&&p.node!==r.node);
  if(r.mealPending&&!evening){r.mealPending=false;this.visit(r,this.world.places.find(p=>p.id==='restaurant'));return}
  if(evening&&home){this.visit(r,home);return}
  const craft=this.ownership[r.id]?.craft?.filter(a=>a.domain==='air'||this.world.river);
  if(craft?.length&&r.next%4===1&&(!this.round||this.round.completed)){
   const item=craft[Math.floor(r.next/4)%craft.length];
   if(!this.active.some(p=>p.voyage?.asset.domain===item.domain||p.target?.launch?.domain===item.domain)){
    const gate=terminal(this.world,item);r.next++;
    if(dist(r,gate.point)<.01)this.beginActivity(r,gate);else this.visit(r,gate);
    return;
   }
  }
  const open=list.filter(p=>this.active.filter(q=>q!==r&&(q.placeId===p.id||q.target?.id===p.id)).length<3);if(open.length)list=open;
  if(this.ownership[r.id]?.home&&r.next%5===4&&home)list=[home];
  const a=list[Math.floor(random(r.id+'-'+r.next++)*list.length)]||this.world.places[0];this.visit(r,a);
 }
 beginActivity(r,a){
  if(a?.launch&&this.launch(r,a.launch))return;
  if(a?.indoor){r.traveling=false;r.target=null;r.action=null;r.placeId=a.id;r.doorPhase='enter';r.doorTime=r.doorDuration=a.property||a.privateHome||a.communityHome?2.55:1.55;
   r.activity=a.privateHome?'Unlocking '+a.name:'Entering '+a.name;r.motion='walk';r.x=a.point.x;r.y=a.point.y;return}
  r.target=null;r.action=a?.action||null;r.placeId=a?.id||null;r.activity=a?.activity||'Exploring the city';r.activitySince=this.time;r.wait=7+random(r.id+r.next)*6;r.motion=r.action==='football'?'jump':'idle';
  if(r.action==='cycle')r.wait=.65;
  if(r.action==='cafe'){const friend=this.active.find(q=>q!==r&&q.action==='cafe'&&dist(q,r)<1.5);if(friend){r.greet=1.9;friend.greet=1.9;}}
  if(r.action)this.event={id:r.id,action:r.action,t:this.time,seq:++this.eventSeq};
 }
 visit(r,a,vehicleOverride=null){
  if(!a)return;
  if(vehicleOverride?.domain){this.launch(r,vehicleOverride,true);return}
  if(r.voyage){r.request={place:a,vehicle:vehicleOverride};return}
  if(r.doorPhase||r.disembark>0||r.traveling||r.onHire||r.transfer){r.request={place:a,vehicle:vehicleOverride};if(r.inside){r.forceExit=true;r.doorTime=Math.min(r.doorTime,.7)}return}
  const vehicle=vehicleOverride||this.ownership[r.id]?.vehicle;
  const trip=planJourney(this.world,r,a,vehicle,this.active,!!vehicleOverride);
  r.redirectHome=false;r.request=null;
  if(r.arrivalAge===1)r.arrivalAge=2;
  r.tripVehicle=trip.vehicle;r.path=trip.path;r.traveling=false;r.exitPlaza=null;
  r.segment=0;r.wait=0;r.target=a;r.action=null;r.placeId=null;r.motion='walk';r.activity='Walking to '+a.name;
 }
 step(dt,{validAudio=false,quiet=false}={}){
  dt=clamp(dt,0,.25);if(this.paused||dt<=0)return;
  this.time+=dt;if(this.dayMode==='auto')this.clock=(this.clock+dt*3.2)%1440;
  if(this.round&&!this.round.completed){
   const r=this.round,delta=Math.min(dt,r.duration-r.elapsed);r.elapsed+=delta;
   if(r.practice){r.quietSeconds+=delta;r.validSeconds+=delta}
   else if(validAudio){r.validSeconds+=delta;if(quiet)r.quietSeconds+=delta}
   const budget=r.duration*.75,expected=r.demoEntry
    ? Math.min(r.present,1+Math.floor(r.elapsed/3.3))
    : Math.min(r.present,Math.floor((r.quietSeconds+1e-8)/(budget/r.present)));
   // Bus comes to a stop and residents arrive one at a time; no fabricated quiet
   // credit and no removal of residents when noise is high.
   const arriving=this.roundRoster[r.arrived],ride=this.ownership[arriving?.id]?.vehicle;
   if(!this.arrival&&r.arrived<expected&&ride){
    const a=this.arriveByVehicle(arriving,r.arrived,ride);
    this.active.push(a);r.arrived++;this.lastArrival={id:a.id,t:this.time,transport:ride.tier};
    if(this.bus&&this.bus.leaveAt===Infinity)this.bus.leaveAt=this.time+.3;
   }
   else if(!this.arrival&&r.arrived<expected&&(!this.bus||this.time<=this.bus.leaveAt||this.time>this.bus.leaveAt+2.2)){if(!this.bus||this.time>this.bus.leaveAt+2.2)this.bus={since:this.time,approach:Math.min(2.45,budget/r.present*.38),leaveAt:Infinity};this.bus.leaveAt=Infinity;this.arrival={index:r.arrived,t:0,duration:Math.min(3.6,budget/r.present*.58),resident:this.roundRoster[r.arrived],transport:'bus'}}
   if(this.arrival){this.arrival.t+=delta;if(this.arrival.t>=this.arrival.duration){
    const i=this.arrival.index,d=this.roundRoster[i];if(d){const a=this.makeResident(d,i);const stop=this.world.station.point;a.x=stop.x;a.y=stop.y-.4;a.landing=stop.x+(i%3-1)*.46;a.greet=0;a.disembark=.68;a.wait=.3;a.arrivalAge=1;a.activity='Arrived in the city';this.active.push(a);this.lastArrival={id:d.id,t:this.time,transport:'bus'};r.arrived++;this.bus.leaveAt=this.time+(r.arrived<r.present&&budget/r.present<7?7.4:1.7)}this.arrival=null;
   }}
   if(r.classEntry&&r.arrived===r.present)r.elapsed=r.duration;
   if(r.elapsed>=r.duration){r.completed=true;if(this.bus&&this.bus.leaveAt===Infinity)this.bus.leaveAt=this.time+1;this.arrival=null}
  }
  this.busView=busPose(this);
  moveTraffic(this,dt);
  for(const r of this.active){
   r.time+=dt;r.joy=Math.max(0,(r.joy||0)-dt);
   if(r.moored&&(r.moored.left-=dt)<=0)r.moored=null;
   if(r.voyage){
    r.voyage.time+=dt;
    if(r.voyage.time>=r.voyage.duration){
     r.moored={asset:r.voyage.asset,x:r.x,y:r.y,dx:r.dx,dy:r.dy,left:7};
     this.disembark(r);
    }
    else Object.assign(r,travelPose(this.world,r.voyage));
    continue;
   }
   if(r.doorPhase){
    const a=this.world.places.find(p=>p.id===r.placeId);
    if(!a?.indoor){r.doorPhase=null;r.inside=null;continue}
    if(r.doorPhase==='inside'&&a.privateHome){
     r.homeTime+=dt;r.activity=r.homeTime<4.6?'Waving from home':'At home · '+a.name;
    }
    if(r.doorPhase==='inside'&&(a.privateHome||a.communityHome)&&this.isNight()&&!r.mealPending&&!r.forceExit)continue;
    r.doorTime=Math.max(0,r.doorTime-dt);
    if(r.doorPhase==='enter'){
     const f=clamp((1-r.doorTime/r.doorDuration-.30)/.46,0,1);
     r.x=a.point.x;r.y=a.point.y+(a.interior.y-a.point.y)*f;r.motion=f>0?'walk':'idle';
     if(f>0)r.activity='Entering '+a.name;
     if(!r.doorTime){r.doorPhase='inside';r.inside=a.id;r.homeTime=0;r.action='inside';r.motion='idle';r.doorTime=9+random(r.id+r.next)*8;r.activity=a.privateHome?'Home at '+a.name:a.activity;if(r.request){r.forceExit=true;r.doorTime=.8}this.event={id:r.id,action:'inside',t:this.time,seq:++this.eventSeq}}
    }else if(r.doorPhase==='inside'){
     if(!r.doorTime){r.doorPhase='exit';r.forceExit=false;r.inside=null;r.doorTime=r.doorDuration=a.privateHome||a.communityHome?2.15:1.45;r.activity='Leaving '+a.name;r.motion='walk'}
    }else{
     const f=clamp((1-r.doorTime/r.doorDuration-.22)/.5,0,1);r.x=a.point.x;r.y=a.interior.y+(a.point.y-a.interior.y)*f;
     if(!r.doorTime){r.doorPhase=null;r.action=null;r.placeId=null;r.target=null;r.wait=.35;r.exitPlaza=a.plaza;r.activity='Outside '+a.name;r.motion='idle'}
    }continue
   }
   if(r.disembark>0){const step=Math.min(dt,r.disembark);r.disembark-=step;const t=1-r.disembark/.68;r.x=this.world.station.point.x+(r.landing-this.world.station.point.x)*t;r.y=this.world.station.point.y-.4+.4*t;r.motion='walk';if(r.disembark<=1e-5){r.disembark=0;r.greet=1.9;r.activity='Waving hello!'}continue}r.greet=Math.max(0,r.greet-dt);
   if(r.greet>0){r.motion='wave';continue}
   if(r.action==='cycle'&&!r.onHire){
    // The station lends a bike for one circuit. The owner's vehicle stays parked.
    r.target=this.world.places.find(p=>p.id==='street');
    r.path=hireRoute(this.world,r.target.point);r.segment=0;r.onHire=true;
    r.tripVehicle={tier:'bicycle',color:'#feb440'};r.wait=0;
   }
   if(r.wait>0){r.wait-=dt;r.motion=r.action==='football'?'jump':'idle';continue}
   if(r.redirectHome&&!r.traveling&&!r.transfer&&!r.voyage){
    const req=r.request;this.visit(r,req?.place||this.homeFor(r),req?.vehicle);continue;
   }
   if(r.request&&!r.traveling&&!r.transfer&&!r.onHire&&!r.arrivalRide&&!r.target){this.nextDestination(r);continue}
   if(r.arrivalAge===1){r.arrivalAge=2;const a=r.index===0?this.world.places.find(p=>p.id==='bakeryInside'):(()=>{const l=this.world.places.filter(p=>p.id!=='station'&&!p.privateHome&&!p.communityHome);return l[Math.floor(random(r.id+'arrival')*l.length)]})();this.visit(r,a);continue}
   if(!r.target||r.segment>=r.path.length){this.nextDestination(r);continue}
   if(advanceJourney(this,r,dt)){
    if(r.arrivalRide){
     r.arrivalRide=false;r.arrivalAge=1;r.greet=1.9;r.wait=.25;r.target=null;r.activity='Waving hello!';r.motion='wave';
    }else if(r.onHire){
     r.onHire=false;r.action=null;r.traveling=false;r.tripVehicle=null;r.target=null;
     r.motion='idle';r.activity='Returning the bicycle';r.wait=1.1;
    }else this.beginActivity(r,r.target);
   }
  }
 }
 greet(id){const r=this.active.find(x=>x.id===id);if(r){if(r.inside||r.traveling||r.doorPhase||r.voyage||r.transfer)return false;r.greet=1.9;r.motion='wave';return true}return false}
 get daylight(){if(this.dayMode==='day')return 1;if(this.dayMode==='night')return .18;return clamp(.22+.78*Math.sin((this.clock-360)/1440*Math.PI*2),.20,1)}
}
function loops(world){
 const xs=world.xs,ys=world.ys,paths=[
  [[xs[0],ys[0]],[xs[2],ys[0]],[xs[2],ys[2]],[xs[0],ys[2]],[xs[0],ys[0]]],
  [[xs[1],ys[0]],[xs[1],ys[2]],[xs[2],ys[2]],[xs[2],ys[0]],[xs[1],ys[0]]],
  [[xs[0],ys[1]],[xs[2],ys[1]],[xs[2],ys[2]],[xs[0],ys[2]],[xs[0],ys[1]]]
 ];
 paths.push([[xs[4],ys[1]],[xs[5],ys[1]],[xs[5],ys[5]],[xs[3],ys[5]],[xs[3],ys[1]],[xs[4],ys[1]]],[[xs[0],ys[4]],[xs[5],ys[4]],[xs[5],ys[5]],[xs[0],ys[5]],[xs[0],ys[4]]]);
 paths.push([[xs[2],ys[1]],[xs[4],ys[1]],[xs[4],ys[4]],[xs[2],ys[4]],[xs[2],ys[1]]],[[xs[0],ys[2]],[xs[4],ys[2]],[xs[4],ys[3]],[xs[0],ys[3]],[xs[0],ys[2]]],[[xs[3],ys[0]],[xs[3],ys[4]],[xs[4],ys[4]],[xs[4],ys[0]],[xs[3],ys[0]]]);
 return paths.map(track=>{
  // Remove the duplicated endpoint and offset the clockwise and
  // counterclockwise circuits onto their own lanes.
  const corners=track.slice(0,-1).map(([x,y],i,list)=>{
   const [a,b]=list[(i+list.length-1)%list.length],[ex,ey]=list[(i+1)%list.length];
   return {x:x-.27*Math.sign(ey-b),y:y+.27*Math.sign(ex-a)};
  });
  const midpoint={x:(corners[0].x+corners.at(-1).x)/2,y:(corners[0].y+corners.at(-1).y)/2};
  const pts=roundedRoad([midpoint,...corners,midpoint],.63);
  let total=0;
  const segments=pts.slice(1).map((b,i)=>{
   const a=pts[i],length=dist(a,b);total+=length;
   return {a,b,length,end:total};
  });
  return {segments,total};
 });
}
const lanes=new WeakMap();
export function trafficPosition(world,index,time){
 if(!lanes.has(world))lanes.set(world,loops(world));
 const paths=lanes.get(world),{segments,total}=paths[index%paths.length];
 const d=(time*(index%4===0?1.40:1.75)+index*8.3+2)%total;
 const {a,b,length,end}=segments.find(s=>s.end>=d)||segments[0];
 const f=1-(end-d)/length;
 return {x:a.x+(b.x-a.x)*f,y:a.y+(b.y-a.y)*f,dx:(b.x-a.x)/length,dy:(b.y-a.y)/length,bus:index%4===0};
}
function moveTraffic(sim,dt){
 // Leave room for the door to swing and the resident to step off the kerb.
 // Release the lane once the door is shut, even if the car remains parked.
 const stops=[];
 for(const r of sim.active){
  if(r.transfer||r.destinationBay&&r.parkedVehicle&&dist(r,r.parkedVehicle)<3)stops.push(r.parkedVehicle);
  else if(r.traveling&&r.destinationBay&&dist(r,r.destinationBay)<3)stops.push(r.destinationBay);
 }
 for(const [i,v] of sim.traffic.entries()){
  const ahead=(q,clearance,width)=>{
   const x=q.x-v.x,y=q.y-v.y,d=x*v.dx+y*v.dy;
   return d>0&&d<clearance&&Math.abs(x*v.dy-y*v.dx)<width;
  };
  const blocking=sim.busView&&ahead(sim.busView,2.65,.75)||
   stops.some(stop=>stop&&ahead(stop,v.bus?3.22:2.64,.63))||
   sim.active.some(r=>!r.inside&&ahead(r,r.traveling?2.1:v.bus?1.84:1.25,.55))||
   sim.traffic.some((q,k)=>q!==v&&ahead(q,q.bus||v.bus?2.42:1.63,.46)&&(k<i||q.dx*v.dx+q.dy*v.dy>.6));
  v.wait=blocking?(v.wait||0)+dt:0;
  v.rate=blocking?Math.max(0,(v.rate??1)-dt*5):Math.min(1,(v.rate??1)+dt*1.75);
  v.clock+=dt*v.rate;Object.assign(v,trafficPosition(sim.world,i,v.clock));
 }
}
