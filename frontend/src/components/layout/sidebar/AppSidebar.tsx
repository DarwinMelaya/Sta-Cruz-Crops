import { useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import type { IconType } from "react-icons";
import { LuLogOut, LuMoon, LuSatellite, LuSun } from "react-icons/lu";
import LogoutConfirmModal from "../../modal/super-admin/LogoutConfirmModal";
import supabase from "../../../utils/supabaseClient";
import { clearUser, getUser, type Role } from "../../../utils/session";
import { setTheme, useTheme } from "../../../utils/theme";

export interface SidebarLink { to: string; label: string; Icon: IconType; end?: boolean }

const ROLE_LABEL: Record<Role, string> = { super_admin: "Super admin", sarai: "SARAI staff", lgu: "LGU", user: "User" };

const row = "flex w-full items-center justify-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold md:justify-start";

// Pinned to the viewport (sticky + h-screen) so it never grows or scrolls with the page; collapses to an icon rail on small screens.
const AppSidebar = ({ label, links }: { label: string; links: SidebarLink[] }) => {
  const navigate = useNavigate();
  const user = getUser();
  const dark = useTheme() === "dark";
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  const logout = async () => {
    setBusy(true);
    const token = user?.token;
    if (token) await supabase.rpc("logout_user", { p_token: token });
    clearUser();
    navigate("/login");
  };

  return (
    <aside
      className="sticky top-0 flex h-screen w-16 shrink-0 flex-col overflow-y-auto p-3 text-white md:w-64 md:p-4"
      style={{ background: "radial-gradient(circle at 0% 0%, #1f6b3a, transparent 60%), #0a190f" }}
    >
      <div className="mb-6 flex items-center justify-center gap-3 md:justify-start">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-emerald-500 text-xl text-white shadow-lg shadow-emerald-950/40"><LuSatellite aria-hidden /></span>
        <div className="hidden leading-tight md:block">
          <p className="text-base font-extrabold">SARAI <span className="text-emerald-300">MIMAROPA</span></p>
          <p className="text-xs text-emerald-100/60">{label}</p>
        </div>
      </div>

      <p className="mb-2 hidden px-3 text-[11px] font-bold uppercase tracking-widest text-emerald-100/50 md:block">Menu</p>
      <nav aria-label={label} className="flex flex-col gap-1">
        {links.map(({ to, label: text, Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            title={text}
            className={({ isActive }) =>
              `${row} relative transition-colors ${isActive ? "bg-white/15 text-white" : "text-emerald-50/75 hover:bg-white/10 hover:text-white"}`
            }
          >
            {({ isActive }) => (
              <>
                {isActive && <span aria-hidden className="absolute left-0 top-2 bottom-2 w-1 rounded-r bg-emerald-400" />}
                <Icon aria-hidden className="shrink-0 text-xl" />
                <span className="hidden md:inline">{text}</span>
              </>
            )}
          </NavLink>
        ))}
      </nav>

      <div className="mt-auto space-y-1 border-t border-white/10 pt-4">
        {user && (
          <div className="mb-2 flex items-center justify-center gap-3 rounded-xl bg-white/10 p-2 md:justify-start" title={user.full_name}>
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-emerald-500 font-bold">{user.full_name.charAt(0).toUpperCase()}</span>
            <div className="hidden min-w-0 leading-tight md:block">
              <p className="truncate text-sm font-semibold">{user.full_name}</p>
              <p className="truncate text-xs text-emerald-100/60">{ROLE_LABEL[user.role]}</p>
            </div>
          </div>
        )}
        <button onClick={() => setTheme(dark ? "light" : "dark")} title={dark ? "Light mode" : "Dark mode"} className={`${row} text-emerald-50/75 hover:bg-white/10 hover:text-white`}>
          {dark ? <LuSun aria-hidden className="shrink-0 text-xl" /> : <LuMoon aria-hidden className="shrink-0 text-xl" />}
          <span className="hidden md:inline">{dark ? "Light mode" : "Dark mode"}</span>
        </button>
        <button onClick={() => setConfirming(true)} title="Log out" className={`${row} text-emerald-50/75 hover:bg-red-500/20 hover:text-red-200`}>
          <LuLogOut aria-hidden className="shrink-0 text-xl" />
          <span className="hidden md:inline">Log out</span>
        </button>
      </div>
      {confirming && <LogoutConfirmModal busy={busy} onConfirm={logout} onClose={() => setConfirming(false)} />}
    </aside>
  );
};

export default AppSidebar;
