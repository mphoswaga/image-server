const { test, mock, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const PizZip = require('pizzip');

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ls-visual-policy-'));
process.env.DATA_DIR = dataDir;
const real = require('../content');
const { getPreset } = require('../slide-presets');
const { lessonPresentationStyle } = require('../primary-slide-design');
const chain = ['Grass', 'Grasshopper', 'Frog', 'Snake'];
const calls = [];
const chainSlide = () => ({
  type:'content', modelStage:'i_do', title:'Food chain', bullets:[],
  visual:{type:'steps',items:[...chain]}, picturePurpose:'none',
  imageQuery:'forest animals grass grasshopper frog snake',
  speakerNotes:'Ask which organism gets the energy before the next reveal.'
});
const database = () => ({
  type:'content', modelStage:'we_do', title:'Find Sam in both records',
  bullets:['How do we find the same birthday?'], picturePurpose:'none',
  table:{headers:['Name','Birthday'],rows:[['Sam','12 May'],['Dana','29 June']],caption:'The same records on paper and screen'}
});
mock.method(real, 'generateContent', async (subject, topic, count, grade, tone, focus, opts) => {
  calls.push({ subject, opts });
  return subject === 'science'
    ? [{ type:'objectives',title:'Learning objectives',bullets:['Explain how energy moves.'],picturePurpose:'none',imageQuery:'computer RAM' },chainSlide()]
    : [database()];
});
const { buildDeck, rebuildDeck } = require('../generate');
const { presentation } = require('../live-lesson');
const { animateBuffer } = require('../animate-pptx');
const { isolatedExport } = require('../smart-export');
const { automaticPlans } = require('../teaching-layout');
after(() => { mock.restoreAll(); fs.rmSync(dataDir, {recursive:true,force:true}); });

test('primary visual policy is independent of theme and is not applied to classic tests or secondary lessons', () => {
  for (const theme of ['forest-classic','ocean-classic','primary-discovery']) {
    for (const grade of ['Grade R','Grade 3','Grade 6'])
      assert.equal(lessonPresentationStyle(getPreset(theme),grade),'primary');
  }
  for(const purpose of ['test','project'])
    assert.equal(lessonPresentationStyle(getPreset('forest-classic'),'Grade 3',purpose),undefined);
  assert.equal(lessonPresentationStyle(getPreset('forest-classic'),'Grade 10'),undefined);
});

test('ordinary Grade 3 Food Chains keeps its theme, discards irrelevant photo bait, and keeps an ordered live and PowerPoint diagram', async () => {
  const { mediaWriteDir } = require('../media');
  const dir = mediaWriteDir('fixtures');
  fs.writeFileSync(path.join(dir,'ram.png'),Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQAAAABJRU5ErkJggg==','base64'));
  for (const presetId of ['forest-classic','primary-discovery']) {
    const built=await buildDeck({subject:'Science',topic:'Food Chains',grade:'Grade 3',presetId,
      sourceImages:[{relpath:'fixtures/ram.png',caption:'computer RAM'}]});
    assert.equal(calls.at(-1).opts.presentationStyle,'primary');
    assert.equal(built.preset.id,presetId);
    assert.deepEqual(built.images.map(x=>x.relpath),['','']);
    const deck={slides:built.slides,images:built.images,subject:'Science',grade:'Grade 3',presetId};
    const [view]=presentation({deckSnapshots:[{deck}]},(s,image)=>({...s,image:image?.relpath||''}));
    const option=view.options.find(x=>x.index===1);
    assert.equal(option?.kind,'Food chain');
    assert.deepEqual(option.steps,chain);
    assert.ok(option.frames.length >= chain.length);
    assert.equal(option.frames[0].objects.some(o=>o.text==='Snake'),false);
    for(const [i,organism] of chain.entries()) {
      assert.ok(option.frames[i+1].objects.some(o=>o.text===organism));
      assert.equal(option.frames[i+1].objects.some(o=>o.text==='→'), i>0);
    }
    const exportPlan=automaticPlans(deck).find(x=>x.index===1);
    const result=await isolatedExport(deck, async d=>animateBuffer(await rebuildDeck(d).write({outputType:'nodebuffer'}),'early'),[{...exportPlan,page:1,count:2}]);
    assert.equal(result.animated,true);
    const zip=new PizZip(result.buffer), xml=zip.file('ppt/slides/slide2.xml').asText();
    assert.equal((xml.match(/nodeType="clickEffect"/g)||[]).length,option.frames.length-1);
    for(const organism of chain) assert.ok(xml.includes(organism),organism);
    assert.doesNotMatch(zip.file('ppt/slides/slide1.xml').asText(),/<p:pic>/);
  }
});

test('the same fictional database records remain editable in powerpoints across themes', async () => {
  for (const presetId of ['ocean-classic','primary-discovery']) {
    const result=await buildDeck({subject:'ICT',topic:'Physical vs Digital Databases',grade:'Grade 3',presetId});
    assert.equal(calls.at(-1).opts.presentationStyle,'primary');
    assert.equal(result.preset.id,presetId);
    assert.equal(result.images[0].source,'native-table');
    const xml=new PizZip(await result.pptx.write({outputType:'nodebuffer'})).file('ppt/slides/slide1.xml').asText();
    assert.match(xml,/<a:tbl>/);
    assert.match(xml,/Sam/);
    assert.match(xml,/12 May/);
    assert.match(xml,/Dana/);
    assert.match(xml,/29 June/);
  }
});
