// LessonCope pipeline: subject + topic -> themed .pptx from the local image library.
//
// CLI:
//   node generate.js <subject> <topic> [slideCount] [grade]
//   node generate.js maths fractions 6 "grade 4"
//
// Also exports the pipeline (buildDeck, listLibrary, validateSelection) so the
// Express server can reuse it. The three stages — content (content.js),
// matcher, assembler — stay separate.
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const pptxgen = require('pptxgenjs');
const { generateContent } = require('./content');
const { fetchUnsplashImage } = require('./fetch-image');
const { rewriteImageQuery } = require('./query-rewrite');
const { gradeProfile } = require('./grade');
const { parseFraction, drawFractionPizza, drawStepsDiagram, drawStepsHorizontal, drawNumberLine, detectLabelledDiagram, drawLabelledDiagram } = require('./concept-diagram');
const { getPreset, rhythmFor } = require('./slide-presets');
const primaryDesign = require('./primary-slide-design');

// Draw an animated concept diagram in the image area when one fits; otherwise
// place the photo. Returns true if a diagram was drawn.
//   1. a fraction → pizza diagram (maths)
//   2. an LLM-chosen steps/cycle process → step-flow diagram (any subject)
function placeVisual(pptx, slide, slideData, imgPath, accent, rect) {
  if (imgPath && typeof imgPath === 'object' && imgPath.data) {
    slide.addImage({ ...imgPath, x: rect.x, y: rect.y, w: rect.w, h: rect.h, sizing: { type: 'cover', w: rect.w, h: rect.h } });
    return false;
  }
  const frac = parseFraction(slideData.example) || parseFraction(slideData.title) || parseFraction(slideData.imageQuery);
  if (frac) {
    const size = Math.min(rect.w, rect.h - 0.6);
    drawFractionPizza(pptx, slide, { num: frac.num, den: frac.den, x: rect.x + (rect.w - size) / 2, y: rect.y, w: size, accent });
    return true;
  }
  const v = slideData.visual;
  if (v && (v.type === 'steps' || v.type === 'cycle') && Array.isArray(v.items) && v.items.length >= 2) {
    drawStepsDiagram(pptx, slide, { items: v.items, x: rect.x, y: rect.y, w: rect.w, h: rect.h, accent, isCycle: v.type === 'cycle' });
    return true;
  }
  // Callers pass the image as pptxgenjs wants it — {path} for a file on the
  // volume, {data} for bytes we already hold — so it is spread, not re-wrapped.
  // Wrapping produced {path:{path:'…'}}, which pptxgenjs rejects with a console
  // error and then carries on, so the deck built normally with no picture in it.
  if (imgPath) {
    const source = typeof imgPath === 'object' ? imgPath : { path: imgPath };
    slide.addImage({ ...source, x: rect.x, y: rect.y, w: rect.w, h: rect.h, sizing: { type: 'cover', w: rect.w, h: rect.h } });
  }
  return false;
}

function addYoutubeMedia(pptx, slide, video, thm) {
  if (!video || !video.url) return;
  // The slide always has a thumbnail + link. Supported PowerPoint versions also
  // get an online-media object so the video can play from inside the deck.
  const title = String(video.title || 'YouTube lesson video').trim().slice(0, 74);
  const channel = String(video.channelTitle || 'YouTube').trim().slice(0, 36);
  const x = 0.72, y = 1.12, w = 8.56, h = 3.74;
  slide.addShape(pptx.ShapeType.roundRect, {
    x, y, w, h,
    fill: { color: 'FFF7F7' },
    line: { color: 'FECACA', width: 1 },
    rectRadius: 0.12,
  });
  if (video.thumbnailData) {
    slide.addImage({ data: video.thumbnailData, x: x + 0.28, y: y + 0.28, w: 4.58, h: 2.58, sizing: { type: 'cover', w: 4.58, h: 2.58 } });
    if (process.env.POWERPOINT_ONLINE_VIDEO !== 'false' && video.embedUrl) {
      slide.addMedia({ type: 'online', link: video.embedUrl, x: x + 0.28, y: y + 0.28, w: 4.58, h: 2.58, objectName: 'Lesson video' });
    }
  } else {
    slide.addShape(pptx.ShapeType.roundRect, {
      x: x + 0.28, y: y + 0.28, w: 4.58, h: 2.58,
      fill: { color: 'FF0033' },
      line: { type: 'none' },
      rectRadius: 0.12,
    });
    slide.addText('▶', {
      x: x + 2.28, y: y + 1.16, w: 0.55, h: 0.36,
      fontFace: thm.font, fontSize: 24, bold: true, color: 'FFFFFF',
      align: 'center', valign: 'middle',
    });
  }
  slide.addText(title, {
    x: x + 5.08, y: y + 0.38, w: 3.06, h: 0.72, fontFace: thm.font,
    fontSize: fitTitleSize(title, 3.06, 0.72, 18),
    bold: true, color: 'B42318', margin: 0.02, breakLine: false, fit: 'shrink',
    hyperlink: { url: video.url },
  });
  slide.addText(`${channel} · Teacher review required`, {
    x: x + 5.08, y: y + 1.18, w: 3.06, h: 0.36, fontFace: thm.font, fontSize: 10.8,
    color: 'B42318', margin: 0.02, breakLine: false, fit: 'shrink',
  });
  slide.addText('Play video', {
    x: x + 5.08, y: y + 2.28, w: 1.62, h: 0.44, fontFace: thm.font, fontSize: 12.5,
    bold: true, color: 'FFFFFF', align: 'center', valign: 'middle',
    fill: { color: 'B42318' },
    line: { type: 'none' },
    hyperlink: { url: video.url },
  });
}

const { DATA_DIR } = require('./storage');
const { MEDIA_DIR, mediaWriteDir, resolveMedia } = require('./media');
const OUTPUT_DIR = path.join(__dirname, 'output');
// The mutable library index lives on the persistent volume, seeded once from
// the committed public/library.json so fresh deploys still ship starter images.
const LIBRARY_PATH = path.join(DATA_DIR, 'library.json');
const LIBRARY = (() => {
  try { return JSON.parse(fs.readFileSync(LIBRARY_PATH, 'utf8')); }
  catch {
    const seed = require('./public/library.json');
    try { fs.writeFileSync(LIBRARY_PATH, JSON.stringify(seed, null, 2)); } catch { /* first write may race; harmless */ }
    return seed;
  }
})();

// Minimum caption-overlap score to accept a library image; below this we treat
// it as a gap and fetch a fresh photo from Unsplash.
const MATCH_THRESHOLD = 1;

const THEME = {
  bg: 'FFFFFF',
  primary: '1F4E79',   // deep blue — titles
  accent: '2E75B6',    // lighter blue — bullets/rules
  text: '333333',
  font: 'Arial',
};

// ── Library helpers ────────────────────────────────────────────────────────
// { subjects: [...], topicsBySubject: { maths: [...], ... } } — drives the UI.
function listLibrary() {
  const topicsBySubject = {};
  for (const img of LIBRARY.images) {
    (topicsBySubject[img.subject] ||= new Set()).add(img.topic);
  }
  for (const s of Object.keys(topicsBySubject)) {
    topicsBySubject[s] = [...topicsBySubject[s]].sort();
  }
  return { subjects: LIBRARY.subjects, topicsBySubject };
}

// Throws an Error with a clear message if subject/topic aren't in the library.
function validateSelection(subject, topic) {
  const { subjects, topicsBySubject } = listLibrary();
  if (!subjects.includes(subject)) {
    throw new Error(`Subject "${subject}" not found. Available: ${subjects.join(', ')}`);
  }
  if (!topicsBySubject[subject].includes(topic)) {
    throw new Error(`Topic "${topic}" not found in ${subject}. Available: ${topicsBySubject[subject].join(', ')}`);
  }
}

// ── C. Image Matcher (V2: content-aware — scores captions vs. imageQuery) ───
const STOPWORDS = new Set(['the', 'a', 'an', 'of', 'and', 'or', 'in', 'on', 'to', 'for', 'with', 'at', 'by', 'is', 'are', 'this', 'that']);

function tokenize(text) {
  return new Set(
    String(text || '')
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter(t => t.length > 2 && !STOPWORDS.has(t))
  );
}

// How well an image matches a query: count of shared tokens between the query
// and the image's caption + keywords + tags (folder names). 0 if uncaptioned
// and nothing overlaps, which lets the round-robin fallback take over.
function scoreImage(img, queryTokens) {
  const imgTokens = tokenize([img.caption, (img.keywords || []).join(' '), (img.tags || []).join(' ')].join(' '));
  let score = 0;
  for (const t of queryTokens) if (imgTokens.has(t)) score++;
  return score;
}

// Best-scoring unused image in the pool for a query (null if nothing overlaps).
function bestLibraryMatch(pool, queryTokens, used) {
  let best = null, bestScore = -1;
  if (queryTokens.size) {
    for (const img of pool) {
      if (used.has(img.relpath)) continue;
      const s = scoreImage(img, queryTokens);
      if (s > bestScore) { best = img; bestScore = s; }
    }
  }
  return { best, bestScore };
}

// Round-robin fallback: next unused image, allowing reuse once exhausted.
function roundRobinPick(pool, used) {
  for (const img of pool) {
    if (!used.has(img.relpath)) { used.add(img.relpath); return img; }
  }
  return pool[0];
}

// Persist a newly fetched image into library.json. Re-reads first to minimize
// clobbering a concurrent writer (e.g. the captioning job).
function persistNewImage(entry) {
  try {
    const lib = JSON.parse(fs.readFileSync(LIBRARY_PATH, 'utf8'));
    if (!lib.images.some(i => i.relpath === entry.relpath)) {
      lib.images.push(entry);
      lib.count = lib.images.length;
      fs.writeFileSync(LIBRARY_PATH, JSON.stringify(lib, null, 2));
    }
  } catch (err) {
    console.log(`Could not persist new image: ${err.message}`);
  }
}

