import { useEffect, useState } from "react";
import type { Farm, Scene } from "../../types/farm";
import { farmNdvi, loadRaster, type FarmNdvi } from "../../lib/ndvi";

const Row = ({ k, v }: { k: string; v: React.ReactNode }) => (
  <div className="flex justify-between gap-3 border-b border-slate-200 py-1.5 text-sm">
    <dt className="text-slate-500">{k}</dt>
    <dd className="text-right text-slate-800">{v ?? "—"}</dd>
  </div>
);

export default function FarmHistory({ farm, scenes, activeDates, onPickDate }: {
  farm: Farm;
  scenes: Scene[];
  activeDates: string[];
  onPickDate: (date: string) => void;
}) {
  const p = farm.properties;
  const [result, setResult] = useState<{ uid: string; rows: Record<string, FarmNdvi> } | null>(null);
  const stats = result?.uid === p.uid ? result.rows : null;

  useEffect(() => {
    let live = true;
    Promise.all(scenes.map(async (s) => [s.date, farmNdvi(await loadRaster(s), farm)] as const)).then((rows) => {
      if (live) setResult({ uid: p.uid, rows: Object.fromEntries(rows) });
    });
    return () => { live = false; };
  }, [farm, scenes, p.uid]);

  return (
    <section className="space-y-4">
      <div>
        <h3 className="text-base font-semibold text-slate-900">Farm {p.farmId ?? "(no ID)"}</h3>
        <p className="text-xs text-slate-500">{p.uid}</p>
      </div>
      <dl>
        <Row k="Owner" v={p.owner} />
        <Row k="Barangay" v={p.barangay} />
        <Row k="Municipality" v={p.municipality} />
        <Row k="Digitized class" v={p.digitizedClass ?? p.classification} />
        <Row k="Crop type (as recorded)" v={p.cropType} />
        <Row k="Date planted" v={p.datePlanted} />
        <Row k="Computed area" v={`${p.areaHa.toFixed(4)} ha`} />
        <Row k="Area in QGIS attribute" v={p.areaHaAttr !== null ? `${p.areaHaAttr} ha` : null} />
      </dl>

      <div>
        <h4 className="mb-2 text-sm font-semibold text-slate-700">NDVI timeline (Sentinel-2)</h4>
        <ul className="space-y-1.5">
          {scenes.map((s) => {
            const st = stats?.[s.date];
            const active = activeDates.includes(s.date);
            return (
              <li key={s.date}>
                <button
                  onClick={() => onPickDate(s.date)}
                  className={`flex w-full items-center gap-3 rounded border px-2 py-1.5 text-left text-sm ${
                    active ? "border-emerald-600 bg-emerald-50" : "border-slate-200 hover:border-slate-400"
                  }`}
                >
                  <span className="w-24 shrink-0 text-slate-700">{s.date}</span>
                  <span className="h-2 flex-1 rounded bg-slate-200">
                    {st?.mean != null && <span className="block h-2 rounded bg-emerald-600" style={{ width: `${Math.max(0, st.mean) * 100}%` }} />}
                  </span>
                  <span className="w-28 shrink-0 text-right tabular-nums text-slate-600">
                    {!stats ? "…" : st?.mean != null ? `${st.mean.toFixed(2)} (${st.pixels} px)` : "no data"}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        <p className="mt-2 text-xs leading-relaxed text-slate-500">
          Mean NDVI of valid pixels inside the parcel. “no data” means the scene has no valid pixel there (outside the
          processed area or masked). NDVI is a vegetation index, not a confirmed crop status: it does not by itself show
          whether a farm is planted, fallow or abandoned.
        </p>
      </div>
    </section>
  );
}
