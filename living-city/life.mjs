// All positions are relative to the original painted exteriors. The door
// leaves reuse the actual paintwork, so every colour and facade matches.
const unit=f=>Math.min(1,Math.max(0,f));
const smooth=f=>{const u=unit(f);return u*u*(3-2*u)};
const mix=(a,b,t)=>a+(b-a)*t;
const span=(x,a,b)=>smooth((x-a)/(b-a));
const openAt=f=>span(f,.07,.31)*(1-span(f,.72,.97));
export const doorProgress=r=>1-r.doorTime/r.doorDuration;
export function doorwayPose(r,p,h,reduce){
 const entering=r.doorPhase==='enter',f=doorProgress(r);
 const inside=entering?span(f,.30,.77):1-span(f,.21,.72);
 return {x:p.x,y:p.y-3*inside,h:h*(1-(reduce?0:.44)*inside),alpha:1-span(inside,.68,1)};
}
export function boardingPose(r,p,seat,h,reduce){
 const tr=r.transfer,t=tr.time/tr.duration,into=tr.board?t:1-t;
 const car=tr.car,f=span(into,car?.38:.29,.74),hop=reduce?0:Math.sin(Math.PI*f);
 // Round the front wheel before stepping into the opening.
 const side=car?span(into,0,.36):0;
 const x=mix(p.x,seat.left+seat.width*(seat.away?.25:.11),side);
 const y=mix(p.y,seat.top+seat.height*1.08,side);
 return {open:openAt(into),seated:span(into,.55,.74),alpha:car?1-span(into,.5,.72):1,
  x:mix(x,seat.x,f),y:mix(y,seat.y,f)-hop*(car?2.8:6),
  h:h*(1-f*(car?.48:.15)),facing:tr.board?1:-1};
}
function glow(c,x,y,r,fill){
 const g=c.createRadialGradient(x,y,0,x,y,r);
 g.addColorStop(0,fill);g.addColorStop(1,'#ffd17000');c.fillStyle=g;c.fillRect(x-r,y-r,2*r,2*r);
}
function opening(c,w,h,arch){
 c.beginPath();c.moveTo(-w/2,0);c.lineTo(-w/2,-h+arch);
 c.quadraticCurveTo(-w/2,-h,0,-h);c.quadraticCurveTo(w/2,-h,w/2,-h+arch);
 c.lineTo(w/2,0);c.closePath();
}
// Anchor of balcony/window, clear width, and door width/height per facade.
const homes={
 36:[.46,.52,.16,.119,.231],37:[.34,.49,.18,.11,.23],
 38:[.372,.61,.099,.085,.177],39:[.44,.60,.146,.101,.19],
 40:[.55,.634,.17,.108,.194],41:[.536,.589,.126,.127,.244]
};
export function drawEntrance(c,b,bounds,art,person,p,stamp){
 const f=doorProgress(person),t=openAt(f);
 if(t<=0)return;
 const {x,y,width,height}=bounds,profile=homes[b.art];
 const w=width*(profile?.[3]??.157),h=height*(profile?.[4]??.32);
 c.save();c.translate(p.x,p.y);
 c.globalAlpha*=t;
 glow(c,0,-h*.29,w*1.9,'#ffbf5199');
 c.beginPath();c.moveTo(-w*.48,-1);c.lineTo(w*.48,1);
 c.lineTo(w*.13,8);c.lineTo(-w*1.04,4);c.closePath();c.fillStyle='#ffda856b';c.fill();
 c.transform(1,.19,0,1,0,-1);
 opening(c,w,h,w*.36);c.clip();
 const shade=c.createLinearGradient(0,-h,0,0);
 shade.addColorStop(0,'#241c2c');shade.addColorStop(.79,'#653c2c');shade.addColorStop(1,'#e7a14b');
 c.fillStyle=shade;c.fillRect(-w,-h,2*w,h);
 c.fillStyle='#ffdc80';c.fillRect(w*.39,-h,w*.09,h);
 if(art){
  c.translate(-w*.5,0);c.transform(1-.86*t,-.22*t,0,1,0,0);c.translate(w*.5,0);
  opening(c,w,h,w*.36);c.clip();
  c.transform(1,-.19,0,1,0,1);stamp(c,art,x-p.x,y-p.y,width,height);
 }
 c.restore();
}
export function balcony(b,bounds){
 const [u,v,w]=homes[b.art];
 return {x:bounds.x+u*bounds.width,y:bounds.y+v*bounds.height,w:w*bounds.width};
}
export function welcomeHome(c,b,bounds,r,draw,reduce){
 const {x,y,w}=balcony(b,bounds),h=Math.min(w*1.29,29);
 c.save();c.translate(x,y);
 glow(c,0,-h*.37,w*1.29,'#ffcd6390');
 const time=r.homeTime||0,show=span(time,.06,.46)*(1-span(time,4.15,4.65));
 c.save();c.transform(1,.13,0,1,0,0);
 opening(c,w,h*.9,w*.32);c.clip();
 c.fillStyle='#ffce694d';c.fillRect(-w,-h,w*2,h);
 c.globalAlpha*=show;
 c.fillStyle='#553735';c.fillRect(-w,-h,w*2,h);
 if(show>0)draw(0,h*(.13+(reduce?0:.65)*(1-show)),h);
 c.restore();
 c.fillStyle='#ffebb8';c.transform(1,.13,0,1,0,0);c.fillRect(-w*.54,-.68,w*1.08,1.36);
 c.restore();
}
// Coordinates in the front and rear side elevations of the car atlas.
export function carCabin(c,pic,open,seated,driver,drawLeaf=false){
 const {img,rect:[sx,sy,sw,sh],left,top,width:w,height:h,away,flip}=pic;
 c.save();c.translate(left,top);
 if(flip){c.translate(w,0);c.scale(-1,1)}
 const wx=(away?.41:.331)*w,wy=(away?.31:.262)*h;
 const ww=w*.19,wh=h*.223;
 const door=()=>{
  c.beginPath();c.moveTo(wx-ww*.59,wy+wh*1.83);c.lineTo(wx-ww*.55,wy-wh*.26);
  c.quadraticCurveTo(wx,wy-wh*1.21,wx+ww*.57,wy-wh*.1);
  c.lineTo(wx+ww*.54,wy+wh*2.27);c.closePath();
 };
 if(drawLeaf){
  // Swing the near door about the hinge, keeping it in front of the rider.
  const hinge=wx+(away?-1:1)*ww*.56;
  c.translate(hinge,0);c.transform(1-.46*open,(away?.98:-.98)*open,0,1,0,0);c.translate(-hinge,0);
  door();c.strokeStyle='#263244';c.lineWidth=1;c.stroke();c.clip();
  c.drawImage(img,sx,sy,sw,sh,0,0,w,h);
 }else{
  if(open>.01){
   door();c.fillStyle='#263044';c.fill();c.strokeStyle='#ffd595';c.lineWidth=.52;c.stroke();
   glow(c,wx,wy+wh*1.91,8,'#ffbe4569');
  }
  if(seated>0){
   c.save();c.translate(wx,wy+wh*.54);c.transform(1,.31,0,1,0,0);
   opening(c,ww,wh,wh*.43);c.clip();c.globalAlpha*=seated;
   driver(0,wh*.43,wh*1.34);
   c.fillStyle='#97dbff26';c.fillRect(-ww,-wh,ww*2,wh);c.restore();
  }
 }
 c.restore();
}
