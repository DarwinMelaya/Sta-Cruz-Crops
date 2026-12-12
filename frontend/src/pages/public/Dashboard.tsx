import { useEffect, useMemo, useState } from "react";
import { MotionConfig, motion } from "motion/react";
import { EASE_OUT } from "../../lib/ease";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useFarmData } from "../../hooks/useFarmData";
import { useParcelDatasets } from "../../hooks/useParcelDatasets";
import { farmNdvi, loadRaster, ndviClass, NDVI_GRADIENT, type Raster } from "../../lib/ndvi";
import type { Farm, FarmCollection, Scene } from "../../types/farm";
import { ACCENT, CLASS_COLORS, NO_DATA, classColor } from "../../lib/farmStyle";
import FarmMap from "../../components/map/FarmMap";
import FarmMap3D from "../../components/map/FarmMap3D";
import FarmHistory from "../../components/map/FarmHistory";
import { Donut, HBars, Histogram } from "../../components/charts/Charts";
import SiteNav from "../../components/layout/SiteNav";
import SwipeHandle from "../../components/map/SwipeHandle";
import { ALL_PARTS, downloadReport, reportTitle, setReportDraft, type Orientation, type ReportParts } from "../../lib/report";

const field =
  "w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-800 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20";
const label = "text-xs font-bold uppercase tracking-widest";
const NO_SCENES: Scene[] = [];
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

  const [params] = useSearchParams();
  const [query, setQuery] = useState(params.get("q") ?? "");
  const [municipality, setMunicipality] = useState("");
  const [barangay, setBarangay] = useState("");
  const [classification, setClassification] = useState(params.get("class") ?? "");
  const [sortBy, setSortBy] = useState<"area" | "owner" | "id">("area");
  const [showFarms, setShowFarms] = useState(true);
  const [view3d, setView3d] = useState(false);
  const [selected, setSelected] = useState<Farm | null>(null);

  // Empty string = default (earliest / latest scene), resolved below.
  const [pickedA, setDateA] = useState("");
  const [pickedB, setDateB] = useState("");
  const [compare, setCompare] = useState(false);
  const [showImagery, setShowImagery] = useState(true);
  const [opacity, setOpacity] = useState(0.85);
  const [split, setSplit] = useState(50);
  const [rasters, setRasters] = useState<Record<string, Raster>>({});
  const [orientation, setOrientation] = useState<Orientation>("landscape");
  const [parts, setParts] = useState<ReportParts>(ALL_PARTS);
  const [skipDates, setSkipDates] = useState<string[]>([]);
  const [repTitle, setRepTitle] = useState("");
  const [reporting, setReporting] = useState(false);
  const [reportErr, setReportErr] = useState("");

  const scenes = imagery?.scenes ?? NO_SCENES;
  const dateA = pickedA || scenes[0]?.date || "";
  const dateB = pickedB || scenes[scenes.length - 1]?.date || "";

  useEffect(() => {
    for (const d of [dateA, compare ? dateB : ""]) {
      const s = scenes.find((x) => x.date === d);
      if (s && !rasters[d]) loadRaster(s).then((r) => setRasters((prev) => ({ ...prev, [d]: r })));
    }
  }, [dateA, dateB, compare, scenes, rasters]);

  // Classification follows the image shown: "After" date when comparing, else the single image date.
  const classDate = compare ? dateB : dateA;
  const classRaster = rasters[classDate];
  const classed = useMemo(() => {
    if (!farms || !classRaster) return farms;
    return {
      ...farms,
      features: farms.features.map((f) => ({
        ...f,
        properties: { ...f.properties, digitizedClass: f.properties.classification, classification: ndviClass(farmNdvi(classRaster, f).mean) },
      })),
    };
  }, [farms, classRaster]);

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

  const totalHa = filtered.features.reduce((s, f) => s + f.properties.areaHa, 0);
  const sceneA = scenes.find((s) => s.date === dateA);
  const sceneB = scenes.find((s) => s.date === dateB);
  const before = showImagery ? rasters[dateA] ?? null : null;
  const after = showImagery && compare ? rasters[dateB] ?? null : null;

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
    .slice(0, 50);
  const hasFilter = !!(query || municipality || barangay || classification);
  const reset = () => { setQuery(""); setMunicipality(""); setBarangay(""); setClassification(""); };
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

  const makeReport = async () => {
    setReporting(true); setReportErr("");
    try { await downloadReport({ farms: filtered, imagery, orientation, parts, title: repTitle, dates: scenes.map((x) => x.date).filter((d) => !skipDates.includes(d)) }, "ndvi-report"); }
    catch (e) { setReportErr(e instanceof Error ? e.message : "Report failed"); }
    finally { setReporting(false); }
  };
  const editReport = () => {
    setReportDraft({ farms: filtered, imagery, orientation, parts, title: repTitle, dates: scenes.map((x) => x.date).filter((d) => !skipDates.includes(d)) });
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
              {filtered.features.length}/{farms.features.length} parcels<span className="hidden sm:inline"> · {totalHa.toFixed(2)} ha</span>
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
          <button className="sticky top-0 z-10 -mx-4 -mt-4 mb-1 flex w-[calc(100%+2rem)] items-center justify-between bg-[#f3f6f1] px-4 py-3 text-xs font-bold uppercase tracking-widest text-slate-500 md:hidden" onClick={() => setSheetOpen(false)}>
            <span>Filters &amp; data</span><span className="rounded-full border border-slate-300 px-3 py-1">Show map ✕</span>
          </button>
          <section className="grid grid-cols-3 gap-2">
            {[["Parcels", filtered.features.length.toLocaleString()], ["Total ha", totalHa.toFixed(1)], ["Avg ha", avgHa.toFixed(2)]].map(([k, v]) => (
              <div key={k} className="rounded-xl border border-slate-200 bg-white p-2.5 text-center shadow-sm">
                <div className="text-xl font-extrabold leading-tight" style={{ color: ACCENT }}>{v}</div>
                <div className="text-[10px] font-bold uppercase tracking-widest text-slate-400">{k}</div>
              </div>
            ))}
          </section>

          <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
            <h2 className={label} style={{ color: ACCENT }}>Analytics</h2>
            <div>
              <h3 className="text-sm font-extrabold leading-tight text-slate-900">Area by NDVI classification</h3>
              <p className="mb-2 text-[11px] text-slate-500">{classRaster ? `Mean NDVI per parcel, ${classDate}: Bare <0.2 · Sparse 0.2–0.4 · Dense ≥0.4` : "Loading NDVI image… showing digitized classes"}</p>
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
                <div className="mt-1 text-base font-extrabold leading-tight text-slate-900">{c.ha.toFixed(1)}<span className="text-[10px] font-medium text-slate-500"> ha</span></div>
                <div className="text-[10px] leading-tight text-slate-500">{c.name} · {c.count}</div>
              </button>
            ))}
          </section>

          <section className="space-y-2 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
            <div className="flex items-center justify-between">
              <h2 className={label} style={{ color: ACCENT }}>Parcels ({filtered.features.length})</h2>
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
            {filtered.features.length > 50 && <p className="text-[10px] text-slate-400">Showing first 50. Narrow filters to see more.</p>}
          </section>

          <section className="space-y-2 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
            <div className="flex items-center justify-between">
              <h2 className={label} style={{ color: ACCENT }}>Search &amp; filter</h2>
              <div className="flex gap-3 text-xs">
                {hasFilter && <button className="text-emerald-700 underline" onClick={reset}>Reset</button>}
                <button className="text-emerald-700 underline" onClick={exportCsv}>Export CSV</button>
              </div>
            </div>
            <input className={field} placeholder="Search farm ID or owner" value={query} onChange={(e) => setQuery(e.target.value)} />
            <select className={field} value={municipality} onChange={(e) => { setMunicipality(e.target.value); setBarangay(""); }}>
              <option value="">All municipalities</option>
              {uniq(farms.features.map((f) => f.properties.municipality)).map((m) => <option key={m}>{m}</option>)}
            </select>
            <select className={field} value={barangay} onChange={(e) => setBarangay(e.target.value)}>
              <option value="">All barangays</option>
              {uniq(farms.features.filter((f) => !municipality || f.properties.municipality === municipality).map((f) => f.properties.barangay)).map((b) => <option key={b}>{b}</option>)}
            </select>
            <select className={field} value={classification} onChange={(e) => setClassification(e.target.value)}>
              <option value="">All classifications</option>
              {uniq(classed!.features.map((f) => f.properties.classification)).map((c) => <option key={c}>{c}</option>)}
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
            <h2 className={label} style={{ color: ACCENT }}>Layers</h2>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={showFarms} onChange={(e) => setShowFarms(e.target.checked)} /> Farm boundaries
            </label>
            <ul className="space-y-1 pl-6 text-xs text-slate-600">
              {Object.entries(CLASS_COLORS).map(([name, c]) => (
                <li key={name} className="flex items-center gap-2">
                  <span className="inline-block h-3 w-3 rounded-sm" style={{ background: c }} /> {name}
                </li>
              ))}
            </ul>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={showImagery} onChange={(e) => setShowImagery(e.target.checked)} /> {imagery.area} NDVI imagery
            </label>
            {uploaded.list.length > 0 && (
              <fieldset className="space-y-1 border-t border-slate-100 pt-2">
                <legend className="text-xs font-semibold text-slate-600">Uploaded parcel datasets</legend>
                {uploaded.list.map((d) => (
                  <label key={d.id} className="flex items-center gap-2 text-sm">
                    <input type="checkbox" checked={!!uploaded.shown[d.id]} disabled={uploaded.loading.includes(d.id)} onChange={() => uploaded.toggle(d.id)} />
                    {d.municipality}{uploaded.loading.includes(d.id) && <span className="text-xs text-slate-500">Loading…</span>}
                  </label>
                ))}
                <p className="text-[10px] text-slate-400">Green: crop parcels · yellow: barangay boundaries. Shown on the 2D map only.</p>
              </fieldset>
            )}
          </section>

          <section className="space-y-2 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
            <h2 className={label} style={{ color: ACCENT }}>Historical imagery</h2>
            <label className="block text-xs text-slate-500">
              {compare ? "Before (left)" : "Image date"}
              <select className={field} value={dateA} onChange={(e) => setDateA(e.target.value)}>
                {scenes.map((s) => <option key={s.date} value={s.date}>{s.date}</option>)}
              </select>
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={compare} onChange={(e) => setCompare(e.target.checked)} /> Compare two dates (swipe)
            </label>
            {compare && (
              <label className="block text-xs text-slate-500">
                After (right)
                <select className={field} value={dateB} onChange={(e) => setDateB(e.target.value)}>
                  {scenes.map((s) => <option key={s.date} value={s.date}>{s.date}</option>)}
                </select>
              </label>
            )}
            <label className="block text-xs text-slate-500">
              Opacity {Math.round(opacity * 100)}%
              <input type="range" min={0.1} max={1} step={0.05} value={opacity} onChange={(e) => setOpacity(+e.target.value)} className="w-full accent-emerald-600" />
            </label>
            <div>
              <div className="h-2 rounded" style={{ background: NDVI_GRADIENT }} />
              <div className="mt-0.5 flex justify-between text-[10px] text-slate-500"><span>NDVI 0</span><span>1</span></div>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-2 text-xs leading-relaxed text-slate-600">
              {[sceneA, compare ? sceneB : undefined].filter(Boolean).map((s) => (
                <p key={s!.date}>
                  <b className="text-slate-900">{s!.date}</b> · {s!.width}×{s!.height} px · valid pixels {s!.validPct}%
                </p>
              ))}
              <p className="mt-1 text-slate-500">
                Source: {imagery.product}. Cloud-cover metadata is not included in these files, so cloud filtering is unavailable.
                The satellite basemap is current Esri imagery, not dated.
              </p>
            </div>
          </section>

          <section className="space-y-2 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
            <h2 className={label} style={{ color: ACCENT }}>Generate report</h2>
            <p className="text-xs text-slate-500">
              Map-sheet image (PNG) like the QGIS layout: one NDVI map per image date, legend, date table, scale bar and a short description. Uses current filters.
            </p>
            <div className="flex gap-2">
              {(["landscape", "portrait"] as const).map((o) => (
                <button key={o} onClick={() => setOrientation(o)} className={`flex-1 rounded-lg border px-2 py-1.5 text-xs font-semibold capitalize ${orientation === o ? "border-emerald-600 bg-emerald-50 text-emerald-800" : "border-slate-300 text-slate-600"}`}>{o}</button>
              ))}
            </div>
            <input className={field} placeholder={reportTitle(filtered, imagery.area)} value={repTitle} onChange={(e) => setRepTitle(e.target.value)} aria-label="Report title" />
            <fieldset className="space-y-1">
              <legend className="text-xs font-semibold text-slate-600">Image dates to include</legend>
              {scenes.map((x) => (
                <label key={x.date} className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={!skipDates.includes(x.date)} onChange={(e) => setSkipDates(e.target.checked ? skipDates.filter((d) => d !== x.date) : [...skipDates, x.date])} /> {x.date}
                </label>
              ))}
            </fieldset>
            <fieldset className="grid grid-cols-2 gap-1">
              <legend className="mb-1 text-xs font-semibold text-slate-600">Include</legend>
              {([["logos", "Logos"], ["legend", "Legend"], ["table", "Date table"], ["description", "Description"], ["scale", "Scale, north, seal"], ["footer", "Footer"]] as const).map(([k, label]) => (
                <label key={k} className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={parts[k]} onChange={(e) => setParts({ ...parts, [k]: e.target.checked })} /> {label}
                </label>
              ))}
            </fieldset>
            <button disabled={reporting || filtered.features.length === 0 || skipDates.length >= scenes.length} onClick={makeReport} className="w-full rounded-lg px-3 py-2 text-sm font-bold text-white disabled:opacity-50" style={{ background: ACCENT }}>
              {reporting ? "Generating…" : "Download report (PNG)"}
            </button>
            <button disabled={filtered.features.length === 0 || skipDates.length >= scenes.length} onClick={editReport} className="w-full rounded-lg border border-emerald-600 px-3 py-2 text-sm font-bold text-emerald-800 disabled:opacity-50">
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
            <p className="text-sm text-slate-500">Click a farm parcel on the map to see its details and NDVI history.</p>
          )}
        </motion.aside>

        <main className="relative isolate mx-3 mb-3 min-h-0 flex-1 overflow-hidden rounded-2xl border border-slate-200 md:ml-3">
          {view3d
            ? <FarmMap3D farms={filtered} selected={selected} onSelect={selectFarm} showFarms={showFarms} />
            : <FarmMap farms={filtered} selected={selected} onSelect={selectFarm} showFarms={showFarms} before={before} after={after} split={split} opacity={opacity} datasets={Object.entries(uploaded.shown).map(([id, geo]) => ({ id, geo }))} />}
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
