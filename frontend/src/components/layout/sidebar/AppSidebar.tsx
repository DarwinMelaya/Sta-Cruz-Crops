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

const row = "flex h-11 w-11 shrink-0 items-center justify-center gap-3 rounded-xl text-sm font-semibold md:h-auto md:w-full md:justify-start md:px-3 md:py-2.5";

// Desktop: pinned side panel (sticky + h-screen). Phone: a bottom tab bar, so the page keeps the full screen width.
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
      className="fixed inset-x-0 bottom-0 z-40 flex h-16 items-center justify-between gap-1 border-t border-white/10 px-2 text-white md:sticky md:top-0 md:h-screen md:w-64 md:shrink-0 md:flex-col md:items-stretch md:justify-start md:gap-0 md:overflow-y-auto md:border-t-0 md:p-4"
      style={{ background: "radial-gradient(circle at 0% 0%, #1f6b3a, transparent 60%), #0a190f" }}
    >
      <div className="mb-6 hidden items-center gap-3 md:flex">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-emerald-500 text-xl text-white shadow-lg shadow-emerald-950/40"><LuSatellite aria-hidden /></span>
        <div className="hidden leading-tight md:block">
          <p className="text-base font-extrabold">SARAI <span className="text-emerald-300">MIMAROPA</span></p>
          <p className="text-xs text-emerald-100/60">{label}</p>
        </div>
      </div>

      <p className="mb-2 hidden px-3 text-xs font-bold uppercase tracking-widest text-emerald-100/50 md:block">Menu</p>
      <nav aria-label={label} className="flex flex-1 items-center justify-start gap-1 md:flex-none md:flex-col md:items-stretch">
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
                {isActive && <span aria-hidden className="absolute inset-x-3 top-0 h-1 rounded-b bg-emerald-400 md:inset-x-auto md:bottom-2 md:left-0 md:top-2 md:h-auto md:w-1 md:rounded-b-none md:rounded-r" />}
                <Icon aria-hidden className="shrink-0 text-xl" />
                <span className="hidden md:inline">{text}</span>
              </>
            )}
          </NavLink>
        ))}
      </nav>

      <div className="flex items-center gap-1 md:mt-auto md:flex-col md:items-stretch md:space-y-1 md:border-t md:border-white/10 md:pt-4 md:gap-0">
        {user && (
          <div className="mb-2 hidden items-center gap-3 rounded-xl bg-white/10 p-2 md:flex" title={user.full_name}>
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-emerald-700 font-bold">{user.full_name.charAt(0).toUpperCase()}</span>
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
