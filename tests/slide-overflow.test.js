const test = require('node:test'), assert = require('node:assert/strict');
const { paginateSlides } = require('../generate');
const { gradeProfile } = require('../grade');
const { getPreset } = require('../slide-presets');
const { summary, reviewForExport } = require('../slide-overflow');

test('counts overflow cards separately from the intended title and video', () => {
  const slides = [
    { type: 'title', title: 'Computer parts', bullets: [] },
    { type: 'content', title: 'Examples', learnerTask: {required:true}, bullets: [
      'Sort the following examples.',
      ...Array.from({length:5},(_,i)=>'Example '+(i+1)+': '+('An instruction or item used in a classroom computing lesson. ').repeat(3))
    ] },
    { type: 'video', title: 'Teacher video', bullets: [] },
    { type: 'recap', title: 'Review', bullets: ['One example.'] }
  ];
  const theme=gradeProfile('Grade 3').theme,preset=getPreset('primary-discovery');
  const pages=paginateSlides(slides,theme,preset);
  const overflow=summary(pages);
  assert.ok(overflow.added>0);
  assert.equal(overflow.original,slides.length);
  assert.equal(overflow.total,pages.length);
  assert.deepEqual(summary(paginateSlides(pages,theme,preset)),overflow);
  assert.deepEqual(reviewForExport(pages,pages,0),overflow);
  assert.deepEqual(reviewForExport(pages,pages,pages.length-1),overflow);
  assert.equal(reviewForExport(pages,pages,pages.length),null);
  const edited=pages.slice();
  edited.push({...edited[1],_overflowContinuation:true});
  assert.deepEqual(reviewForExport(pages,edited,pages.length),{original:pages.length,added:1,total:pages.length+1});
  assert.equal(summary([slides[0],slides[2]]),null);
  assert.equal(reviewForExport([slides[0]],[slides[0]],0),null);
});
