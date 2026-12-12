import ModalShell from "../ModalShell";

interface Props {
  busy: boolean;
  onConfirm: () => void;
  onClose: () => void;
}

const LogoutConfirmModal = ({ busy, onConfirm, onClose }: Props) => (
  <ModalShell titleId="logout-title" onClose={onClose}>
    <h2 id="logout-title" className="text-lg font-extrabold text-emerald-900">Log out?</h2>
    <p className="mt-1 text-sm text-emerald-900/70">You will need to log in again to access the super admin pages.</p>
    <div className="mt-4 flex justify-end gap-2">
      <button type="button" onClick={onClose} className="rounded-lg px-4 py-2 text-sm font-semibold text-emerald-900 hover:bg-emerald-50">Cancel</button>
      <button type="button" onClick={onConfirm} disabled={busy} autoFocus className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-60">
        {busy ? "Please wait…" : "Log out"}
      </button>
    </div>
  </ModalShell>
);

export default LogoutConfirmModal;
