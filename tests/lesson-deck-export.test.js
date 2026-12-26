const test=require('node:test'),assert=require('node:assert/strict'),PizZip=require('pizzip');
const { rebuildDeck, paginateSlides }=require('../generate');
const { gradeProfile }=require('../grade');
const { validateAlignedExport }=require('../lesson-deck-export');
const { animateBuffer }=require('../animate-pptx');
const table={headers:['File example','Size'],rows:[['Text note','10 KB'],['Photo','2 MB'],['Song','3 MB'],['Video','10 MB'],['Game','200 MB']],caption:'Example sizes. Actual files can have different sizes.'};
function fixture(){return {grade:'Grade 3',presetId:'sage-split',images:[null],slides:[{type:'content',title:'Compare these example files',bullets:[],speakerNotes:'Minutes 13–20. Ask which is larger. Answer: the 200 MB game.',table,alignment:{version:1,id:'table'}}]};}
async function exportDeck(deck){return animateBuffer(await rebuildDeck(deck).write({outputType:'nodebuffer'}),'early');}
test('native table survives theme, pagination, animation and final ZIP validation',async()=>{
 const deck=fixture();assert.equal(paginateSlides(deck.slides,gradeProfile(deck.grade).theme,null).length,1);
 for(const presetId of ['sage-split','ocean-classic','navy-banner']){
  deck.presetId=presetId;const buffer=await exportDeck(deck);assert.doesNotThrow(()=>validateAlignedExport(buffer,deck));
  const zip=new PizZip(buffer);assert.match(zip.file('ppt/slides/slide1.xml').asText(),/<a:tbl>/);assert.match(zip.file('ppt/slides/slide1.xml').asText(),/10 MB/);
 }
});
test('final export gate rejects missing table content and teacher notes',async()=>{
 const deck=fixture(),buffer=await exportDeck(deck);
 for(const [part,from,to] of [['ppt/slides/slide1.xml','200 MB','20 MB'],['ppt/notesSlides/notesSlide1.xml','Ask which is larger','Lost notes']]){
  const zip=new PizZip(buffer);zip.file(part,zip.file(part).asText().replace(from,to));assert.throws(()=>validateAlignedExport(zip.generate({type:'nodebuffer'}),deck),/lost/);
 }
});
test('existing decks without alignment metadata retain their export path',()=>{
 assert.doesNotThrow(()=>validateAlignedExport(Buffer.from('not a fixture'),{slides:[{type:'content',title:'Existing lesson'}]}));
});
test('aligned slides use an existing wider layout before duplicating a planned step',()=>{
 const {getPreset}=require('../slide-presets');const {gradeProfile}=require('../grade');const s={type:'content',title:'One planned task',alignment:{id:'task'},bullets:Array(5).fill('Compare the examples carefully and explain your reason to your partner.')};
 const pages=paginateSlides([s],gradeProfile('Grade 3').theme,getPreset('sage-split'));assert.equal(pages.length,1);assert.equal(pages[0]._layout,'twocol');
});
test('objectives keep their intended uppercase title without a false missing-content error',async()=>{
 const d=fixture();d.slides.unshift({type:'objectives',title:'Learning objectives',bullets:['Compare text and image files.']});d.images.unshift(null);validateAlignedExport(await exportDeck(d),d);
});
test('dense tables are rejected rather than shrinking below readable text size',()=>{
 const {tableLayout}=require('../lesson-slide-table');assert.throws(()=>tableLayout({headers:['One','Two','Three','Four'],rows:Array(8).fill(Array(4).fill('A long explanation that would wrap onto several lines in every cell.'))}),/too dense/);
 assert.ok(tableLayout(table).fontSize>=14);
});

test('a saved ICT lesson with keyboard shortcut keycaps passes the gate, but a changed key fails',async()=>{
 const slide={type:'content',title:'Using a keyboard',bullets:[],example:'Copy selected text.',shortcuts:[{action:'Copy',keys:'Ctrl+C'},{action:'Paste',keys:'Ctrl + V'}],alignment:{id:'keyboard'},speakerNotes:'Show the difference between a shortcut and a key.'};
 const slides=[...Array.from({length:9},(_,i)=>({type:'content',title:'Computer parts '+i,bullets:['A computer has hardware and software.'],alignment:{id:'s'+i}})),slide];
 for(const presetId of ['primary-discovery','ocean-classic']){
  const deck={grade:'Grade 2',presetId,slides,images:slides.map(()=>null)};
  const buffer=await exportDeck(deck);validateAlignedExport(buffer,deck);
  const zip=new PizZip(buffer),part='ppt/slides/slide10.xml';
  assert.match(zip.file(part).asText(),/<a:t>Ctrl<\/a:t>/);
  zip.file(part,zip.file(part).asText().replace('<a:t>C</a:t>','<a:t>X</a:t>'));
  assert.throws(()=>validateAlignedExport(zip.generate({type:'nodebuffer'}),deck),/Slide 10 lost teaching content/);
 }
});

