import { useCallback, useEffect, useRef, useState } from "react";
import { Navigate } from "react-router-dom";
import SiteNav from "../../components/layout/SiteNav";
import { LuBringToFront, LuCircle, LuCopy, LuDownload, LuGripVertical, LuAlignCenter, LuAlignLeft, LuAlignRight, LuImagePlus, LuLayoutGrid, LuPlus, LuLoaderCircle, LuMaximize, LuMinus, LuMousePointer2, LuPencil, LuRectangleHorizontal, LuRedo2, LuRotateCcw, LuSendToBack, LuSquare, LuTrash2, LuTriangle, LuUndo2, LuX, LuZoomIn, LuZoomOut } from "react-icons/lu";
import { ACCENT, ACCENT_TEXT, SELECTED } from "../../lib/farmStyle";
import { buildReportLayout, getReportDraft, type ReportField, type ReportObject } from "../../lib/report";

type ShapeKind = "rect" | "round" | "ellipse" | "triangle" | "line" | "image" | "text";
type Align = "left" | "center" | "right";
// For kind "text", `fill` is the text colour.
interface Shape { kind: ShapeKind; fill: string; src?: string; img?: HTMLImageElement; text?: string; font?: string; size?: number; bold?: boolean; italic?: boolean; align?: Align }
// A report piece has a bitmap; a user-added shape or image has `shape` instead.
interface Item extends ReportObject { bitmap: HTMLCanvasElement | null; thumb: string; off: boolean; ox: number; oy: number; ow: number; oh: number; shape?: Shape }
interface PanelItem { id: string; label: string; thumb: string; off: boolean; custom: boolean; shape?: Shape }
interface Snap { layout: { id: string; label: string; x: number; y: number; w: number; h: number; off: boolean; shape?: Shape }[]; texts: Record<string, string> }
type Corner = "nw" | "ne" | "sw" | "se";
type Drag = { id: string; mode: "move" | "resize"; corner?: Corner; before: Snap; px: number; py: number; x: number; y: number; w: number; h: number };
const CORNERS: Corner[] = ["nw", "ne", "sw", "se"];

const HANDLE_PX = 14; // on-screen handle size
const SNAP_PX = 8;    // on-screen snap distance
const HISTORY_MAX = 100;
const field = "w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-800 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20";
const ring = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/40";
const tool = `inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 active:scale-[0.97] disabled:pointer-events-none disabled:opacity-40 ${ring}`;
const glass = `inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-sm font-semibold text-white transition-colors hover:bg-white/15 active:scale-[0.97] disabled:pointer-events-none disabled:opacity-40 ${ring}`;
const MIN_ZOOM = 0.1, MAX_ZOOM = 2;
const SHAPES: { kind: Exclude<ShapeKind, "image" | "text">; label: string; w: number; h: number; Icon: typeof LuSquare }[] = [
  { kind: "rect", label: "Rectangle", w: 500, h: 350, Icon: LuSquare },
  { kind: "round", label: "Rounded", w: 500, h: 350, Icon: LuRectangleHorizontal },
  { kind: "ellipse", label: "Circle", w: 400, h: 400, Icon: LuCircle },
  { kind: "triangle", label: "Triangle", w: 450, h: 400, Icon: LuTriangle },
  { kind: "line", label: "Line", w: 900, h: 14, Icon: LuMinus },
];
const SWATCHES = ["#146130", "#2ea44f", "#d4a72c", "#0091E4", "#f97316", "#ef4444", "#0f172a", "#ffffff"];
const MAX_IMAGE_MB = 20;
const TEXT_KEY = "__text";
const FONTS = ["Segoe UI", "Arial", "Verdana", "Trebuchet MS", "Georgia", "Times New Roman", "Courier New", "Impact"];
const TEXT_PRESETS = [
  { id: "heading", label: "Heading", size: 150, bold: true },
  { id: "subheading", label: "Subheading", size: 96, bold: true },
  { id: "body", label: "Body text", size: 60, bold: false },
];
const LINE = 1.25; // text line height, in font sizes
const measure = document.createElement("canvas").getContext("2d")!;

