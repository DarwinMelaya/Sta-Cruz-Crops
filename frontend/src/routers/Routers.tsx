import { BrowserRouter as Router, Routes, Route } from "react-router-dom";
import { LandingPage, Dashboard, ReportEditor, Login, SignUp } from "../pages";
import SuperAdminDashboard from "../pages/super-admin/SuperAdminDashboard";
import SuperAdminUsers from "../pages/super-admin/SuperAdminUsers";
import SaraiDashboard from "../pages/sarai/SaraiDashboard";
import SaraiParcels from "../pages/sarai/SaraiParcels";
import DashboardLayout from "../components/layout/DashboardLayout";
import SuperAdminSidebar from "../components/layout/sidebar/SuperAdminSidebar";
import SaraiSidebar from "../components/layout/sidebar/SaraiSidebar";
import RoleRoute from "./RoleRoute";

const Routers = () => {
  return (
    <Router>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        {/* Auth Routes */}
        <Route path="/login" element={<Login />} />
        <Route path="/signup" element={<SignUp />} />

        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/report-editor" element={<ReportEditor />} />

        <Route path="/super-admin" element={<RoleRoute role="super_admin"><DashboardLayout sidebar={<SuperAdminSidebar />} /></RoleRoute>}>
          <Route index element={<SuperAdminDashboard />} />
          <Route path="users" element={<SuperAdminUsers />} />
        </Route>

        <Route path="/sarai" element={<RoleRoute role="sarai"><DashboardLayout sidebar={<SaraiSidebar />} /></RoleRoute>}>
          <Route index element={<SaraiDashboard />} />
          <Route path="parcels" element={<SaraiParcels />} />
        </Route>
      </Routes>
    </Router>
  );
};

export default Routers;
