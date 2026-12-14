import { fromArrayBuffer, fromUrl, type GeoTIFF } from "geotiff";
import inside from "@turf/boolean-point-in-polygon";
import bbox from "@turf/bbox";
import type { Farm, Scene } from "../types/farm";

// Stops from src/data/stacruz/ndvi-palette.qml (QGIS pseudocolor, interpolated).
export const STOPS: [number, string][] = [
  [0, "#ffffff"], [0.1, "#ce7e45"], [0.2, "#fcd163"], [0.3, "#66a000"], [0.4, "#207401"],
  [0.5, "#056201"], [0.6, "#004c00"], [0.7, "#023b01"], [0.8, "#023b01"], [0.9, "#012e01"], [1, "#011301"],
];
const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const RAMP = STOPS.map(([v, c]) => [v, rgb(c)] as const);

export const NDVI_GRADIENT = `linear-gradient(to right, ${STOPS.map(([v, c]) => `${c} ${v * 100}%`).join(", ")})`;

export function ndviColor(v: number): [number, number, number] {
  const x = Math.min(1, Math.max(0, v));
  for (let i = 1; i < RAMP.length; i++) {
    if (x <= RAMP[i][0]) {
      const [v0, c0] = RAMP[i - 1];
      const [v1, c1] = RAMP[i];
      const t = (x - v0) / (v1 - v0);
      return [0, 1, 2].map((k) => Math.round(c0[k] + (c1[k] - c0[k]) * t)) as [number, number, number];
    }
  }
  return RAMP[RAMP.length - 1][1] as unknown as [number, number, number];
}

export interface Raster {
  values: Float32Array;
  width: number;
  height: number;
  bounds: [number, number, number, number]; // west, south, east, north
  url: string; // PNG data URL colored with the NDVI palette
}

const cache = new Map<string, Promise<Raster>>();

async function toRaster(tif: GeoTIFF): Promise<Raster> {
  const img = await tif.getImage();
  const [band] = (await img.readRasters()) as unknown as Float32Array[];
  const width = img.getWidth();
  const height = img.getHeight();
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  const data = ctx.createImageData(width, height);
  band.forEach((v, i) => {
    if (!Number.isFinite(v)) return; // NoData stays transparent
    const [r, g, b] = ndviColor(v);
    data.data.set([r, g, b, 255], i * 4);
  });
  ctx.putImageData(data, 0, 0);
  return {
    values: band,
    width,
    height,
    bounds: img.getBoundingBox() as [number, number, number, number],
    url: canvas.toDataURL("image/png"),
  };
}

const memo = (key: string, make: () => Promise<Raster>) => {
  let p = cache.get(key);
  if (!p) { p = make(); cache.set(key, p); p.catch(() => cache.delete(key)); }
  return p;
};

export const loadRaster = (scene: Scene) => memo(scene.file, async () => toRaster(await fromUrl(`/data/imagery/${scene.file}`)));

/** Raster for an uploaded GeoTIFF; `key` (the NDVI row id) caches it, `fetchBytes` runs only on a miss. */
export const loadUploadedRaster = (key: string, fetchBytes: () => Promise<ArrayBuffer>) =>
  memo(`upload:${key}`, async () => toRaster(await fromArrayBuffer(await fetchBytes())));

/** Same classes as the digitized layer, from mean NDVI (palette: brown <0.2, yellow 0.2-0.4, green >=0.4). */
export const ndviClass = (mean: number | null) =>
  mean === null ? "No data" : mean < 0.2 ? "Bare Land" : mean < 0.4 ? "Sparse Vegetation" : "Dense Rice";

/** NDVI at or above this counts as standing crop (below it: bare land). */
export const CROP_MIN = 0.2;

export interface FarmNdvi {
  mean: number | null;
  cropPx: number; // pixels inside the farm with NDVI >= CROP_MIN
  min: number | null;
  max: number | null;
  pixels: number;
}

/** NDVI statistics from raster pixels whose centre falls inside the farm polygon. */
export function farmNdvi(r: Raster, farm: Farm): FarmNdvi {
  const [west, south, east, north] = r.bounds;
  const dx = (east - west) / r.width;
  const dy = (north - south) / r.height;
  const [fw, fs, fe, fn] = bbox(farm);
  const c0 = Math.max(0, Math.floor((fw - west) / dx));
  const c1 = Math.min(r.width - 1, Math.floor((fe - west) / dx));
  const r0 = Math.max(0, Math.floor((north - fn) / dy));
  const r1 = Math.min(r.height - 1, Math.floor((north - fs) / dy));
  let sum = 0, n = 0, crop = 0, min = Infinity, max = -Infinity;
  for (let row = r0; row <= r1; row++) {
    for (let col = c0; col <= c1; col++) {
      const v = r.values[row * r.width + col];
      if (!Number.isFinite(v)) continue;
      if (!inside([west + (col + 0.5) * dx, north - (row + 0.5) * dy], farm)) continue;
      sum += v; n++; if (v >= CROP_MIN) crop++; min = Math.min(min, v); max = Math.max(max, v);
    }
  }
  return n ? { mean: sum / n, cropPx: crop, min, max, pixels: n } : { mean: null, cropPx: 0, min: null, max: null, pixels: 0 };
}
