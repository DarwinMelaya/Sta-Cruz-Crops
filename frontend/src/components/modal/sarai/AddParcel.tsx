import { useState, type ChangeEvent } from "react";
import toast from "react-hot-toast";
import { LuCircleCheck, LuCircleDashed, LuCircleX, LuX } from "react-icons/lu";
import { getUser } from "../../../utils/session";
import ModalShell from "../ModalShell";
import NdviPicker from "./NdviPicker";
import { isTiff, ndviValid, type NdviPick } from "../../../lib/ndviFile";
import {
  ALL_EXT, LAYERS, REQUIRED_EXT, analyse, classify, isShapefile, keyOf, type PickedFile,
} from "../../../lib/shapefileSet";
import { saveStats, uploadDataset, uploadNdvi } from "../../../lib/parcelApi";
import { loadDatasetGeo } from "../../../lib/datasetGeo";
import { computeStats } from "../../../lib/datasetStats";

interface Props {
  onClose: () => void;
  onAdded: () => void;
}

const AddParcel = ({ onClose, onAdded }: Props) => {
  const [picked, setPicked] = useState<Map<string, PickedFile>>(new Map());
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [ndvi, setNdvi] = useState<NdviPick[]>([]);
  const ndviReady = ndviValid(ndvi);
  const { municipality, mixed, missing, complete } = analyse(picked);

  const onPick = (e: ChangeEvent<HTMLInputElement>) => {
    const { picked: added, rejected } = classify([...(e.target.files ?? [])]);
    e.target.value = "";
    if (rejected.length) toast.error(`Ignored (name must be <Municipality>_Brgys|Crops.<ext>): ${rejected.join(", ")}`);
    setPicked((prev) => {
      const next = new Map(prev);
      added.forEach((p) => next.set(keyOf(p.layer, p.ext), p));
      return next;
    });
  };

  const upload = async () => {
    if (!complete || !municipality || !ndviReady) return;
    setBusy(true);
    try {
      for (const p of picked.values()) {
        if (p.ext === "shp" && !(await isShapefile(p.file))) throw new Error(`${p.file.name} is not a valid .shp file`);
      }
      for (const n of ndvi) if (!(await isTiff(n.file))) throw new Error(`${n.file.name} is not a valid .tif file`);
      const token = getUser()?.token;
      const id = await uploadDataset(token, municipality, [...picked.values()], (done, total) => setProgress(`${done}/${total}`));
      try {
        setProgress("stats");
        const needed = [...picked.values()].filter((p) => ["shp", "dbf", "prj"].includes(p.ext));
        const files = await Promise.all(needed.map(async (p) => ({ layer: p.layer, ext: p.ext, bytes: new Uint8Array(await p.file.arrayBuffer()) })));
        await saveStats(token, id, computeStats(await loadDatasetGeo(files)));
      } catch (err) {
        toast.error(`Uploaded, but summary numbers failed: ${err instanceof Error ? err.message : "unknown error"}. Use "Compute stats" in the list.`);
      }
      const failed: string[] = [];
      for (const [i, n] of ndvi.entries()) {
        try {
          await uploadNdvi(token, id, n.date, n.file, (done, total) => setProgress(`NDVI ${i + 1}/${ndvi.length} (${done}/${total})`));
        } catch (err) {
          failed.push(`${n.file.name}: ${err instanceof Error ? err.message : "failed"}`);
        }
      }
      if (failed.length) toast.error(`Dataset uploaded, but NDVI failed: ${failed.join("; ")}`);
      toast.success(`${municipality} dataset uploaded.`);
      onAdded();
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setBusy(false);
      setProgress("");
    }
  };

  return (
    <ModalShell titleId="add-parcel-title" onClose={onClose} size="lg">
      <div className="space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="add-parcel-title" className="text-lg font-extrabold text-emerald-900">Add parcel dataset</h2>
            <p className="text-sm text-emerald-900/70">
              Select all files of one set at once, e.g. <code>Buenavista_Brgys.shp</code>, <code>Buenavista_Crops.dbf</code>. Required: .shp .shx .dbf .prj for both layers.
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-full p-1 text-emerald-900 hover:bg-emerald-50"><LuX /></button>
        </div>

        <input
          type="file"
          multiple
          accept={ALL_EXT.map((x) => `.${x}`).join(",")}
          onChange={onPick}
          aria-label="Choose shapefile set"
          className="block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-emerald-700 file:px-4 file:py-2 file:font-semibold file:text-white hover:file:bg-emerald-800"
        />

        <div className="grid gap-4 sm:grid-cols-2">
          {LAYERS.map((layer) => (
            <div key={layer} className="rounded-xl border border-emerald-900/15 p-3">
              <p className="mb-2 text-sm font-bold text-emerald-900">{municipality ?? "…"}_{layer}</p>
              <ul className="space-y-1 text-sm">
                {ALL_EXT.map((ext) => {
                  const has = picked.has(keyOf(layer, ext));
                  const required = (REQUIRED_EXT as readonly string[]).includes(ext);
                  const Icon = has ? LuCircleCheck : required ? LuCircleX : LuCircleDashed;
                  return (
                    <li key={ext} className={`flex items-center gap-2 ${has ? "text-emerald-700" : required ? "text-red-600" : "text-slate-400"}`}>
                      <Icon aria-hidden /> .{ext} {!required && <span className="text-xs">(optional)</span>}
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>

        <div className="space-y-2 rounded-xl border border-emerald-900/15 p-3">
          <p className="text-sm font-bold text-emerald-900">NDVI images <span className="font-normal text-emerald-900/60">(optional, .tif)</span></p>
          <NdviPicker items={ndvi} onChange={setNdvi} busy={busy} />
        </div>

        {mixed && <p role="alert" className="text-sm text-red-600">Files belong to different municipalities. Clear and pick again.</p>}
        {!complete && !mixed && picked.size > 0 && <p className="text-sm text-red-600">Missing: {missing.join(", ")}</p>}

        <div className="flex gap-2">
          <button onClick={upload} disabled={!complete || !ndviReady || busy} className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50">
            {busy ? (progress === "stats" ? "Computing stats…" : `Uploading ${progress}…`) : "Upload set"}
          </button>
          <button onClick={() => { setPicked(new Map()); setNdvi([]); }} disabled={busy || (picked.size === 0 && ndvi.length === 0)} className="rounded-lg px-4 py-2 text-sm font-semibold text-emerald-900 hover:bg-emerald-50 disabled:opacity-50">
            Clear
          </button>
          <button onClick={onClose} disabled={busy} className="ml-auto rounded-lg px-4 py-2 text-sm font-semibold text-emerald-900 hover:bg-emerald-50 disabled:opacity-50">Cancel</button>
        </div>
      </div>
    </ModalShell>
  );
};

export default AddParcel;
