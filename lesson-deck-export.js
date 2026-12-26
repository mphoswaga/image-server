const PizZip = require('pizzip');
const { DOMParser } = require('@xmldom/xmldom');
const { paginateSlides } = require('./generate');
const { gradeProfile } = require('./grade');
const { getPreset } = require('./slide-presets');
const normal = value => String(value ?? '').normalize('NFC').replace(/\s+/g, ' ').trim();
function readXml(zip, name) {
  const file = zip.file(name);
  if (!file) throw new Error(`PowerPoint export is missing ${name}.`);
  return new DOMParser().parseFromString(file.asText(), 'application/xml');
}
function textIn(doc) {
  return normal(Array.from(doc.getElementsByTagName('a:t')).map(n => n.textContent).join(' '));
}
// Text boxes can contain separately styled runs (for example 1, /, 2).
// Preserve their actual adjacency as well as the legacy shape-separated text.
function paragraphTextIn(doc) {
  return normal(Array.from(doc.getElementsByTagName('a:p')).map(p =>
    Array.from(p.childNodes).map(n => n.nodeName === 'a:br' ? ' ' :
      Array.from(n.getElementsByTagName?.('a:t') || []).map(t => t.textContent).join('')).join('')
  ).join(' '));
}
function containsText(texts, value, shortcut = false) {
  const expected = normal(value);
  if (texts.some(text => text.includes(expected))) return true;
  // A chord is rendered as distinct keycaps and + signs. Compare the chord,
  // not unrelated words elsewhere in the slide with spaces removed.
  if (shortcut) {
    const chord = text => text.replace(/\s*\+\s*/g, '+');
    return texts.some(text => chord(text).includes(chord(expected)));
  }
  // Numeric fractions can have spaces between styled numerator/slash runs.
  if (/^\d+\s*[/⁄]\s*\d+$/.test(expected)) {
    const fraction = text => text.replace(/(\d)\s*[/⁄]\s*(?=\d)/g,'$1/');
    return texts.some(text => fraction(text).includes(fraction(expected)));
  }
  return false;
}
function requiredText(slide, preset) {
  const visual=preset?.design==='primary'&&require('./classroom-visuals').displayVisual(slide);
  if(visual)return [slide.title,visual.prompt,...visual.items,...require('./classroom-visuals').revealText(slide)];
  if (slide.modelStage === 'success_criteria') return [preset?.design === 'primary' ? slide.title : String(slide.title || '').toUpperCase(), ...(slide.bullets || [])];
  if (slide.type==='objectives') return [String(slide.title || 'Learning objectives').toUpperCase(),...(slide.bullets || [])];
  if (slide.table?.rows?.length) return [slide.title, ...slide.table.headers, ...slide.table.rows.flat(), slide.table.caption, ...(slide.bullets || []),...require('./classroom-visuals').revealText(slide)];
  if (slide.worked?.steps?.length) return [slide.title, slide.worked.task, ...slide.worked.steps,...require('./classroom-visuals').revealText(slide)];
  if (slide.shortcuts?.length) return [slide.title, slide.example, ...slide.shortcuts.flatMap(s => [s.action, s.keys])];
  if (slide.visual?.type === 'diagram') return [slide.title]; // Diagram labels are embedded in SVG; visual review checks them.
  if (['steps','cycle','numberline'].includes(slide.visual?.type)) return [slide.title, slide.example, ...(slide.visual.type === 'numberline' ? (preset?.design==='primary'?slide.bullets||[]:[]) : slide.visual.items),...require('./classroom-visuals').revealText(slide)];
  return [slide.title, slide.subtitle, ...(slide.bullets || []), slide.example,...require('./classroom-visuals').revealText(slide)];
}
// Check the actual delivered ZIP after animation, including native table cells
// and notes. This is a structural/content gate, not a claim of visual rendering.
function validateAlignedExport(buffer, deck) {
  if (!deck.slides.some(s => s.alignment || s.lessonReview || s.learnerTask?.required)) return;
  const pages = paginateSlides(deck.slides, gradeProfile(deck.grade).theme, getPreset(deck.presetId));
  const zip = new PizZip(buffer);
  const count = Object.keys(zip.files).filter(n => /^ppt\/slides\/slide\d+\.xml$/.test(n)).length;
  if (count !== pages.length) throw new Error('PowerPoint export changed the expected slide count.');
  const missing = [];
  for (let i = 0; i < pages.length; i++) {
    const slide = pages[i], doc = readXml(zip, `ppt/slides/slide${i+1}.xml`);
    const ids = new Set(Array.from(doc.getElementsByTagName("p:cNvPr"), el => el.getAttribute("id")));
    for (const target of Array.from(doc.getElementsByTagName("p:spTgt"))) {
      if (!ids.has(target.getAttribute("spid")))
        throw Error("Slide " + (i+1) + " has an animation pointing to a missing object.");
    }
    const pictures = Array.from(doc.getElementsByTagName("a:blip"), el => el.getAttribute("r:embed")).filter(Boolean);
    if (pictures.length) {
      const rels = readXml(zip, "ppt/slides/_rels/slide" + (i+1) + ".xml.rels");
      const targets = new Map(Array.from(rels.getElementsByTagName("Relationship"), el =>
        [el.getAttribute("Id"), el.getAttribute("Target")]));
      for (const ref of pictures) {
        const target = targets.get(ref);
        const part = target && require("node:path").posix.resolve("/ppt/slides", target).slice(1);
        if (!part || !zip.file(part)) throw Error("Slide " + (i+1) + " has a missing picture.");
      }
    }
    const texts = [textIn(doc), paragraphTextIn(doc)];
    const keys = new Set((slide.shortcuts || []).map(s => s.keys));
    if (requiredText(slide, getPreset(deck.presetId)).filter(Boolean).some(value => !containsText(texts, value, keys.has(value)))) missing.push(i);
    if (slide.table?.rows?.length && !doc.getElementsByTagName('a:tbl').length) throw new Error(`Slide ${i+1} lost its editable table.`);
    if (slide.speakerNotes) {
      const doc = readXml(zip, `ppt/notesSlides/notesSlide${i+1}.xml`);
      if (!containsText([textIn(doc),paragraphTextIn(doc)],slide.speakerNotes)) throw new Error(`Slide ${i+1} lost its teacher notes.`);
    }
  }
  if (missing.length) {
    const err = new Error(`Slide ${missing[0]+1} lost teaching content during export. Please regenerate that slide before downloading.`);
    err.code = 'slide_teaching_content_missing';
    err.slideIndexes = missing;
    throw err;
  }
}
module.exports = { validateAlignedExport };
