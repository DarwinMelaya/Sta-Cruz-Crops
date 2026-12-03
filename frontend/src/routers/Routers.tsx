import { BrowserRouter as Router, Routes, Route } from "react-router-dom";
import { LandingPage, Dashboard } from "../pages";

const Routers = () => {
  return (
    <Router>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/dashboard" element={<Dashboard />} />
      </Routes>
    </Router>
  );
};

export default Routers;
