import * as shapefile from "shapefile";
import proj4 from "proj4";
import type { FeatureCollection, Geometry } from "geojson";

export interface StoredFile { layer: string; ext: string; bytes: Uint8Array }
export type Props = Record<string, unknown>;
export interface DatasetGeo { brgys: FeatureCollection<Geometry, Props>; crops: FeatureCollection<Geometry, Props> }

type Coords = number[] | Coords[];
const reproject = (t: proj4.Converter) => {
  const go = (c: Coords): Coords => (typeof c[0] === "number" ? t.forward(c as number[]) : (c as Coords[]).map(go));
  return go;
};

// Reads one stored layer (shp + dbf + prj) into WGS84 GeoJSON, using the layer's own .prj.
const readLayer = async (files: StoredFile[], layer: string) => {
  const get = (ext: string) => files.find((f) => f.layer === layer && f.ext === ext)?.bytes;
  const shp = get("shp"), dbf = get("dbf"), prj = get("prj");
  if (!shp || !dbf || !prj) throw new Error(`${layer} layer is incomplete`);
  const t = proj4(new TextDecoder().decode(prj), "EPSG:4326");
  const go = reproject(t);
  const fc = (await shapefile.read(shp.buffer as ArrayBuffer, dbf.buffer as ArrayBuffer)) as FeatureCollection<Geometry, Props>;
  fc.features.forEach((f) => {
    if (f.geometry && "coordinates" in f.geometry) f.geometry = { ...f.geometry, coordinates: go(f.geometry.coordinates as Coords) } as Geometry;
  });
  delete fc.bbox; // the shapefile header bbox is still in the source CRS (metres); turf would trust it
  return fc;
};

export const loadDatasetGeo = async (files: StoredFile[]): Promise<DatasetGeo> => ({
  brgys: await readLayer(files, "Brgys"),
  crops: await readLayer(files, "Crops"),
});

// Short hover text: a name-like attribute if there is one, else the first few values.
export const labelOf = (p: Props) => {
  const key = Object.keys(p).find((k) => /name|adm4_en|brgy|barangay/i.test(k) && p[k]);
  if (key) return String(p[key]);
  return Object.entries(p).filter(([, v]) => v !== null && v !== "").slice(0, 3).map(([k, v]) => `${k}: ${v}`).join(" · ");
};
