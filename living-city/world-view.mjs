// Map framing and compact, collision-aware labels are independent of canvas.
export function cityFraming(width,height,extentWidth,extentHeight,full=false){
 const fit=Math.min(width/extentWidth,height/extentHeight);
 // A tall phone is an explore-able viewport, not a distant thumbnail.
 // Keep the full width on a landscape board but use the available height on a phone.
 const portrait=height>width*1.1;
 const fill=portrait?Math.max(fit*1.65,Math.min(height/extentHeight*.97,fit*3.85)):Math.max(fit*1.10,Math.min(width/extentWidth*1.12,height/extentHeight*1.10));
 return full?fit*.96:fill;
}
// Keep the point under the gesture centre fixed during a pinch or trackpad zoom.
// Both gesture centres are relative to the middle of the canvas, in device pixels.
export function zoomAnchor(pan,before,after,oldScale,newScale){
 return {
  x:pan.x+before.x/oldScale-after.x/newScale,
  y:pan.y+before.y/oldScale-after.y/newScale
 };
}
export function labelLayout(candidates,{width,height,dpr=1,top=45,bottom=110,limit=30}){
 const used=[],out=[],gap=3*dpr;
 const collision=(a,b)=>a.x<b.x+b.w+gap&&a.x+a.w+gap>b.x&&a.y<b.y+b.h+gap&&a.y+a.h+gap>b.y;
 for(const q of candidates.slice().sort((a,b)=>b.priority-a.priority||a.order-b.order)){
  if(out.length>=limit)break;
  if(q.x<0||q.x>width||q.y<top*dpr||q.y>height-bottom*dpr)continue;
  const w=q.w,h=q.h,x=q.x-w/2,y=q.y-h-3*dpr;
  for(const [dx,dy] of [[0,0],[0,-h*.65],[-w*.35,0],[w*.35,0]]){
   const r={x:x+dx,y:y+dy,w,h};
   if(r.x<3*dpr||r.x+r.w>width-3*dpr||r.y<top*dpr||r.y+r.h>height-bottom*dpr||used.some(b=>collision(r,b)))continue;
   used.push(r);out.push({...q,...r,anchorX:q.x,anchorY:q.y});break;
  }
 }
 return out;
}
export function pointInPolygon(x,y,polygon){
 let inside=false;
 for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){
  const a=polygon[i],b=polygon[j];
  if((a.y>y)!==(b.y>y)&&x<(b.x-a.x)*(y-a.y)/(b.y-a.y)+a.x)inside=!inside;
 }
 return inside;
}
