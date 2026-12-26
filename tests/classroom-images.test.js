const { test, mock, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "ls-classroom-images-"));
process.env.DATA_DIR = dataDir;
process.env.OPENAI_API_KEY = "test-key-not-sent";
process.env.OPENAI_IMAGE_MODEL = "gpt-image-1";
const PNG =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
let requests = [],
  response = { data: [{ b64_json: PNG }] };
mock.method(require("../ai-client"), "client", () => ({
  images: {
    generate: async (request) => {
      requests.push(request);
      return response;
    },
  },
}));
const { generateImage, model } = require("../ai-image");
after(() => {
  mock.restoreAll();
  fs.rmSync(dataDir, { recursive: true, force: true });
});

test("retired image configuration migrates and the illustration survives in persistent media", async () => {
  const image = await generateImage({
    subject: "ICT",
    topic: "Algorithms",
    concept: "A child beside a messy bedroom.",
    grade: "Grade 3",
    presetId: "primary-discovery",
  });
  assert.equal(model, "gpt-image-2.5-flare");
  assert.equal(requests.length, 1);
  assert.equal(requests[0].output_format, "png");
  assert.equal(requests[0].response_format, undefined);
  assert.match(requests[0].prompt, /gouache/);
  assert.equal(image.source, "ai-generated");
  assert.deepEqual(
    fs.readFileSync(require("../media").resolveMedia(image.relpath)),
    Buffer.from(PNG, "base64"),
  );
});

test("an empty image response fails clearly instead of invoking a retired fallback", async () => {
  response = { data: [] };
  const before = requests.length;
  await assert.rejects(
    generateImage({
      subject: "ICT",
      topic: "Algorithms",
      concept: "A tidy bedroom.",
    }),
    /returned no image/,
  );
  assert.equal(requests.length, before + 1);
});

test("a relevant teacher picture takes priority over buying new artwork", async () => {
  const { selectImages } = require("../generate"),
    { mediaWriteDir } = require("../media");
  fs.writeFileSync(
    path.join(mediaWriteDir("test-art"), "room.png"),
    Buffer.from(PNG, "base64"),
  );
  const before = requests.length;
  const images = await selectImages(
    [
      {
        type: "title",
        title: "Tidy the bedroom",
        imageQuery: "toys scattered bedroom",
      },
    ],
    "ICT",
    "Algorithms",
    [{ relpath: "test-art/room.png", caption: "toys scattered bedroom" }],
    require("../slide-presets").getPreset("primary-discovery"),
    { grade: "Grade 3" },
  );
  assert.equal(images[0].relpath, "test-art/room.png");
  assert.equal(requests.length, before);
});

test("image cost uses reported text and image tokens", () => {
  const { costFor } = require("../usage");
  assert.equal(
    costFor("gpt-4.1", { promptTokens: 1000, completionTokens: 1000 }),
    0.01,
  );
  assert.equal(
    costFor("gpt-image-2.5-flare", {
      images: 1,
      imageUsage: {
        input_tokens_details: { text_tokens: 100, image_tokens: 50 },
        output_tokens: 2000,
      },
    }),
    0.0609,
  );
});

test("The photo search favours the named place and rejects unrelated scenery", () => {
  const { choosePhoto } = require("../lesson-artwork");
  const photos = [
    { description: "A mountain in Canada" },
    { alt_description: "Mount Everest summit at sunrise" },
  ];
  assert.equal(choosePhoto(photos, "Mount Everest summit"), photos[1]);
  assert.equal(choosePhoto(photos, "volcanic eruption"), undefined);
  assert.equal(choosePhoto([{description:"Mount Fuji summit"}], "Mount Everest summit"), undefined);
});

test("The primary generator reuses briefs, prioritises tasks over covers, and keeps real photos separate", async () => {
  const { selectImages } = require("../generate");
  const { mediaWriteDir } = require("../media");
  const preset = require("../slide-presets").getPreset("primary-discovery");
  const art = (title) => ({
    type: "content",
    title,
    picturePurpose: "scene",
    imageQuery: title,
    visual: { type: "illustration", items: [title] },
  });
  const cover = {
    type: "title",
    title: "A journey",
    imageQuery: "A journey",
    picturePurpose: "scene",
  };
  const photo = {
    type: "content",
    title: "Observe",
    imageQuery: "Mount Everest",
    picturePurpose: "photo",
  };
  const slides = [
    cover,
    art("A fox with a suitcase"),
    art("A fox with a suitcase"),
    art("A fox in a canoe"),
    { ...art("A fox beside a train"), learnerTask: { required: true } },
    photo,
    { type: "content", picturePurpose: "none", imageQuery: "a photo" },
    { ...art("A diagram"), table: { rows: [[1]] } },
  ];
  response = { data: [{ b64_json: PNG }] };
  fs.writeFileSync(
    path.join(mediaWriteDir("test-art"), "mount.png"),
    Buffer.from(PNG, "base64"),
  );
  const uploads = [{ relpath: "test-art/mount.png", caption: "Mount Everest" }];
  const before = requests.length;
  const make = () =>
    selectImages(slides, "English", "Journey", uploads, preset, {
      grade: "Grade 3",
    });
  const result = await make();
  assert.equal(requests.length - before, 3);
  assert.equal(result[0].source, "text-only");
  assert.equal(result[1].relpath, result[2].relpath);
  assert.equal(result[4].source, "ai-generated");
  assert.equal(result[5].source, "teacher-upload");
  assert.equal(result[6].source, "text-only");
  assert.equal(result[7].source, "native-table");
  const second = await make();
  assert.equal(second[0].source, "ai-generated");
  assert.equal(requests.length - before, 4);
  assert.equal(second[4].relpath, result[4].relpath);
});

test("automatic stock screening checks the specific device, image dimensions and pixel contrast", async()=>{
  const {usableStockPhoto,choosePhoto}=require("../lesson-artwork");
  const {mediaWriteDir}=require("../media");
  const sharp=require("sharp");
  assert.equal(choosePhoto([{description:"computer input mouse"}],"computer input keyboard"),undefined);
  const dir=mediaWriteDir("screen");
  const image={relpath:"screen/photo.png"};
  const save=async size=>sharp({create:{width:size,height:size,channels:3,background:"white"}}).png().toFile(path.join(dir,"photo.png"));
  await save(16);assert.equal(await usableStockPhoto(image),false);
  await save(300);assert.equal(await usableStockPhoto(image),false);
  await sharp({create:{width:300,height:300,channels:3,background:"white"}})
    .composite([{input:{create:{width:100,height:100,channels:3,background:"black"}}}]).png().toFile(path.join(dir,"photo.png"));
  assert.equal(await usableStockPhoto(image),true);
});
