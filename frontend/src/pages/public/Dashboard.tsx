import { useEffect, useMemo, useState } from "react";
import { MotionConfig, motion } from "motion/react";
import toast from "react-hot-toast";
import turfArea from "@turf/area";
import turfCentroid from "@turf/centroid";
import inPolygon from "@turf/boolean-point-in-polygon";
import type { MultiPolygon, Polygon } from "geojson";
import { EASE_OUT } from "../../lib/ease";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useFarmData } from "../../hooks/useFarmData";
import { useParcelDatasets, usePublicNdvi } from "../../hooks/useParcelDatasets";
import { downloadNdvi } from "../../lib/parcelApi";
import { labelOf } from "../../lib/datasetGeo";
import { farmNdvi, loadRaster, loadUploadedRaster, ndviClass, NDVI_GRADIENT, type Raster } from "../../lib/ndvi";
import type { Farm, FarmCollection, Scene } from "../../types/farm";
import { ACCENT, ACCENT_TEXT, CLASS_COLORS, NO_DATA, classColor } from "../../lib/farmStyle";
import FarmMap from "../../components/map/FarmMap";
import FarmMap3D from "../../components/map/FarmMap3D";
import FarmHistory from "../../components/map/FarmHistory";
import { Donut, HBars, Histogram } from "../../components/charts/Charts";
import SiteNav from "../../components/layout/SiteNav";
import SwipeHandle from "../../components/map/SwipeHandle";
import { ALL_PARTS, downloadReport, reportTitle, setReportDraft, type Orientation, type ReportOptions, type ReportParts, type ReportTemplate } from "../../lib/report";

const field =
  "w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-800 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20";
const label = "text-xs font-bold uppercase tracking-widest";
const NO_SCENES: Scene[] = [];
const EMPTY_FARMS: FarmCollection = { type: "FeatureCollection", features: [] };
const LIST_STEP = 100;
const uniq = (xs: (string | null)[]) => [...new Set(xs.filter((x): x is string => !!x))].sort();

const useIsMobile = () => {
  const [m, setM] = useState(() => window.matchMedia("(max-width: 767px)").matches);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)");
    const on = () => setM(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return m;
};

