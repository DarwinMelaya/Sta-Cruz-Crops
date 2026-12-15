import { useState, type FormEventHandler, type InputHTMLAttributes, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { motion } from "motion/react";
import type { IconType } from "react-icons";
import { LuArrowLeft, LuEye, LuEyeOff, LuLayers, LuSatellite, LuSearch } from "react-icons/lu";
import { SARAI_LOGO } from "../../lib/brand";
import { EASE_OUT } from "../../lib/ease";
import ThemeToggle from "../../components/ThemeToggle";

// Plain input style, also used by AddUserModal.
export const inputCls =
  "w-full rounded-lg border border-emerald-900/20 bg-white px-3 py-2 text-sm text-emerald-950 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/30";

const fieldCls =
  "w-full rounded-xl border border-slate-300 bg-white py-3 pl-11 text-sm text-slate-900 outline-none transition placeholder:text-slate-500 focus:border-emerald-600 focus:ring-4 focus:ring-emerald-600/15";

export const Field = ({ Icon, type, ...rest }: { Icon: IconType } & InputHTMLAttributes<HTMLInputElement>) => {
  const [show, setShow] = useState(false);
  const password = type === "password";
  return (
    <div className="relative">
      <Icon aria-hidden className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-lg text-slate-400" />
      <input {...rest} type={password && show ? "text" : type} className={`${fieldCls} ${password ? "pr-11" : "pr-4"}`} />
      {password && (
        <button type="button" onClick={() => setShow(!show)} aria-label={show ? "Hide password" : "Show password"}
          className="absolute right-3 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-lg text-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800">
          {show ? <LuEyeOff aria-hidden /> : <LuEye aria-hidden />}
        </button>
      )}
    </div>
  );
};

const FEATURES: [IconType, string][] = [
  [LuLayers, "Every registered farm parcel on one map"],
  [LuSatellite, "Sentinel-2 NDVI scenes, date by date"],
  [LuSearch, "Search, compare and export in seconds"],
];

// Decorative "field parcels" mosaic: fixed shades so it never reshuffles between renders.
const TILES = Array.from({ length: 96 }, (_, i) => ((i * 37 + (i % 7) * 11) % 9) / 9);

interface AuthFormProps {
  title: string;
  subtitle: string;
  submitLabel: string;
  busy: boolean;
  onSubmit: FormEventHandler<HTMLFormElement>;
  footer: ReactNode;
  children: ReactNode;
}

const AuthForm = ({ title, subtitle, submitLabel, busy, onSubmit, footer, children }: AuthFormProps) => (
  <main className="grid min-h-screen bg-white lg:grid-cols-[1.05fr_1fr]">
    <ThemeToggle className="fixed right-4 top-4 z-10 bg-white text-emerald-900 shadow hover:bg-emerald-50" />

    <aside className="relative hidden overflow-hidden bg-emerald-950 p-12 text-white lg:flex lg:flex-col lg:justify-between"
      style={{ background: "radial-gradient(circle at 20% 15%, #1f6b3a, transparent 55%), radial-gradient(circle at 90% 90%, #b8a21f33, transparent 50%), #07150d" }}>
      <div aria-hidden className="absolute inset-0 grid grid-cols-12 gap-1.5 p-1.5 opacity-60 [mask-image:linear-gradient(135deg,transparent_25%,black_95%)]">
        {TILES.map((t, i) => (
          <motion.span
            key={i}
            className="rounded-md"
            style={{ background: `rgba(${46 + t * 120}, ${164 - t * 20}, ${79 - t * 20}, ${0.1 + t * 0.35})` }}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.8, delay: (i % 12) * 0.03 + Math.floor(i / 12) * 0.04 }}
          />
        ))}
      </div>

      <img src="/pic/character.png" alt="" aria-hidden draggable={false} className="pointer-events-none absolute bottom-0 right-0 h-[52%] w-auto max-w-[60%] select-none object-contain object-bottom" />

      <p className="relative text-xs font-bold uppercase tracking-widest text-emerald-300">MIMAROPA · DOST · Crop monitoring</p>

      <motion.div className="relative max-w-md" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease: EASE_OUT }}>
        <h2 className="text-5xl font-extrabold leading-[1.05]">See every field<br /><span className="text-emerald-300">from space.</span></h2>
        <p className="mt-5 text-lg text-emerald-50/80">Farm boundaries and vegetation health for the municipalities of MIMAROPA, kept current by SARAI staff.</p>
        <ul className="mt-8 space-y-3">
          {FEATURES.map(([Icon, text]) => (
            <li key={text} className="flex items-center gap-3 text-sm text-emerald-50/90">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-white/10 text-lg text-emerald-300 ring-1 ring-white/15"><Icon aria-hidden /></span>
              {text}
            </li>
          ))}
        </ul>
      </motion.div>

      <p className="relative text-xs text-emerald-100/60">Sentinel-2 NDVI · Esri World Imagery basemap</p>
    </aside>

    <section className="relative flex flex-col justify-center px-6 py-10 sm:px-12">
      <Link to="/" className="absolute left-6 top-6 inline-flex items-center gap-1.5 text-sm font-semibold text-slate-500 hover:text-emerald-800 sm:left-12">
        <LuArrowLeft aria-hidden /> Back to home
      </Link>

      <motion.form
        onSubmit={onSubmit}
        className="mx-auto w-full max-w-sm space-y-5 pt-10"
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: EASE_OUT }}
      >
        <img src={SARAI_LOGO} alt="Project SARAI CeNTRO" className="aspect-[8/5] h-28 object-cover" />
        <div>
          <h1 className="text-3xl font-extrabold text-slate-900">{title}</h1>
          <p className="mt-1 text-sm text-slate-500">{subtitle}</p>
        </div>
        <div className="space-y-3">{children}</div>
        <motion.button
          type="submit"
          disabled={busy}
          whileTap={{ scale: 0.98 }}
          transition={{ duration: 0.08 }}
          className="w-full rounded-xl bg-emerald-700 px-4 py-3 text-sm font-bold text-white shadow-lg shadow-emerald-900/20 hover:bg-emerald-800 disabled:opacity-60"
        >
          {busy ? "Please wait…" : submitLabel}
        </motion.button>
        <p className="text-center text-sm text-slate-500">{footer}</p>
      </motion.form>
    </section>
  </main>
);

export default AuthForm;
