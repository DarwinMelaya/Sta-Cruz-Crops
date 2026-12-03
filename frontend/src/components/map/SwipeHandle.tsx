import { useRef } from "react";

interface Props {
  split: number;
  onChange: (pct: number) => void;
  labelLeft: string;
  labelRight: string;
}

export default function SwipeHandle({ split, onChange, labelLeft, labelRight }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const move = (e: React.PointerEvent) => {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const r = host.current!.getBoundingClientRect();
    onChange(Math.min(100, Math.max(0, ((e.clientX - r.left) / r.width) * 100)));
  };
  return (
    <div ref={host} className="pointer-events-none absolute inset-0 z-[1000]">
      <span className="absolute left-3 top-3 rounded bg-emerald-900/90 px-2 py-1 text-xs font-medium text-white">{labelLeft}</span>
      <span className="absolute right-3 top-3 rounded bg-emerald-900/90 px-2 py-1 text-xs font-medium text-white">{labelRight}</span>
      <div className="absolute inset-y-0 w-0.5 bg-white shadow" style={{ left: `${split}%` }}>
        <div
          role="slider"
          aria-label="Comparison divider"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(split)}
          tabIndex={0}
          className="pointer-events-auto absolute top-1/2 -left-4 flex h-10 w-9 -translate-y-1/2 cursor-ew-resize touch-none items-center justify-center rounded-full border-2 border-white bg-emerald-600 text-white shadow-lg"
          onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
          onPointerMove={move}
          onKeyDown={(e) => {
            if (e.key === "ArrowLeft") onChange(Math.max(0, split - 2));
            if (e.key === "ArrowRight") onChange(Math.min(100, split + 2));
          }}
        >
          ⇆
        </div>
      </div>
    </div>
  );
}
