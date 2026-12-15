/* Sequential slide imports keep each source, plan and retry independent. */
(() => {
  'use strict';
  const MAX_BYTES = 150 * 1024 * 1024;
  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
  const interrupted = error => error.retryable || [408, 500, 502, 503, 504].includes(error.status);
  class SlideUploadBatch {
    constructor({fileInput, panel, onOpen, onStateChange}) {
      Object.assign(this, {fileInput,panel,onOpen,onStateChange});
      this.rows=[];this.busy=false;this.stopRequested=false;
      fileInput.addEventListener('change',()=>{
        if(this.busy)return;
        this.started=false;this.withPlan=false;
        this.rows=Array.from(fileInput.files).map(file=>({file,key:crypto.randomUUID(),topic:file.name.replace(/\.pptx$/i,'').replace(/[_]+/g,' ').slice(0,80),objectives:'',status:'Ready',planSaved:false}));
        this.render();
      });
      window.addEventListener('beforeunload',event=>{if(this.busy){event.preventDefault();event.returnValue='';}});
    }
    get hasProgress(){return this.rows.some(row=>row.imported||row.workspaceId);}
    get allSlidesSaved(){return this.rows.length>0&&this.rows.every(row=>row.workspaceId);}
    completed(row){return this.withPlan ? row.planSaved : !!row.workspaceId;}
    render(){
      const panel=this.panel;panel.replaceChildren();panel.hidden=this.rows.length<2&&!this.hasProgress&&!this.started;
      if(panel.hidden){this.onStateChange();return;}
      const hint=document.createElement('p');hint.className='hint';hint.textContent='One saved lesson or connected sequence per PowerPoint, in the order below. Plans use the normal credits per lesson. Keep this tab open while processing. Completed lessons stay in My lessons.';panel.append(hint);
      this.summary=document.createElement('p');this.summary.setAttribute('role','status');panel.append(this.summary);
      const list=document.createElement('ol');list.style.cssText='padding-left:24px;display:grid;gap:14px';panel.append(list);
      this.rows.forEach(row=>{
        const li=document.createElement('li');li.style.cssText='min-width:0;overflow-wrap:anywhere;padding:12px;border:1px solid #cbded5;border-radius:12px';
        const filename=document.createElement('strong');filename.textContent=`${row.file.name} (${row.file.size<1024*1024?`${Math.ceil(row.file.size/1024)} KB`:`${(row.file.size/1024/1024).toFixed(1)} MB`})`;li.append(filename);
        const label=document.createElement('label');label.textContent='Lesson topic';
        row.topicInput=document.createElement('input');row.topicInput.value=row.topic;row.topicInput.maxLength=80;row.topicInput.oninput=()=>{row.topic=row.topicInput.value;};label.append(row.topicInput);li.append(label);
        const details=document.createElement('details'),summary=document.createElement('summary');summary.textContent='Learning objectives for this file (optional)';details.append(summary);
        row.objectivesInput=document.createElement('textarea');row.objectivesInput.rows=2;row.objectivesInput.maxLength=12000;row.objectivesInput.setAttribute('aria-label',`Learning objectives for ${row.file.name}`);row.objectivesInput.placeholder='Uses objectives from this file, or the shared objectives below.';row.objectivesInput.value=row.objectives;row.objectivesInput.oninput=()=>{row.objectives=row.objectivesInput.value;};details.append(row.objectivesInput);li.append(details);
        row.statusEl=document.createElement('p');row.statusEl.setAttribute('role','status');li.append(row.statusEl);
        row.renderedIssues=null;row.checkDetails=document.createElement('details');
        const checkTitle=document.createElement('summary');checkTitle.textContent='View lesson checks';
        row.checkList=document.createElement('ul');row.checkDetails.append(checkTitle,row.checkList);li.append(row.checkDetails);
        row.openButton=document.createElement('button');row.openButton.type='button';row.openButton.className='btn ghost';row.openButton.textContent='Open saved lesson';row.openButton.onclick=()=>this.onOpen(row.workspaceId);li.append(row.openButton);list.append(li);
      });
      this.stopButton=document.createElement('button');this.stopButton.type='button';this.stopButton.className='btn ghost';this.stopButton.textContent='Stop after this file';this.stopButton.onclick=()=>{this.stopRequested=true;this.stopButton.disabled=true;this.summary.textContent='Finishing and saving the current file, then stopping.';};panel.append(this.stopButton);
      this.refresh();
    }
    refresh(){
      if(!this.summary)return;
      const complete=this.rows.filter(row=>this.completed(row)).length;
      this.summary.textContent=`${complete} of ${this.rows.length} lessons completed${this.busy?' · Processing one file at a time…':complete===this.rows.length?'. Open a lesson below or find it in My lessons.':this.started?'. Select Upload again to retry unfinished files.':'. Review the topics, then choose Upload below.'}`;
      for(const row of this.rows){
        row.statusEl.textContent=row.status;row.statusEl.style.color=row.error?'#b42318':'';
        row.checkDetails.hidden=!row.issues?.length;
        if (row.renderedIssues !== row.issues) {
          row.checkList.replaceChildren(...(row.issues || []).map(issue => {
            const li = document.createElement('li'); li.textContent = issue; return li;
          }));
          row.renderedIssues = row.issues;
        }
        row.topicInput.disabled=this.busy||!!row.plan||!!row.workspaceId;row.objectivesInput.disabled=this.busy||!!row.plan;
        row.openButton.style.display=row.workspaceId?'':'none';row.openButton.disabled=this.busy;
      }
      this.stopButton.style.display=this.busy?'':'none';this.stopButton.disabled=this.stopRequested;
      this.onStateChange();
    }
    async json(url,options, timeoutMs = url==='/api/lesson-plan'?300000:120000){
      const controller=new AbortController();
      const timeout=setTimeout(()=>controller.abort(),timeoutMs);
      try {
        const response=await fetch(url,{...options,signal:controller.signal});
        const data=await response.json().catch(error=>{if(controller.signal.aborted)throw error;return null;});
        if(!data)throw Object.assign(new Error(response.status===504||response.status===502?'The server did not return the result in time. Please retry; completed lessons are kept.':'The server returned an unreadable response. Please retry; saved lessons are kept.'), {status:response.status});
        if(!response.ok){const error=new Error(data.error||`Request failed (${response.status}). Please retry this file.`);error.status=response.status;error.code=data.code;throw error;}
        return data;
      } catch(error) {
        if(controller.signal.aborted)throw Object.assign(new Error('This step took too long and was stopped. Select Upload again to retry this file. Completed lessons are kept.'), {retryable:true});
        if(error instanceof TypeError)throw Object.assign(new Error('The connection was interrupted. Keep this page open and retry. Completed lessons are kept.'), {retryable:true});
        throw error;
      } finally {clearTimeout(timeout);}
    }

    // Keep the request key across uncertain responses. Polling or retrying a
    // received request must reuse the same saved deck or paid plan.
    async runJob(row, slot, settings, statusPath, start, progressText, isResult) {
      const signature = JSON.stringify(settings);
      const reconnect = row[slot]?.signature === signature;
      if (!reconnect) row[slot] = {signature, key:crypto.randomUUID()};
      const key = row[slot].key;
      const status = async () => {
        for (let attempt = 0; ; attempt++) {
          try {
            return await this.json(statusPath + encodeURIComponent(key), {cache:'no-store'}, 12000);
          } catch (error) {
            if (error.status === 404) return null;
            if (attempt >= 2 || !interrupted(error)) throw error;
            row.status = 'Connection interrupted · checking this file again…';
            this.refresh();
            await sleep(750 * (attempt + 1));
          }
        }
      };

      let job = reconnect ? await status() : null;
      for (let attempt = 0; !job && attempt < 3; attempt++) {
        try {
          job = await start(key);
        } catch (error) {
          if (!interrupted(error)) throw error;
          // The request may have been accepted even if its response was lost.
          // Check the same request key before sending the file or paid plan again.
          row.status = 'Connection interrupted · checking the server…';
          this.refresh();
          await sleep(750 * (attempt + 1));
          job = await status();
          if (!job && attempt < 2) {
            row.status = `Retrying connection · attempt ${attempt + 2} of 3…`;
            this.refresh();
          }
          if (!job && attempt === 2) throw error;
        }
      }
      if (isResult(job)) return job; // Older servers can return a synchronous result.
      const deadline = Date.now() + 600000;
      while (job?.status === 'running') {
        if (Date.now() >= deadline) throw new Error('The server is still working. Select Upload again to reconnect to this file.');
        row.status = progressText;
        this.refresh();
        await sleep(job.pollAfterMs || 1000);
        job = await status();
      }
      if (job?.status === 'failed') {
        delete row[slot];
        throw Object.assign(new Error(job.result?.error || 'This step failed. Retry this file.'), {status:job.httpStatus, issues:job.result?.issues});
      }
      if (job?.status === 'completed' && isResult(job.result)) return job.result;
      throw new Error('Could not retrieve this result. Select Upload again to reconnect.');
    }

    importFile(row, context) {
      const fields = {
        subject:context.subject, topic:context.topic, grade:context.grade,
        durationMinutes:context.lessonSettings.durationMinutes,
        objectives:row.objectives.trim()||context.objectives||''
      };
      const upload = key => {
        const form = new FormData();
        form.append('file', row.file);
        form.append('importRequestId', key);
        for (const [name, value] of Object.entries(fields)) form.append(name, value);
        return this.json('/api/import/slides', {method:'POST',body:form}, 300000);
      };
      return this.runJob(row, 'importRequest', fields, '/api/slide-import-jobs/', upload,
        'PowerPoint received · reading slides…', value => Boolean(value?.deckId));
    }

    writePlan(row, context) {
      const fields = {...context,...(context.sequenceEnabled ? {sequenceLessonNumber:1} : {})};
      return this.runJob(row, 'planRequest', fields, '/api/lesson-plan-jobs/',
        key => this.post('/api/lesson-plan', {...fields, background:true, generationRequestId:key}),
        'Writing this lesson plan…', value => Array.isArray(value?.sections) && value.sections.length > 0);
    }

    post(url,body,method='POST'){return this.json(url,{method,headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});}
    async run(withPlan,settings){
      if(this.busy)return;
      this.started=true;this.withPlan=withPlan;this.render();
      if(!Number.isFinite(settings.lessonSettings.durationMinutes)||settings.lessonSettings.durationMinutes<5||settings.lessonSettings.durationMinutes>180){this.summary.textContent='Choose a lesson duration between 5 and 180 minutes.';return;}
      if(withPlan&&settings.sequenceLessonCount!=null&&(!Number.isInteger(settings.sequenceLessonCount)||settings.sequenceLessonCount<1||settings.sequenceLessonCount>10)){this.summary.textContent='Choose between 1 and 10 lessons from each PowerPoint.';return;}
      this.busy=true;this.stopRequested=false;this.fileInput.disabled=true;this.refresh();
      try{
        for(const row of this.rows){
          if(this.stopRequested)break;
          if(this.completed(row))continue;
          row.error=false;row.issues=null;row.status='Checking file…';
          try{
            if(!/\.pptx$/i.test(row.file.name))throw Error('Choose a PowerPoint (.pptx) file.');
            if(row.file.size>MAX_BYTES)throw Error('This PowerPoint exceeds 150 MB. Choose a smaller file.');
            if(!row.topic.trim())throw Error('Enter a lesson topic for this file.');
            if(!row.plan)row.settings=structuredClone(settings);
            const context={...row.settings,topic:row.topic.trim(),tone:'clear and engaging',lessonPurpose:'lesson',startMode:'haveSlides',deckImported:true,workspaceView:'slides'};
            if(!row.imported){
              row.status='Uploading and reading slides…';this.refresh();
              row.imported=await this.importFile(row,context);
            }
            const source=row.imported;
            Object.assign(context,{objectives:row.objectives.trim()||row.settings.objectives||source.objectives||'',successCriteria:source.successCriteria||[],sourceMaterialText:source.sourceText||'',lessonPlanText:source.sourceText||'',slideCount:source.slideCount,slideImportKey:row.key});
            const payload={requestKey:row.key,title:`${context.subject} - ${context.topic}`,subject:context.subject,topic:context.topic,grade:context.grade,context,stage:'slides',deckRefs:[{deckId:source.deckId}],activeDeckId:source.deckId};
            // Save the source before generation; failed plans can be retried or
            // opened from My lessons without uploading the deck again.
            if(!row.workspaceId){
              row.status='Saving uploaded lesson…';this.refresh();
              const {workspace}=await this.post('/api/lesson-workspaces',payload);
              if(!workspace?.id || !workspace.deckCount) throw Error('Could not confirm that the slides were saved. Retry this file.');
              row.workspaceId=workspace.id;
            }
            if(withPlan){
              if(!context.objectives.trim())throw Error('Slides saved. Add this file’s learning objectives above, then retry.');
              if(!row.plan){
                row.status='Writing this lesson plan…';this.refresh();
                row.plan=await this.writePlan(row,context);
              }
              if(!Array.isArray(row.plan.sections)||!row.plan.sections.length){row.plan=null;throw Error('No lesson plan content was returned. Please retry this file.');}
              context.workspaceView='plan';context.planTemplateId=row.plan.templateId||null;context.successCriteria=row.plan.successCriteria||context.successCriteria;context.addedSuccessCriteria=row.plan.addedSuccessCriteria||[];
              payload.plan=row.plan;payload.stage='plan';
              if(context.sequenceEnabled){payload.sequencePlans=[row.plan];payload.activeSequencePlanIndex=0;}
              row.status='Saving finished lesson…';this.refresh();
              await this.post(`/api/lesson-workspaces/${encodeURIComponent(row.workspaceId)}`,payload,'PATCH');
              row.planSaved=true;
            }
            row.status=withPlan?(context.sequenceEnabled?`Lesson 1 of ${context.sequenceLessonCount} saved. Open the lesson to review it and generate the next period.`:'Lesson plan saved in My lessons.'):'Slides saved in My lessons.';
          }catch(error){
            if(error.code==='imported_deck_missing'&&!row.workspaceId){
              delete row.imported;
              delete row.importRequest;
            }
            row.error=true;row.issues=Array.isArray(error.issues)?error.issues:null;row.status=`${row.status.replace(/…$/, '')} failed: ${error.message}`;if([401,402,429].includes(error.status))this.stopRequested=true;
          }
          this.refresh();
        }
      }finally{this.busy=false;this.fileInput.disabled=false;this.refresh();}
    }
  }
  window.SlideUploadBatch=SlideUploadBatch;
})();
