// Units refer to the same ground plane as the canvas projection.
// The two sidewalks are one grid unit from a street's centre.
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const near=(n,ns)=>ns.reduce((a,b)=>Math.abs(n-a)<Math.abs(n-b)?a:b);
const mix=(a,b,f)=>a+(b-a)*f;
const limit=t=>Math.max(0,Math.min(1,t));
const mark=(x,y)=>({x,y});
const within=(p,b,m=0)=>p.x>b.x-m&&p.x<b.x+b.w+m&&p.y>b.y-m&&p.y<b.y+b.d+m;
const placeNames={
 hcmc:['Turtle Lake gardens','School courtyard'],
 london:['Kensington gardens','School courtyard'],
 nyc:['Bryant Park','School courtyard'],
 riyadh:['Palm gardens','School courtyard'],
 capetown:['Company’s Garden','School courtyard']
};
export const districts={
 hcmc:{east:[35,43,51],south:[32,38,45],lot:2.37,gardens:['3:4'],homes:[0,1,2,0,1,15],trees:[18,18,20,18,21,25]},
 nyc:{east:[32,40,51],south:[30,37,45],lot:2.6,gardens:['1:4'],homes:[6,6,15,6,15],trees:[21,22,21,23,22]},
 london:{east:[34,44,51],south:[31,39,45],lot:2.4,gardens:['4:1','3:4'],homes:[7,16,7,7,16],trees:[22,22,21,25,23,26]},
 capetown:{east:[36,44,51],south:[33,39,45],lot:2.65,gardens:['4:4','1:4'],homes:[3,4,5,4,3,5],trees:[24,22,18,26,24]},
 riyadh:{east:[34,42,51],south:[31,37,45],lot:3.1,gardens:['4:1','1:4','4:4'],homes:[8,17,8,17,8],trees:[19,19,26,19,21]},
 prepare
};
const phase=(x,y)=>Math.abs(Math.floor(x*117+y*59));
export const commercial={bakeryInside:27,supermarket:28,restaurant:29,toyshop:30,cinema:31,museum:32,school:33,libraryInside:34,mall:35};
export const propertyArt={'willow-1':39,'willow-2':40,'willow-3':36,'harbour-1':37,'harbour-2':38,'harbour-3':41,'community-home':39};
const landmark={empire:9,clock:10,kingdom:11,market:12,bitexco:13,faisaliah:14,tower:15,waterfront:53,station:52,cathedral:45,fort:49,statue:50,stadium:51};
function prepare(w,block){
 const D=districts[w.id],{xs,ys,places,buildings}=w;

 w.parks.forEach(p=>{p.name ||= placeNames[w.id][0]});
 // Put the pastry cart in a market garden across town. All props are
 // behind their viewing position, outside the through pedestrian routes.
 const site=(id,i,j,fx,fy)=>{
  const p=places.find(q=>q.id===id),b=block(i,j);
  Object.assign(p,{i,j,node:i+':'+j,point:mark(b.x+b.w*fx,b.y+b.d*fy)});
 };
 site('bakery',0,1,.43,.87);site('garden',0,1,.75,.41);
 site('flowers',3,3,.26,.84);site('books',3,3,.77,.84);
 site('friends',5,1,.74,.80);site('eastPark',5,1,.22,.68);
 site('park',1,1,.18,.83);site('sports',1,1,.54,.32);
 site('market',1,5,.24,.85);site('outerCafe',1,5,.78,.78);
 site('cafe',5,3,.23,.85);site('promenadePark',5,3,.75,.69);
 site('library',3,5,.21,.84);site('outerBooks',3,5,.77,.85);
 site('waterfront',5,3,.5,.92);
 const shelter=places.find(p=>p.id==='transit');
 shelter.point=mark(xs[0]+5.55,ys[2]-1);shelter.action=null;
 const cycle=places.find(p=>p.id==='street');cycle.point=mark(xs[1]+3.4,ys[2]-1);

 for(const b of buildings){
  const n=phase(b.x,b.y);
  if(b.indoor){
   b.art=b.property?propertyArt[b.id.split(':').at(-1)]:commercial[b.id];
   const dest=places.find(p=>p.id===b.id);
   b.plaza.y=ys[dest.j]-1;
   // A visual door anchor is also the location used for entry and exit.
   b.entrance.x=b.x+b.w*(doorAnchors[b.art]??.52);
   b.plaza.x=b.entrance.x;dest.interior.x=b.entrance.x;
  }else if(b.type==='house'||b.type==='block'){
   b.art=b.label==='Bo-Kaap'?[3,4,5][Math.floor(b.x)%3]:D.homes[n%D.homes.length];
   if(w.id==='nyc'&&b.h>3)b.art=15;
   if(w.id==='riyadh'&&b.h>3)b.art=17;
  }else if(b.type==='post')b.art=b.label==='Westminster'?48:b.label==='City Hall'?46:47;
  else b.art=landmark[b.type];
  b.depth=b.x+b.y+b.w+b.d;
 }
 for(const p of places){
  if(p.indoor)continue;
  p.plaza={x:p.point.x,y:ys[p.j]+(p.id==='station'?1:-1)};
  if(['bakery','book','garden','cafe','bench'].includes(p.action)){
   p.prop=mark(p.point.x-.12,p.point.y-.69);
  }
 }
 w.props=places.filter(p=>p.prop);
 w.paths=places.filter(p=>Math.abs(p.plaza.y-p.point.y)>.01);
 // Sidewalk graph, two crossing lines at every intersection. Every edge
 // runs either along a kerb, across a zebra, or through a destination path.
 w.walkX=xs.flatMap(x=>[x-1,x+1]);w.walkY=ys.flatMap(y=>[y-1,y+1]);
 w.crossings=[];
 for(const x of xs)for(const y of ys)for(const sign of [-1,1]){
  w.crossings.push({x:x+sign,y,axis:'y'},{x,y:y+sign,axis:'x'});
 }
 const obstacles=buildings.filter(b=>b.type!=='mountain');
 const free=t=>!obstacles.some(b=>within(t,b,.35))&&!places.some(p=>
   distance(p.point,t)<.9||p.prop&&distance(p.prop,t)<.83||
   Math.abs(t.x-p.point.x)<.55&&t.y>=p.point.y-.3&&t.y<=p.plaza.y+.25)
   &&xs.every(x=>Math.abs(x-t.x)>1.49)&&ys.every(y=>Math.abs(y-t.y)>1.49);
 const trees=[];
 function plant(t,small=false){
  if(w.river==='east'&&t.y<-1.1||w.id==='capetown'&&t.y<-4.2)return;
  if(!free(t)||trees.some(q=>distance(q,t)<(small?.79:1.06)))return;
  const seed=phase(t.x,t.y);
  trees.push({...t,depth:t.x+t.y,art:D.trees[seed%D.trees.length],scale:(small?.66:.85)+(seed%11)*.026});
 }
 w.trees.forEach(t=>plant(t));
 for(let i=0;i<6;i++)for(let j=0;j<6;j++){
  const b=block(i,j);
  for(let n=0;n<6;n++)plant(mark(b.x+.22+(b.w-.44)*((n*.637+i*.32)%1),b.y+b.d-.26-(n%2)*.78),true);
 }
 // A continuous embankment, a second bank for bridges, and a belt of
 // clustering trees make the outside edge read as landscape.
 for(let k=0;k<104;k++){
  const f=k*.791;
  plant(mark(-.9-(k%6)*.83,1+(k*3.37)%47));
  plant(mark(1+(k*7.3)%52,-.8-(k%7)*.91));
  if(w.river!=='north')plant(mark(1+f%52,47+(k%5)*.98));
  if(w.river!=='east')plant(mark(53+(k%6)*.78,1+(k*2.93)%46));
 }
 if(w.river==='east'){
  for(let j=0;j<6;j++){
   const y=ys[j];for(let k=0;k<4;k++)if(Math.abs(y+k*1.5-ys[1])>1.6)plant(mark(59.25,y+k*1.5));
  }
  for(let y=1.2;y<49;y+=2.25)if(Math.abs(y-ys[1])>1.5)plant(mark(52.64,y),true);
 }
 w.features=[];
 for(const p of w.parks){
  if(p.w<3||p.d<3||p.kind==='garden'||p.name==='City park'||p.name==='Central Park'||p.name==='Palm Square')continue;
  const f={x:p.x+p.w*.50,y:p.y+p.d*.29,scale:1.02,art:w.features.length%3?43:42};
  if(free(f))w.features.push(f)
 }
 if(w.id==='capetown'){
  // Fynbos belt in front of the mountain's base.
  for(let n=0;n<20;n++){
   const t=mark(-4.2+3.6*Math.sin(n*.62),14.3+4.4*Math.sin(n*.62)+Math.cos(n*.47));
   if(t.x>-.4)continue;
   trees.push({...t,art:n%3===1?24:21,scale:.53+n%5*.06,depth:19+n*.04});
  }
 }
 const seat=mark(xs[0]+6.05,ys[2]-1.8);
 w.features.push({...seat,scale:1.1,art:44});
 w.trees=trees.filter(t=>!(t.x>xs[0]+1&&t.x<xs[0]+6.1&&t.y>ys[2]&&t.y<ys[2]+4.9)&&!w.features.some(p=>distance(t,p)<1.02));
 w.bays=[];
 for(let i=0;i<xs.length-1;i++)for(let j=0;j<ys.length;j++){
  for(const sign of [-1,1])for(let x=xs[i]+2.35;x<xs[i+1]-2.1;x+=2.12){
   if(j===2&&i===0&&sign===1)continue;
   w.bays.push({x,y:ys[j]+sign*.62,curb:ys[j]+sign,road:ys[j],sign,i,j});
  }
 }
 return w;
}
const doorAnchors={27:.43,28:.48,29:.43,30:.48,31:.43,32:.44,33:.50,34:.42,35:.46,36:.47,37:.43,38:.66,39:.56,40:.52,41:.51};
// Orthogonal shortest paths on the sidewalk lattice. Endpoints in a
// courtyard are always reached through its dedicated spur.
export function walkRoute(w,a,b){
 const path=[],sx=a.x,ex=b.x,sy=near(a.y,w.walkY),ey=near(b.y,w.walkY);
 let x=sx,y=sy;
 const push=(nx,ny)=>{const prev=path.at(-1)||a;if(distance(prev,{x:nx,y:ny})>.001)path.push({x:nx,y:ny,mode:'walk'});x=nx;y=ny};
 push(x,y);
 const leg=(end,vertical)=>{
  const start=vertical?y:x,stops=vertical?w.walkY:w.walkX;
  for(const q of end>=start?stops:[...stops].reverse())if((q-start)*(q-end)<0)push(vertical?x:q,vertical?q:y);
  push(vertical?x:end,vertical?end:y);
 };
 if(sy!==ey){
  const xx=w.walkX.reduce((best,q)=>Math.abs(q-sx)+Math.abs(q-ex)<Math.abs(best-sx)+Math.abs(best-ex)?q:best);
  leg(xx,false);leg(ey,true);
 }
 leg(ex,false);return path;
}
function findBay(w,p,others,exclude){
 let best=null,bestScore=Infinity;
 for(const b of w.bays){
  if(b===exclude||others.some(r=>r.parkedVehicle?.bay===b||r.destinationBay===b))continue;
  const score=distance(b,p)+(b.curb===p.y?0:2.1);
  if(score<bestScore){bestScore=score;best=b}
 }
 return best;
}
// Round a right angle with a small quadratic tangent arc on the road.
// Intermediate samples also provide headings for steering and wheel motion.
export function roundedRoad(points,radius=.46){
 const path=[points[0]];
 for(let i=1;i<points.length-1;i++){
  const p=points[i],a=points[i-1],b=points[i+1],d1=distance(a,p),d2=distance(b,p);
  if(!d1||!d2)continue;
  const r=Math.min(radius,d1*.44,d2*.44);
  const u=mark(mix(p.x,a.x,r/d1),mix(p.y,a.y,r/d1)),v=mark(mix(p.x,b.x,r/d2),mix(p.y,b.y,r/d2));
  for(let k=0;k<=5;k++){const f=k/5,g=1-f;path.push(mark(g*g*u.x+2*g*f*p.x+f*f*v.x,g*g*u.y+2*g*f*p.y+f*f*v.y))}
 }
 path.push(points.at(-1));return path;
}
export function hireRoute(w,stand){
 const {x,y}=stand;
 const west=w.xs[1]+.28,east=w.xs[2]-.28,north=w.ys[1]+.28,south=w.ys[2]-.28;
 const start=mark(x,y+.38);
 const circuit=roundedRoad([start,mark(x-.56,south),mark(west,south),mark(west,north),
  mark(east,north),mark(east,south),mark(x+.56,south),start]);
 const ride=circuit.slice(1).map(p=>({...p,mode:'ride'}));
 ride.at(-1).returnBike=true;
 return [{...start,mode:'board'},...ride,{x,y,mode:'alight'}];
}
export function roadRoute(w,start,end){
 const pts=[mark(start.x,start.y)],left=start.x<end.x;
 if(start.road===end.road){
  const lane=start.road+(left?.28:-.28);
  pts.push(mark(start.x+(left?.54:-.54),lane),mark(end.x-(left?.54:-.54),lane));
 }else{
  const cross=w.xs.reduce((best,q)=>Math.abs(q-start.x)+Math.abs(q-end.x)<Math.abs(best-start.x)+Math.abs(best-end.x)?q:best);
  const first=Math.sign(cross-start.x),last=Math.sign(end.x-cross),dy=Math.sign(end.road-start.road);
  const x=cross-dy*.28,y1=start.road+first*.28,y2=end.road+last*.28;
  pts.push(mark(start.x+first*.75,y1),mark(x,y1),mark(x,y2),mark(end.x-last*.75,y2));
 }
 pts.push(mark(end.x,end.y));return roundedRoad(pts).slice(1).map(p=>({...p,mode:'ride'}));
}
// When a player explicitly asks for a ride, even a neighbouring address
// gets a trip around the block instead of a few steps across the road.
function localCircuit(w,start,end){
 const j=start.j,i=start.i;
 const other=w.ys[j===0?1:j-1];
 const south=other>start.road,side=south?1:-1;
 const west=w.xs[i]+side*.28,east=w.xs[i+1]-side*.28;
 const y=start.road+.28,across=other-.28;
 return roundedRoad([start,mark(start.x+.58,y),mark(east,y),mark(east,across),
  mark(west,across),mark(west,end.road+.28),mark(end.x-.58,end.road+.28),end])
  .slice(1).map(p=>({...p,mode:'ride'}));
}
export function planJourney(w,r,a,vehicle,residents,requested=false){
 const out=[],origin=w.places.find(p=>p.id===r.placeId);
 let here=mark(r.x,r.y);
 const add=p=>{if(distance(here,p)>.001){out.push({...p});here=p}};
 const travelTo=p=>walkRoute(w,here,p).forEach(add);
 if(r.exitPlaza)add(r.exitPlaza);
 else if(origin&&distance(origin.point,r)<1.1&&origin.plaza)add({...origin.plaza,x:r.x});
 else if(r.target?.plaza&&Math.abs(r.x-r.target.point.x)<.01&&r.y<=r.target.plaza.y)add(r.target.plaza);
 const dest=a.plaza||a.point;
 r.destinationBay=null;
 if(vehicle&&!vehicle.domain&&(requested||distance(here,dest)>5||r.parkedVehicle)){
  const start=r.parkedVehicle?.bay||findBay(w,here,residents);
  let end=findBay(w,dest,residents,start);
  if(requested&&start&&distance(start,dest)<2.5)end=start;
  const circuit=requested&&start&&end&&start.road===end.road&&distance(start,end)<5;
  if(start&&end&&(circuit||distance(start,end)>1.6)){
   r.parkedVehicle={...start,asset:vehicle,bay:start,dx:start.sign,dy:0};
   travelTo(mark(start.x,start.curb));add({x:start.x,y:start.y,mode:'board'});
   (circuit?localCircuit:roadRoute)(w,start,end).forEach(add);
   out.at(-1).park=end;r.destinationBay=end;
   add({x:end.x,y:end.curb,mode:'alight'});
  }
 }
 travelTo(dest);add({...a.point,id:a.node});
 if(out.length)out.at(-1).id=a.node;
 return {path:out,vehicle:r.destinationBay?vehicle:null};
}
// The kerb is only 0.38 tiles from the parking space. A real-time stop
// here makes getting in and out legible regardless of the resident's speed.
function exchange(r,n,dt){
 const board=n.mode==='board',car=r.tripVehicle.tier==='car';
 const tr=r.transfer??={board,car,time:0,duration:car?2.45:1.55,from:mark(r.x,r.y)};
 tr.time=Math.min(tr.duration,tr.time+dt);
 const f=limit((tr.time/tr.duration-.23)/.52),step=f*f*(3-2*f);
 r.x=mix(tr.from.x,n.x,step);r.y=mix(tr.from.y,n.y,step);
 r.motion=f>0&&f<1?'walk':'idle';r.speedNow=.3;
 r.activity=car?(board?'Getting into the car':'Getting out of the car'):
  (board?'Getting on the ':'Getting off the ')+r.tripVehicle.tier;
 if(tr.time<tr.duration)return false;
 r.transfer=null;r.segment++;
 if(board){
  r.roadDirection={dx:r.parkedVehicle.dx,dy:0};
  r.traveling=true;r.parkedVehicle=null;
  r.activity=car?'Ready to drive':'Ready to ride';
 }else{
  r.tripVehicle=null;r.activity='Parked · heading to '+r.target.name;
 }
 return r.segment>=r.path.length;
}
export function advanceJourney(sim,r,dt){
 const n=r.path[r.segment];if(!n)return true;
 if((n.mode==='board'||n.mode==='alight')&&r.tripVehicle&&r.parkedVehicle&&!r.onHire)return exchange(r,n,dt);
 const d=distance(r,n),road=n.mode==='ride';
 if(road&&!r.traveling){if(!r.onHire)r.parkedVehicle=null;r.traveling=true;r.speedNow=.35}
 if(d>.001){
  const tier=r.tripVehicle?.tier,vx=(n.x-r.x)/d,vy=(n.y-r.y)/d;
  const turn=road&&Math.abs(vx*vy)>.04;
  const max=road?({bicycle:1.85,scooter:2.55,car:3.2}[tier]||1):1;
  const approach=n.park||n.mode==='board'||r.segment===r.path.length-1;
  const speed=r.speed*max*(turn?.72:1)*(approach?Math.min(1,.48+d):1);
  r.speedNow=mix(r.speedNow??speed,speed,Math.min(1,dt*5.5));
  const ahead=sim.active.some(q=>{
   if(q===r||q.inside||q.voyage)return false;
   const pedestrian=road&&!q.traveling;
   if(!pedestrian&&(q.index>r.index||q.motion!=='walk'&&!q.traveling))return false;
   const x=q.x-r.x,y=q.y-r.y;
   return distance(q,r)<(road?1.27:.38)&&x*vx+y*vy>.04&&Math.abs(x*vy-y*vx)<.53;
  });
  if(ahead&&(r.yieldTime||0)<1.6){r.yieldTime=(r.yieldTime||0)+dt;r.motion='idle';r.speedNow=.15;return false}if(!ahead)r.yieldTime=0;
  const step=Math.min(d,dt*r.speedNow);
  r.x+=vx*step;r.y+=vy*step;r.stride=(r.stride||0)+step;
  if(Math.abs(vx-vy)>.04)r.facing=vx>vy?1:-1;
  r.roadDirection={dx:vx,dy:vy};r.motion=road?'idle':'walk';
  r.activity=n.park?'Parking':!road&&r.parkedVehicle&&r.destinationBay?'Walking to the '+r.tripVehicle.tier:r.onHire?'Cycling around the neighbourhood':(road?({bicycle:'Cycling',scooter:'Riding a scooter',car:'Driving'}[tier]||'Travelling'):'Walking')+' to '+r.target.name;
  if(step<d-.001)return false;
 }
 r.x=n.x;r.y=n.y;
 if(n.returnBike){r.traveling=false;r.speedNow=.35}
 if(n.park){
  r.traveling=false;r.destinationBay=null;
  if(!r.retiring){
   r.parkedVehicle={...n.park,bay:n.park,asset:r.tripVehicle,dx:n.park.sign,dy:0};
   if(r.path[r.segment+1]?.mode==='alight')exchange(r,r.path[r.segment+1],0);
  }else r.tripVehicle=null;
  r.retiring=false;r.speedNow=.3;
 }
 if(n.id)r.node=n.id;
 r.segment++;return r.segment>=r.path.length;
}
export function busPose(sim){
 const b=sim.bus;if(!b)return null;
 const stop=sim.world.station.point,t=sim.time-b.since,depart=sim.time-b.leaveAt;
 if(depart>2.2)return null;
 const approach=limit(t/b.approach),out=limit(depart/2.2);
 const open=limit((t-b.approach)*5)*limit(-depart*3.2)*(sim.arrival?1:limit(4-2.65*(sim.time-(sim.lastArrival?.t??sim.time))));
 return {x:stop.x-.73-3.6*(1-approach)**2+4.2*out*out,y:stop.y-.76,dx:1,dy:0,bus:true,door:open,opacity:Math.min(1,approach*5,(1-out)*4)};
}
