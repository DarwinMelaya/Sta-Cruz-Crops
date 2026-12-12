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
  const [busy, setBusy] = useState(false);

  const onSubmit = async (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    setBusy(true);
    const { data, error } = await supabase.rpc("login_user", { p_email: email, p_password: password });
    setBusy(false);
    if (error) return toast.error(error.message);
    const user = (data as AppUser[])[0];
    if (!user) return toast.error("Invalid email or password.");
    setUser(user);
    toast.success(`Welcome, ${user.full_name}!`);
    navigate(user.role === "super_admin" ? "/super-admin" : "/dashboard");
  };

  return (
    <AuthForm
      title="Log in"
      subtitle="Sta. Cruz CropWatch"
      submitLabel="Log in"
      busy={busy}
      onSubmit={onSubmit}
      footer={<>No account? <Link to="/signup" className="font-semibold text-emerald-700 hover:underline">Register</Link></>}
    >
      <input className={inputCls} type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
      <input className={inputCls} type="password" placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" />
    </AuthForm>
  );
};

export default Login;
