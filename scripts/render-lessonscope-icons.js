// Render the existing LessonScope mark at launcher resolutions. Masked
// launchers crop their own silhouette, so give those the full safe margin.
const sharp = require("sharp");
const path = require("node:path");
const fs = require("node:fs");
const dir = path.join(__dirname, "../public");
const mark = fs.readFileSync(path.join(dir, "lessonscope-mark.svg"), "utf8");
async function render(name, size, mask = false) {
  const inset = mask ? 57 : 37;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 512 512">
    <defs>
      <linearGradient id="paper" x2="0.25" y2="1">
        <stop stop-color="#fff"/><stop offset="1" stop-color="#f8f6ed"/>
      </linearGradient>
    </defs>
    <rect width="512" height="512" rx="${mask ? 0 : 112}" fill="url(#paper)"/>
    ${mark.replace("<svg ", `<svg x="${inset}" y="${inset}" width="${512 - 2 * inset}" height="${512 - 2 * inset}" `)}
  </svg>`;
  await sharp(Buffer.from(svg))
    .resize(size, size)
    .png()
    .toFile(path.join(dir, "ls-app", name + ".png"));
}
Promise.all([
  render("icon-192", 192),
  render("icon-512", 512),
  render("maskable-512", 512, true),
  render("apple-touch-icon", 180, true),
]).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