test('saved classic layouts recover missing learner-facing reveal text locally, not by regenerating the lesson',async()=>{
 const {validatedDeck}=require('../generate');
 const slide={type:'content',title:'What is a computer?',bullets:['A computer follows instructions.','Hardware is the equipment you can touch.'],example:'A mouse is an input device.',reveal:['A program is software.'],speakerNotes:'Private teaching guidance: ask pupils to identify a device.',alignment:{id:'hardware'}};
 const deck={grade:'Grade 2',presetId:'ocean-classic',slides:[slide],images:[null]},original=structuredClone(deck);
 const broken=await exportDeck(deck);
 assert.throws(()=>validateAlignedExport(broken,deck),/lost teaching content/);
 const checked=await validatedDeck(deck,pptx=>pptx.write({outputType:'nodebuffer'}));
 assert.deepEqual(deck,original); assert.equal(checked.slides.length,1);
 assert.equal(checked.slides[0]._taskText,true);
 validateAlignedExport(checked.buffer,checked);
 const zip=new PizZip(checked.buffer),xml=zip.file('ppt/slides/slide1.xml').asText();
 for(const word of [...slide.bullets,slide.example,...slide.reveal]) assert.ok(xml.includes(word));
 assert.doesNotMatch(xml,/Private teaching guidance/);
 assert.match(zip.file('ppt/notesSlides/notesSlide1.xml').asText(),/Private teaching guidance/);
 const animated=animateBuffer(checked.buffer,'early');validateAlignedExport(animated,checked);
 assert.match(new PizZip(animated).file('ppt/slides/slide1.xml').asText(),/clickEffect/);
});


test('recovered long teaching cards retain all data, add only approved continuations, and keep notes private',async()=>{
 const {validatedDeck}=require('../generate'),{summary,reviewForExport}=require('../slide-overflow');
 const slide={type:'check',title:'Hardware and software',bullets:['Which of these is an input device?'],example:Array.from({length:115},(_,i)=>`example${i} describes an input device`).join(' '),reveal:['A keyboard is an input device.'],speakerNotes:'Private reminder: wait for pupils.',alignment:{id:'check'}};
 const previous={type:'content',title:'Computer hardware',bullets:['A keyboard is hardware.'],alignment:{id:'intro'}};
 const deck={grade:'Grade 2',presetId:'ocean-classic',slides:[previous,slide],images:[null,null]};
 const checked=await validatedDeck(deck,pptx=>pptx.write({outputType:'nodebuffer'}));
 assert.deepEqual(checked.slides[0].bullets,previous.bullets);
 assert.ok(checked.slides.length>deck.slides.length);
 assert.equal(checked.slides.slice(1).flatMap(s=>s.bullets).join(' ').replace(/\s+/g,' ').trim(),slide.bullets[0]+' '+slide.example);
 assert.ok(checked.slides.slice(1,-1).every(s=>s.reveal.length===0));
 assert.deepEqual(checked.slides.at(-1).reveal,slide.reveal);
 const review=summary(checked.slides);assert.equal(review.original,2);assert.deepEqual(reviewForExport(deck.slides,checked.slides,0),review);assert.equal(reviewForExport(deck.slides,checked.slides,checked.slides.length),null);
 validateAlignedExport(checked.buffer,checked);
});

test('classic saved tables retain native cells and explicit click-to-reveal answers',async()=>{
 const deck=fixture();deck.slides[0].table={headers:['Item','Kind'],rows:[['Monitor','Hardware'],['Drawing app','Software']],caption:'Choose a type.'};
 deck.slides[0].bullets=['Which item is a program?'];deck.slides[0].reveal=['The drawing app is software.'];
 const buffer=await exportDeck(deck);validateAlignedExport(buffer,deck);
 const xml=new PizZip(buffer).file('ppt/slides/slide1.xml').asText();assert.match(xml,/<a:tbl>/);assert.match(xml,/The drawing app is software/);assert.match(xml,/clickEffect/);
});

test("reject orphaned animation targets and missing embedded images",async()=>{
  const d=fixture(), bytes=await exportDeck(d), path="ppt/slides/slide1.xml";
  for (const [tag,expected] of [['<p:spTgt spid="999999"/>',/missing object/],['<a:blip r:embed="rId999999"/>',/missing picture|missing ppt/]]) {
    const zip = new PizZip(bytes);
    zip.file(path, zip.file(path).asText().replace('</p:sld>',tag+'</p:sld>'));
    assert.throws(()=>validateAlignedExport(zip.generate({type:'nodebuffer'}),d),expected);
  }
});
