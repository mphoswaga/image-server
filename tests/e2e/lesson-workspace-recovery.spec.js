const {randomUUID}=require('node:crypto');
const {test,expect}=require('@playwright/test');
const {signInDisposableTeacher}=require('./helpers');

test('a retried save is idempotent and a stale tab cannot overwrite a newer lesson', async ({page}, info)=>{
  test.skip(info.project.name !== 'windows-100');
  await signInDisposableTeacher(page, '-lesson-revision');
  const snapshot={subject:'ICT',topic:'Original topic',requestKey:randomUUID()};
  const first=await page.request.post('/api/lesson-workspaces',{data:snapshot});
  expect(first.ok()).toBeTruthy();
  const {workspace}=await first.json();
  const retry=await page.request.post('/api/lesson-workspaces',{data:snapshot});
  expect((await retry.json()).workspace.id).toBe(workspace.id);
  const url='/api/lesson-workspaces/'+workspace.id;
  const edit={topic:'Updated topic',expectedVersion:workspace.version,saveKey:randomUUID()};
  const response=await page.request.patch(url,{data:edit});
  expect(response.ok()).toBeTruthy();
  const saved=(await response.json()).workspace;
  expect(saved.topic).toBe('Updated topic');
  const second=await page.request.patch(url,{data:edit});
  expect((await second.json()).workspace.version).toBe(saved.version);
  const stale=await page.request.patch(url,{data:{...edit,topic:'Stale topic',saveKey:randomUUID()}});
  expect(stale.status()).toBe(409);
  const reopened=await page.request.get(url+'/resume');
  expect((await reopened.json()).workspace.topic).toBe('Updated topic');
});

test('switching lessons while a save is queued keeps the payload on its original lesson', async ({page}, info)=>{
  test.skip(info.project.name !== 'windows-100');
  await signInDisposableTeacher(page, '-lesson-switch');
  const create = async topic => {
    const response=await page.request.post('/api/lesson-workspaces',{data:{subject:'ICT',topic}});
    expect(response.ok()).toBeTruthy();
    return (await response.json()).workspace;
  };
  const first=await create('First lesson');
  const second=await create('Second lesson');
  const current = await page.evaluate(async ({first,second})=>{
    ctx={subject:'ICT',topic:'Updated first lesson'};
    currentWorkspaceId=first.id;
    workspaceSaveTarget={id:first.id,version:first.version,requestKey:null};
    const pending=saveWorkspaceNow();
    currentWorkspaceId=second.id;
    workspaceSaveTarget={id:second.id,version:second.version,requestKey:null};
    ctx={subject:'ICT',topic:'Second lesson'};
    if (!await pending) throw Error('Saving the first lesson failed.');
    return currentWorkspaceId;
  },{first,second});
  expect(current).toBe(second.id);
  for (const [id,topic] of [[first.id,'Updated first lesson'],[second.id,'Second lesson']]) {
    const response=await page.request.get('/api/lesson-workspaces/'+id+'/resume');
    expect((await response.json()).workspace.topic).toBe(topic);
  }
});

test('reopening a conflicted lesson retains the unsynced draft without overwriting the saved version', async ({page}, info)=>{
  test.skip(info.project.name !== 'windows-100');
  await signInDisposableTeacher(page, '-lesson-conflict-recovery');
  const created=await page.request.post('/api/lesson-workspaces',{data:{
    subject:'ICT',topic:'Saved topic',grade:'Grade 2',
    context:{subject:'ICT',topic:'Saved topic',grade:'Grade 2',workspaceView:'plan'},
    plan:{sections:[{heading:'Starter',content:'Saved starter'}]}
  }});
  expect(created.ok()).toBeTruthy();
  const {workspace}=await created.json();
  const updated=await page.request.patch('/api/lesson-workspaces/'+workspace.id,{data:{topic:'Server version',context:{...workspace.context,topic:'Server version'},expectedVersion:workspace.version,saveKey:randomUUID()}});
  expect(updated.ok()).toBeTruthy();
  await page.evaluate(({workspace,saveKey})=>{
    const target={id:workspace.id,version:workspace.version,requestKey:null};
    pendingWorkspaceSaves.set(target,{payload:{subject:'ICT',topic:'Unsynced topic',plan:{sections:[{heading:'Starter',content:'Unsynced starter'}]}},saveKey});
    retainWorkspaceSaves();
  },{workspace,saveKey:randomUUID()});
  await page.locator('#lessonsBtn').click();
  await page.locator('[data-workspace-resume="'+workspace.id+'"]').click();
  await expect(page.locator('#planStage')).toBeVisible();
  await expect(page.locator('#planSections')).toContainText('Saved starter');
  await expect(page.locator('#workspaceSaveText')).toContainText('Earlier unsynced edits are retained');
  const downloadPromise=page.waitForEvent('download');
  await page.locator('#workspaceRecoveryDownload').click();
  const download=await downloadPromise;
  const exported=JSON.parse(require('node:fs').readFileSync(await download.path(),'utf8'));
  expect(exported[0].unsyncedEdits.plan.sections[0].content).toBe('Unsynced starter');
  const state=await page.evaluate(id=>({
    detached:recoveryDrafts(id)[0][1].detached,
    stored:JSON.parse(sessionStorage.getItem(workspaceRecoveryKey)).some(([target,entry])=>target.id===id&&entry.detached&&entry.payload.topic==='Unsynced topic'),
    separate:workspaceSaveTarget!==recoveryDrafts(id)[0][0]
  }),workspace.id);
  expect(state).toEqual({detached:true,stored:true,separate:true});
  const reopened=await page.request.get('/api/lesson-workspaces/'+workspace.id+'/resume');
  expect((await reopened.json()).workspace.topic).toBe('Server version');
});
