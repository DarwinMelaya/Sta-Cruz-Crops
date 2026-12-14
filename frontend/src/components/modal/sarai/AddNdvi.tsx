import { useState } from "react";
import toast from "react-hot-toast";
import { LuX } from "react-icons/lu";
import { getUser } from "../../../utils/session";
import ModalShell from "../ModalShell";
import NdviPicker from "./NdviPicker";
import { isTiff, ndviValid, type NdviPick } from "../../../lib/ndviFile";
import { uploadNdvi } from "../../../lib/parcelApi";

interface Props {
  dataset: string;
  municipality: string;
  existing: string[]; // capture dates already uploaded
  onClose: () => void;
  onAdded: () => void;
}

const AddNdvi = ({ dataset, municipality, existing, onClose, onAdded }: Props) => {
  const [items, setItems] = useState<NdviPick[]>([]);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const replacing = items.filter((n) => existing.includes(n.date)).map((n) => n.date);

  const upload = async () => {
    if (!items.length || !ndviValid(items)) return;
    setBusy(true);
    try {
      for (const n of items) if (!(await isTiff(n.file))) throw new Error(`${n.file.name} is not a valid .tif file`);
      const token = getUser()?.token;
      const failed: string[] = [];
      for (const [i, n] of items.entries()) {
        try {
          await uploadNdvi(token, dataset, n.date, n.file, (done, total) => setProgress(`${i + 1}/${items.length} (${done}/${total})`));
        } catch (err) {
          failed.push(`${n.file.name}: ${err instanceof Error ? err.message : "failed"}`);
        }
      }
      if (failed.length) toast.error(`NDVI failed: ${failed.join("; ")}`);
      if (failed.length < items.length) { toast.success(`NDVI added to ${municipality}.`); onAdded(); }
      if (!failed.length) onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setBusy(false);
      setProgress("");
    }
  };

  return (
    <ModalShell titleId="add-ndvi-title" onClose={onClose} size="lg">
      <div className="space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="add-ndvi-title" className="text-lg font-extrabold text-emerald-900">Add NDVI to {municipality}</h2>
            <p className="text-sm text-emerald-900/70">Select .tif files and set the date the satellite captured each one. Uploading a date that already exists replaces it.</p>
            {existing.length > 0 && <p className="mt-1 text-xs text-emerald-900/60">Existing: {existing.join(", ")}</p>}
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-full p-1 text-emerald-900 hover:bg-emerald-50"><LuX /></button>
        </div>
        <NdviPicker items={items} onChange={setItems} busy={busy} />
        {replacing.length > 0 && <p className="text-sm text-amber-700">Will replace: {replacing.join(", ")}</p>}
        <div className="flex gap-2">
          <button onClick={upload} disabled={busy || !items.length || !ndviValid(items)} className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50">
            {busy ? `Uploading ${progress}…` : "Upload NDVI"}
          </button>
          <button onClick={onClose} disabled={busy} className="ml-auto rounded-lg px-4 py-2 text-sm font-semibold text-emerald-900 hover:bg-emerald-50 disabled:opacity-50">Cancel</button>
        </div>
      </div>
    </ModalShell>
  );
};

export default AddNdvi;
