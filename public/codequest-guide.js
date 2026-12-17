/* Hints and preview labels for the Academy. These never change a learner's program. */
(function(root,factory){
 if(typeof module==='object')module.exports=factory(require('./codequest-lab-core'));
 else root.CodeQuestGuide=factory(root.CodeQuestLab);
})(typeof globalThis!=='undefined'?globalThis:this,C=>{
 'use strict';
 const square=({x,y})=>String.fromCharCode(65+x)+(y+1);
 const directions=['up','right','down','left'];
 const starter=()=>({start:[C.make('if')],signal:[]});
 const safe=m=>m.id==='safe-passage';
 function caseName(m,index){
  const scenario=m.scenarios[index];
  if(safe(m)||m.id==='adaptive-patrol')return scenario.rocks?.length?'Rock ahead':'Clear path';
  const inputs=(scenario.events||[]).filter(e=>e.type==='signal').map(e=>e.value==='green'?'Green':'Red');
  return inputs.length?inputs.join(' → '):'Launch only';
 }
 function hint(m,p){
  const start=p.start,signal=p.signal,first=start[0];
  const empty=!start.length&&!signal.length;
  switch(m.id){
   case 'safe-passage': {
    if(first?.op!=='if'||first.test!=='clear')return 'One program has to work on two boards. Start with If / otherwise and check whether the path is clear.';
    if(!first.body.length)return 'The arrow points right. Choose an action in the clear path box to reach the flag.';
    if(!first.otherwise.length)return 'Now choose what happens when a rock blocks the way. The beacon is the light on the lighthouse.';
    return 'Run both tests. Watch which box lights up on each board. Only one of the two choices runs each time.';
   }
   case 'first-route':return empty?'The arrow shows which way you face. Tap Move forward once for each square.':'Count the steps from A3 to C3. Run your code to see where you land.';
   case 'first-turn':return empty?'Start at B4 facing right. Which turn will point the arrow up?':'A turn changes the arrow. Add Move forward for each square you want to travel.';
   case 'predict-edit':return 'Start at C3 facing up. Trace each list from the top. A turn changes direction without moving you.';
   case 'beacon-button':case 'signal-station':return !start.length&&m.id==='signal-station'?'When launched runs first. Add Set beacon there and choose Off.':'Choose Set beacon under When a signal arrives. Your test sends the signal for you.';
   case 'repeat-patrol':return !start.some(b=>b.op==='repeat')?'Start with Repeat. Count the sides of the small square to choose how many times.':'Inside Repeat, add the actions for one side and its turn. The same actions run for each side.';
   case 'signal-switch':return !signal.length?'Add If / otherwise under When a signal arrives. The game sends each colour for you.':'Set the light for each colour. Run the tests to see the signals arrive in two different orders.';
   case 'count-cargo':return !start.length?'Look at the starting counter. Use Set counter under When launched to clear it.':'Change counter adds to the old number. Add it under When a signal arrives.';
   case 'adaptive-patrol':return !first?'Add Repeat and set it to four. You need a fresh path check on every turn.':'Put If / otherwise inside Repeat. Choose the action for a clear path and the action for a rock.';
   case 'smart-beacon':return !signal.length?'Set the starting number and light under When launched. Handle the colours under When a signal arrives.':'After adding one for green, check Counter is at least. Which number should trigger the light?';
   case 'rescue-project':return !signal.length?'Build the launch route with Repeat, then set the counter. Test the route before adding signals.':'Update supplies for each colour. Then check the new total to decide whether the light should be on.';
   default:return 'Try Move forward under When launched, then launch your program. Add a signal action to make it interactive.';
  }
 }
 function explain(m,r,index,original){
  const s=m.scenarios[index],state=r.state;
  if(r.error&&r.frames.at(-1)?.op!=='blocked')return original;
  if(safe(m)){
   const where=square(state);
   if(r.error)return 'You tried to move into the rock. Put Move forward only in the clear path box.';
   if(where!==square(s.expect)){
    const turn=r.frames.find(f=>f.op==='left'||f.op==='right');
    const why=turn?'Turning '+turn.op+' pointed you '+directions[turn.d]+'. ':'';
    return why+'You finished on '+where+'. '+(index===0?'The flag is at C3, straight ahead from B3. Move without turning when the path is clear.':'The rock blocks C3. Stay on B3 and turn the beacon on.');
   }
   if(state.lamp!==s.expect.lamp)return index===0?'You reached C3. Leave the beacon off on a clear path.':'You stayed on B3. Switch the beacon on in the rock box.';
  }
  if(r.error)return original;
  for(const [i,goal] of (s.checkpoints||[]).entries()){
   const snapshot=r.snapshots[i],event=s.events[i];
   const when=i?'After signal '+i+' ('+event.value+')':'At launch';
   if(goal.counter!==undefined&&snapshot.counter!==goal.counter)return when+', the counter was '+snapshot.counter+'. It should be '+goal.counter+'.';
   if(goal.lamp!==undefined&&snapshot.lamp!==goal.lamp)return when+', the beacon should be '+(goal.lamp?'on':'off')+'. Check your Set beacon block.';
  }
  if(s.expect?.x!==undefined&&square(state)!==square(s.expect))return 'You finished on '+square(state)+'. The flag is at '+square(s.expect)+'. Check the arrow before each move.';
  if(s.expect?.d!==undefined&&state.d!==s.expect.d)return 'You reached the flag facing '+directions[state.d]+'. Finish facing '+directions[s.expect.d]+'.';
  if(s.expect?.lamp!==undefined&&state.lamp!==s.expect.lamp)return 'At launch the beacon should be off. Check the blocks under When launched.';
  return original;
 }
 return {safe,starter,hint,caseName,explain};
});
