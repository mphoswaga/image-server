const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {createNarration,narrationText}=require('../assessment-narration');
test('only question or requested choice text is narrated, never solutions or arbitrary input',()=>{
 const record={content:{questions:[{id:'q1',question:'What is software?',options:['Instructions','Mouse'],correctIndex:0,explanation:'PRIVATE SOLUTION'}]}};
 assert.equal(narrationText(record,'q1'),'What is software?');assert.equal(narrationText(record,'q1','1'),'Mouse');
 assert.throws(()=>narrationText(record,'missing'));assert.throws(()=>narrationText(record,'q1','-1'));assert.throws(()=>narrationText(record,'q1','correctIndex'));
});
test('narration reuses clips and combines simultaneous requests, isolates teachers and invalidates edits',async()=>{
 const directory=fs.mkdtempSync(path.join(os.tmpdir(),'speech-'));let calls=0;
 const audio=createNarration({directory,synthesize:async text=>{calls++;await new Promise(r=>setTimeout(r,10));return Buffer.from('audio:'+text);}});
 try{
  const [a,b]=await Promise.all([audio('teacher','Read this'),audio('teacher','Read this')]);assert.deepEqual(a,b);assert.equal(calls,1);
  await audio('teacher','Read this');assert.equal(calls,1);await audio('teacher','Edited question');assert.equal(calls,2);
  await audio('other','Read this');assert.equal(calls,3);
 }finally{fs.rmSync(directory,{recursive:true,force:true});}
});

const {createHash}=require('node:crypto');
const {EventEmitter}=require('node:events');
const {narrationContentType}=require('../assessment-narration');
const {synthesizeNarration}=require('../assessment-realtime-narration');
const legacySettings={model:'gpt-4o-mini-tts',voice:'marin',response_format:'mp3',speed:1,instructions:'Warm, natural conversational voice with clear friendly British English for primary-school children. Read this assessment text calmly at a steady pace. Neutral emphasis for all answer choices. Read only the supplied text exactly. Do not explain, solve, hint, add words or identify a correct answer. No music or sound effects.'};

function fakeProvider(t,{transcript,status='completed',failure}={}){
 const calls=[];
 const sockets=[];
 const synthesize=text=>synthesizeNarration(text,{apiKey:'test-key',timeoutMs:failure==='timeout'?30:3000,connect(url,options){
  assert.equal(url.origin,'wss://api.openai.com');
  assert.equal(url.searchParams.get('model'),'gpt-realtime-2.1-mini');
  assert.equal(options.headers.Authorization,'Bearer test-key');
  const socket=new EventEmitter();
  sockets.push(socket);
  const receive=event=>socket.emit('message',Buffer.from(JSON.stringify(event)));
  socket.close=()=>{socket.closed=true;socket.emit('close');};
  socket.send=(message,callback)=>{
   const event=JSON.parse(message);
   if(event.type==='session.update'){
    assert.equal(event.session.audio.output.format.rate,24000);
    assert.equal(event.session.audio.output.format.type,'audio/pcm');
    assert.match(event.session.instructions,/Do not explain, solve, hint/);
    queueMicrotask(()=>receive({type:'session.updated'}));
   }else{
    assert.equal(event.type,'response.create');
    assert.equal(event.response.conversation,'none');
    assert.deepEqual(event.response.output_modalities,['audio']);
    assert.deepEqual(event.response.input,[{type:'message',role:'user',content:[{type:'input_text',text}]}]);
    calls.push(text);
    queueMicrotask(()=>{
     if(failure==='timeout')return;
     if(failure==='disconnect')return socket.emit('close');
     if(failure==='api')return receive({type:'error',error:{message:'do not expose this'}});
     const delta=Buffer.from([1,0,2,0]).toString('base64');
     receive({type:'response.output_audio.delta',delta});
     receive({type:'response.output_audio.delta',delta});
     if(transcript!==null)receive({type:'response.output_audio_transcript.done',transcript:transcript??text});
     receive({type:'response.done',response:{status}});
    });
   }
   callback();
  };
  queueMicrotask(()=>socket.emit('open'));
  return socket;
 }});
 t.after(()=>assert(sockets.every(socket=>socket.closed),'each provider connection was closed'));
 return {calls,synthesize};
}

