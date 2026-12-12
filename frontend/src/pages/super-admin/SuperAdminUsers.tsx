import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import supabase from "../../utils/supabaseClient";
import { getUser, type Role } from "../../utils/session";
import AddUserModal from "../../components/modal/super-admin/AddUserModal";

interface Row {
  id: string;
  full_name: string;
  email: string;
  role: Role;
  created_at: string;
}

const ROLE_LABEL: Record<Role, string> = { super_admin: "Super Admin", lgu: "LGU", sarai: "SARAI", user: "User" };

const SuperAdminUsers = () => {
  const token = getUser()?.token;
  const [rows, setRows] = useState<Row[]>([]);
  const [adding, setAdding] = useState(false);

  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc("list_users", { p_token: token });
    if (error) return toast.error(error.message);
    setRows(data as Row[]);
  }, [token]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-extrabold text-emerald-900">Users</h1>
        <button onClick={() => setAdding(true)} className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800">Add user</button>
      </div>

      <div className="overflow-x-auto rounded-2xl bg-white shadow">
        <table className="w-full text-left text-sm">
          <thead className="bg-emerald-50 text-emerald-900">
            <tr><th className="px-4 py-2">Name</th><th className="px-4 py-2">Email</th><th className="px-4 py-2">Role</th><th className="px-4 py-2">Created</th></tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-t border-emerald-900/10">
                <td className="px-4 py-2">{r.full_name}</td>
                <td className="px-4 py-2">{r.email}</td>
                <td className="px-4 py-2">{ROLE_LABEL[r.role]}</td>
                <td className="px-4 py-2">{new Date(r.created_at).toLocaleDateString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {adding && <AddUserModal onClose={() => setAdding(false)} onAdded={load} />}
    </div>
  );
};

export default SuperAdminUsers;
