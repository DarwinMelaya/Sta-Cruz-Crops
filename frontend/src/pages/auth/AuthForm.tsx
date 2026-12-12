import type { FormEventHandler, ReactNode } from "react";
import { Link } from "react-router-dom";

export const inputCls =
  "w-full rounded-lg border border-emerald-900/20 bg-white px-3 py-2 text-sm text-emerald-950 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/30";

interface AuthFormProps {
  title: string;
  subtitle: string;
  submitLabel: string;
  busy: boolean;
  onSubmit: FormEventHandler<HTMLFormElement>;
  footer: ReactNode;
  children: ReactNode;
}

const AuthForm = ({ title, subtitle, submitLabel, busy, onSubmit, footer, children }: AuthFormProps) => (
  <main className="flex min-h-screen items-center justify-center bg-emerald-50 px-4">
    <form onSubmit={onSubmit} className="w-full max-w-sm space-y-4 rounded-2xl bg-white p-6 shadow-lg">
      <div>
        <h1 className="text-xl font-extrabold text-emerald-900">{title}</h1>
        <p className="text-sm text-emerald-900/70">{subtitle}</p>
      </div>
      {children}
      <button
        type="submit"
        disabled={busy}
        className="w-full rounded-lg bg-emerald-700 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
      >
        {busy ? "Please wait…" : submitLabel}
      </button>
      <p className="text-center text-sm text-emerald-900/70">{footer}</p>
      <Link to="/" className="block text-center text-xs text-emerald-700 hover:underline">Back to home</Link>
    </form>
  </main>
);

export default AuthForm;
