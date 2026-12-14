import bbox from "@turf/bbox";
import { STOPS } from "./ndvi";
import dostLogo from "../data/stacruz/Pic/DOST.png";
import saraiLogo from "../data/stacruz/Pic/Sarai.png";
import cityLogo from "../data/stacruz/Pic/Sta_Cruz_Logo.png";
import {
  ALL_PARTS, BG, GOLD, GREEN, defaultTitle, fmtDate, loadImg, makeSheet, reportFrames, sceneStats,
  type ReportLayout, type ReportOptions,
} from "./reportKit";
import { buildOutlookLayout } from "./reportOutlook";

export { ALL_PARTS, defaultTitle, reportFrames, reportTitle } from "./reportKit";
export type { Orientation, ReportField, ReportLayout, ReportObject, ReportOptions, ReportParts, ReportTemplate } from "./reportKit";

// Standard template: every selected date on one sheet, with legend, date table, description and scale.
async function buildStandardLayout(o: ReportOptions): Promise<ReportLayout> {
  const scenes = reportFrames(o);
  if (!scenes.length) throw new Error("No imagery scenes");
  const farms = o.farms.features;
  const [rasters, logos] = await Promise.all([
    Promise.all(scenes.map((s) => s.load())),
    Promise.all([dostLogo, saraiLogo, cityLogo].map((s) => loadImg(s))),
  ]);
  const rImgs = await Promise.all(rasters.map((r) => loadImg(r.url)));
  const stats = scenes.map((s, i) => sceneStats(s.date, rasters[i], farms));
  const P = { ...ALL_PARTS, ...o.parts };

  const land = o.orientation === "landscape";
  const W = land ? 3507 : 2480, H = land ? 2480 : 3507;
  const { canvas, ctx, objects, fields, add, fld, font, text, para, logo, box } = makeSheet(o, W, H);

  const title = fld("header", "title", "Title", defaultTitle(o));
  const first = scenes[0].date, last = scenes[scenes.length - 1].date;
  const totalHa = farms.reduce((t, f) => t + f.properties.areaHa, 0);

  const M = 60, HEAD = 340, FOOT = 110, GAP = 50;

  // Header
  ctx.fillStyle = GREEN; ctx.fillRect(0, 0, W, HEAD);
  add("header", "Header", 0, 0, W, HEAD);
  ctx.fillStyle = GOLD; ctx.fillRect(0, HEAD - 14, W, 14);
  const R = 135, cy = (HEAD - 14) / 2;
  if (P.logos) { logo(logos[0], M + R, cy, R); logo(logos[1], W - M - R, cy, R); }
  const inset = P.logos ? M + R * 2 + 60 : M;
  const tx = inset, tw = W - 2 * inset;
  text(title, tx, cy - 40, land ? 110 : 90, "#fff", "800", "left", tw);
  text(fld("header", "subtitle", "Subtitle", `Standing crop NDVI monitoring  |  Sentinel-2  |  ${fmtDate(first, true)}${first !== last ? ` – ${fmtDate(last, true)}` : ""}`), tx, cy + 70, land ? 56 : 46, "#fff", "400", "left", tw);

  // Footer
  const FT = P.footer ? FOOT : 0;
  if (P.footer) {
    ctx.fillStyle = GREEN; ctx.fillRect(0, H - FOOT, W, FOOT);
    add("footer", "Footer", 0, H - FOOT, W, FOOT);
    const right = fld("footer", "right", "Right text", "SARAI MIMAROPA");
    font(46, "700");
    const rw = ctx.measureText(right).width;
    text(fld("footer", "left", "Left text", `${title}  |  Sentinel-2 NDVI time series  |  Generated ${fmtDate(new Date().toISOString().slice(0, 10), false)}`), M, H - FOOT / 2, 42, "#fff", "400", "left", W - 2 * M - rw - 60);
    text(right, W - M, H - FOOT / 2, 46, GOLD, "700", "right");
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

  // Map projection shared by all panels
  const [w0, s0, e0, n0] = bbox(o.farms);
  const k = Math.cos((((s0 + n0) / 2) * Math.PI) / 180);
  const gw = Math.max((e0 - w0) * k, 1e-9), gh = Math.max(n0 - s0, 1e-9);

  const mapCols = scenes.length <= 1 ? 1 : scenes.length <= 4 ? 2 : 3;
  const mapRows = Math.ceil(scenes.length / mapCols);
  const cw = (mapsRect.w - GAP * (mapCols - 1)) / mapCols;
  const ch = (mapsRect.h - GAP * (mapRows - 1)) / mapRows;
  let mpp = 1; // metres per pixel of the map (for scale bar)

  stats.forEach((st, i) => {
    const x = mapsRect.x + (i % mapCols) * (cw + GAP), y = mapsRect.y + Math.floor(i / mapCols) * (ch + GAP);
    const head = fld(`map-${st.date}`, "head", "Heading", fmtDate(st.date, true).toUpperCase());
    const mean = fld(`map-${st.date}`, "mean", "Mean label", `Farm mean NDVI  ${st.mean === null ? "n/a" : st.mean.toFixed(2)}`);
    box(x, y, cw, ch, "");
    add(`map-${st.date}`, `Map ${fmtDate(st.date, false)}`, x, y, cw, ch);
    // Heading and mean share the bar: shrink both to fit; when the cell is too narrow the mean moves below the bar.
    font(40, "700");
    const hw = ctx.measureText(head).width, mw = ctx.measureText(mean).width;
    const sideBySide = hw + mw + 80 <= cw - 60;
    text(head, x + 30, y + 40, 40, "#fff", "700", "left", sideBySide ? hw + 4 : cw - 60);
    if (sideBySide) text(mean, x + cw - 30, y + 40, 40, GOLD, "700", "right", cw - 60 - hw - 40);
    const bar = sideBySide ? 80 : 130;
    if (!sideBySide) { ctx.fillStyle = GREEN; ctx.fillRect(x, y + 80, cw, 50); text(mean, x + 30, y + 105, 34, GOLD, "700", "left", cw - 60); }
    const ix = x + 3, iy = y + bar, iw = cw - 6, ih = ch - bar - 3, pad = 24;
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

  // Side panels. Heights are planned up front so the boxes can never run into each other.
  const legendH = 300;
  const keyH = land ? 420 : 380;
  const DESC_MIN = 360;
  const colW = !land && col1On && col2On ? (sideRect.w - GAP) / 2 : sideRect.w;
  const c1x = sideRect.x, c2x = !land && col1On && col2On ? sideRect.x + colW + GAP : sideRect.x;

  // Rows shrink (down to 44 px) and, past that, the list is cut with a "+N more" line.
  const tableAvail = land
    ? sideRect.h - (P.legend ? legendH + GAP : 0) - (P.description ? DESC_MIN + GAP : 0) - (P.scale ? keyH + GAP : 0) - GAP
    : sideRect.h - (P.legend ? legendH + GAP : 0);
  const bodyH = Math.max(0, tableAvail - 80 - 70 - 30);
  const fitRows = Math.max(1, Math.floor(bodyH / 44));
  const cut = stats.length > fitRows;
  const shown = cut ? fitRows - 1 : stats.length;
  const rowH = Math.min(62, Math.max(40, bodyH / Math.max(1, shown + (cut ? 1 : 0))));
  const tableH = 80 + 70 + rowH * (shown + (cut ? 1 : 0)) + 30;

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

  const drawLegend = (x: number, y: number) => {
    box(x, y, colW, legendH, fld("legend", "head", "Heading", "NDVI & FARM LEGEND"));
    add("legend", "Legend", x, y, colW, legendH);
    const gx = x + 40, gy = y + 120, gwid = colW - 80;
    const g = ctx.createLinearGradient(gx, 0, gx + gwid, 0);
    STOPS.forEach(([v, c]) => g.addColorStop(v, c));
    ctx.fillStyle = g; ctx.fillRect(gx, gy, gwid, 56);
    ctx.strokeStyle = "#94a3b8"; ctx.lineWidth = 2; ctx.strokeRect(gx, gy, gwid, 56);
    [0, 0.2, 0.4, 0.6, 0.8, 1].forEach((v) => text(v.toFixed(1), gx + v * gwid, gy + 90, 30, "#334155", "400", v === 0 ? "left" : v === 1 ? "right" : "center"));
    const half = gwid / 2 - 20;
    text(fld("legend", "low", "Low end label", "Low vigour / bare"), gx, gy + 135, 30, "#475569", "400", "left", half);
    text(fld("legend", "high", "High end label", "Dense healthy crop"), gx + gwid, gy + 135, 30, "#475569", "400", "right", half);
    ctx.strokeStyle = "#146130"; ctx.lineWidth = 5; ctx.strokeRect(gx, gy + 165, 70, 38);
    ctx.fillStyle = "#fff"; ctx.fillRect(gx + 3, gy + 168, 64, 32);
    ctx.strokeStyle = "#fff"; ctx.lineWidth = 4; ctx.strokeRect(gx + 3, gy + 168, 64, 32);
    ctx.strokeStyle = "#475569"; ctx.lineWidth = 2; ctx.strokeRect(gx, gy + 165, 70, 38);
    text(fld("legend", "parcels", "Parcels label", `Farm parcels (${farms.length.toLocaleString()}) — white outline`), gx + 95, gy + 184, 32, "#334155", "400", "left", gwid - 95);
  };
  const drawTable = (x: number, y: number) => {
    box(x, y, colW, tableH, fld("table", "head", "Heading", "FARMS WITH STANDING CROP REPORT"));
    add("table", "Table", x, y, colW, tableH);
    const cx = [x + 30, x + colW * 0.62, x + colW - 30];
    text(fld("table", "c1", "Column 1", "Date"), cx[0], y + 120, 32, "#0f172a", "700", "left", colW * 0.3);
    text(fld("table", "c2", "Column 2", "Total area"), cx[1], y + 120, 32, "#0f172a", "700", "right", colW * 0.3);
    text(fld("table", "c3", "Column 3", "Farm count"), cx[2], y + 120, 32, "#0f172a", "700", "right", colW * 0.3);
    stats.slice(0, shown).forEach((s, i) => {
      const ry = y + 150 + i * rowH;
      if (i % 2) { ctx.fillStyle = "#f1f5f0"; ctx.fillRect(x + 4, ry, colW - 8, rowH); }
      text(fmtDate(s.date, false), cx[0], ry + rowH / 2, 32, "#1e293b", "400", "left", colW * 0.5);
      text(`${s.ha.toFixed(2)} Ha`, cx[1], ry + rowH / 2, 32, "#1e293b", "400", "right", colW * 0.3);
      text(String(s.count), cx[2], ry + rowH / 2, 32, "#1e293b", "400", "right", colW * 0.2);
    });
    if (cut) text(`+ ${stats.length - shown} more dates`, cx[0], y + 150 + shown * rowH + rowH / 2, 30, "#64748b", "400", "left", colW - 60);
  };
  const drawDesc = (x: number, y: number, h: number) => {
    box(x, y, colW, h, fld("desc", "head", "Heading", "ABOUT THIS REPORT"));
    add("desc", "Description", x, y, colW, h);
    para(descText, x + 30, y + 80 + 40, colW - 60, h - 80 - 40 - 30, descSize);
  };
  const drawKey = (x: number, y: number, h: number) => {
    ctx.fillStyle = "#fff"; ctx.fillRect(x, y, colW, h);
    add("key", "Scale & seal", x, y, colW, h);
    ctx.strokeStyle = "#cbd5c8"; ctx.lineWidth = 3; ctx.strokeRect(x, y, colW, h);
    // seal + north arrow + scale bar, all above the two text lines at the bottom
    const textH = 100, artH = h - textH;
    const lr = Math.max(40, Math.min(130, artH / 2 - 20));
    logo(logos[2], x + lr + 40, y + artH / 2, lr);
    const nx = x + lr * 2 + 130, ny = y + Math.max(20, (artH - 150) / 2);
    ctx.fillStyle = "#0f172a";
    ctx.beginPath(); ctx.moveTo(nx, ny); ctx.lineTo(nx + 36, ny + 110); ctx.lineTo(nx, ny + 85); ctx.lineTo(nx - 36, ny + 110); ctx.closePath(); ctx.fill();
    text("N", nx, ny + 140, 36, "#0f172a", "700", "center");
    const bx = nx + 90, room = x + colW - 40 - bx;
    const nice = [20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000].find((m) => m / mpp >= 150 && m / mpp <= room)
      ?? [...[20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000]].reverse().find((m) => m / mpp <= room) ?? 20;
    const bw = Math.min(nice / mpp, room), by = y + artH / 2 + 10;
    ctx.fillStyle = "#000"; ctx.fillRect(bx, by, bw / 2, 24);
    ctx.fillStyle = "#fff"; ctx.fillRect(bx + bw / 2, by, bw / 2, 24);
    ctx.strokeStyle = "#000"; ctx.lineWidth = 3; ctx.strokeRect(bx, by, bw, 24);
    text("0", bx, by - 24, 28, "#000", "400", "center");
    text(nice >= 1000 ? `${nice / 1000} km` : `${nice} m`, bx + bw, by - 24, 28, "#000", "400", "center");
    text(fld("key", "crs", "Coordinate system", "CRS: WGS 84 (EPSG:4326)"), x + 40, y + h - 70, 28, "#475569", "400", "left", colW - 80);
    text(fld("key", "imagery", "Imagery source", o.uploaded ? "Imagery: uploaded NDVI GeoTIFF" : `Imagery: ${o.imagery.product.split(",")[0]}`), x + 40, y + h - 32, 28, "#475569", "400", "left", colW - 80);
  };

  if (anySide) {
    const bottomY = sideRect.y + sideRect.h;
    if (land) {
      let y = sideRect.y;
      if (P.legend) { drawLegend(c1x, y); y += legendH + GAP; }
      if (P.table) { drawTable(c1x, y); y += tableH + GAP; }
      const rest = bottomY - y;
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
  return { canvas, objects, fields };
}

export const buildReportLayout = (o: ReportOptions): Promise<ReportLayout> =>
  o.template === "outlook" ? buildOutlookLayout(o) : buildStandardLayout(o);

const saveCanvas = async (cv: HTMLCanvasElement, file: string) => {
  const blob = await new Promise<Blob | null>((r) => cv.toBlob(r, "image/png"));
  if (!blob) throw new Error("PNG export failed");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = file;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};

/** Standard: one PNG. Outlook: one PNG per selected date (the browser may ask to allow several downloads). */
export async function downloadReport(o: ReportOptions, name = "ndvi-report") {
  if (o.template !== "outlook") {
    await saveCanvas((await buildReportLayout(o)).canvas, `${name}-${o.orientation}.png`);
    return;
  }
  for (const f of reportFrames(o)) {
    await saveCanvas((await buildOutlookLayout({ ...o, dates: [f.date] })).canvas, `${name}-outlook-${f.date}.png`);
    await new Promise((r) => setTimeout(r, 400));
  }
}

// Hand-off from Dashboard to the editor page (lost on refresh by design).
let draft: ReportOptions | null = null;
export const setReportDraft = (o: ReportOptions) => { draft = o; };
export const getReportDraft = () => draft;
