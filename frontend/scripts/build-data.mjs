// Converts QGIS data in src/data/stacruz into static files served from public/data.
// Run: npm run build:data   (re-run whenever the GIS admin updates the source layers)
import * as shapefile from "shapefile";
import proj4 from "proj4";
import { fromFile } from "geotiff";
import area from "@turf/area";
import centroid from "@turf/centroid";
import inside from "@turf/boolean-point-in-polygon";
import { copyFileSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";

const SRC = "src/data/stacruz/";
const OUT = "public/data/";
const MUNICIPALITY = "Santa Cruz";
const CLASSES = [
  ["StaCruz_DenseRice_farm", "Dense Rice"],
  ["StaCruz_SparseVegetation_farm", "Sparse Vegetation"],
  ["StaCruz_BareLand_farm", "Bare Land"],
];

mkdirSync(OUT + "imagery", { recursive: true });

// Barangay layer is WGS 84 / UTM 51N; farms are EPSG:4326.
const toWgs84 = proj4("+proj=utm +zone=51 +datum=WGS84 +units=m +no_defs", "EPSG:4326");
const reproject = (c) => (typeof c[0] === "number" ? toWgs84.forward(c) : c.map(reproject));
const brgys = (await shapefile.read(SRC + "Training Files/Santa Cruz/Sta Cruz_Brgys.shp")).features.map((b) => ({
  ...b,
  geometry: { ...b.geometry, coordinates: reproject(b.geometry.coordinates) },
}));
const barangayOf = (f) => {
  const c = centroid(f);
  return brgys.find((b) => inside(c, b))?.properties.adm4_en ?? null;
};

const clean = (v) => (v === null || v === undefined || v === "" ? null : v);
// QGIS empty dates come through as 1899-12-30; treat those as missing.
const isoDate = (d) => (d instanceof Date && d.getFullYear() > 1900 ? d.toISOString().slice(0, 10) : null);
const features = [];
for (const [file, classification] of CLASSES) {
  const dir = SRC + "Training Files/2 Digitization/";
  const { features: fs } = await shapefile.read(dir + file + ".shp", dir + file + ".dbf");
  for (const [i, f] of fs.entries()) {
    const p = f.properties;
    features.push({
      type: "Feature",
      geometry: f.geometry,
      properties: {
        uid: `${classification.replace(/\s/g, "")}-${i + 1}`,
        farmId: clean(p.FarmID),
        owner: clean(p.FarmOwner),
        ownerAge: clean(p.OwnerAge),
        cropType: clean(p.CropType),
        datePlanted: isoDate(p.DatePlntd),
        areaHa: +(area(f) / 10000).toFixed(4),
        areaHaAttr: clean(p.Area_la),
        classification,
        municipality: MUNICIPALITY,
        barangay: barangayOf(f),
      },
    });
  }
}
writeFileSync(OUT + "farms.geojson", JSON.stringify({ type: "FeatureCollection", features }));
console.log("farms:", features.length);

// Imagery: copy GeoTIFFs and index them (date from file name, bounds/valid % from the raster).
const IMG = SRC + "Aturan Farms/";
const scenes = [];
for (const name of readdirSync(IMG).filter((n) => n.endsWith(".tif")).sort()) {
  const m = name.match(/(\d{4})(\d{2})(\d{2})\.tif$/);
  if (!m) continue;
  const tif = await fromFile(IMG + name);
  const img = await tif.getImage();
  const [west, south, east, north] = img.getBoundingBox();
  const [band] = await img.readRasters();
  let valid = 0;
  for (const v of band) if (Number.isFinite(v)) valid++;
  copyFileSync(IMG + name, OUT + "imagery/" + name);
  scenes.push({
    date: `${m[1]}-${m[2]}-${m[3]}`,
    file: name,
    bounds: [[south, west], [north, east]],
    width: img.getWidth(),
    height: img.getHeight(),
    validPct: +((valid / band.length) * 100).toFixed(1),
  });
}
writeFileSync(
  OUT + "imagery/index.json",
  JSON.stringify({
    area: "Aturan Farm",
    product: "Sentinel-2 NDVI (single band, EPSG:4326)",
    scenes,
  }),
);
console.log("scenes:", scenes.map((s) => s.date).join(", "));
