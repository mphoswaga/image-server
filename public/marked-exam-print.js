(function(root){
 'use strict';
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 function stationPaper(q,answer,grade){
  const a=q.activity;
  if(!a?.kind?.startsWith('data-') || !Array.isArray(a.inputs) || !a.table?.[0])return '';
  const topic=(typeof module==='object' && module.exports ? require('./data-station-topic') : root.dataStationTopic)(a);
  const art={register:'badge.webp',repair:'badge.webp',types:'tickets.webp',stock:'kits.webp',storage:'folder.webp',order:'folder.webp',paper:'library-card-drawer.webp',tally:'fair-ballot-booths.webp',decision:'fair-ballot-booths.webp'};
  const image=(file,alt)=>`<img class="task-art" src="/assets/data-lab/${file}" alt="${esc(alt)}">`;
  const sources=(a.source||[]).map(source=>`<li>${esc(source)}</li>`).join('');
  const grid=a.table.map((row,i)=>'<tr>'+row.map(cell=>{
    const tag=i?'td':'th';
    let graphic='';
    if(topic==='files' && i && typeof cell==='string'){
      if(/\.png$/i.test(cell))graphic=image('art-poster.png',cell);
      if(/\.mp4$/i.test(cell))graphic=image('fair-preview.jpg',cell+' preview');
    }
    return '<'+tag+'>'+graphic+esc(cell)+'</'+tag+'>';
  }).join('')+'</tr>').join('');
  const answers=a.inputs.map((input,index)=>{
    const mark=grade.criteria?.[index]?.awarded;
    const value=answer?.[index];
    return `<tr><th>${esc(input.label)}${input.options?.length?`<small>Choices: ${input.options.map(esc).join(' · ')}</small>`:''}</th><td>${value==null||value===''?'No response':esc(value)}</td><td>${Number.isFinite(mark)?mark:'—'} / ${esc(input.marks)}</td></tr>`;
  }).join('');
  return `${q.sectionInstructions?`<p>${esc(q.sectionInstructions)}</p>`:''}${art[topic]?image(art[topic],q.sectionTitle||'Station illustration'):''}${sources?`<ul>${sources}</ul>`:''}<table>${grid}</table><h3>Submitted work</h3><table><thead><tr><th>Field or instruction</th><th>Student answer</th><th>Marks</th></tr></thead><tbody>${answers}</tbody></table>`;
 }
 const isCodeQuest=q=>q.kind==='codequest' && q.activity?.mission;
 function codeQuestPaper(q,answer,grade){
  const labels={move:'Move forward',left:'Turn left',right:'Turn right',collect:'Collect'};
  const describe=program=>Array.isArray(program)&&program.length ? program.map(block=>block.op==='repeat'
    ? 'Repeat '+block.count+' × ('+describe(block.body)+')' : labels[block.op]||block.op).join(' → ') : 'No blocks';
  const criteria=Array.isArray(grade.criteria)?grade.criteria:[];
  return `<figure><figcaption>Starting island in CodeQuest</figcaption><div data-codequest-board></div></figure>
    ${q.activity.starter?.length?`<h3>Starting program</h3><div class="answer">${esc(describe(q.activity.starter))}</div>`:''}
    <h3>Submitted program</h3><div class="answer">${esc(describe(answer))}</div>
    ${criteria.length?`<h3>Mark breakdown</h3><ul>${criteria.map(item=>`<li>${esc(item.label)} · ${esc(item.awarded)} / ${esc(item.max)}</li>`).join('')}</ul>`:''}`;
 }
 async function renderCodeQuestBoards(popup,questions){
  const boards=[...popup.document.querySelectorAll('[data-codequest-board]')];
  if(!boards.length)return;
  const frame=document.createElement('iframe');
  frame.hidden=true;
  try{
   await new Promise((resolve,reject)=>{
    frame.onload=resolve;
    frame.onerror=reject;
    frame.src='/codequest.html?assessment';
    document.body.append(frame);
   });
   const game=frame.contentDocument;
   const stylesheet=game.querySelector('link[href*="codequest.css"]');
   const loadBoards=boards.map((host,index)=>{
    const activity=questions[index].activity;
    frame.contentWindow.mountAssessmentStage({
     ...activity,checkpoint:activity.rubric?.checkpoint?.cell,secondCheckpoint:activity.rubric?.secondCheckpoint?.cell
    },activity.starter,()=>{},()=>{});
    const shadow=host.attachShadow({mode:'open'});
    const wrapper=popup.document.createElement('div');
    wrapper.className='assessment-workspace';
    wrapper.append(game.getElementById('island').cloneNode(true));
    const css=popup.document.createElement('link');
    css.rel='stylesheet';
    css.href=stylesheet.href;
    const sizing=popup.document.createElement('style');
    sizing.textContent='.assessment-workspace #island {width: min(85mm, 100%); height: auto; aspect-ratio: 1; margin: 0; animation: none;}';
    return new Promise((resolve,reject)=>{
     css.onload=resolve;
     css.onerror=()=>reject(Error('The CodeQuest artwork could not be loaded.'));
     shadow.append(css,sizing,wrapper);
    });
   });
   await Promise.all(loadBoards);
  }finally{
   frame.remove();
  }
 }
 function html(d,id){
  const s=(d.submissions||[]).find(s=>String(s.studentId)===String(id));
  if(!s||s.draftOnly)throw Error('This student must submit before printing a marked exam.');
  let earned=0,max=0,pending=0;
  const overview=[];
  const rows=(d.questions||[]).map((q,i)=>{
   const g=s.grades?.[q.id]||{},answer=s.answers?.[q.id];
   const marked=typeof g.marksAwarded==='number'&&Number.isFinite(g.marksAwarded)&&!['teacher-required'].includes(g.source);
   const confirmed=marked&&['auto','teacher','ai-confirmed'].includes(g.source);
   max+=Number(q.marks)||0;if(marked)earned+=g.marksAwarded;if(!confirmed)pending++;
   const text=q.kind==='practical'?'Teacher observation':q.kind==='mcq'?(q.options?.[answer]??'No answer provided'):(answer===null||answer===undefined||answer===''?'No answer provided':answer);
   const paper=isCodeQuest(q)?codeQuestPaper(q,answer,g):stationPaper(q,answer,g);
   if(paper) overview.push(`<tr><td>${i+1}</td><th>${esc(q.sectionTitle||q.question)}</th><td>${marked?esc(g.marksAwarded):'—'} / ${esc(q.marks)}</td></tr>`);
   return `<article class="${paper?'station':''}">${q.sectionTitle?`<p class="section">${esc(q.sectionTitle)}</p>`:''}<h2>${i+1}. ${esc(q.question)}</h2>${q.kind==='mcq'?`<ol type="A" class="options">${(q.options||[]).map(o=>`<li>${esc(o)}</li>`).join('')}</ol>`:''}<p class="mark">Mark: ${marked?esc(g.marksAwarded):'—'} / ${esc(q.marks)}${!marked?' · Awaiting marking':!confirmed?' · Provisional':''}</p>${paper || `<h3>Student answer</h3><div class="answer">${esc(typeof text==='object'?JSON.stringify(text):text)}</div>`}</article>`;
  }).join('');
  const signature = /^[A-Za-z0-9+/]+={0,2}$/.test(d.printSignature || '') ? d.printSignature : '';
  const signedTotal = `<div class="signed-total"><span>${earned} / ${max}</span><img id="printSignature" ${signature?`src="data:image/png;base64,${signature}"`:'hidden'} alt="Teacher signature"></div>`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(s.name)} — ${esc(d.title||'Marked exam')}</title><style>
  *{box-sizing:border-box}body{font:12pt Arial,sans-serif;color:#182c39;margin:28px auto;max-width:800px;padding:0 20px;line-height:1.5}h1{font-size:22pt;margin-bottom:12px}h2{font-size:13pt;white-space:pre-wrap;overflow-wrap:anywhere}h3{font-size:10pt;margin:12px 0 4px}.meta{border-bottom:2px solid #213d52;padding-bottom:16px}.score{font-size:17pt;font-weight:bold}.section{font-weight:bold;color:#425665}article{border-bottom:1px solid #b9c3c9;padding:14px 0;break-inside:auto}h2,h3,.section,.mark{break-after:avoid}.answer{white-space:pre-wrap;overflow-wrap:anywhere;padding:10px;background:#f4f6f8}.mark{font-weight:bold}.toolbar{padding:14px;background:#e9f2fa}button{padding:10px 18px;font:inherit;cursor:pointer}.options{font-size:11pt}@page{size:A4;margin:16mm}@media print{body{margin:0;padding:0;max-width:none;font-size:11pt}.toolbar{display:none}.answer{background:none;border-left:2px solid #c1c9ce}h1{margin-top:0}}
  .signed-total{float:right; margin:0 12px 6px 20px; text-align:center; color:#ce171c; break-inside:avoid}.signed-total span{display:block;font:36px "Bradley Hand","Segoe Print",cursive;transform:rotate(-7deg)}.signed-total img:not([hidden]){display:block;width:110px;height:auto;margin-top:4px}
  figure{margin:12px 0;break-inside:avoid}figcaption{font-weight:bold;margin-bottom:6px}
  .task-art{display:block;max-width:100%;max-height:36mm;object-fit:contain;margin:6px 0}.station table{width:100%;border-collapse:collapse;font-size:10pt}.station th,.station td{text-align:left;padding:5px;border:1px solid #bccacb;vertical-align:top}.station small{display:block;font-weight:normal}.station tr{break-inside:avoid}@media print{article+.station{break-before:page}}
  body{font-family:"Avenir Next",Arial,sans-serif;color:#183b40}
  .meta{border-top:6px solid #19706a;border-bottom:1px solid #9ebbb6;padding:18px 0}
  .meta h1{font-size:25pt;line-height:1.13;letter-spacing:-.6pt;margin:0 0 14px}
  .score,.station .mark{display:inline-block;color:#115a50;background:#e3f3ed;border:1px solid #a7cbc0;border-radius:6px;padding:4px 12px}
  .overview table{width:100%;border-collapse:collapse}.overview td,.overview th{padding:9px;text-align:left;border-bottom:1px solid #c7d9d5}
  .overview thead,.station thead{background:#e3eeeb;color:#174e48}
  .overview td:last-child,.overview th:last-child{text-align:right}
  .station{position:relative;border:0;border-top:4px solid #21756e;padding:10px 0}
  .station .section{font-size:11pt;letter-spacing:.3pt;color:#24695f;margin:4px 0}
  .station h2{font-size:17pt;line-height:1.25;margin:5px 0}
  .station .mark{font-size:10pt;margin:5px 0}
  .station h3{font-size:12pt;color:#145f57;margin:12px 0 5px}
  .station table{font-size:9.5pt;line-height:1.32}.station td,.station th{padding:4px 7px}
  .station tbody tr:nth-child(even){background:#f3f7f6}.station thead th:last-child{white-space:nowrap}
  .station ul{padding:7px 12px 7px 26px;background:#f1f6f4}.station li{margin:2px 0}
  @media print{body{print-color-adjust:exact;-webkit-print-color-adjust:exact}.station{break-before:page}.station .task-art{max-height:26mm}.station p{margin:5px 0}}
  </style></head><body><div class="toolbar"><button id="printExam">Print / Save as PDF</button>${signature?'':'<label> Add signature <input id="choosePrintSignature" type="file" accept="image/png,image/jpeg"></label>'}<p>Choose “Save as PDF” in the print window. Turn off browser headers and footers for a clean copy.</p></div><header class="meta"><h1>${esc(d.title||'Marked exam')}</h1>${signedTotal}<p><strong>Student:</strong> ${esc(s.name)}<br><strong>Student ID:</strong> ${esc(s.studentId)}${d.rosterName?`<br><strong>Class:</strong> ${esc(d.rosterName)}`:''}${d.subject?`<br><strong>Subject:</strong> ${esc(d.subject)}`:''}${d.grade?`<br><strong>Grade:</strong> ${esc(d.grade)}`:''}</p><div class="score">${pending?'Provisional total':'Total'}: ${earned} / ${max}</div>${pending?`<p>${pending} question${pending===1?'':'s'} awaiting final marking.</p>`:''}</header>${d.instructions?`<p>${esc(d.instructions)}</p>`:''}${overview.length?`<section class="overview"><h2>Station results</h2><table><thead><tr><th scope="col">Station</th><th scope="col">Task</th><th scope="col">Marks</th></tr></thead><tbody>${overview.join('')}</tbody></table></section>`:''}${rows}</body></html>`;
 }
 async function open(assignId,studentId){
  const popup=window.open('','_blank');if(!popup)throw Error('Allow pop-ups to open the printable exam.');
  popup.opener=null;popup.document.body.textContent='Preparing the latest saved marks…';
  try {
    const r=await fetch('/api/assignment/'+encodeURIComponent(assignId)+'/results?printStudent='+encodeURIComponent(studentId),{cache:'no-store'});
    const d=await r.json();
    if(!r.ok)throw Error(d.error||'Could not load the marked exam.');
    const doc=new DOMParser().parseFromString(html(d,studentId),'text/html');
    const assets=new Map();
    for(const img of doc.querySelectorAll('img.task-art')){
      const url=new URL(img.getAttribute('src'),window.location.origin);
      if(!assets.has(url.href)) assets.set(url.href,(async()=>{
        const response=await fetch(url);
        if(!response.ok)throw Error('A task illustration could not be loaded. Reopen the paper to retry.');
        const blob=await response.blob();
        return new Promise((resolve,reject)=>{
          const reader=new FileReader();
          reader.onload=()=>resolve(reader.result);
          reader.onerror=()=>reject(Error('Could not read a task illustration.'));
          reader.readAsDataURL(blob);
        });
      })());
      img.src=await assets.get(url.href);
    }
    if(d.questions.some(q=>q.kind==='data-table') && !doc.querySelector('.station'))
      throw Error('The station materials are missing from the saved paper.');
    popup.document.open();
    popup.document.write('<!doctype html>'+doc.documentElement.outerHTML);
    popup.document.close();
    const printButton=popup.document.getElementById('printExam');
    printButton.disabled=true;
    await Promise.all([renderCodeQuestBoards(popup,d.questions.filter(isCodeQuest)), ...Array.from(popup.document.images).filter(img=>img.hasAttribute('src')).map(img=>img.decode())]);
    const signatureInput=popup.document.getElementById('choosePrintSignature');
    signatureInput?.addEventListener('change',async()=>{
     const file=signatureInput.files[0];
     if(!file)return;
     const img=popup.document.getElementById('printSignature');
     printButton.disabled=true;
     try{
      img.src=await new Promise((resolve,reject)=>{
       const reader=new FileReader();
       reader.onload=()=>resolve(reader.result);
       reader.onerror=reject;
       reader.readAsDataURL(file);
      });
      await img.decode();
      img.hidden=false;
     }catch{
      img.hidden=true;
      img.removeAttribute('src');
      popup.alert('Choose a readable PNG or JPEG signature.');
     }finally{
      printButton.disabled=false;
     }
    });
    printButton.addEventListener('click',()=>popup.print());
    printButton.disabled=false;
    popup.focus();
  } catch(e){
    if(!popup.closed)popup.document.body.textContent='The marked paper could not be prepared. '+e.message;
    throw e;
  }
 }
 async function feedback(assignId,studentId){
  if(document.getElementById('examFeedbackReview'))return;
  const dialog=document.createElement('dialog');dialog.id='examFeedbackReview';dialog.style.cssText='width:min(760px,94vw);max-height:90vh;overflow:auto;border:1px solid #b9c3c9;border-radius:16px;padding:24px';
  dialog.innerHTML='<h2>Review feedback for lost marks</h2><p>Check and edit each suggestion. Saving replaces the feedback for these questions only. Marks stay unchanged.</p><p role="status">Writing feedback…</p><div class="feedback-suggestions"></div><button type="button" data-save disabled>Save feedback</button> <button type="button" data-close>Cancel</button>';
  document.body.append(dialog);dialog.showModal();
  const closed=new Promise(resolve=>dialog.addEventListener('close',()=>{dialog.remove();resolve();},{once:true}));
  dialog.querySelector('[data-close]').onclick=()=>dialog.close();
  const status=dialog.querySelector('[role=status]'),save=dialog.querySelector('[data-save]');
  try{
   const r=await fetch('/api/assignment/'+encodeURIComponent(assignId)+'/feedback',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({studentId})}),d=await r.json();if(!r.ok)throw Error(d.error||'Could not generate feedback.');
   if(!dialog.isConnected)return;
   if(!d.suggestions.length){status.textContent='No marked questions have lost marks.';return await closed;}
   const fields=d.suggestions.map(item=>{const label=document.createElement('label');label.style.cssText='display:block;margin:18px 0';const title=document.createElement('strong');title.textContent=item.question;const field=document.createElement('textarea');field.value=item.feedback;field.maxLength=3000;field.rows=4;field.style.cssText='display:block;width:100%;margin-top:8px;font:inherit';label.append(title,field);dialog.querySelector('.feedback-suggestions').append(label);return {questionId:item.questionId,field};});
   status.textContent=d.suggestions.length+' suggestions ready to review.';save.disabled=false;
   save.onclick=async()=>{save.disabled=true;status.textContent='Saving feedback…';try{const response=await fetch('/api/assignment/'+encodeURIComponent(assignId)+'/feedback',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({studentId,version:d.version,suggestions:fields.map(x=>({questionId:x.questionId,feedback:x.field.value}))})});const result=await response.json();if(!response.ok)throw Error(result.error||'Could not save feedback.');dialog.close();}catch(e){status.textContent=e.message;save.disabled=false;}};
  }catch(e){status.textContent=e.message;}
  return closed;
 }
 const api={html,open,feedback};if(typeof module==='object'&&module.exports)module.exports=api;else root.MarkedExamPrint=api;
})(typeof window==='undefined'?globalThis:window);
