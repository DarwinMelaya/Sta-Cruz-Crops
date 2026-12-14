import type { ReactNode } from "react";
import { Navigate } from "react-router-dom";
import { getUser, type Role } from "../utils/session";

// UI gate only; real enforcement is the token check inside the database functions.
const RoleRoute = ({ role, children }: { role: Role; children: ReactNode }) =>
  getUser()?.role === role && getUser()?.token ? <>{children}</> : <Navigate to="/login" replace />;

export default RoleRoute;
