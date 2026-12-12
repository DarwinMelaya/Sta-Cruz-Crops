import { useEffect, type ReactNode } from "react";

const WIDTH = { md: "max-w-md", lg: "max-w-2xl", xl: "max-w-5xl" };

interface Props {
  titleId: string;
  onClose: () => void;
  size?: keyof typeof WIDTH;
  children: ReactNode;
}

// Blurred backdrop + centered dialog. Closes on Esc or backdrop click.
const ModalShell = ({ titleId, onClose, size = "md", children }: Props) => {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4 backdrop-blur-sm"
      onPointerDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div role="dialog" aria-modal="true" aria-labelledby={titleId} className={`max-h-[90vh] w-full overflow-y-auto rounded-2xl bg-white p-6 shadow-xl ${WIDTH[size]}`}>
        {children}
      </div>
    </div>
  );
};

export default ModalShell;
