import type { ChangeEvent } from "react";
import toast from "react-hot-toast";
import { LuTrash2 } from "react-icons/lu";
import { dateFromName, ndviValid, today, type NdviPick } from "../../../lib/ndviFile";

interface Props {
  items: NdviPick[];
  onChange: (items: NdviPick[]) => void;
  busy: boolean;
}

const NdviPicker = ({ items, onChange, busy }: Props) => {
  const onPick = (e: ChangeEvent<HTMLInputElement>) => {
    const files = [...(e.target.files ?? [])];
    e.target.value = "";
    const bad = files.filter((f) => !/\.tiff?$/i.test(f.name));
    if (bad.length) toast.error(`Ignored (not .tif): ${bad.map((f) => f.name).join(", ")}`);
    onChange([...items, ...files.filter((f) => !bad.includes(f)).map((file) => ({ file, date: dateFromName(file.name) }))]);
  };

  return (
    <div className="space-y-2">
      <input
        type="file"
        multiple
        accept=".tif,.tiff"
        onChange={onPick}
        disabled={busy}
        aria-label="Choose NDVI GeoTIFF files"
        className="block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-emerald-700 file:px-4 file:py-2 file:font-semibold file:text-white hover:file:bg-emerald-800"
      />
      {items.map((n, i) => (
        <div key={i} className="flex items-center gap-2 text-sm">
          <span className="min-w-0 flex-1 truncate" title={n.file.name}>{n.file.name}</span>
          <label className="flex items-center gap-1 text-xs text-emerald-900/70">
            Captured
            <input
              type="date"
              required
              max={today()}
              value={n.date}
              disabled={busy}
              onChange={(e) => onChange(items.map((x, j) => (j === i ? { ...x, date: e.target.value } : x)))}
              className="rounded border border-slate-300 px-2 py-1 text-sm"
            />
          </label>
          <button type="button" aria-label={`Remove ${n.file.name}`} onClick={() => onChange(items.filter((_, j) => j !== i))} disabled={busy} className="rounded-full p-1 text-emerald-900 hover:bg-emerald-50"><LuTrash2 /></button>
        </div>
      ))}
      {!ndviValid(items) && <p className="text-sm text-red-600">Each NDVI needs its own capture date (not in the future).</p>}
    </div>
  );
};

export default NdviPicker;
