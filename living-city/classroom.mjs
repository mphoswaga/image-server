const byId=id=>document.getElementById(id);
const chooser=byId('class-picker'), status=byId('class-message'), enter=byId('class-enter'), dialog=byId('class-welcome');
const api='/api/games/living-city/classes';
dialog.showModal();
dialog.oncancel=e=>e.preventDefault();
const read=async url=>{
 const response=await fetch(url,{cache:'no-store'});
 if(!response.ok)throw Error([401,403].includes(response.status)?'Sign in to LessonScope as a teacher to use your classes.':'Unable to load this class. Refresh to retry.');
 return response.json();
};
function classroom(url,{students,state,version}) {
 const indicator=byId('class-sync');
 if(state){
  if(!students.some(s=>s.id===state.selected))state.selected=students[0].id;
  const present=students.filter(s=>state.lesson.participants.includes(s.id));
  state.lesson.participants=(!state.lesson.started||!present.length?students:present).map(s=>s.id);
 }
 let pending=null,saving=false,failed=false;
 async function flush(){
  if(saving||!pending||failed)return;
  saving=true;
  while(pending){
   const body=pending;pending=null;
   try{
    const response=await fetch(url,{method:'PUT',headers:{'Content-Type':'application/json','X-City-Version':version},body,keepalive:body.length<45000});
    if(!response.ok)throw Error(response.status===409?'Another window or the roster changed. Reload before continuing.':'Sign in again or check your connection.');
    version=(await response.json()).version;
   }catch(error){
    failed=true;indicator.textContent='Changes unsaved. '+error.message;indicator.className='sync-error';break;
   }
  }
  saving=false;if(!failed)indicator.hidden=true;
 }
 window.addEventListener('beforeunload',e=>{if(failed||pending||saving){e.preventDefault();e.returnValue=true}});
 return {students,scope:students[0].id,storage:{
  getItem:()=>state?JSON.stringify(state):null,
  setItem(_,value){
   if(failed)throw Error('Unsaved');
   pending=value;indicator.hidden=false;indicator.textContent='Saving…';flush();
  }
 }};
}
async function launch(real){
 enter.disabled=byId('class-demo').disabled=true;
 status.textContent='Preparing the city…';
 try{
  if(real){
   const url=api+'/'+encodeURIComponent(chooser.value),room=await read(url);
   if(!room.students.length)throw Error('This class has no students yet. Choose another class or add students in LessonScope.');
   globalThis.cityRoom=classroom(url,room);
   document.querySelector('[data-view="playground"]').hidden=true;
   byId('current-class').textContent=room.students[0].group+' · '+room.students.length+' companions';
  }
  globalThis.cityDemo=!real;
  await import('./playground.mjs?v=12');
  dialog.close();
 }catch(err){
  if(globalThis.cityRoom){status.textContent='Please refresh to reopen your class. '+err.message;return}
  status.textContent=err.message;enter.disabled=!chooser.value;byId('class-demo').disabled=false;
 }
}
byId('class-switch').onclick=()=>location.reload();
byId('class-demo').onclick=()=>launch(false);
enter.onclick=()=>launch(true);
chooser.onchange=()=>{enter.disabled=!chooser.value;status.textContent='Only companion names appear on the smartboard.'};
try{
 const classes=await read(api);
 for(const room of classes)chooser.add(new Option(room.name,room.id));
 chooser.disabled=!classes.length;
 status.textContent=classes.length?'Each student keeps their companion and purchases between lessons.':'Add a class in LessonScope or explore the demo.';
}catch(err){status.textContent=err.message}
