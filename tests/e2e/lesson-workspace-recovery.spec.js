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