// Pick one image per slide. Uses a content match when strong enough; otherwise
// fetches a fresh Unsplash photo, caches it into the library, and uses that.
async function selectImages(slides, subject, topic, sourceImages = [], preset = null, {grade='primary school', lessonPurpose='lesson'} = {}) {
  const primary = primaryDesign.lessonPresentationStyle(preset, grade, lessonPurpose) === 'primary';
  // Use the strict picture policy, but keep the actual theme id for custom
  // art style and keep the original preset for slide layout and export.
  const picturePreset = primary && !primaryDesign.isPrimary(preset)
    ? { ...getPreset(preset?.id), design: 'primary' }
    : preset;
  const needsPictures = slides.some(s => primaryDesign.wantsPicture(s, picturePreset));
  let pool = LIBRARY.images.filter(img => img.subject === subject && img.topic === topic);
  const uploadedImages = (Array.isArray(sourceImages) ? sourceImages : [])
    .filter(img => img && img.relpath)
    .map(img => ({
      relpath: img.relpath,
      subject,
      topic,
      caption: img.caption || img.filename || 'Teacher uploaded source material',
      keywords: Array.isArray(img.keywords) ? img.keywords : Array.from(tokenize(`${img.caption || ''} ${img.filename || ''}`)),
      tags: Array.isArray(img.tags) ? img.tags : ['teacher-upload', 'source-material'],
      source: 'teacher-upload',
    }));
  if (uploadedImages.length) {
    pool = [...uploadedImages, ...pool.filter(img => !uploadedImages.some(up => up.relpath === img.relpath))];
  }

  // Brand-new subject/topic — fetch a starter set from Unsplash.
  // Wikimedia is intentionally excluded here: its unfiltered corpus returns
  // buildings, trams, portraits and other off-topic photos at generation time.
  // Teachers can still pull Wikimedia images via the picker ("Search the web").
  if (!pool.length && needsPictures && !primary) {
    const { addImages } = require('./admin-images');
    try {
      const count = Math.min(15, Math.max(8, slides.length + 2));
      const topicQuery = await rewriteImageQuery(`${topic.replace(/-/g,' ')} ${subject.replace(/-/g,' ')}`);
      const added = await addImages({ subject, topic, count, query: topicQuery, skipCaption: true });
      if (added.length) {
        addLibraryImages(added);
        pool = LIBRARY.images.filter(img => img.subject === subject && img.topic === topic);
      }
    } catch (err) {
      if (!primary) throw new Error(`Couldn't fetch images for "${subject} / ${topic}": ${err.message}`);
    }
  }
  // If the specific topic returned nothing (e.g. Unsplash had no results or all
  // downloads failed), fall back to any images from the same subject so the deck
  // can still be built rather than crashing.
  if (!pool.length) {
    pool = LIBRARY.images.filter(img => img.subject === subject);
    if (pool.length) console.log(`No images for "${topic}" — falling back to ${pool.length} images from subject "${subject}".`);
  }
  if (!pool.length && !primary) throw new Error(`No images available for "${subject} / ${topic}". Try a different topic.`);

  const used = new Set();
  const chosen = [];
  const { artworkForDeck, photoMatch, choosePhoto, usableStockPhoto } = require('./lesson-artwork');
  const usedPhotos = new Set();
  const artwork = primary
    ? await artworkForDeck({ slides, subject, topic, preset: picturePreset, grade, uploads: uploadedImages, library: LIBRARY.images, save: addLibraryImages })
    : new Map();
  for (const image of artwork.values()) used.add(image.relpath);

  for (const [slideIndex,slide] of slides.entries()) {
    if (artwork.has(slideIndex)) {
      chosen.push(artwork.get(slideIndex));
      continue;
    }
    if (slide.table?.rows?.length) { chosen.push({ relpath: '', source: 'native-table' }); continue; }
    // LLM asked for a labelled diagram, and it's not one of the curated ones →
    // generate (or reuse) an SVG diagram for any subject.
    if (slide.visual && slide.visual.type === 'diagram' && !detectLabelledDiagram(`${slide.title} ${slide.imageQuery || ''}`)) {
      const concept = (slide.visual.items || []).join(', ').trim() || slide.title;
      const reuse = findReusableImage({ subject, topic, query: concept, minScore: 3, source: 'svg-diagram', exclude: [...used] });
      if (reuse) { used.add(reuse.relpath); chosen.push(reuse); continue; }
      try {
        const { generateDiagram } = require('./svg-diagram');
        const entry = await generateDiagram({ subject, topic, concept });
        addLibraryImages([entry]); used.add(entry.relpath); chosen.push(entry); continue;
      } catch (err) {
        if (slide.alignment) throw new Error('A required lesson diagram could not be created. Retry the deck; a photo will not replace it.');
        console.log(`Diagram generation failed (${err.message}) — falling back to a photo.`);
        // fall through to normal image selection
      }
    }

    if (!primaryDesign.wantsPicture(slide, picturePreset)) { chosen.push({relpath:'',source:'text-only'}); continue; }
    if (primary && slide.picturePurpose === 'scene') {
      // A generic photograph could change the facts of a prediction task.
      if (slide.learnerTask?.required) throw new Error('This task needs a specific illustration. Review the task or retry the deck.');
      chosen.push({relpath:'',source:'text-only'});
      continue;
    }
    const photo = primary && slide.picturePurpose === 'photo';
    if (photo) {
      const match = photoMatch(uploadedImages, slide.imageQuery, used) || photoMatch(pool, slide.imageQuery, used);
      if (match && await usableStockPhoto(match)) {
        if (match.unsplashId) usedPhotos.add(match.unsplashId);
        used.add(match.relpath);
        chosen.push(match);
        continue;
      }
    }
    const queryTokens = tokenize(slide.imageQuery);
    const { best, bestScore } = photo ? {} : bestLibraryMatch(pool, queryTokens, used);

    if (!photo && best && bestScore >= (primary && best.source !== 'teacher-upload' ? 3 : MATCH_THRESHOLD)) {
      used.add(best.relpath);
      chosen.push(best);
      continue;
    }

    // Weak/no match → fetch a gap-filler from Unsplash.
    let fetched = null;
    if (slide.imageQuery) {
      const rewrittenQ = photo ? slide.imageQuery : await rewriteImageQuery(slide.imageQuery);
      console.log(`No strong match for "${slide.imageQuery}" → rewritten to "${rewrittenQ}" — fetching from Unsplash…`);
      fetched = await fetchUnsplashImage({ query: rewrittenQ, subject, topic, publicDir: MEDIA_DIR, choose: photo ? results => choosePhoto(results.filter(item => !usedPhotos.has(item.id)), rewrittenQ) : undefined });
    }
    if (photo && fetched && !await usableStockPhoto(fetched)) fetched = null;
    if (fetched) {
      if (fetched.unsplashId) usedPhotos.add(fetched.unsplashId);
      pool.push(fetched);
      LIBRARY.images.push(fetched); // self-heal: available to future slides/sessions in this process
      persistNewImage(fetched);
      used.add(fetched.relpath);
      chosen.push(fetched);
    } else {
      // No key, no result, or no query → fall back to the best/round-robin pick.
      if (primary) { chosen.push({relpath:'',source:'text-only'}); continue; }
      const pick = best || roundRobinPick(pool, used);
      used.add(pick.relpath);
      chosen.push(pick);
    }
  }

  return chosen;
}

// ── D. PPTX Assembler — distinct layout per slide type ─────────────────────
const SOFT = { accentSoft: 'FBEEDE', primarySoft: 'EAF1F8' };

// Rainbow bullet palette for multicolor (playful) presets.
const RAINBOW_PALETTE = ['E11D48', 'D97706', '16A34A', '2563EB', '7C3AED', 'DB2777'];
// Pastel slide backgrounds that cycle across content slides for multicolor presets.
const MC_PASTELS = ['FFF1F2', 'FFFBEB', 'F0FDF4', 'EFF6FF', 'FDF4FF', 'ECFDF5'];
// Accent blobs: semi-transparent corner decorations on multicolor slides.
const MC_BLOBS   = ['E11D48', 'D97706', '16A34A', '2563EB', '7C3AED'];

function bulletItems(bullets, t, thm, multicolor, sizeOverride) {
  thm = thm || THEME;
  const bulletSize = Number(sizeOverride) || t.bulletSize;
  return bullets.map((b, bi) => {
    if (t.playful && t.bulletEmojis) {
      return {
        text: `${t.bulletEmojis[bi % t.bulletEmojis.length]}  ${b}`,
        options: { color: t.bulletPalette[bi % t.bulletPalette.length], fontSize: bulletSize, bold: true, breakLine: true, paraSpaceAfter: t.paraSpaceAfter },
      };
    }
    const bulletColor = multicolor
      ? RAINBOW_PALETTE[bi % RAINBOW_PALETTE.length]
      : (t.colorful ? t.bulletPalette[bi % t.bulletPalette.length] : (t.bulletPalette[0] || thm.text));
    return {
      text: b,
      options: {
        bullet: { code: t.bulletGlyph },
        color: bulletColor,
        fontSize: bulletSize,
        bold: multicolor || t.colorful,
      },
    };
  });
}

function textLength(value) {
  return String(value == null ? '' : value).trim().length;
}

// The bullet box each layout renders into. Pagination runs before we know which
// render branch will be taken (that depends on runtime state), so each entry is
// the TIGHTEST box that layout can use — splitting on the worst case is safe.
// `cols` marks layouts that spread bullets across two boxes.
const BULLET_BOX = {
  task:      { w: 9, h: 3.9 },
  'primary-task': {w:9,h:3.35},
  'primary-text': {w:9,h:2.6},
  'primary-photo': {w:4.7,h:2.6},
  'primary-worked': {w:8.3,h:2.6},
  classic:   { w: 4.15, h: 2.6 },        // the alternating half-bleed variant
  split:     { w: 4.15, h: 2.6 },
  twocol:    { w: 4.15, h: 3.6, cols: 2 },
  minimal:   { w: 5.8,  h: 3.1 },
  fullbleed: { w: 9,    h: 1.6 },
  banner:    { w: 5.5,  h: 2.8 },
  sidebar:   { w: 4.5,  h: 3.0 },
  splash:    { w: 5.0,  h: 3.7 },
};

// Split a slide's bullets only when they can't fit even at the smallest size
// we're willing to shrink to — a slightly smaller bullet reads better than an
// extra slide, but neither beats text running off the deck.
function chunkBulletsForSlide(slide, t, layout) {
  const bullets = Array.isArray(slide.bullets) ? slide.bullets.filter(b => textLength(b)) : [];
  if (bullets.length <= 1) return [bullets];
  const box = BULLET_BOX[layout] || BULLET_BOX.classic;
  const minSize = Math.max(12, Math.round((Number(t && t.bulletSize) || 18) * BULLET_MIN_SCALE));
  const usableH = box.h * (box.cols || 1) - INSET_Y;
  const fits = list => bulletsHeightIn(list, t, box.w, minSize) <= usableH;
  if (fits(bullets)) return [bullets];

  const chunks = [];
  let current = [];
  for (const bullet of bullets) {
    if (current.length && !fits([...current, bullet])) {
      chunks.push(current);
      current = [bullet];
    } else {
      current.push(bullet);
    }
  }
  if (current.length) chunks.push(current);
  return chunks;
}


// Slide types that draw themselves. A title, an objectives card, an activity,
// a recap, a check and a video each have their own render branch and never
// read the layout — they are meant to look the same every time, because their
// job is to be recognisable. Only ordinary teaching slides take a layout, so
// only they advance the rhythm; otherwise an objectives card between two
// content slides would silently eat a beat and let the two match.
const SELF_STYLED_TYPES = new Set(['video', 'title', 'objectives', 'activity', 'recap', 'check']);
const usesLayout = slide => !SELF_STYLED_TYPES.has((slide && slide.type) || 'content');

