import { BrowserRouter as Router, Routes, Route } from "react-router-dom";
import { LandingPage, Dashboard, ReportEditor, Login, SignUp } from "../pages";
import SuperAdminDashboard from "../pages/super-admin/SuperAdminDashboard";
import SuperAdminUsers from "../pages/super-admin/SuperAdminUsers";
import SuperAdminLayout from "../components/layout/SuperAdminLayout";
import SuperAdminRoute from "./SuperAdminRoute";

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

        <Route path="/super-admin" element={<SuperAdminRoute><SuperAdminLayout /></SuperAdminRoute>}>
          <Route index element={<SuperAdminDashboard />} />
          <Route path="users" element={<SuperAdminUsers />} />
        </Route>
      </Routes>
    </Router>
  );
};

export default Routers;
