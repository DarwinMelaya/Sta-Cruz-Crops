import { loadDatasetGeo, type StoredFile } from "./datasetGeo";

// Parsing + reprojecting big shapefiles takes seconds; do it here so the page stays responsive.
self.onmessage = async (e: MessageEvent<StoredFile[]>) => {
  try {
    self.postMessage({ geo: await loadDatasetGeo(e.data) });
  } catch (err) {
    self.postMessage({ error: err instanceof Error ? err.message : "Could not read dataset" });
  }
};
