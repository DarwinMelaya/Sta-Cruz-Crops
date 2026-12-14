import { useEffect } from "react";
import { ImageOverlay, Pane, useMap } from "react-leaflet";
import type { Raster } from "../../lib/ndvi";

interface Props {
  before: Raster | null;
  after: Raster | null; // null unless comparing
  split: number; // 0-100, percent of map width
  opacity: number;
  fit?: boolean; // zoom to the "before" image when its extent changes (uploaded municipality NDVI)
}

const toBounds = ([w, s, e, n]: Raster["bounds"]): [[number, number], [number, number]] => [[s, w], [n, e]];

/** Clips each pane at the slider position so the two dates sit side by side. */
function useClip(split: number, comparing: boolean) {
  const map = useMap();
  useEffect(() => {
    const apply = () => {
      const before = map.getPane("before");
      const after = map.getPane("after");
      if (!before || !after) return;
      if (!comparing) {
        before.style.clipPath = after.style.clipPath = "";
        return;
      }
      // Pane origin moves while panning; convert the slider's screen x into pane coordinates.
      const x = map.containerPointToLayerPoint([(map.getSize().x * split) / 100, 0]).x;
      before.style.clipPath = `polygon(-99999px -99999px, ${x}px -99999px, ${x}px 99999px, -99999px 99999px)`;
      after.style.clipPath = `polygon(${x}px -99999px, 99999px -99999px, 99999px 99999px, ${x}px 99999px)`;
    };
    apply();
    map.on("move zoom resize viewreset", apply);
    return () => { map.off("move zoom resize viewreset", apply); };
  }, [map, split, comparing]);
}

/** Zoom to the shown image when its extent changes (a new municipality), not on each date change. */
function useFitImage(raster: Raster | null, on: boolean) {
  const map = useMap();
  const key = on && raster ? raster.bounds.join() : "";
  useEffect(() => {
    if (!key) return;
    const [w, s, e, n] = key.split(",").map(Number);
    map.fitBounds([[s, w], [n, e]]);
  }, [map, key]);
}

export default function NdviLayers({ before, after, split, opacity, fit = false }: Props) {
  useClip(split, !!after);
  useFitImage(before, fit);
  return (
    <>
      <Pane name="before" style={{ zIndex: 300 }}>
        {before && <ImageOverlay key={before.url.slice(-40)} url={before.url} bounds={toBounds(before.bounds)} opacity={opacity} className="ndvi-img" />}
      </Pane>
      <Pane name="after" style={{ zIndex: 301 }}>
        {after && <ImageOverlay key={after.url.slice(-40)} url={after.url} bounds={toBounds(after.bounds)} opacity={opacity} className="ndvi-img" />}
      </Pane>
    </>
  );
}
