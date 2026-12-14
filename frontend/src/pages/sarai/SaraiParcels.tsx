import { useCallback, useState } from "react";
import toast from "react-hot-toast";
import { LuDatabase, LuImage, LuMap, LuPlus, LuRefreshCw } from "react-icons/lu";
import { getUser } from "../../utils/session";
import AddParcel from "../../components/modal/sarai/AddParcel";
import AddNdvi from "../../components/modal/sarai/AddNdvi";
import ViewParcelMap from "../../components/modal/sarai/ViewParcelMap";
import { Reveal } from "../../components/motion/Reveal";
import { downloadDataset, saveStats } from "../../lib/parcelApi";
import { loadDatasetGeo } from "../../lib/datasetGeo";
import { computeStats } from "../../lib/datasetStats";
import { usePublicNdvi, useSaraiDatasets, type DatasetRow } from "../../hooks/useParcelDatasets";

const mb = (n: number) => `${(n / 1024 / 1024).toFixed(2)} MB`;
const th = "px-4 py-3 text-xs font-bold uppercase tracking-wide";
const btn = "inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold md:min-h-0";

const SaraiParcels = () => {
  const token = getUser()?.token;
  const { rows, loaded, load } = useSaraiDatasets();
  const { rows: ndviRows, load: loadNdvi } = usePublicNdvi();
  const [adding, setAdding] = useState(false);
  const [addingNdvi, setAddingNdvi] = useState<DatasetRow | null>(null);
  const [viewing, setViewing] = useState<DatasetRow | null>(null);
  const closeView = useCallback(() => setViewing(null), []);
  const [computing, setComputing] = useState<string | null>(null);

  const computeFor = async (id: string) => {
    setComputing(id);
    try {
      await saveStats(token, id, computeStats(await loadDatasetGeo(await downloadDataset(id))));
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not compute stats");
    } finally {
      setComputing(null);
    }
  };

  const ndviDates = (id: string) => ndviRows.filter((n) => n.dataset_id === id).map((n) => n.captured_on);
  const status = (r: DatasetRow) => r.parcels === null
    ? <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-800">Needs stats</span>
    : <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-semibold text-emerald-800">Ready</span>;
  const actions = (r: DatasetRow, wide: boolean) => (
    <div className={wide ? "flex justify-end gap-2" : "flex flex-wrap gap-2"}>
      {r.parcels === null && (
        <button onClick={() => computeFor(r.id)} disabled={computing !== null} className={`${btn} border border-slate-300 text-slate-700 hover:bg-emerald-50 disabled:opacity-50`}>
          <LuRefreshCw aria-hidden className={computing === r.id ? "animate-spin" : ""} />{computing === r.id ? "Computing…" : "Compute stats"}
        </button>
      )}
      <button onClick={() => setAddingNdvi(r)} className={`${btn} border border-slate-300 text-slate-700 hover:bg-emerald-50`}>
        <LuImage aria-hidden /> Add NDVI
      </button>
      <button onClick={() => setViewing(r)} className={`${btn} bg-emerald-700 text-white hover:bg-emerald-800`}>
        <LuMap aria-hidden /> View map
      </button>
    </div>
  );

  const parcels = rows.reduce((s, r) => s + (r.parcels ?? 0), 0);
  const area = rows.reduce((s, r) => s + Number(r.area_ha ?? 0), 0);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold text-emerald-900">Parcels</h1>
          <p className="mt-1 text-sm text-slate-500">Municipality shapefile sets uploaded by SARAI staff.</p>
        </div>
        <button onClick={() => setAdding(true)} className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-bold text-white shadow-lg shadow-emerald-900/20 hover:bg-emerald-800 active:scale-[0.98]">
          <LuPlus aria-hidden /> Add parcel
        </button>
      </div>

      <div className="flex flex-wrap gap-3 text-sm">
        {[[`${rows.length}`, "datasets"], [parcels.toLocaleString(), "parcels"], [area.toLocaleString(undefined, { maximumFractionDigits: 1 }), "hectares"]].map(([v, l]) => (
          <span key={l} className="rounded-full border border-slate-200 bg-white px-4 py-1.5 text-slate-500"><b className="tabular-nums text-slate-900">{v}</b> {l}</span>
        ))}
      </div>

      <Reveal>
        <div className={`relative overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm ${rows.length ? "hidden md:block" : "hidden"}`}>
          <table className="w-full text-left text-sm">
            <thead className="bg-emerald-50 text-emerald-900">
              <tr>
                <th className={th}>Municipality</th><th className={th}>Status</th><th className={th}>Parcels</th><th className={th}>Area (ha)</th>
                <th className={th}>NDVI</th><th className={th}>Files</th><th className={th}>Uploaded</th><th className={th}><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-emerald-50 font-bold text-emerald-700">{r.municipality.charAt(0)}</span>
                      <span className="font-semibold text-slate-900">{r.municipality}</span>
                    </div>
                  </td>
                  <td className="px-4 py-3">{status(r)}</td>
                  <td className="px-4 py-3 tabular-nums">{r.parcels === null ? "—" : r.parcels.toLocaleString()}</td>
                  <td className="px-4 py-3 tabular-nums">{r.area_ha === null ? "—" : Number(r.area_ha).toLocaleString()}</td>
                  <td className="px-4 py-3 text-slate-500">
                    {(() => {
                      const dates = ndviDates(r.id);
                      return dates.length === 0 ? "—" : <><div className="tabular-nums text-slate-900">{dates.length} image{dates.length > 1 ? "s" : ""}</div><div className="text-xs">{dates[dates.length - 1]} latest</div></>;
                    })()}
                  </td>
                  <td className="px-4 py-3 text-slate-500">{r.files} · {mb(r.size_bytes)}</td>
                  <td className="px-4 py-3 text-slate-500"><div>{new Date(r.created_at).toLocaleDateString()}</div><div className="text-xs">{r.uploaded_by ?? "—"}</div></td>
                  <td className="px-4 py-3">
                    {actions(r, true)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <ul className="space-y-3 md:hidden">
          {rows.map((r) => {
            const dates = ndviDates(r.id);
            return (
              <li key={r.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className="flex items-center gap-3">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-emerald-50 font-bold text-emerald-700">{r.municipality.charAt(0)}</span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-semibold text-slate-900">{r.municipality}</div>
                    <div className="truncate text-xs text-slate-500">{r.uploaded_by ?? "—"} · {new Date(r.created_at).toLocaleDateString()}</div>
                  </div>
                  {status(r)}
                </div>
                <dl className="mt-4 grid grid-cols-3 gap-2 text-sm">
                  {[
                    ["Parcels", r.parcels === null ? "—" : r.parcels.toLocaleString()],
                    ["Area (ha)", r.area_ha === null ? "—" : Number(r.area_ha).toLocaleString()],
                    ["NDVI", dates.length ? `${dates.length} image${dates.length > 1 ? "s" : ""}` : "—"],
                  ].map(([k, v]) => (
                    <div key={k} className="rounded-xl bg-slate-50 px-3 py-2">
                      <dt className="text-xs text-slate-500">{k}</dt>
                      <dd className="font-semibold tabular-nums text-slate-900">{v}</dd>
                    </div>
                  ))}
                </dl>
                <p className="mt-2 text-xs text-slate-500">{dates.length ? `Latest NDVI ${dates[dates.length - 1]} · ` : ""}{r.files} files · {mb(r.size_bytes)}</p>
                <div className="mt-3">{actions(r, false)}</div>
              </li>
            );
          })}
        </ul>
        {rows.length === 0 && (
          <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex flex-col items-center gap-3 px-4 py-16 text-center">
              <span className="grid h-14 w-14 place-items-center rounded-2xl bg-emerald-50 text-3xl text-emerald-700"><LuDatabase aria-hidden /></span>
              <p className="font-semibold text-slate-900">{loaded ? "No parcel datasets yet" : "Loading datasets…"}</p>
              {loaded && <>
                <p className="max-w-sm text-sm text-slate-500">Upload a municipality's shapefile set (Brgys and Crops layers) and it will appear on the public map.</p>
                <button onClick={() => setAdding(true)} className="mt-1 inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-emerald-800"><LuPlus aria-hidden /> Add parcel</button>
              </>}
            </div>
          </div>
        )}
      </Reveal>

      {viewing && <ViewParcelMap id={viewing.id} municipality={viewing.municipality} onClose={closeView} />}
      {adding && <AddParcel onClose={() => setAdding(false)} onAdded={() => { load(); loadNdvi(); }} />}
      {addingNdvi && (
        <AddNdvi
          dataset={addingNdvi.id}
          municipality={addingNdvi.municipality}
          existing={ndviRows.filter((n) => n.dataset_id === addingNdvi.id).map((n) => n.captured_on)}
          onClose={() => setAddingNdvi(null)}
          onAdded={loadNdvi}
        />
      )}
    </div>
  );
};

export default SaraiParcels;
