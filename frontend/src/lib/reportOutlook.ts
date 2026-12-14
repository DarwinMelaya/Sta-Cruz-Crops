import bbox from "@turf/bbox";
import centroid from "@turf/centroid";
import type { Feature, Geometry, Position } from "geojson";
import { CROP_MIN, ndviColor } from "./ndvi";
import dostLogo from "../data/stacruz/Pic/DOST.png";
import saraiLogo from "../data/stacruz/Pic/Sarai.png";
import cityLogo from "../data/stacruz/Pic/Sta_Cruz_Logo.png";
import { defaultTitle, fmtDate, loadImg, makeSheet, reportFrames, sceneStats, type ReportLayout, type ReportOptions } from "./reportKit";
import type { Props } from "./datasetGeo";

// "Crop Monitoring Outlook" sheet: one date, one big map with barangay outlines and names, standing-crop
// donut, short description and a location map. Every block is its own non-overlapping object for the editor.
const DKG = "#0b4d12";
const CROP_LIGHT = "#b6e3a0";
const CROP_DARK = "#1f5a1a";

type Rect = { x: number; y: number; w: number; h: number };
type Ring = Position[];

const polygons = (g: Geometry | null): Ring[][] =>
  !g ? [] : g.type === "Polygon" ? [g.coordinates] : g.type === "MultiPolygon" ? g.coordinates : [];