const Dashboard = () => {
  const isMobile = useIsMobile();
  const navigate = useNavigate();
  const [sheetOpen, setSheetOpen] = useState(false);
  const { farms, imagery, error } = useFarmData();
  const uploaded = useParcelDatasets();
  const { rows: ndviRows } = usePublicNdvi();
  const [area, setArea] = useState(""); // uploaded dataset (municipality) being viewed; "" = Sta. Cruz farms only
  const [upRasters, setUpRasters] = useState<Record<string, Raster>>({});

  const [params] = useSearchParams();
  const [query, setQuery] = useState(params.get("q") ?? "");
  const [municipality, setMunicipality] = useState("");
  const [barangay, setBarangay] = useState("");
  const [classification, setClassification] = useState(params.get("class") ?? "");
  const [sortBy, setSortBy] = useState<"area" | "owner" | "id">("area");
  const [showFarms, setShowFarms] = useState(true);
  const [showCrops, setShowCrops] = useState(true);
  const [showBrgys, setShowBrgys] = useState(true);
  const [view3d, setView3d] = useState(false);
  const [selected, setSelected] = useState<Farm | null>(null);
  const [listMax, setListMax] = useState(LIST_STEP);

  // Empty string = default (earliest / latest scene), resolved below.
  const [pickedA, setDateA] = useState("");
  const [pickedB, setDateB] = useState("");
  const [compare, setCompare] = useState(false);
  const [showImagery, setShowImagery] = useState(true);
  const [opacity, setOpacity] = useState(0.85);
  const [split, setSplit] = useState(50);
  const [rasters, setRasters] = useState<Record<string, Raster>>({});
  const [template, setTemplate] = useState<ReportTemplate>("standard");
  const [orientation, setOrientation] = useState<Orientation>("landscape");
  const [parts, setParts] = useState<ReportParts>(ALL_PARTS);
  const [skipDates, setSkipDates] = useState<string[]>([]);
  const [repTitle, setRepTitle] = useState("");
  const [reporting, setReporting] = useState(false);
  const [reportErr, setReportErr] = useState("");

  const scenes = imagery?.scenes ?? NO_SCENES;
  // Image dates follow the chosen municipality's uploaded NDVI; with none chosen, the bundled Sta. Cruz scenes.
  const areaNdvi = useMemo(() => ndviRows.filter((n) => n.dataset_id === area), [ndviRows, area]);
  const dates = useMemo(() => (area ? areaNdvi.map((n) => n.captured_on) : scenes.map((s) => s.date)), [area, areaNdvi, scenes]);
  const dateA = dates.includes(pickedA) ? pickedA : dates[0] ?? "";
  const dateB = dates.includes(pickedB) ? pickedB : dates[dates.length - 1] ?? "";
  const areaInfo = uploaded.list.find((d) => d.id === area);
  const datasets = useMemo(() => Object.entries(uploaded.shown).map(([id, geo]) => ({ id, geo })), [uploaded.shown]);
  const rasterOf = (d: string) => (area ? upRasters[areaNdvi.find((n) => n.captured_on === d)?.id ?? ""] : rasters[d]);

  useEffect(() => {
    if (area) return;
    for (const d of [dateA, compare ? dateB : ""]) {
      const s = scenes.find((x) => x.date === d);
      if (s && !rasters[d]) loadRaster(s).then((r) => setRasters((prev) => ({ ...prev, [d]: r })));
    }
  }, [area, dateA, dateB, compare, scenes, rasters]);

  useEffect(() => {
    if (!area) return;
    for (const d of [dateA, compare ? dateB : ""]) {
      const row = areaNdvi.find((n) => n.captured_on === d);
      if (!row || upRasters[row.id]) continue;
      loadUploadedRaster(row.id, () => downloadNdvi(row))
        .then((r) => setUpRasters((prev) => ({ ...prev, [row.id]: r })))
        .catch((e: Error) => toast.error(`NDVI ${d}: ${e.message}`));
    }
  }, [area, areaNdvi, dateA, dateB, compare, upRasters]);

  // Parcels of the chosen municipality as farms, so the report can clip NDVI to them.
  const areaFarms = useMemo<FarmCollection | null>(() => {
    const geo = uploaded.shown[area];
    if (!area || !geo) return null;
    const municipality = uploaded.list.find((d) => d.id === area)?.municipality ?? "";
    const brgys = geo.brgys.features.filter((b) => b.geometry?.type === "Polygon" || b.geometry?.type === "MultiPolygon");
    const features: Farm[] = [];
    geo.crops.features.forEach((f, i) => {
      if (f.geometry?.type !== "Polygon" && f.geometry?.type !== "MultiPolygon") return;
      // barangay = the boundary that contains the parcel's centre
      const c = turfCentroid(f);
      const brgy = brgys.find((b) => inPolygon(c, b as never));
      features.push({
        type: "Feature",
        geometry: f.geometry as Polygon | MultiPolygon,
        properties: { uid: `${area}-${i}`, farmId: null, owner: null, ownerAge: null, cropType: null, datePlanted: null, areaHa: turfArea(f) / 10000, areaHaAttr: null, classification: NO_DATA, municipality, barangay: brgy ? labelOf(brgy.properties ?? {}) : null },
      });
    });
    return { type: "FeatureCollection", features };
  }, [area, uploaded.shown, uploaded.list]);

  // One municipality at a time: show its parcels and default to its latest NDVI.
  const pickArea = (id: string) => {
    setArea(id);
    setDateA(""); setDateB(""); setSkipDates([]);
    setMunicipality(""); setBarangay(""); setClassification(""); setSelected(null);
    for (const shownId of Object.keys(uploaded.shown)) if (shownId !== id) uploaded.toggle(shownId);
    if (id && !uploaded.shown[id] && !uploaded.loading.includes(id)) uploaded.toggle(id);
  };

  // Everything on screen (counts, charts, list, filters, CSV) describes ONE parcel set: the chosen municipality's
  // crop parcels, or the bundled Sta. Cruz farms when none is chosen.
  const baseFarms = area ? areaFarms ?? EMPTY_FARMS : farms;
  // Classification follows the image shown: "After" date when comparing, else the single image date.
  const classDate = compare ? dateB : dateA;
  const classRaster = rasterOf(classDate);
  const classed = useMemo(() => {
    if (!baseFarms) return baseFarms;
    if (!classRaster) return area ? { ...baseFarms, features: baseFarms.features.map((f) => ({ ...f, properties: { ...f.properties, classification: NO_DATA } })) } : baseFarms;
    return {
      ...baseFarms,
      features: baseFarms.features.map((f) => ({
        ...f,
        properties: { ...f.properties, ...(area ? {} : { digitizedClass: f.properties.classification }), classification: ndviClass(farmNdvi(classRaster, f).mean) },
      })),
    };
  }, [baseFarms, classRaster, area]);

  const filtered: FarmCollection | null = useMemo(() => {
    if (!classed) return null;
    const q = query.trim().toLowerCase();
    return {
      ...classed,
      features: classed.features.filter((f) => {
        const p = f.properties;
        return (
          (!municipality || p.municipality === municipality) &&
          (!barangay || p.barangay === barangay) &&
          (!classification || p.classification === classification) &&
          (!q || `${p.farmId ?? ""} ${p.owner ?? ""} ${p.uid}`.toLowerCase().includes(q))
        );
      }),
    };
  }, [classed, query, municipality, barangay, classification]);

  if (error) return <div className="p-6 text-red-600">Failed to load data: {error}</div>;
  if (!farms || !filtered || !imagery) return <div className="p-6 text-slate-600">Loading farm data…</div>;

  const all = baseFarms ?? EMPTY_FARMS;
  const totalHa = filtered.features.reduce((s, f) => s + f.properties.areaHa, 0);
  const before = showImagery ? rasterOf(dateA) ?? null : null;
  const after = showImagery && compare ? rasterOf(dateB) ?? null : null;
  const infoDates = [dateA, compare ? dateB : ""].filter(Boolean);

  const classNames = [...Object.keys(CLASS_COLORS), ...(filtered.features.some((f) => f.properties.classification === NO_DATA) ? [NO_DATA] : [])];
  const byClass = classNames.map((name) => {
    const rows = filtered.features.filter((f) => f.properties.classification === name);
    return { name, count: rows.length, ha: rows.reduce((t, f) => t + f.properties.areaHa, 0) };
  });
  const brgyMap = new Map<string, number>();
  for (const f of filtered.features) { const b = f.properties.barangay ?? "Unspecified"; brgyMap.set(b, (brgyMap.get(b) ?? 0) + f.properties.areaHa); }
  const topBrgy = [...brgyMap].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value).slice(0, 6);
  const EDGES = [0, 0.25, 0.5, 1, 2, Infinity];
  const bins = EDGES.slice(0, -1).map((lo, i) => ({
    label: i === EDGES.length - 2 ? `${lo}+` : `${lo}–${EDGES[i + 1]}`,
    count: filtered.features.filter((f) => f.properties.areaHa >= lo && f.properties.areaHa < EDGES[i + 1]).length,
  }));
  const avgHa = filtered.features.length ? totalHa / filtered.features.length : 0;
  const sorted = [...filtered.features]
    .sort((a, b) =>
      sortBy === "area" ? b.properties.areaHa - a.properties.areaHa
      : sortBy === "owner" ? (a.properties.owner ?? "~").localeCompare(b.properties.owner ?? "~")
      : (a.properties.farmId ?? 1e9) - (b.properties.farmId ?? 1e9))
    .slice(0, listMax);
  const hasFilter = !!(query || municipality || barangay || classification);
  const reset = () => { setQuery(""); setMunicipality(""); setBarangay(""); setClassification(""); setListMax(LIST_STEP); };
  const exportCsv = () => {
    const cols = ["farmId", "owner", "ownerAge", "cropType", "datePlanted", "areaHa", "classification", "municipality", "barangay", "uid"] as const;
    const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const csv = [cols.join(","), ...filtered.features.map((f) => cols.map((c) => esc(f.properties[c])).join(","))].join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    a.download = "farms.csv";
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const reportOptions = (): ReportOptions => {
    const common = { imagery, template, orientation, parts, title: repTitle, dates: dates.filter((d) => !skipDates.includes(d)) };
    return area
      ? { ...common, farms: areaFarms!, uploaded: { brgys: uploaded.shown[area]?.brgys, frames: areaNdvi.map((n) => ({ date: n.captured_on, load: () => loadUploadedRaster(n.id, () => downloadNdvi(n)) })) } }
      : { ...common, farms: filtered };
  };
  const reportBlocked = skipDates.length >= dates.length || (area ? !areaFarms || areaFarms.features.length === 0 : filtered.features.length === 0);
  const makeReport = async () => {
    setReporting(true); setReportErr("");
    try { await downloadReport(reportOptions(), "ndvi-report"); }
    catch (e) { setReportErr(e instanceof Error ? e.message : "Report failed"); }
    finally { setReporting(false); }
  };
  const editReport = () => {
    setReportDraft(reportOptions());
    navigate("/report-editor");
  };
  const selectFarm = (f: Farm | null) => { setSelected(f); if (f) setSheetOpen(true); };
  const pickDate = (d: string) => (compare ? setDateB(d) : setDateA(d));
  const matches = query ? filtered.features.slice(0, 8) : [];

  return (
    <MotionConfig reducedMotion="user">
    <div className="flex h-dvh flex-col bg-[#f3f6f1] text-slate-800">
      <header className="relative z-[1200] bg-[#f3f6f1] px-3 py-3">
        <SiteNav
          links={[{ label: "Home", to: "/" }, { label: "Farm map", to: "/dashboard" }]}
          right={
            <span className="shrink-0 whitespace-nowrap rounded-full bg-white/15 px-3 py-2 text-sm font-semibold text-white sm:px-4">
              {filtered.features.length}/{all.features.length} parcels<span className="hidden sm:inline"> · {totalHa.toFixed(2)} ha</span>
            </span>
          }
        />
      </header>

      <div className="relative flex min-h-0 flex-1 flex-col md:flex-row">
        <motion.aside
          initial={false}
          animate={{ y: isMobile && !sheetOpen ? "100%" : 0 }}
          transition={{ duration: sheetOpen ? 0.28 : 0.18, ease: EASE_OUT }}
          aria-hidden={isMobile && !sheetOpen}
          className="absolute inset-x-0 bottom-0 z-[1100] h-[75dvh] w-full space-y-5 overflow-y-auto overscroll-contain rounded-t-2xl border-slate-200 bg-[#f3f6f1] p-4 pb-8 shadow-2xl md:static md:z-auto md:h-auto md:w-[26rem] md:shrink-0 md:rounded-none md:border-r md:pb-4 md:shadow-none"
        >
          <button className="sticky top-0 z-10 -mx-4 -mt-4 mb-1 flex w-[calc(100%+2rem)] items-center justify-between bg-[#f3f6f1] px-4 py-3 text-xs font-bold uppercase tracking-widest text-slate-600 md:hidden" onClick={() => setSheetOpen(false)}>
            <span>Filters &amp; data</span><span className="rounded-full border border-slate-300 px-3 py-1">Show map ✕</span>
          </button>
          <section className="grid grid-cols-3 gap-2">
            {[["Parcels", filtered.features.length.toLocaleString()], ["Total ha", totalHa.toFixed(1)], ["Avg ha", avgHa.toFixed(2)]].map(([k, v]) => (
              <div key={k} className="rounded-xl border border-slate-200 bg-white p-2.5 text-center shadow-sm">
                <div className="text-xl font-extrabold leading-tight" style={{ color: ACCENT_TEXT }}>{v}</div>
                <div className="text-xs font-bold uppercase tracking-widest text-slate-500">{k}</div>
              </div>
            ))}
          </section>

          {uploaded.list.length > 0 && (
            <section className="space-y-2 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
              <h2 className={label} style={{ color: ACCENT_TEXT }}>Municipality data</h2>
              <select className={field} value={area} onChange={(e) => pickArea(e.target.value)} aria-label="Municipality">
                <option value="">Sta. Cruz farms only</option>
                {uploaded.list.map((d) => <option key={d.id} value={d.id}>{d.municipality}</option>)}
              </select>
              {area && areaInfo && (
                <>
                  <p className="text-xs text-slate-500">
                    {uploaded.loading.includes(area) ? "Loading parcels… " : ""}
                    {areaInfo.parcels !== null && <>{areaInfo.parcels.toLocaleString()} parcels · {Number(areaInfo.area_ha).toLocaleString()} ha · </>}
                    green: crops, yellow: barangays (2D map).
                  </p>
                  {areaNdvi.length === 0 && <p className="text-xs text-slate-500">No NDVI uploaded for {areaInfo.municipality} yet.</p>}
                </>
              )}
            </section>
          )}

          <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
            <h2 className={label} style={{ color: ACCENT_TEXT }}>Analytics</h2>
            <div>
              <h3 className="text-sm font-extrabold leading-tight text-slate-900">Area by NDVI classification</h3>
              <p className="mb-2 text-xs text-slate-500">{classRaster ? `Mean NDVI per parcel, ${classDate}: Bare <0.2 · Sparse 0.2–0.4 · Dense ≥0.4` : (area ? (dates.length ? "Loading NDVI image…" : "No NDVI image uploaded yet, so parcels are unclassified") : "Loading NDVI image… showing digitized classes")}</p>
              <Donut unit="ha" data={byClass.map((c) => ({ label: c.name, value: c.ha, color: classColor(c.name) }))} />
            </div>
            <div>
              <h3 className="mb-2 text-sm font-extrabold leading-tight text-slate-900">Top barangays by area</h3>
              <HBars unit="ha" data={topBrgy} />
            </div>
            <div>
              <h3 className="mb-2 text-sm font-extrabold leading-tight text-slate-900">Parcel size distribution (ha)</h3>
              <Histogram bins={bins} />
            </div>
          </section>

          <section className="grid grid-cols-3 gap-2">
            {byClass.map((c) => (
              <button
                key={c.name}
                onClick={() => setClassification(classification === c.name ? "" : c.name)}
                className={`rounded-xl border bg-white p-2 text-left shadow-sm ${classification === c.name ? "border-emerald-600 ring-2 ring-emerald-600/20" : "border-slate-200"}`}
              >
                <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: classColor(c.name) }} />
                <div className="mt-1 text-base font-extrabold leading-tight text-slate-900">{c.ha.toFixed(1)}<span className="text-xs font-medium text-slate-500"> ha</span></div>
                <div className="text-xs leading-tight text-slate-500">{c.name} · {c.count}</div>
              </button>
            ))}
          </section>

          <section className="space-y-2 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
            <div className="flex items-center justify-between">
              <h2 className={label} style={{ color: ACCENT_TEXT }}>Parcels ({filtered.features.length})</h2>
              <select className="rounded border border-slate-300 px-1 py-0.5 text-xs" value={sortBy} onChange={(e) => setSortBy(e.target.value as typeof sortBy)}>
                <option value="area">Largest area</option>
                <option value="owner">Owner A–Z</option>
                <option value="id">Farm ID</option>
              </select>
            </div>
            <ul className="max-h-48 divide-y divide-slate-100 overflow-y-auto text-sm">
              {sorted.length === 0 && <li className="py-1.5 text-slate-500">No parcels match</li>}
              {sorted.map((f) => (
                <li key={f.properties.uid}>
                  <button
                    className={`flex w-full justify-between gap-2 px-1 py-1.5 text-left hover:bg-emerald-50 ${selected?.properties.uid === f.properties.uid ? "bg-emerald-50" : ""}`}
                    onClick={() => selectFarm(f)}
                  >
                    <span className="truncate">#{f.properties.farmId ?? "—"} · {f.properties.owner ?? "no owner"}</span>
                    <span className="shrink-0 text-xs text-slate-500">{f.properties.areaHa.toFixed(2)} ha</span>
                  </button>
                </li>
              ))}
            </ul>
            {filtered.features.length > listMax && (
              <button className="w-full rounded-lg border border-slate-300 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50" onClick={() => setListMax(listMax + LIST_STEP)}>
                Showing {listMax} of {filtered.features.length.toLocaleString()}. Show {Math.min(LIST_STEP, filtered.features.length - listMax)} more
              </button>
            )}
          </section>

          <section className="space-y-2 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
            <div className="flex items-center justify-between">
              <h2 className={label} style={{ color: ACCENT_TEXT }}>Search &amp; filter</h2>
              <div className="flex gap-3 text-xs">
                {hasFilter && <button className="text-emerald-700 underline" onClick={reset}>Reset</button>}
                <button className="text-emerald-700 underline" onClick={exportCsv}>Export CSV</button>
              </div>
            </div>
            <input className={field} placeholder="Search farm ID or owner" value={query} onChange={(e) => setQuery(e.target.value)} />
            <select className={field} value={municipality} onChange={(e) => { setMunicipality(e.target.value); setBarangay(""); }}>
              <option value="">All municipalities</option>
              {uniq(all.features.map((f) => f.properties.municipality)).map((m) => <option key={m}>{m}</option>)}
            </select>
            <select className={field} value={barangay} onChange={(e) => setBarangay(e.target.value)}>
              <option value="">All barangays</option>
              {uniq(all.features.filter((f) => !municipality || f.properties.municipality === municipality).map((f) => f.properties.barangay)).map((b) => <option key={b}>{b}</option>)}
            </select>
            <select className={field} value={classification} onChange={(e) => setClassification(e.target.value)}>
              <option value="">All classifications</option>
              {uniq((classed ?? all).features.map((f) => f.properties.classification)).map((c) => <option key={c}>{c}</option>)}
            </select>
            {query && (
              <ul className="max-h-40 overflow-y-auto rounded border border-slate-200 bg-white text-sm">
                {matches.length === 0 && <li className="px-2 py-1.5 text-slate-500">No match</li>}
                {matches.map((f) => (
                  <li key={f.properties.uid}>
                    <button className="w-full px-2 py-1.5 text-left hover:bg-emerald-50" onClick={() => selectFarm(f)}>
                      Farm {f.properties.farmId ?? "—"} · {f.properties.owner ?? "no owner"} · {f.properties.classification}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="space-y-2 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
            <h2 className={label} style={{ color: ACCENT_TEXT }}>Layers</h2>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={showFarms} onChange={(e) => setShowFarms(e.target.checked)} /> Farm boundaries
            </label>
            {area && areaInfo && (
              <>
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={showCrops} onChange={(e) => setShowCrops(e.target.checked)} />
                  <span className="inline-block h-3 w-3 rounded-sm" style={{ background: "#22c55e" }} /> {areaInfo.municipality} crop parcels
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={showBrgys} onChange={(e) => setShowBrgys(e.target.checked)} />
                  <span className="inline-block h-3 w-3 rounded-sm" style={{ background: "#facc15" }} /> {areaInfo.municipality} barangay boundaries
                </label>
              </>
            )}
            <ul className="space-y-1 pl-6 text-xs text-slate-600">
              {Object.entries(CLASS_COLORS).map(([name, c]) => (
                <li key={name} className="flex items-center gap-2">
                  <span className="inline-block h-3 w-3 rounded-sm" style={{ background: c }} /> {name}
                </li>
              ))}
            </ul>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={showImagery} onChange={(e) => setShowImagery(e.target.checked)} /> {area && areaInfo ? areaInfo.municipality : imagery.area} NDVI imagery
            </label>
          </section>

          <section className="space-y-2 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
            <h2 className={label} style={{ color: ACCENT_TEXT }}>Historical imagery</h2>
            <label className="block text-xs text-slate-500">
              {compare ? "Before (left)" : "Image date"}
              <select className={field} value={dateA} onChange={(e) => setDateA(e.target.value)}>
                {dates.map((d) => <option key={d} value={d}>{d}</option>)}
              </select>
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={compare} onChange={(e) => setCompare(e.target.checked)} /> Compare two dates (swipe)
            </label>
            {compare && (
              <label className="block text-xs text-slate-500">
                After (right)
                <select className={field} value={dateB} onChange={(e) => setDateB(e.target.value)}>
                  {dates.map((d) => <option key={d} value={d}>{d}</option>)}
                </select>
              </label>
            )}
            <label className="block text-xs text-slate-500">
              Opacity {Math.round(opacity * 100)}%
              <input type="range" min={0.1} max={1} step={0.05} value={opacity} onChange={(e) => setOpacity(+e.target.value)} className="w-full accent-emerald-600" />
            </label>
            <div>
              <div className="h-2 rounded" style={{ background: NDVI_GRADIENT }} />
              <div className="mt-0.5 flex justify-between text-xs text-slate-500"><span>NDVI 0</span><span>1</span></div>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-2 text-xs leading-relaxed text-slate-600">
              {dates.length === 0 && <p>No NDVI uploaded for {areaInfo?.municipality ?? "this area"} yet.</p>}
              {infoDates.map((d) => {
                const sc = area ? undefined : scenes.find((x) => x.date === d);
                const r = area ? rasterOf(d) : undefined;
                return (
                  <p key={d}>
                    <b className="text-slate-900">{d}</b>
                    {sc && <> · {sc.width}×{sc.height} px · valid pixels {sc.validPct}%</>}
                    {area && (r ? <> · {r.width}×{r.height} px</> : <> · loading…</>)}
                  </p>
                );
              })}
              <p className="mt-1 text-slate-500">
                {area
                  ? "Source: NDVI GeoTIFFs uploaded by SARAI. Cloud-cover metadata is not included."
                  : `Source: ${imagery.product}. Cloud-cover metadata is not included in these files, so cloud filtering is unavailable.`}
                {" "}The satellite basemap is current Esri imagery, not dated.
              </p>
            </div>
          </section>

          <section className="space-y-2 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
            <h2 className={label} style={{ color: ACCENT_TEXT }}>Generate report</h2>
            <p className="text-xs text-slate-500">
              {template === "outlook"
                ? "Crop Monitoring Outlook: one sheet per image date with the NDVI map, barangay names, standing-crop donut, description and location map. The editor opens the first checked date."
                : "Multi-date sheet: one NDVI map per image date, legend, date table, scale bar and a short description. Uses current filters."}
            </p>
            <div className="grid grid-cols-2 gap-2" role="group" aria-label="Report template">
              {([["standard", "Multi-date sheet"], ["outlook", "Crop Monitoring Outlook"]] as const).map(([v, name]) => (
                <button key={v} aria-pressed={template === v} onClick={() => setTemplate(v)} className={`rounded-lg border px-2 py-1.5 text-xs font-semibold ${template === v ? "border-emerald-600 bg-emerald-50 text-emerald-800" : "border-slate-300 text-slate-600"}`}>{name}</button>
              ))}
            </div>
            <div className="flex gap-2">
              {(["landscape", "portrait"] as const).map((o) => (
                <button key={o} onClick={() => setOrientation(o)} className={`flex-1 rounded-lg border px-2 py-1.5 text-xs font-semibold capitalize ${orientation === o ? "border-emerald-600 bg-emerald-50 text-emerald-800" : "border-slate-300 text-slate-600"}`}>{o}</button>
              ))}
            </div>
            <input className={field} placeholder={area ? reportTitle(areaFarms ?? filtered, "", "") : reportTitle(filtered, imagery.area)} value={repTitle} onChange={(e) => setRepTitle(e.target.value)} aria-label="Report title" />
            <fieldset className="space-y-1">
              <legend className="text-xs font-semibold text-slate-600">Image dates to include</legend>
              {dates.map((d) => (
                <label key={d} className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={!skipDates.includes(d)} onChange={(e) => setSkipDates(e.target.checked ? skipDates.filter((x) => x !== d) : [...skipDates, d])} /> {d}
                </label>
              ))}
            </fieldset>
            {template === "standard" && <fieldset className="grid grid-cols-2 gap-1">
              <legend className="mb-1 text-xs font-semibold text-slate-600">Include</legend>
              {([["logos", "Logos"], ["legend", "Legend"], ["table", "Date table"], ["description", "Description"], ["scale", "Scale, north, seal"], ["footer", "Footer"]] as const).map(([k, label]) => (
                <label key={k} className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={parts[k]} onChange={(e) => setParts({ ...parts, [k]: e.target.checked })} /> {label}
                </label>
              ))}
            </fieldset>}
            <button disabled={reporting || reportBlocked} onClick={makeReport} className="w-full rounded-lg px-3 py-2 text-sm font-bold text-white disabled:opacity-50" style={{ background: ACCENT }}>
              {reporting ? "Generating…" : template === "outlook" ? "Download report (PNG per date)" : "Download report (PNG)"}
            </button>
            <button disabled={reportBlocked} onClick={editReport} className="w-full rounded-lg border border-emerald-600 px-3 py-2 text-sm font-bold text-emerald-800 disabled:opacity-50">
              Edit in editor
            </button>
            {reportErr && <p className="text-xs text-red-600">{reportErr}</p>}
          </section>

          {selected ? (
            <>
              <button className="text-xs text-emerald-700 underline" onClick={() => setSelected(null)}>Clear selection</button>
              <FarmHistory farm={selected} scenes={scenes} activeDates={compare ? [dateA, dateB] : [dateA]} onPickDate={pickDate} />
            </>
          ) : (
            <p className="text-sm text-slate-600">Click a farm parcel on the map to see its details and NDVI history.</p>
          )}
        </motion.aside>

        <main className="relative isolate mx-3 mb-3 min-h-0 flex-1 overflow-hidden rounded-2xl border border-slate-200 md:ml-3">
          {view3d
            ? <FarmMap3D farms={filtered} selected={selected} onSelect={selectFarm} showFarms={showFarms} datasets={datasets} showCrops={showCrops} showBrgys={showBrgys} cropColors={view3d && area ? classed : null} />
            : <FarmMap farms={filtered} selected={selected} onSelect={selectFarm} showFarms={showFarms} before={before} after={after} split={split} opacity={opacity} datasets={datasets} fitNdvi={!!area} showCrops={showCrops} showBrgys={showBrgys} />}
          <div className="absolute left-3 top-3 z-[1000] flex overflow-hidden rounded-lg border border-slate-300 bg-white text-xs font-bold shadow md:left-auto md:right-16">
            {([["2D satellite", false], ["3D parcels", true]] as const).map(([name, v]) => (
              <button key={name} aria-pressed={view3d === v} onClick={() => setView3d(v)} className={`px-3 py-2 ${view3d === v ? "text-white" : "text-slate-600 hover:bg-slate-50"}`} style={view3d === v ? { background: ACCENT } : undefined}>{name}</button>
            ))}
          </div>
          {!view3d && after && <SwipeHandle split={split} onChange={setSplit} labelLeft={dateA} labelRight={dateB} />}
        </main>
        {isMobile && !sheetOpen && (
          <motion.button
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.24, ease: EASE_OUT }}
            whileTap={{ scale: 0.97 }}
            onClick={() => setSheetOpen(true)}
            className="absolute bottom-5 left-1/2 z-[1000] -translate-x-1/2 rounded-full px-6 py-3 text-sm font-bold text-white shadow-lg"
            style={{ background: ACCENT }}
          >
            Filters &amp; data
          </motion.button>
        )}
      </div>
    </div>
    </MotionConfig>
  );
};

export default Dashboard;
