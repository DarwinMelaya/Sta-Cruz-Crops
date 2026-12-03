import { useEffect, useRef } from "react";
import * as maplibregl from "maplibre-gl";
import type { GeoJSONSource, Map as MapLibreMap } from "maplibre-gl";
import { setWorkerUrl } from "maplibre-gl";
import maplibreWorkerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import "maplibre-gl/dist/maplibre-gl.css";
import bbox from "@turf/bbox";
import type { Farm, FarmCollection } from "../../types/farm";
import { CLASS_COLORS, SELECTED } from "../../lib/farmStyle";

setWorkerUrl(maplibreWorkerUrl);

const SRC = "farms";
const PITCH = 62;
const BEARING = -22;
const NO_DATA_COLOR = "#94a3b8";

interface Props {
  farms: FarmCollection;
  selected: Farm | null;
  onSelect: (f: Farm) => void;
  showFarms: boolean;
}

const colorExpr = [
  "match", ["get", "classification"],
  ...Object.entries(CLASS_COLORS).flat(),
  NO_DATA_COLOR,
] as unknown as maplibregl.ExpressionSpecification;

export default function FarmMap3D({ farms, selected, onSelect, showFarms }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const readyRef = useRef(false);
  const latest = useRef({ farms, selected, onSelect, showFarms });

  // Push data, visibility, selection and camera into the map; safe to call before load (no-op).
  const sync = () => {
    const map = mapRef.current;
    if (!map || !readyRef.current) return;
    const { farms, selected, showFarms } = latest.current;
    (map.getSource(SRC) as GeoJSONSource).setData(farms);
    for (const id of ["farm-extrusion", "farm-outline"]) map.setLayoutProperty(id, "visibility", showFarms ? "visible" : "none");
    const uid = selected?.properties.uid ?? "";
    map.setFilter("farm-selected", ["==", ["get", "uid"], uid]);
    const target = selected ?? (farms.features.length ? farms : null);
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
    latest.current = { farms, selected, onSelect, showFarms };
    sync();
  }, [farms, selected, onSelect, showFarms]);

  return <div ref={host} className="h-full w-full" />;
}
