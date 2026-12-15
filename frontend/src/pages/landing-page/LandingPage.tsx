import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { Reveal } from "../../components/motion/Reveal";
import SiteNav, { type NavLinkDef } from "../../components/layout/SiteNav";
import { EASE_MOVE, EASE_OUT } from "../../lib/ease";
import { usePublicDatasets, usePublicNdvi } from "../../hooks/useParcelDatasets";
import { ACCENT, ACCENT_TEXT } from "../../lib/farmStyle";
import { LuMap, LuSatellite, LuArrowLeftRight, LuSearch, LuPenTool } from "react-icons/lu";
import { SARAI_LOGO } from "../../lib/brand";

const MLink = motion.create(Link);

const NAV = [["About", "#about"], ["Tools", "#tools"], ["Coverage", "#coverage"], ["FAQ", "#faq"]];

const TOOLS = [
  { Icon: LuMap, title: "Farm Boundary Map", body: "Browse registered parcels on a satellite basemap, plus the crop and barangay layers of each uploaded municipality, in 2D or 3D.", to: "/dashboard" },
  { Icon: LuSatellite, title: "NDVI Imagery", body: "Sentinel-2 NDVI images uploaded for each municipality show crop vigor, capture date by capture date.", to: "/dashboard" },
  { Icon: LuArrowLeftRight, title: "Historical Comparison", body: "Pick any municipality, then swipe between two of its NDVI dates to see how fields changed across the season.", to: "/dashboard" },
  { Icon: LuSearch, title: "Search & Reports", body: "Find a farm by ID or owner, filter by barangay and classification, and export results to CSV.", to: "/dashboard" },
  { Icon: LuPenTool, title: "Report Editor", body: "Generate a multi-date sheet or a Crop Monitoring Outlook per date, arrange it on a canvas, then export it as PNG.", to: "/dashboard" },
];

const NAV_LINKS: NavLinkDef[] = [
  { label: "About", href: "#about" },
  { label: "Tools", items: TOOLS.map((t) => ({ label: t.title, to: t.to, Icon: t.Icon })) },
  { label: "Coverage", href: "#coverage" },
  { label: "FAQ", href: "#faq" },
];

const STEPS = [
  ["Search", "Look up a farm ID, owner or barangay."],
  ["Inspect", "Pick a municipality, then open a parcel to see its details and NDVI timeline."],
  ["Compare", "Swipe between two satellite dates."],
  ["Export", "Download the filtered list as CSV or the NDVI map sheet as PNG."],
];

const FAQ = [
  ["Where does the imagery come from?", "Sentinel-2 satellite scenes, processed into NDVI. SARAI staff upload them as GeoTIFFs for each municipality, with the capture date. The basemap is current Esri imagery and is not dated."],
  ["What does the classification mean?", "Parcels are classed by canopy condition: Dense Rice, Sparse Vegetation or Bare Land."],
  ["Can I filter clouds?", "Cloud-cover metadata is not included in the source files, so cloud filtering is unavailable."],
  ["How do I update the data?", "SARAI staff log in and upload a municipality's shapefile set (Brgys and Crops layers) and its NDVI GeoTIFFs, one per capture date. They appear on the map once each upload completes."],
];

