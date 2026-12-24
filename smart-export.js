const { Worker } = require("node:worker_threads");
const { createHash } = require("node:crypto");
const digest = (data) => createHash("sha256").update(data).digest("hex");
let busy = false;

// The standard export is built once. Never transfer ownership of its backing buffer.
async function isolatedExport(
  deck,
  build,
  plans,
  {
    validate,
    pages = false,
    liveLinks = false,
    timeout = 15000,
    workerFile = require.resolve("./smart-worker"),
  } = {},
) {
  if (busy)
    throw Object.assign(
      Error("Another animated export is running. Try again shortly."),
      { status: 429 },
    );
  busy = true;
  let worker, timer;
  try {
    const original = await build(structuredClone(deck));
    const checksum = digest(original);
    try {
      if (original.length > 24 * 1024 * 1024) throw Error("size");
      worker = new Worker(workerFile, {
        workerData: { original, plans, pages, liveLinks },
        resourceLimits: {
          maxOldGenerationSizeMb: 192,
          maxYoungGenerationSizeMb: 16,
        },
      });
      const result = await new Promise((resolve, reject) => {
        timer = setTimeout(() => reject(Error("timeout")), timeout);
        worker.once("message", resolve);
        worker.once("error", reject);
        worker.once("exit", () => reject(Error("worker exited")));
      });
      if (
        !(result?.file instanceof Uint8Array) ||
        result.source !== checksum ||
        !result.verified
      )
        throw Error("validation");
      const buffer = Buffer.from(result.file);
      if (validate) validate(buffer, deck);
      if (pages) {
        if (!(result.pages instanceof Uint8Array))
          throw Error("missing stages");
        return {
          buffer: Buffer.from(result.pages),
          animated: false,
          staged: true,
        };
      }
      return { buffer, animated: true };
    } catch {
      if (digest(original) !== checksum)
        throw Error("Standard copy changed. Download again.");
      return { buffer: original, animated: false };
    }
  } finally {
    clearTimeout(timer);
    if (worker) await worker.terminate().catch(() => {});
    busy = false;
  }
}
module.exports = { isolatedExport, digest };