const fontCss = (s: Shape) => `${s.italic ? "italic " : ""}${s.bold ? 700 : 400} ${s.size}px "${s.font}", Arial, sans-serif`;
const textLines = (ctx: CanvasRenderingContext2D, it: Pick<Item, "w" | "shape">) => {
  ctx.font = fontCss(it.shape!);
  const out: string[] = [];
  for (const para of (it.shape!.text ?? "").split("\n")) {
    let line = "";
    for (const word of para.split(" ")) {
      const t = line ? `${line} ${word}` : word;
      if (line && ctx.measureText(t).width > it.w) { out.push(line); line = word; } else line = t;
    }
    out.push(line);
  }
  return out;
};
// A text box has a fixed width; its height follows the wrapped text.
const textHeight = (it: Pick<Item, "w" | "shape">) => Math.round(textLines(measure, it).length * it.shape!.size! * LINE);

const drawShape = (ctx: CanvasRenderingContext2D, it: Item) => {
  const s = it.shape!, { x, y, w, h } = it;
  if (s.kind === "image") { if (s.img) ctx.drawImage(s.img, x, y, w, h); return; }
  if (s.kind === "text") {
    ctx.fillStyle = s.fill; ctx.textBaseline = "top"; ctx.textAlign = s.align ?? "left";
    const tx = s.align === "center" ? x + w / 2 : s.align === "right" ? x + w : x;
    textLines(ctx, it).forEach((l, i) => ctx.fillText(l, tx, y + i * s.size! * LINE + ((LINE - 1) * s.size!) / 2));
    return;
  }
  ctx.fillStyle = s.fill;
  ctx.beginPath();
  if (s.kind === "rect") ctx.rect(x, y, w, h);
  else if (s.kind === "round") ctx.roundRect(x, y, w, h, Math.min(w, h) * 0.15);
  else if (s.kind === "line") ctx.roundRect(x, y, w, h, h / 2);
  else if (s.kind === "ellipse") ctx.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
  else { ctx.moveTo(x + w / 2, y); ctx.lineTo(x + w, y + h); ctx.lineTo(x, y + h); ctx.closePath(); }
  ctx.fill();
};

const cornerXY = (i: ReportObject, c: Corner): [number, number] => [c.includes("w") ? i.x : i.x + i.w, c.includes("n") ? i.y : i.y + i.h];

