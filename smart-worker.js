const { parentPort, workerData } = require("node:worker_threads");
const { digest } = require("./smart-export");
const source = Buffer.from(workerData.original);
require("./smart-deck")
  .enhance(source, workerData.plans)
  .then((file) =>
    parentPort.postMessage({ file, verified: true, source: digest(source) }),
  );
