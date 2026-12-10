const {test,expect}=require('@playwright/test');
const {signInDisposableTeacher}=require('./helpers');
test('teacher moves a learner with class picker and persisted memberships',async({page,browser})=>{
 await signInDisposableTeacher(page,'-move-owner');
 const create=async(name,id)=>{
  const r=await page.request.post('/api/roster',{data:{name,idCol:'id',nameCol:'name',rows:[{id,name:'Learner '+id}]}});
  expect(r.ok()).toBeTruthy();return r.json();
 };
 const source=await create('Move source','MOVE-1');
 const target=await create('Move destination','MOVE-2');
 await page.locator('#rostersBtn').click();
 const row=page.locator('.roster-row').filter({has:page.locator('.roster-name',{hasText:'Move source'})});
 await row.getByRole('button',{name:'Student access'}).click();
 await row.locator('.student-management summary').click();
 await row.getByRole('button',{name:'Move class'}).click();
 await page.locator('dialog .move-target').selectOption(target.id);
 await page.locator('dialog').getByRole('button',{name:'Move student',exact:true}).click();
 await expect(page.locator('dialog .move-target')).toHaveCount(0);
 const from=await (await page.request.get('/api/roster/'+source.id)).json();
 const to=await (await page.request.get('/api/roster/'+target.id)).json();
 expect(from.students).toHaveLength(0);expect(to.students.map(s=>s.id)).toContain('MOVE-1');
 await row.getByRole('button',{name:'Student access'}).click();
 await expect(row).toContainText('No students in this roster');
 await page.locator('#studentTransfers summary').click();
 await expect(page.locator('#studentTransferRows')).toContainText('MOVE-1');
 await expect(page.locator('#studentTransferRows')).toContainText('Move destination');
 await page.locator('#studentTransferSearch').fill('does-not-exist');
 await expect(page.locator('#studentTransferRows')).toContainText('No matching transfers');
 const context=await browser.newContext();const other=await context.newPage();
 try{
  await signInDisposableTeacher(other,'-move-stranger');
  const rejected=await other.request.post(`/api/roster/${target.id}/student/MOVE-1/move`,{data:{targetRosterId:source.id}});
  expect(rejected.status()).toBe(400);
  const unchanged=await(await page.request.get('/api/roster/'+target.id)).json();
  expect(unchanged.students.map(s=>s.id)).toContain('MOVE-1');
 }finally{await context.close();}
});

test('a teacher adds a learner to a class and duplicate sign-in IDs keep the original details', async ({page, browser}) => {
  await signInDisposableTeacher(page, '-new-student');
  const created = await page.request.post('/api/roster', { data: { name: 'Class Cedar',
    rows: [{ ID: 'KEEP', Name: 'Original learner' }], idCol: 'ID', nameCol: 'Name' } });
  const { id } = await created.json();
  await page.locator('#rostersBtn').click();
  const row = page.locator('.roster-row').filter({hasText: 'Class Cedar'});
  await row.getByRole('button', { name: 'Add student' }).click();
  const form = page.getByRole('dialog', { name: 'Add a student to Class Cedar' });
  await form.getByLabel('Student name').fill('Ngọc An');
  await form.getByLabel('Student sign-in ID').fill(' keep ');
  await form.getByRole('button', { name: 'Add student' }).click();
  await expect(form.getByRole('alert')).toContainText('already in this class');
  await form.getByLabel('Student sign-in ID').fill(' s-02 ');
  await form.getByText('Additional details').click();
  await form.getByLabel('School student ID').fill('002');
  await form.getByLabel('Gender').selectOption('female');
  await form.getByRole('button', { name: 'Add student' }).click();
  await expect(form).toHaveCount(0);
  await expect(row).toContainText('2 students');
  await row.getByRole('button', { name: 'Student access' }).click();
  await expect(row).toContainText('Ngọc An');
  const other = await browser.newContext();
  try {
    const outsider = await other.newPage();
    await signInDisposableTeacher(outsider, '-other-roster');
    expect((await outsider.request.post('/api/roster/'+id+'/students', {data:{id:'X',name:'Wrong class'}})).status()).toBe(404);
  } finally { await other.close(); }
  const saved = await (await page.request.get('/api/roster/'+id)).json();
  expect(saved.students).toHaveLength(2);
  expect(saved.students[0]).toMatchObject({ id:'KEEP', name:'Original learner' });
  expect(saved.students[1]).toMatchObject({ id:'S-02', name:'Ngọc An', schoolStudentId:'002', gender:'female' });
});
