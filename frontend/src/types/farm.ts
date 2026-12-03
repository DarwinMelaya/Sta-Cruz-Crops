import type { Feature, FeatureCollection, MultiPolygon, Polygon } from "geojson";
import type { LatLngBoundsExpression } from "leaflet";

export interface FarmProps {
  uid: string;
  farmId: number | null;
  owner: string | null;
  ownerAge: number | null;
  cropType: string | null;
  datePlanted: string | null;
  areaHa: number;
  areaHaAttr: number | null;
  classification: string; // NDVI class for the active image date once loaded, else the digitized class
  digitizedClass?: string;
  municipality: string;
  barangay: string | null;
}

export type Farm = Feature<Polygon | MultiPolygon, FarmProps>;
export type FarmCollection = FeatureCollection<Polygon | MultiPolygon, FarmProps>;

export interface Scene {
  date: string;
  file: string;
  bounds: LatLngBoundsExpression;
  width: number;
  height: number;
  validPct: number;
}

export interface ImageryIndex {
  area: string;
  product: string;
  scenes: Scene[];
}