// Which layout a slide renders in.
//
// Decided HERE, before pagination, because splitting bullets depends on the
// box the layout gives them — choosing the layout later would fit the text to
// one box and then draw it in another.
function layoutForSlide(slide, position, rhythm) {
  if (!slide) return rhythm[0];
  // Already decided on an earlier pass — assembleDeck paginates again, and it
  // must not re-deal the layouts the text was fitted to.
  if (slide._layout) return slide._layout;
  if (!usesLayout(slide)) return rhythm[0];

  return rhythm[position % rhythm.length];
}

function paginateSlides(slides, t, preset) {
  const rhythm = rhythmFor(preset);
  const primary = primaryDesign.isPrimary(preset);
  let position = 0;
  const out = [];
  (slides || []).forEach((slide, sourceIndex) => {
    // A previously recovered full-width page must keep its layout on repeat
    // pagination, including when the teacher edits its text.
    if(slide._taskText && !slide.table?.rows?.length){
      out.push(...paginateTextTask(slide).map(page=>({...page,_sourceIndex:sourceIndex})));
      return;
    }
    const teachingVisual=primary&&require('./classroom-visuals').displayVisual(slide);
    if(teachingVisual&&!teachingVisual.task&&teachingVisual.prompt.length>300){
      // Keep long explanations readable before the diagram, rather than
      // shrinking them or rejecting an otherwise valid generated lesson.
      const {youtube,...base}=slide;
      const explanation={...base,visual:{type:'none',items:[]},reveal:[],_layout:'primary-text'};
      out.push(...paginateSlides([explanation],t,preset).map(page=>({...page,_sourceIndex:sourceIndex})));
      out.push({...base,title:base.title+' — diagram',bullets:[],example:'',_layout:'primary-diagram',_overflowContinuation:true,_sourceIndex:sourceIndex});
      if(youtube)out.push({type:'video',title:youtube.title||'Lesson video',bullets:[],youtube,modelStage:slide.modelStage,modelStageLabel:slide.modelStageLabel,_sourceIndex:sourceIndex});
      return;
    }
    if(primary && (teachingVisual||slide.visual?.type==='illustration')){
      const {youtube,...base}=slide;out.push({...base,_layout:primaryDesign.primaryLayout(slide),_sourceIndex:sourceIndex});
      if(youtube)out.push({type:'video',title:youtube.title||'Lesson video',bullets:[],youtube,modelStage:slide.modelStage,modelStageLabel:slide.modelStageLabel,speakerNotes:`Teacher-reviewed video for: ${slide.title}`,_sourceIndex:sourceIndex});
      return;
    }
    if (slide.table?.rows?.length) {
      out.push({ ...slide, _layout: layoutForSlide(slide, position++, rhythm), _sourceIndex: sourceIndex });
      return;
    }
    if(slide.modelStage==='success_criteria'){
      const chunks=chunkBulletsForSlide(slide,{...t,playful:false,bulletSize:26,paraSpaceAfter:8},primary?'primary-task':'task');
      chunks.forEach((bullets,i)=>out.push({...slide,bullets,title:slide.title+(i?' (continued)':''),_layout:'task',_overflowContinuation:!!slide._overflowContinuation||i>0,_sourceIndex:sourceIndex}));return;
    }
    if(slide.learnerTask?.required){
      out.push(...paginateTextTask(slide).map(page=>({...page,_sourceIndex:sourceIndex})));
      return;
    }
    if (slide.type === 'video') {
      out.push({ ...slide, _layout: layoutForSlide(slide, position, rhythm), _sourceIndex: sourceIndex });
      return;
    }
    let layout = primary ? primaryDesign.primaryLayout(slide) : layoutForSlide(slide, position, rhythm);
    if (usesLayout(slide)) position++;
    const bullets = Array.isArray(slide.bullets) ? slide.bullets : [];
    const canSplit = ['content', 'objectives', 'activity', 'recap', 'check'].includes(slide.type || 'content') && bullets.length > 1;
    if (!canSplit) {
      const { youtube, ...baseSlide } = slide || {};
      out.push({ ...baseSlide, _layout: layout, _sourceIndex: sourceIndex });
      if (youtube) {
        out.push({
          _layout: rhythm[0],
          type: 'video',
          title: youtube.title || 'Lesson video',
          bullets: [],
          youtube,
          modelStage: slide.modelStage || null,
          modelStageLabel: slide.modelStageLabel || null,
          modelLabel: slide.modelLabel || null,
          speakerNotes: `Teacher-reviewed video for: ${slide.title || 'this slide'}`,
          _sourceIndex: sourceIndex,
        });
      }
      return;
    }
    let chunks = chunkBulletsForSlide(slide, t, layout);
    // Keep a planned step together when a wider existing layout can fit it.
    // Legacy decks retain their established pagination and theme rhythm.
    if (slide.alignment && chunks.length > 1) { layout='twocol'; chunks=chunkBulletsForSlide(slide,t,layout); }
    chunks.forEach((chunk, idx) => {
      const continued = idx > 0;
      out.push({
        ...slide,
        title: continued && !/\(continued\)$/i.test(slide.title || '') ? `${slide.title || 'Slide'} (continued)` : slide.title,
        bullets: chunk,
        example: idx === chunks.length - 1 ? slide.example : '',
        youtube: idx === 0 ? slide.youtube : null,
        shortcuts: idx === 0 ? slide.shortcuts : null,
        worked: idx === 0 ? slide.worked : null,
        visual: idx === 0 ? slide.visual : null,
        layoutHint: continued || chunks.length > 1 ? 'TEXT_HEAVY' : slide.layoutHint,
        // Continuations keep their parent's layout: they were split to fit it.
        _layout: layout,
        _overflowContinuation: !!slide._overflowContinuation || continued,
        _sourceIndex: sourceIndex,
      });
    });
    if (slide.youtube) {
      out.push({
        type: 'video',
        title: slide.youtube.title || 'Lesson video',
        bullets: [],
        youtube: slide.youtube,
        modelStage: slide.modelStage || null,
        modelStageLabel: slide.modelStageLabel || null,
        modelLabel: slide.modelLabel || null,
        speakerNotes: `Teacher-reviewed video for: ${slide.title || 'this slide'}`,
        _sourceIndex: sourceIndex,
      });
    }
  });
  return out;
}

// ── Title fitting ──────────────────────────────────────────────────────────
// A long title wrapped to more lines than its box is tall used to overflow
// downward and collide with the bullets below it (worst in the narrow 4.15"
// half-bleed column, and made worse by the " (continued)" suffix pagination
// appends). We can't rely on the renderer's autofit — Google Slides ignores
// normAutofit on import — so the size we write must genuinely fit. Estimate
// the wrapped line count and step the font down until it does.
// Real Arial Bold advance widths, measured from the font and packed as base36
// thousandths-of-an-em for ASCII 32..126. Every preset uses Arial — which
// Google Slides has built in, so there's no substitution drift to account for.
// A uniform average is not good enough here: wrapping is word-based, so wide
// capitals and long unbreakable words ("Improvement", "(continued)") decide the
// line count, and averaging silently under-counts lines on exactly those titles.
const ARIAL_BOLD_W = '7q99d6fgfgopk26m9999atg87q997q7qfgfgfgfgfgfgfgfgfgfg9999g8g8g8gzr3k2k2k2k2ijgzlmk27qfgk2gzn5k2lmijlmk2ijgzk2ijq8ijijgz997q99g8fg99fggzfggzfg99gzgz7q7qfg7qopgzgzgzgzatfg99gzfglmfgfgdwat7satg8';
const ARIAL_BOLD_EXTRA = { 'é': 556, 'á': 556, 'í': 278, 'ó': 611, 'ú': 611, 'ñ': 611, 'ç': 556, 'à': 556, 'è': 556, 'ü': 611, 'ö': 611, 'ä': 556, '–': 556, '—': 1000, '’': 278, '‘': 278, '“': 500, '”': 500, '…': 1000 };
const TITLE_LINE_EM = 1.2; // line height in em (Arial's natural 1.15, rounded up)
// DrawingML default text insets, which pptxgenjs does not override: 0.1" left
// and right, 0.05" top and bottom. The usable area is smaller than the box, so
// sizing against the raw w/h silently overflows by up to 0.1" vertically.
const INSET_X = 0.2, INSET_Y = 0.1;

// Advance width of one character, in em.
function charEm(ch) {
  const code = ch.codePointAt(0);
  if (code >= 32 && code <= 126) return parseInt(ARIAL_BOLD_W.substr((code - 32) * 2, 2), 36) / 1000;
  if (ARIAL_BOLD_EXTRA[ch]) return ARIAL_BOLD_EXTRA[ch] / 1000;
  if (code >= 0x2190) return 1.2; // arrows, symbols and emoji render ~full-width
  return 0.55;
}
const textEm = str => [...str].reduce((sum, ch) => sum + charEm(ch), 0);

// Word-wrap exactly as a renderer would: break between words, and only split a
// word when it alone is wider than the line. `leadEm` reserves room on the
// first line for a marker that isn't part of the text (a bullet glyph/emoji).
function wrappedLineCount(text, widthIn, fontSize, leadEm = 0) {
  const maxEm = (widthIn * 72) / fontSize; // usable width expressed in em
  const words = String(text || '').split(/\s+/).filter(Boolean);
  if (!words.length) return 1;
  const spaceEm = charEm(' ');
  let lines = 1, cur = leadEm;
  for (const word of words) {
    const w = textEm(word);
    if (cur === 0) cur = w;
    else if (cur + spaceEm + w <= maxEm) cur += spaceEm + w;
    else { lines++; cur = w; }
    while (cur > maxEm) { lines++; cur -= maxEm; } // word wider than a full line
  }
  return lines;
}

// ── Bullet fitting ─────────────────────────────────────────────────────────
// Bullet sizing used to be a character-count heuristic with magic numbers that
// never looked at the box, the font size or how the text actually wraps — so
// long bullets in the narrow half-bleed column ran clean off the slide. Measure
// them the same way titles are measured, and prefer shrinking over splitting.
const BULLET_MIN_SCALE = 0.7; // never shrink bullets below this share of base

// Width of the marker in front of each bullet, in em: an emoji plus its two
// trailing spaces on playful themes, otherwise the glyph's hanging indent.
function bulletPrefixEm(t) {
  return (t && t.playful && t.bulletEmojis) ? 1.2 + 2 * charEm(' ') : 1.1;
}

// Height in inches the whole bullet list needs inside a box of this width.
// `leadEm` overrides the marker width for lists that use their own (the
// numbered objectives list, the arrow/tick glyphs on activity and recap).
function bulletsHeightIn(bullets, t, widthIn, fontSize, leadEm) {
  const usableW = Math.max(0.5, widthIn - INSET_X);
  const gapIn = (Number(t && t.paraSpaceAfter) || 0) / 72;
  const lead = leadEm != null ? leadEm : bulletPrefixEm(t);
  let total = 0;
  bullets.forEach((b, i) => {
    total += (wrappedLineCount(b, usableW, fontSize, lead) * fontSize * TITLE_LINE_EM) / 72;
    if (i < bullets.length - 1) total += gapIn;
  });
  return total;
}

