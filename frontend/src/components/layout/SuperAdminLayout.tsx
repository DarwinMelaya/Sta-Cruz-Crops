import { Outlet } from "react-router-dom";
import SuperAdminSidebar from "./sidebar/SuperAdminSidebar";

const SuperAdminLayout = () => (
  <div className="flex min-h-screen bg-emerald-50">
    <SuperAdminSidebar />
    <main className="flex-1 p-6">
      <Outlet />
    </main>
  </div>
);

export default SuperAdminLayout;