const titleCase = (s: string) => s.toLowerCase().replace(/(^|[\s.(-])([a-zñ])/g, (_, a: string, b: string) => a + b.toUpperCase());

const nameOf = (p: Props | null) => {
  const key = Object.keys(p ?? {}).find((k) => /name|adm4_en|brgy|barangay/i.test(k) && p?.[k]);
  return key ? String(p![key]) : "";
};

// ---- location map: Esri imagery tiles when the browser may read them, else a plain panel ----
const TILE = 256;
const worldX = (lon: number, z: number) => ((lon + 180) / 360) * TILE * 2 ** z;
const worldY = (lat: number, z: number) => {
  const r = (lat * Math.PI) / 180;
  return ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * TILE * 2 ** z;
};
const withTimeout = <T,>(p: Promise<T>, ms: number) =>
  Promise.race([p, new Promise<never>((_, rej) => setTimeout(() => rej(new Error("timeout")), ms))]);

async function drawLocator(ctx: CanvasRenderingContext2D, r: Rect, b: [number, number, number, number], shapes: Ring[][]) {
  const [w0, s0, e0, n0] = b;
  // zoom in until the municipality fills about a third of the panel
  let z = 3;
  for (let t = 14; t >= 3; t--) {
    if (worldX(e0, t) - worldX(w0, t) <= r.w / 3 && worldY(s0, t) - worldY(n0, t) <= r.h / 3) { z = t; break; }
  }
  const cx = (worldX(w0, z) + worldX(e0, z)) / 2, cy = (worldY(s0, z) + worldY(n0, z)) / 2;
  const left = cx - r.w / 2, top = cy - r.h / 2;
  const sx = (lon: number) => r.x + worldX(lon, z) - left, sy = (lat: number) => r.y + worldY(lat, z) - top;

  ctx.save();
  ctx.beginPath(); ctx.rect(r.x, r.y, r.w, r.h); ctx.clip();
  ctx.fillStyle = "#d9e4d3"; ctx.fillRect(r.x, r.y, r.w, r.h);
  const n = 2 ** z;
  const jobs: Promise<void>[] = [];
  for (let tx = Math.floor(left / TILE); tx <= Math.floor((left + r.w) / TILE); tx++) {
    for (let ty = Math.floor(top / TILE); ty <= Math.floor((top + r.h) / TILE); ty++) {
      if (ty < 0 || ty >= n) continue;
      const url = `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${ty}/${((tx % n) + n) % n}`;
      jobs.push(withTimeout(loadImg(url, true), 8000).then((img) => { ctx.drawImage(img, r.x + tx * TILE - left, r.y + ty * TILE - top); }, () => {}));
    }
  }
  await Promise.all(jobs);

  ctx.fillStyle = "rgba(220,60,40,0.55)"; ctx.strokeStyle = "#dc3c28"; ctx.lineWidth = 3;
  const hi = shapes.length ? shapes : [[[[w0, s0], [e0, s0], [e0, n0], [w0, n0]]]];
  for (const poly of hi) {
    ctx.beginPath();
    for (const ring of poly) ring.forEach(([lon, lat], i) => (i ? ctx.lineTo(sx(lon), sy(lat)) : ctx.moveTo(sx(lon), sy(lat))));
    ctx.fill("evenodd"); ctx.stroke();
  }
  ctx.restore();
}

export async function buildOutlookLayout(o: ReportOptions): Promise<ReportLayout> {
  const frame = reportFrames(o)[0];
  if (!frame) throw new Error("No imagery scenes");
  const farms = o.farms.features;
  const [raster, logos] = await Promise.all([frame.load(), Promise.all([dostLogo, saraiLogo, cityLogo].map((s) => loadImg(s)))]);
  const rImg = await loadImg(raster.url);
  const st = sceneStats(frame.date, raster, farms);
  const brgys = (o.uploaded?.brgys?.features ?? []).filter((f) => f.geometry) as Feature<Geometry, Props>[];

  const land = o.orientation === "landscape";
  const W = land ? 3507 : 2480, H = land ? 2480 : 3507;
  const { canvas, ctx, objects, fields, add, fld, font, text, para, logo } = makeSheet(o, W, H);
  const M = 60, GAP = 50;

  // ---- plan every rectangle first ----
  const TITLE_H = 340, NORTH_W = 220, BOTTOM_H = 330, LEG_W = 1180;
  const lw = land ? W - 2 * M - 1010 - GAP : W - 2 * M;
  const titleR: Rect = { x: M, y: M, w: lw - NORTH_W - GAP, h: TITLE_H };
  const northR: Rect = { x: M + lw - NORTH_W, y: M, w: NORTH_W, h: TITLE_H };
  const SEC_H = 1100;
  const mapH = land ? H - 2 * M - TITLE_H - BOTTOM_H - 2 * GAP : H - 2 * M - TITLE_H - BOTTOM_H - SEC_H - 4 * GAP;
  const mapR: Rect = { x: M, y: M + TITLE_H + GAP, w: lw, h: mapH };
  const botY = mapR.y + mapR.h + GAP;
  const legR: Rect = { x: M, y: botY, w: LEG_W, h: BOTTOM_H };
  const scaleR: Rect = { x: M + LEG_W + GAP, y: botY, w: lw - LEG_W - GAP, h: BOTTOM_H };
  let logosR: Rect, donutR: Rect, descR: Rect, locR: Rect;
  if (land) {
    const sx = W - M - 1010, sh = H - 2 * M, LOGO_H = 190, DONUT_H = 720, LOC_H = 560;
    logosR = { x: sx, y: M, w: 1010, h: LOGO_H };
    donutR = { x: sx, y: M + LOGO_H + GAP, w: 1010, h: DONUT_H };
    descR = { x: sx, y: donutR.y + DONUT_H + GAP, w: 1010, h: sh - LOGO_H - DONUT_H - LOC_H - 3 * GAP };
    locR = { x: sx, y: descR.y + descR.h + GAP, w: 1010, h: LOC_H };
  } else {
    const cw = (lw - GAP) / 2, y = botY + BOTTOM_H + GAP, DESC_H = 520;
    logosR = { x: M, y, w: cw, h: 170 };
    donutR = { x: M, y: y + 170 + GAP, w: cw, h: SEC_H - 170 - GAP };
    descR = { x: M + cw + GAP, y, w: cw, h: DESC_H };
    locR = { x: M + cw + GAP, y: y + DESC_H + GAP, w: cw, h: SEC_H - DESC_H - GAP };
  }

  const panel = (r: Rect, border = "#cbd5c8") => {
    ctx.fillStyle = "#fff"; ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.strokeStyle = border; ctx.lineWidth = 3; ctx.strokeRect(r.x, r.y, r.w, r.h);
  };

  // ---- title block ----
  const title = fld("title", "place", "Place", defaultTitle(o));
  const place = titleCase(title.split(",")[0]);
  add("title", "Title", titleR.x, titleR.y, titleR.w, titleR.h);
  text(title, titleR.x + 10, titleR.y + 70, land ? 120 : 100, DKG, "800", "left", titleR.w - 20);
  text(fld("title", "sub", "Subtitle", "NDVI MAP"), titleR.x + 10, titleR.y + 175, land ? 96 : 84, DKG, "300", "left", titleR.w - 20);
  text(fld("title", "sensor", "Sensor", "Sentinel 2"), titleR.x + 10, titleR.y + 252, 58, DKG, "700", "left", titleR.w - 20);
  text(fld("title", "date", "Date", fmtDate(frame.date, true)), titleR.x + 10, titleR.y + 306, 54, DKG, "400", "left", titleR.w - 20);

  // ---- north arrow ----
  add("north", "North arrow", northR.x, northR.y, northR.w, northR.h);
  {
    const cx = northR.x + northR.w / 2, cy = northR.y + 185;
    text("N", cx, northR.y + 50, 70, DKG, "700", "center");
    ctx.strokeStyle = DKG; ctx.lineWidth = 8;
    ctx.beginPath(); ctx.arc(cx, cy, 90, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = DKG;
    ctx.beginPath(); ctx.moveTo(cx, cy - 140); ctx.lineTo(cx + 55, cy + 60); ctx.lineTo(cx, cy + 20); ctx.lineTo(cx - 55, cy + 60); ctx.closePath(); ctx.fill();
  }

  // ---- map ----
  add("map", "NDVI map", mapR.x, mapR.y, mapR.w, mapR.h);
  panel(mapR, "#94a3b8");
  const [w0, s0, e0, n0] = bbox(brgys.length ? { type: "FeatureCollection", features: brgys } : o.farms);
  const k = Math.cos((((s0 + n0) / 2) * Math.PI) / 180);
  const gw = Math.max((e0 - w0) * k, 1e-9), gh = Math.max(n0 - s0, 1e-9), pad = 30;
  const sc = Math.min((mapR.w - 2 * pad) / gw, (mapR.h - 2 * pad) / gh);
  const ox = mapR.x + (mapR.w - gw * sc) / 2, oy = mapR.y + (mapR.h - gh * sc) / 2;
  const px = (lon: number) => ox + (lon - w0) * k * sc, py = (lat: number) => oy + (n0 - lat) * sc;
  const mpp = 111320 / sc;
  const trace = (path: Path2D, polys: Ring[][]) => {
    for (const poly of polys) for (const ring of poly) {
      ring.forEach(([lon, lat], j) => (j ? path.lineTo(px(lon), py(lat)) : path.moveTo(px(lon), py(lat))));
      path.closePath();
    }
  };
  ctx.save();
  ctx.beginPath(); ctx.rect(mapR.x + 3, mapR.y + 3, mapR.w - 6, mapR.h - 6); ctx.clip();
  const brgyPath = new Path2D();
  trace(brgyPath, brgys.flatMap((f) => polygons(f.geometry)));
  ctx.fillStyle = "#fff"; ctx.fill(brgyPath, "evenodd");
  const farmPath = new Path2D();
  trace(farmPath, farms.flatMap((f) => polygons(f.geometry)));
  ctx.save();
  ctx.clip(farmPath);
  const [rw, rs, re, rn] = raster.bounds;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(rImg, px(rw), py(rn), px(re) - px(rw), py(rs) - py(rn));
  ctx.restore();
  ctx.lineJoin = "round"; ctx.strokeStyle = "rgba(230,224,122,0.9)"; ctx.lineWidth = 2; ctx.stroke(farmPath);
  ctx.strokeStyle = "#111"; ctx.lineWidth = 4; ctx.stroke(brgyPath);
  // barangay names, skipping any that would land on one already placed
  const placed: Rect[] = [];
  const sorted = [...brgys].sort((a, b) => (nameOf(b.properties) ? 1 : 0) - (nameOf(a.properties) ? 1 : 0));
  for (const f of sorted) {
    const name = nameOf(f.properties);
    if (!name) continue;
    const [lon, lat] = centroid(f).geometry.coordinates;
    const fs = land ? 40 : 34;
    font(fs, "400");
    const tw = ctx.measureText(name).width, x = px(lon), y = py(lat);
    const box = { x: x - tw / 2 - 6, y: y - fs / 2 - 4, w: tw + 12, h: fs + 8 };
    if (box.x < mapR.x + 8 || box.x + box.w > mapR.x + mapR.w - 8 || box.y < mapR.y + 8 || box.y + box.h > mapR.y + mapR.h - 8) continue;
    if (placed.some((p) => box.x < p.x + p.w && box.x + box.w > p.x && box.y < p.y + p.h && box.y + box.h > p.y)) continue;
    placed.push(box);
    ctx.lineWidth = 7; ctx.strokeStyle = "rgba(255,255,255,0.85)"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.strokeText(name, x, y);
    ctx.fillStyle = "#1e293b"; ctx.fillText(name, x, y);
  }
  ctx.restore();

  // ---- legend ----
  add("legend", "Map legend", legR.x, legR.y, legR.w, legR.h);
  ctx.fillStyle = DKG; ctx.fillRect(legR.x, legR.y, legR.w, legR.h);
  text(fld("legend", "head", "Heading", "Map Legend"), legR.x + 36, legR.y + 42, 50, "#fff", "700", "left", legR.w - 72);
  const inner: Rect = { x: legR.x + 24, y: legR.y + 84, w: legR.w - 48, h: legR.h - 84 - 24 };
  ctx.fillStyle = "#fff"; ctx.fillRect(inner.x, inner.y, inner.w, inner.h);
  const rowH = (inner.h - 16) / 6;
  text(fld("legend", "ndvi", "NDVI label", "NDVI"), inner.x + 24, inner.y + 8 + rowH / 2, 38, "#0f172a", "400", "left", 200);
  const swatch = (x: number, row: number, v: number) => {
    const y = inner.y + 8 + row * rowH + rowH / 2;
    ctx.fillStyle = `rgb(${ndviColor(v).join(",")})`; ctx.fillRect(x, y - 14, 64, 28);
    ctx.strokeStyle = "#475569"; ctx.lineWidth = 2; ctx.strokeRect(x, y - 14, 64, 28);
    text(String(v), x + 90, y, 36, "#0f172a", "400", "left", 120);
  };
  [0, 0.1, 0.2, 0.3, 0.4].forEach((v, i) => swatch(inner.x + 24, i + 1, v));
  [0.5, 0.6, 0.7, 0.8, 0.9].forEach((v, i) => swatch(inner.x + 300, i + 1, v));
  {
    const x = inner.x + 590, tw = inner.x + inner.w - x - 20;
    let y = inner.y + 8 + rowH * 1.5;
    ctx.strokeStyle = "#111"; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 64, y); ctx.stroke();
    text(fld("legend", "brgy", "Barangay label", "Barangay boundary"), x + 84, y, 32, "#0f172a", "400", "left", tw - 84);
    y += rowH * 1.2;
    ctx.strokeStyle = "rgb(214,208,90)"; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 64, y); ctx.stroke();
    text(fld("legend", "parcel", "Parcel label", `Farm parcels (${farms.length.toLocaleString()})`), x + 84, y, 32, "#0f172a", "400", "left", tw - 84);
    y += rowH * 1.2;
    text(fld("legend", "crop", "Standing crop note", `Standing crop: NDVI ≥ ${CROP_MIN}`), x, y, 30, "#475569", "400", "left", tw);
  }

  // ---- scale bar + source ----
  add("scale", "Scale bar", scaleR.x, scaleR.y, scaleR.w, scaleR.h);
  panel(scaleR);
  {
    const room = scaleR.w - 140;
    const steps = [50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000];
    const nice = [...steps].reverse().find((m) => m / mpp <= room) ?? steps[0];
    const bw = Math.min(nice / mpp, room), bx = scaleR.x + 70, by = scaleR.y + 95;
    const unit = (m: number) => (m >= 1000 ? `${m / 1000}` : `${m}`);
    ctx.fillStyle = "#000"; ctx.fillRect(bx, by, bw / 2, 26);
    ctx.fillStyle = "#fff"; ctx.fillRect(bx + bw / 2, by, bw / 2, 26);
    ctx.strokeStyle = "#000"; ctx.lineWidth = 3; ctx.strokeRect(bx, by, bw, 26);
    text("0", bx, by - 28, 32, "#000", "400", "center");
    text(unit(nice / 2), bx + bw / 2, by - 28, 32, "#000", "400", "center");
    text(`${unit(nice)} ${nice >= 1000 ? "km" : "m"}`, bx + bw, by - 28, 32, "#000", "400", "center");
    text(fld("scale", "crs", "Coordinate system", "CRS: WGS 84 (EPSG:4326)"), scaleR.x + 40, scaleR.y + 200, 30, "#475569", "400", "left", scaleR.w - 80);
    text(fld("scale", "src", "Imagery source", o.uploaded ? "Imagery: uploaded NDVI GeoTIFF" : `Imagery: ${o.imagery.product.split(",")[0]}`), scaleR.x + 40, scaleR.y + 245, 30, "#475569", "400", "left", scaleR.w - 80);
    text(fld("scale", "by", "Prepared by", "Prepared by SARAI MIMAROPA"), scaleR.x + 40, scaleR.y + 290, 30, "#475569", "400", "left", scaleR.w - 80);
  }

  // ---- logos ----
  add("logos", "Logos", logosR.x, logosR.y, logosR.w, logosR.h);
  {
    const lr = Math.min(logosR.h / 2 - 12, 84), step = logosR.w / 3;
    [logos[1], logos[0], logos[2]].forEach((img, i) => logo(img, logosR.x + step * (i + 0.5), logosR.y + logosR.h / 2, lr));
  }

  // ---- donut ----
  add("donut", "Standing crop", donutR.x, donutR.y, donutR.w, donutR.h);
  panel(donutR);
  const pct = st.ha > 0 ? Math.min(100, (st.cropHa / st.ha) * 100) : 0;
  {
    const headH = land ? 200 : 190;
    para(fld("donut", "head", "Heading", "CROP MONITORING OUTLOOK", true), donutR.x + 30, donutR.y + 24, donutR.w - 60, headH - 24, land ? 84 : 76, DKG, 44, "center");
    const bodyY = donutR.y + headH, bodyH = donutR.h - headH - 30;
    const r = Math.min(bodyH / 2 - 50, donutR.w * 0.2), cx = donutR.x + donutR.w - r - 60, cy = bodyY + bodyH / 2 - 20;
    const a0 = -Math.PI / 2, a1 = a0 + (Math.PI * 2 * pct) / 100;
    ctx.lineWidth = r * 0.38;
    ctx.strokeStyle = CROP_DARK; ctx.beginPath(); ctx.arc(cx, cy, r * 0.81, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = CROP_LIGHT; ctx.beginPath(); ctx.arc(cx, cy, r * 0.81, a0, a1); ctx.stroke();
    text(fld("donut", "pct", "Percent", `${pct.toFixed(2)}%`), cx, cy, r * 0.46, DKG, "800", "center", r * 1.1);
    ctx.fillStyle = CROP_LIGHT; ctx.fillRect(cx - r, cy + r + 40, 36, 28);
    text(fld("donut", "legend", "Donut legend", "Total Standing Crop Area"), cx - r + 52, cy + r + 54, 28, DKG, "400", "left", r * 2 - 52);
    const lx = donutR.x + 50, lwid = cx - r - lx - 40;
    let y = bodyY + 60;
    text(`•  ${fld("donut", "cropLabel", "Standing crop label", "Total Standing Crop Area")}`, lx, y, 40, DKG, "400", "left", lwid);
    text(fld("donut", "cropVal", "Standing crop value", `${st.cropHa.toFixed(3)} ha`), lx + 40, y + 52, 40, DKG, "800", "left", lwid - 40);
    y += 150;
    text(`•  ${fld("donut", "farmLabel", "Total farm label", "Total Farm Area")}`, lx, y, 40, DKG, "400", "left", lwid);
    text(fld("donut", "farmVal", "Total farm value", `${st.ha.toFixed(3)} ha`), lx + 40, y + 52, 40, DKG, "800", "left", lwid - 40);
  }

  // ---- brief description ----
  add("desc", "Brief description", descR.x, descR.y, descR.w, descR.h);
  panel(descR);
  text(fld("desc", "head", "Heading", "Brief Description"), descR.x + 30, descR.y + 50, 60, DKG, "800", "left", descR.w - 60);
  const autoDesc =
    `This map shows the crop status in ${place} using Sentinel-2 NDVI data captured on ${fmtDate(frame.date, true)}. ` +
    `Based on the results, approximately ${pct.toFixed(0)}% of the total farm area is currently identified as standing crop area. ` +
    `The total farm area used in this assessment is the sum of ${farms.length.toLocaleString()} digitized farm parcels (${st.ha.toFixed(1)} ha); ` +
    `standing crop area is the part of those parcels where NDVI is at least ${CROP_MIN}. ` +
    `All figures and spatial outputs presented in this map are preliminary and remain subject to field validation and further verification.`;
  para(fld("desc", "body", "Text", o.description?.trim() || autoDesc, true), descR.x + 30, descR.y + 100, descR.w - 60, descR.h - 100 - 24, land ? 38 : 36, "#1e293b", 24);

  // ---- location map ----
  add("location", "Location map", locR.x, locR.y, locR.w, locR.h);
  panel(locR);
  text(fld("location", "head", "Heading", "Location Map"), locR.x + 30, locR.y + 50, 60, DKG, "800", "left", locR.w - 60);
  const mapBox: Rect = { x: locR.x + 24, y: locR.y + 100, w: locR.w - 48, h: locR.h - 100 - 24 };
  await drawLocator(ctx, mapBox, [w0, s0, e0, n0], brgys.length ? brgys.flatMap((f) => polygons(f.geometry)) : []);
  ctx.strokeStyle = "#cbd5c8"; ctx.lineWidth = 3; ctx.strokeRect(mapBox.x, mapBox.y, mapBox.w, mapBox.h);

  return { canvas, objects, fields };
}
