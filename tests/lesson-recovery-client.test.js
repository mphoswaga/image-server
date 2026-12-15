const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const crypto=require('node:crypto');
const html=fs.readFileSync(require.resolve('../public/index.html'),'utf8');
const script=fs.readFileSync(require.resolve('../public/slide-upload-batch.js'),'utf8');

test('detached drafts retain payloads and can never be sent back to the server automatically',async()=>{
  const target={id:'saved-lesson',version:1};
  const entry={payload:{topic:'Unsynced draft'},saveKey:'saved-key'};
  const otherTarget={id:'other-lesson',version:2};
  const otherEntry={payload:{topic:'Other lesson'}};
  const pendingWorkspaceSaves=new Map([[target,entry],[otherTarget,otherEntry]]);
  let retained=0, sent=0;
  const context=vm.createContext({pendingWorkspaceSaves,workspaceSaveChain:Promise.resolve(),
    retainWorkspaceSaves(){retained++},fetch(){sent++;throw Error('Draft unexpectedly sent')},
    setWorkspaceSaveStatus(){},workspaceSaveTarget:target});
  vm.runInContext(html.slice(html.indexOf('    function recoveryDrafts('),html.indexOf('    function downloadRecoveryDrafts(')),context);
  vm.runInContext(html.slice(html.indexOf('    function queueWorkspaceSave('),html.indexOf('    function saveWorkspaceNow(')),context);
  context.detachRecoveryDrafts(target.id);
  assert.equal(entry.detached,true);
  assert.equal(entry.needsReview,true);
  assert.equal(entry.payload.topic,'Unsynced draft');
  assert.equal(otherEntry.detached,undefined);
  assert.equal(retained,1);
  assert.equal(context.recoveryDrafts(target.id).length,1);
  assert.equal(await context.queueWorkspaceSave(target,entry),false);
  assert.equal(sent,0);
});

function batchFixture(){
  const window={};
  vm.runInNewContext(script,{window,crypto,setTimeout:callback=>{callback();return 1;}});
  const batch=Object.create(window.SlideUploadBatch.prototype);
  batch.refresh=()=>{};
  return batch;
}
test('upload job keeps its request key across two lost connections',async()=>{
  const batch=batchFixture();
  const row={}, starts=[], checks=[];
  batch.json=async path=>{checks.push(path);throw Object.assign(Error('Not received'),{status:404});};
  const result=await batch.runJob(row,'importRequest',{topic:'Weather'},'/status/',async key=>{
    starts.push(key);
    if(starts.length<3)throw Object.assign(Error('Connection interrupted'),{retryable:true});
    return {deckId:'deck'};
  },'Reading slides',value=>!!value?.deckId);
  assert.equal(result.deckId,'deck');
  assert.equal(starts.length,3);
  assert.equal(new Set(starts).size,1);
  assert.deepEqual(checks,Array(2).fill('/status/'+starts[0]));
});
test('a lost response finds the original completed job instead of resending the upload',async()=>{
  const batch=batchFixture();
  let starts=0, checks=0;
  batch.json=async()=>{
    checks++;
    if(checks===1)throw Object.assign(Error('Gateway timeout'),{status:504});
    return {status:'completed',result:{deckId:'original'}};
  };
  const result=await batch.runJob({},'importRequest',{topic:'Weather'},'/status/',async()=>{
    starts++;
    throw Object.assign(Error('Connection interrupted'),{retryable:true});
  },'Reading slides',value=>!!value?.deckId);
  assert.equal(result.deckId,'original');
  assert.equal(starts,1);
  assert.equal(checks,2);
});
