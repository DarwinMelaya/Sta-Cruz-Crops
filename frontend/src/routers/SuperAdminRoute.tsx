import type { ReactNode } from "react";
import { Navigate } from "react-router-dom";
import { getUser } from "../utils/session";

// UI gate only: there is no server-side session, so this is not real access control.
const SuperAdminRoute = ({ children }: { children: ReactNode }) =>
  getUser()?.role === "super_admin" ? <>{children}</> : <Navigate to="/login" replace />;

export default SuperAdminRoute;
