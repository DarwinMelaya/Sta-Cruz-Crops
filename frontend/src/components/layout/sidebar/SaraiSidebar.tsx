import { LuLayoutDashboard, LuMap } from "react-icons/lu";
import AppSidebar, { type SidebarLink } from "./AppSidebar";

const links: SidebarLink[] = [
  { to: "/sarai", label: "Dashboard", Icon: LuLayoutDashboard, end: true },
  { to: "/sarai/parcels", label: "Parcels", Icon: LuMap },
];

const SaraiSidebar = () => <AppSidebar label="SARAI" links={links} />;

export default SaraiSidebar;
