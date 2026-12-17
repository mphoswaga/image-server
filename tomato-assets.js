// Build shared resources once at startup. Only the HTML (which has the
// current voice manifest) and authenticated room responses are per visit.
const { readFileSync, readdirSync } = require("node:fs");
const { join } = require("node:path");
const { createHash } = require("node:crypto");
const { gzipSync } = require("node:zlib");

function registerAssets(app) {
  const dir = join(__dirname, "public", "tomato");
  const read = (name) => readFileSync(join(dir, name));
  const svg = (name) =>
    "data:image/svg+xml;base64," + read(name).toString("base64");
  function publish(name, bytes) {
    const hash = createHash("sha256").update(bytes).digest("hex").slice(0, 16);
    const url = name.replace(".", "-" + hash + ".");
    const compressed = gzipSync(bytes);
    app.get("/tomato/" + url, (req, res) => {
      res.set("Cache-Control", "public, max-age=31536000, immutable");
      res.type(name).vary("Accept-Encoding");
      if (req.acceptsEncodings("gzip")) {
        res.set("Content-Encoding", "gzip");
        return res.send(compressed);
      }
      res.send(bytes);
    });
    return url;
  }

  // Keep the standalone practice page and classroom bundle in the same order.
  const template = read("index.html").toString();
  const scripts = [],
    styles = [];
  let html = template
    .replace(/<script defer src="([\w.-]+\.js)"><\/script>/g, (_, file) => {
      scripts.push(read(file).toString());
      return "";
    })
    .replace(/<link rel="stylesheet" href="([\w.-]+\.css)" \/>/g, (_, file) => {
      styles.push(read(file).toString());
      return "";
    });
  const art = {};
  for (const sub of ["", "fleet/"]) {
    for (const file of readdirSync(join(dir, sub)).sort()) {
      if (file.endsWith(".svg") && file !== "space.svg")
        art[sub + file] = svg(sub + file);
    }
  }
  for (let i=0;i<5;i++) {
    const name="boss"+i+".webp";
    art["fleet/"+name]=publish(name,read("fleet/"+name));
  }
  // Reuse the same data URLs in the DOM and the local canvas sprite cache.
  html = html.replace(/(src|href)="([\w-]+\.svg)"/g, (_, attr, file) => {
    if (file === "tomato.svg" || file === "pilot0.svg")
      return attr + '="' + art[file] + '"';
    return 'data-art="' + file + '"';
  });
  const script = publish(
    "flight.js",
    Buffer.from(
      [
        "globalThis.TomatoArt=" + JSON.stringify(art),
        'for(const img of document.querySelectorAll("img[data-art]")) img.src=globalThis.TomatoArt[img.dataset.art]',
        ...scripts,
      ].join("\n;\n"),
    ),
  );
  const font = publish("titan.ttf", read("titan.ttf"));
  const style = publish(
    "flight.css",
    Buffer.from(
      ':root{--sky:url("' +
        svg("space.svg") +
        '")}\n' +
        styles
          .join("\n")
          .replaceAll("url(space.svg)", "var(--sky)")
          .replaceAll("url(titan.ttf)", "url(" + font + ")")
          .replaceAll("url(pickup.svg)", 'url("' + art["pickup.svg"] + '")'),
    ),
  );
  return html.replace(
    "</head>",
    `<link rel="stylesheet" href="${style}" />
    <script defer src="${script}"></script>
  </head>`,
  );
}
module.exports = { registerAssets };
