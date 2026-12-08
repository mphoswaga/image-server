const {test}=require('node:test');const assert=require('node:assert/strict');
const {finalizeLessonPlan,buildPrompt}=require('../lesson-plan');const {reviewObjectives, objectivesList}=require('../lesson-objective-review');
const objectives='3SW.03 Know that device use can be monitored.\n3TC.07 Use keywords to search for information in a search tool.';
const supplied=['I can think of important words related to my topic.','I can type keywords into a search tool.','I can choose helpful results.'];
test('generated missing-objective criteria survive finalization without replacing supplied wording',()=>{
 const added='I can explain that activity on my device may be monitored.';
 const p=finalizeLessonPlan({sections:[],successCriteria:[...supplied,added]},{objectives,suppliedSuccessCriteria:supplied});
 assert.deepEqual(p.successCriteria,[...supplied,added]);assert.deepEqual(p.addedSuccessCriteria,[added]);assert.deepEqual(finalizeLessonPlan(p,{objectives,suppliedSuccessCriteria:supplied}).successCriteria,p.successCriteria);
 const prompt=buildPrompt({subject:'ICT',topic:'Search',grade:'Grade 2',objectives,successCriteria:supplied});assert.match(prompt,/LEARNING OBJECTIVES TAKE PRIORITY/);assert.doesNotMatch(prompt,/without rewriting or adding/);
});
test('independent coverage review returns omissions and timing conflicts for regeneration',async()=>{
 const ai={chat:{completions:{create:async()=>({choices:[{message:{content:JSON.stringify({coverage:Object.fromEntries(objectives.split('\n').map((_,i)=>['objective'+(i+1),{deferred:false,criterion:i?'I can search':'',teaching:'Model',practice:'Task',check:'Exit response'}])),timingValid:false,timingIssues:['15 minute game overlaps 15 minutes of modelling and practice']})}}]})}}};
 const issues=await reviewObjectives(ai,{sections:[]},{objectives,model:'test'});assert.equal(issues.length,2);assert.match(issues[0],/3SW.03/);assert.match(issues[1],/overlaps/);
});
test('incomplete review cannot silently pass a missing objective',async()=>{
 const ai={chat:{completions:{create:async()=>({choices:[{message:{content:JSON.stringify({coverage:{},timingValid:false,timingIssues:[]})}}]})}}};
 assert.ok((await reviewObjectives(ai,{},{objectives,model:'test'})).length);
});

test('supplied criteria without I can are not duplicated or rewritten',()=>{
 const supplied=['SC 1: Open a folder independently.'];
 const p=finalizeLessonPlan({sections:[],successCriteria:[...supplied,'I can explain monitoring.']},{suppliedSuccessCriteria:supplied});
 assert.deepEqual(p.successCriteria,[...supplied,'I can explain monitoring.']);
});

test('standalone Gradual Release headings do not accumulate generic fallback stages',()=>{
 const p={sections:[{heading:'Main Activity',content:'I Do\nModel keywords.\nWe Do\nChoose keywords.\nYou Do Together\nSearch in pairs.\nYou Do Alone\nSearch independently.'}],successCriteria:supplied};
 const first=finalizeLessonPlan(p,{suppliedSuccessCriteria:supplied,teachingModelId:'gradual_release'});
 const second=finalizeLessonPlan(first,{suppliedSuccessCriteria:supplied,teachingModelId:'gradual_release'});
 assert.equal(second.sections[0].content,first.sections[0].content);
 assert.doesNotMatch(second.sections[0].content,/Model the target skill/);
});


test('wrapped and repeated graph objectives keep both distinct requirements and the list of representations', () => {
 const text=require('node:fs').readFileSync(require('node:path').join(__dirname,'fixtures/graph-lesson-objectives.txt'),'utf8');
 const lines=objectivesList(text);
 assert.equal(lines.length,2);
 assert.deepEqual(objectivesList('3Ss.02 Sort data\ninterpret results'), ['3Ss.02 Sort data','interpret results']);
 assert.match(lines[0],/3Ss\.02.*Venn and Carroll diagrams; tally charts and frequency tables\.$/);
 assert.match(lines[1],/^3Ss\.03.*discuss conclusions\.$/);
 assert.deepEqual(objectivesList('3Ni\\.07 Know times tables.\ntimes tables.\n• Compare results.'),['3Ni.07 Know times tables.','times tables.','Compare results.']);
});
test('distinct descriptors with the same code are reviewed individually', async () => {
 const objectives='3Ss.02 Organise data.\n3Ss.02 Explain the choice of representation.';
 const evidence={deferred:false,criterion:'I can organise data.',teaching:'Model',practice:'Task',check:'All show their results'};
 const ai={chat:{completions:{create:async input=>{
   assert.deepEqual(JSON.parse(input.messages[1].content).objectives,{objective1:'3Ss.02 Organise data.',objective2:'3Ss.02 Explain the choice of representation.'});
   assert.deepEqual(input.response_format.json_schema.schema.properties.coverage.required,['objective1','objective2']);
   return {choices:[{message:{content:JSON.stringify({coverage:{objective1:evidence,objective2:{...evidence,check:''}},timingValid:true,timingIssues:[]})}}]};
 }}}};
 const issues=await reviewObjectives(ai,{sections:[]},{objectives,model:'test'});
 assert.equal(issues.length,1);
 assert.match(issues[0],/Explain the choice of representation.*check evidence/);
});

test('staged review retains earlier lessons and cannot defer final-period gaps', async()=>{
 let request;
 const ai={chat:{completions:{create:async input=>{request=input;return {choices:[{message:{content:JSON.stringify({coverage:Object.fromEntries(objectives.split('\n').map((_,i)=>['objective'+(i+1),{deferred:true,criterion:'I can explain with an example.',teaching:'',practice:'',check:''}])),timingValid:true,timingIssues:[]})}}]};}}}};
 const options={objectives,model:'test',sequence:{enabled:true,lessonCount:7,periodMinutes:35},previousLessonPlanText:'Earlier content '.repeat(700)+'Sixth lesson evidence'};
 assert.deepEqual(await reviewObjectives(ai,{sections:[]},{...options,lessonNumber:1}),[]);
 const issues=await reviewObjectives(ai,{sections:[]},{...options,lessonNumber:7});
 assert.equal(issues.length,6);
 assert.match(JSON.parse(request.messages[1].content).previousLessons,/Sixth lesson evidence/);
});
