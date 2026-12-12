import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { LuX } from "react-icons/lu";
import { getUser } from "../../../utils/session";
import { loadDatasetGeo, type DatasetGeo } from "../../../lib/datasetGeo";
import { downloadDataset } from "../../../lib/parcelApi";
import DatasetMap from "../../map/DatasetMap";
import ModalShell from "../ModalShell";

interface Props {
  id: string;
  municipality: string;
  onClose: () => void;
}

const ViewParcelMap = ({ id, municipality, onClose }: Props) => {
  const [geo, setGeo] = useState<DatasetGeo | null>(null);

  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const parsed = await loadDatasetGeo(await downloadDataset(getUser()?.token, id));
        if (live) setGeo(parsed);
      } catch (err) {
        if (!live) return;
        toast.error(err instanceof Error ? err.message : "Could not load map");
        onClose();
      }
    })();
    return () => { live = false; };
  }, [id, onClose]);

  return (
    <ModalShell titleId="view-parcel-title" onClose={onClose} size="xl">
      <div className="mb-3 flex items-center justify-between">
        <h2 id="view-parcel-title" className="text-lg font-extrabold text-emerald-900">{municipality} map</h2>
        <button type="button" onClick={onClose} aria-label="Close" className="rounded-full p-1 text-emerald-900 hover:bg-emerald-50"><LuX /></button>
      </div>
      <div className="h-[65vh] overflow-hidden rounded-xl bg-emerald-50">
        {geo ? <DatasetMap geo={geo} /> : <p className="grid h-full place-items-center text-sm text-emerald-900/70">Loading map…</p>}
      </div>
    </ModalShell>
  );
};

export default ViewParcelMap;
