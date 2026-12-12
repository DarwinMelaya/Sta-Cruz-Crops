import { useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import type { IconType } from "react-icons";
import { LuLogOut } from "react-icons/lu";
import ThemeToggle from "../../ThemeToggle";
import LogoutConfirmModal from "../../modal/super-admin/LogoutConfirmModal";
import supabase from "../../../utils/supabaseClient";
import { clearUser, getUser } from "../../../utils/session";

export interface SidebarLink { to: string; label: string; Icon: IconType; end?: boolean }

const AppSidebar = ({ label, links }: { label: string; links: SidebarLink[] }) => {
  const navigate = useNavigate();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  const logout = async () => {
    setBusy(true);
    const token = getUser()?.token;
    if (token) await supabase.rpc("logout_user", { p_token: token });
    clearUser();
    navigate("/login");
  };

  return (
    <aside className="flex w-60 shrink-0 flex-col bg-emerald-900 p-4 text-white">
      <p className="mb-6 text-lg font-extrabold">SARAI <span className="text-emerald-200">MIMAROPA</span></p>
      <nav aria-label={label} className="flex flex-1 flex-col gap-1">
        {links.map(({ to, label, Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              `flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold ${isActive ? "bg-white/15" : "hover:bg-white/10"}`
            }
          >
            <Icon aria-hidden /> {label}
          </NavLink>
        ))}
      </nav>
      <ThemeToggle className="mb-1 text-white hover:bg-white/10" />
      <button onClick={() => setConfirming(true)} className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold hover:bg-white/10">
        <LuLogOut aria-hidden /> Log out
      </button>
      {confirming && <LogoutConfirmModal busy={busy} onConfirm={logout} onClose={() => setConfirming(false)} />}
    </aside>
  );
};

export default AppSidebar;
