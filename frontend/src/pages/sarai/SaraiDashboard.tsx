import { Link } from "react-router-dom";
import { LuArrowRight, LuCalendarCheck, LuLayers, LuMap, LuMapPin, LuRuler, LuSatellite, LuSprout, LuTriangleAlert, LuUpload } from "react-icons/lu";
import type { IconType } from "react-icons";
import { Reveal } from "../../components/motion/Reveal";
import { Columns, Donut, HBars, type Slice } from "../../components/charts/Charts";
import { ACCENT, ACCENT_TEXT } from "../../lib/farmStyle";
import { usePublicDatasets, usePublicNdvi, useSaraiDatasets } from "../../hooks/useParcelDatasets";
import { getUser } from "../../utils/session";

const PALETTE = [ACCENT, "#f2b705", "#0e7c86", "#8e5ea2", "#d1495b", "#6b8e23", "#64748b"];
const num = (n: number, digits = 0) => n.toLocaleString(undefined, { maximumFractionDigits: digits });

const Card = ({ title, hint, children, className = "" }: { title: string; hint?: string; children: React.ReactNode; className?: string }) => (
  <section className={`rounded-2xl border border-slate-200 bg-white p-5 shadow-sm ${className}`}>
    <h2 className="font-bold text-slate-900">{title}</h2>
    {hint && <p className="text-xs text-slate-500">{hint}</p>}
    <div className="mt-4">{children}</div>
  </section>
);

const Kpi = ({ Icon, label, value, sub }: { Icon: IconType; label: string; value: string; sub?: string }) => (
  <div className="flex h-full flex-col items-start gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:gap-4 sm:p-5">
    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-emerald-50 text-xl sm:h-12 sm:w-12 sm:text-2xl" style={{ color: ACCENT_TEXT }}><Icon aria-hidden /></span>
    <div className="min-w-0">
      <div className="break-words text-xl font-extrabold tabular-nums text-slate-900 sm:text-2xl">{value}</div>
      <div className="text-sm text-slate-500">{label}</div>
      {sub && <div className="text-xs text-slate-500">{sub}</div>}
    </div>
  </div>
);

const longDate = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

// Last `months` calendar months, oldest first, with the number of dated items in each.
const countByMonth = (dates: string[], months = 6) => {
  const now = new Date();
  return Array.from({ length: months }, (_, i) => {
    const m = new Date(now.getFullYear(), now.getMonth() - (months - 1 - i), 1);
    const value = dates.filter((d) => { const x = new Date(d); return x.getFullYear() === m.getFullYear() && x.getMonth() === m.getMonth(); }).length;
    return { label: m.toLocaleDateString(undefined, { month: "short" }), value };
  });
};

