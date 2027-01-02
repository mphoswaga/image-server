// LessonScope Companions — 2.5D, single-view species sprites. No student data.
// Runtime uses shared procedural motion and per-species anchors, not 3D meshes.
export const STATES=Object.freeze(['idle','walk','run','jump','celebrate','wave']);
export const SLOTS=Object.freeze(['head','eyes','neck','back']);
import {ACCESSORIES} from './catalog.mjs?v=11';
export {ACCESSORIES};
const TAU=Math.PI*2, sin=Math.sin,cos=Math.cos;
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
const circle=(ctx,x,y,r)=>{ctx.beginPath();ctx.arc(x,y,r,0,TAU)};
function ellipse(ctx,x,y,rx,ry,color,stroke=null,line=1){
  ctx.beginPath();ctx.ellipse(x,y,Math.max(0.01,rx),Math.max(0.01,ry),0,0,TAU);ctx.fillStyle=color;ctx.fill();if(stroke){ctx.lineWidth=line;ctx.strokeStyle=stroke;ctx.stroke()}
}
function rounded(ctx,x,y,w,h,r,fill,stroke=null,line=1){
  ctx.beginPath();ctx.roundRect(x,y,w,h,Math.min(r,w/2,h/2));ctx.fillStyle=fill;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=line;ctx.stroke()}
}
export function sanitizeEquipment(input={}){
  const out={};for(const slot of SLOTS){const id=input?.[slot];if(ACCESSORIES[id]?.slot===slot)out[slot]=id}return out;
}
export function getMotion(family,state,time,reduced=false){
  if(!STATES.includes(state))state='idle';if(reduced)return {lift:0,sway:0,sx:1,sy:1,bend:0,step:0,spin:0};
  let t=Math.max(0,time||0),f=state==='run'?3:state==='walk'?1.75:1.2,p=t*TAU*f;
  const float=family==='hover', bounce=family==='bounce', crawl=family==='crawl', glide=family==='glide';
  let lift=0,sway=0,sx=1,sy=1,bend=0,step=0,spin=0;
  if(state==='idle'){
    sy=1+.017*sin(p*.65);sx=1-.009*sin(p*.65);bend=.012*sin(p*.5);lift=float?.055+.018*sin(p):0;
  }else if(state==='walk'||state==='run'){
    const fast=state==='run'?1.6:1;
    if(float){lift=.085+.035*sin(p*.5);sway=.025*sin(p*.5);bend=.035*sin(p*.5);spin=.035*sin(p*.5)}
    else if(glide){lift=.006; sway=.018*sin(p*.45);sx=1+.06*sin(p*.5);sy=1-.025*sin(p*.5);bend=.035*sin(p*.5)}
    else if(crawl){lift=.007*Math.abs(sin(p));sway=.013*sin(p);step=.035*sin(p)*fast;sy=1+.02*cos(p);bend=.035*sin(p*.5)}
    else if(bounce){const q=Math.abs(sin(p*.5));lift=.10*q*fast;sy=1+.11*(q-.45);sx=1-.08*(q-.45);spin=.055*sin(p*.5)*fast;bend=.02*sin(p*.5)}
    else{const q=Math.abs(sin(p));lift=.035*q*fast;step=.055*sin(p)*fast;spin=.034*sin(p)*fast;sy=1+.025*cos(p*2);bend=.035*sin(p)*fast}
  }else if(state==='jump'){
    // Anticipation → rise → apex → landing, with a soft hold.
    let q=(t%1.4)/1.4;
    if(q<.16){let k=sin(Math.PI*q/.16);sy=1-.14*k;sx=1+.10*k}
    else if(q<.78){let k=sin(Math.PI*(q-.16)/.62);lift=.31*k;sy=1+.075*k;sx=1-.045*k;spin=.04*k}
    else if(q<.92){let k=sin(Math.PI*(q-.78)/.14);sy=1-.13*k;sx=1+.11*k}
  }else if(state==='wave'){
    // A small greeting lean accompanies the artwork's independently waving limb.
    let k=Math.sin(Math.PI*Math.min(1,t/1.85));
    lift=(float?.035:.008)*k;spin=.025*sin(t*TAU*.95)*k;sy=1+.018*k;sx=1-.009*k;
  }else{
    let q=Math.abs(sin(p*.7));lift=.15*q;spin=.12*sin(p*.7);sy=1+.06*q;sx=1-.035*q;bend=.035*sin(p);
  }
  return {lift,sway,sx,sy,bend,step,spin};
}
// All render positions are derived from the same displacement function. This
// means an equipped item remains attached during squash, sway or jumping.
export function displace(x,y,m){
  const lower=clamp((y-.68)/.32,0,1),upper=sin(Math.PI*y);
  return [x+m.bend*upper+m.step*lower*(x<.5?-1:1),y];
}
export class CompanionRenderer{
  constructor(species,loader=(src)=>{const im=new Image();im.src=src;return im.decode().then(()=>im)}){this.species=new Map(species.map(s=>[s.id,s]));this.loader=loader;this.cache=new Map();this.meshCanvas=null}
  async load(id){let s=this.species.get(id);if(!s)throw Error('Unknown species: '+id);if(!this.cache.has(id)){let p=Promise.resolve().then(()=>this.loader(s.asset)).catch(e=>{this.cache.delete(id);throw e});this.cache.set(id,p)}return this.cache.get(id)}
  async preload(ids){return Promise.all(ids.map(id=>this.load(id)))}
  draw(ctx,sprite,image,{x,y,height=170,state='idle',time=0,facing=1,equipment={},reducedMotion=false,detail='auto'}={}){
    if(!image)throw new Error('Texture unavailable');const s=typeof sprite==='string'?this.species.get(sprite):sprite;if(!s)throw Error('Unknown species');
    const m=getMotion(s.move,state,time,reducedMotion),h=height,w=height*s.width/s.height,air=(!reducedMotion&&s.move==='hover'?.05:0)*h;
    const lift=m.lift*h+air,eq=sanitizeEquipment(equipment);
    ctx.save();ellipse(ctx,x,y+2,w*.40*(1-m.lift*.5),h*.05*(1-m.lift*.4),'rgba(20,33,52,.18)');ctx.restore();
    ctx.save();ctx.translate(x+m.sway*h,y-lift);ctx.scale(facing<0?-1:1,1);ctx.rotate(m.spin);ctx.scale(m.sx,m.sy);ctx.translate(-w*s.anchors.ground[0],-h*s.anchors.ground[1]);
    const mesh=detail==='high'||(detail==='auto'&&h>=100);const warp=mesh&&(Math.abs(m.bend)+Math.abs(m.step)>.015)&&typeof OffscreenCanvas!=='undefined';
    const anchor=p=>{const [a,b]=warp?displace(p[0],p[1],m):p;return [a*w,b*h]};
    const [bx,by]=anchor(s.anchors.back);if(eq.back)drawBag(ctx,bx,by,w,h,s,ACCESSORIES[eq.back]);
    // A row-wise body warp gives gentle movement to the original art and
    // shifts the lower silhouette on walking/crawling species. At far camera
    // scale, use a single draw to avoid excessive canvas calls.
    // Render strips into a pixel-aligned scratch buffer, then composite once.
    // That avoids repeated semitransparent bands on eyes and fur during turns.
    if(warp){
      const sw=image.naturalWidth||image.width,sh=image.naturalHeight||image.height,pad=Math.ceil(sw*.18),ww=sw+pad*2;
      let c=this.meshCanvas;if(!c){c=this.meshCanvas=new OffscreenCanvas(ww,sh)}
      if(c.width!==ww)c.width=ww;if(c.height!==sh)c.height=sh;
      const cctx=c.getContext('2d');cctx.clearRect(0,0,ww,sh);const rows=40;
      for(let i=0;i<rows;i++){const y0=Math.floor(i*sh/rows),y1=Math.floor((i+1)*sh/rows);if(y1<=y0)continue;const yn=(y0+y1)/(2*sh);
        const [l]=displace(0,yn,m),[r]=displace(1,yn,m);cctx.drawImage(image,0,y0,sw,y1-y0,pad+l*sw,y0,(r-l)*sw,y1-y0);}
      ctx.drawImage(c,-pad/sw*w,0,ww/sw*w,h);
    }else ctx.drawImage(image,0,0,w,h);
    if(eq.back){const [nx,ny]=anchor(s.anchors.neck);drawBagStrap(ctx,bx,by,nx,ny,w,h,s,ACCESSORIES[eq.back])}
    if(eq.neck){const [nx,ny]=anchor(s.anchors.neck);drawNeck(ctx,nx,ny,w,h,s,ACCESSORIES[eq.neck])}
    if(eq.eyes)drawGlasses(ctx,s.anchors.eyes.map(anchor),w,h,s,ACCESSORIES[eq.eyes]);
    if(eq.head){const [hx,hy]=anchor(s.anchors.forehead);drawHead(ctx,hx,hy,w,h,s,ACCESSORIES[eq.head])}
    ctx.restore();
    return {lift,anchors:Object.fromEntries(Object.entries(s.anchors).filter(([k])=>k!=='eyes').map(([k,p])=>[k,anchor(p)]))};
  }
}
// Species-fitted accessories, rendered as curved fabric and polished frames.
// Each profile specifies its natural span, tilt, and size; there is no generic
// one-size rigid overlay. Gradients and self-shadowing communicate volume.
function gradient(ctx,x0,y0,x1,y1,stops){
 const g=ctx.createLinearGradient(x0,y0,x1,y1);for(const [a,b] of stops)g.addColorStop(a,b);return g
}
function softShadow(ctx,h=1,opacity=.20){
 ctx.shadowColor='rgba(30,23,30,'+opacity+')';ctx.shadowBlur=Math.max(1,h*.020);ctx.shadowOffsetY=h*.009;
}
function noShadow(ctx){ctx.shadowColor='transparent';ctx.shadowBlur=0;ctx.shadowOffsetY=0}
function drawBag(ctx,x,y,w,h,s,item){
 if(item.style==='rocket')return drawRocket(ctx,x,y,w,h,s);
 const pal=item.palette||['#abd9c4','#489e8e','#23756b','#134c4e'];
 const bw=h*(s.fit?.bagSize||.25)*(item.style==='satchel'?.90:1),bh=bw*(item.style==='satchel'?1.03:1.26);
 ctx.save();ctx.translate(x-bw*.13,y-bh*.07);ctx.rotate(s.fit?.bagStyle==='shell'?-.22:-.13);
 softShadow(ctx,h,.28);
 const shell=gradient(ctx,-bw*.55,-bh*.45,bw*.45,bh*.6,[[0,pal[0]],[.25,pal[1]],[.72,pal[2]],[1,pal[3]]]);
 rounded(ctx,-bw*.50,-bh*.49,bw*.98,bh,.24*bw,shell,pal[3],h*.004);
 noShadow(ctx);
 // Visible side panel and rounded front compartment.
 rounded(ctx,-bw*.48,-bh*.34,bw*.40,bh*.76,bw*.19,gradient(ctx,-bw*.48,0,-bw*.05,0,[[0,pal[2]],[.5,pal[0]],[1,pal[1]]]));
 rounded(ctx,-bw*.37,-bh*.04,bw*.56,bh*.49,bw*.16,gradient(ctx,0,-bh*.04,0,bh*.45,[[0,pal[0]],[.25,pal[1]],[1,pal[2]]]),pal[3],h*.004);
 ctx.beginPath();ctx.moveTo(-bw*.40,-bh*.19);ctx.quadraticCurveTo(-bw*.27,-bh*.36,bw*.33,-bh*.25);ctx.strokeStyle='#d6e7b9';ctx.lineWidth=h*.009;ctx.lineCap='round';ctx.stroke();
 rounded(ctx,-bw*.31,-bh*.24,bw*.075,bh*.13,bw*.025,'#e8c06b','#b18b44',h*.002);
 ellipse(ctx,-bw*.12,bh*.12,bw*.055,bw*.055,'#f4d381');
 ctx.restore();
}
function drawBagStrap(ctx,bx,by,nx,ny,w,h,s,item){
 // A short curved strap peeks over the shoulder; don't cut through face or scarf.
 const x=nx-w*(s.fit?.neckSpan||.48)*.37,y=ny+h*.025;
 if(Math.abs(x-bx)>w*.39||Math.abs(y-by)>h*.30)return;
 ctx.save();ctx.lineCap='round';ctx.strokeStyle='rgba(21,76,67,.45)';ctx.lineWidth=h*.036;
 ctx.beginPath();ctx.moveTo(x,y);ctx.quadraticCurveTo(x-w*.055,y+h*.09,bx+w*.045,by+h*.07);ctx.stroke();
 ctx.strokeStyle=item?.palette?.[1]||item?.color||'#579e82';ctx.lineWidth=h*.022;ctx.stroke();ctx.restore();
}
function drawScarf(ctx,x,y,w,h,s,item){
 const pal=item.palette||['#f2a1ba','#e3799f','#cc507e','#a33662','#8a3154'];
 const ww=Math.min(w*(s.fit?.neckSpan||.52),h*.77),hh=h*(s.fit?.scarfStyle==='collar'?.132:.117);
 ctx.save();ctx.translate(x,y);ctx.rotate(s.fit?.neckTilt||0);
 // Draped end first; rounded knot sits over it at one side.
 const endX=ww*.27,tail=h*(s.fit?.scarfStyle==='collar'?.185:.195);
 softShadow(ctx,h,.22);
 ctx.beginPath();ctx.moveTo(endX-hh*.35,-hh*.01);ctx.bezierCurveTo(endX+hh*.70,hh*.42,endX+hh*.90,tail*.62,endX+hh*.55,tail);
 ctx.quadraticCurveTo(endX+hh*.18,tail*1.09,endX-hh*.50,tail*.94);
 ctx.bezierCurveTo(endX-hh*.20,tail*.63,endX-hh*.80,hh*.56,endX-hh*.35,-hh*.01);ctx.closePath();
 ctx.fillStyle=gradient(ctx,endX-hh*.6,0,endX+hh*.65,tail,[[0,pal[3]],[.35,pal[0]],[.65,pal[1]],[1,pal[4]]]);ctx.fill();noShadow(ctx);
 // Scarf fringe and seam following the cloth edge.
 ctx.strokeStyle='rgba(255,198,218,.72)';ctx.lineWidth=hh*.06;ctx.lineCap='round';
 for(let i=0;i<5;i++){let q=endX-hh*.38+i*hh*.19;ctx.beginPath();ctx.moveTo(q,tail*.91);ctx.lineTo(q+hh*.025,tail*1.02);ctx.stroke()}
 // A crescent-shaped band follows the body, with tapered rounded sides.
 softShadow(ctx,h,.18);ctx.beginPath();ctx.moveTo(-ww*.50,-hh*.26);
 ctx.bezierCurveTo(-ww*.34,hh*.16,ww*.24,hh*.26,ww*.47,-hh*.28);
 ctx.quadraticCurveTo(ww*.57,hh*.04,ww*.48,hh*.46);
 ctx.bezierCurveTo(ww*.18,hh*.92,-ww*.25,hh*.83,-ww*.48,hh*.35);
 ctx.quadraticCurveTo(-ww*.56,hh*.08,-ww*.50,-hh*.26);ctx.closePath();
 ctx.fillStyle=gradient(ctx,0,-hh*.35,0,hh*.91,[[0,pal[0]],[.28,pal[1]],[.57,pal[2]],[.88,pal[3]],[1,pal[4]]]);ctx.fill();noShadow(ctx);
 // Fabric folds rather than a hard outline.
 ctx.beginPath();ctx.moveTo(-ww*.44,hh*.08);ctx.bezierCurveTo(-ww*.16,hh*.49,ww*.20,hh*.48,ww*.43,hh*.10);ctx.strokeStyle='rgba(255,208,221,.56)';ctx.lineWidth=hh*.09;ctx.lineCap='round';ctx.stroke();
 ctx.beginPath();ctx.moveTo(-ww*.39,hh*.43);ctx.quadraticCurveTo(0,hh*.76,ww*.38,hh*.43);ctx.strokeStyle='rgba(110,26,65,.24)';ctx.lineWidth=hh*.07;ctx.stroke();
 // Small softly shaped knot.
 ctx.save();ctx.translate(endX,hh*.37);ctx.rotate(-.24);
 ellipse(ctx,0,0,hh*.65,hh*.47,gradient(ctx,-hh*.55,-hh*.45,hh*.55,hh*.45,[[0,pal[0]],[.45,pal[1]],[1,pal[3]]]));
 ctx.beginPath();ctx.moveTo(-hh*.18,-hh*.34);ctx.quadraticCurveTo(hh*.10,0,-hh*.15,hh*.33);ctx.strokeStyle='rgba(130,41,79,.37)';ctx.lineWidth=hh*.07;ctx.stroke();ctx.restore();
 ctx.restore();
}
function drawGlasses(ctx,eyes,w,h,s,item){
 const pal=item.palette||['#172e48','#7095ab'];
 if(!eyes.length)return;const scales=s.eyeScale||[],base=h*(s.fit?.eyeRadius||.092);
 const radii=eyes.map((_,i)=>[base*(scales[i]||1),base*.93*(scales[i]||1)]);
 // Fit neighbouring lenses to actual spacing; keep single-eye frames generously sized.
 for(let i=1;i<eyes.length;i++){
  let gap=Math.hypot(eyes[i][0]-eyes[i-1][0],eyes[i][1]-eyes[i-1][1]);
  let total=radii[i][0]+radii[i-1][0];if(total>gap*.99){let factor=gap*.99/total;for(const j of [i-1,i]){radii[j][0]*=factor;radii[j][1]*=factor}}
 }
 ctx.save();ctx.lineCap='round';ctx.lineJoin='round';
 let thick=Math.max(h*.012,base*.14);
 // Side arms tuck behind the face (short and soft, not floating outside the head).
 if(eyes.length>1){
  for(let i=1;i<eyes.length;i++){let a=eyes[i-1],b=eyes[i],ra=radii[i-1][0],rb=radii[i][0];
   ctx.beginPath();ctx.moveTo(a[0]+ra*.9,a[1]-base*.16);
   ctx.quadraticCurveTo((a[0]+b[0])/2,(a[1]+b[1])/2-base*.29,b[0]-rb*.9,b[1]-base*.16);
   ctx.strokeStyle=pal[0];ctx.lineWidth=thick*.9;ctx.stroke();
   ctx.strokeStyle=pal[1];ctx.lineWidth=thick*.23;ctx.stroke();
  }
 }
 for(const [i,[x,y]] of eyes.entries()){
  const [rx,ry]=radii[i];softShadow(ctx,h,.19);
  if(item.style==='angular'){ctx.beginPath();for(let j=0;j<6;j++){let a=Math.PI/3*j;let px=x+Math.cos(a)*rx*1.05,py=y+Math.sin(a)*ry*1.12;j?ctx.lineTo(px,py):ctx.moveTo(px,py)}ctx.closePath();ctx.fillStyle='rgba(184,158,234,.10)';ctx.fill();ctx.strokeStyle=pal[0];ctx.lineWidth=thick*1.2;ctx.stroke()}else ellipse(ctx,x,y,rx+thick*.14,ry+thick*.14,item.style==='goggles'?'rgba(236,181,83,.24)':'rgba(143,213,232,.10)',pal[0],thick*(item.style==='goggles'?1.8:1.04));noShadow(ctx);
  ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,Math.PI*1.05,Math.PI*1.98);ctx.strokeStyle=pal[1];ctx.lineWidth=thick*.46;ctx.stroke();
  ctx.beginPath();ctx.ellipse(x,y,rx*.81,ry*.81,0,Math.PI*1.16,Math.PI*1.56);ctx.strokeStyle='rgba(255,255,255,.56)';ctx.lineWidth=thick*.32;ctx.stroke();
 }
 ctx.restore();
}
function drawVisor(ctx,x,y,w,h,s,item){
 const pal=item.palette||['#ffe7a3','#ffc766','#e2a042','#b8742b'];
 const bw=Math.min(w*(s.fit?.headSpan||.43),h*.68),bh=h*.087;
 ctx.save();ctx.translate(x,y);ctx.rotate(-.04);
 // Curved crown band hugs the forehead, tapering around the temples.
 softShadow(ctx,h,.20);
 ctx.beginPath();ctx.moveTo(-bw*.50,bh*.13);ctx.bezierCurveTo(-bw*.39,-bh*1.22,bw*.33,-bh*1.22,bw*.49,bh*.05);
 ctx.quadraticCurveTo(bw*.52,bh*.37,bw*.47,bh*.47);
 ctx.bezierCurveTo(bw*.20,bh*.03,-bw*.23,bh*.04,-bw*.49,bh*.46);ctx.closePath();
 ctx.fillStyle=gradient(ctx,0,-bh*1.25,0,bh*.55,[[0,pal[0]],[.28,pal[1]],[.62,pal[2]],[1,pal[3]]]);ctx.fill();noShadow(ctx);
 // Rounded projecting bill with a visible lower edge.
 softShadow(ctx,h,.18);
 ctx.beginPath();ctx.moveTo(-bw*.47,bh*.26);ctx.bezierCurveTo(-bw*.13,-bh*.12,bw*.36,-bh*.10,bw*.48,bh*.22);
 ctx.quadraticCurveTo(bw*.64,bh*.55,bw*.38,bh*.72);
 ctx.bezierCurveTo(bw*.10,bh*.89,-bw*.30,bh*.78,-bw*.52,bh*.48);ctx.quadraticCurveTo(-bw*.55,bh*.36,-bw*.47,bh*.26);ctx.closePath();
 ctx.fillStyle=gradient(ctx,0,bh*.1,0,bh*.86,[[0,pal[0]],[.30,pal[1]],[.70,pal[2]],[1,pal[3]]]);ctx.fill();noShadow(ctx);
 ctx.beginPath();ctx.moveTo(-bw*.36,bh*.40);ctx.quadraticCurveTo(0,bh*.67,bw*.42,bh*.52);ctx.strokeStyle='rgba(255,244,190,.52)';ctx.lineWidth=bh*.09;ctx.lineCap='round';ctx.stroke();
 // Tiny satin patch and subtle crown relief.
 ctx.beginPath();ctx.moveTo(-bw*.12,-bh*.88);ctx.quadraticCurveTo(-bw*.05,-bh*.12,-bw*.08,bh*.10);ctx.strokeStyle='rgba(163,104,43,.27)';ctx.lineWidth=bh*.05;ctx.stroke();
 ellipse(ctx,-bw*.15,-bh*.34,bh*.11,bh*.13,'#fff0b2');
 ctx.restore();
}
// Stable assignment using a server-owned opaque identifier; do not use real names
// as identifiers. Persist species id/version on the server in the actual app.
// This helper only makes a deterministic demo assignment, not student records.
export function assignDemoSpecies(id,species){
  let h=2166136261;for(const ch of String(id)){h^=ch.charCodeAt(0);h=Math.imul(h,16777619)}return species[(h>>>0)%species.length].id;
}