function fitBulletSize(bullets, t, widthIn, heightIn, baseSize, leadEm) {
  const usableH = Math.max(0.2, heightIn - INSET_Y);
  const floor = Math.max(12, Math.round(baseSize * BULLET_MIN_SCALE));
  for (let size = baseSize; size > floor; size--) {
    if (bulletsHeightIn(bullets, t, widthIn, size, leadEm) <= usableH) return size;
  }
  return floor;
}

// Text activities share one measured full-width layout in both themes.
// Budget the real height of each editable text box, including hard line
// breaks, and reserve space for explicit answers before laying out the task.
const TASK_TOP = 1.6, TASK_BOTTOM = 5.08, TASK_WIDTH = 9;
const TASK_MIN = 18, TASK_GAP = .06;
function taskTextPlan(slide) {
  const bullets = (slide.bullets || []).filter(b => textLength(b));
  const answers = require('./classroom-visuals').revealText(slide);
  const answerHeight = answers.length > 1 ? 1.05 : .68;
  const bottom = TASK_BOTTOM - (answers.length ? answerHeight + .15 : 0);
  for (let size = 26; size >= TASK_MIN; size--) {
    let y = TASK_TOP;
    const rows = bullets.map((value,i) => {
      const lines = String(value).split(/\r?\n/).reduce((n,line) =>
        n + wrappedLineCount(line,TASK_WIDTH - INSET_X,size,0),0);
      const h = lines * size * TITLE_LINE_EM / 72 + .08;
      const row = {value,x:.5,y,w:TASK_WIDTH,h,size,bold:i===0};
      y += h + TASK_GAP;
      return row;
    });
    if (y - TASK_GAP <= bottom + 1e-8) return {rows,answers,answerHeight};
  }
  return null;
}

function paginateTextTask(slide) {
  // Keep secondary teacher-authored text rather than silently losing it when
  // the activity is promoted to the full-width text design.
  const bullets = [...(slide.bullets || [])];
  for (const value of [slide.subtitle,slide.example]) if (textLength(value) && !bullets.includes(value)) bullets.push(value);
  const base = {...slide,bullets,subtitle:'',example:'',_layout:'task',_taskText:true,pictureMode:'hide'};
  if (taskTextPlan(base)) return [base];
  // Use larger full-width text rather than discarding problem data or making
  // pupils read tiny text. Preserve each supplied item as a whole if possible.
  const lines = base.bullets.filter(b => textLength(b)).map(String);
  const question = lines[0] || '';
  const answers = require('./classroom-visuals').revealText(base);
  const fits = (bullets,reveal=[]) => !!taskTextPlan({...base,bullets,reveal});
  const groups = [];
  let current = [];
  const append = line => {
    if (current.length && !fits([...current,line])) {
      groups.push(current); current=[];
    }
    if (fits([line])) {current.push(line);return;}
    // An individual teacher-edited paragraph can exceed a whole page.
    // Partition at whitespace, falling back to characters for a long token.
    let rest=line;
    while(rest.length) {
      let lo=1,hi=rest.length;
      while(lo<hi) {
        const mid=Math.ceil((lo+hi)/2);
        if(fits([rest.slice(0,mid)])) lo=mid; else hi=mid-1;
      }
      let end=lo;
      if (end<rest.length) {
        const boundary=rest.slice(0,end).search(/\s+\S*$/);
        if(boundary>0) end=boundary;
        // Never split a UTF-16 surrogate pair.
        if(/[\uD800-\uDBFF]/.test(rest[end-1]) && end>1) end--;
      }
      const part=rest.slice(0,end);
      if(current.length) groups.push(current);
      current=[part];
      rest=rest.slice(end);
    }
  };
  // Keep the whole question with every group of stimuli when possible.
  const repeatQuestion=slide.learnerTask?.required && lines.length>1 && question && lines.slice(1).every(line=>fits([question,line]));
  if(repeatQuestion) {
    current=[question];
    for(const line of lines.slice(1)) {
      if(!fits([...current,line])) {groups.push(current);current=[question];}
      current.push(line);
    }
  } else {
    lines.forEach(append);
  }
  if(current.length) groups.push(current);
  // When the problem fits without its answer, keep it together. If answers
  // cannot fit alongside the final group, reveal them on a separate page.
  if(answers.length && !fits(groups.at(-1)||[],answers)) {
    groups.push([]);
  }
  return groups.map((bullets,i)=>({
    ...base,
    title: (slide.title || 'Activity') + (groups.length > 1
      ? (i ? ' (continued ' : ' (')+(i+1)+'/'+groups.length+')' : ''),
    bullets,
    _overflowContinuation:!!base._overflowContinuation||i>0,
    reveal:i===groups.length-1?answers:[],
    speakerNotes:slide.speakerNotes,
    ...(i>0?{youtube:null}:{}),
  }));
}

// Marker widths for the slide types that build their own bullet runs.
const LEAD_NUMBERED = 1.4; // "1.  "
const LEAD_GLYPH = 1.1;    // ▶ / ✓ plus its hanging indent

// Every bullet block goes through here so none can overflow its box.
function addBullets(slide, bullets, t, thm, multicolor, opts) {
  const size = fitBulletSize(bullets, t, opts.w, opts.h, opts.fontSize);
  slide.addText(bulletItems(bullets, t, thm, multicolor, size), { ...opts, fontSize: size });
}

// Largest size at or below baseSize whose wrapped text fits the box, never
// going below floorSize.
function fitToBox(text, widthIn, heightIn, baseSize, floorSize) {
  const usableW = Math.max(0.5, widthIn - INSET_X);
  const usableH = Math.max(0.2, heightIn - INSET_Y);
  for (let size = baseSize; size > floorSize; size--) {
    if ((wrappedLineCount(text, usableW, size) * size * TITLE_LINE_EM) / 72 <= usableH) return size;
  }
  return floorSize;
}

function fitTitleSize(text, widthIn, heightIn, baseSize) {
  return fitToBox(text, widthIn, heightIn, baseSize, Math.max(14, Math.round(baseSize * 0.55))); // legible from the back
}

// The "Example" card. Same treatment as titles and bullets: at a young grade's
// size a normal-length example wrapped to three lines and spilled out of its
// rounded card. Supporting text, so it may shrink a little further than a title.
function addExample(slide, text, opts, runColor) {
  const label = 'Example  ';
  const body = String(text || '');
  const size = fitToBox(label + body, opts.w, opts.h, opts.fontSize, Math.max(11, Math.round(opts.fontSize * 0.6)));
  slide.addText([
    { text: label, options: { bold: true, color: opts.accent } },
    { text: body, options: { color: runColor } },
  ], { ...opts, accent: undefined, fontSize: size });
}

// Every slide title goes through here so none can overflow its box.
function addTitle(slide, text, opts) {
  slide.addText(text, { ...opts, fontSize: fitTitleSize(text, opts.w, opts.h, opts.fontSize), fit: 'shrink' });
}

function addTitleBar(pptx, slide, title, t, accent, thm) {
  thm = thm || THEME;
  addTitle(slide, title, { x: 0.5, y: 0.35, w: 9, h: 0.9, fontFace: thm.font, fontSize: t.titleSize, bold: true, color: thm.primary });
}

function drawShortcuts(pptx, slide, shortcuts, accent, thm) {
  thm = thm || THEME;
  const list = shortcuts.slice(0, 6);
  const startY = 2.25, rowH = Math.min(0.74, (5.15 - startY) / Math.max(list.length, 1));
  list.forEach((sc, i) => {
    const y = startY + i * rowH, capY = y + (rowH - 0.5) / 2;
    slide.addText(sc.action, { x: 0.7, y, w: 3.1, h: rowH, fontFace: thm.font, fontSize: 18, bold: true, color: thm.text, valign: 'middle' });
    let x = 4.05;
    const keys = String(sc.keys).split('+').map(k => k.trim()).filter(Boolean);
    keys.forEach((k, ki) => {
      if (ki > 0) { slide.addText('+', { x, y, w: 0.3, h: rowH, fontFace: thm.font, fontSize: 18, bold: true, color: '9AA5B1', align: 'center', valign: 'middle' }); x += 0.34; }
      const kw = Math.max(0.62, 0.42 + 0.16 * k.length);
      slide.addShape(pptx.ShapeType.roundRect, { x, y: capY, w: kw, h: 0.5, fill: { color: 'F1F3F7' }, line: { color: 'C7D0DC', width: 1.25 }, rectRadius: 0.07, shadow: { type: 'outer', blur: 4, offset: 2, angle: 90, color: 'AEB7C4', opacity: 0.55 } });
      slide.addText(k, { x, y: capY, w: kw, h: 0.5, fontFace: thm.font, fontSize: 15, bold: true, color: '2B3645', align: 'center', valign: 'middle' });
      x += kw + 0.16;
    });
  });
}

function drawWorked(pptx, slide, worked, accent, thm) {
  thm = thm || THEME;
  const steps = (worked.steps || []).slice(0, 6);
  if (worked.task) slide.addText(worked.task, { x: 0.6, y: 1.62, w: 8.9, h: 0.5, fontFace: thm.font, fontSize: 17, bold: true, italic: true, color: '6B7280' });
  const startY = 2.32, rowH = Math.min(0.64, (5.2 - startY) / Math.max(steps.length, 1));
  steps.forEach((st, i) => {
    const y = startY + i * rowH, badgeY = y + (rowH - 0.42) / 2;
    slide.addShape(pptx.ShapeType.ellipse, { x: 0.7, y: badgeY, w: 0.42, h: 0.42, fill: { color: accent }, line: { type: 'none' } });
    slide.addText(String(i + 1), { x: 0.7, y: badgeY, w: 0.42, h: 0.42, fontFace: thm.font, fontSize: 14, bold: true, color: 'FFFFFF', align: 'center', valign: 'middle' });
    slide.addText(st, { x: 1.36, y, w: 8.0, h: rowH, fontFace: thm.font, fontSize: 15.5, color: thm.text, valign: 'middle' });
  });
}

