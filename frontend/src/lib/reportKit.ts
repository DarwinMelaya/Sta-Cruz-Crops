import type { FeatureCollection, Geometry } from "geojson";
import type { Farm, FarmCollection, ImageryIndex } from "../types/farm";
import { farmNdvi, loadRaster, type Raster } from "./ndvi";
import type { Props as GeoProps } from "./datasetGeo";

export type Orientation = "landscape" | "portrait";
export type ReportTemplate = "standard" | "outlook";

export interface ReportParts {
  logos: boolean;
  legend: boolean;
  table: boolean;
  description: boolean;
  scale: boolean; // north arrow, scale bar, CRS, city seal
  footer: boolean;
}
export const ALL_PARTS: ReportParts = { logos: true, legend: true, table: true, description: true, scale: true, footer: true };

export interface ReportObject { id: string; label: string; x: number; y: number; w: number; h: number }
export interface ReportField { key: string; object: string; label: string; value: string; def: string; multiline: boolean }
export interface ReportLayout { canvas: HTMLCanvasElement; objects: ReportObject[]; fields: ReportField[] }

export interface ReportOptions {
  farms: FarmCollection;       // already filtered
  imagery: ImageryIndex;
  /** NDVI images uploaded for another municipality: replaces the bundled Sta. Cruz scenes and region wording. */
  uploaded?: { frames: { date: string; load: () => Promise<Raster> }[]; brgys?: FeatureCollection<Geometry, GeoProps> };
  template?: ReportTemplate;   // default "standard" (all dates on one sheet); "outlook" = one map sheet per date
  orientation: Orientation;
  dates?: string[];            // default: all scenes
  parts?: Partial<ReportParts>; // default: everything
  title?: string;              // default: from filtered barangay
  description?: string;        // default: auto-generated summary
  texts?: Record<string, string>; // per-field overrides, keyed "<object>.<name>"
}

export const GREEN = "#146130";
export const GOLD = "#d4a72c";
export const BG = "#f1f5ee";
export const FONT = "'Segoe UI', Arial, sans-serif";

export const loadImg = (src: string, cors = false) =>
  new Promise<HTMLImageElement>((res, rej) => {
    const i = new Image();
    if (cors) i.crossOrigin = "anonymous";
    i.onload = () => res(i);
    i.onerror = () => rej(new Error(`image failed: ${src.slice(0, 40)}`));
    i.src = src;
  });

export const fmtDate = (d: string, long: boolean) =>
  new Date(`${d}T00:00:00Z`).toLocaleDateString("en-US", {
    month: long ? "long" : "short", day: "numeric", year: "numeric", timeZone: "UTC",
  });

