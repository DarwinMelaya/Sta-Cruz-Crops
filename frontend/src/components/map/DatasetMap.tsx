import { useEffect, useMemo } from "react";
import { GeoJSON, LayersControl, MapContainer, TileLayer, useMap, type GeoJSONProps } from "react-leaflet";
import { canvas, type Canvas, type Layer, type LeafletMouseEvent } from "leaflet";
import bbox from "@turf/bbox";
import { labelOf, type DatasetGeo, type Props } from "../../lib/datasetGeo";
import "leaflet/dist/leaflet.css";

export const FitTo = ({ geo }: { geo: DatasetGeo }) => {
  const map = useMap();
  useEffect(() => {
    const [w, s, e, n] = bbox(geo.brgys.features.length ? geo.brgys : geo.crops);
    if ([w, s, e, n].every(Number.isFinite)) map.fitBounds([[s, w], [n, e]], { padding: [20, 20] });
  }, [map, geo]);
  return null;
};

// Tooltip text goes in as a DOM node, never HTML: attribute values come from uploaded files.
// Built on first hover only: thousands of parcels would otherwise each create a tooltip up front.
const tip = (f: { properties: Props }, layer: Layer) => {
  layer.once("mouseover", (e: LeafletMouseEvent) => {
    const el = document.createElement("span");
    el.textContent = labelOf(f.properties ?? {});
    layer.bindTooltip(el, { sticky: true }).openTooltip(e.latlng);
  });
};

// react-leaflet hands all props to L.geoJSON as options, but its types leave out Leaflet's per-layer `renderer`.
const onCanvas = (renderer: Canvas) => ({ renderer }) as unknown as Partial<GeoJSONProps>;

const CROPS_STYLE = { color: "#22c55e", weight: 1, fillColor: "#22c55e", fillOpacity: 0.3 };
const BRGYS_STYLE = { color: "#facc15", weight: 2, fillOpacity: 0 };

// Crops + barangay outlines of one uploaded dataset, for use inside any react-leaflet map.
// Drawn on a canvas (same look as SVG): tens of thousands of parcels are too many DOM nodes.
export const DatasetLayers = ({ geo, fit, showCrops = true, showBrgys = true }: { geo: DatasetGeo; fit?: boolean; showCrops?: boolean; showBrgys?: boolean }) => {
  const renderer = useMemo(() => canvas({ padding: 0.5 }), []);
  return (
    <>
      {showCrops && <GeoJSON data={geo.crops} style={CROPS_STYLE} {...onCanvas(renderer)} onEachFeature={tip} />}
      {showBrgys && <GeoJSON data={geo.brgys} style={BRGYS_STYLE} {...onCanvas(renderer)} onEachFeature={tip} />}
      {fit && <FitTo geo={geo} />}
    </>
  );
};

const DatasetMap = ({ geo }: { geo: DatasetGeo }) => {
  const renderer = useMemo(() => canvas({ padding: 0.5 }), []);
  return (
  <MapContainer center={[12.9, 121.4]} zoom={8} maxZoom={20} preferCanvas className="h-full w-full">
    <TileLayer
      attribution="Tiles &copy; Esri, Maxar, Earthstar Geographics"
      url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
      maxNativeZoom={18}
      maxZoom={20}
    />
    <LayersControl position="topright">
      <LayersControl.Overlay checked name="Crops">
        <GeoJSON data={geo.crops} style={CROPS_STYLE} {...onCanvas(renderer)} onEachFeature={tip} />
      </LayersControl.Overlay>
      <LayersControl.Overlay checked name="Barangays">
        <GeoJSON data={geo.brgys} style={BRGYS_STYLE} {...onCanvas(renderer)} onEachFeature={tip} />
      </LayersControl.Overlay>
    </LayersControl>
    <FitTo geo={geo} />
  </MapContainer>
  );
};

export default DatasetMap;
