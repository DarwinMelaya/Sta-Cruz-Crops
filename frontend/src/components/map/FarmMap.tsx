import { useEffect, useMemo, useRef } from "react";
import { GeoJSON, LayersControl, MapContainer, TileLayer, useMap } from "react-leaflet";
import bbox from "@turf/bbox";
import type { Farm, FarmCollection } from "../../types/farm";
import type { Raster } from "../../lib/ndvi";
import { SELECTED, classColor } from "../../lib/farmStyle";
import NdviLayers from "./NdviLayers";
import { DatasetLayers } from "./DatasetMap";
import type { DatasetGeo } from "../../lib/datasetGeo";
import "leaflet/dist/leaflet.css";


interface Props {
  farms: FarmCollection;
  selected: Farm | null;
  onSelect: (f: Farm) => void;
  showFarms: boolean;
  before: Raster | null;
  after: Raster | null;
  split: number;
  opacity: number;
  datasets?: { id: string; geo: DatasetGeo }[];
  fitNdvi?: boolean;
  showCrops?: boolean;
  showBrgys?: boolean;
}

function FitTo({ farms, selected }: { farms: FarmCollection; selected: Farm | null }) {
  const map = useMap();
  const first = useRef(true);
  useEffect(() => {
    const target = selected ?? (farms.features.length ? farms : null);
    if (!target) return;
    const [w, s, e, n] = bbox(target);
    map.fitBounds([[s, w], [n, e]], { padding: [40, 40], maxZoom: selected ? 19 : 17, animate: !first.current });
    first.current = false;
  }, [map, farms, selected]);
  return null;
}

export default function FarmMap({ farms, selected, onSelect, showFarms, before, after, split, opacity, datasets = [], fitNdvi = false, showCrops = true, showBrgys = true }: Props) {
  const selectedId = selected?.properties.uid;
  // Remount GeoJSON when the visible set or selection changes so styles/handlers refresh.
  const key = useMemo(() => `${farms.features.length}-${farms.features[0]?.properties.uid}-${farms.features.map((f) => f.properties.classification[0]).join("")}-${selectedId}`, [farms, selectedId]);

  return (
    <MapContainer center={[13.49, 121.996]} zoom={15} maxZoom={20} className="h-full w-full" zoomControl>
      <LayersControl position="topright">
        <LayersControl.BaseLayer checked name="Satellite (Esri, current)">
          <TileLayer
            attribution="Tiles &copy; Esri, Maxar, Earthstar Geographics"
            url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
            maxNativeZoom={18}
            maxZoom={20}
          />
        </LayersControl.BaseLayer>
        <LayersControl.BaseLayer name="OpenStreetMap">
          <TileLayer
            attribution="&copy; OpenStreetMap contributors"
            url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
            maxNativeZoom={19}
            maxZoom={20}
          />
        </LayersControl.BaseLayer>
      </LayersControl>

      <NdviLayers before={before} after={after} split={split} opacity={opacity} fit={fitNdvi} />

      {showFarms && (
        <GeoJSON
          key={key}
          data={farms}
          style={(f) => {
            const p = (f as Farm).properties;
            const sel = p.uid === selectedId;
            return {
              color: sel ? SELECTED : classColor(p.classification),
              weight: sel ? 3 : 1.5,
              fillColor: classColor(p.classification),
              fillOpacity: sel ? 0.35 : 0.12,
            };
          }}
          onEachFeature={(f, layer) => {
            const p = (f as Farm).properties;
            layer.bindTooltip(`Farm ${p.farmId ?? "—"} · ${p.areaHa.toFixed(2)} ha`, { sticky: true });
            layer.on("click", () => onSelect(f as Farm));
          }}
        />
      )}
      {datasets.map((d) => <DatasetLayers key={d.id} geo={d.geo} fit showCrops={showCrops} showBrgys={showBrgys} />)}
      <FitTo farms={farms} selected={selected} />
    </MapContainer>
  );
}

