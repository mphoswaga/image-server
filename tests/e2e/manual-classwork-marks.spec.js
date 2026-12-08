const { test, expect } = require('@playwright/test');

test('enter, edit and remove a classwork mark without creating a submission', async ({ page }, info) => {
  test.skip(info.project.name !== 'windows-100');
  const signup = await page.request.post('/api/signup', {
    data: { email: 'games-admin@example.test', password: 'Test-password-123!', name: 'Marks Test Teacher' }
  });
  if (!signup.ok()) {
    const login = await page.request.post('/api/login', {
      data: { email: 'games-admin@example.test', password: 'Test-password-123!' }
    });
    expect(login.ok()).toBeTruthy();
  }
  const rosterResponse = await page.request.post('/api/roster', {
    data: { name: 'Grade 2 classwork test', rows: [{ID:'MARK-1', Name:'Sample Learner'}], idCol:'ID', nameCol:'Name' }
  });
  expect(rosterResponse.ok()).toBeTruthy();
  const { id: rosterId } = await rosterResponse.json();
  const setup = await page.request.post('/api/assessment', {
    data: {rosterId, assessment: {
      title: 'Classwork sample project', subject: 'ICT', grade: 'Grade 2', assessmentType: 'project',
      deliveryMode: 'self-paced', totalMarks: 50, instructions: 'Complete the work independently.',
      objectives: [{id:'document', text:'Create a document'}],
      sections: [
        {id:'writing', title:'Writing', type:'practical', objectiveIds:['document'],
          instructions:'Type a sentence.', items:[{id:'w1', prompt:'Type and format a sentence.', marks:30}]},
        {id:'images', title:'Images', type:'practical', objectiveIds:['document'],
          instructions:'Add an image.', items:[{id:'i1', prompt:'Insert an appropriate image.', marks:20}]}
      ]
    }}
  });
  expect(setup.ok(), await setup.text()).toBeTruthy();
  const { assessmentId } = await setup.json();
  const assessmentUrl = '/api/assignment/' + assessmentId;
  expect((await page.request.patch(assessmentUrl+'/marked', {data:{marked:true}})).ok()).toBeTruthy();

  await page.addInitScript(() => localStorage.setItem('lc_wizard_done', '1'));
  await page.goto('/');
  await page.locator('#marksBtn').press('Enter');
  await page.getByRole('combobox', {name:'Class', exact:true}).selectOption(rosterId);
  await page.getByRole('button', {name:/Enter mark for Sample Learner/}).click();
  const dialog = page.getByRole('dialog', {name:'Classwork mark'});
  await expect(dialog.getByRole('button', {name:'Remove mark'})).toBeHidden();
  await dialog.getByLabel('Overall mark').fill('41');
  await dialog.getByLabel('Classwork evidence note').fill('Observed in the learner’s classwork.');
  await dialog.getByText('Estimated section split', {exact:true}).click();
  await expect(dialog.getByText('Writing · 25/30')).toBeVisible();
  await expect(dialog.getByText('Images · 16/20')).toBeVisible();
  await dialog.getByRole('button',{name:'Save mark'}).click();
  const edit = page.getByRole('button',{name:/Edit classwork mark for Sample Learner/});
  await expect(edit).toHaveText('41/50 · Classwork');

  const apiKeyResponse = await page.request.post('/api/admin/apikeys', {data:{label:'Classwork workflow test'}});
  expect(apiKeyResponse.ok()).toBeTruthy();
  const {key, hash} = await apiKeyResponse.json();
  const gradebook = '/api/gradebook/' + rosterId;
  const progress = async () => {
    const response = await page.request.get('/api/v1/roster/' + rosterId + '/progress',
      {headers:{Authorization:'Bearer ' + key}});
    expect(response.ok()).toBeTruthy();
    return (await response.json()).students[0].results;
  };
  try {
    expect(await progress()).toEqual([expect.objectContaining({
      assignmentId:assessmentId, officialScore:41, officialTotal:50, markSource:'classwork',
      questionEvidence:[], objectiveEvidence:[], learnerVisible:false
    })]);
    expect((await (await page.request.get(assessmentUrl+'/results')).json()).submissions).toEqual([]);
    expect((await page.request.patch(gradebook+'/weights', {data:{weights:{[assessmentId]:0}}})).ok()).toBeTruthy();
    expect(await progress()).toEqual([]);
    const semester = await page.request.get('/api/v1/roster/' + rosterId + '/progress?includeExcludedAssessments=1',
      {headers:{Authorization:'Bearer ' + key}});
    expect(semester.ok()).toBeTruthy();
    const [learner] = (await semester.json()).students;
    expect(learner).toMatchObject({assignmentsCompleted:0, averagePercentage:null, results:[
      expect.objectContaining({assignmentId:assessmentId, officialScore:41, excludedFromAverage:true, activityWeight:0})
    ]});
    expect((await page.request.patch(gradebook+'/weights', {data:{weights:{[assessmentId]:1}}})).ok()).toBeTruthy();
    const stale = await page.request.patch(gradebook+'/manual-mark',
      {data:{studentId:'MARK-1', assessmentId, mark:50, expectedVersion:null}});
    expect(stale.status()).toBe(409);

    await edit.click();
    await expect(dialog.getByLabel('Classwork evidence note')).toHaveValue('Observed in the learner’s classwork.');
    await dialog.getByLabel('Overall mark').fill('0');
    await dialog.getByRole('button',{name:'Save mark'}).click();
    await expect(edit).toHaveText('0/50 · Classwork');
    expect(await progress()).toEqual([expect.objectContaining({officialScore:0})]);
    await edit.click();
    await dialog.getByRole('button',{name:'Remove mark'}).click();
    await expect(page.getByRole('button',{name:/Enter mark for Sample Learner/})).toBeVisible();
    expect(await progress()).toEqual([]);
  } finally {
    await page.request.delete('/api/admin/apikeys/' + hash);
  }
});
