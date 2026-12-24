const { parentPort, workerData } = require("node:worker_threads");
const { digest } = require("./smart-export");
const source = Buffer.from(workerData.original);
require("./smart-deck")
  .enhance(source, workerData.plans)
  .then((file) => {
    const pages = workerData.pages
      ? require("./teaching-pages").portable(file, workerData.plans)
      : null;
    const interactiveLinks = workerData.liveLinks
      ? require("./teaching-links").interactiveLinks
      : (buffer) => buffer;
    parentPort.postMessage({
      file: pages ? file : interactiveLinks(file, workerData.plans),
      pages: pages ? interactiveLinks(pages, workerData.plans, true) : null,
      verified: true,
      source: digest(source),
    });
  });
