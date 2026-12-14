import bbox from "@turf/bbox";
import type { Farm, FarmCollection, ImageryIndex } from "../types/farm";
import { STOPS, farmNdvi, loadRaster, type Raster } from "./ndvi";
import dostLogo from "../data/stacruz/Pic/DOST.png";
import saraiLogo from "../data/stacruz/Pic/Sarai.png";
import cityLogo from "../data/stacruz/Pic/Sta_Cruz_Logo.png";

export type Orientation = "landscape" | "portrait";

const GREEN = "#146130";
const GOLD = "#d4a72c";
const BG = "#f1f5ee";
const FONT = "'Segoe UI', Arial, sans-serif";

const loadImg = (src: string) =>
  new Promise<HTMLImageElement>((res, rej) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = () => rej(new Error(`image failed: ${src.slice(0, 40)}`));
    i.src = src;
  });

const fmtDate = (d: string, long: boolean) =>
  new Date(`${d}T00:00:00Z`).toLocaleDateString("en-US", {
    month: long ? "long" : "short", day: "numeric", year: "numeric", timeZone: "UTC",
  });

function wrap(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const w of text.split(/\s+/)) {
    const t = line ? `${line} ${w}` : w;
    if (ctx.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t;
  }
  if (line) lines.push(line);
  return lines;
}

interface SceneStat { date: string; raster: Raster; mean: number | null; ha: number; count: number }

function sceneStats(date: string, raster: Raster, farms: Farm[]): SceneStat {
  let sum = 0, px = 0, ha = 0, count = 0;
  for (const f of farms) {
    const s = farmNdvi(raster, f);
    if (s.mean !== null && s.pixels > 0) { sum += s.mean * s.pixels; px += s.pixels; ha += f.properties.areaHa; count++; }
  }
  return { date, raster, mean: px ? sum / px : null, ha, count };
}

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
  uploaded?: { frames: { date: string; load: () => Promise<Raster> }[] };
  orientation: Orientation;
  dates?: string[];            // default: all scenes
  parts?: Partial<ReportParts>; // default: everything
  title?: string;              // default: from filtered barangay
  description?: string;        // default: auto-generated summary
  texts?: Record<string, string>; // per-field overrides, keyed "<object>.<name>"
}

export function reportTitle(farms: FarmCollection, fallback: string, region = "Marinduque") {
  const b = [...new Set(farms.features.map((f) => f.properties.barangay).filter(Boolean))];
  const m = [...new Set(farms.features.map((f) => f.properties.municipality).filter(Boolean))];
  const place = [b.length === 1 ? `Brgy. ${b[0]}` : b.length > 1 ? `${b.length} barangays` : fallback, m.length === 1 ? m[0] : ""]
    .filter(Boolean).join(", ");
  return (region ? `${place}, ${region}` : place).toUpperCase();
}

