import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { Reveal } from "../../components/motion/Reveal";
import { EASE_MOVE, EASE_OUT } from "../../lib/ease";
import { useFarmData } from "../../hooks/useFarmData";
import { ACCENT, CLASS_COLORS } from "../../lib/farmStyle";
import { LuMap, LuSatellite, LuArrowLeftRight, LuSearch, LuPenTool } from "react-icons/lu";
import dostLogo from "../../data/stacruz/Pic/DOST.png";
import cityLogo from "../../data/stacruz/Pic/Sta_Cruz_Logo.png";

const MLink = motion.create(Link);

const NAV = [["About", "#about"], ["Tools", "#tools"], ["Coverage", "#coverage"], ["FAQ", "#faq"]];

const TOOLS = [
  { Icon: LuMap, title: "Farm Boundary Map", body: "Browse every registered parcel on a satellite basemap with owner, crop, area and classification.", to: "/dashboard" },
  { Icon: LuSatellite, title: "NDVI Imagery", body: "Sentinel-2 vegetation index scenes show crop vigor across the municipality, date by date.", to: "/dashboard" },
  { Icon: LuArrowLeftRight, title: "Historical Comparison", body: "Swipe between two image dates to see how fields changed across the cropping season.", to: "/dashboard" },
  { Icon: LuSearch, title: "Search & Reports", body: "Find a farm by ID or owner, filter by barangay and classification, and export results to CSV.", to: "/dashboard" },
  { Icon: LuPenTool, title: "Report Editor", body: "Arrange maps, legend and text on a canvas like Canva, then export the report as PNG.", to: "/dashboard" },
];

const STEPS = [
  ["Search", "Look up a farm ID, owner or barangay."],
  ["Inspect", "Open the parcel to see details and NDVI timeline."],
  ["Compare", "Swipe between two satellite dates."],
  ["Export", "Download the filtered list as CSV."],
];

const FAQ = [
  ["Where does the imagery come from?", "Sentinel-2 satellite scenes, processed into NDVI. The basemap is current Esri imagery and is not dated."],
  ["What does the classification mean?", "Parcels are classed by canopy condition: Dense Rice, Sparse Vegetation or Bare Land."],
  ["Can I filter clouds?", "Cloud-cover metadata is not included in the source files, so cloud filtering is unavailable."],
  ["How do I update the data?", "Replace the files in public/data and run npm run build:data."],
];

