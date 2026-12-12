import SuperAdminSidebar from "../../components/layout/sidebar/SuperAdminSidebar";

const SuperAdminDashboard = () => {
  return (
    <div className="flex min-h-screen bg-emerald-50">
      <SuperAdminSidebar />
      <main className="flex-1 p-6">
        <h1 className="text-2xl font-extrabold text-emerald-900">Super Admin Dashboard</h1>
      </main>
    </div>
  );
};

export default SuperAdminDashboard;
