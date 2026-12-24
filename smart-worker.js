const { parentPort, workerData } = require("node:worker_threads");
const { digest } = require("./smart-export");
const source = Buffer.from(workerData.original);
require("./smart-deck")
  .enhance(source, workerData.plans)
  .then((file) => {
    const pages = workerData.pages
      ? require("./teaching-pages").portable(file, workerData.plans)
      : null;
    parentPort.postMessage({
      file,
      pages,
      verified: true,
      source: digest(source),
    });
  });