test('a new fictional question and answer choice are read separately and produce cached 24 kHz WAV',async t=>{
 const directory=fs.mkdtempSync(path.join(os.tmpdir(),'speech-'));
 t.after(()=>fs.rmSync(directory,{recursive:true,force:true}));
 const provider=fakeProvider(t);
 const audio=createNarration({directory,synthesize:provider.synthesize});
 const question={id:'q1',question:'Which tool measures length?',options:['A ruler','A thermometer'],correctIndex:0,sectionInstructions:'Choose one answer.'};
 const record={content:{questions:[question]}};
 const prompt=narrationText(record,'q1');
 const [wav,replay]=await Promise.all([audio('teacher',prompt),audio('teacher',prompt)]);
 assert.deepEqual(replay,wav);
 assert.equal(narrationContentType(wav),'audio/wav');
 assert.equal(wav.readUInt32LE(24),24000);
 assert.equal(wav.readUInt16LE(22),1);
 assert.equal(wav.readUInt16LE(34),16);
 assert.equal(wav.readUInt32LE(40),8);
 assert.deepEqual(wav.subarray(44),Buffer.from([1,0,2,0,1,0,2,0]));
 await audio('teacher',narrationText(record,'q1','1'));
 await audio('teacher',narrationText(record,'q1',undefined,undefined,undefined,'instructions'));
 const newProcess=createNarration({directory,synthesize:async()=>assert.fail('cache should survive a process restart')});
 assert.deepEqual(await newProcess('teacher',prompt),wav);
 assert.deepEqual(provider.calls,[question.question,question.options[1],question.sectionInstructions]);
});

test('legacy cache lookup uses the unchanged MP3 hash, without calling the provider',async t=>{
 const directory=fs.mkdtempSync(path.join(os.tmpdir(),'speech-'));
 t.after(()=>fs.rmSync(directory,{recursive:true,force:true}));
 const sha=value=>createHash('sha256').update(value).digest('hex');
 const text='Which tool measures length?';
 const teacherDir=path.join(directory,sha('teacher'));
 fs.mkdirSync(teacherDir);
 const mp3=Buffer.from('ID3-saved-assessment-audio');
 fs.writeFileSync(path.join(teacherDir,sha(JSON.stringify(legacySettings)+text)+'.mp3'),mp3);
 const audio=createNarration({directory,synthesize:async()=>assert.fail('should not call the provider')});
 assert.deepEqual(await audio('teacher',text),mp3);
 assert.equal(narrationContentType(mp3),'audio/mpeg');
});

test('unverified readings are neither returned nor cached and the next valid attempt can succeed',async t=>{
 const directory=fs.mkdtempSync(path.join(os.tmpdir(),'speech-'));
 t.after(()=>fs.rmSync(directory,{recursive:true,force:true}));
 const text='What is 5 − 3?';
 const variants=[{transcript:'What is 5 − 3? The answer is two.'},{transcript:'What is 5 + 3?'},{transcript:null},{status:'incomplete'},{failure:'api'},{failure:'disconnect'},{failure:'timeout'}];
 for(const variant of variants){
  const provider=fakeProvider(t,variant);
  await assert.rejects(createNarration({directory,synthesize:provider.synthesize})('teacher',text));
  assert.deepEqual(fs.readdirSync(directory),[]);
 }
 const provider=fakeProvider(t,{transcript:'what is 5 − 3'});
 assert.equal(narrationContentType(await createNarration({directory,synthesize:provider.synthesize})('teacher',text)),'audio/wav');
});
