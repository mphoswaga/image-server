const test=require('node:test'),assert=require('node:assert/strict');
const C=require('../public/codequest-lab-core'), Curr=require('../public/codequest-curriculum'),Strands=require('../public/codequest-strands');
const b=op=>({op}),lamp=value=>({op:'lamp',value}),set=value=>({op:'set',value}),change=value=>({op:'change',value}),repeat=(count,...body)=>({op:'repeat',count,body}),decision=(test,body,otherwise=[],value=0)=>({op:'if',test,value,body,otherwise});
const solutions={
 'first-route':{start:[b('move'),b('move')]},
 'first-turn':{start:[b('left'),b('move'),b('move')]},
 'beacon-button':{start:[lamp(false)],signal:[lamp(true)]},
 'signal-station':{start:[lamp(false)],signal:[lamp(true)]},
 'repeat-patrol':{start:[repeat(4,b('move'),b('right'))]},
 'safe-passage':{start:[decision('clear',[b('move')],[lamp(true)])]},
 'signal-switch':{signal:[decision('green',[lamp(true)],[lamp(false)])]},
 'count-cargo':{start:[set(0)],signal:[change(1)]},
 'adaptive-patrol':{start:[repeat(4,decision('clear',[b('move')],[b('right')]))]},
 'smart-beacon':{start:[set(0),lamp(false)],signal:[decision('green',[change(1),decision('threshold',[lamp(true)],[lamp(false)],3)],[set(0),lamp(false)])]},
 'rescue-project':{start:[repeat(3,b('move')),set(0),lamp(false)],signal:[decision('green',[change(2)],[change(-1)]),decision('threshold',[lamp(true)],[lamp(false)],4)]},
};
const lab=id=>Curr.labs.find(m=>m.id===id);
test('each grade has working missions and existing Grade 2/3 island identifiers stay intact',()=>{
 const ids=new Set();for(const grade of Curr.grades){const path=Curr.path(grade);assert.ok(path.length>0);for(const m of path){assert.equal(m.grade,grade);assert.ok(!ids.has(grade+':'+m.id));ids.add(grade+':'+m.id);assert.ok(Curr.strands[m.strand]);}if([2,3].includes(grade))assert.deepEqual(path.filter(m=>m.kind==='island').map(m=>m.topic),Strands.practice(grade).map(m=>m.id));}
 for(const m of Curr.labs.filter(m=>m.kind==='lab')){assert.ok(solutions[m.id],m.id);assert.ok(C.check(m,solutions[m.id]).complete,m.id+' '+C.check(m,solutions[m.id]).message);assert.equal(C.check(m,{start:[],signal:[]}).complete,false,m.id+' empty program');}
});
test('the before/after edit checks both predicted endpoints, without manipulating the supplied program',()=>{
 const m=lab('predict-edit'),original=structuredClone(m);assert.equal(C.predict(m,['3,1','1,1']),true);assert.equal(C.predict(m,['3,1','3,1']),false);assert.equal(C.predict(m,['1,1','3,1']),false);assert.deepEqual(m,original);
});
test('hardcoded motion, unconditional output and fixed counter values cannot pass alternative scenarios',()=>{
 assert.equal(C.check(lab('safe-passage'),{start:[b('move')]}).complete,false);
 assert.equal(C.check(lab('signal-switch'),{signal:[lamp(true)]}).complete,false);
 assert.equal(C.check(lab('count-cargo'),{start:[set(0)],signal:[set(1)]}).complete,false);
 assert.equal(C.check(lab('smart-beacon'),{start:[set(0),lamp(false)],signal:[change(1),lamp(true)]}).complete,false);
});
test('empty Repeat or a one-action Repeat cannot pretend to demonstrate a repeated group',()=>{
 const m=lab('repeat-patrol');const manual=Array.from({length:4},()=>[b('move'),b('right')]).flat();assert.equal(C.check(m,{start:manual}).complete,false);assert.equal(C.check(m,{start:[repeat(4),...manual]}).complete,false);assert.throws(()=>C.check(m,{start:[repeat(2,lamp(true)),...manual]}),/not available/); // output unavailable in this mission
});
test('protection against unknown operations, arbitrary script names, excessive nesting and execution cost',()=>{
 assert.throws(()=>C.run({start:[{op:'eval',source:'alert(1)'}]}),/not available/);
 assert.throws(()=>C.run({click:[b('move')]}),/valid event/);
 assert.throws(()=>C.run({start:[repeat(6,repeat(6,repeat(6,repeat(6,b('right')))))]}),/levels/);
 assert.throws(()=>C.run({start:Array.from({length:49},()=>b('left'))}),/48 blocks/);
 const exhausted=C.run({start:[repeat(6,repeat(6,repeat(6,b('right'))))]});assert.match(exhausted.error,/too many actions/);assert.ok(exhausted.frames.length<185);
 assert.throws(()=>C.run({start:[b('move')]},{events:Array.from({length:13},()=>({type:'start'}))}),/12 input/);
});
test('events preserve state within one run, restart resets it, no program or scenario mutation',()=>{
 const p=solutions['smart-beacon'],m=lab('smart-beacon'),original=structuredClone([p,m]);const result=C.run(p,m.scenarios[1],m.allowed);assert.deepEqual(result.snapshots.map(s=>[s.counter,s.lamp]),[[0,false],[1,false],[2,false],[3,true],[0,false],[1,false]]);assert.deepEqual([p,m],original);assert.deepEqual(C.run(p,m.scenarios[1],m.allowed),result);
});
const Guide=require('../public/codequest-guide');
test('each lab has help, and the new starter does not solve either branch for the learner',()=>{
 for(const m of [...Curr.labs,Curr.sandbox])assert.ok(Guide.hint(m,{start:[],signal:[]}).length>15,m.id);
 const m=lab('safe-passage'),p=Guide.starter();
 assert.equal(C.check(m,p).complete,false);
 assert.match(Guide.hint(m,p),/clear path/);
 p.start[0].body.push(b('move'));assert.match(Guide.hint(m,p),/rock/);
 p.start[0].otherwise.push(lamp(true));assert.equal(C.check(m,p).complete,true);
 assert.equal(Guide.starter().start[0].body.length,0);
 assert.deepEqual(m.scenarios.map((_,i)=>Guide.caseName(m,i)),['Clear path','Rock ahead']);
});
test('specific feedback for the turn-left screenshot and wrong signal counts',()=>{
 const m=lab('safe-passage'),bad=C.check(m,{start:[b('left'),b('move')]});
 assert.match(Guide.explain(m,bad.runs[0],0,bad.message),/left.*up.*B2.*C3/);
 const count=lab('count-cargo'),r=C.check(count,{start:[set(0)],signal:[change(2)]});
 assert.match(Guide.explain(count,r.runs[0],0,r.message),/signal 1.*2.*1/);
});
