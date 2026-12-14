import type { ReactNode } from "react";
import { Outlet } from "react-router-dom";

const DashboardLayout = ({ sidebar }: { sidebar: ReactNode }) => (
  <div className="flex min-h-screen bg-emerald-50">
    {sidebar}
    <main className="min-w-0 flex-1 p-3 pb-24 sm:p-6 sm:pb-24 md:pb-6">
      <Outlet />
    </main>
  </div>
);

export default DashboardLayout;
