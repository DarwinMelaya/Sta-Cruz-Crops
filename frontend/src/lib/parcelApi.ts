import supabase from "../utils/supabaseClient";
import { toBase64, type PickedFile } from "./shapefileSet";
import type { StoredFile } from "./datasetGeo";

// The database cancels statements after 3s, so every file travels in small chunks.
const CHUNK = 1024 * 1024;
const PARALLEL = 3;

const run = async <T,>(items: T[], fn: (item: T) => Promise<void>) => {
  let next = 0;
  let failed = false;
  const worker = async () => {
    while (!failed && next < items.length) {
      const item = items[next++];
      try { await fn(item); } catch (e) { failed = true; throw e; }
    }
  };
  await Promise.all(Array.from({ length: Math.min(PARALLEL, items.length) }, worker));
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
) => {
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
};

const fromBase64 = (b64: string) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));

// Downloads the .shp/.dbf/.prj of a dataset, chunk by chunk, and joins the chunks back into files.
export const downloadDataset = async (token: string | undefined, id: string): Promise<StoredFile[]> => {
  const parts = await call<{ layer: string; ext: string; seq: number }[]>("list_parcel_chunks", { p_token: token, p_id: id });
  const bytes = new Map<string, Uint8Array[]>();
  await run(parts, async ({ layer, ext, seq }) => {
    const b64 = await call<string>("get_parcel_chunk", { p_token: token, p_id: id, p_layer: layer, p_ext: ext, p_seq: seq });
    const key = `${layer}.${ext}`;
    const list = bytes.get(key) ?? [];
    list[seq] = fromBase64(b64);
    bytes.set(key, list);
  });
  return [...bytes].map(([key, chunks]) => {
    const [layer, ext] = key.split(".");
    const out = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0));
    let at = 0;
    for (const c of chunks) { out.set(c, at); at += c.length; }
    return { layer, ext, bytes: out };
  });
};
