import { useEffect, useState } from "react";
import type { FarmCollection, ImageryIndex } from "../types/farm";

// Fetched fresh on every load, so replacing the files in public/data (npm run build:data) updates the app.
export function useFarmData() {
  const [farms, setFarms] = useState<FarmCollection | null>(null);
  const [imagery, setImagery] = useState<ImageryIndex | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const get = async <T,>(url: string): Promise<T> => {
      const res = await fetch(url, { cache: "no-cache" });
      if (!res.ok) throw new Error(`${url}: ${res.status}`);
      return res.json();
    };
    Promise.all([get<FarmCollection>("/data/farms.geojson"), get<ImageryIndex>("/data/imagery/index.json")])
      .then(([f, i]) => { setFarms(f); setImagery(i); })
      .catch((e: Error) => setError(e.message));
  }, []);

  return { farms, imagery, error };
}
