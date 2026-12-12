import { useEffect } from "react";
import { GeoJSON, LayersControl, MapContainer, TileLayer, useMap } from "react-leaflet";
import type { Layer } from "leaflet";
import bbox from "@turf/bbox";
import { labelOf, type DatasetGeo, type Props } from "../../lib/datasetGeo";
import "leaflet/dist/leaflet.css";

const FitTo = ({ geo }: { geo: DatasetGeo }) => {
  const map = useMap();
  useEffect(() => {
    const [w, s, e, n] = bbox(geo.brgys.features.length ? geo.brgys : geo.crops);
    if ([w, s, e, n].every(Number.isFinite)) map.fitBounds([[s, w], [n, e]], { padding: [20, 20] });
  }, [map, geo]);
  return null;
};

// Tooltip text goes in as a DOM node, never HTML: attribute values come from uploaded files.
const tip = (f: { properties: Props }, layer: Layer) => {
  const el = document.createElement("span");
  el.textContent = labelOf(f.properties ?? {});
  layer.bindTooltip(el, { sticky: true });
};

const DatasetMap = ({ geo }: { geo: DatasetGeo }) => (
  <MapContainer center={[12.9, 121.4]} zoom={8} maxZoom={20} preferCanvas className="h-full w-full">
    <TileLayer
      attribution="Tiles &copy; Esri, Maxar, Earthstar Geographics"
      url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
      maxNativeZoom={18}
      maxZoom={20}
    />
    <LayersControl position="topright">
      <LayersControl.Overlay checked name="Crops">
        <GeoJSON data={geo.crops} style={{ color: "#22c55e", weight: 1, fillColor: "#22c55e", fillOpacity: 0.3 }} onEachFeature={tip} />
      </LayersControl.Overlay>
      <LayersControl.Overlay checked name="Barangays">
        <GeoJSON data={geo.brgys} style={{ color: "#facc15", weight: 2, fillOpacity: 0 }} onEachFeature={tip} />
      </LayersControl.Overlay>
    </LayersControl>
    <FitTo geo={geo} />
  </MapContainer>
);

export default DatasetMap;
