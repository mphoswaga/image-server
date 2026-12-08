const test=require('node:test'),assert=require('node:assert/strict');
const {questionEvidenceForSubmission}=require('../gradebook');
test('a marked station exposes each saved criterion and keeps the station total separate',()=>{
 const record={content:{questions:[{id:'stock',question:'Stock check',kind:'data-table',marks:3,activity:{inputs:[{label:'Art kits',marks:1},{label:'Booth',marks:2}]}}]}};
 const sub={answers:{stock:['4','Games']},grades:{stock:{source:'teacher',marksAwarded:2,criteria:[
  {response:'4',awarded:1,max:1},{response:'Games',awarded:0,max:2}]}}};
 const [e]=questionEvidenceForSubmission(record,sub);
 assert.equal(e.score,2);assert.deepEqual(e.fields.map(f=>[f.id,f.label,f.score,f.response]),[['0','Art kits',1,'4'],['1','Booth',0,'Games']]);
});
test('a blank multiple-choice response does not earn points or count as attempted',()=>{
 const record={content:{questions:[{id:'q',question:'Which one?',kind:'mcq',options:['A','B'],correctIndex:0,marks:1}]}};
 for(const answer of [null,'',undefined]){const [e]=questionEvidenceForSubmission(record,{answers:{q:answer}});assert.equal(e.score,null);assert.equal(e.attempted,false);}
});
