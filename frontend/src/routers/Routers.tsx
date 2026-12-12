import { BrowserRouter as Router, Routes, Route } from "react-router-dom";
import { LandingPage, Dashboard, ReportEditor, Login, SignUp } from "../pages";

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
      </Routes>
    </Router>
  );
};

export default Routers;
