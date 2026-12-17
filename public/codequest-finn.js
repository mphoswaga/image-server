// All poses come from the same Blender camera. Rows 0–3 follow CodeQuest's heading order.
window.CaptainFinn=(()=>{
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 const pose=(row,col)=>({backgroundPosition:(col*100/9)+'% '+row*20+'%'});
 const walk=Array.from({length:4},(_,d)=>Array.from({length:8},(_,i)=>pose(d,i+2)));
 const wave=Array.from({length:20},(_,i)=>pose(4+Math.floor(i/10),i%10));
 const directions=['up','right','down','left'];
 function create(tap){
  const b=document.createElement('button');
  b.type='button';b.className='finn';b.title='Ask Captain Finn';b.setAttribute('aria-label',b.title);
  b.onclick=()=>{if(tap()!==false)react(b,'hello');};
  return b;
 }
 function play(b,frames,duration){
  b.getAnimations().forEach(a=>a.cancel());
  if(!reduced.matches && b.animate)b.animate(frames,{duration,easing:'steps(1,end)'});
 }
 function react(b,kind){
  if(!b)return;
  if(kind==='error'){
   play(b,[0,-9,7,-4,0].map(a=>({transform:'rotate('+a+'deg)'})),410);
  }else play(b,wave.map((p,i)=>({...p,transform:kind==='success'?'translateY('+(-15*Math.abs(Math.sin(i*Math.PI/10)))+'%)':'none'})),1500);
 }
 function show(b,f,ms){
  const d=f.d,prev=b._pos;b._pos={x:f.x,y:f.y,d};
  Object.assign(b.style,pose(d,0));
  b.setAttribute('aria-label','Captain Finn facing '+directions[d]+'. Ask about the path ahead.');
  if(!prev)return;
  if(prev.x!==f.x||prev.y!==f.y)play(b,walk[d],ms);
  else if(prev.d!==d)play(b,[pose(prev.d,0),pose(d,0)],120);
  else if(f.event==='blocked')react(b,'error');
  else if(f.op==='lamp'||f.op==='signal'||f.event==='collect')play(b,[1,.88,1.12,1].map(v=>({transform:'scale('+v+')'})),330);
 }
 function ahead(b,size,blocked){
  const {x,y,d}=b._pos,tx=x+[0,1,0,-1][d],ty=y+[-1,0,1,0][d];
  const square=(a,c)=>String.fromCharCode(65+a)+(c+1);
  const start='I’m on '+square(x,y)+', facing '+directions[d]+'. ';
  if(tx<0||ty<0||tx>=size||ty>=size)return start+'The edge is ahead. Turn before moving.';
  if(blocked(tx,ty))return start+square(tx,ty)+' is blocked. Can you turn or use another action?';
  return start+'Move forward takes me to '+square(tx,ty)+'.';
 }
 return {create,react,show,ahead};
})();
