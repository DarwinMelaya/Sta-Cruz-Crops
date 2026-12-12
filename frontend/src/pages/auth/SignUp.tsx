import { useState, type SubmitEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import supabase from "../../utils/supabaseClient";
import { LuLock, LuMail, LuUser } from "react-icons/lu";
import AuthForm, { Field } from "./AuthForm";

const SignUp = () => {
  const navigate = useNavigate();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  const onSubmit = async (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    setBusy(true);
    const { error } = await supabase.rpc("register_user", {
      p_full_name: fullName,
      p_email: email,
      p_password: password,
    });
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success("Account created. You can now log in.");
    navigate("/login");
  };

  return (
    <AuthForm
      title="Create account"
      subtitle="Register the Super Admin for SARAI MIMAROPA"
      submitLabel="Create account"
      busy={busy}
      onSubmit={onSubmit}
      footer={<>Already registered? <Link to="/login" className="font-semibold text-emerald-700 hover:underline">Log in</Link></>}
    >
      <Field Icon={LuUser} placeholder="Full name" value={fullName} onChange={(e) => setFullName(e.target.value)} required autoComplete="name" />
      <Field Icon={LuMail} type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
      <Field Icon={LuLock} type="password" placeholder="Password (min 8 characters)" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} autoComplete="new-password" />
    </AuthForm>
  );
};

export default SignUp;