function renderSlide(pptx, slideData, imgPath, t, idx = 0, state = { photoN: 0 }, preset = null) {
  // Derive theme colours, layout variant, and multicolor flag from the preset.
  const thm = preset || THEME;
  const soft = preset ? { accentSoft: preset.soft, primarySoft: preset.soft } : SOFT;
  // The layout pagination fitted this slide's text to (see layoutForSlide).
  const layout = slideData._layout || (preset && preset.layout) || 'classic';
  const multicolor = !!(preset && preset.multicolor);

  const slide = pptx.addSlide();
  slide.background = { color: thm.bg };
  const accent = t.accent;
  const tableReveal = slideData.table?.rows?.length && require('./classroom-visuals').revealText(slideData).length;
  // Classic themes never had a native table answer tray. Retain the editable
  // table and explicitly timed reveal using the same colours and fonts.
  const nativePreset = primaryDesign.isPrimary(preset) ? preset : tableReveal ? {...thm,headingFont:thm.font,highlight:thm.soft,design:'primary'} : null;
  if (nativePreset && primaryDesign.renderPrimarySlide({pptx,slide,s:slideData,imgPath,preset:nativePreset,index:idx,fitTitleSize,fitBulletSize,bulletsHeightIn,taskTextPlan,theme:t})) return;
  if (slideData.table?.rows?.length) {
    slide.addNotes(slideData.speakerNotes || '');
    const table = slideData.table;
    const tableFit = require('./lesson-slide-table').tableLayout(table);
    if (table.headers.length < 2 || table.headers.length > 4 || table.rows.length > 8 || table.rows.some(row => row.length !== table.headers.length)) throw new Error('The slide table needs 2–4 columns with matching rows.');
    addTitle(slide, slideData.title, { x: .5, y: .35, w: 9, h: .8, fontFace: thm.font, fontSize: Math.min(30,t.titleSize), bold: true, color: thm.primary });
    const rows = [table.headers.map(text => ({ text, options: { bold: true, color: 'FFFFFF', fill: thm.primary } })), ...table.rows.map(row => row.map(text => ({ text, options: { color: thm.primary } })))];
    slide.addTable(rows, { x: .5, y: 1.35, w: 9, h: 3.1, colW: Array(table.headers.length).fill(9/table.headers.length), rowH: tableFit.rowH, fontFace: thm.font, fontSize: tableFit.fontSize, margin: .08, border: { type: 'solid', color: 'C9D4DF', pt: 1 }, fill: thm.bg, valign: 'mid', autoPage: false });
    const caption = [table.caption, ...(slideData.bullets || [])].filter(Boolean).join(' ');
    if (caption) slide.addText(caption, { x: .55, y: 4.7, w: 8.9, h: .75, fontFace: thm.font, fontSize: 14, color: thm.primary, breakLine: false });
    return;
  }

  const imgSource = slideData.youtube && slideData.youtube.thumbnailData
    ? { data: slideData.youtube.thumbnailData }
    : (imgPath ? { path: imgPath } : null);
  const modelNote = slideData.modelLabel && slideData.modelLabel !== 'Standard lesson'
    ? `Teaching model: ${slideData.modelLabel}${slideData.modelStageLabel ? `\nLesson stage: ${slideData.modelStageLabel}` : ''}\n\n`
    : '';
  slide.addNotes(modelNote + (slideData.speakerNotes || ''));
  // Imported decks (teacher's own slides) carry no photo — skip the image
  // placement so the layout still renders as clean text instead of crashing.
  const addImg = (opts) => {
    if (!imgSource) return;
    const { path: _path, data: _data, ...rest } = opts;
    slide.addImage({ ...imgSource, ...rest });
  };

  if (slideData._taskText) {
    const plan=taskTextPlan(slideData);
    addTitle(slide,slideData.type==='objectives'||slideData.modelStage==='success_criteria'?String(slideData.title||'Learning objectives').toUpperCase():slideData.title,{x:.5,y:.35,w:9,h:.9,fontFace:thm.font,fontSize:t.titleSize,bold:true,color:thm.primary,...(plan.answers.length?{objectName:'ls-primary-design'}:{})});
    plan.rows.forEach(({value,x,y,w,h,size,bold},i)=>slide.addText(value,{
      x,y,w,h,fontSize:size,fontFace:thm.font,color:thm.text,bold,margin:0,valign:'top',objectName:'ls-reveal-'+(i+1)+'-task'
    }));
    plan.answers.forEach((answer,i)=>slide.addText(answer,{
      x:.5,y:5.1-plan.answerHeight+i*plan.answerHeight/plan.answers.length,w:9,h:plan.answerHeight/plan.answers.length,
      fontSize:18,fontFace:thm.font,bold:true,color:thm.primary,margin:0,fit:'shrink',objectName:'ls-reveal-'+(plan.rows.length+i+1)+'-answer'
    }));
    return;
  }
  if(slideData.learnerTask?.required||slideData.modelStage==='success_criteria'){
    addTitle(slide,slideData.modelStage==='success_criteria'?slideData.title.toUpperCase():slideData.title,{x:0.5,y:0.3,w:9,h:0.85,fontFace:thm.font,fontSize:t.titleSize,bold:true,color:thm.primary});
    addBullets(slide,slideData.bullets,{...t,playful:false,bulletSize:26,paraSpaceAfter:8},thm,multicolor,{x:0.5,y:1.3,w:9,h:3.9,fontFace:thm.font,fontSize:26,valign:'top',paraSpaceAfter:8});
    return;
  }
  switch (slideData.type) {
    case 'video': {
      slide.background = { color: 'FFF7F7' };
      slide.addText('LESSON VIDEO', { x: 0.55, y: 0.34, w: 8.9, h: 0.34, fontFace: thm.font, fontSize: 13, bold: true, color: 'B42318', charSpacing: 2 });
      addTitle(slide, slideData.title || (slideData.youtube && slideData.youtube.title) || 'Lesson video', { x: 0.55, y: 0.66, w: 8.9, h: 0.44, fontFace: thm.font, fontSize: 20, bold: true, color: thm.primary });
      addYoutubeMedia(pptx, slide, slideData.youtube, thm);
      break;
    }
    case 'title': {
      addImg({ path: imgPath, x: 0, y: 0, w: 10, h: 5.625, sizing: { type: 'cover', w: 10, h: 5.625 } });
      slide.addShape(pptx.ShapeType.rect, { x: 0, y: 3.6, w: 10, h: 2.025, fill: { color: thm.primary, transparency: 15 } });
      addTitle(slide, slideData.title, { x: 0.5, y: 3.75, w: 9, h: 0.9, fontFace: thm.font, fontSize: 40, bold: true, color: 'FFFFFF' });
      const subtitle = slideData.modelLabel && slideData.modelLabel !== 'Standard lesson'
        ? `${slideData.subtitle || ''} · ${slideData.modelLabel}`
        : (slideData.subtitle || '');
      slide.addText(subtitle, { x: 0.5, y: 4.65, w: 9, h: 0.6, fontFace: thm.font, fontSize: 18, color: 'FFFFFF' });
      break;
    }
    case 'objectives': {
      slide.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: 5.4, h: 5.625, fill: { color: thm.primary } });
      slide.addText(String(slideData.title || 'Learning objectives').toUpperCase(), { x: 0.5, y: 0.6, w: 4.4, h: 0.5, fontFace: thm.font, fontSize: 15, bold: true, color: soft.accentSoft, charSpacing: 2 });
      // Pagination can split a list across slides but never within one bullet,
      // so a single long objective still needs to shrink to fit.
      const objSize = fitBulletSize(slideData.bullets, t, 4.5, 3.8, Math.max(16, t.bulletSize - 2), LEAD_NUMBERED);
      slide.addText(
        slideData.bullets.map((b, i) => ({ text: `${i + 1}.  ${b}`, options: { color: 'FFFFFF', fontSize: objSize, paraSpaceAfter: 14, breakLine: true } })),
        { x: 0.5, y: 1.4, w: 4.5, h: 3.8, fontFace: thm.font, valign: 'top' }
      );
      addImg({ path: imgPath, x: 5.4, y: 0, w: 4.6, h: 5.625, sizing: { type: 'cover', w: 4.6, h: 5.625 } });
      break;
    }
    case 'activity': {
      slide.background = { color: soft.accentSoft };
      slide.addText('YOUR TURN', { x: 0.5, y: 0.45, w: 9, h: 0.4, fontFace: thm.font, fontSize: 14, bold: true, color: accent, charSpacing: 3 });
      addTitle(slide, slideData.title || 'Activity', { x: 0.5, y: 0.85, w: 9, h: 0.8, fontFace: thm.font, fontSize: t.titleSize, bold: true, color: thm.primary });
      const actSize = fitBulletSize(slideData.bullets, t, 5, 3.3, t.bulletSize, LEAD_GLYPH);
      slide.addText(
        slideData.bullets.map((b) => ({ text: b, options: { bullet: { code: '25B6' }, color: thm.text, fontSize: actSize, paraSpaceAfter: t.paraSpaceAfter } })),
        { x: 0.5, y: 1.9, w: 5, h: 3.3, fontFace: thm.font, valign: 'top' }
      );
      addImg({ path: imgPath, x: 5.8, y: 1.9, w: 3.7, h: 3.2, sizing: { type: 'cover', w: 3.7, h: 3.2 }, rounding: true });
      break;
    }
    case 'recap': {
      slide.background = { color: soft.primarySoft };
      addTitleBar(pptx, slide, slideData.title || 'Recap', t, accent, thm);
      const recapSize = fitBulletSize(slideData.bullets, t, 5, 3.6, t.bulletSize, LEAD_GLYPH);
      slide.addText(
        slideData.bullets.map(b => ({ text: b, options: { bullet: { code: '2713' }, color: thm.text, fontSize: recapSize, paraSpaceAfter: t.paraSpaceAfter } })),
        { x: 0.5, y: 1.5, w: 5, h: 3.6, fontFace: thm.font, valign: 'top' }
      );
      addImg({ path: imgPath, x: 5.8, y: 1.4, w: 3.7, h: 3.5, sizing: { type: 'cover', w: 3.7, h: 3.5 } });
      break;
    }
    case 'check': {
      slide.addText('QUICK CHECK', { x: 0.5, y: 0.4, w: 9, h: 0.4, fontFace: thm.font, fontSize: 14, bold: true, color: accent, charSpacing: 3 });
      addTitle(slide, slideData.title, { x: 0.5, y: 0.85, w: 9, h: 0.9, fontFace: thm.font, fontSize: t.titleSize, bold: true, color: thm.primary });
      addBullets(slide, slideData.bullets, t, thm, multicolor, { x: 0.5, y: 2.05, w: 5, h: 3.1, fontFace: thm.font, fontSize: t.bulletSize, valign: 'top', paraSpaceAfter: t.paraSpaceAfter });
      placeVisual(pptx, slide, slideData, imgSource, accent, { x: 5.8, y: 1.9, w: 3.7, h: 3.2 });
      break;
    }
    default: { // content
      const v = slideData.visual;
      const hasFraction = parseFraction(slideData.example) || parseFraction(slideData.title) || parseFraction(slideData.imageQuery);

      // Multicolor (playful preset): cycle pastel slide backgrounds + corner blob decorations.
      if (multicolor) {
        slide.background = { color: MC_PASTELS[idx % MC_PASTELS.length] };
        slide.addShape(pptx.ShapeType.ellipse, { x: 8.4, y: -0.9, w: 2.4, h: 2.4, fill: { color: MC_BLOBS[(idx + 2) % MC_BLOBS.length], transparency: 80 }, line: { type: 'none' } });
        slide.addShape(pptx.ShapeType.ellipse, { x: -0.9, y: 4.2, w: 2.0, h: 2.0, fill: { color: MC_BLOBS[(idx + 1) % MC_BLOBS.length], transparency: 83 }, line: { type: 'none' } });
      }

      // Curated labelled diagram → hero layout (layout-agnostic; content drives it).
      const labelledKey = detectLabelledDiagram(`${slideData.title} ${slideData.imageQuery || ''} ${slideData.example || ''}`);
      if (!hasFraction && labelledKey && (!slideData.alignment || slideData.visual?.type === 'diagram')) {
        slide.addText('LABELLED DIAGRAM', { x: 0.5, y: 0.4, w: 9, h: 0.4, fontFace: thm.font, fontSize: 14, bold: true, color: accent, charSpacing: 3 });
        addTitle(slide, slideData.title, { x: 0.5, y: 0.85, w: 9, h: 0.9, fontFace: thm.font, fontSize: t.titleSize, bold: true, color: thm.primary });
        drawLabelledDiagram(pptx, slide, labelledKey, accent);
        break;
      }

      // Generated SVG diagram → hero.
      if (slideData.visual && slideData.visual.type === 'diagram') {
        slide.addText('DIAGRAM', { x: 0.5, y: 0.4, w: 9, h: 0.4, fontFace: thm.font, fontSize: 14, bold: true, color: accent, charSpacing: 3 });
        addTitle(slide, slideData.title, { x: 0.5, y: 0.85, w: 9, h: 0.9, fontFace: thm.font, fontSize: t.titleSize, bold: true, color: thm.primary });
        addImg({ path: imgPath, x: 1.25, y: 1.9, w: 7.5, h: 3.55, sizing: { type: 'contain', w: 7.5, h: 3.55 } });
        break;
      }
      // Keyboard shortcuts → keycap layout.
      if (Array.isArray(slideData.shortcuts) && slideData.shortcuts.length) {
        slide.addText('SHORTCUTS', { x: 0.5, y: 0.4, w: 9, h: 0.4, fontFace: thm.font, fontSize: 14, bold: true, color: accent, charSpacing: 3 });
        addTitle(slide, slideData.title, { x: 0.5, y: 0.85, w: 9, h: 0.9, fontFace: thm.font, fontSize: t.titleSize, bold: true, color: thm.primary });
        if (slideData.example) slide.addText(slideData.example, { x: 0.5, y: 1.62, w: 9, h: 0.5, fontFace: thm.font, fontSize: 15, italic: true, color: '6B7280' });
        drawShortcuts(pptx, slide, slideData.shortcuts, accent, thm);
        break;
      }
      // Worked example → numbered steps.
      if (slideData.worked && Array.isArray(slideData.worked.steps) && slideData.worked.steps.length) {
        slide.addText('WORKED EXAMPLE', { x: 0.5, y: 0.4, w: 9, h: 0.4, fontFace: thm.font, fontSize: 14, bold: true, color: accent, charSpacing: 3 });
        addTitle(slide, slideData.title, { x: 0.5, y: 0.85, w: 9, h: 0.9, fontFace: thm.font, fontSize: t.titleSize, bold: true, color: thm.primary });
        drawWorked(pptx, slide, slideData.worked, accent, thm);
        break;
      }
      // Diagram-led: steps/cycle/numberline.
      const isFlow = v && (v.type === 'steps' || v.type === 'cycle') && Array.isArray(v.items) && v.items.length >= 2;
      const isLine = v && v.type === 'numberline' && Array.isArray(v.items) && v.items.length >= 3;
      if (!hasFraction && (isFlow || isLine)) {
        const kicker = isLine ? 'NUMBER LINE' : (v.type === 'cycle' ? 'THE CYCLE' : 'STEP BY STEP');
        slide.addText(kicker, { x: 0.5, y: 0.4, w: 9, h: 0.4, fontFace: thm.font, fontSize: 14, bold: true, color: accent, charSpacing: 3 });
        addTitle(slide, slideData.title, { x: 0.5, y: 0.85, w: 9, h: 0.9, fontFace: thm.font, fontSize: t.titleSize, bold: true, color: thm.primary });
        const caption = slideData.example || (slideData.bullets && slideData.bullets[0]) || '';
        if (caption) slide.addText(caption, { x: 0.5, y: 1.8, w: 9, h: 0.6, fontFace: thm.font, fontSize: 16, italic: true, align: 'center', color: '6B7280' });
        let drew = false;
        if (isLine) {
          const [a, b, s, mk] = v.items.map(Number);
          drew = drawNumberLine(pptx, slide, { start: a, end: b, step: s, mark: v.items[3] != null ? mk : null, x: 0.9, y: 2.7, w: 8.2, accent });
        }
        if (!drew && isFlow) drawStepsHorizontal(pptx, slide, { items: v.items, x: 0.5, y: 2.9, w: 9, h: 2.2, accent, isCycle: v.type === 'cycle' });
        else if (!drew && !isFlow) {
          addImg({ path: imgPath, x: 3.15, y: 2.7, w: 3.7, h: 2.5, sizing: { type: 'cover', w: 3.7, h: 2.5 } });
        }
        break;
      }

      // ── Layout variant: fullbleed — image fills slide, text on dark overlay ──
      if (layout === 'fullbleed') {
        addImg({ path: imgPath, x: 0, y: 0, w: 10, h: 5.625, sizing: { type: 'cover', w: 10, h: 5.625 } });
        slide.addShape(pptx.ShapeType.rect, { x: 0, y: 2.6, w: 10, h: 3.025, fill: { color: '000000', transparency: 30 }, line: { type: 'none' } });
        addTitle(slide, slideData.title, { x: 0.5, y: 2.75, w: 9, h: 0.9, fontFace: thm.font, fontSize: t.titleSize, bold: true, color: 'FFFFFF' });
        addBullets(slide, slideData.bullets, t, thm, multicolor, { x: 0.5, y: 3.75, w: 9, h: 1.6, fontFace: thm.font, fontSize: Math.max(13, t.bulletSize - 2), valign: 'top', paraSpaceAfter: 4 });
        if (slideData.example) {
          addExample(slide, slideData.example, { x: 0.5, y: 5.18, w: 9, h: 0.32, fontFace: thm.font, fontSize: Math.max(11, t.bulletSize - 5), valign: 'middle', italic: true, accent }, 'E2E8F0');
        }
        break;
      }

      // ── Layout variant: twocol — two-column bullets, no image ─────────────
      if (layout === 'twocol') {
        slide.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: 10, h: 1.15, fill: { color: thm.soft }, line: { type: 'none' } });
        addTitle(slide, slideData.title, { x: 0.5, y: 0.12, w: 9, h: 0.9, fontFace: thm.font, fontSize: t.titleSize, bold: true, color: thm.primary });
        const half = Math.ceil(slideData.bullets.length / 2);
        addBullets(slide, slideData.bullets.slice(0, half), t, thm, multicolor, { x: 0.5, y: 1.3, w: 4.15, h: 3.6, fontFace: thm.font, fontSize: t.bulletSize, valign: 'top', paraSpaceAfter: t.paraSpaceAfter });
        slide.addShape(pptx.ShapeType.rect, { x: 4.85, y: 1.4, w: 0.05, h: 3.4, fill: { color: accent, transparency: 50 }, line: { type: 'none' } });
        addBullets(slide, slideData.bullets.slice(half), t, thm, multicolor, { x: 5.1, y: 1.3, w: 4.4, h: 3.6, fontFace: thm.font, fontSize: t.bulletSize, valign: 'top', paraSpaceAfter: t.paraSpaceAfter });
        if (slideData.example) {
          slide.addShape(pptx.ShapeType.roundRect, { x: 0.5, y: 5.0, w: 9, h: 0.4, fill: { color: thm.soft }, line: { type: 'none' }, rectRadius: 0.06 });
          addExample(slide, slideData.example, { x: 0.65, y: 5.02, w: 8.7, h: 0.36, fontFace: thm.font, fontSize: Math.max(11, t.bulletSize - 5), valign: 'middle', italic: true, accent }, thm.text);
        }
        break;
      }

      // ── Layout variant: sidebar — colored left panel, content right ────────
      if (layout === 'sidebar') {
        slide.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: 1.9, h: 5.625, fill: { color: thm.primary }, line: { type: 'none' } });
        slide.addShape(pptx.ShapeType.rect, { x: 0.25, y: 0.35, w: 1.4, h: 0.09, fill: { color: accent }, line: { type: 'none' } });
        slide.addShape(pptx.ShapeType.ellipse, { x: 0.2, y: 2.4, w: 1.5, h: 1.5, fill: { color: accent, transparency: 78 }, line: { type: 'none' } });
        addTitle(slide, slideData.title, { x: 2.15, y: 0.3, w: 7.6, h: 0.9, fontFace: thm.font, fontSize: t.titleSize, bold: true, color: thm.primary });
        addBullets(slide, slideData.bullets, t, thm, multicolor, { x: 2.15, y: 1.35, w: 4.5, h: 3.0, fontFace: thm.font, fontSize: t.bulletSize, valign: 'top', paraSpaceAfter: t.paraSpaceAfter });
        placeVisual(pptx, slide, slideData, imgSource, accent, { x: 6.85, y: 1.0, w: 2.85, h: 3.8 });
        if (slideData.example) {
          slide.addShape(pptx.ShapeType.roundRect, { x: 2.15, y: 4.5, w: 7.6, h: 0.85, fill: { color: thm.soft }, line: { type: 'none' }, rectRadius: 0.08 });
          addExample(slide, slideData.example, { x: 2.3, y: 4.55, w: 7.3, h: 0.75, fontFace: thm.font, fontSize: Math.max(12, t.bulletSize - 4), valign: 'middle', italic: true, accent }, thm.text);
        }
        break;
      }

      // ── Layout variant: splash — full-width colored hero, content below ────
      if (layout === 'splash') {
        slide.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: 10, h: 2.05, fill: { color: thm.primary }, line: { type: 'none' } });
        addTitle(slide, slideData.title, { x: 0.5, y: 0.2, w: 9, h: 1.65, fontFace: thm.font, fontSize: Math.min(t.titleSize + 4, 36), bold: true, color: 'FFFFFF', valign: 'middle' });
        slide.addShape(pptx.ShapeType.rect, { x: 0, y: 2.0, w: 10, h: 0.1, fill: { color: accent }, line: { type: 'none' } });
        addBullets(slide, slideData.bullets, t, thm, multicolor, { x: 0.5, y: 2.3, w: 5.5, h: 2.8, fontFace: thm.font, fontSize: t.bulletSize, valign: 'top', paraSpaceAfter: t.paraSpaceAfter });
        addImg({ path: imgPath, x: 6.2, y: 2.2, w: 3.6, h: 3.0, sizing: { type: 'cover', w: 3.6, h: 3.0 }, rounding: true });
        if (slideData.example) {
          slide.addShape(pptx.ShapeType.roundRect, { x: 0.5, y: 5.1, w: 5.5, h: 0.38, fill: { color: thm.soft }, line: { type: 'none' }, rectRadius: 0.06 });
          addExample(slide, slideData.example, { x: 0.65, y: 5.12, w: 5.2, h: 0.34, fontFace: thm.font, fontSize: Math.max(11, t.bulletSize - 5), valign: 'middle', italic: true, accent }, thm.text);
        }
        break;
      }

      // ── Layout variant: banner — colored full-width header bar ──────────────
      if (layout === 'banner') {
        slide.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: 10, h: 1.25, fill: { color: thm.primary }, line: { type: 'none' } });
        addTitle(slide, slideData.title, { x: 0.5, y: 0.15, w: 9, h: 0.95, fontFace: thm.font, fontSize: t.titleSize, bold: true, color: 'FFFFFF' });
        addBullets(slide, slideData.bullets, t, thm, multicolor, { x: 0.5, y: 1.45, w: 5.0, h: 3.7, fontFace: thm.font, fontSize: t.bulletSize, valign: 'top', paraSpaceAfter: t.paraSpaceAfter });
        placeVisual(pptx, slide, slideData, imgSource, accent, { x: 5.8, y: 1.45, w: 3.8, h: 3.7 });
        if (slideData.example) {
          slide.addShape(pptx.ShapeType.roundRect, { x: 0.5, y: 5.1, w: 5.0, h: 0.38, fill: { color: soft.accentSoft }, line: { type: 'none' }, rectRadius: 0.06 });
          addExample(slide, slideData.example, { x: 0.65, y: 5.12, w: 4.7, h: 0.34, fontFace: thm.font, fontSize: Math.max(11, t.bulletSize - 5), valign: 'middle', italic: true, accent }, thm.text);
        }
        break;
      }

      // ── Layout variant: split — always half-bleed photo ─────────────────────
      if (layout === 'split') {
        const imageLeft = idx % 2 === 0;
        const img = imageLeft ? { x: 0, y: 0, w: 4.9, h: 5.625 } : { x: 5.1, y: 0, w: 4.9, h: 5.625 };
        addImg({ path: imgPath, ...img, sizing: { type: 'cover', w: img.w, h: img.h } });
        const tx = imageLeft ? 5.35 : 0.5;
        addTitle(slide, slideData.title, { x: tx, y: 0.6, w: 4.15, h: 1.0, fontFace: thm.font, fontSize: t.titleSize, bold: true, color: thm.primary });
        addBullets(slide, slideData.bullets, t, thm, multicolor, { x: tx, y: 1.85, w: 4.15, h: 2.6, fontFace: thm.font, fontSize: t.bulletSize, valign: 'top', paraSpaceAfter: t.paraSpaceAfter });
        if (slideData.example) {
          slide.addShape(pptx.ShapeType.roundRect, { x: tx, y: 4.5, w: 4.15, h: 0.85, fill: { color: soft.accentSoft }, line: { type: 'none' }, rectRadius: 0.08 });
          addExample(slide, slideData.example, { x: tx + 0.15, y: 4.55, w: 3.85, h: 0.75, fontFace: thm.font, fontSize: Math.max(12, t.bulletSize - 4), valign: 'middle', italic: true, accent }, thm.text);
        }
        break;
      }

      // ── Layout variant: minimal — clean typography, accent underline ─────────
      if (layout === 'minimal') {
        addTitle(slide, slideData.title, { x: 0.5, y: 0.4, w: 8.5, h: 0.85, fontFace: thm.font, fontSize: t.titleSize, bold: true, color: thm.primary });
        slide.addShape(pptx.ShapeType.rect, { x: 0.5, y: 1.32, w: 2.0, h: 0.07, fill: { color: accent }, line: { type: 'none' } });
        addBullets(slide, slideData.bullets, t, thm, multicolor, { x: 0.5, y: 1.55, w: 5.8, h: 3.1, fontFace: thm.font, fontSize: t.bulletSize, valign: 'top', paraSpaceAfter: t.paraSpaceAfter });
        if (slideData.example) {
          addExample(slide, slideData.example, { x: 0.5, y: 4.85, w: 5.8, h: 0.55, fontFace: thm.font, fontSize: Math.max(12, t.bulletSize - 4), valign: 'middle', italic: true, accent }, thm.text);
        }
        addImg({ path: imgPath, x: 6.55, y: 1.5, w: 3.2, h: 3.7, sizing: { type: 'cover', w: 3.2, h: 3.7 }, rounding: true });
        break;
      }

      // ── Classic / dark layout — image right (or half-bleed alternating) ─────
      const imageLeft = slideData.side === 'left';
      const textX = imageLeft ? 4.7 : 0.5;
      const imgX = imageLeft ? 0.4 : 5.8;

      if (!hasFraction && !t.playful && slideData.layoutHint !== 'TEXT_HEAVY' && (state.photoN++ % 2 === 1)) {
        const img = imageLeft ? { x: 0, y: 0, w: 4.9, h: 5.625 } : { x: 5.1, y: 0, w: 4.9, h: 5.625 };
        addImg({ path: imgPath, ...img, sizing: { type: 'cover', w: img.w, h: img.h } });
        const tx = imageLeft ? 5.35 : 0.5;
        addTitle(slide, slideData.title, { x: tx, y: 0.6, w: 4.15, h: 1.0, fontFace: thm.font, fontSize: t.titleSize, bold: true, color: thm.primary });
        addBullets(slide, slideData.bullets, t, thm, multicolor, { x: tx, y: 1.85, w: 4.15, h: 2.6, fontFace: thm.font, fontSize: t.bulletSize, valign: 'top', paraSpaceAfter: t.paraSpaceAfter });
        if (slideData.example) {
          slide.addShape(pptx.ShapeType.roundRect, { x: tx, y: 4.5, w: 4.15, h: 0.85, fill: { color: soft.accentSoft }, line: { type: 'none' }, rectRadius: 0.08 });
          addExample(slide, slideData.example, { x: tx + 0.15, y: 4.55, w: 3.85, h: 0.75, fontFace: thm.font, fontSize: Math.max(12, t.bulletSize - 4), valign: 'middle', italic: true, accent }, thm.text);
        }
        break;
      }
      if (t.playful) {
        slide.background = { color: t.pastels[idx % t.pastels.length] };
        slide.addShape(pptx.ShapeType.ellipse, { x: 8.8, y: -0.7, w: 2, h: 2, fill: { color: accent, transparency: 86 }, line: { type: 'none' } });
        slide.addShape(pptx.ShapeType.ellipse, { x: -0.6, y: 4.5, w: 1.7, h: 1.7, fill: { color: thm.primary, transparency: 90 }, line: { type: 'none' } });
      }

      // Content-driven layout: the LLM flagged this slide as self-explanatory
      // (a dense list / vocabulary / facts) — skip the image, give the text
      // the full width instead of squeezing it into the narrow default column.
      if (slideData.layoutHint === 'TEXT_HEAVY') {
        addTitle(slide, slideData.title, { x: 0.5, y: 0.35, w: 9, h: 0.9, fontFace: thm.font, fontSize: t.titleSize, bold: true, color: thm.primary });
        addBullets(slide, slideData.bullets, t, thm, multicolor, { x: 0.5, y: 1.45, w: 9, h: 2.9, fontFace: thm.font, fontSize: t.bulletSize, valign: 'top', paraSpaceAfter: t.paraSpaceAfter });
        if (slideData.example) {
          slide.addShape(pptx.ShapeType.roundRect, { x: 0.5, y: 4.6, w: 9, h: 0.75, fill: { color: soft.accentSoft }, line: { type: 'none' }, rectRadius: 0.08 });
          addExample(slide, slideData.example, { x: 0.65, y: 4.65, w: 8.7, h: 0.65, fontFace: thm.font, fontSize: Math.max(12, t.bulletSize - 4), valign: 'middle', italic: true, accent }, thm.text);
        }
        break;
      }

      addTitle(slide, slideData.title, { x: 0.5, y: 0.35, w: 9, h: 0.9, fontFace: thm.font, fontSize: t.titleSize, bold: true, color: thm.primary });
      addBullets(slide, slideData.bullets, t, thm, multicolor, { x: textX, y: 1.45, w: 4.9, h: 2.9, fontFace: thm.font, fontSize: t.bulletSize, valign: 'top', paraSpaceAfter: t.paraSpaceAfter });
      if (slideData.example) {
        slide.addShape(pptx.ShapeType.roundRect, { x: textX, y: 4.5, w: 4.9, h: 0.85, fill: { color: soft.accentSoft }, line: { type: 'none' }, rectRadius: 0.08 });
        addExample(slide, slideData.example, { x: textX + 0.15, y: 4.55, w: 4.6, h: 0.75, fontFace: thm.font, fontSize: Math.max(12, t.bulletSize - 4), valign: 'middle', italic: true, accent }, thm.text);
      }
      placeVisual(pptx, slide, slideData, imgSource, accent, { x: imgX, y: 1.35, w: 3.9, h: 4.0 });
    }
  }
}

