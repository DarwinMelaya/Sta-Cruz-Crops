import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion } from "motion/react";
import type { IconType } from "react-icons";
import { LuChevronDown, LuMenu, LuX } from "react-icons/lu";
import { EASE_OUT } from "../../lib/ease";
import dostLogo from "../../data/stacruz/Pic/DOST.png";
import cityLogo from "../../data/stacruz/Pic/Sta_Cruz_Logo.png";

export interface NavItem { label: string; to?: string; href?: string; Icon?: IconType }
export interface NavLinkDef extends NavItem { items?: NavItem[] }

const linkCls = "text-base font-semibold text-white/90 transition-colors hover:text-white";

const Anchor = ({ item, className, onClick, children }: { item: NavItem; className: string; onClick?: () => void; children: ReactNode }) =>
  item.to
    ? <Link to={item.to} className={className} onClick={onClick}>{children}</Link>
    : <a href={item.href} className={className} onClick={onClick}>{children}</a>;

// Floating frosted pill navbar (same shape as dostsinag.com): logos left, links centre, actions right.
const SiteNav = ({ links, right }: { links: NavLinkDef[]; right?: ReactNode }) => {
  const [open, setOpen] = useState<string | null>(null); // open dropdown label
  const [menu, setMenu] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const away = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(null); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(null); setMenu(false); } };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", away); document.removeEventListener("keydown", esc); };
  }, []);

  const close = () => { setOpen(null); setMenu(false); };

  return (
    <div ref={ref} className="relative mx-auto max-w-6xl">
      <nav aria-label="Main" className="flex items-center justify-between gap-3 rounded-2xl border border-white/25 bg-emerald-800/80 px-4 py-2 shadow-[0_8px_32px_rgba(6,78,59,0.25),inset_0_1px_0_rgba(255,255,255,0.25)] backdrop-blur-xl backdrop-saturate-150 md:rounded-full lg:px-8 lg:py-3">
        <Link to="/" className="flex shrink-0 items-center gap-2" aria-label="Sta. Cruz CropWatch home" onClick={close}>
          <img src={dostLogo} alt="DOST" className="h-10 w-10 rounded-full bg-white object-contain" />
          <img src={cityLogo} alt="Municipality of Sta. Cruz, Marinduque" className="h-10 w-10 rounded-full bg-white object-contain" />
          <span className="hidden text-base font-extrabold text-white lg:inline">Sta. Cruz <span className="text-emerald-200">CropWatch</span></span>
        </Link>

        <ul className="hidden items-center gap-8 md:flex">
          {links.map((l) => (
            <li key={l.label} className="relative">
              {l.items ? (
                <>
                  <button aria-expanded={open === l.label} aria-haspopup="menu" onClick={() => setOpen(open === l.label ? null : l.label)}
                    className={`${linkCls} inline-flex items-center gap-1 ${open === l.label ? "!text-white" : ""}`}>
                    {l.label}<LuChevronDown aria-hidden className={`text-base transition-transform ${open === l.label ? "rotate-180" : ""}`} />
                  </button>
                  <AnimatePresence>
                    {open === l.label && (
                      <motion.ul role="menu"
                        initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0, transition: { duration: 0.16, ease: EASE_OUT } }} exit={{ opacity: 0, transition: { duration: 0.1 } }}
                        className="absolute left-1/2 top-full mt-4 w-60 -translate-x-1/2 rounded-xl border border-white/20 bg-emerald-900/85 p-2 shadow-xl backdrop-blur-xl">
                        {l.items.map((it) => (
                          <li key={it.label} role="none">
                            <Anchor item={it} onClick={close} className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-white/90 hover:bg-white/10 hover:text-white">
                              {it.Icon && <it.Icon aria-hidden className="text-base text-emerald-200" />}{it.label}
                            </Anchor>
                          </li>
                        ))}
                      </motion.ul>
                    )}
                  </AnimatePresence>
                </>
              ) : (
                <Anchor item={l} className={linkCls}>{l.label}</Anchor>
              )}
            </li>
          ))}
        </ul>

        <div className="flex shrink-0 items-center gap-2">
          {right}
          <button aria-label="Menu" aria-expanded={menu} onClick={() => setMenu(!menu)}
            className="grid h-10 w-10 place-items-center rounded-full bg-white/15 text-xl text-white md:hidden">
            {menu ? <LuX aria-hidden /> : <LuMenu aria-hidden />}
          </button>
        </div>
      </nav>

      <AnimatePresence>
        {menu && (
          <motion.div
            initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0, transition: { duration: 0.18, ease: EASE_OUT } }} exit={{ opacity: 0, transition: { duration: 0.1 } }}
            className="absolute inset-x-0 top-full mt-2 max-h-[70dvh] overflow-y-auto rounded-2xl border border-white/25 bg-emerald-900/90 p-2 shadow-xl backdrop-blur-xl md:hidden">
            {links.flatMap((l) => l.items ?? [l]).map((it) => (
              <Anchor key={it.label} item={it} onClick={close} className="flex items-center gap-3 rounded-lg px-3 py-3 text-base font-semibold text-white/90 hover:bg-white/10">
                {it.Icon && <it.Icon aria-hidden className="text-base text-emerald-200" />}{it.label}
              </Anchor>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default SiteNav;