const SaraiDashboard = () => {
  const user = getUser();
  const { rows, loaded } = useSaraiDatasets();
  const { list } = usePublicDatasets();
  const { rows: ndvi } = usePublicNdvi();

  const parcels = rows.reduce((s, r) => s + (r.parcels ?? 0), 0);
  const area = rows.reduce((s, r) => s + Number(r.area_ha ?? 0), 0);
  const barangays = list.reduce((s, d) => s + (d.barangays ?? 0), 0);
  const pending = rows.filter((r) => r.parcels === null);

  // NDVI GeoTIFFs: how many per municipality, newest capture, and which municipalities still have none.
  const ndviBy = new Map<string, string[]>();
  for (const n of ndvi) ndviBy.set(n.dataset_id, [...(ndviBy.get(n.dataset_id) ?? []), n.captured_on]);
  const nameOf = (id: string) => list.find((d) => d.id === id)?.municipality ?? rows.find((r) => r.id === id)?.municipality ?? "Unknown";
  const latestNdvi = ndvi.reduce<string>((m, n) => (n.captured_on > m ? n.captured_on : m), "");
  const noNdvi = rows.filter((r) => !ndviBy.has(r.id));
  const ndviPerMuni = [...ndviBy].map(([id, ds]) => ({ label: nameOf(id), value: ds.length })).sort((a, b) => b.value - a.value).slice(0, 8);
  const recentNdvi = [...ndvi].sort((a, b) => b.captured_on.localeCompare(a.captured_on)).slice(0, 5);

  const cropMap = new Map<string, number>();
  for (const d of list) for (const c of d.crops ?? []) cropMap.set(c.crop, (cropMap.get(c.crop) ?? 0) + c.ha);
  const crops = [...cropMap].sort((a, b) => b[1] - a[1]);
  const slices: Slice[] = crops.slice(0, 6).map(([label, value], i) => ({ label, value, color: PALETTE[i] }));
  const rest = crops.slice(6).reduce((s, [, v]) => s + v, 0);
  if (rest > 0) slices.push({ label: "Other", value: rest, color: PALETTE[6] });

  const byMuni = new Map<string, { ha: number; parcels: number }>();
  for (const r of rows) {
    const t = byMuni.get(r.municipality) ?? { ha: 0, parcels: 0 };
    t.ha += Number(r.area_ha ?? 0);
    t.parcels += r.parcels ?? 0;
    byMuni.set(r.municipality, t);
  }
  const muniArea = [...byMuni].map(([label, t]) => ({ label, value: t.ha })).sort((a, b) => b.value - a.value).slice(0, 8);
  const muniParcels = [...byMuni].map(([label, t]) => ({ label, value: t.parcels })).sort((a, b) => b.value - a.value).slice(0, 8);
  const recent = [...rows].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 5);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <Reveal className="relative isolate overflow-hidden rounded-2xl p-6 text-white sm:p-8">
        <div className="absolute inset-0 -z-10" style={{ background: "radial-gradient(circle at 90% 20%, #2f8f4f, transparent 55%), linear-gradient(135deg, #0a190f, #14532d)" }} />
        <p className="text-xs font-bold uppercase tracking-widest text-emerald-300">SARAI dashboard</p>
        <h1 className="mt-1 text-2xl font-extrabold sm:text-3xl">Hello{user ? `, ${user.full_name.split(" ")[0]}` : ""}</h1>
        <p className="mt-2 max-w-xl text-sm text-emerald-50/80">
          {loaded ? `${rows.length} municipality dataset${rows.length === 1 ? "" : "s"} uploaded, ${num(parcels)} parcels across ${num(area, 1)} ha, with ${num(ndvi.length)} NDVI image${ndvi.length === 1 ? "" : "s"}.` : "Loading your datasets…"}
        </p>
        <div className="mt-5 flex flex-wrap gap-3">
          <Link to="/sarai/parcels" className="inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2 text-sm font-semibold text-emerald-900 hover:bg-emerald-50"><LuUpload aria-hidden /> Upload parcels &amp; NDVI</Link>
          <Link to="/dashboard" className="inline-flex items-center gap-2 rounded-lg border border-white/40 px-4 py-2 text-sm font-semibold hover:bg-white/10"><LuMap aria-hidden /> Open public map</Link>
        </div>
      </Reveal>

      {pending.length > 0 && (
        <Reveal>
          <Link to="/sarai/parcels" className="flex items-center gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 hover:bg-amber-100">
            <LuTriangleAlert aria-hidden className="shrink-0 text-xl" />
            <span className="flex-1"><b>{pending.length} dataset{pending.length === 1 ? "" : "s"}</b> ({pending.map((r) => r.municipality).join(", ")}) still need stats before they show on the public pages.</span>
            <span className="inline-flex items-center gap-1 font-semibold">Compute <LuArrowRight aria-hidden /></span>
          </Link>
        </Reveal>
      )}

      {noNdvi.length > 0 && (
        <Reveal>
          <Link to="/sarai/parcels" className="flex items-center gap-3 rounded-2xl border border-sky-300 bg-sky-50 p-4 text-sm text-sky-900 hover:bg-sky-100">
            <LuSatellite aria-hidden className="shrink-0 text-xl" />
            <span className="flex-1"><b>{noNdvi.length} municipalit{noNdvi.length === 1 ? "y has" : "ies have"} no NDVI image yet</b> ({noNdvi.map((r) => r.municipality).join(", ")}).</span>
            <span className="inline-flex items-center gap-1 font-semibold">Add NDVI <LuArrowRight aria-hidden /></span>
          </Link>
        </Reveal>
      )}

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4 [&>*]:min-w-0">
        {[
          { Icon: LuMapPin, label: "Municipalities", value: num(rows.length), sub: `${num(rows.reduce((s, r) => s + r.files, 0))} files uploaded` },
          { Icon: LuLayers, label: "Farm parcels", value: num(parcels) },
          { Icon: LuSprout, label: "Total area (ha)", value: num(area, 1) },
          { Icon: LuMap, label: "Barangays", value: num(barangays) },
          { Icon: LuSatellite, label: "NDVI images", value: num(ndvi.length), sub: `${num(rows.length - noNdvi.length)} of ${num(rows.length)} municipalities covered` },
          { Icon: LuCalendarCheck, label: "Latest NDVI capture", value: latestNdvi ? longDate(latestNdvi) : "—" },
          { Icon: LuRuler, label: "Average parcel (ha)", value: parcels ? num(area / parcels, 2) : "—" },
          { Icon: LuSprout, label: "Crop types", value: num(crops.length), sub: crops[0] ? `Largest: ${crops[0][0]}` : undefined },
        ].map((k, i) => <Reveal key={k.label} delay={i * 0.05}><Kpi {...k} /></Reveal>)}
      </div>

      <div className="grid gap-4 lg:grid-cols-2 [&>*]:min-w-0">
        <Reveal><Card title="Area by crop" hint="Share of mapped hectares">{slices.length ? <Donut data={slices} unit="ha" /> : <p className="text-sm text-slate-500">No crop data yet.</p>}</Card></Reveal>
        <Reveal delay={0.05}><Card title="Uploads per month" hint="Last 6 months"><Columns data={countByMonth(rows.map((r) => r.created_at))} unit="uploads" /></Card></Reveal>
        <Reveal><Card title="Area by municipality" hint="Hectares">{muniArea.length ? <HBars data={muniArea} unit="ha" /> : <p className="text-sm text-slate-500">No data yet.</p>}</Card></Reveal>
        <Reveal delay={0.05}><Card title="Parcels by municipality" hint="Parcel count">{muniParcels.length ? <HBars data={muniParcels} unit="parcels" digits={0} /> : <p className="text-sm text-slate-500">No data yet.</p>}</Card></Reveal>
      </div>

      <div className="grid gap-4 lg:grid-cols-2 [&>*]:min-w-0">
        <Reveal><Card title="NDVI images by municipality" hint="Uploaded capture dates">{ndviPerMuni.length ? <HBars data={ndviPerMuni} unit="images" digits={0} /> : <p className="text-sm text-slate-500">No NDVI uploaded yet.</p>}</Card></Reveal>
        <Reveal delay={0.05}><Card title="NDVI captures per month" hint="Last 12 months, by satellite capture date"><Columns data={countByMonth(ndvi.map((n) => n.captured_on), 12)} unit="images" /></Card></Reveal>
      </div>

      <Reveal>
        <Card title="Latest NDVI captures">
          {recentNdvi.length === 0 ? <p className="text-sm text-slate-500">{loaded ? "No NDVI uploaded yet." : "Loading…"}</p> : (
            <ul className="divide-y divide-slate-100">
              {recentNdvi.map((n) => (
                <li key={n.id} className="flex items-center gap-3 py-3 text-sm">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-sky-50 text-sky-700"><LuSatellite aria-hidden /></span>
                  <div className="min-w-0 flex-1 truncate font-semibold text-slate-900">{nameOf(n.dataset_id)}</div>
                  <span className="shrink-0 text-slate-600">{longDate(n.captured_on)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </Reveal>

      <Reveal>
        <Card title="Recent uploads">
          {recent.length === 0 ? <p className="text-sm text-slate-500">{loaded ? "Nothing uploaded yet." : "Loading…"}</p> : (
            <ul className="divide-y divide-slate-100">
              {recent.map((r) => (
                <li key={r.id} className="flex items-center gap-3 py-3 text-sm">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-emerald-50 font-bold text-emerald-700">{r.municipality.charAt(0)}</span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-semibold text-slate-900">{r.municipality}</div>
                    <div className="truncate text-xs text-slate-500">{r.uploaded_by ?? "—"} · {new Date(r.created_at).toLocaleDateString()}</div>
                  </div>
                  <span className="shrink-0 text-right text-slate-600">
                    {r.parcels === null ? "Stats pending" : `${num(r.parcels)} parcels`}
                    <span className="block text-xs text-slate-500">{num(ndviBy.get(r.id)?.length ?? 0)} NDVI</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </Reveal>
    </div>
  );
};

export default SaraiDashboard;
