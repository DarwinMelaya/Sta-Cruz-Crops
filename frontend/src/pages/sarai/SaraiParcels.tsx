import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import supabase from "../../utils/supabaseClient";
import { getUser } from "../../utils/session";
import AddParcel from "../../components/modal/sarai/AddParcel";
import ViewParcelMap from "../../components/modal/sarai/ViewParcelMap";
import { downloadDataset, saveStats } from "../../lib/parcelApi";
import { loadDatasetGeo } from "../../lib/datasetGeo";
import { computeStats } from "../../lib/datasetStats";

interface DatasetRow {
  id: string;
  municipality: string;
  uploaded_by: string | null;
  created_at: string;
  files: number;
  size_bytes: number;
  parcels: number | null;
  area_ha: number | null;
}

const mb = (n: number) => `${(n / 1024 / 1024).toFixed(2)} MB`;

const SaraiParcels = () => {
  const token = getUser()?.token;
  const [adding, setAdding] = useState(false);
  const [viewing, setViewing] = useState<DatasetRow | null>(null);
  const closeView = useCallback(() => setViewing(null), []);
  const [computing, setComputing] = useState<string | null>(null);
  const [rows, setRows] = useState<DatasetRow[]>([]);

  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc("list_parcel_datasets", { p_token: token });
    if (error) return toast.error(error.message);
    setRows(data as DatasetRow[]);
  }, [token]);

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

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-extrabold text-emerald-900">Parcels</h1>
        <button onClick={() => setAdding(true)} className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800">Add parcel</button>
      </div>

      <div className="overflow-x-auto rounded-2xl bg-white shadow">
        <table className="w-full text-left text-sm">
          <thead className="bg-emerald-50 text-emerald-900">
            <tr><th className="px-4 py-2">Municipality</th><th className="px-4 py-2">Files</th><th className="px-4 py-2">Parcels</th><th className="px-4 py-2">Area (ha)</th><th className="px-4 py-2">Size</th><th className="px-4 py-2">Uploaded by</th><th className="px-4 py-2">Date</th><th className="px-4 py-2"><span className="sr-only">Actions</span></th></tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-t border-emerald-900/10">
                <td className="px-4 py-2">{r.municipality}</td>
                <td className="px-4 py-2">{r.files}</td>
                <td className="px-4 py-2">
                  {r.parcels === null
                    ? <button onClick={() => computeFor(r.id)} disabled={computing !== null} className="font-semibold text-emerald-700 hover:underline disabled:opacity-50">{computing === r.id ? "Computing…" : "Compute stats"}</button>
                    : r.parcels.toLocaleString()}
                </td>
                <td className="px-4 py-2">{r.area_ha === null ? "—" : Number(r.area_ha).toLocaleString()}</td>
                <td className="px-4 py-2">{mb(r.size_bytes)}</td>
                <td className="px-4 py-2">{r.uploaded_by ?? "—"}</td>
                <td className="px-4 py-2">{new Date(r.created_at).toLocaleDateString()}</td>
                <td className="px-4 py-2 text-right">
                  <button onClick={() => setViewing(r)} className="font-semibold text-emerald-700 hover:underline">View map</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {viewing && <ViewParcelMap id={viewing.id} municipality={viewing.municipality} onClose={closeView} />}
      {adding && <AddParcel onClose={() => setAdding(false)} onAdded={load} />}
    </div>
  );
};

export default SaraiParcels;
