import type { DatasetGeo, StoredFile } from "./datasetGeo";

// Same result as loadDatasetGeo, computed in a Web Worker. The file buffers are handed over, not copied.
export const loadDatasetGeoInWorker = (files: StoredFile[]) =>
  new Promise<DatasetGeo>((resolve, reject) => {
    const worker = new Worker(new URL("./datasetWorker.ts", import.meta.url), { type: "module" });
    worker.onmessage = (e: MessageEvent<{ geo?: DatasetGeo; error?: string }>) => {
      worker.terminate();
      if (e.data.geo) resolve(e.data.geo);
      else reject(new Error(e.data.error ?? "Could not read dataset"));
    };
    worker.onerror = (e) => {
      worker.terminate();
      reject(new Error(e.message || "Could not read dataset"));
    };
    worker.postMessage(files, files.map((f) => f.bytes.buffer));
  });
