import { useState, type SubmitEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import supabase from "../../utils/supabaseClient";
import { setUser, type AppUser } from "../../utils/session";
import AuthForm, { inputCls } from "./AuthForm";

const Login = () => {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(true);
  const [busy, setBusy] = useState(false);

  const onSubmit = async (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    setBusy(true);
    const { data, error } = await supabase.rpc("login_user", { p_email: email, p_password: password });
    setBusy(false);
    if (error) return toast.error(error.message);
    const user = (data as AppUser[])[0];
    if (!user) return toast.error("Invalid email or password.");
    setUser(user, remember);
    toast.success(`Welcome, ${user.full_name}!`);
    navigate(user.role === "super_admin" ? "/super-admin" : "/dashboard");
  };

  return (
    <AuthForm
      title="Log in"
      subtitle="SARAI MIMAROPA"
      submitLabel="Log in"
      busy={busy}
      onSubmit={onSubmit}
      footer={<>No account? <Link to="/signup" className="font-semibold text-emerald-700 hover:underline">Register</Link></>}
    >
      <input className={inputCls} type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
      <input className={inputCls} type="password" placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" />
      <label className="flex items-center gap-2 text-sm text-emerald-900">
        <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} className="h-4 w-4 accent-emerald-700" />
        Remember me
      </label>
    </AuthForm>
  );
};

export default Login;