// Alternative style meshes reuse the species-specific fitted forehead and neck
// spans. The silhouettes stay compact around horns, stalk eyes and wings.
function drawHead(ctx,x,y,w,h,s,item){
 if(item.style==='visor')return drawVisor(ctx,x,y,w,h,s,item);
 const bw=Math.min(w*(s.fit?.headSpan||.43),h*.68),bh=h*.087;
 ctx.save();ctx.translate(x,y);ctx.rotate(-.04);softShadow(ctx,h,.20);
 if(item.style==='band'){
  ctx.beginPath();ctx.moveTo(-bw*.49,-bh*.18);ctx.bezierCurveTo(-bw*.18,-bh*.72,bw*.21,-bh*.7,bw*.49,-bh*.19);
  ctx.lineTo(bw*.48,bh*.37);ctx.bezierCurveTo(bw*.16,bh*.13,-bw*.19,bh*.12,-bw*.48,bh*.37);ctx.closePath();
  ctx.fillStyle=gradient(ctx,0,-bh*.7,0,bh*.45,[[0,'#a7e6c8'],[.45,'#42af96'],[1,'#197765']]);ctx.fill();noShadow(ctx);
  rounded(ctx,-bw*.095,-bh*.34,bw*.18,bh*.47,bh*.10,'#f7d66f','#c29a45',h*.004);
  ctx.beginPath();ctx.moveTo(-bw*.06,-bh*.10);ctx.lineTo(-bw*.017,bh*.01);ctx.lineTo(bw*.07,-bh*.19);ctx.strokeStyle='#8d7434';ctx.lineWidth=h*.008;ctx.lineCap='round';ctx.stroke();
 }else{
  const cw=bw*.82;
  ctx.beginPath();ctx.moveTo(-cw*.49,bh*.24);ctx.lineTo(-cw*.51,-bh*.7);ctx.quadraticCurveTo(-cw*.50,-bh*.91,-cw*.39,-bh*.72);ctx.lineTo(-cw*.22,-bh*.20);ctx.lineTo(-cw*.05,-bh*1.35);ctx.quadraticCurveTo(0,-bh*1.56,cw*.06,-bh*1.34);ctx.lineTo(cw*.22,-bh*.20);ctx.lineTo(cw*.40,-bh*.73);ctx.quadraticCurveTo(cw*.52,-bh*.93,cw*.51,-bh*.68);ctx.lineTo(cw*.49,bh*.24);ctx.quadraticCurveTo(0,bh*.70,-cw*.49,bh*.24);ctx.closePath();
  ctx.fillStyle=gradient(ctx,0,-bh*1.5,0,bh*.6,[[0,'#fff5bd'],[.36,'#ffd36b'],[.72,'#e3a22d'],[1,'#ab671d']]);ctx.fill();noShadow(ctx);
  ctx.beginPath();ctx.moveTo(-cw*.45,bh*.12);ctx.quadraticCurveTo(0,bh*.53,cw*.45,bh*.10);ctx.strokeStyle='#ffe6a7';ctx.lineWidth=h*.013;ctx.lineCap='round';ctx.stroke();
  ellipse(ctx,0,-bh*.15,bh*.20,bh*.24,'#e67079','#ad465b',h*.004);ellipse(ctx,-bh*.05,-bh*.22,bh*.055,bh*.075,'#ffd6cd');
 }ctx.restore();
}
function drawNeck(ctx,x,y,w,h,s,item){
 if(item.style==='scarf')return drawScarf(ctx,x,y,w,h,s,item);
 const span=Math.min(w*(s.fit?.neckSpan||.52),h*.77),sz=h*.105;
 ctx.save();ctx.translate(x,y);ctx.rotate(s.fit?.neckTilt||0);
 const curve=(stroke,width)=>{ctx.beginPath();ctx.moveTo(-span*.46,-sz*.18);ctx.quadraticCurveTo(0,sz*.55,span*.46,-sz*.18);ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.lineCap='round';ctx.stroke()};
 if(item.style==='bow'){
  curve('#753c7b',sz*.23);softShadow(ctx,h,.22);
  for(const side of [-1,1]){
   ctx.save();ctx.scale(side,1);ctx.beginPath();ctx.moveTo(0,0);ctx.bezierCurveTo(sz*.4,-sz*.4,sz*1.06,-sz*.56,sz*1.18,-sz*.34);ctx.bezierCurveTo(sz*1.27,-sz*.1,sz*1.23,sz*.44,sz*1.04,sz*.49);ctx.quadraticCurveTo(sz*.5,sz*.32,0,sz*.14);ctx.closePath();
   ctx.fillStyle=gradient(ctx,0,-sz*.55,sz*.8,sz*.50,[[0,'#e3a8e8'],[.50,'#b76cbb'],[1,'#733678']]);ctx.fill();ctx.restore();
  }noShadow(ctx);rounded(ctx,-sz*.27,-sz*.14,sz*.54,sz*.50,sz*.17,'#9d4b9d','#743474',sz*.05);
 }else if(item.style==='bandana'){
  curve('#3868b4',sz*.35);softShadow(ctx,h,.18);
  ctx.beginPath();ctx.moveTo(-span*.39,-sz*.14);ctx.quadraticCurveTo(0,sz*.20,span*.39,-sz*.14);ctx.quadraticCurveTo(span*.12,sz*.72,0,sz*1.2);ctx.quadraticCurveTo(-span*.14,sz*.90,-span*.39,-sz*.14);ctx.closePath();ctx.fillStyle=gradient(ctx,-span*.25,0,span*.23,sz*1.1,[[0,'#a5cff9'],[.45,'#6495d9'],[1,'#385eac']]);ctx.fill();noShadow(ctx);
  ctx.beginPath();ctx.moveTo(-span*.26,sz*.14);ctx.lineTo(0,sz*.98);ctx.lineTo(span*.26,sz*.14);ctx.strokeStyle='#edd395';ctx.lineWidth=sz*.065;ctx.lineCap='round';ctx.stroke();
 }else{
  curve('#2e8569',sz*.19);ctx.beginPath();ctx.moveTo(-sz*.36,sz*.18);ctx.lineTo(-sz*.09,sz*.74);ctx.moveTo(sz*.36,sz*.18);ctx.lineTo(sz*.09,sz*.74);ctx.strokeStyle='#5dad8c';ctx.lineWidth=sz*.21;ctx.stroke();
  softShadow(ctx,h,.20);ellipse(ctx,0,sz*.90,sz*.45,sz*.48,gradient(ctx,-sz*.4,sz*.48,sz*.43,sz*1.4,[[0,'#fff0a2'],[.48,'#f3c55b'],[1,'#bd7d26']]),'#a46d25',sz*.04);noShadow(ctx);
  ctx.beginPath();for(let j=0;j<10;j++){const a=j*Math.PI/5-Math.PI/2,r=j%2?sz*.12:sz*.29;const px=Math.cos(a)*r,py=sz*.90+Math.sin(a)*r;j?ctx.lineTo(px,py):ctx.moveTo(px,py)}ctx.closePath();ctx.fillStyle='#c88b2c';ctx.fill();
 }ctx.restore();
}
function drawRocket(ctx,x,y,w,h,s){
 const bw=h*(s.fit?.bagSize||.25)*.87,bh=bw*1.58;ctx.save();ctx.translate(x-bw*.22,y-bh*.16);ctx.rotate(-.15);
 softShadow(ctx,h,.22);rounded(ctx,-bw*.44,-bh*.43,bw*.88,bh*.78,bw*.30,gradient(ctx,-bw*.45,0,bw*.45,0,[[0,'#657692'],[.30,'#cbd8ed'],[.62,'#91a8c9'],[1,'#4a607d']]),'#63738e',h*.004);noShadow(ctx);
 for(const side of [-1,1]){ctx.save();ctx.scale(side,1);rounded(ctx,bw*.28,-bh*.25,bw*.23,bh*.65,bw*.105,'#7d8eac','#4b607c',h*.004);rounded(ctx,bw*.24,bh*.32,bw*.31,bh*.1,bw*.04,'#ed9360');ctx.restore()}
 ellipse(ctx,0,-bh*.21,bw*.22,bw*.22,'#426482','#d0e9f1',h*.008);ellipse(ctx,-bw*.05,-bh*.25,bw*.07,bw*.08,'#dcf3fc');rounded(ctx,-bw*.24,bh*.19,bw*.48,bh*.13,bw*.055,'#db9469','#ac5c43',h*.003);ctx.restore();
}