export function wrap(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const lines: string[] = [];
  for (const para of text.split("\n")) {
    let line = "";
    for (const w of para.split(/\s+/).filter(Boolean)) {
      const t = line ? `${line} ${w}` : w;
      if (ctx.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t;
    }
    lines.push(line);
  }
  return lines;
}

export interface SceneStat { date: string; raster: Raster; mean: number | null; ha: number; count: number; cropHa: number }

/** Pixel-weighted mean NDVI over the parcels, plus parcel area and the part of it that is standing crop. */
export function sceneStats(date: string, raster: Raster, farms: Farm[]): SceneStat {
  let sum = 0, px = 0, ha = 0, count = 0, cropHa = 0;
  for (const f of farms) {
    const s = farmNdvi(raster, f);
    if (s.mean !== null && s.pixels > 0) {
      sum += s.mean * s.pixels; px += s.pixels; ha += f.properties.areaHa; count++;
      cropHa += f.properties.areaHa * (s.cropPx / s.pixels);
    }
  }
  return { date, raster, mean: px ? sum / px : null, ha, count, cropHa };
}

/** Drawing helpers for one sheet. Text never runs past the width or height it is given. */
export function makeSheet(o: ReportOptions, W: number, H: number) {
  const canvas = document.createElement("canvas");
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, W, H);

  const objects: ReportObject[] = [];
  const add = (id: string, label: string, x: number, y: number, w: number, h: number) =>
    objects.push({ id, label, x: Math.round(x), y: Math.round(y), w: Math.ceil(w), h: Math.ceil(h) });

  // Every editable piece of text goes through fld(): it applies an override and records the field for the editor.
  const fields: ReportField[] = [];
  const fld = (object: string, name: string, label: string, def: string, multiline = false) => {
    const key = `${object}.${name}`;
    const value = o.texts?.[key] ?? def;
    fields.push({ key, object, label, value, def, multiline });
    return value;
  };

  const font = (size: number, weight: string) => { ctx.font = `${weight} ${size}px ${FONT}`; };

  /** Shrinks the font until the text fits maxW; below `min` the text is cut with an ellipsis instead. */
  const fitted = (t: string, maxW: number, size: number, weight = "400", min = 22) => {
    let s = size;
    font(s, weight);
    while (ctx.measureText(t).width > maxW && s > min) { s -= 2; font(s, weight); }
    if (ctx.measureText(t).width > maxW) {
      let cut = t;
      while (cut.length > 1 && ctx.measureText(`${cut}…`).width > maxW) cut = cut.slice(0, -1);
      return { t: `${cut}…`, size: s };
    }
    return { t, size: s };
  };

  /** Single line, fitted into maxW. */
  const text = (t: string, x: number, y: number, size: number, color = "#fff", weight = "400", align: CanvasTextAlign = "left", maxW = Infinity) => {
    const f = Number.isFinite(maxW) ? fitted(t, maxW, size, weight) : { t, size };
    font(f.size, weight); ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = "middle";
    ctx.fillText(f.t, x, y);
  };

  /** Wrapped paragraph that shrinks (down to `min`) and finally truncates so it stays inside w x h. */
  const para = (t: string, x: number, y: number, w: number, h: number, size: number, color = "#1e293b", min = 24, align: CanvasTextAlign = "left") => {
    let s = size;
    let lines: string[];
    for (;;) {
      font(s, "400");
      lines = wrap(ctx, t, w);
      if (lines.length * s * 1.38 <= h || s <= min) break;
      s -= 2;
    }
    const lh = s * 1.38, fit = Math.max(1, Math.floor(h / lh));
    if (lines.length > fit) {
      lines = lines.slice(0, fit);
      let last = lines[fit - 1];
      while (last.length > 1 && ctx.measureText(`${last}…`).width > w) last = last.slice(0, -1);
      lines[fit - 1] = `${last}…`;
    }
    ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = "top";
    const ax = align === "center" ? x + w / 2 : align === "right" ? x + w : x;
    lines.forEach((l, i) => ctx.fillText(l, ax, y + i * lh));
  };

  const logo = (img: HTMLImageElement, cx: number, cy: number, r: number) => {
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fillStyle = "#fff"; ctx.fill();
    ctx.lineWidth = 8; ctx.strokeStyle = GOLD; ctx.stroke();
    ctx.clip();
    const s = (r * 2 * 0.94) / Math.min(img.width, img.height);
    ctx.drawImage(img, cx - (img.width * s) / 2, cy - (img.height * s) / 2, img.width * s, img.height * s);
    ctx.restore();
  };

  /** White panel with a green heading bar. The heading is fitted so it cannot spill out. */
  const box = (x: number, y: number, w: number, h: number, head: string) => {
    ctx.fillStyle = "#fff"; ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = "#cbd5c8"; ctx.lineWidth = 3; ctx.strokeRect(x, y, w, h);
    ctx.fillStyle = GREEN; ctx.fillRect(x, y, w, 80);
    text(head, x + 30, y + 40, 40, "#fff", "700", "left", w - 60);
  };

  return { canvas, ctx, objects, fields, add, fld, font, fitted, text, para, logo, box };
}
export type Sheet = ReturnType<typeof makeSheet>;

export function reportTitle(farms: FarmCollection, fallback: string, region = "Marinduque") {
  const b = [...new Set(farms.features.map((f) => f.properties.barangay).filter(Boolean))];
  const m = [...new Set(farms.features.map((f) => f.properties.municipality).filter(Boolean))];
  const place = [b.length === 1 ? `Brgy. ${b[0]}` : b.length > 1 ? `${b.length} barangays` : fallback, m.length === 1 ? m[0] : ""]
    .filter(Boolean).join(", ");
  return (region ? `${place}, ${region}` : place).toUpperCase();
}

export const defaultTitle = (o: ReportOptions) =>
  o.title?.trim() || (o.uploaded ? reportTitle(o.farms, "", "") : reportTitle(o.farms, o.imagery.area));

/** Scenes this report covers, in date order, after the date filter. */
export const reportFrames = (o: ReportOptions) =>
  (o.uploaded?.frames ?? o.imagery.scenes.map((s) => ({ date: s.date, load: () => loadRaster(s) })))
    .filter((s) => !o.dates || o.dates.includes(s.date));