const LandingPage = () => {
  const { list, loaded } = usePublicDatasets();
  const { rows: ndviRows } = usePublicNdvi();
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<number | null>(0);

  // Numbers come from the parcel datasets SARAI uploaded; datasets without computed stats count as 0.
  const sum = (pick: (d: (typeof list)[number]) => number | null) => list.reduce((s, d) => s + (pick(d) ?? 0), 0);
  const totalHa = sum((d) => d.area_ha === null ? null : Number(d.area_ha));
  const stats = [
    { label: "Municipalities", value: loaded ? String(list.length) : "—" },
    { label: "Farm parcels", value: loaded ? sum((d) => d.parcels).toLocaleString() : "—" },
    { label: "Total area (ha)", value: loaded ? totalHa.toLocaleString(undefined, { maximumFractionDigits: 1 }) : "—" },
    { label: "Barangays", value: loaded ? sum((d) => d.barangays).toLocaleString() : "—" },
    { label: "NDVI images", value: loaded ? ndviRows.length.toLocaleString() : "—" },
  ];
  const cropMap = new Map<string, { crop: string; parcels: number; ha: number }>();
  for (const d of list) for (const c of d.crops ?? []) {
    const t = cropMap.get(c.crop) ?? { crop: c.crop, parcels: 0, ha: 0 };
    t.parcels += c.parcels;
    t.ha += c.ha;
    cropMap.set(c.crop, t);
  }
  const crops = [...cropMap.values()].sort((a, b) => b.ha - a.ha).slice(0, 6);
  const cropHa = [...cropMap.values()].reduce((s, c) => s + c.ha, 0);

  const search = (e: React.FormEvent) => {
    e.preventDefault();
    navigate(q.trim() ? `/dashboard?q=${encodeURIComponent(q.trim())}` : "/dashboard");
  };

  return (
    <MotionConfig reducedMotion="user">
    <div className="min-h-screen overflow-x-hidden bg-white text-slate-800">
      <header className="sticky top-0 z-30 h-0">
        <div className="px-3 pt-3">
        <SiteNav
          links={NAV_LINKS}
          right={<MLink to="/dashboard" whileTap={{ scale: 0.97 }} transition={{ duration: 0.08 }} className="shrink-0 whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold text-white hover:opacity-90 sm:px-5" style={{ background: ACCENT }}>Open map</MLink>}
        />
        </div>
      </header>

      <section id="top" className="hero-bg text-slate-900">
        <motion.div
          className="mx-auto grid max-w-6xl items-center gap-10 px-4 pb-14 pt-28 sm:pb-20 sm:pt-32 md:grid-cols-[1.15fr_.85fr] md:pb-28 md:pt-40"
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease: EASE_OUT }}
        >
          <div>
          <p className="mb-4 text-xs font-bold uppercase tracking-widest text-emerald-700">MIMAROPA · DOST · Crop monitoring</p>
          <h1 className="max-w-3xl text-3xl font-extrabold leading-tight sm:text-4xl md:text-6xl">Healthier fields for MIMAROPA</h1>
          <p className="mt-5 max-w-xl text-lg text-slate-600">
            Farm parcel records and Sentinel-2 vegetation imagery, combined to track crop condition across MIMAROPA season after season.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <MLink to="/dashboard" whileTap={{ scale: 0.97 }} transition={{ duration: 0.08 }} className="rounded-lg px-6 py-3 font-semibold text-white hover:opacity-90" style={{ background: ACCENT }}>View crop conditions</MLink>
            <a href="#about" className="rounded-lg border border-slate-300 px-6 py-3 font-semibold text-slate-800 hover:bg-white">About the project</a>
          </div>
          <p className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-1 text-sm">
            <span className="text-xs font-bold uppercase tracking-widest text-slate-500">Jump to</span>
            {[["Coverage", "#coverage"], ["Tools", "#tools"], ["FAQ", "#faq"]].map(([l, h]) => <a key={h} href={h} className="underline decoration-slate-400 underline-offset-4 hover:decoration-slate-700">{l}</a>)}
          </p>
          <form onSubmit={search} className="mt-8 flex w-full max-w-xl overflow-hidden rounded-lg border border-slate-200 bg-white shadow-lg">
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search farm ID or owner…" className="min-w-0 flex-1 px-4 py-3 text-slate-800 outline-none" />
            <button className="px-6 font-semibold text-white hover:opacity-90" style={{ background: ACCENT }}>Search</button>
          </form>
          {list.length > 0 && (
            <div className="mt-8">
              <p className="mb-2 text-xs font-bold uppercase tracking-widest text-slate-500">Municipalities covered</p>
              <div className="flex flex-wrap gap-2">
                {list.map((d) => (
                  <Link key={d.id} to="/dashboard" className="rounded-full border border-emerald-900/15 bg-white px-4 py-1.5 text-sm font-medium text-emerald-900 hover:bg-emerald-50">{d.municipality}</Link>
                ))}
              </div>
            </div>
          )}
          </div>
          <img src={SARAI_LOGO} alt="Project SARAI CeNTRO" className="order-first mx-auto aspect-[8/5] w-56 object-cover sm:w-72 md:order-last md:w-full md:max-w-md" />
        </motion.div>
      </section>

      <section className="mx-auto -mt-10 grid max-w-6xl grid-cols-2 gap-4 px-4 md:grid-cols-5">
        {stats.map((s, i) => (
          <Reveal key={s.label} delay={i * 0.04} className={i === stats.length - 1 ? "col-span-2 md:col-span-1" : undefined}>
            <div className="h-full rounded-xl border border-slate-200 bg-white p-4 text-center shadow-md sm:p-5">
              <div className="text-2xl font-extrabold tabular-nums sm:text-3xl" style={{ color: ACCENT_TEXT }}>{s.value}</div>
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
              SARAI MIMAROPA gives local agriculture offices and farmers one place to view registered farm boundaries and
              track vegetation health from space. Parcels are classified by canopy condition so dense, sparse and bare fields are easy to tell apart.
            </p>
            <img src="/pic/character.png" alt="Farmer carrying rice, corn, sugarcane, banana, coconut, cacao and fish" loading="lazy" className="mx-auto mt-6 hidden h-72 w-auto object-contain md:block" />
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
          <p className="text-center text-xs font-bold uppercase tracking-widest" style={{ color: ACCENT_TEXT }}>Services</p><h2 className="text-center text-3xl font-extrabold text-slate-900">Tools &amp; services</h2>
          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-5">
            {TOOLS.map((f, i) => (
              <Reveal key={f.title} delay={i * 0.04}>
              <Link to={f.to} className="group block h-full rounded-xl border border-slate-200 bg-white p-6 shadow-sm transition-shadow hover:shadow-lg active:scale-[0.98]">
                <div className="mb-4 grid h-12 w-12 place-items-center rounded-xl bg-emerald-50 text-2xl" style={{ color: ACCENT_TEXT }}><f.Icon aria-hidden /></div>
                <h3 className="font-semibold text-slate-900">{f.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{f.body}</p>
                <span className="mt-4 inline-block text-sm font-semibold" style={{ color: ACCENT_TEXT }}>Open →</span>
              </Link>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      <section id="coverage" className="mx-auto max-w-6xl px-4 py-14 md:py-20">
        <p className="text-center text-xs font-bold uppercase tracking-widest" style={{ color: ACCENT_TEXT }}>Coverage</p><h2 className="text-center text-3xl font-extrabold text-slate-900">Crops across the mapped municipalities</h2>
        <p className="mt-2 text-center text-sm text-slate-500">
          Share of mapped area by crop{list.length > 0 && ` · ${list.map((d) => d.municipality).join(", ")}`}
        </p>
        {crops.length === 0 ? (
          <p className="mt-6 text-center text-sm text-slate-500">{loaded ? "No parcel data has been uploaded yet." : "Loading…"}</p>
        ) : (
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {crops.map((c, i) => (
              <Reveal key={c.crop} delay={i * 0.04}>
              <Link to="/dashboard" className="block h-full rounded-xl border border-slate-200 p-5 transition-shadow hover:shadow-md active:scale-[0.98]">
                <div className="flex items-center gap-2 font-semibold"><span className="h-3 w-3 rounded-sm" style={{ background: ACCENT }} />{c.crop}</div>
                <div className="mt-2 text-2xl font-extrabold text-slate-900">{c.ha.toLocaleString(undefined, { maximumFractionDigits: 1 })} <span className="text-sm font-medium text-slate-500">ha</span></div>
                <div className="text-sm text-slate-500">{c.parcels.toLocaleString()} parcels</div>
                <div className="mt-3 h-2 rounded bg-slate-100">
                  <motion.div
                    className="h-2 origin-left rounded"
                    style={{ width: `${cropHa ? (c.ha / cropHa) * 100 : 0}%`, background: ACCENT }}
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
        )}
      </section>

      <section id="faq" className="bg-[#f3f6f1] py-14 md:py-20">
        <div className="mx-auto max-w-3xl px-4">
          <p className="text-center text-xs font-bold uppercase tracking-widest" style={{ color: ACCENT_TEXT }}>Help</p><h2 className="text-center text-3xl font-extrabold text-slate-900">Frequently asked questions</h2>
          <div className="mt-8 space-y-3">
            {FAQ.map(([qn, a], i) => (
              <div key={qn} className="rounded-xl border border-slate-200 bg-white">
                <button aria-expanded={open === i} className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left font-semibold" onClick={() => setOpen(open === i ? null : i)}>
                  {qn}<span className="shrink-0" style={{ color: ACCENT_TEXT }}>{open === i ? "−" : "+"}</span>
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
          <div><div className="font-bold text-white">SARAI MIMAROPA</div><p className="mt-2">Satellite-based crop monitoring for local agriculture offices and farmers.</p></div>
          <div><div className="font-semibold text-white">Explore</div><ul className="mt-2 space-y-1">{NAV.map(([l, h]) => <li key={h}><a href={h} className="hover:text-white">{l}</a></li>)}</ul></div>
          <div><div className="font-semibold text-white">Data</div><p className="mt-2">Sentinel-2 NDVI · Esri World Imagery basemap</p></div>
        </div>
        <div className="mt-8 text-center">© {new Date().getFullYear()} SARAI MIMAROPA</div>
      </footer>
    </div>
    </MotionConfig>
  );
};

export default LandingPage;