function assembleDeck(slides, images, gradeTheme, preset) {
  const thm = preset || THEME;
  const pptx = new pptxgen();
  pptx.layout = 'LAYOUT_16x9'; // 10 x 5.625 in
  pptx.defineSlideMaster({ title: 'LESSONCOPE', background: { color: thm.bg } });
  const state = { photoN: 0 };
  const pages = paginateSlides(slides, gradeTheme, preset);
  pages.forEach((slideData, idx) => {
    const img = images[slideData._sourceIndex != null ? slideData._sourceIndex : idx];
    renderSlide(pptx, slideData, img && (slideData.visual?.type === 'diagram' || primaryDesign.wantsPicture(slideData, preset)) ? resolveMedia(img.relpath) : null, gradeTheme, idx, state, preset);
  });
  return pptx;
}

// Repair layout omissions deterministically, without regenerating the approved
// lesson or weakening its ZIP validation. Ordinary text and native, editable
// text diagrams can be represented as a full-width teaching card. Keep native
// tables, externally supplied images, videos and protected tests intact.
function recoverTeachingLayout(deck, error) {
  if (error?.code !== 'slide_teaching_content_missing' || !error.slideIndexes?.length) return null;
  const theme = gradeProfile(deck.grade).theme, preset = getPreset(deck.presetId);
  const pages = paginateSlides(deck.slides,theme,preset);
  const failed = new Set(error.slideIndexes);
  let changed = false;
  const repaired = [], images = [];
  for (const [i,page] of pages.entries()) {
    const image = deck.images[page._sourceIndex ?? i];
    const { _sourceIndex, ...slide } = page;
    if (!failed.has(i)) { repaired.push(slide); images.push(image); continue; }
    if (slide.assessmentProtected || slide.assessmentPhaseType || slide.table?.rows?.length ||
      ['title','video'].includes(slide.type) || ['diagram','illustration','numberline'].includes(slide.visual?.type)) return null;
    // Include every authored learner-facing text field. Never copy the private
    // learnerTask.answer or notes into learner text. Preserve reveal timing.
    const bullets = [...(slide.bullets || [])];
    const extra = [slide.subtitle,slide.example,slide.worked?.task,...(slide.worked?.steps||[]),
      ...(slide.shortcuts||[]).map(s=>[s.action,s.keys].filter(Boolean).join(': ')),
      ...(['steps','cycle','compare','concept'].includes(slide.visual?.type)?slide.visual.items||[]:[])];
    for (const value of extra) if (textLength(value) && !bullets.includes(value)) bullets.push(value);
    const full = {...slide,bullets,subtitle:'',example:'',worked:null,shortcuts:null,visual:null,
      _taskText:true,_layout:'task',pictureMode:'hide'};
    for (const card of paginateTextTask(full)) {repaired.push(card);images.push(null);}
    changed = true;
  }
  return changed ? {...deck,slides:repaired,images} : null;
}

