import supabase from "../utils/supabaseClient";
import { toBase64, type PickedFile } from "./shapefileSet";
import type { StoredFile } from "./datasetGeo";
import type { DatasetStats } from "./datasetStats";

// The database cancels statements after 3s, so every file travels in small chunks.
const CHUNK = 1024 * 1024;
const PARALLEL = 3;
const DOWNLOAD_PARALLEL = 6;

const run = async <T,>(items: T[], fn: (item: T) => Promise<void>, parallel = PARALLEL) => {
  let next = 0;
  let failed = false;
  const worker = async () => {
    while (!failed && next < items.length) {
      const item = items[next++];
      try { await fn(item); } catch (e) { failed = true; throw e; }
    }
  };
  await Promise.all(Array.from({ length: Math.min(parallel, items.length) }, worker));
};

const call = async <T,>(fn: string, args: Record<string, unknown>) => {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw new Error(error.message);
  return data as T;
};

export const uploadDataset = async (
  token: string | undefined,
  municipality: string,
  files: PickedFile[],
  onProgress: (done: number, total: number) => void,
) : Promise<string> => {
  const id = await call<string>("start_parcel_dataset", { p_token: token, p_municipality: municipality });
  const jobs = files.flatMap((p) =>
    Array.from({ length: Math.max(1, Math.ceil(p.file.size / CHUNK)) }, (_, seq) => ({ p, seq })),
  );
  let done = 0;
  onProgress(0, jobs.length);
  await run(jobs, async ({ p, seq }) => {
    await call("add_parcel_chunk", {
      p_token: token,
      p_dataset: id,
      p_layer: p.layer,
      p_ext: p.ext,
      p_seq: seq,
      p_data: await toBase64(p.file.slice(seq * CHUNK, (seq + 1) * CHUNK)),
    });
    onProgress(++done, jobs.length);
  });
  await call("finish_parcel_dataset", { p_token: token, p_dataset: id });
  return id;
};

export const saveStats = (token: string | undefined, id: string, s: DatasetStats) =>
  call("set_parcel_stats", { p_token: token, p_id: id, p_parcels: s.parcels, p_area_ha: s.areaHa, p_barangays: s.barangays, p_crops: s.crops });

// Native decoder: far faster than a per-character loop on megabytes of data.
const fromBase64 = async (b64: string) =>
  new Uint8Array(await (await fetch(`data:application/octet-stream;base64,${b64}`)).arrayBuffer());

// Downloads the .shp/.dbf/.prj of a dataset, chunk by chunk, and joins the chunks back into files.
export const downloadDataset = async (id: string): Promise<StoredFile[]> => {
  const parts = await call<{ layer: string; ext: string; seq: number }[]>("list_parcel_chunks", { p_id: id });
  const bytes = new Map<string, Uint8Array[]>();
  await run(parts, async ({ layer, ext, seq }) => {
    const b64 = await call<string>("get_parcel_chunk", { p_id: id, p_layer: layer, p_ext: ext, p_seq: seq });
    const key = `${layer}.${ext}`;
    const list = bytes.get(key) ?? [];
    list[seq] = await fromBase64(b64);
    bytes.set(key, list);
  }, DOWNLOAD_PARALLEL);
  return [...bytes].map(([key, chunks]) => {
    const [layer, ext] = key.split(".");
    const out = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0));
    let at = 0;
    for (const c of chunks) { out.set(c, at); at += c.length; }
    return { layer, ext, bytes: out };
  });
};

export interface NdviRow { id: string; dataset_id: string; captured_on: string; chunks: number }

// Uploads one NDVI GeoTIFF for a dataset. Re-uploading the same capture date replaces the old file.
export const uploadNdvi = async (
  token: string | undefined,
  dataset: string,
  date: string,
  file: File,
  onProgress: (done: number, total: number) => void,
) => {
  const id = await call<string>("start_parcel_ndvi", { p_token: token, p_dataset: dataset, p_date: date });
  const total = Math.max(1, Math.ceil(file.size / CHUNK));
  let done = 0;
  onProgress(0, total);
  await run(Array.from({ length: total }, (_, seq) => seq), async (seq) => {
    await call("add_parcel_ndvi_chunk", { p_token: token, p_ndvi: id, p_seq: seq, p_data: await toBase64(file.slice(seq * CHUNK, (seq + 1) * CHUNK)) });
    onProgress(++done, total);
  });
  await call("finish_parcel_ndvi", { p_token: token, p_ndvi: id });
};

export const listNdvi = () => call<NdviRow[]>("list_public_ndvi", {});

export const downloadNdvi = async ({ id, chunks }: NdviRow): Promise<ArrayBuffer> => {
  const parts: Uint8Array[] = [];
  await run(Array.from({ length: chunks }, (_, seq) => seq), async (seq) => {
    parts[seq] = await fromBase64(await call<string>("get_parcel_ndvi_chunk", { p_id: id, p_seq: seq }));
  }, DOWNLOAD_PARALLEL);
  const out = new Uint8Array(parts.reduce((n, c) => n + c.length, 0));
  let at = 0;
  for (const c of parts) { out.set(c, at); at += c.length; }
  return out.buffer;
};
