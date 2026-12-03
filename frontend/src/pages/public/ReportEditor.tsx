import { useCallback, useEffect, useRef, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { LuArrowLeft, LuBringToFront, LuDownload, LuGripVertical, LuLayoutGrid, LuLoaderCircle, LuMaximize, LuMousePointer2, LuRotateCcw, LuSendToBack, LuTrash2, LuType, LuZoomIn, LuZoomOut } from "react-icons/lu";
import { ACCENT, SELECTED } from "../../lib/farmStyle";
import { buildReportLayout, getReportDraft, type ReportObject } from "../../lib/report";

interface Item extends ReportObject { bitmap: HTMLCanvasElement; thumb: string; off: boolean; ox: number; oy: number; ow: number; oh: number }
interface PanelItem { id: string; label: string; thumb: string; off: boolean }
type Corner = "nw" | "ne" | "sw" | "se";
const CORNERS: Corner[] = ["nw", "ne", "sw", "se"];
type Drag = { id: string; mode: "move" | "resize"; corner?: Corner; px: number; py: number; x: number; y: number; w: number; h: number };

const HANDLE_PX = 14; // on-screen handle size
const SNAP_PX = 8;    // on-screen snap distance
const field = "w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-800 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20";
const ring = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/40";
const tool = `inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 active:scale-[0.97] disabled:pointer-events-none disabled:opacity-40 ${ring}`;
const MIN_ZOOM = 0.1, MAX_ZOOM = 2;

const makeThumb = (b: HTMLCanvasElement) => {
  const c = document.createElement("canvas");
  const k = Math.min(1, 240 / b.width);
  c.width = Math.max(1, Math.round(b.width * k)); c.height = Math.max(1, Math.round(b.height * k));
  c.getContext("2d")!.drawImage(b, 0, 0, c.width, c.height);
  return c.toDataURL("image/png");
};

const cornerXY = (i: ReportObject, c: Corner): [number, number] => [c.includes("w") ? i.x : i.x + i.w, c.includes("n") ? i.y : i.y + i.h];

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
  const [panel, setPanel] = useState<PanelItem[]>([]);
  const [over, setOver] = useState(false);
  const [title, setTitle] = useState("");
  const [desc, setDesc] = useState("");
  const [busy, setBusy] = useState(true); // first build runs on mount
  const [err, setErr] = useState("");
  const [tab, setTab] = useState<"elements" | "text">("elements");
  const [zoom, setZoom] = useState<number | null>(null); // null = fit to window
  const [viewW, setViewW] = useState(0);
  const mainRef = useRef<HTMLElement>(null);
  const [auto, setAuto] = useState({ title: "", description: "" });
  const selRef = useRef<string | null>(null);
  const hoverRef = useRef<string | null>(null);
  const scaleRef = useRef(0.2);
  const guidesRef = useRef<{ x: number[]; y: number[] }>({ x: [], y: [] });
  const fit = size.w && viewW ? Math.max(MIN_ZOOM, (viewW - 48) / size.w) : 0.2;
  const scale = zoom ?? fit;
  useEffect(() => { selRef.current = selected; }, [selected]);

  const sync = useCallback(() => {
    setPanel(itemsRef.current.map((i) => ({ id: i.id, label: i.label, thumb: i.thumb, off: i.off })));
  }, []);

  const paint = useCallback((ui: boolean, target?: HTMLCanvasElement) => {
    const cv = target ?? cvRef.current;
    if (!cv) return;
    const ctx = cv.getContext("2d")!;
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, cv.width, cv.height);
    const items = itemsRef.current.filter((i) => !i.off);
    for (const it of items) ctx.drawImage(it.bitmap, it.x, it.y, it.w, it.h);
    if (!ui) return;
    const k = 1 / scaleRef.current;
    const hov = items.find((i) => i.id === hoverRef.current && i.id !== selRef.current);
    if (hov) { ctx.strokeStyle = SELECTED; ctx.lineWidth = 2 * k; ctx.strokeRect(hov.x, hov.y, hov.w, hov.h); }
    const sel = items.find((i) => i.id === selRef.current);
    if (sel) {
      ctx.strokeStyle = SELECTED; ctx.lineWidth = 2 * k; ctx.strokeRect(sel.x, sel.y, sel.w, sel.h);
      const hs = HANDLE_PX * k;
      for (const c of CORNERS) {
        const [cx, cy] = cornerXY(sel, c);
        ctx.fillStyle = "#fff"; ctx.fillRect(cx - hs / 2, cy - hs / 2, hs, hs);
        ctx.strokeRect(cx - hs / 2, cy - hs / 2, hs, hs);
      }
    }
    const g = guidesRef.current;
    ctx.strokeStyle = "#ec4899"; ctx.lineWidth = 1.5 * k;
    for (const x of g.x) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, cv.height); ctx.stroke(); }
    for (const y of g.y) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(cv.width, y); ctx.stroke(); }
  }, []);

  // Build (or rebuild, keeping each object's edited position and size).
  const build = useCallback(async (t: string, d: string) => {
    if (!draft) return;
    try {
      const lay = await buildReportLayout({ ...draft, title: t || draft.title, description: d || draft.description });
      const old = new Map(itemsRef.current.map((i) => [i.id, i]));
      const next: Item[] = lay.objects.map((o) => {
        const prev = old.get(o.id);
        const bitmap = slice(lay.canvas, o);
        return { ...o, ...(prev ? { x: prev.x, y: prev.y, w: prev.w, h: prev.h } : {}), off: prev?.off ?? false, ox: o.x, oy: o.y, ow: o.w, oh: o.h, bitmap, thumb: makeThumb(bitmap) };
      });
      // keep previous stacking order
      const order = itemsRef.current.map((i) => i.id);
      next.sort((a, b) => (order.indexOf(a.id) + 1 || 1e6) - (order.indexOf(b.id) + 1 || 1e6));
      itemsRef.current = next;
      sync();
      setSize({ w: lay.canvas.width, h: lay.canvas.height });
      setAuto((a) => ({ title: t ? a.title : lay.title, description: d ? a.description : lay.description }));
      setTitle((p) => p || lay.title);
      setDesc((p) => p || lay.description);
      requestAnimationFrame(() => paint(true));
    } catch (e) { setErr(e instanceof Error ? e.message : "Build failed"); }
    finally { setBusy(false); }
  }, [draft, paint, sync]);

  useEffect(() => { build("", ""); }, [build]);
  const apply = () => { setBusy(true); setErr(""); build(title, desc); };
  useEffect(() => { scaleRef.current = scale; paint(true); }, [selected, size, scale, paint]);

  const toPage = (cx: number, cy: number) => {
    const r = cvRef.current!.getBoundingClientRect();
    return { x: ((cx - r.left) / r.width) * size.w, y: ((cy - r.top) / r.height) * size.h };
  };
  const visible = () => itemsRef.current.filter((i) => !i.off);
  const hit = (x: number, y: number) =>
    [...visible()].reverse().find((i) => x >= i.x && x <= i.x + i.w && y >= i.y && y <= i.y + i.h);
  const cornerAt = (sel: Item | undefined, p: { x: number; y: number }) => {
    if (!sel) return undefined;
    const hs = HANDLE_PX / scaleRef.current;
    return CORNERS.find((c) => { const [cx, cy] = cornerXY(sel, c); return Math.abs(p.x - cx) <= hs && Math.abs(p.y - cy) <= hs; });
  };
  const select = (id: string | null) => { setSelected(id); selRef.current = id; };

  // Snap an item's edges and centre to the page and to other items; record guide lines.
  const snap = (it: Item, nx: number, ny: number): [number, number] => {
    const k = SNAP_PX / scaleRef.current;
    const xs = [0, size.w / 2, size.w], ys = [0, size.h / 2, size.h];
    for (const o of visible()) if (o !== it) { xs.push(o.x, o.x + o.w / 2, o.x + o.w); ys.push(o.y, o.y + o.h / 2, o.y + o.h); }
    const best = (anchors: number[], cands: number[]) => {
      let dist = k + 1, delta = 0, line: number | null = null;
      for (const a of anchors) for (const c of cands) { const d = Math.abs(c - a); if (d < dist) { dist = d; delta = c - a; line = c; } }
      return dist <= k ? { delta, line } : { delta: 0, line: null };
    };
    const bx = best([nx, nx + it.w / 2, nx + it.w], xs), by = best([ny, ny + it.h / 2, ny + it.h], ys);
    guidesRef.current = { x: bx.line === null ? [] : [bx.line], y: by.line === null ? [] : [by.line] };
    return [nx + bx.delta, ny + by.delta];
  };

  const down = (e: React.PointerEvent) => {
    const p = toPage(e.clientX, e.clientY);
    const sel = visible().find((i) => i.id === selRef.current);
    const corner = cornerAt(sel, p);
    const it = corner ? sel : hit(p.x, p.y);
    select(it?.id ?? null);
    if (!it) { paint(true); return; }
    dragRef.current = { id: it.id, mode: corner ? "resize" : "move", corner, px: p.x, py: p.y, x: it.x, y: it.y, w: it.w, h: it.h };
    cvRef.current!.setPointerCapture(e.pointerId);
    paint(true);
  };
  const move = (e: React.PointerEvent) => {
    const p = toPage(e.clientX, e.clientY), d = dragRef.current, cv = cvRef.current!;
    if (!d) {
      const sel = visible().find((i) => i.id === selRef.current);
      const c = cornerAt(sel, p), h = hit(p.x, p.y);
      cv.style.cursor = c ? (c === "nw" || c === "se" ? "nwse-resize" : "nesw-resize") : h ? "grab" : "default";
      if ((h?.id ?? null) !== hoverRef.current) { hoverRef.current = h?.id ?? null; paint(true); }
      return;
    }
    const it = itemsRef.current.find((i) => i.id === d.id)!;
    if (d.mode === "move") {
      cv.style.cursor = "grabbing";
      const [x, y] = e.altKey ? [d.x + p.x - d.px, d.y + p.y - d.py] : snap(it, d.x + p.x - d.px, d.y + p.y - d.py);
      it.x = Math.round(x); it.y = Math.round(y);
    } else {
      const left = d.corner!.includes("w"), top = d.corner!.includes("n");
      const ratio = d.w / d.h;
      it.w = Math.max(120, Math.round(d.w + (left ? -1 : 1) * (p.x - d.px)));
      it.h = Math.round(it.w / ratio);
      it.x = left ? d.x + d.w - it.w : d.x;
      it.y = top ? d.y + d.h - it.h : d.y;
    }
    paint(true);
  };
  const up = () => {
    dragRef.current = null;
    guidesRef.current = { x: [], y: [] };
    if (cvRef.current) cvRef.current.style.cursor = "grab";
    paint(true);
  };
  const leave = () => { hoverRef.current = null; paint(true); };

  // Drop an element from the Elements tab onto the page.
  const place = (id: string, at?: { x: number; y: number }) => {
    const a = itemsRef.current, i = a.findIndex((x) => x.id === id);
    if (i < 0) return;
    const it = a[i];
    if (at) {
      it.x = Math.round(Math.min(Math.max(0, at.x - it.w / 2), Math.max(0, size.w - it.w)));
      it.y = Math.round(Math.min(Math.max(0, at.y - it.h / 2), Math.max(0, size.h - it.h)));
    } else { it.x = it.ox; it.y = it.oy; it.w = it.ow; it.h = it.oh; }
    it.off = false;
    a.push(...a.splice(i, 1));
    select(id); sync(); paint(true);
  };
  const drop = (e: React.DragEvent) => {
    e.preventDefault(); setOver(false);
    place(e.dataTransfer.getData("text/plain"), toPage(e.clientX, e.clientY));
  };

  const mutate = (fn: (a: Item[], i: number) => void) => {
    const a = itemsRef.current, i = a.findIndex((x) => x.id === selRef.current);
    if (i < 0) return;
    fn(a, i); paint(true); sync();
  };
  const front = () => mutate((a, i) => a.push(...a.splice(i, 1)));
  const back = () => mutate((a, i) => a.unshift(...a.splice(i, 1)));
  const remove = () => mutate((a, i) => { a[i].off = true; select(null); });
  const resetLayout = () => { itemsRef.current.forEach((i) => { i.x = i.ox; i.y = i.oy; i.w = i.ow; i.h = i.oh; i.off = false; }); sync(); paint(true); };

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
      else if (e.key === "Escape") select(null);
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

  const setScale = (v: number) => setZoom(Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, v)));
  const selLabel = panel.find((l) => l.id === selected)?.label;
  const empty = panel.length > 0 && panel.every((l) => l.off);
  const dirty = title !== auto.title || desc !== auto.description;
  const tabBtn = (id: "elements" | "text", Icon: typeof LuType, label: string) => (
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
            {tabBtn("elements", LuLayoutGrid, "Elements")}
            {tabBtn("text", LuType, "Text")}
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-3">
            {tab === "elements" ? (
              <div>
                <p className="mb-3 text-xs text-slate-500">Drag an element onto the page. Removed elements come back here.</p>
                <ul className="grid grid-cols-2 gap-2">
                  {[...panel].reverse().map((l) => (
                    <li key={l.id}>
                      <button
                        draggable={l.off}
                        onDragStart={(e) => { e.dataTransfer.setData("text/plain", l.id); e.dataTransfer.effectAllowed = "copy"; }}
                        onClick={() => (l.off ? place(l.id) : select(l.id))}
                        aria-label={l.off ? `Add ${l.label} to page` : `Select ${l.label}`}
                        className={`group relative flex h-full w-full flex-col overflow-hidden rounded-lg border bg-white text-left transition-colors ${ring} ${selected === l.id ? "border-sky-500 ring-2 ring-sky-500/30" : "border-slate-200 hover:border-slate-400"} ${l.off ? "cursor-grab active:cursor-grabbing" : ""}`}>
                        <span className="grid h-20 place-items-center bg-[#f3f6f1] p-1.5">
                          <img src={l.thumb} alt="" draggable={false} className={`max-h-full max-w-full object-contain ${l.off ? "" : "opacity-50"}`} />
                        </span>
                        <span className="flex items-center gap-1 px-2 py-1.5 text-xs font-semibold text-slate-700">
                          {l.off && <LuGripVertical aria-hidden className="shrink-0 text-slate-400" />}
                          <span className="truncate">{l.label}</span>
                        </span>
                        <span className={`px-2 pb-1.5 text-[11px] ${l.off ? "font-semibold text-emerald-700" : "text-slate-400"}`}>{l.off ? "Drag onto page" : "On page"}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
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
                  <button className={`${tool} hover:!bg-red-50 hover:text-red-700`} onClick={remove} title="Remove from page (Del)"><LuTrash2 aria-hidden /> <span className="hidden sm:inline">Remove</span></button>
                </>
              ) : (
                <span className="flex items-center gap-2 px-3 py-1.5 text-xs text-slate-600"><LuMousePointer2 aria-hidden /> Drag items to move them. Drag a corner to resize. Hold Alt to skip snapping.</span>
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
                onPointerLeave={leave}
                onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = "copy"; setOver(true); }}
                onDragLeave={() => setOver(false)}
                onDrop={drop}
                aria-label="Report page"
                className={`block touch-none bg-white shadow-xl ring-1 ${over ? "ring-4 ring-sky-500" : "ring-black/5"}`}
                style={{ width: size.w ? size.w * scale : 0 }}
              />
              {empty && <div className="pointer-events-none absolute inset-0 grid place-items-center text-sm font-semibold text-slate-500">Page is empty. Drag elements here from the left panel.</div>}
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