// Check actual PowerPoint bytes; a bad layout gets one local repair attempt.
// Unrelated structural/notes failures still block the export, as before.
async function validatedDeck({slides,images,grade,presetId}, toBuffer) {
  let deck = {slides,images,grade,presetId};
  let pptx = rebuildDeck(deck), buffer = await toBuffer(pptx);
  const {validateAlignedExport} = require('./lesson-deck-export');
  try {validateAlignedExport(buffer,deck);}
  catch(error) {
    const recovered = recoverTeachingLayout(deck,error);
    if (!recovered) throw error;
    deck = recovered;
    pptx = rebuildDeck(deck); buffer = await toBuffer(pptx);
    validateAlignedExport(buffer,deck);
  }
  return {...deck,pptx,buffer};
}

// ── Pipeline orchestrator (reusable by CLI and server) ─────────────────────
// Returns { pptx, slides }. Caller decides how to output (writeFile / buffer).
const slugify = s => String(s || '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

async function buildDeck({ subject, topic, slideCount = 4, grade = 'middle school', tone = 'clear and engaging', focus = '', objectives = '', lessonPlanText = '', sourceMaterialText = '', sourceImages = [], teachingModelId = 'standard', extras = {}, skipAssemble = false, presetId = null }) {
  subject = slugify(subject);
  topic = slugify(topic);
  if (!subject || !topic) throw new Error('Subject and topic are required.');
  slideCount = Math.min(20, Math.max(1, parseInt(slideCount, 10) || 4));
  // Note: no validateSelection here — unknown subjects/topics are allowed and
  // their images are fetched on demand in selectImages().

  const preset = getPreset(presetId);
  const profile = gradeProfile(grade);
  const presentationStyle = primaryDesign.lessonPresentationStyle(preset, grade, extras.lessonPurpose);
  const slides = await generateContent(subject, topic, slideCount, grade, tone, focus, { objectives, lessonPlanText, sourceMaterialText, teachingModelId, ...extras, presentationStyle });
  const safeSlides = paginateSlides(slides, profile.theme, preset).map(({ _sourceIndex, ...slide }) => slide);
  // For an opted-in text demonstration avoid a redundant stock-photo lookup.
  // Keep uploads, explicit picture choices and lessons outside the pilot untouched.
  let imageSlides = safeSlides;
  if (extras.teachingAnimations && !sourceImages?.length && !presentationStyle && (!extras.lessonPurpose || extras.lessonPurpose === 'lesson')) {
    const plans = require('./teaching-layout').automaticPlans({slides:safeSlides,subject,grade,presetId,teachingModelId,lessonPurpose:extras.lessonPurpose,assessmentDraft:extras.assessmentDraft});
    const native = new Set(plans.map(p=>p.index));
    imageSlides = safeSlides.map((s,i)=>native.has(i) && !s.pictureMode && s.layoutHint==='TEXT_HEAVY' ? {...s,pictureMode:'hide'} : s);
  }
  const images = await selectImages(imageSlides, subject, topic, sourceImages, preset, {grade,lessonPurpose:extras.lessonPurpose});
  const aligned = safeSlides.some(s => s.alignment || s.learnerTask?.required);
  if (skipAssemble && !aligned) return { slides: safeSlides, images, band: profile.band, preset };
  if (aligned) {
    const checked = await validatedDeck({slides:safeSlides,images,grade,presetId},pptx=>pptx.write({outputType:'nodebuffer'}));
    return { ...(skipAssemble?{}:{pptx:checked.pptx}), slides:checked.slides, images:checked.images, band:profile.band, preset };
  }
  const pptx = assembleDeck(safeSlides, images, profile.theme, preset);
  if (skipAssemble) return { slides: safeSlides, images, band: profile.band, preset };
  return { pptx, slides: safeSlides, images, band: profile.band, preset };
}

// ── CLI entrypoint (only when run directly, not when imported) ──────────────
async function main() {
  const fs = require('fs');
  const args = process.argv.slice(2);
  if (args.length < 2) {
    console.log('\nUsage: node generate.js <subject> <topic> [slideCount] [grade]');
    console.log('Example: node generate.js maths fractions');
    console.log('Example: node generate.js maths fractions 6 "grade 4"');
    console.log(`\nSubjects: ${LIBRARY.subjects.join(', ')}`);
    return;
  }
  const subject = args[0].toLowerCase();
  const topic = args[1].toLowerCase();
  const slideCount = Math.max(1, parseInt(args[2], 10) || 4);
  const grade = args[3] || 'middle school';

  console.log(`Generating: ${subject} / ${topic} (${slideCount} content slides, grade: ${grade})`);
  const { pptx, slides, band } = await buildDeck({ subject, topic, slideCount, grade });

  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  const outPath = path.join(OUTPUT_DIR, `${subject}-${topic}.pptx`);
  const { animateBuffer } = require('./animate-pptx');
  fs.writeFileSync(outPath, animateBuffer(await pptx.write({ outputType: 'nodebuffer' }), band));
  const contentCount = slides.filter(s => s.type === 'content').length;
  console.log(`\nDone -> ${outPath}`);
  console.log(`Slides: ${slides.length} (title + objectives + ${contentCount} content + activity + recap)`);
}

// Reassemble a deck from already-chosen slides + images (no LLM call) — used by
// the editable preview when the teacher edits text or swaps images.
function rebuildDeck({ slides, images, grade, presetId = null }) {
  const theme = gradeProfile(grade).theme;
  const preset = getPreset(presetId);
  return assembleDeck(slides, images, theme, preset);
}

// Find an existing saved image good enough to reuse for a concept (so we don't
// re-fetch or re-generate something we already have). Optionally restrict to a
// source (e.g. only reuse a prior 'ai-generated' image for an AI request).
function findReusableImage({ subject, topic, query, minScore = 3, source = null, exclude = [], illustrationStyle = null }) {
  const ex = new Set(exclude);
  const qt = tokenize(query);
  if (!qt.size) return null;
  let best = null, bestScore = minScore - 1;
  for (const img of LIBRARY.images) {
    if (img.subject !== subject || img.topic !== topic) continue;
    if (source && img.source !== source) continue;
    if (illustrationStyle && img.illustrationStyle !== illustrationStyle) continue;
    if (ex.has(img.relpath)) continue;
    const s = scoreImage(img, qt);
    if (s > bestScore) { best = img; bestScore = s; }
  }
  return best;
}

// Pick a different library image for a slide (for the "swap image" button).
// Best caption match among unused images, excluding ones already in the deck.
function alternativeImage({ subject, topic, imageQuery, exclude = [] }) {
  const excludeSet = new Set(exclude);
  const pool = LIBRARY.images.filter(i => i.subject === subject && i.topic === topic && !excludeSet.has(i.relpath));
  if (!pool.length) return null;
  const queryTokens = tokenize(imageQuery);
  let best = pool[0], bestScore = -1;
  for (const img of pool) {
    const s = scoreImage(img, queryTokens);
    if (s > bestScore) { best = img; bestScore = s; }
  }
  return best;
}

const imageInfo = img => ({ relpath: img.relpath, image: '/' + img.relpath, caption: img.caption || '', source: img.source || 'library', credit: img.credit || null });

// Stock-first image search for the picker: rank the whole library by how well
// the query matches each image's caption/keywords/tags, lightly boosting the
// lesson's own subject/topic. Empty query → show this subject's images.
function searchLibrary({ q, subject, topic, limit = 24 }) {
  const qt = tokenize(q || '');
  const scored = [];
  for (const img of LIBRARY.images) {
    let s = qt.size ? scoreImage(img, qt) : 0;
    if (subject && img.subject === subject) s += 0.5;
    if (topic && img.topic === topic) s += 1;
    if (qt.size === 0) { if (!(subject && img.subject === subject)) continue; }
    else if (s <= 0) continue;
    scored.push({ img, s });
  }
  scored.sort((a, b) => b.s - a.s);
  return scored.slice(0, limit).map(x => imageInfo(x.img));
}

// Look up a single library image by its relpath (for "set this image").
function getLibraryImage(relpath) {
  return LIBRARY.images.find(i => i.relpath === relpath) || null;
}

// Admin: append newly-fetched images to the in-memory library + persist to disk
// so they're matchable immediately (no server restart).
function addLibraryImages(entries) {
  for (const e of entries) LIBRARY.images.push(e);
  LIBRARY.count = LIBRARY.images.length;
  LIBRARY.subjects = [...new Set(LIBRARY.images.map(i => i.subject))].sort();
  try { fs.writeFileSync(LIBRARY_PATH, JSON.stringify(LIBRARY, null, 2)); } catch (err) { console.log('library persist failed:', err.message); }
  return LIBRARY.images.length;
}

// Admin: per-subject/topic counts + how many are captioned.
function libraryStats() {
  const bySubject = {};
  for (const img of LIBRARY.images) {
    (bySubject[img.subject] ||= {});
    const t = (bySubject[img.subject][img.topic] ||= { count: 0, captioned: 0 });
    t.count++;
    if (img.caption) t.captioned++;
  }
  return { total: LIBRARY.images.length, captioned: LIBRARY.images.filter(i => i.caption).length, bySubject };
}

// Return all images for a specific subject/topic (for the admin browse view).
function getLibraryByTopic(subject, topic) {
  return LIBRARY.images.filter(i => i.subject === subject && i.topic === topic);
}

// Return images added within the last `days` days, newest first.
function recentLibraryImages(days = 7) {
  const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
  return LIBRARY.images
    .filter(i => i.addedAt && new Date(i.addedAt).getTime() >= cutoff)
    .sort((a, b) => new Date(b.addedAt) - new Date(a.addedAt));
}

// Remove one image from the in-memory library and persist the change.
function removeLibraryImage(relpath) {
  const idx = LIBRARY.images.findIndex(i => i.relpath === relpath);
  if (idx === -1) return false;
  LIBRARY.images.splice(idx, 1);
  LIBRARY.count = LIBRARY.images.length;
  LIBRARY.subjects = [...new Set(LIBRARY.images.map(i => i.subject))].sort();
  try { fs.writeFileSync(LIBRARY_PATH, JSON.stringify(LIBRARY, null, 2)); } catch (err) { console.log('library persist failed:', err.message); }
  return true;
}

module.exports = { buildDeck, rebuildDeck, validatedDeck, paginateSlides, layoutForSlide, usesLayout, alternativeImage, findReusableImage, searchLibrary, getLibraryImage, listLibrary, validateSelection, selectImages, addLibraryImages, libraryStats, getLibraryByTopic, recentLibraryImages, removeLibraryImage };

if (require.main === module) {
  main().catch(err => {
    console.error('Generation failed:', err.message);
    process.exit(1);
  });
}
