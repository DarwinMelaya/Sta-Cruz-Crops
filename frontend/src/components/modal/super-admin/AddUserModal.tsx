import { useState, type SubmitEvent } from "react";
import toast from "react-hot-toast";
import { LuX } from "react-icons/lu";
import supabase from "../../../utils/supabaseClient";
import { getUser } from "../../../utils/session";
import ModalShell from "../ModalShell";
import { inputCls } from "../../../pages/auth/AuthForm";

type NewRole = "lgu" | "sarai";

interface Props {
  onClose: () => void;
  onAdded: () => void;
}

const AddUserModal = ({ onClose, onAdded }: Props) => {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<NewRole>("lgu");
  const [busy, setBusy] = useState(false);

  const onSubmit = async (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    setBusy(true);
    const { error } = await supabase.rpc("add_user", {
      p_token: getUser()?.token,
      p_full_name: fullName,
      p_email: email,
      p_password: password,
      p_role: role,
    });
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success(`${role.toUpperCase()} user added.`);
    onAdded();
    onClose();
  };

  return (
    <ModalShell titleId="add-user-title" onClose={onClose}>
      <form onSubmit={onSubmit} className="space-y-3">
        <div className="flex items-center justify-between">
          <h2
            id="add-user-title"
            className="text-lg font-extrabold text-emerald-900"
          >
            Add user
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-full p-1 text-emerald-900 hover:bg-emerald-50"
          >
            <LuX />
          </button>
        </div>
        <input
          className={inputCls}
          placeholder="Full name"
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          required
          autoFocus
        />
        <input
          className={inputCls}
          type="email"
          placeholder="Email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
        <input
          className={inputCls}
          type="password"
          placeholder="Password (min 8 characters)"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          minLength={8}
          autoComplete="new-password"
        />
        <select
          className={inputCls}
          value={role}
          onChange={(e) => setRole(e.target.value as NewRole)}
          aria-label="Role"
        >
          <option value="lgu">LGU</option>
          <option value="sarai">SARAI</option>
        </select>
        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-4 py-2 text-sm font-semibold text-emerald-900 hover:bg-emerald-50"
          >
            Cancel
          </button>
          <button
            disabled={busy}
            className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
          >
            {busy ? "Please wait…" : "Add user"}
          </button>
        </div>
      </form>
    </ModalShell>
  );
};

export default AddUserModal;
