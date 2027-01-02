// Local coordinates follow the runway or shoreline. Cape Town has the
// waterfront along the southern edge, so its airfield is on the east.
export function oriented(w,water,u,v){
 const swap=water?w.river==='east':w.river==='north';
 return swap?{x:v,y:u}:{x:u,y:v};
}
export function terminal(w,a){
 const wet=a.domain==='water';
 if(wet&&!w.river)return null;
 const east=wet?w.river==='east':w.river==='north';
 const cross=(east?w.ys:w.xs)[wet||a.tier==='plane'?3:1];
 const point=oriented(w,wet,cross+1,east?52:46);
 return {id:a.domain,node:w.streetNodes.find(n=>n.x===point.x&&n.y===point.y)?.id,
  point,name:wet?'the marina':'the airfield',launch:a};
}
// Seconds, distance along edge, distance inland/outward, altitude.
// Duplicate end keys keep the plane still while boarding. The roll-out
// and climb use separate tangents to keep the wheels on the runway.
const jet=[
 [0,14,4,0],[1,14,4,0],[4,24,4,0],[6,37,4,4],[8,44,-1,8],
 [12,41,-24,10],[15,29,-34,10],[18,12,-30,10],[21,6,-14,9],
 [24,8,2,5],[26,18,4,1],[27,24,4,0],[29,31,4,0],[30.7,34,2.7,0],[32,35,1.55,0],[33,35,1.55,0]
];
const heli=[
 [0,18,1.95,0],[1,18,1.95,0],[4,18,1.95,6],[9,34,-8,8],
 [14,34,-25,9],[19,16,-25,9],[24,13,-7,8],[28,18,1.95,6],
 [31,18,1.95,0],[32,18,1.95,0]
];
export function itinerary(w,asset){
 const wet=asset.domain==='water',gate=terminal(w,asset);
 if(!gate)return null;
 const east=wet?w.river==='east':w.river==='north',edge=east?52:46;
 const port=(east?w.ys:w.xs)[3]+2.93;
 const route=wet?[
  [0,port,3.35,0],[1,port,3.35,0],[6,port+7,3.7,0],[8,port+9,4.35,0],
  [10,port+7,4.65,0],[18,port-4,4.7,0],[20,port-6,4,0],
  [22,port-4,3.4,0],[26,port,3.35,0],[27,port,3.35,0]
 ]:asset.tier==='plane'?jet:heli;
 return {asset,gate,route,edge,time:0,duration:route.at(-1)[0]};
}
function sample(route,t){
 const i=Math.max(1,route.findIndex(k=>k[0]>=t));
 const a=route[i-1],b=route[i],before=route[i-2]||a,after=route[i+1]||b;
 const span=b[0]-a[0],u=(t-a[0])/span;
 return [1,2,3].map(j=>{
  if(a[j]===b[j])return a[j];
  const m=a[j]===before[j]?0:span*(b[j]-before[j])/(b[0]-before[0]);
  const n=b[j]===after[j]?0:span*(after[j]-a[j])/(after[0]-a[0]);
  return a[j]+(b[j]-a[j])*u*u*(3-2*u)+u*(1-u)*((1-u)*m-u*n);
 });
}
export function travelPose(w,v){
 const {route,edge,time:t,duration}=v,wet=v.asset.domain==='water';
 const [u,d,z]=sample(route,t);
 const [x0,y0]=sample(route,Math.max(0,t-.08)),[x1,y1]=sample(route,Math.min(duration,t+.08));
 const len=Math.hypot(x1-x0,y1-y0),back=!len&&t>duration*.5&&v.asset.tier==='plane';
 const dir=oriented(w,wet,len?(x1-x0)/len:back?.66:1,len?(y1-y0)/len:back?-.75:0);
 return {...oriented(w,wet,u,edge+d),z,dx:dir.x,dy:dir.y,moving:len>.01};
}
