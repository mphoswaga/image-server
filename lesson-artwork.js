// Plan the whole deck before spending generation calls. A repeated brief shares
// one result. An upload belongs only to the current lesson.
const { createHash } = require("node:crypto");
const { wantsPicture } = require("./primary-slide-design");
const { resolveMedia } = require("./media");

const generic = new Set(
  "the and with for from this that photo photograph real image illustration lesson classroom children showing".split(
    " ",
  ),
);
function words(value) {
  return new Set(
    (
      String(value || "")
        .toLowerCase()
        .match(/[\p{L}\p{N}]+/gu) || []
    ).filter((w) => w.length > 1 && !generic.has(w)),
  );
}

function relevance(query, description, strict = false) {
  const requested = words(query);
  const available = words(description);
  // Photo queries lead with the subject. "Mount Fuji summit" shares two
  // words with "Mount Everest summit" but must not pass on that basis.
  if (strict && [...requested].slice(0,2).some(word => !available.has(word))) return 0;
  let matches = 0;
  for (const word of requested) if (available.has(word)) matches++;
  // Generic pairs like "computer input" cannot stand in for a specific device.
  const required = strict ? Math.min(requested.size, Math.max(3, Math.ceil(requested.size * 0.75))) : Math.min(2, requested.size);
  return matches >= required ? matches : 0;
}

function photoMatch(pool, query, used, strict = true) {
  let best,
    score = 0;
  for (const image of pool) {
    if (
      used.has(image.relpath) ||
      ["ai-generated", "svg-diagram", "gif"].includes(image.source)
    )
      continue;
    const value = relevance(
      query,
      [image.caption, ...(image.keywords || [])].join(" "), strict,
    );
    if (value > score && resolveMedia(image.relpath)) {
      best = image;
      score = value;
    }
  }
  return best;
}

function choosePhoto(results, query) {
  let best,
    score = 0;
  for (const photo of results) {
    const description = [
      photo.description,
      photo.alt_description,
      ...(photo.tags || []).map((t) => t.title),
    ].join(" ");
    const value = relevance(query, description, true);
    if (value > score) {
      score = value;
      best = photo;
    }
  }
  return best;
}

// Only automatic stock selections are screened. Preserve explicit teacher uploads.
async function usableStockPhoto(image) {
  if (!image || image.source === "teacher-upload") return Boolean(image);
  const path = resolveMedia(image.relpath);
  if (!path) return false;
  try {
    const photo = require("sharp")(path, { limitInputPixels: 40_000_000 });
    const {width, height, format} = await photo.metadata();
    if (!["jpeg","png","webp","avif","heif"].includes(format) ||
        Math.min(width,height) < 180 || Math.max(width,height) > 5 * Math.min(width,height)) return false;
    const pixels = await photo.flatten({background:"white"}).resize(64,64,{fit:"fill"}).greyscale().raw().toBuffer();
    return Math.max(...pixels) - Math.min(...pixels) >= 16;
  } catch {
    return false;
  }
}

async function artworkForDeck({
  slides,
  subject,
  topic,
  preset,
  grade,
  uploads,
  library,
  save,
}) {
  const artwork = new Map();
  const pending = new Map();
  const used = new Set();
  const priority = (slide) =>
    slide.learnerTask?.required ? 0 : slide.type === "title" ? 2 : 1;
  const targets = slides
    .map((slide, index) => ({ slide, index }))
    .filter(
      ({ slide }) =>
        wantsPicture(slide, preset) &&
        slide.picturePurpose !== "photo" &&
        (slide.type === "title" ||
          slide.picturePurpose === "scene" ||
          slide.visual?.type === "illustration"),
    )
    .sort((a, b) => priority(a.slide) - priority(b.slide));
  for (const { slide, index } of targets) {
    const concept =
      (slide.visual?.type === "illustration" &&
        slide.visual.items?.join(" ").trim()) ||
      slide.imageQuery;
    if (!concept) continue;
    const supplied =
      photoMatch(uploads, concept, used, false) ||
      photoMatch(uploads, slide.imageQuery, used);
    if (supplied) {
      artwork.set(index, supplied);
      used.add(supplied.relpath);
      continue;
    }
    const key = createHash("sha256")
      .update(JSON.stringify([preset.id, grade, subject, topic, concept]))
      .digest("hex");
    const existing = library.find(
      (img) => img.illustrationKey === key && resolveMedia(img.relpath),
    );
    if (existing) {
      artwork.set(index, existing);
      continue;
    }
    if (!pending.has(key)) pending.set(key, { key, concept, indices: [] });
    pending.get(key).indices.push(index);
  }

  async function make({ key, concept, indices }) {
    try {
      const entry = await require("./ai-image").generateImage({
        subject,
        topic,
        concept,
        grade,
        presetId: preset.id,
      });
      entry.illustrationKey = key;
      save([entry]);
      for (const index of indices) artwork.set(index, entry);
    } catch (error) {
      throw new Error(
        "A lesson illustration could not be created. Your plan is saved; please try again. " +
          error.message,
      );
    }
  }
  if (!process.env.OPENAI_API_KEY) return artwork;
  const jobs = [...pending.values()].slice(0, 3);
  for (let i = 0; i < jobs.length; i += 2)
    await Promise.all(jobs.slice(i, i + 2).map(make));
  return artwork;
}
module.exports = { artworkForDeck, photoMatch, choosePhoto, usableStockPhoto };
