import { useCallback, useEffect, useRef, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { LuArrowLeft, LuBringToFront, LuDownload, LuLayers, LuLoaderCircle, LuMaximize, LuMousePointer2, LuRotateCcw, LuSendToBack, LuTrash2, LuType, LuZoomIn, LuZoomOut } from "react-icons/lu";
import { ACCENT } from "../../lib/farmStyle";
import { buildReportLayout, getReportDraft, type ReportObject } from "../../lib/report";

interface Item extends ReportObject { bitmap: HTMLCanvasElement; ox: number; oy: number; ow: number; oh: number }
type Drag = { id: string; mode: "move" | "resize"; px: number; py: number; x: number; y: number; w: number; h: number };

const HANDLE = 40; // px in report space
const field = "w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-800 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20";
const ring = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/40";
const tool = `inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 active:scale-[0.97] disabled:pointer-events-none disabled:opacity-40 ${ring}`;
const MIN_ZOOM = 0.1, MAX_ZOOM = 2;

const slice = (src: HTMLCanvasElement, o: ReportObject) => {
  const c = document.createElement("canvas");
  c.width = o.w; c.height = o.h;
  c.getContext("2d")!.drawImage(src, o.x, o.y, o.w, o.h, 0, 0, o.w, o.h);
  return c;
};

const ReportEditor = () => {
  const draft = getReportDraft();
  const cvRef = useRef<HTMLCanvasElement>(null);
  const itemsRef = useRef<Item[]>([]); // array order = z order (last on top)
  const dragRef = useRef<Drag | null>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [selected, setSelected] = useState<string | null>(null);
  const [labels, setLabels] = useState<{ id: string; label: string }[]>([]);
  const [title, setTitle] = useState("");
  const [desc, setDesc] = useState("");
  const [busy, setBusy] = useState(true); // first build runs on mount
  const [err, setErr] = useState("");
  const [tab, setTab] = useState<"layers" | "text">("layers");
  const [zoom, setZoom] = useState<number | null>(null); // null = fit to window
  const [viewW, setViewW] = useState(0);
  const mainRef = useRef<HTMLElement>(null);
  const [auto, setAuto] = useState({ title: "", description: "" });
  const selRef = useRef<string | null>(null);
  useEffect(() => { selRef.current = selected; }, [selected]);

  const paint = useCallback((ui: boolean, target?: HTMLCanvasElement) => {
    const cv = target ?? cvRef.current;
    if (!cv) return;
    const ctx = cv.getContext("2d")!;
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, cv.width, cv.height);
    for (const it of itemsRef.current) ctx.drawImage(it.bitmap, it.x, it.y, it.w, it.h);
    const sel = ui && itemsRef.current.find((i) => i.id === selRef.current);
    if (sel) {
      ctx.strokeStyle = "#7c3aed"; ctx.lineWidth = 8; ctx.strokeRect(sel.x, sel.y, sel.w, sel.h);
      ctx.fillStyle = "#fff"; ctx.fillRect(sel.x + sel.w - HANDLE, sel.y + sel.h - HANDLE, HANDLE, HANDLE);
      ctx.strokeRect(sel.x + sel.w - HANDLE, sel.y + sel.h - HANDLE, HANDLE, HANDLE);
    }
  }, []);

  // Build (or rebuild, keeping each object's edited position and size).
  const build = useCallback(async (t: string, d: string) => {
    if (!draft) return;
    try {
      const lay = await buildReportLayout({ ...draft, title: t || draft.title, description: d || draft.description });
      const old = new Map(itemsRef.current.map((i) => [i.id, i]));
      const next: Item[] = lay.objects.map((o) => {
        const prev = old.get(o.id);
        return { ...o, ...(prev ? { x: prev.x, y: prev.y, w: prev.w, h: prev.h } : {}), ox: o.x, oy: o.y, ow: o.w, oh: o.h, bitmap: slice(lay.canvas, o) };
      });
      // keep previous stacking order
      const order = itemsRef.current.map((i) => i.id);
      next.sort((a, b) => (order.indexOf(a.id) + 1 || 1e6) - (order.indexOf(b.id) + 1 || 1e6));
      itemsRef.current = next;
      setLabels(next.map((i) => ({ id: i.id, label: i.label })));
      setSize({ w: lay.canvas.width, h: lay.canvas.height });
      setAuto((a) => ({ title: t ? a.title : lay.title, description: d ? a.description : lay.description }));
      setTitle((p) => p || lay.title);
      setDesc((p) => p || lay.description);
      requestAnimationFrame(() => paint(true));
    } catch (e) { setErr(e instanceof Error ? e.message : "Build failed"); }
    finally { setBusy(false); }
  }, [draft, paint]);

  useEffect(() => { build("", ""); }, [build]);
  const apply = () => { setBusy(true); setErr(""); build(title, desc); };
  useEffect(() => { paint(true); }, [selected, size, paint]);

  const point = (e: React.PointerEvent) => {
    const r = cvRef.current!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * size.w, y: ((e.clientY - r.top) / r.height) * size.h };
  };
  const hit = (x: number, y: number) =>
    [...itemsRef.current].reverse().find((i) => x >= i.x && x <= i.x + i.w && y >= i.y && y <= i.y + i.h);

  const down = (e: React.PointerEvent) => {
    const p = point(e);
    const sel = itemsRef.current.find((i) => i.id === selRef.current);
    const onHandle = sel && p.x >= sel.x + sel.w - HANDLE && p.x <= sel.x + sel.w && p.y >= sel.y + sel.h - HANDLE && p.y <= sel.y + sel.h;
    const it = onHandle ? sel : hit(p.x, p.y);
    setSelected(it?.id ?? null);
    selRef.current = it?.id ?? null;
    if (!it) { paint(true); return; }
    dragRef.current = { id: it.id, mode: onHandle ? "resize" : "move", px: p.x, py: p.y, x: it.x, y: it.y, w: it.w, h: it.h };
    cvRef.current!.setPointerCapture(e.pointerId);
    paint(true);
  };
  const move = (e: React.PointerEvent) => {
    const p = point(e), d = dragRef.current;
    if (!d) {
      const sel = itemsRef.current.find((i) => i.id === selRef.current);
      const onH = sel && p.x >= sel.x + sel.w - HANDLE && p.x <= sel.x + sel.w && p.y >= sel.y + sel.h - HANDLE && p.y <= sel.y + sel.h;
      cvRef.current!.style.cursor = onH ? "nwse-resize" : hit(p.x, p.y) ? "move" : "default";
      return;
    }
    const it = itemsRef.current.find((i) => i.id === d.id)!;
    if (d.mode === "move") { it.x = Math.round(d.x + p.x - d.px); it.y = Math.round(d.y + p.y - d.py); }
    else {
      const ratio = d.w / d.h;
      it.w = Math.max(120, Math.round(d.w + p.x - d.px));
      it.h = Math.round(it.w / ratio);
    }
    paint(true);
  };
  const up = () => { dragRef.current = null; };

  const mutate = (fn: (a: Item[], i: number) => void) => {
    const a = itemsRef.current, i = a.findIndex((x) => x.id === selRef.current);
    if (i < 0) return;
    fn(a, i); paint(true); setLabels(a.map((x) => ({ id: x.id, label: x.label })));
  };
  const front = () => mutate((a, i) => a.push(...a.splice(i, 1)));
  const back = () => mutate((a, i) => a.unshift(...a.splice(i, 1)));
  const remove = () => mutate((a, i) => { a.splice(i, 1); setSelected(null); selRef.current = null; });
  const resetLayout = () => { itemsRef.current.forEach((i) => { i.x = i.ox; i.y = i.oy; i.w = i.ow; i.h = i.oh; }); paint(true); };

  useEffect(() => {
    const el = mainRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setViewW(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === "Delete" || e.key === "Backspace") remove();
      else if (e.key === "Escape") setSelected(null);
      else if (e.key.startsWith("Arrow") && selRef.current) {
        e.preventDefault();
        const step = e.shiftKey ? 50 : 10;
        mutate((a, i) => {
          if (e.key === "ArrowLeft") a[i].x -= step;
          if (e.key === "ArrowRight") a[i].x += step;
          if (e.key === "ArrowUp") a[i].y -= step;
          if (e.key === "ArrowDown") a[i].y += step;
        });
      }
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  });

  const exportPng = async () => {
    const out = document.createElement("canvas");
    out.width = size.w; out.height = size.h;
    paint(false, out);
    const blob = await new Promise<Blob | null>((r) => out.toBlob(r, "image/png"));
    if (!blob) { setErr("PNG export failed"); return; }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = "ndvi-report-edited.png"; a.click();
    URL.revokeObjectURL(a.href);
  };

  if (!draft) return <Navigate to="/dashboard" replace />;

  const fit = size.w && viewW ? Math.max(MIN_ZOOM, (viewW - 48) / size.w) : 0.2;
  const scale = zoom ?? fit;
  const setScale = (v: number) => setZoom(Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, v)));
  const selLabel = labels.find((l) => l.id === selected)?.label;
  const dirty = title !== auto.title || desc !== auto.description;
  const tabBtn = (id: "layers" | "text", Icon: typeof LuType, label: string) => (
    <button role="tab" aria-selected={tab === id} onClick={() => setTab(id)}
      className={`flex flex-1 items-center justify-center gap-1.5 border-b-2 px-3 py-2.5 text-sm font-semibold transition-colors ${ring} ${tab === id ? "border-emerald-600 text-emerald-800" : "border-transparent text-slate-500 hover:text-slate-800"}`}>
      <Icon aria-hidden /> {label}
    </button>
  );

  return (
    <div className="flex h-dvh flex-col bg-[#f3f6f1] text-slate-800">
      <header className="flex items-center gap-2 border-b-4 bg-white px-3 py-2 shadow-sm sm:px-4" style={{ borderColor: ACCENT }}>
        <Link to="/dashboard" className={`inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-sm font-semibold text-slate-600 hover:bg-slate-100 ${ring}`}>
          <LuArrowLeft aria-hidden /> <span className="hidden sm:inline">Back to map</span>
        </Link>
        <h1 className="min-w-0 flex-1 truncate text-base font-extrabold sm:text-lg" style={{ color: ACCENT }}>Report editor</h1>
        <button className={tool} onClick={resetLayout} title="Put every item back where it started"><LuRotateCcw aria-hidden /> <span className="hidden sm:inline">Reset layout</span></button>
        <button disabled={busy || !size.w} onClick={exportPng}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-bold text-white transition-opacity hover:opacity-90 active:scale-[0.97] disabled:opacity-50 ${ring}`} style={{ background: ACCENT }}>
          <LuDownload aria-hidden /> Download PNG
        </button>
      </header>
      {err && <div role="alert" className="border-b border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700">{err}</div>}

      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        <aside className="order-2 flex max-h-[42dvh] w-full shrink-0 flex-col border-t border-slate-200 bg-white md:order-1 md:max-h-none md:w-80 md:border-r md:border-t-0">
          <div role="tablist" className="flex border-b border-slate-200">
            {tabBtn("layers", LuLayers, "Layers")}
            {tabBtn("text", LuType, "Text")}
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-3">
            {tab === "layers" ? (
              <ul className="space-y-1.5">
                {[...labels].reverse().map((l) => (
                  <li key={l.id}>
                    <button onClick={() => setSelected(l.id)} aria-pressed={selected === l.id}
                      className={`w-full rounded-lg border px-3 py-2 text-left text-sm transition-colors ${ring} ${selected === l.id ? "border-emerald-600 bg-emerald-50 font-semibold text-emerald-900" : "border-slate-200 text-slate-700 hover:bg-slate-50"}`}>
                      {l.label}
                    </button>
                  </li>
                ))}
                <li className="px-1 pt-2 text-xs text-slate-500">Top of the list sits in front. Select a layer to move, resize or delete it.</li>
              </ul>
            ) : (
              <div className="space-y-3">
                <label className="block text-sm font-semibold text-slate-700">Title
                  <input className={`${field} mt-1 font-normal`} value={title} onChange={(e) => setTitle(e.target.value)} />
                </label>
                <label className="block text-sm font-semibold text-slate-700">Description
                  <textarea className={`${field} mt-1 h-48 font-normal leading-relaxed`} value={desc} onChange={(e) => setDesc(e.target.value)} />
                </label>
                <div className="flex gap-2">
                  <button disabled={busy || !dirty} onClick={apply}
                    className={`flex-1 rounded-lg px-3 py-2 text-sm font-bold text-white transition-opacity hover:opacity-90 active:scale-[0.97] disabled:opacity-40 ${ring}`} style={{ background: ACCENT }}>
                    Apply changes
                  </button>
                  <button disabled={busy || !dirty} onClick={() => { setTitle(auto.title); setDesc(auto.description); }}
                    className={`rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 ${ring}`}>
                    Undo edits
                  </button>
                </div>
                <p className="text-xs text-slate-500">Edits redraw the header and description. Items you moved keep their place.</p>
              </div>
            )}
          </div>
        </aside>

        <main ref={mainRef} className="relative order-1 min-h-0 flex-1 overflow-auto bg-[#e4e9e1] md:order-2" onPointerDown={(e) => { if (e.target === e.currentTarget) setSelected(null); }}>
          <div className="pointer-events-none sticky top-3 z-10 flex justify-center px-3">
            <div className="pointer-events-auto flex items-center gap-1 rounded-xl border border-slate-200 bg-white p-1 shadow-md">
              {selected ? (
                <>
                  <span className="max-w-40 truncate px-2 text-xs font-bold text-slate-800">{selLabel}</span>
                  <span className="mx-0.5 h-5 w-px bg-slate-200" />
                  <button className={tool} onClick={front} title="Bring to front"><LuBringToFront aria-hidden /> <span className="hidden sm:inline">Front</span></button>
                  <button className={tool} onClick={back} title="Send to back"><LuSendToBack aria-hidden /> <span className="hidden sm:inline">Back</span></button>
                  <button className={`${tool} hover:!bg-red-50 hover:text-red-700`} onClick={remove} title="Delete (Del)"><LuTrash2 aria-hidden /> <span className="hidden sm:inline">Delete</span></button>
                </>
              ) : (
                <span className="flex items-center gap-2 px-3 py-1.5 text-xs text-slate-600"><LuMousePointer2 aria-hidden /> Click any item on the page to edit it</span>
              )}
            </div>
          </div>

          <div className="grid min-h-[calc(100%-3.5rem)] place-items-center p-6">
            {!size.w && <p className="flex items-center gap-2 text-sm text-slate-600" role="status"><LuLoaderCircle className="animate-spin" aria-hidden /> Building your report…</p>}
            <div className="relative" style={{ width: size.w ? size.w * scale : 0 }}>
              <canvas
                ref={cvRef}
                width={size.w || 1}
                height={size.h || 1}
                onPointerDown={down}
                onPointerMove={move}
                onPointerUp={up}
                aria-label="Report page"
                className="block touch-none bg-white shadow-xl ring-1 ring-black/5"
                style={{ width: size.w ? size.w * scale : 0 }}
              />
              {busy && size.w > 0 && <div className="absolute inset-0 grid place-items-center bg-white/60 text-sm font-semibold text-slate-700" role="status"><span className="flex items-center gap-2"><LuLoaderCircle className="animate-spin" aria-hidden /> Updating…</span></div>}
            </div>
          </div>

          <div className="pointer-events-none sticky bottom-3 z-10 flex justify-end px-3">
            <div className="pointer-events-auto flex items-center gap-0.5 rounded-xl border border-slate-200 bg-white p-1 shadow-md">
              <button className={tool} onClick={() => setScale(scale - 0.1)} aria-label="Zoom out" title="Zoom out"><LuZoomOut aria-hidden /></button>
              <span className="w-12 text-center text-xs font-semibold tabular-nums text-slate-700">{Math.round(scale * 100)}%</span>
              <button className={tool} onClick={() => setScale(scale + 0.1)} aria-label="Zoom in" title="Zoom in"><LuZoomIn aria-hidden /></button>
              <button className={tool} onClick={() => setZoom(null)} aria-label="Fit to window" title="Fit to window"><LuMaximize aria-hidden /> <span className="hidden sm:inline">Fit</span></button>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
};

export default ReportEditor;
