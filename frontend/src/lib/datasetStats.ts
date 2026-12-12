import area from "@turf/area";
import type { DatasetGeo } from "./datasetGeo";

export interface CropStat { crop: string; parcels: number; ha: number }
export interface DatasetStats { parcels: number; areaHa: number; barangays: number; crops: CropStat[] }

// Numbers shown on public pages, from the uploaded layers: parcels, area (from geometry), barangays, per-crop split.
export const computeStats = (geo: DatasetGeo): DatasetStats => {
  const byCrop = new Map<string, CropStat>();
  let areaHa = 0;
  for (const f of geo.crops.features) {
    if (!f.geometry) continue;
    const ha = area(f) / 10000;
    areaHa += ha;
    const key = Object.keys(f.properties ?? {}).find((k) => /^crop$/i.test(k));
    const crop = String((key && f.properties[key]) || "Unspecified").trim() || "Unspecified";
    const s = byCrop.get(crop) ?? { crop, parcels: 0, ha: 0 };
    s.parcels += 1;
    s.ha += ha;
    byCrop.set(crop, s);
  }
  return {
    parcels: geo.crops.features.length,
    areaHa: Math.round(areaHa * 100) / 100,
    barangays: geo.brgys.features.length,
    crops: [...byCrop.values()].map((c) => ({ ...c, ha: Math.round(c.ha * 100) / 100 })).sort((a, b) => b.ha - a.ha),
  };
};
