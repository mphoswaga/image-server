const {test, expect} = require('@playwright/test');
const {signInDisposableTeacher} = require('./helpers');

test('answer corrections persist and propagate across grades only for matching tasks and responses', async ({page, browser}) => {
  await signInDisposableTeacher(page, '-answer-marks');
  const template = require('../../activity-templates/data-handling-first-project');
  async function create(grade, different, config = template) {
    const rosterResponse = await page.request.post('/api/roster', {data:{
      name:grade + ' class ' + different, rows:[{ID:'S1',Name:'Learner'}],idCol:'ID',nameCol:'Name'}});
    const roster = await rosterResponse.json();
    const published = await page.request.post('/api/assessment', {data:{
      rosterId:roster.id,assessment:{...config,grade,deliveryMode:'self-paced'}}});
    expect(published.ok(),await published.text()).toBeTruthy();
    const {assessmentId} = await published.json(), api='/api/assignment/'+assessmentId;
    const questions=(await (await page.request.get(api+'/results')).json()).questions;
    const answers=Object.fromEntries(questions.map(q=>[q.id,q.kind==='mcq'?0:q.activity.inputs.map(f=>f.accepted[0])]));
    const target=questions[0];
    if(different)answers[target.id][0]=target.activity.inputs[0].options.find(x=>x.toLowerCase()!==answers[target.id][0].toLowerCase());
    const join=await (await page.request.get(api+'/join')).json();
    const learner=await browser.newContext();
    try {
      expect((await learner.request.post(api+'/enter',{data:{handle:join.students[0].handle,pin:'4826'}})).ok()).toBeTruthy();
      await learner.request.post(api+'/draft',{data:{answers}});
      const submit=await learner.request.post(api+'/submit',{data:{answers}});
      expect(submit.ok(),await submit.text()).toBeTruthy();
    }finally{await learner.close();}
    return {api,question:target,answers};
  }
  const source=await create('Grade 3',false), copy=await create('Grade 2',false), other=await create('Grade 3',true);
  const before=await (await page.request.get(source.api+'/results')).json();
  const field=source.question.activity.inputs[0];
  const payload={studentId:'S1',questionId:source.question.id,fieldIndex:0,marksAwarded:0};
  const changed=await page.request.patch(source.api+'/grade/answer',{data:payload});
  expect(changed.ok(),await changed.text()).toBeTruthy();
  const results=await (await page.request.get(source.api+'/results')).json();
  expect(results.submissions[0].totalMarks).toBe(before.submissions[0].totalMarks-field.marks);
  expect(results.submissions[0].grades[source.question.id].criteria[0].awarded).toBe(0);
  expect(results.submissions[0].grades[source.question.id].criteria[1]).toEqual(before.submissions[0].grades[source.question.id].criteria[1]);
  await page.evaluate(async ({api})=>{
    const panel=document.getElementById('assessmentPublishResult');
    document.body.append(panel);
    panel.hidden=false;
    panel.style.display='block';
    panel.innerHTML='<div id="answerMarkResults"></div>';
    await loadAssignmentResults(api.split('/').pop(),'answerMarkResults');
  },{api:source.api});
  const details=page.locator('#answerMarkResults .data-work').first();
  await details.locator('summary').first().click();
  const fieldControl=details.locator('.answer-mark-control').first();
  const draftMark=String(field.marks);
  await fieldControl.locator('input').fill(draftMark);
  await page.evaluate(async ({api})=>loadAssignmentResults(api.split('/').pop(),'answerMarkResults',undefined,{silent:true}),{api:source.api});
  await expect(fieldControl.locator('input')).toHaveValue(draftMark);
  await fieldControl.locator('input').blur();
  await page.evaluate(async ({api})=>loadAssignmentResults(api.split('/').pop(),'answerMarkResults',undefined,{silent:true}),{api:source.api});
  await expect(fieldControl.locator('input')).toHaveValue(draftMark);
  expect((await (await page.request.get(source.api+'/results')).json()).submissions[0].grades[source.question.id].criteria[0].awarded).toBe(0);
  await fieldControl.locator('input').fill('');
  await fieldControl.locator('input').blur();
  await page.evaluate(async ({api})=>loadAssignmentResults(api.split('/').pop(),'answerMarkResults',undefined,{silent:true}),{api:source.api});
  await expect(fieldControl.locator('input')).toHaveValue('');
  await fieldControl.locator('input').fill(draftMark);
  const saved=page.waitForResponse(r=>r.url().endsWith('/grade/answer')&&r.request().method()==='PATCH');
  await fieldControl.getByRole('button',{name:'Save answer mark',exact:true}).click();
  expect((await saved).ok()).toBeTruthy();
  await expect(page.locator('#answerMarkResults .answer-mark-control').first().locator('input')).toHaveValue(draftMark);
  expect((await (await page.request.get(source.api+'/results')).json()).submissions[0].grades[source.question.id].criteria[0].awarded).toBe(field.marks);
  const preview=await (await page.request.patch(source.api+'/grade/answer',{data:{...payload,applyToAll:true,preview:true}})).json();
  expect(preview).toMatchObject({updated:2,classes:2,skipped:0});
  const bulkResult=await (await page.request.patch(source.api+'/grade/answer',{data:{...payload,applyToAll:true,signature:preview.signature}})).json();
  const undo=await page.request.post(source.api+'/grade/undo',{data:{token:bulkResult.undoToken}});
  expect(undo.ok(),await undo.text()).toBeTruthy();
  expect((await (await page.request.get(source.api+'/results')).json()).submissions[0].grades[source.question.id].criteria[0].awarded).toBe(field.marks);
  const all=await page.request.patch(source.api+'/grade/answer',{data:{...payload,applyToAll:true}});
  expect(await all.json()).toMatchObject({ok:true,updated:2,classes:2});
  expect((await (await page.request.get(copy.api+'/results')).json()).submissions[0].grades[copy.question.id].criteria[0].awarded).toBe(0);
  const unchanged=await (await page.request.get(other.api+'/results')).json();
  expect(unchanged.submissions[0].grades[other.question.id].criteria[0].awarded).toBe(0);
  expect((await page.request.patch(source.api+'/grade/answer',{data:{...payload,marksAwarded:field.marks+1}})).status()).toBe(400);
  expect((await page.request.patch(source.api+'/grade/answer',{data:{...payload,fieldIndex:999}})).status()).toBe(400);
  const restored=await page.request.patch(source.api+'/grade/answer',{data:{...payload,marksAwarded:field.marks,applyToAll:true}});
  expect(await restored.json()).toMatchObject({ok:true,updated:2});
  expect((await (await page.request.get(other.api+'/results')).json()).submissions[0].grades[other.question.id].criteria[0].awarded).toBe(0);
  const released=await page.request.patch(copy.api+'/release',{data:{released:true}});
  expect(released.ok(),await released.text()).toBeTruthy();
  const locked=await page.request.patch(source.api+'/grade/answer',{data:{...payload,applyToAll:true}});
  expect(await locked.json()).toMatchObject({ok:true,updated:1,skipped:1});
  expect((await (await page.request.get(copy.api+'/results')).json()).submissions[0].grades[copy.question.id].criteria[0].awarded).toBe(field.marks);
  const quiz={title:'Matching answer check',subject:'ICT',assessmentType:'test',totalMarks:1,
    objectives:[{id:'files',text:'Identify a file'}],sections:[{id:'choice',title:'Files',type:'mcq',objectiveIds:['files'],
    items:[{id:'file-question',prompt:'Which is a file?',options:['Report.docx','Chair'],correctIndex:0,marks:1}]}]};
  const firstQuiz=await create('Grade 3',false,quiz),secondQuiz=await create('Grade 2',false,quiz);
  const corrected=await page.request.patch(firstQuiz.api+'/grade/answer',{data:{
    studentId:'S1',questionId:firstQuiz.question.id,marksAwarded:0,applyToAll:true}});
  expect(await corrected.json()).toMatchObject({ok:true,updated:2});
  expect((await (await page.request.get(secondQuiz.api+'/results')).json()).submissions[0].totalMarks).toBe(0);
  const stranger=await browser.newContext();
  try {
    expect((await stranger.request.post('/api/signup',{data:{email:'other-'+Date.now()+'@example.test',password:'Test-password-123!',name:'Other'}})).ok()).toBeTruthy();
    expect((await stranger.request.patch(source.api+'/grade/answer',{data:{...payload,applyToAll:true}})).status()).toBe(404);
  }finally{await stranger.close();}
});