const LandingPage = () => {
  const { farms, imagery } = useFarmData();
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<number | null>(0);
  const [menu, setMenu] = useState(false);
  const props = farms?.features.map((f) => f.properties) ?? [];
  const totalHa = props.reduce((s, p) => s + p.areaHa, 0);
  const dates = imagery?.scenes.map((s) => s.date) ?? [];
  const stats = [
    { label: "Farm parcels", value: farms ? props.length.toLocaleString() : "—" },
    { label: "Total area (ha)", value: farms ? totalHa.toFixed(1) : "—" },
    { label: "Satellite scenes", value: imagery ? String(dates.length) : "—" },
    { label: "Barangays", value: farms ? String(new Set(props.map((p) => p.barangay).filter(Boolean)).size) : "—" },
  ];
  const byClass = Object.keys(CLASS_COLORS).map((name) => {
    const rows = props.filter((p) => p.classification === name);
    return { name, count: rows.length, ha: rows.reduce((s, p) => s + p.areaHa, 0) };
  });

  const search = (e: React.FormEvent) => {
    e.preventDefault();
    navigate(q.trim() ? `/dashboard?q=${encodeURIComponent(q.trim())}` : "/dashboard");
  };

  return (
    <MotionConfig reducedMotion="user">
    <div className="min-h-screen overflow-x-hidden bg-white text-slate-800">
      <div className="bg-[#14301f] px-4 py-1.5 text-center text-xs text-emerald-100">
        Satellite-based crop monitoring for Sta. Cruz · Data refreshed from Sentinel-2 imagery
      </div>
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-4 py-3">
          <a href="#top" className="flex min-w-0 items-center gap-2 text-base font-extrabold sm:text-lg" style={{ color: ACCENT }}>
            <img src={dostLogo} alt="DOST" className="h-9 w-9 shrink-0 rounded-full bg-white object-contain" />
            <img src={cityLogo} alt="Municipality of Sta. Cruz, Marinduque" className="h-9 w-9 shrink-0 rounded-full bg-white object-contain" />
            <span className="truncate">Sta. Cruz <span className="text-slate-800">CropWatch</span></span>
          </a>
          <nav className="flex items-center gap-3 text-sm font-medium text-slate-600 sm:gap-6">
            {NAV.map(([label, href]) => (
              <a key={href} href={href} className="hidden hover:text-emerald-600 md:inline">{label}</a>
            ))}
            <MLink to="/dashboard" whileTap={{ scale: 0.97 }} transition={{ duration: 0.08 }} className="shrink-0 whitespace-nowrap rounded-md px-3 py-2 text-white hover:opacity-90 sm:px-4" style={{ background: ACCENT }}>Open map</MLink>
            <button
              aria-label="Menu"
              aria-expanded={menu}
              onClick={() => setMenu(!menu)}
              className="grid h-10 w-10 place-items-center rounded-md border border-slate-200 text-lg md:hidden"
            >{menu ? "✕" : "☰"}</button>
          </nav>
        </div>
        <AnimatePresence>
          {menu && (
            <motion.div
              key="menu"
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0, transition: { duration: 0.18, ease: EASE_OUT } }}
              exit={{ opacity: 0, transition: { duration: 0.1 } }}
              className="border-t border-slate-100 bg-white px-4 py-2 md:hidden"
            >
              {NAV.map(([label, href]) => (
                <a key={href} href={href} onClick={() => setMenu(false)} className="block py-3 text-base font-medium text-slate-700">{label}</a>
              ))}
            </motion.div>
          )}
        </AnimatePresence>
      </header>

      <section id="top" className="text-white" style={{ background: "linear-gradient(90deg, rgba(10,25,15,.95), rgba(10,25,15,.65)), radial-gradient(circle at 80% 30%, #2f6b3f, #0a190f)" }}>
        <motion.div
          className="mx-auto max-w-6xl px-4 py-14 sm:py-20 md:py-28"
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease: EASE_OUT }}
        >
          <div className="mb-5 flex items-center gap-3">
            <img src={dostLogo} alt="DOST" className="h-16 w-16 rounded-full bg-white object-contain p-0.5 sm:h-20 sm:w-20" />
            <img src={cityLogo} alt="Municipality of Sta. Cruz, Marinduque" className="h-16 w-16 rounded-full bg-white object-contain p-0.5 sm:h-20 sm:w-20" />
          </div>
          <p className="mb-4 text-xs font-bold uppercase tracking-widest text-emerald-300">Sta. Cruz · DOST · Crop monitoring</p>
          <h1 className="max-w-3xl text-3xl font-extrabold leading-tight sm:text-4xl md:text-6xl">Healthier fields for Sta. Cruz, Marinduque</h1>
          <p className="mt-5 max-w-xl text-lg text-slate-200">
            Farm parcel records and Sentinel-2 vegetation imagery, combined to track crop condition across Sta. Cruz season after season.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <MLink to="/dashboard" whileTap={{ scale: 0.97 }} transition={{ duration: 0.08 }} className="rounded-lg px-6 py-3 font-semibold text-white hover:opacity-90" style={{ background: ACCENT }}>View crop conditions</MLink>
            <a href="#about" className="rounded-lg border border-white/50 px-6 py-3 font-semibold hover:bg-white/10">About the project</a>
          </div>
          <p className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-1 text-sm">
            <span className="text-xs font-bold uppercase tracking-widest text-slate-400">Jump to</span>
            {[["Coverage", "#coverage"], ["Tools", "#tools"], ["FAQ", "#faq"]].map(([l, h]) => <a key={h} href={h} className="underline decoration-white/40 underline-offset-4 hover:decoration-white">{l}</a>)}
          </p>
          <form onSubmit={search} className="mt-8 flex w-full max-w-xl overflow-hidden rounded-lg bg-white shadow-lg">
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search farm ID or owner…" className="min-w-0 flex-1 px-4 py-3 text-slate-800 outline-none" />
            <button className="px-6 font-semibold text-white hover:opacity-90" style={{ background: ACCENT }}>Search</button>
          </form>
          <div className="mt-8">
            <p className="mb-2 text-xs font-bold uppercase tracking-widest text-slate-400">Crop classes</p>
            <div className="flex flex-wrap gap-2">
              {Object.entries(CLASS_COLORS).map(([n, c]) => (
                <Link key={n} to={`/dashboard?class=${encodeURIComponent(n)}`} className="flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-4 py-1.5 text-sm font-medium hover:bg-white/20">
                  <span className="h-3 w-3 rounded-full" style={{ background: c }} />{n}
                </Link>
              ))}
            </div>
          </div>
        </motion.div>
      </section>

      <section className="mx-auto -mt-10 grid max-w-6xl grid-cols-2 gap-4 px-4 md:grid-cols-4">
        {stats.map((s, i) => (
          <Reveal key={s.label} delay={i * 0.04}>
            <div className="h-full rounded-xl border border-slate-200 bg-white p-4 text-center shadow-md sm:p-5">
              <div className="text-2xl font-extrabold tabular-nums sm:text-3xl" style={{ color: ACCENT }}>{s.value}</div>
              <div className="mt-1 text-xs text-slate-500 sm:text-sm">{s.label}</div>
            </div>
          </Reveal>
        ))}
      </section>

      <section id="about" className="mx-auto max-w-6xl px-4 py-14 md:py-20">
        <Reveal className="grid items-center gap-8 md:grid-cols-2 md:gap-10">
          <div>
            <h2 className="text-3xl font-extrabold text-slate-900">About the project</h2>
            <p className="mt-4 leading-relaxed text-slate-600">
              Sta. Cruz Crops Monitoring gives local agriculture offices and farmers one place to view registered farm boundaries and
              track vegetation health from space. Parcels are classified by canopy condition so dense, sparse and bare fields are easy to tell apart.
            </p>
          </div>
          <ol className="space-y-3">
            {STEPS.map(([t, b], i) => (
              <li key={t} className="flex gap-4 rounded-xl border border-slate-200 p-4">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full font-bold text-white" style={{ background: ACCENT }}>{i + 1}</span>
                <div><div className="font-semibold text-slate-900">{t}</div><div className="text-sm text-slate-600">{b}</div></div>
              </li>
            ))}
          </ol>
        </Reveal>
      </section>

      <section id="tools" className="bg-[#f3f6f1] py-14 md:py-20">
        <div className="mx-auto max-w-6xl px-4">
          <p className="text-center text-xs font-bold uppercase tracking-widest" style={{ color: ACCENT }}>Services</p><h2 className="text-center text-3xl font-extrabold text-slate-900">Tools &amp; services</h2>
          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-5">
            {TOOLS.map((f, i) => (
              <Reveal key={f.title} delay={i * 0.04}>
              <Link to={f.to} className="group block h-full rounded-xl border border-slate-200 bg-white p-6 shadow-sm transition-shadow hover:shadow-lg active:scale-[0.98]">
                <div className="mb-4 grid h-12 w-12 place-items-center rounded-xl bg-emerald-50 text-2xl" style={{ color: ACCENT }}><f.Icon aria-hidden /></div>
                <h3 className="font-semibold text-slate-900">{f.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{f.body}</p>
                <span className="mt-4 inline-block text-sm font-semibold" style={{ color: ACCENT }}>Open →</span>
              </Link>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      <section id="coverage" className="mx-auto max-w-6xl px-4 py-14 md:py-20">
        <p className="text-center text-xs font-bold uppercase tracking-widest" style={{ color: ACCENT }}>Crop conditions</p><h2 className="text-center text-3xl font-extrabold text-slate-900">Field condition at a glance</h2>
        <p className="mt-2 text-center text-sm text-slate-500">
          Share of mapped area by classification{dates.length > 0 && ` · imagery ${dates[0]} to ${dates[dates.length - 1]}`}
        </p>
        <div className="mt-6 grid gap-4 sm:grid-cols-3">
          {byClass.map((c, i) => (
            <Reveal key={c.name} delay={i * 0.04}>
            <Link to={`/dashboard?class=${encodeURIComponent(c.name)}`} className="block h-full rounded-xl border border-slate-200 p-5 transition-shadow hover:shadow-md active:scale-[0.98]">
              <div className="flex items-center gap-2 font-semibold"><span className="h-3 w-3 rounded-sm" style={{ background: CLASS_COLORS[c.name] }} />{c.name}</div>
              <div className="mt-2 text-2xl font-extrabold text-slate-900">{c.ha.toFixed(1)} <span className="text-sm font-medium text-slate-500">ha</span></div>
              <div className="text-sm text-slate-500">{c.count.toLocaleString()} parcels</div>
              <div className="mt-3 h-2 rounded bg-slate-100">
                <motion.div
                  className="h-2 origin-left rounded"
                  style={{ width: `${totalHa ? (c.ha / totalHa) * 100 : 0}%`, background: CLASS_COLORS[c.name] }}
                  initial={{ scaleX: 0 }}
                  whileInView={{ scaleX: 1 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.6, ease: EASE_OUT, delay: 0.15 }}
                />
              </div>
            </Link>
            </Reveal>
          ))}
        </div>
      </section>

      <section id="faq" className="bg-[#f3f6f1] py-14 md:py-20">
        <div className="mx-auto max-w-3xl px-4">
          <p className="text-center text-xs font-bold uppercase tracking-widest" style={{ color: ACCENT }}>Help</p><h2 className="text-center text-3xl font-extrabold text-slate-900">Frequently asked questions</h2>
          <div className="mt-8 space-y-3">
            {FAQ.map(([qn, a], i) => (
              <div key={qn} className="rounded-xl border border-slate-200 bg-white">
                <button aria-expanded={open === i} className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left font-semibold" onClick={() => setOpen(open === i ? null : i)}>
                  {qn}<span className="shrink-0" style={{ color: ACCENT }}>{open === i ? "−" : "+"}</span>
                </button>
                <AnimatePresence initial={false}>
                  {open === i && (
                    <motion.div
                      key="a"
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1, transition: { duration: 0.24, ease: EASE_MOVE } }}
                      exit={{ height: 0, opacity: 0, transition: { duration: 0.18, ease: EASE_MOVE } }}
                      className="overflow-hidden"
                    >
                      <p className="px-5 pb-4 text-sm text-slate-600">{a}</p>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="text-white" style={{ background: ACCENT }}>
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 py-10 md:flex-row">
          <h2 className="text-center text-2xl font-extrabold md:text-left">Ready to see your fields from space?</h2>
          <MLink to="/dashboard" whileTap={{ scale: 0.97 }} transition={{ duration: 0.08 }} className="rounded-md bg-white px-6 py-2.5 font-semibold text-emerald-800 hover:bg-emerald-50">Open the map</MLink>
        </div>
      </section>

      <footer className="bg-slate-900 py-10 text-sm text-slate-400">
        <div className="mx-auto grid max-w-6xl gap-6 px-4 sm:grid-cols-3">
          <div><div className="font-bold text-white">Sta. Cruz CropWatch</div><p className="mt-2">Satellite-based crop monitoring for local agriculture offices and farmers.</p></div>
          <div><div className="font-semibold text-white">Explore</div><ul className="mt-2 space-y-1">{NAV.map(([l, h]) => <li key={h}><a href={h} className="hover:text-white">{l}</a></li>)}</ul></div>
          <div><div className="font-semibold text-white">Data</div><p className="mt-2">Sentinel-2 NDVI · Esri World Imagery basemap</p></div>
        </div>
        <div className="mt-8 text-center">© {new Date().getFullYear()} Sta. Cruz Crops Monitoring</div>
      </footer>
    </div>
    </MotionConfig>
  );
};

export default LandingPage;