const makeThumb = (b: HTMLCanvasElement) => {
  const c = document.createElement("canvas");
  const k = Math.min(1, 240 / b.width);
  c.width = Math.max(1, Math.round(b.width * k)); c.height = Math.max(1, Math.round(b.height * k));
  c.getContext("2d")!.drawImage(b, 0, 0, c.width, c.height);
  return c.toDataURL("image/png");
};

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
  const [fields, setFields] = useState<ReportField[]>([]);
  const [editing, setEditing] = useState<string | null>(null);
  const [form, setForm] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(true); // first build runs on mount
  const [err, setErr] = useState("");
  const [zoom, setZoom] = useState<number | null>(null); // null = fit to window
  const [viewW, setViewW] = useState(0);
  const [hist, setHist] = useState({ undo: 0, redo: 0 });
  const mainRef = useRef<HTMLElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const seqRef = useRef(0);
  const pendingFill = useRef<Snap | null>(null);
  const selRef = useRef<string | null>(null);
  const hoverRef = useRef<string | null>(null);
  const scaleRef = useRef(0.2);
  const guidesRef = useRef<{ x: number[]; y: number[] }>({ x: [], y: [] });
  const textsRef = useRef<Record<string, string>>({});
  const histRef = useRef<{ past: Snap[]; future: Snap[] }>({ past: [], future: [] });
  const fit = size.w && viewW ? Math.max(MIN_ZOOM, (viewW - 48) / size.w) : 0.2;
  const scale = zoom ?? fit;
  useEffect(() => { selRef.current = selected; }, [selected]);

  const sync = useCallback(() => {
    setPanel(itemsRef.current.map((i) => ({ id: i.id, label: i.label, thumb: i.thumb, off: i.off, custom: !!i.shape, shape: i.shape && { ...i.shape } })));
  }, []);

  const paint = useCallback((ui: boolean, target?: HTMLCanvasElement) => {
    const cv = target ?? cvRef.current;
    if (!cv) return;
    const ctx = cv.getContext("2d")!;
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, cv.width, cv.height);
    const items = itemsRef.current.filter((i) => !i.off);
    for (const it of items) { if (it.shape) drawShape(ctx, it); else ctx.drawImage(it.bitmap!, it.x, it.y, it.w, it.h); }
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

  // Build (or rebuild with the current text overrides), keeping each object's edited position, size and visibility.
  const build = useCallback(async () => {
    if (!draft) return;
    try {
      const lay = await buildReportLayout({ ...draft, texts: textsRef.current });
      const old = new Map(itemsRef.current.map((i) => [i.id, i]));
      const next: Item[] = lay.objects.map((o) => {
        const prev = old.get(o.id);
        const bitmap = slice(lay.canvas, o);
        return { ...o, ...(prev ? { x: prev.x, y: prev.y, w: prev.w, h: prev.h } : {}), off: prev?.off ?? false, ox: o.x, oy: o.y, ow: o.w, oh: o.h, bitmap, thumb: makeThumb(bitmap) };
      });
      next.push(...itemsRef.current.filter((i) => i.shape)); // user shapes and images survive a rebuild
      // keep previous stacking order
      const order = itemsRef.current.map((i) => i.id);
      next.sort((a, b) => (order.indexOf(a.id) + 1 || 1e6) - (order.indexOf(b.id) + 1 || 1e6));
      itemsRef.current = next;
      sync();
      setSize({ w: lay.canvas.width, h: lay.canvas.height });
      setFields(lay.fields);
      requestAnimationFrame(() => paint(true));
    } catch (e) { setErr(e instanceof Error ? e.message : "Build failed"); }
    finally { setBusy(false); }
  }, [draft, paint, sync]);

  useEffect(() => { build(); }, [build]);
  useEffect(() => { scaleRef.current = scale; paint(true); }, [selected, size, scale, paint]);

  // ---- history (undo / redo) ----
  const snapshot = (): Snap => ({
    layout: itemsRef.current.map((i) => ({ id: i.id, label: i.label, x: i.x, y: i.y, w: i.w, h: i.h, off: i.off, shape: i.shape && { ...i.shape } })),
    texts: { ...textsRef.current },
  });
  const flags = () => setHist({ undo: histRef.current.past.length, redo: histRef.current.future.length });
  const record = (snap: Snap = snapshot()) => {
    const h = histRef.current;
    h.past.push(snap);
    if (h.past.length > HISTORY_MAX) h.past.shift();
    h.future = [];
    flags();
  };
  const commitFill = () => { if (pendingFill.current) { record(pendingFill.current); pendingFill.current = null; } };
  const select = (id: string | null) => { setSelected(id); selRef.current = id; };
  const restore = async (snap: Snap) => {
    if (JSON.stringify(snap.texts) !== JSON.stringify(textsRef.current)) {
      textsRef.current = snap.texts;
      setBusy(true);
      await build();
    }
    const byId = new Map(itemsRef.current.map((i) => [i.id, i]));
    const ordered: Item[] = [];
    for (const l of snap.layout) {
      let it = byId.get(l.id);
      if (!it && l.shape) it = { id: l.id, label: l.label, x: l.x, y: l.y, w: l.w, h: l.h, off: false, ox: l.x, oy: l.y, ow: l.w, oh: l.h, bitmap: null, thumb: "" };
      if (!it) continue;
      Object.assign(it, { x: l.x, y: l.y, w: l.w, h: l.h, off: l.off, shape: l.shape && { ...l.shape } });
      ordered.push(it); byId.delete(l.id);
    }
    itemsRef.current = [...ordered, ...[...byId.values()].filter((i) => !i.shape)]; // shapes missing from the snapshot did not exist yet
    if (selRef.current && !itemsRef.current.some((i) => i.id === selRef.current && !i.off)) select(null);
    sync(); paint(true);
  };
  const undo = () => {
    commitFill();
    const h = histRef.current, prev = h.past.pop();
    if (!prev) return;
    h.future.push(snapshot()); flags(); restore(prev);
  };
  const redo = () => {
    commitFill();
    const h = histRef.current, next = h.future.pop();
    if (!next) return;
    h.past.push(snapshot()); flags(); restore(next);
  };

  // ---- pointer interaction ----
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
    dragRef.current = { id: it.id, mode: corner ? "resize" : "move", corner, before: snapshot(), px: p.x, py: p.y, x: it.x, y: it.y, w: it.w, h: it.h };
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
      // report pieces and images keep their aspect ratio; shapes resize freely (Shift locks the ratio)
      if (it.shape?.kind === "text") {
        it.w = Math.max(80, Math.round(d.w + (left ? -1 : 1) * (p.x - d.px)));
        it.h = textHeight(it);
        it.x = left ? d.x + d.w - it.w : d.x;
        paint(true);
        return;
      }
      const lock = !it.shape || it.shape.kind === "image" || e.shiftKey;
      const minW = it.shape ? 24 : 120, minH = it.shape?.kind === "line" ? 4 : 24;
      it.w = Math.max(minW, Math.round(d.w + (left ? -1 : 1) * (p.x - d.px)));
      it.h = lock ? Math.round(it.w / (d.w / d.h)) : Math.max(minH, Math.round(d.h + (top ? -1 : 1) * (p.y - d.py)));
      it.x = left ? d.x + d.w - it.w : d.x;
      it.y = top ? d.y + d.h - it.h : d.y;
    }
    paint(true);
  };
  const up = () => {
    const d = dragRef.current;
    dragRef.current = null;
    guidesRef.current = { x: [], y: [] };
    if (cvRef.current) cvRef.current.style.cursor = "grab";
    if (d && JSON.stringify(d.before.layout) !== JSON.stringify(snapshot().layout)) record(d.before);
    paint(true);
  };
  const leave = () => { hoverRef.current = null; paint(true); };

  // Drop an element from the Elements panel onto the page.
  const place = (id: string, at?: { x: number; y: number }) => {
    const a = itemsRef.current, i = a.findIndex((x) => x.id === id);
    if (i < 0) return;
    record();
    const it = a[i];
    if (at) {
      it.x = Math.round(Math.min(Math.max(0, at.x - it.w / 2), Math.max(0, size.w - it.w)));
      it.y = Math.round(Math.min(Math.max(0, at.y - it.h / 2), Math.max(0, size.h - it.h)));
    } else { it.x = it.ox; it.y = it.oy; it.w = it.ow; it.h = it.oh; }
    it.off = false;
    a.push(...a.splice(i, 1));
    select(id); sync(); paint(true);
  };
  // Add a user shape or image to the page (centred on `at`, or the page centre).
  const addItem = (shape: Shape, w: number, h: number, label: string, at?: { x: number; y: number }) => {
    record();
    const cx = at?.x ?? size.w / 2, cy = at?.y ?? size.h / 2;
    const x = Math.round(Math.min(Math.max(0, cx - w / 2), Math.max(0, size.w - w)));
    const y = Math.round(Math.min(Math.max(0, cy - h / 2), Math.max(0, size.h - h)));
    const id = `c${++seqRef.current}`;
    itemsRef.current.push({ id, label, x, y, w, h, off: false, ox: x, oy: y, ow: w, oh: h, bitmap: null, thumb: "", shape });
    select(id); sync(); paint(true);
  };
  const addShape = (kind: Exclude<ShapeKind, "image" | "text">, at?: { x: number; y: number }) => {
    const d = SHAPES.find((x) => x.kind === kind);
    if (d) addItem({ kind, fill: "#146130" }, d.w, d.h, d.label, at);
  };
  const addText = (id: string, at?: { x: number; y: number }) => {
    const t = TEXT_PRESETS.find((x) => x.id === id);
    if (!t) return;
    const shape: Shape = { kind: "text", fill: "#0f172a", text: "Double-click to edit", font: "Segoe UI", size: t.size, bold: t.bold, italic: false, align: "left" };
    addItem(shape, 1100, textHeight({ w: 1100, shape }), "Text", at);
  };
  const addImage = async (file: File, at?: { x: number; y: number }) => {
    if (!file.type.startsWith("image/")) { setErr(`${file.name} is not an image`); return; }
    if (file.size > MAX_IMAGE_MB * 1024 * 1024) { setErr(`${file.name} is larger than ${MAX_IMAGE_MB} MB`); return; }
    const src = URL.createObjectURL(file), img = new Image();
    img.src = src;
    try { await img.decode(); } catch { URL.revokeObjectURL(src); setErr(`Could not read ${file.name}`); return; }
    if (!img.naturalWidth) { URL.revokeObjectURL(src); setErr(`Could not read ${file.name}`); return; }
    setErr("");
    const k = Math.min(1, 1400 / img.naturalWidth, 1400 / img.naturalHeight);
    addItem({ kind: "image", fill: "#fff", src, img }, Math.round(img.naturalWidth * k), Math.round(img.naturalHeight * k), file.name.slice(0, 24), at);
  };
  const drop = (e: React.DragEvent) => {
    e.preventDefault(); setOver(false);
    const at = toPage(e.clientX, e.clientY);
    const files = [...e.dataTransfer.files].filter((f) => f.type.startsWith("image/"));
    if (files.length) { files.forEach((f) => addImage(f, at)); return; }
    const kind = e.dataTransfer.getData("application/x-shape");
    if (kind.startsWith("text:")) { addText(kind.slice(5), at); return; }
    if (kind) { addShape(kind as Exclude<ShapeKind, "image" | "text">, at); return; }
    place(e.dataTransfer.getData("text/plain"), at);
  };

  const mutate = (fn: (a: Item[], i: number) => void) => {
    const a = itemsRef.current, i = a.findIndex((x) => x.id === selRef.current);
    if (i < 0) return;
    record();
    fn(a, i); paint(true); sync();
  };
  const front = () => mutate((a, i) => a.push(...a.splice(i, 1)));
  const back = () => mutate((a, i) => a.unshift(...a.splice(i, 1)));
  const remove = () => mutate((a, i) => { if (a[i].shape) a.splice(i, 1); else a[i].off = true; select(null); });
  const duplicate = () => {
    const src = itemsRef.current.find((i) => i.id === selRef.current && i.shape);
    if (!src) return;
    record();
    const id = `c${++seqRef.current}`;
    itemsRef.current.push({ ...src, id, x: src.x + 60, y: src.y + 60, ox: src.x + 60, oy: src.y + 60, shape: { ...src.shape! } });
    select(id); sync(); paint(true);
  };
  // Change a shape's or text's style. Continuous controls pass commit=false and commit on blur.
  const patchShape = (patch: Partial<Shape>, commit = true) => {
    const it = itemsRef.current.find((i) => i.id === selRef.current);
    if (!it?.shape) return;
    pendingFill.current ??= snapshot();
    Object.assign(it.shape, patch);
    if (it.shape.kind === "text") it.h = textHeight(it);
    paint(true); sync();
    if (commit) commitFill();
  };

  const resetLayout = () => {
    record();
    itemsRef.current.forEach((i) => { if (i.shape) return; i.x = i.ox; i.y = i.oy; i.w = i.ow; i.h = i.oh; i.off = false; });
    sync(); paint(true);
  };

  // ---- text editing (double-click) ----
  const openEdit = (id: string) => {
    const box = itemsRef.current.find((i) => i.id === id);
    if (box?.shape?.kind === "text") { select(id); setForm({ [TEXT_KEY]: box.shape.text ?? "" }); setEditing(id); return; }
    const fs = fields.filter((f) => f.object === id);
    if (!fs.length) return;
    select(id);
    setForm(Object.fromEntries(fs.map((f) => [f.key, f.value])));
    setEditing(id);
  };
  const saveEdit = () => {
    if (!editing) return;
    const box = itemsRef.current.find((i) => i.id === editing);
    if (box?.shape?.kind === "text") {
      setEditing(null);
      if ((form[TEXT_KEY] ?? "") === (box.shape.text ?? "")) return;
      patchShape({ text: form[TEXT_KEY] ?? "" });
      return;
    }
    const next = { ...textsRef.current };
    for (const f of fields.filter((x) => x.object === editing)) {
      const v = form[f.key] ?? f.value;
      if (v === f.def) delete next[f.key]; else next[f.key] = v;
    }
    setEditing(null);
    if (JSON.stringify(next) === JSON.stringify(textsRef.current)) return;
    record();
    textsRef.current = next;
    setBusy(true); setErr("");
    build();
  };

  useEffect(() => {
    const el = mainRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setViewW(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (editing || e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) return;
      const mod = e.ctrlKey || e.metaKey, key = e.key.toLowerCase();
      if (mod && key === "z") { e.preventDefault(); if (e.shiftKey) redo(); else undo(); return; }
      if (mod && key === "y") { e.preventDefault(); redo(); return; }
      if (mod && key === "d") { e.preventDefault(); duplicate(); return; }
      if (e.key === "Delete" || e.key === "Backspace") remove();
      else if (e.key === "Enter" && selRef.current) openEdit(selRef.current);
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

  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      if (editing || e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) return;
      const files = [...(e.clipboardData?.files ?? [])].filter((f) => f.type.startsWith("image/"));
      if (!files.length) return;
      e.preventDefault();
      files.forEach((f) => addImage(f));
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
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
  const selItem = panel.find((l) => l.id === selected);
  const selLabel = selItem?.label;
  const empty = panel.length > 0 && panel.every((l) => l.off);
  const editingText = !!editing && panel.find((l) => l.id === editing)?.shape?.kind === "text";
  const editFields: ReportField[] = !editing ? []
    : editingText ? [{ key: TEXT_KEY, object: editing, label: "Text", value: "", def: "", multiline: true }]
    : fields.filter((f) => f.object === editing);
  const editLabel = panel.find((l) => l.id === editing)?.label;

  return (
    <div className="flex h-dvh flex-col bg-[#f3f6f1] text-slate-800">
      <header className="relative z-30 bg-[#f3f6f1] px-3 py-3">
        <SiteNav
          links={[{ label: "Home", to: "/" }, { label: "Farm map", to: "/dashboard" }]}
          right={
            <div className="flex shrink-0 items-center gap-0.5">
              <button className={glass} onClick={undo} disabled={!hist.undo} aria-label="Undo" title="Undo (Ctrl+Z)"><LuUndo2 aria-hidden /></button>
              <button className={glass} onClick={redo} disabled={!hist.redo} aria-label="Redo" title="Redo (Ctrl+Shift+Z)"><LuRedo2 aria-hidden /></button>
              <button className={glass} onClick={resetLayout} aria-label="Reset layout" title="Put every item back where it started"><LuRotateCcw aria-hidden /> <span className="hidden lg:inline">Reset</span></button>
              <button disabled={busy || !size.w} onClick={exportPng}
                className={`inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-semibold text-emerald-900 transition-colors hover:bg-emerald-50 active:scale-[0.97] disabled:opacity-50 ${ring}`}>
                <LuDownload aria-hidden /> <span className="hidden sm:inline">Download PNG</span>
              </button>
            </div>
          }
        />
      </header>
      {err && <div role="alert" className="border-b border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700">{err}</div>}

      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        <aside className="order-2 flex max-h-[42dvh] w-full shrink-0 flex-col border-t border-slate-200 bg-white md:order-1 md:max-h-none md:w-80 md:border-r md:border-t-0">
          <div className="min-h-0 flex-1 overflow-y-auto">
            <section className="border-b border-slate-200 p-3">
              <h2 className="mb-2 text-sm font-semibold text-emerald-800">Add to page</h2>
              <div className="grid grid-cols-5 gap-1.5">
                {SHAPES.map(({ kind, label, Icon }) => (
                  <button key={kind} draggable title={`${label} (click or drag onto the page)`} aria-label={`Add ${label}`}
                    onDragStart={(e) => { e.dataTransfer.setData("application/x-shape", kind); e.dataTransfer.effectAllowed = "copy"; }}
                    onClick={() => addShape(kind)}
                    className={`grid h-11 cursor-grab place-items-center rounded-lg border border-slate-200 text-lg text-slate-700 transition-colors hover:border-emerald-600 hover:bg-emerald-50 active:scale-[0.97] ${ring}`}>
                    <Icon aria-hidden />
                  </button>
                ))}
              </div>
              <button onClick={() => fileRef.current?.click()} className={`mt-2 flex w-full items-center justify-center gap-2 rounded-lg border border-dashed border-slate-300 px-3 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:border-emerald-600 hover:bg-emerald-50 ${ring}`}>
                <LuImagePlus aria-hidden /> Upload image
              </button>
              <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => { [...(e.target.files ?? [])].forEach((f) => addImage(f)); e.target.value = ""; }} />
              <p className="mt-2 text-xs text-slate-500">You can also drop or paste an image onto the page.</p>
              <h3 className="mb-1.5 mt-4 text-xs font-bold uppercase tracking-widest text-slate-500">Text</h3>
              <div className="space-y-1.5">
                {TEXT_PRESETS.map((t) => (
                  <button key={t.id} draggable title="Click or drag onto the page" onClick={() => addText(t.id)}
                    onDragStart={(e) => { e.dataTransfer.setData("application/x-shape", `text:${t.id}`); e.dataTransfer.effectAllowed = "copy"; }}
                    className={`block w-full cursor-grab rounded-lg border border-slate-200 px-3 py-2 text-left text-slate-800 transition-colors hover:border-emerald-600 hover:bg-emerald-50 ${ring}`}
                    style={{ fontSize: t.id === "heading" ? 22 : t.id === "subheading" ? 17 : 14, fontWeight: t.bold ? 700 : 400 }}>
                    {t.label}
                  </button>
                ))}
              </div>
            </section>
            <section className="p-3">
            <h2 className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-emerald-800"><LuLayoutGrid aria-hidden /> Report elements</h2>
            <p className="mb-3 text-xs text-slate-500">Drag an element onto the page. Removed elements come back here. Double-click an element to edit its text.</p>
            <ul className="grid grid-cols-2 gap-2">
              {[...panel].reverse().filter((l) => !l.custom).map((l) => (
                <li key={l.id}>
                  <button
                    draggable={l.off}
                    onDragStart={(e) => { e.dataTransfer.setData("text/plain", l.id); e.dataTransfer.effectAllowed = "copy"; }}
                    onClick={() => (l.off ? place(l.id) : select(l.id))}
                    onDoubleClick={() => { if (!l.off) openEdit(l.id); }}
                    aria-label={l.off ? `Add ${l.label} to page` : `Select ${l.label}`}
                    className={`group relative flex h-full w-full flex-col overflow-hidden rounded-lg border bg-white text-left transition-colors ${ring} ${selected === l.id ? "border-sky-500 ring-2 ring-sky-500/30" : "border-slate-200 hover:border-slate-400"} ${l.off ? "cursor-grab active:cursor-grabbing" : ""}`}>
                    <span className="grid h-20 place-items-center bg-[#f3f6f1] p-1.5">
                      <img src={l.thumb} alt="" draggable={false} className={`max-h-full max-w-full object-contain ${l.off ? "" : "opacity-50"}`} />
                    </span>
                    <span className="flex items-center gap-1 px-2 py-1.5 text-xs font-semibold text-slate-700">
                      {l.off && <LuGripVertical aria-hidden className="shrink-0 text-slate-500" />}
                      <span className="truncate">{l.label}</span>
                    </span>
                    <span className={`px-2 pb-1.5 text-xs ${l.off ? "font-semibold text-emerald-700" : "text-slate-500"}`}>{l.off ? "Drag onto page" : "On page"}</span>
                  </button>
                </li>
              ))}
            </ul>
            </section>
          </div>
        </aside>

        <main ref={mainRef} className="relative order-1 mx-3 mb-3 min-h-0 flex-1 overflow-auto rounded-2xl border border-slate-200 bg-[#e4e9e1] md:order-2" onPointerDown={(e) => { if (e.target === e.currentTarget) select(null); }}>
          <div className="pointer-events-none sticky top-3 z-10 flex justify-center px-3">
            <div className="pointer-events-auto flex max-w-full flex-wrap items-center justify-center gap-1 rounded-xl border border-slate-200 bg-white p-1 shadow-md">
              {selected ? (
                <>
                  <span className="max-w-40 truncate px-2 text-xs font-bold text-slate-800">{selLabel}</span>
                  <span className="mx-0.5 h-5 w-px bg-slate-200" />
                  {selItem?.custom ? (
                    <>
                      {selItem.shape?.kind === "text" && (() => {
                        const t = selItem.shape!;
                        const applySize = (v: number) => { if (v >= 10 && v <= 600) patchShape({ size: Math.round(v) }); };
                        return (
                          <>
                            <select aria-label="Font" value={t.font} onChange={(e) => patchShape({ font: e.target.value })} style={{ fontFamily: t.font }}
                              className={`h-8 max-w-36 rounded-md border border-slate-300 bg-white px-1.5 text-xs ${ring}`}>
                              {FONTS.map((f) => <option key={f} value={f} style={{ fontFamily: f }}>{f}</option>)}
                            </select>
                            <span className="flex items-center">
                              <button className={tool} aria-label="Smaller text" title="Smaller" onClick={() => applySize(t.size! - 6)}><LuMinus aria-hidden /></button>
                              <input key={`${selItem.id}-${t.size}`} type="number" aria-label="Font size" min={10} max={600} defaultValue={t.size}
                                onBlur={(e) => applySize(Number(e.target.value))} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
                                className={`h-8 w-14 rounded-md border border-slate-300 bg-white px-1 text-center text-xs tabular-nums ${ring}`} />
                              <button className={tool} aria-label="Larger text" title="Larger" onClick={() => applySize(t.size! + 6)}><LuPlus aria-hidden /></button>
                            </span>
                            <button className={`${tool} font-extrabold ${t.bold ? "!bg-slate-200" : ""}`} aria-pressed={t.bold} aria-label="Bold" title="Bold" onClick={() => patchShape({ bold: !t.bold })}>B</button>
                            <button className={`${tool} italic ${t.italic ? "!bg-slate-200" : ""}`} aria-pressed={t.italic} aria-label="Italic" title="Italic" onClick={() => patchShape({ italic: !t.italic })}>I</button>
                            {([["left", LuAlignLeft], ["center", LuAlignCenter], ["right", LuAlignRight]] as const).map(([a, Icon]) => (
                              <button key={a} className={`${tool} ${(t.align ?? "left") === a ? "!bg-slate-200" : ""}`} aria-pressed={(t.align ?? "left") === a} aria-label={`Align ${a}`} title={`Align ${a}`} onClick={() => patchShape({ align: a })}><Icon aria-hidden /></button>
                            ))}
                          </>
                        );
                      })()}
                      {selItem.shape?.kind !== "image" && (
                        <span className="flex items-center gap-1 px-1">
                          {SWATCHES.map((c) => (
                            <button key={c} aria-label={`Colour ${c}`} title={c} onClick={() => patchShape({ fill: c })}
                              className={`h-5 w-5 rounded-full border ${selItem.shape?.fill === c ? "ring-2 ring-sky-500 ring-offset-1" : "border-slate-300"} ${ring}`} style={{ background: c }} />
                          ))}
                          <input type="color" aria-label="Custom colour" title="Custom colour" value={selItem.shape?.fill} onChange={(e) => patchShape({ fill: e.target.value }, false)} onBlur={commitFill}
                            className="h-6 w-6 cursor-pointer rounded border border-slate-300 bg-white p-0" />
                        </span>
                      )}
                      <button className={tool} onClick={duplicate} title="Duplicate (Ctrl+D)"><LuCopy aria-hidden /> <span className="hidden sm:inline">Duplicate</span></button>
                    </>
                  ) : (
                    <button className={tool} onClick={() => openEdit(selected)} title="Edit text (double-click or Enter)"><LuPencil aria-hidden /> <span className="hidden sm:inline">Edit text</span></button>
                  )}
                  <button className={tool} onClick={front} title="Bring to front"><LuBringToFront aria-hidden /> <span className="hidden sm:inline">Front</span></button>
                  <button className={tool} onClick={back} title="Send to back"><LuSendToBack aria-hidden /> <span className="hidden sm:inline">Back</span></button>
                  <button className={`${tool} hover:!bg-red-50 hover:text-red-700`} onClick={remove} title={selItem?.custom ? "Delete (Del)" : "Remove from page (Del)"}><LuTrash2 aria-hidden /> <span className="hidden sm:inline">{selItem?.custom ? "Delete" : "Remove"}</span></button>
                </>
              ) : (
                <span className="flex items-center gap-2 px-3 py-1.5 text-xs text-slate-600"><LuMousePointer2 aria-hidden /> Drag to move. Drag a corner to resize. Double-click to edit text.</span>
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
                onDoubleClick={(e) => { const p = toPage(e.clientX, e.clientY), it = hit(p.x, p.y); if (it) openEdit(it.id); }}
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

      {editing && (
        <div className="fixed inset-0 z-30 grid place-items-center bg-slate-900/45 p-4" onPointerDown={(e) => { if (e.target === e.currentTarget) setEditing(null); }}>
          <div
            role="dialog" aria-modal="true" aria-labelledby="edit-title"
            className="flex max-h-[85dvh] w-full max-w-lg flex-col rounded-xl bg-white shadow-xl"
            onKeyDown={(e) => {
              if (e.key === "Escape") setEditing(null);
              else if (e.key === "Enter" && (e.target instanceof HTMLInputElement || e.ctrlKey || e.metaKey)) { e.preventDefault(); saveEdit(); }
            }}
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
              <h2 id="edit-title" className="text-base font-extrabold" style={{ color: ACCENT_TEXT }}>Edit text · {editLabel}</h2>
              <button aria-label="Close" onClick={() => setEditing(null)} className={`grid h-8 w-8 place-items-center rounded-md text-slate-500 hover:bg-slate-100 ${ring}`}><LuX aria-hidden /></button>
            </div>
            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
              {editFields.map((f, i) => (
                <label key={f.key} className="block text-sm font-semibold text-slate-700">{f.label}
                  {f.multiline
                    ? <textarea autoFocus={i === 0} className={`${field} mt-1 h-48 font-normal leading-relaxed`} value={form[f.key] ?? ""} onChange={(e) => setForm({ ...form, [f.key]: e.target.value })} />
                    : <input autoFocus={i === 0} className={`${field} mt-1 font-normal`} value={form[f.key] ?? ""} onChange={(e) => setForm({ ...form, [f.key]: e.target.value })} />}
                </label>
              ))}
            </div>
            <div className="flex items-center justify-between gap-2 border-t border-slate-200 px-4 py-3">
              {editingText ? <span /> : <button onClick={() => setForm(Object.fromEntries(editFields.map((f) => [f.key, f.def])))} className={`rounded-lg px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100 ${ring}`}>Reset text</button>}
              <div className="flex gap-2">
                <button onClick={() => setEditing(null)} className={`rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 ${ring}`}>Cancel</button>
                <button onClick={saveEdit} className={`rounded-lg px-4 py-2 text-sm font-bold text-white hover:opacity-90 ${ring}`} style={{ background: ACCENT }}>Apply</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ReportEditor;
