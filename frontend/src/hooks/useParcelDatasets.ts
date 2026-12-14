import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import supabase from "../utils/supabaseClient";
import { getUser } from "../utils/session";
import type { DatasetGeo } from "../lib/datasetGeo";
import { loadDatasetGeoInWorker } from "../lib/datasetLoader";
import { downloadDataset, listNdvi, type NdviRow } from "../lib/parcelApi";
import type { CropStat } from "../lib/datasetStats";

export interface PublicDataset {
  id: string;
  municipality: string;
  parcels: number | null;
  area_ha: number | null;
  barangays: number | null;
  crops: CropStat[] | null;
}

// Completed datasets with their summary numbers (no geometry). Used by the landing page and the Dashboard.
export const usePublicDatasets = () => {
  const [list, setList] = useState<PublicDataset[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    supabase.rpc("list_public_parcel_datasets").then(({ data, error }) => {
      if (error) toast.error(error.message);
      else setList(data as PublicDataset[]);
      setLoaded(true);
    });
  }, []);

  return { list, loaded };
};

// NDVI GeoTIFFs uploaded by SARAI, each tied to a dataset and a satellite capture date.
export const usePublicNdvi = () => {
  const [rows, setRows] = useState<NdviRow[]>([]);
  const load = useCallback(() => listNdvi().then(setRows).catch((e: Error) => toast.error(e.message)), []);
  useEffect(() => {
    load();
  }, [load]);
  return { rows, load };
};

// Datasets uploaded by SARAI. Each one is downloaded and drawn only when the user switches it on.
export const useParcelDatasets = () => {
  const { list } = usePublicDatasets();
  const [shown, setShown] = useState<Record<string, DatasetGeo>>({});
  const [loading, setLoading] = useState<string[]>([]);

  const toggle = useCallback(async (id: string) => {
    if (shown[id]) {
      setShown((s) => Object.fromEntries(Object.entries(s).filter(([k]) => k !== id)));
      return;
    }
    setLoading((l) => [...l, id]);
    try {
      const geo = await loadDatasetGeoInWorker(await downloadDataset(id));
      setShown((s) => ({ ...s, [id]: geo }));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not load dataset");
    } finally {
      setLoading((l) => l.filter((x) => x !== id));
    }
  }, [shown]);

  return { list, shown, loading, toggle };
};

export interface DatasetRow {
  id: string;
  municipality: string;
  uploaded_by: string | null;
  created_at: string;
  files: number;
  size_bytes: number;
  parcels: number | null;
  area_ha: number | null;
}

// Every dataset SARAI has uploaded (including ones without computed stats). `load` refreshes the list.
export const useSaraiDatasets = () => {
  const token = getUser()?.token;
  const [rows, setRows] = useState<DatasetRow[]>([]);
  const [loaded, setLoaded] = useState(false);

  const load = useCallback(async () => {
    if (!token) { setLoaded(true); return; } // no session: RoleRoute sends the user to /login
    const { data, error } = await supabase.rpc("list_parcel_datasets", { p_token: token });
    if (error) toast.error(error.message);
    else setRows(data as DatasetRow[]);
    setLoaded(true);
  }, [token]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  return { rows, loaded, load };
};
