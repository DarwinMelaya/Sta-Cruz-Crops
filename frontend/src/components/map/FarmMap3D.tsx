import { useEffect, useRef } from "react";
import * as maplibregl from "maplibre-gl";
import type { GeoJSONSource, Map as MapLibreMap } from "maplibre-gl";
import { setWorkerUrl } from "maplibre-gl";
import maplibreWorkerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import "maplibre-gl/dist/maplibre-gl.css";
import bbox from "@turf/bbox";
import type { FeatureCollection, Geometry } from "geojson";
import type { Farm, FarmCollection } from "../../types/farm";
import type { DatasetGeo, Props as GeoProps } from "../../lib/datasetGeo";
import { CLASS_COLORS, SELECTED } from "../../lib/farmStyle";

setWorkerUrl(maplibreWorkerUrl);

const SRC = "farms";
const PITCH = 62;
const BEARING = -22;
const NO_DATA_COLOR = "#94a3b8";
const CROPS_SRC = "ds-crops";
const BRGYS_SRC = "ds-brgys";
const EMPTY: FeatureCollection<Geometry, GeoProps> = { type: "FeatureCollection", features: [] };
const merge = (parts: FeatureCollection<Geometry, GeoProps>[]): FeatureCollection<Geometry, GeoProps> =>
  parts.length ? { type: "FeatureCollection", features: parts.flatMap((p) => p.features) } : EMPTY;

interface Props {
  farms: FarmCollection;
  selected: Farm | null;
  onSelect: (f: Farm) => void;
  showFarms: boolean;
  datasets?: { id: string; geo: DatasetGeo }[]; // uploaded municipality layers
  showCrops?: boolean;
  showBrgys?: boolean;
  cropColors?: FarmCollection | null; // uploaded parcels classified by NDVI for the chosen date; replaces the plain green crops
}

const colorExpr = [
  "match", ["get", "classification"],
  ...Object.entries(CLASS_COLORS).flat(),
  NO_DATA_COLOR,
] as unknown as maplibregl.ExpressionSpecification;

const NO_DATASETS: { id: string; geo: DatasetGeo }[] = [];

export default function FarmMap3D({ farms, selected, onSelect, showFarms, datasets = NO_DATASETS, showCrops = true, showBrgys = true, cropColors = null }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const readyRef = useRef(false);
  const latest = useRef({ farms, selected, onSelect, showFarms, datasets, showCrops, showBrgys, cropColors });

  // Push data, visibility, selection and camera into the map; safe to call before load (no-op).
  const sync = () => {
    const map = mapRef.current;
    if (!map || !readyRef.current) return;
    const { farms, selected, showFarms, datasets, showCrops, showBrgys, cropColors } = latest.current;
    (map.getSource(SRC) as GeoJSONSource).setData(farms);
    const crops = cropColors ? (cropColors as unknown as FeatureCollection<Geometry, GeoProps>) : merge(datasets.map((d) => d.geo.crops)), brgys = merge(datasets.map((d) => d.geo.brgys));
    (map.getSource(CROPS_SRC) as GeoJSONSource).setData(crops);
    (map.getSource(BRGYS_SRC) as GeoJSONSource).setData(brgys);
    map.setPaintProperty("ds-crops-extrusion", "fill-extrusion-color", cropColors ? colorExpr : "#22c55e");
    map.setLayoutProperty("ds-crops-extrusion", "visibility", showCrops ? "visible" : "none");
    map.setLayoutProperty("ds-brgys-outline", "visibility", showBrgys ? "visible" : "none");
    for (const id of ["farm-extrusion", "farm-outline"]) map.setLayoutProperty(id, "visibility", showFarms ? "visible" : "none");
    const uid = selected?.properties.uid ?? "";
    map.setFilter("farm-selected", ["==", ["get", "uid"], uid]);
    const area = brgys.features.length ? brgys : crops;
    const target = selected ?? (area.features.length ? area : farms.features.length ? farms : null);
    if (target) {
      const [w, s, e, n] = bbox(target);
      map.fitBounds([[w, s], [e, n]], { padding: 72, maxZoom: selected ? 18 : 16, duration: 900, pitch: PITCH, bearing: BEARING });
    }
  };

  useEffect(() => {
    if (!host.current) return;
    const map = new maplibregl.Map({
      container: host.current,
      style: "https://tiles.openfreemap.org/styles/liberty",
      center: [121.996, 13.49],
      zoom: 14,
      pitch: PITCH,
      bearing: BEARING,
      attributionControl: false,
    });
    map.addControl(new maplibregl.AttributionControl({ compact: true }), "bottom-left");
    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), "top-left");
    map.dragRotate.enable();
    map.touchPitch.enable();

    const popup = new maplibregl.Popup({ closeButton: false, closeOnClick: false, offset: 8 });
    map.on("load", () => {
      map.addSource(SRC, { type: "geojson", data: latest.current.farms, promoteId: "uid" });
      map.addSource(CROPS_SRC, { type: "geojson", data: EMPTY });
      map.addSource(BRGYS_SRC, { type: "geojson", data: EMPTY });
      map.addLayer({
        id: "ds-crops-extrusion", type: "fill-extrusion", source: CROPS_SRC,
        paint: { "fill-extrusion-color": "#22c55e", "fill-extrusion-height": 6, "fill-extrusion-opacity": 0.5 },
      });
      map.addLayer({ id: "ds-brgys-outline", type: "line", source: BRGYS_SRC, paint: { "line-color": "#facc15", "line-width": 2 } });
      map.addLayer({
        id: "farm-extrusion", type: "fill-extrusion", source: SRC,
        paint: { "fill-extrusion-color": colorExpr, "fill-extrusion-height": 6, "fill-extrusion-opacity": 0.7 },
      });
      map.addLayer({ id: "farm-outline", type: "line", source: SRC, paint: { "line-color": colorExpr, "line-width": 1.5 } });
      map.addLayer({
        id: "farm-selected", type: "line", source: SRC, filter: ["==", ["get", "uid"], ""],
        paint: { "line-color": SELECTED, "line-width": 4 },
      });
      readyRef.current = true;
      sync();
    });
    map.on("click", "farm-extrusion", (e) => {
      const uid = e.features?.[0]?.properties?.uid;
      const f = latest.current.farms.features.find((x) => x.properties.uid === uid);
      if (f) latest.current.onSelect(f);
    });
    map.on("mousemove", "farm-extrusion", (e) => {
      map.getCanvas().style.cursor = "pointer";
      const p = e.features?.[0]?.properties;
      if (p) popup.setLngLat(e.lngLat).setText(`Farm ${p.farmId ?? "—"} · ${Number(p.areaHa).toFixed(2)} ha`).addTo(map);
    });
    map.on("mouseleave", "farm-extrusion", () => { map.getCanvas().style.cursor = ""; popup.remove(); });

    const ro = new ResizeObserver(() => map.resize());
    ro.observe(host.current);
    mapRef.current = map;
    return () => {
      ro.disconnect();
      popup.remove();
      map.remove();
      mapRef.current = null;
      readyRef.current = false;
    };
  }, []);

  useEffect(() => {
    latest.current = { farms, selected, onSelect, showFarms, datasets, showCrops, showBrgys, cropColors };
    sync();
  }, [farms, selected, onSelect, showFarms, datasets, showCrops, showBrgys, cropColors]);

  return <div ref={host} className="h-full w-full" />;
}
