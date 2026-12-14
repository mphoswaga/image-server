const {test,expect}=require('@playwright/test');
const {signInDisposableTeacher,expectNoPageOverflow}=require('./helpers');
test('Marks sheet supports search, weighting, class switching and export options',async({page},info)=>{
 if(info.project.name==='windows-100')await page.setViewportSize({width:1600,height:1000});
 await signInDisposableTeacher(page,'marks-render');
 await page.evaluate(()=>{
  const assessments=[{id:'project',title:'ICT Project Assessment: Presenting Information on Screen',kind:'assignment',type:'Project',average:.89,weight:1},{id:'output',title:'Exploring Output Devices',kind:'game',average:.23,weight:0,excluded:true},{id:'moon',title:'Output · MoonQuest',kind:'game',average:.61,weight:0,excluded:true},{id:'files',title:'File size · Save the Moon Festival',kind:'game',average:.77,weight:0,excluded:true},{id:'test',title:'Grade 3 ICT Test: Input, Process, Output',kind:'assignment',type:'Test',average:.77,weight:1},{id:'quiz',title:'Understanding Data and Information',kind:'assignment',type:'Quiz',average:null,weight:1}];
  const names=['Amina Nguyen','Bao Tran','Chi Le','Daniel Pham','Emma Vo','Gia Nguyen','Hana Tran','Isaac Le','Jade Pham','Kai Vo','Linh Nguyen','Minh Tran','Nora Le','Oliver Pham','Phuc Vo','Quinn Nguyen','Ruby Tran','Sam Le','Thao Pham','Uyen Vo','Vy Nguyen','Will Tran','Xuan Le','Yen Pham','Zara Vo'];
  window.mockMarks={rosterId:'class3',classAverage:.83,assessments,students:names.map((name,i)=>({id:'s'+i,name})),rows:names.map((name,i)=>({name,done:5,average:(80+i%12)/100,cells:{project:{mark:40+i%9,max:50,pct:(40+i%9)/50},output:i%4?{mark:i%6,max:14,pct:(i%6)/14}:null,moon:{mark:3+i%4,max:6,pct:(3+i%4)/6},files:{mark:4+i%4,max:7,pct:(4+i%4)/7},test:{mark:35+i%12,max:50,pct:(35+i%12)/50}}}))};
  hideAllPanels();document.querySelector('#marksPanel').style.display='block';setActiveNav('marksBtn');
  gbClasses=['Grade 2B1','Grade 2B2','Grade 2B3','Grade 2B4','Grade 2B5','Grade 2B6','Grade 2B7','Grade 3B1','Grade 3B2','Grade 3B3','Grade 3B4','Grade 3B5','Grade 3B6','Grade 3B7'].map((name,i)=>({rosterId:name==='Grade 3B7'?'class3':'sample-class-'+i,name,assignments:3,games:3}));gbSelected='class3';renderClassBar();renderGradebook(mockMarks);
 });
 await expect(page.locator('.gb')).toBeVisible();await expectNoPageOverflow(page);
 const taskPicker = page.getByRole('combobox',{name:'View task'});
 await taskPicker.selectOption({label:'ICT Project Assessment: Presenting Information on Screen'});
 await expect(page.getByRole('columnheader',{name:/Exploring Output Devices/})).toHaveCount(0);
 await expect(page.locator('.gb tbody tr').first().locator('td:visible')).toHaveCount(3);
 await expect(page.locator('.gb tfoot td:visible')).toHaveCount(3);
 await taskPicker.selectOption({label:'Assessments only'});
 await expect(page.locator('.gb tbody tr').first().locator('td:visible')).toHaveCount(5);
 await expect(page.locator('#marksViewNote')).toBeVisible();
 await taskPicker.selectOption({label:'Games only'});
 await expect(page.locator('.gb tfoot td:visible')).toHaveCount(5);
 await taskPicker.selectOption({label:'All tasks'});
 await expect(page.locator('#marksViewNote')).toBeHidden();
 await expect(page.getByRole('columnheader',{name:/Exploring Output Devices/})).toBeVisible();
 await page.route('**/api/assignment/project/results',route=>route.fulfill({json:{
  title:'ICT Project Assessment: Presenting Information on Screen',teacherMarked:true,
  questions:[{id:'code',kind:'codequest',question:'Collect the treasure',marks:5}],
  submissions:[{name:'Amina Nguyen',studentId:'s0',totalMarks:5,maxMarks:5,
   answers:{code:[{op:'repeat',count:2,body:[{op:'move'}]},{op:'collect'}]},
   grades:{code:{source:'auto',marksAwarded:5,criteria:[{label:'Collected the treasure',awarded:5,max:5}]}}}]
 }}));
 await page.getByRole('button',{name:'ICT Project Assessment: Presenting Information on Screen',exact:true}).click();
 const review=page.getByRole('dialog');
 await expect(review).toContainText('Amina Nguyen');
 await expect(review).toContainText('Repeat 2 × (Move) → Collect');
 await expect(review).toContainText('Collected the treasure: 5/5');
 await review.getByRole('button',{name:'Close',exact:true}).click();
 await expect(review).toBeHidden();
 await expect(page.getByRole('columnheader',{name:/Exploring Output Devices/}).getByRole('button')).toHaveCount(0);
 await expect(page.locator('.marks-overview')).not.toHaveAttribute('open','');
 await expect(page.locator('.gb-weight-input').first()).toBeHidden();
 await page.getByRole('searchbox',{name:'Find a student'}).fill('Hana');
 await expect(page.locator('[data-marks-student]:visible')).toHaveCount(1);
 await expect(page.locator('[data-marks-student]:visible')).toContainText('0/14');
 await page.getByRole('searchbox',{name:'Find a student'}).fill('Not a learner');
 await expect(page.locator('#marksSearchEmpty')).toBeVisible();
 await page.getByRole('searchbox',{name:'Find a student'}).fill('');
 await expect(page.locator('[data-marks-student]:visible')).toHaveCount(25);
 await page.screenshot({path:'/tmp/marks-preview-'+info.project.name+'.png',fullPage:true});
 const sheet=page.locator('.gb-scroll');
 await sheet.evaluate(el=>{el.scrollLeft=el.scrollWidth;el.scrollTop=200;});
 const bounds=await sheet.boundingBox(),name=await sheet.locator('thead th.sticky').boundingBox(),average=await sheet.locator('thead th').last().boundingBox();
 expect(name.x).toBeGreaterThanOrEqual(bounds.x);
 expect(name.x).toBeLessThanOrEqual(bounds.x+2);
 expect(average.x+average.width).toBeLessThanOrEqual(bounds.x+bounds.width+1);
 await sheet.evaluate(el=>{el.scrollLeft=0;el.scrollTop=0;});
 await page.locator('.marks-average-settings>summary').click();
 await expect(page.locator('.gb-weight-input').first()).toBeVisible();
 await page.route('**/api/gradebook/class3/weights',async route=>{const data=route.request().postDataJSON();expect(data.weights.project).toBe(.5);await route.fulfill({json:{ok:true}});});
 await page.route('**/api/gradebook/class3',async route=>{const data=await page.evaluate(()=>mockMarks);data.assessments[0].weight=.5;await route.fulfill({json:data});});
 await page.locator('.gb-weight-input').first().fill('0.5');
 await page.locator('.gb-weight-input').first().press('Tab');
 await expect(page.locator('.gb-weight-input').first()).toHaveValue('0.5');
 await page.locator('.marks-overview>summary').click();
 await expect(page.getByRole('heading',{name:'Assessment overview',exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Download assignment marks',exact:true}).click();
 await expect(page.locator('#schoolTemplateSource')).toBeVisible();
 await page.locator('#schoolTemplateSource').selectOption('project');
 await page.route('**/api/gradebook/sample-class-0',route=>route.fulfill({json:{rosterId:'sample-class-0',classAverage:null,assessments:[],rows:[],students:[]}}));
 await page.locator('#marksClassSelect').selectOption('sample-class-0');
 await expect(page.locator('#marksBody')).toContainText('No recorded assessments');
 await expect(page.locator('#marksClassBar a[href$="/export"]')).toHaveAttribute('href','/api/gradebook/sample-class-0/export');
});

test('TeacherScope task selection keeps confirmed and hidden tasks when saving a filtered list', async ({page}) => {
  await signInDisposableTeacher(page, 'tracker-task-selection');
  const tasks = Array.from({length:31}, (_, index) => ({
    id:'q' + index, question:index < 2 ? 'Debug route ' + index : 'Plan route ' + index, marks:1
  }));
  let questionIds = ['q0', 'q1', 'q2'];
  await page.route('**/api/assignment/project/teacherscope-tasks', async route => {
    if (route.request().method() === 'PATCH') questionIds = route.request().postDataJSON().questionIds;
    await route.fulfill({json:{tasks, questionIds, syncedQuestionIds:['q0']}});
  });
  await page.evaluate(() => {
    hideAllPanels();
    document.querySelector('#marksPanel').style.display = 'block';
    renderGradebook({rosterId:'test', assessments:[{id:'project', title:'Computing', type:'assessment', kind:'assignment'}], rows:[], students:[]});
  });
  const open = page.getByRole('button', {name:'Choose TeacherScope tasks for Computing'});
  await open.click();
  const dialog = page.getByRole('dialog', {name:'Choose TeacherScope tasks'});
  const search = dialog.getByRole('searchbox');
  const save = dialog.getByRole('button', {name:'Save task selection'});
  await expect(save).toBeInViewport();
  await search.fill('Debug');
  await expect(dialog.locator('label:visible')).toHaveCount(2);
  await expect(dialog.getByRole('checkbox').first()).toBeDisabled();
  await dialog.getByRole('button', {name:'Clear visible'}).click();
  await expect(dialog.getByText('1 selected for the tracker · 1 already in TeacherScope')).toBeVisible();
  await save.click();
  await expect(dialog).toBeHidden();
  expect(questionIds).toEqual(['q0', 'q2']);
  await open.click();
  await search.fill('Debug');
  await dialog.getByRole('button', {name:'Select visible'}).click();
  await search.fill('no such task');
  await expect(dialog.getByText('No matching tasks.')).toBeVisible();
  await save.click();
  await expect(dialog).toBeHidden();
  expect(questionIds).toEqual(['q0', 'q1', 'q2']);
});

test('Teaching desk shows latest active lesson, pending tasks and library shortcut',async({page})=>{
 await page.route('**/api/lesson-workspaces',r=>r.fulfill({json:{lessons:[
   {id:'1',topic:'Old lesson',updatedAt:'2026-09-01'},{id:'2',topic:'File sizes',updatedAt:'2026-09-02'},
   {id:'3',topic:'Removed lesson',updatedAt:'2026-09-03',archived:true}
 ]}}));
 await page.route('**/api/assignments',r=>r.fulfill({json:{assignments:[{teacherMarked:true},{schoolSystemCaptured:true},{}]}}));
 await signInDisposableTeacher(page,'desk');
 await expect(page.locator('#recentLesson')).toHaveText('File sizes');
 await expect(page.locator('#todayCount')).toContainText('1 pending');
 await expectNoPageOverflow(page);
 await page.locator('#todayLibrary').click();
 await expect(page.locator('#lessonsPanel')).toBeVisible();
 await expect(page.locator('#recentLesson')).toBeHidden();
});