export async function buildReportLayout(o: ReportOptions): Promise<ReportLayout> {
  const scenes = (o.uploaded?.frames ?? o.imagery.scenes.map((s) => ({ date: s.date, load: () => loadRaster(s) })))
    .filter((s) => !o.dates || o.dates.includes(s.date));
  if (!scenes.length) throw new Error("No imagery scenes");
  const farms = o.farms.features;
  const [rasters, logos] = await Promise.all([
    Promise.all(scenes.map((s) => s.load())),
    Promise.all([dostLogo, saraiLogo, cityLogo].map(loadImg)),
  ]);
  const rImgs = await Promise.all(rasters.map((r) => loadImg(r.url)));
  const stats = scenes.map((s, i) => sceneStats(s.date, rasters[i], farms));
  const P = { ...ALL_PARTS, ...o.parts };
  // Every editable piece of text goes through fld(): it applies an override and records the field for the editor.
  const fields: ReportField[] = [];
  const fld = (object: string, name: string, label: string, def: string, multiline = false) => {
    const key = `${object}.${name}`;
    const value = o.texts?.[key] ?? def;
    fields.push({ key, object, label, value, def, multiline });
    return value;
  };
  const title = fld("header", "title", "Title", o.title?.trim() || (o.uploaded ? reportTitle(o.farms, "", "") : reportTitle(o.farms, o.imagery.area)));
  const first = scenes[0].date, last = scenes[scenes.length - 1].date;
  const totalHa = farms.reduce((t, f) => t + f.properties.areaHa, 0);

  const land = o.orientation === "landscape";
  const W = land ? 3507 : 2480, H = land ? 2480 : 3507;
  const cv = document.createElement("canvas");
  cv.width = W; cv.height = H;
  const ctx = cv.getContext("2d")!;
  ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, W, H);
  const objects: ReportObject[] = [];
  const add = (id: string, label: string, x: number, y: number, w: number, h: number) =>
    objects.push({ id, label, x: Math.round(x), y: Math.round(y), w: Math.ceil(w), h: Math.ceil(h) });

  const M = 60, HEAD = 340, FOOT = 110, GAP = 50;
  const text = (t: string, x: number, y: number, size: number, color = "#fff", weight = "400", align: CanvasTextAlign = "left") => {
    ctx.font = `${weight} ${size}px ${FONT}`; ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = "middle";
    ctx.fillText(t, x, y);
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

  // Header
  ctx.fillStyle = GREEN; ctx.fillRect(0, 0, W, HEAD);
  add("header", "Header", 0, 0, W, HEAD);
  ctx.fillStyle = GOLD; ctx.fillRect(0, HEAD - 14, W, 14);
  const R = 135, cy = (HEAD - 14) / 2;
  if (P.logos) { logo(logos[0], M + R, cy, R); logo(logos[1], W - M - R, cy, R); }
  const inset = P.logos ? M + R * 2 + 60 : M;
  const tx = inset, tw = W - 2 * inset;
  let tsz = land ? 110 : 90;
  ctx.font = `800 ${tsz}px ${FONT}`;
  while (ctx.measureText(title).width > tw && tsz > 40) { tsz -= 4; ctx.font = `800 ${tsz}px ${FONT}`; }
  text(title, tx, cy - 40, tsz, "#fff", "800");
  text(fld("header", "subtitle", "Subtitle", `Standing crop NDVI monitoring  |  Sentinel-2  |  ${fmtDate(first, true)}${first !== last ? ` – ${fmtDate(last, true)}` : ""}`), tx, cy + 70, land ? 56 : 46);

  // Footer
  const FT = P.footer ? FOOT : 0;
  if (P.footer) {
  ctx.fillStyle = GREEN; ctx.fillRect(0, H - FOOT, W, FOOT);
  add("footer", "Footer", 0, H - FOOT, W, FOOT);
  text(fld("footer", "left", "Left text", `${title}  |  Sentinel-2 NDVI time series  |  Generated ${fmtDate(new Date().toISOString().slice(0, 10), false)}`), M, H - FOOT / 2, 42);
  text(fld("footer", "right", "Right text", "SARAI MIMAROPA"), W - M, H - FOOT / 2, 46, GOLD, "700", "right");
  }

  // Layout rects
  const top = HEAD + M, bottom = H - FT - M;
  const SIDE = 880;
  const col1On = P.legend || P.table, col2On = P.description || P.scale;
  const anySide = col1On || col2On;
  const mapsRect = !anySide
    ? { x: M, y: top, w: W - 2 * M, h: bottom - top }
    : land
      ? { x: M, y: top, w: W - 2 * M - SIDE - GAP, h: bottom - top }
      : { x: M, y: top, w: W - 2 * M, h: Math.round((bottom - top) * 0.6) };
  const sideRect = land
    ? { x: W - M - SIDE, y: top, w: SIDE, h: bottom - top }
    : { x: M, y: mapsRect.y + mapsRect.h + GAP, w: W - 2 * M, h: bottom - (mapsRect.y + mapsRect.h + GAP) };

  const box = (x: number, y: number, w: number, h: number, head: string) => {
    ctx.fillStyle = "#fff"; ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = "#cbd5c8"; ctx.lineWidth = 3; ctx.strokeRect(x, y, w, h);
    ctx.fillStyle = GREEN; ctx.fillRect(x, y, w, 80);
    text(head, x + 30, y + 40, 40, "#fff", "700");
  };

  // Map projection shared by all panels
  const [w0, s0, e0, n0] = bbox(o.farms);
  const k = Math.cos((((s0 + n0) / 2) * Math.PI) / 180);
  const gw = (e0 - w0) * k, gh = n0 - s0;

  const mapCols = scenes.length <= 1 ? 1 : scenes.length <= 4 ? 2 : 3;
  const mapRows = Math.ceil(scenes.length / mapCols);
  const cw = (mapsRect.w - GAP * (mapCols - 1)) / mapCols;
  const ch = (mapsRect.h - GAP * (mapRows - 1)) / mapRows;
  let mpp = 1; // metres per pixel of the map (for scale bar)

  stats.forEach((st, i) => {
    const x = mapsRect.x + (i % mapCols) * (cw + GAP), y = mapsRect.y + Math.floor(i / mapCols) * (ch + GAP);
    box(x, y, cw, ch, fld(`map-${st.date}`, "head", "Heading", fmtDate(st.date, true).toUpperCase()));
    add(`map-${st.date}`, `Map ${fmtDate(st.date, false)}`, x, y, cw, ch);
    text(fld(`map-${st.date}`, "mean", "Mean label", `Farm mean NDVI  ${st.mean === null ? "n/a" : st.mean.toFixed(2)}`), x + cw - 30, y + 40, 40, GOLD, "700", "right");
    const ix = x + 3, iy = y + 80, iw = cw - 6, ih = ch - 83, pad = 24;
    ctx.fillStyle = BG; ctx.fillRect(ix, iy, iw, ih);
    const sc = Math.min((iw - 2 * pad) / gw, (ih - 2 * pad) / gh);
    const ox = ix + (iw - gw * sc) / 2, oy = iy + (ih - gh * sc) / 2;
    const px = (lon: number) => ox + (lon - w0) * k * sc, py = (lat: number) => oy + (n0 - lat) * sc;
    mpp = 111320 / sc;
    const path = new Path2D();
    for (const f of farms) {
      const g = f.geometry;
      const polys = g.type === "Polygon" ? [g.coordinates] : g.coordinates;
      for (const poly of polys) for (const ring of poly) {
        ring.forEach(([lon, lat], j) => (j ? path.lineTo(px(lon), py(lat)) : path.moveTo(px(lon), py(lat))));
        path.closePath();
      }
    }
    ctx.save();
    ctx.beginPath(); ctx.rect(ix, iy, iw, ih); ctx.clip();
    ctx.save();
    ctx.clip(path);
    const [rw, rs, re, rn] = st.raster.bounds;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(rImgs[i], px(rw), py(rn), px(re) - px(rw), py(rs) - py(rn));
    ctx.restore();
    ctx.lineJoin = "round"; ctx.strokeStyle = "#fff"; ctx.lineWidth = Math.max(3, sc / 15000);
    ctx.stroke(path);
    ctx.restore();
  });

  // Side panels
  const legendH = 300;
  const rowH = 62;
  const tableH = 80 + 70 + rowH * (stats.length + 0) + 30;
  const autoDesc =
    `This report summarizes standing-crop vigour for ${title.replace(/, MARINDUQUE$/, "")} using Sentinel-2 NDVI ` +
    `imagery from ${fmtDate(first, true)}${first !== last ? ` to ${fmtDate(last, true)}` : ""}. ` +
    `Each map shows NDVI clipped to ${farms.length.toLocaleString()} digitized farm parcels (${totalHa.toFixed(1)} ha), with parcel boundaries in white. ` +
    `NDVI near 0 (white to orange) means bare or low-vigour land; values above 0.4 (green to dark green) mean dense, healthy crop. ` +
    `Farm mean NDVI is the pixel average inside all parcels shown.` +
    (stats.length > 1 && stats[0].mean !== null && stats[stats.length - 1].mean !== null
      ? ` Mean NDVI moved from ${stats[0].mean.toFixed(2)} to ${stats[stats.length - 1].mean!.toFixed(2)} over the period.`
      : "");
  const descText = fld("desc", "body", "Text", o.description?.trim() || autoDesc, true);
  const descSize = land ? 38 : 40;
  ctx.font = `400 ${descSize}px ${FONT}`;

  // columns: landscape = one stacked column; portrait = two columns
  const twoCols = !land && col1On && col2On;
  const colW = twoCols ? (sideRect.w - GAP) / 2 : sideRect.w;
  const c1x = sideRect.x, c2x = twoCols ? sideRect.x + colW + GAP : sideRect.x;
  const drawLegend = (x: number, y: number) => {
    box(x, y, colW, legendH, fld("legend", "head", "Heading", "NDVI & FARM LEGEND"));
    add("legend", "Legend", x, y, colW, legendH);
    const gx = x + 40, gy = y + 120, gwid = colW - 80;
    const g = ctx.createLinearGradient(gx, 0, gx + gwid, 0);
    STOPS.forEach(([v, c]) => g.addColorStop(v, c));
    ctx.fillStyle = g; ctx.fillRect(gx, gy, gwid, 56);
    ctx.strokeStyle = "#94a3b8"; ctx.lineWidth = 2; ctx.strokeRect(gx, gy, gwid, 56);
    [0, 0.2, 0.4, 0.6, 0.8, 1].forEach((v) => text(v.toFixed(1), gx + v * gwid, gy + 90, 30, "#334155", "400", v === 0 ? "left" : v === 1 ? "right" : "center"));
    text(fld("legend", "low", "Low end label", "Low vigour / bare"), gx, gy + 135, 30, "#475569");
    text(fld("legend", "high", "High end label", "Dense healthy crop"), gx + gwid, gy + 135, 30, "#475569", "400", "right");
    ctx.strokeStyle = "#146130"; ctx.lineWidth = 5; ctx.strokeRect(gx, gy + 165, 70, 38);
    ctx.fillStyle = "#fff"; ctx.fillRect(gx + 3, gy + 168, 64, 32);
    ctx.strokeStyle = "#fff"; ctx.lineWidth = 4; ctx.strokeRect(gx + 3, gy + 168, 64, 32);
    ctx.strokeStyle = "#475569"; ctx.lineWidth = 2; ctx.strokeRect(gx, gy + 165, 70, 38);
    text(fld("legend", "parcels", "Parcels label", `Farm parcels (${farms.length.toLocaleString()}) — white outline`), gx + 95, gy + 184, 32, "#334155");
  };
  const drawTable = (x: number, y: number) => {
    box(x, y, colW, tableH, fld("table", "head", "Heading", "FARMS WITH STANDING CROP REPORT"));
    add("table", "Table", x, y, colW, tableH);
    const cx = [x + 30, x + colW * 0.62, x + colW - 30];
    text(fld("table", "c1", "Column 1", "Date"), cx[0], y + 120, 32, "#0f172a", "700");
    text(fld("table", "c2", "Column 2", "Total area"), cx[1], y + 120, 32, "#0f172a", "700", "right");
    text(fld("table", "c3", "Column 3", "Farm count"), cx[2], y + 120, 32, "#0f172a", "700", "right");
    stats.forEach((s, i) => {
      const ry = y + 150 + i * rowH;
      if (i % 2) { ctx.fillStyle = "#f1f5f0"; ctx.fillRect(x + 4, ry, colW - 8, rowH); }
      text(fmtDate(s.date, false), cx[0], ry + rowH / 2, 32, "#1e293b");
      text(`${s.ha.toFixed(2)} Ha`, cx[1], ry + rowH / 2, 32, "#1e293b", "400", "right");
      text(String(s.count), cx[2], ry + rowH / 2, 32, "#1e293b", "400", "right");
    });
  };
  const drawDesc = (x: number, y: number, h: number) => {
    box(x, y, colW, h, fld("desc", "head", "Heading", "ABOUT THIS REPORT"));
    add("desc", "Description", x, y, colW, h);
    ctx.font = `400 ${descSize}px ${FONT}`;
    wrap(ctx, descText, colW - 60).forEach((l, i) => text(l, x + 30, y + 80 + 50 + i * (descSize * 1.4), descSize, "#1e293b"));
  };
  const drawKey = (x: number, y: number, h: number) => {
    ctx.fillStyle = "#fff"; ctx.fillRect(x, y, colW, h);
    add("key", "Scale & seal", x, y, colW, h);
    ctx.strokeStyle = "#cbd5c8"; ctx.lineWidth = 3; ctx.strokeRect(x, y, colW, h);
    // logo + north arrow + scale bar
    const lr = Math.min(130, h / 2 - 30);
    logo(logos[2], x + lr + 40, y + h / 2, lr);
    const nx = x + lr * 2 + 130, ny = y + 40;
    ctx.fillStyle = "#0f172a";
    ctx.beginPath(); ctx.moveTo(nx, ny); ctx.lineTo(nx + 36, ny + 110); ctx.lineTo(nx, ny + 85); ctx.lineTo(nx - 36, ny + 110); ctx.closePath(); ctx.fill();
    text("N", nx, ny + 140, 36, "#0f172a", "700", "center");
    const nice = [20, 50, 100, 200, 500, 1000, 2000].find((m) => m / mpp >= 150) ?? 2000;
    const bw = nice / mpp, bx = nx + 90, by = y + h / 2 + 10;
    ctx.fillStyle = "#000"; ctx.fillRect(bx, by, bw / 2, 24);
    ctx.fillStyle = "#fff"; ctx.fillRect(bx + bw / 2, by, bw / 2, 24);
    ctx.strokeStyle = "#000"; ctx.lineWidth = 3; ctx.strokeRect(bx, by, bw, 24);
    text("0", bx, by - 24, 28, "#000", "400", "center");
    text(`${nice} m`, bx + bw, by - 24, 28, "#000", "400", "center");
    text(fld("key", "crs", "Coordinate system", "CRS: WGS 84 (EPSG:4326)"), x + 40, y + h - 70, 28, "#475569");
    text(fld("key", "imagery", "Imagery source", o.uploaded ? "Imagery: uploaded NDVI GeoTIFF" : `Imagery: ${o.imagery.product.split(",")[0]}`), x + 40, y + h - 32, 28, "#475569");
  };

  if (anySide) {
    const keyH = land ? 420 : 380;
    if (land) {
      // stacked column; description takes the leftover height
      let y = sideRect.y;
      if (P.legend) { drawLegend(c1x, y); y += legendH + GAP; }
      if (P.table) { drawTable(c1x, y); y += tableH + GAP; }
      const rest = sideRect.y + sideRect.h - y;
      if (P.description) {
        const dh = P.scale ? rest - keyH - GAP : rest;
        drawDesc(c1x, y, dh); y += dh + GAP;
      }
      if (P.scale) drawKey(c1x, y, P.description ? keyH : Math.min(keyH, rest));
    } else {
      let y = sideRect.y;
      if (P.legend) { drawLegend(c1x, y); y += legendH + GAP; }
      if (P.table) drawTable(c1x, y);
      const x2 = col1On ? c2x : c1x;
      if (P.description) {
        const dh = P.scale ? sideRect.h - keyH - GAP : sideRect.h;
        drawDesc(x2, sideRect.y, dh);
        if (P.scale) drawKey(x2, sideRect.y + dh + GAP, keyH);
      } else if (P.scale) drawKey(x2, sideRect.y, keyH);
    }
  }
  return { canvas: cv, objects, fields };
}

export async function downloadReport(o: ReportOptions, name = "ndvi-report") {
  const cv = (await buildReportLayout(o)).canvas;
  const blob = await new Promise<Blob | null>((r) => cv.toBlob(r, "image/png"));
  if (!blob) throw new Error("PNG export failed");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `${name}-${o.orientation}.png`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// Hand-off from Dashboard to the editor page (lost on refresh by design).
let draft: ReportOptions | null = null;
export const setReportDraft = (o: ReportOptions) => { draft = o; };
export const getReportDraft = () => draft;
