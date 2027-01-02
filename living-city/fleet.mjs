import {frames} from './fleet-art.mjs';
import {paintFor} from './catalog.mjs?v=11';
const atlas=new Map(),loads=new WeakMap();
const index={bicycle:0,scooter:1,car:2,boat:6,helicopter:7,plane:8,ferry:12,launch:13,tower:14,marina:17};
const sizes={bicycle:28,scooter:30,car:47,boat:63,helicopter:62,plane:91,ferry:51,launch:35,tower:56,marina:53};
const tau=2*Math.PI;
export function frameFor(a,dx=1,dy=0){
 const id=index[a.tier],away=id!==14&&id!==17&&dx+dy<0;
 const sheet=id>=12?'ports-harbour':(id<6?'street-':'voyage-')+paintFor(a);
 return {sheet,rect:frames[id+(away?3:0)],away,flip:Math.abs(dy)>Math.abs(dx)};
}
function sheetFor(name){
 if(!atlas.has(name)){
  const img=new Image();
  loads.set(img,new Promise(resolve=>{
   img.onload=()=>resolve(true);
   img.onerror=()=>resolve(false);
  }));
  img.src='assets/city-art/'+name+'.webp';
  atlas.set(name,img);
 }
 return atlas.get(name);
}
function oval(c,x,y,w,h,color){
 c.beginPath();c.ellipse(x,y,w,h,0,0,tau);c.fillStyle=color;c.fill();
}
function rotor(c,w,h,rear,t){
 const x=w*(rear?.40:.55),y=h*(rear?.027:.145);
 c.save();c.translate(x,y);c.scale(1,.4);
 oval(c,0,0,w*.54,w*.54,'#2c506221');
 c.rotate(t===null?.33:t*15);
 for(let k=0;k<4;k++){
  c.rotate(Math.PI/2);
  c.fillStyle='#193649';c.fillRect(0,-w*.013,w*.55,w*.026);
  c.fillStyle='#fbc454';c.fillRect(w*.49,-w*.013,w*.054,w*.026);
 }
 c.restore();oval(c,x,y,w*.045,w*.026,'#696972');oval(c,x,y-h*.01,w*.033,w*.014,'#f6d6ae');
}
// Every state uses the same cutout and paint. The anchor sits between
// the tyre contact patches, above the keel, or below the landing gear.
export function drawFleet(c,a,p,dir={},time=null,preview=false){
 const {sheet,rect,flip,away}=frameFor(a,dir.dx??1,dir.dy??0),img=sheetFor(sheet);
 const [sx,sy,sw,sh]=rect,tier=a.tier,heli=tier==='helicopter',building=tier==='tower'||tier==='marina';
 const width=preview?Math.min(304,(heli?190:224)*sw/sh):sizes[tier],h=sh*width/sw;
 const base=building?.07:tier==='plane'?.29:tier==='boat'||tier==='ferry'?.22:.18;
 const top=preview?-h*.5+(heli?17:6):base*width-h;
 const ready=img.complete&&img.naturalWidth;
 if(!ready)return null;
 c.save();c.translate(p.x,p.y);if(flip)c.scale(-1,1);
 if(preview||!dir.z){
  const y=preview?top+h*.90:0;
  oval(c,0,y+2,width*.51,width*.135,'#132d4124');
  oval(c,0,y,width*.43,width*.103,'#0c344534');
 }
 c.translate(-width*.5,top);
 c.drawImage(img,sx,sy,sw,sh,0,0,width,h);
 if(heli)rotor(c,width,h,away,time);
 c.restore();
 const seat=tier==='car'?(away?[.41,.35]:[.331,.31]):tier==='bicycle'?(away?[.61,.38]:[.35,.26]):(away?[.62,.42]:[.29,.36]);
 return {x:p.x+(seat[0]-.5)*width*(flip?-1:1),y:p.y+top+h*seat[1]+5,
  img,rect,left:p.x-width/2,top:p.y+top,width,height:h,away,flip};
}
const requests=new WeakMap();
export function fleetPreview(canvas,a){
 const c=canvas.getContext('2d'),W=canvas.width,H=canvas.height;
 const {sheet}=frameFor(a),img=sheetFor(sheet);
 requests.set(canvas,sheet);
 const air=a.domain==='air',water=a.domain==='water';
 const g=c.createLinearGradient(0,0,W*.36,H);
 g.addColorStop(0,air?'#87bce4':water?'#85d9de':'#c5e1d6');
 g.addColorStop(.65,air?'#deeffa':water?'#d9f2df':'#fbf2d1');
 g.addColorStop(1,air?'#b8d9ee':water?'#5eb4b7':'#a4c5ac');
 c.fillStyle=g;c.fillRect(0,0,W,H);
 oval(c,W*.79,H*.24,36,36,'#fff9d285');
 for(let j=0;j<5;j++)oval(c,55+j*51,118-j*9,95,18,'#ffffff35');
 if(water){
  c.fillStyle='#2199ae8a';c.fillRect(0,H*.54,W,H*.46);
  for(let i=0;i<36;i++)oval(c,(i*89)%W,H*.55+i*41%135,5+i%18,1.5,'#e3ffff8a');
 }else if(!air){
  oval(c,W*.5,H*.785,202,59,'#728a8860');oval(c,W*.5,H*.765,202,59,'#f5efd9');
  oval(c,W*.5,H*.765,192,54,'#b4c7ba');
 }
 if(!drawFleet(c,a,{x:W*.5,y:H*.5},{},null,true)&&!img.complete){
  const ready=()=>{if(requests.get(canvas)===sheet)fleetPreview(canvas,a)};
  loads.get(img).then(loaded=>{if(loaded&&img.complete)ready()});
 }
}
