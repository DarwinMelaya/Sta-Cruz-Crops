import { LuLayoutDashboard, LuUsers } from "react-icons/lu";
import AppSidebar, { type SidebarLink } from "./AppSidebar";

const links: SidebarLink[] = [
  { to: "/super-admin", label: "Dashboard", Icon: LuLayoutDashboard, end: true },
  { to: "/super-admin/users", label: "Users", Icon: LuUsers },
];

const SuperAdminSidebar = () => <AppSidebar label="Super admin" links={links} />;

export default SuperAdminSidebar;
