import { motion, useReducedMotion } from "motion/react";
import { ACCENT } from "../../lib/farmStyle";
import { EASE_OUT } from "../../lib/ease";

export interface Slice { label: string; value: number; color: string }

export const Donut = ({ data, unit }: { data: Slice[]; unit: string }) => {
  const reduce = useReducedMotion();
  const total = data.reduce((s, d) => s + d.value, 0);
  const r = 40, c = 2 * Math.PI * r;
  let off = 0;
  return (
    <div className="flex items-center gap-4">
      <svg viewBox="0 0 100 100" className="h-28 w-28 shrink-0 -rotate-90">
        <circle cx="50" cy="50" r={r} fill="none" stroke="#e2e8f0" strokeWidth="16" />
        {total > 0 && data.map((d) => {
          const len = (d.value / total) * c;
          const el = (
            <motion.circle
              key={d.label} cx="50" cy="50" r={r} fill="none" stroke={d.color} strokeWidth="16"
              strokeDashoffset={-off}
              initial={{ strokeDasharray: `0 ${c}` }}
              animate={{ strokeDasharray: `${len} ${c - len}` }}
              transition={{ duration: reduce ? 0 : 0.3, ease: EASE_OUT }}
            />
          );
          off += len;
          return el;
        })}
      </svg>
      <ul className="min-w-0 flex-1 space-y-1 text-xs">
        {data.map((d) => (
          <li key={d.label} className="flex items-center justify-between gap-2">
            <span className="flex min-w-0 items-center gap-1.5"><span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: d.color }} /><span className="truncate">{d.label}</span></span>
            <span className="shrink-0 text-slate-500">{total ? Math.round((d.value / total) * 100) : 0}% · {d.value.toFixed(1)} {unit}</span>
          </li>
        ))}
      </ul>
    </div>
  );
};

export const HBars = ({ data, unit, digits = 1 }: { data: { label: string; value: number }[]; unit: string; digits?: number }) => {
  const max = Math.max(...data.map((d) => d.value), 0);
  if (!data.length) return <p className="text-xs text-slate-500">No data</p>;
  return (
    <ul className="space-y-1.5 text-xs">
      {data.map((d) => (
        <li key={d.label}>
          <div className="flex justify-between"><span className="truncate pr-2">{d.label}</span><span className="text-slate-500">{d.value.toLocaleString(undefined, { maximumFractionDigits: digits })} {unit}</span></div>
          <div className="mt-0.5 h-2 rounded bg-slate-100"><motion.div className="h-2 origin-left rounded" style={{ width: `${max ? (d.value / max) * 100 : 0}%`, background: ACCENT }} initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ duration: 0.3, ease: EASE_OUT }} /></div>
        </li>
      ))}
    </ul>
  );
};

export const Histogram = ({ bins }: { bins: { label: string; count: number }[] }) => {
  const max = Math.max(...bins.map((b) => b.count), 1);
  return (
    <div className="flex h-24 items-end gap-1.5">
      {bins.map((b) => (
        <div key={b.label} className="flex flex-1 flex-col items-center justify-end gap-1" title={`${b.label} ha: ${b.count} parcels`}>
          <span className="text-xs text-slate-500">{b.count}</span>
          <motion.div className="w-full origin-bottom rounded-t" style={{ height: `${(b.count / max) * 64}px`, minHeight: b.count ? 2 : 0, background: ACCENT }} initial={{ scaleY: 0 }} animate={{ scaleY: 1 }} transition={{ duration: 0.3, ease: EASE_OUT }} />
          <span className="text-xs leading-none text-slate-500">{b.label}</span>
        </div>
      ))}
    </div>
  );
};

// Vertical bars with a value above and a label below. Plain counts, e.g. uploads per month.
export const Columns = ({ data, unit }: { data: { label: string; value: number }[]; unit: string }) => {
  const max = Math.max(...data.map((d) => d.value), 1);
  return (
    <div className="overflow-x-auto"><div className="flex h-40 items-end gap-2 sm:gap-3" style={{ minWidth: data.length * 32 }}>
      {data.map((d) => (
        <div key={d.label} className="flex min-w-0 flex-1 flex-col items-center justify-end gap-1.5" title={`${d.label}: ${d.value} ${unit}`}>
          <span className="text-xs font-semibold text-slate-600">{d.value}</span>
          <motion.div className="w-full origin-bottom rounded-t-lg" style={{ height: `${(d.value / max) * 96}px`, minHeight: d.value ? 4 : 2, background: d.value ? ACCENT : "#cbd5e1" }} initial={{ scaleY: 0 }} animate={{ scaleY: 1 }} transition={{ duration: 0.4, ease: EASE_OUT }} />
          <span className="text-xs leading-none text-slate-500">{d.label}</span>
        </div>
      ))}
    </div></div>
  );
};
