"use client";
// Full-screen Design studio: make splash screens, end screens and posters, then save them to the
// media library (PNG + editable layers) and drop them on the timeline as intro / end screen.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { produce, type Draft } from "immer";
import { nanoid } from "nanoid";
import clsx from "clsx";
import {
  X,
  Undo2,
  Redo2,
  Download,
  Save,
  LayoutTemplate,
  Type,
  Shapes,
  ImagePlus,
  PaintBucket,
  BadgeCheck,
  Eye,
  EyeOff,
  Lock,
  Unlock,
  ChevronUp,
  ChevronDown,
  Copy,
  Trash2,
  Loader2,
  Upload,
  AlignLeft,
  AlignCenter,
  AlignRight,
  Play,
  Flag,
  Check,
  Layers,
  SlidersHorizontal,
} from "lucide-react";
import { useEditor } from "@/lib/store";
import { FONT_OPTIONS, ensureFontsLoaded } from "@/lib/fontRegistry";
import type { Design, DesignBackground, Layer, Pattern, ShapeKind, TextLayer, IconName } from "@/lib/design/types";
import { ICONS, designMediaIds, hitLayer, layerBox, loadImages, renderDesign, type ImageMap } from "@/lib/design/render";
import { TemplateThumb } from "./TemplateThumb";
import { DESIGN_TEMPLATES, iconLayer, imageLayer, loadBrand, saveBrand, shapeLayer, textLayer, type Brand } from "@/lib/design/templates";
import { designToBlob, placeDesign, saveDesign } from "@/lib/design/actions";
import { useUploader } from "../editor/panels/MediaPanel";
import { BottomSheet, ColorField, NumberField, Section, Select, Slider, Toggle, useCoarsePointer, useMediaQuery } from "../ui";

type Tab = "templates" | "text" | "elements" | "photos" | "background" | "brand";
type Handle = "nw" | "ne" | "sw" | "se" | "e" | "s" | "rot";

const TABS: { id: Tab; label: string; icon: typeof Type }[] = [
  { id: "templates", label: "Templates", icon: LayoutTemplate },
  { id: "text", label: "Text", icon: Type },
  { id: "elements", label: "Elements", icon: Shapes },
  { id: "photos", label: "Photos", icon: ImagePlus },
  { id: "background", label: "Background", icon: PaintBucket },
  { id: "brand", label: "Brand", icon: BadgeCheck },
];

const SIZES = [
  { value: "1080x1920", label: "9:16 Reels / TikTok / Status (1080×1920)" },
  { value: "1080x1350", label: "4:5 Instagram post (1080×1350)" },
  { value: "1080x1080", label: "1:1 Square (1080×1080)" },
  { value: "1920x1080", label: "16:9 YouTube (1920×1080)" },
];

const PATTERNS: { value: Pattern; label: string }[] = [
  { value: "none", label: "None" },
  { value: "dots", label: "Dots" },
  { value: "lines", label: "Diagonal lines" },
  { value: "grid", label: "Grid" },
  { value: "stars", label: "Geometric stars (Islamic)" },
  { value: "waves", label: "Waves" },
  { value: "rays", label: "Sunburst rays" },
  { value: "confetti", label: "Confetti" },
  { value: "party", label: "Rays + confetti" },
];

const SHAPES: { shape: ShapeKind; label: string }[] = [
  { shape: "rect", label: "Rectangle" },
  { shape: "ellipse", label: "Circle" },
  { shape: "triangle", label: "Triangle" },
  { shape: "star", label: "Star" },
  { shape: "hexagon", label: "Hexagon" },
  { shape: "line", label: "Line" },
  { shape: "ribbon", label: "Ribbon" },
  { shape: "arch", label: "Arch" },
];

export default function DesignEditor() {
  const session = useEditor((s) => s.designing)!;
  const media = useEditor((s) => s.media);
  const close = () => useEditor.getState().openDesigner(null);

  const [design, setDesign] = useState<Design>(session.design);
  const [sel, setSel] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>(session.design.layers.length ? "text" : "templates");
  const [brand, setBrand] = useState<Brand>(() => loadBrand());
  const [busy, setBusy] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [placeDur, setPlaceDur] = useState(3);
  const [placeMode, setPlaceMode] = useState<"insert" | "overlay">("insert");
  const [guides, setGuides] = useState<{ v: boolean; h: boolean }>({ v: false, h: false });
  const [, setTick] = useState(0);
  const [focusText, setFocusText] = useState(0);
  // phones / small tablets: tools and properties open as bottom sheets
  const compact = useMediaQuery("(max-width: 1023px)");
  const coarse = useCoarsePointer();
  const [sheet, setSheet] = useState<"tools" | "props" | "done" | null>(null);
  useEffect(() => {
    if (!compact) setSheet(null);
  }, [compact]);

  const past = useRef<Design[]>([]);
  const future = useRef<Design[]>([]);
  const lastPush = useRef<{ key: string; t: number }>({ key: "", t: 0 });
  const images = useRef<ImageMap>(new Map());
  const designRef = useRef(design);
  designRef.current = design;

  /** Change the design. Consecutive edits with the same key within 1 s share one undo step. */
  const update = useCallback((fn: (d: Draft<Design>) => void, key = "edit") => {
    const now = Date.now();
    if (key !== "none" && !(key === lastPush.current.key && now - lastPush.current.t < 1000)) {
      past.current.push(designRef.current);
      if (past.current.length > 100) past.current.shift();
      future.current = [];
    }
    if (key !== "none") lastPush.current = { key, t: now };
    setDesign((d) => produce(d, fn));
    setDirty(true);
  }, []);
  const checkpoint = () => {
    past.current.push(designRef.current);
    future.current = [];
    lastPush.current = { key: "", t: 0 };
  };
  const undo = () => {
    const p = past.current.pop();
    if (!p) return;
    future.current.push(designRef.current);
    setDesign(p);
  };
  const redo = () => {
    const n = future.current.pop();
    if (!n) return;
    past.current.push(designRef.current);
    setDesign(n);
  };

  const selected = design.layers.find((l) => l.id === sel) || null;
  const updateSel = (fn: (l: Draft<Layer>) => void, key = "edit") =>
    sel &&
    update((d) => {
      const l = d.layers.find((x) => x.id === sel);
      if (l) fn(l);
    }, key + sel);

  // ---- images used by the design
  useEffect(() => {
    loadImages(designMediaIds(design), images.current).then(() => setTick((t) => t + 1));
  }, [design]);
  useEffect(() => {
    ensureFontsLoaded().then(() => setTick((t) => t + 1));
  }, []);

  // ---- canvas sizing & rendering
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [box, setBox] = useState({ w: 600, h: 600 });
  useLayoutEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setBox({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, [compact]); // the canvas area remounts when the layout switches
  const scale = Math.min((box.w - 48) / design.width, (box.h - 48) / design.height);
  const cw = design.width * scale,
    ch = design.height * scale;
  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = Math.round(cw * dpr);
    c.height = Math.round(ch * dpr);
    renderDesign(c.getContext("2d")!, design, images.current, scale * dpr);
  });

  // ---- pointer interaction
  const drag = useRef<null | {
    mode: "move" | Handle;
    id: string;
    sx: number;
    sy: number;
    orig: Layer;
    cx: number;
    cy: number;
  }>(null);
  const toDesign = (e: { clientX: number; clientY: number }) => {
    const r = canvasRef.current!.getBoundingClientRect();
    return { x: (e.clientX - r.left) / scale, y: (e.clientY - r.top) / scale };
  };
  const startDrag = (e: React.PointerEvent, mode: "move" | Handle, l: Layer) => {
    e.stopPropagation();
    (e.target as Element).setPointerCapture?.(e.pointerId);
    const p = toDesign(e);
    const b = layerBox(l);
    checkpoint();
    drag.current = { mode, id: l.id, sx: p.x, sy: p.y, orig: l, cx: b.x + b.w / 2, cy: b.y + b.h / 2 };
  };
  const onCanvasDown = (e: React.PointerEvent) => {
    const p = toDesign(e);
    const hit = [...design.layers].reverse().find((l) => !l.hidden && hitLayer(l, p.x, p.y));
    setSel(hit?.id ?? null);
    if (hit && !hit.locked) startDrag(e, "move", hit);
  };
  const onMove = (e: React.PointerEvent) => {
    const g = drag.current;
    if (!g) return;
    const p = toDesign(e);
    const o = g.orig;
    update((d) => {
      const l = d.layers.find((x) => x.id === g.id);
      if (!l) return;
      if (g.mode === "move") {
        let nx = o.x + (p.x - g.sx),
          ny = o.y + (p.y - g.sy);
        const b = layerBox(o);
        const snap = 10 / scale;
        const v = Math.abs(nx + b.w / 2 - d.width / 2) < snap;
        const h = Math.abs(ny + b.h / 2 - d.height / 2) < snap;
        if (v) nx = d.width / 2 - b.w / 2;
        if (h) ny = d.height / 2 - b.h / 2;
        setGuides({ v, h });
        l.x = nx;
        l.y = ny;
      } else if (g.mode === "rot") {
        const a0 = Math.atan2(g.sy - g.cy, g.sx - g.cx);
        const a1 = Math.atan2(p.y - g.cy, p.x - g.cx);
        let deg = o.rotation + ((a1 - a0) * 180) / Math.PI;
        deg = ((deg % 360) + 540) % 360 - 180;
        for (const s of [-180, -90, 0, 90, 180]) if (Math.abs(deg - s) < 4) deg = s;
        l.rotation = Math.round(deg * 10) / 10;
      } else if (g.mode === "e" || g.mode === "s") {
        // stretch along the layer's own axis
        const a = (o.rotation * Math.PI) / 180;
        const dx = p.x - g.sx,
          dy = p.y - g.sy;
        const along = g.mode === "e" ? dx * Math.cos(a) + dy * Math.sin(a) : -dx * Math.sin(a) + dy * Math.cos(a);
        if (g.mode === "e") {
          const nw = Math.max(20, o.w + along);
          l.x = o.x + (Math.cos(a) * (nw - o.w)) / 2 - (nw - o.w) / 2;
          l.y = o.y + (Math.sin(a) * (nw - o.w)) / 2;
          l.w = nw;
        } else if (l.type !== "text") {
          const nh = Math.max(4, o.h + along);
          l.x = o.x - (Math.sin(a) * (nh - o.h)) / 2;
          l.y = o.y + (Math.cos(a) * (nh - o.h)) / 2 - (nh - o.h) / 2;
          l.h = nh;
        }
      } else {
        // corners: scale proportionally around the centre
        const d0 = Math.hypot(g.sx - g.cx, g.sy - g.cy) || 1;
        const f = Math.max(0.05, Math.hypot(p.x - g.cx, p.y - g.cy) / d0);
        const b = layerBox(o);
        const nw = b.w * f,
          nh = b.h * f;
        l.x = g.cx - nw / 2;
        l.w = nw;
        if (l.type === "text" && o.type === "text") {
          l.size = Math.max(6, o.size * f);
          l.y = g.cy - nh / 2;
          if (o.stroke && l.stroke) l.stroke.width = o.stroke.width * f;
          if (o.bg && l.bg) {
            l.bg.padX = o.bg.padX * f;
            l.bg.padY = o.bg.padY * f;
            l.bg.radius = o.bg.radius * f;
          }
        } else {
          l.y = g.cy - nh / 2;
          l.h = nh;
        }
      }
    }, "none");
  };
  const onUp = () => {
    drag.current = null;
    setGuides({ v: false, h: false });
  };

  // ---- layer operations
  const addLayer = (l: Layer) => {
    update((d) => void d.layers.push(l));
    setSel(l.id);
    if (compact) setSheet(null); // show the new layer on the canvas
  };
  const duplicate = () => {
    if (!selected) return;
    const c = { ...structuredClone(selected), id: nanoid(8), x: selected.x + 30, y: selected.y + 30, name: selected.name + " copy" };
    addLayer(c);
  };
  const remove = () => {
    if (!sel) return;
    update((d) => void (d.layers = d.layers.filter((l) => l.id !== sel)));
    setSel(null);
  };
  const move = (id: string, dir: 1 | -1 | "top" | "bottom") =>
    update((d) => {
      const i = d.layers.findIndex((l) => l.id === id);
      if (i < 0) return;
      const [l] = d.layers.splice(i, 1);
      const j = dir === "top" ? d.layers.length : dir === "bottom" ? 0 : Math.max(0, Math.min(d.layers.length, i + dir));
      d.layers.splice(j, 0, l);
    });

  // ---- keyboard (captured so the video editor's shortcuts don't fire underneath)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      e.stopImmediatePropagation();
      const t = e.target as HTMLElement;
      if (t.closest("input, textarea, select, [contenteditable]")) return;
      const k = e.key.toLowerCase();
      const ctrl = e.ctrlKey || e.metaKey;
      if (ctrl && k === "z") (e.preventDefault(), e.shiftKey ? redo() : undo());
      else if (ctrl && k === "y") (e.preventDefault(), redo());
      else if (ctrl && k === "d") (e.preventDefault(), duplicate());
      else if (k === "delete" || k === "backspace") (e.preventDefault(), remove());
      else if (k === "escape") setSel(null);
      else if (k.startsWith("arrow") && sel) {
        e.preventDefault();
        const s = e.shiftKey ? 10 : 1;
        updateSel((l) => {
          if (k === "arrowleft") l.x -= s;
          if (k === "arrowright") l.x += s;
          if (k === "arrowup") l.y -= s;
          if (k === "arrowdown") l.y += s;
        }, "nudge");
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  });

  // ---- brand: editing a detail also updates it everywhere in the current design
  const setBrandField = (k: keyof Brand, v: string | null) => {
    const old = brand[k];
    const nb = { ...brand, [k]: v };
    setBrand(nb);
    saveBrand(nb);
    if (k === "logoId") {
      if (old && v) update((d) => d.layers.forEach((l) => l.type === "image" && l.mediaId === old && (l.mediaId = v)), "brand-logo");
      return;
    }
    if (typeof old === "string" && old.trim() && typeof v === "string")
      update((d) => {
        d.layers.forEach((l) => l.type === "text" && l.text.includes(old) && (l.text = l.text.split(old).join(v)));
        if (d.name.includes(old)) d.name = d.name.split(old).join(v);
        if (k === "business") {
          // monogram logo placeholder shows the business initials
          const ini = (s: string) =>
            s
              .split(/\s+/)
              .filter(Boolean)
              .slice(0, 2)
              .map((w) => w[0])
              .join("")
              .toUpperCase();
          d.layers.forEach((l) => l.type === "text" && l.name === "Initials" && l.text === ini(old) && (l.text = ini(v) || l.text));
        }
      }, "brand-" + k);
  };

  const applyTemplate = (id: string) => {
    const t = DESIGN_TEMPLATES.find((x) => x.id === id)!;
    if (design.layers.length && !window.confirm("Replace the current design with this template?")) return;
    const d = t.build(design.width, design.height, brand);
    update((dr) => {
      dr.background = d.background;
      dr.layers = d.layers;
      if (/^Untitled|– (splash|end screen|offer)$/.test(dr.name)) dr.name = d.name;
    }, "template");
    setSel(null);
    if (compact) setSheet(null);
  };

  const resize = (value: string) => {
    const [w, h] = value.split("x").map(Number);
    update((d) => {
      const sx = w / d.width,
        sy = h / d.height,
        s = Math.min(sx, sy);
      for (const l of d.layers) {
        const b = layerBox(l as Layer);
        const ncx = (b.x + b.w / 2) * sx,
          ncy = (b.y + b.h / 2) * sy;
        l.w *= s;
        l.h *= s;
        if (l.type === "text") l.size *= s;
        l.x = ncx - l.w / 2;
        l.y = ncy - (l.type === "text" ? b.h * s : l.h) / 2;
      }
      d.width = w;
      d.height = h;
    });
  };

  // ---- save / export
  const run = async (label: string, fn: () => Promise<void>) => {
    setBusy(label);
    try {
      await fn();
    } catch (e) {
      useEditor.getState().notify((e as Error).message, "error");
    } finally {
      setBusy(null);
    }
  };
  const saveOnly = () =>
    run("Saving…", async () => {
      const item = await saveDesign(design, session.replaces, images.current);
      useEditor.getState().openDesigner({ ...session, design, replaces: item.id });
      setDirty(false);
      useEditor.getState().notify(session.replaces ? "Design updated – the timeline uses the new version" : "Design saved to your media library", "ok");
    });
  const saveAndPlace = (purpose: "intro" | "outro") =>
    run("Adding to video…", async () => {
      const item = await saveDesign(design, session.replaces, images.current);
      placeDesign(item, purpose, { duration: placeDur, mode: placeMode });
      useEditor.getState().notify(purpose === "intro" ? "Splash screen added at the start" : "End screen added at the end", "ok");
      close();
    });
  const download = () =>
    run("Rendering…", async () => {
      const blob = await designToBlob(design, images.current);
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `${design.name.replace(/[\\/:*?"<>|]+/g, " ").trim() || "design"}.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    });
  const tryClose = () => {
    if (dirty && !window.confirm("Close without saving your changes?")) return;
    close();
  };

  const selBox = selected ? layerBox(selected) : null;
  const imagesInLibrary = media.filter((m) => m.kind === "image");

  const toolContent = (
    <>
          {tab === "templates" && (
            <div className="space-y-4">
              {(["intro", "outro"] as const).map((purpose) => (
                <div key={purpose}>
                  <div className="label">{purpose === "intro" ? "Splash / intro screens" : "End screens & contact posters"}</div>
                  <div className="grid grid-cols-3 gap-2">
                    {DESIGN_TEMPLATES.filter((t) => t.purpose === purpose).map((t) => (
                      <button key={t.id} onClick={() => applyTemplate(t.id)} className="group relative overflow-hidden rounded-lg border border-line text-left hover:border-accent active:scale-[0.98]">
                        <TemplateThumb t={t} width={design.width} height={design.height} brand={brand} px={200} />
                        {t.photo && <span className="absolute left-1 top-1 rounded bg-black/70 px-1 text-[9px] text-amber-300">PHOTO</span>}
                        <div className="truncate px-1.5 py-1 text-[10px] text-gray-200">{t.name}</div>
                      </button>
                    ))}
                  </div>
                </div>
              ))}
              <p className="text-[11px] leading-relaxed text-muted">Templates use your details from the Brand tab: business name, phone, address and logo.</p>
            </div>
          )}

          {tab === "text" && <TextTools design={design} brand={brand} add={addLayer} />}

          {tab === "elements" && (
            <div className="space-y-4">
              <div>
                <div className="label">Shapes</div>
                <div className="grid grid-cols-4 gap-2">
                  {SHAPES.map((s) => (
                    <button
                      key={s.shape}
                      title={s.label}
                      className="card flex aspect-square items-center justify-center text-[10px] text-gray-300 hover:border-accent"
                      onClick={() => {
                        const W = design.width,
                          H = design.height;
                        const sz = Math.min(W, H) * 0.35;
                        addLayer(
                          s.shape === "line"
                            ? shapeLayer("line", W / 2 - sz, H / 2, sz * 2, Math.max(4, sz * 0.03), { fill: "#ffffff" })
                            : shapeLayer(s.shape, W / 2 - sz / 2, H / 2 - sz / 2, sz, s.shape === "ribbon" ? sz * 0.3 : s.shape === "arch" ? sz * 1.3 : sz, { fill: "#7c5cff", radius: s.shape === "rect" ? sz * 0.08 : 0 }),
                        );
                      }}
                    >
                      <ShapePreview shape={s.shape} />
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <div className="label">Icons</div>
                <div className="grid grid-cols-4 gap-2">
                  {(Object.keys(ICONS) as IconName[]).map((k) => (
                    <button
                      key={k}
                      title={ICONS[k].label}
                      className="card flex aspect-square items-center justify-center hover:border-accent"
                      onClick={() => {
                        const sz = Math.min(design.width, design.height) * 0.14;
                        addLayer(iconLayer(k, design.width / 2 - sz / 2, design.height / 2 - sz / 2, sz, { color: "#ffffff", bg: k === "whatsapp" ? "#16a34a" : null }));
                      }}
                    >
                      <svg viewBox="0 0 24 24" className="h-6 w-6" fill={ICONS[k].fill ? "currentColor" : "none"} stroke={ICONS[k].fill ? "none" : "currentColor"} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                        {ICONS[k].d.map((d, i) => (
                          <path key={i} d={d} />
                        ))}
                      </svg>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === "photos" && (
            <PhotoTools
              images={imagesInLibrary}
              onAdd={(m) => {
                const W = design.width,
                  H = design.height;
                const ar = m.width && m.height ? m.width / m.height : 1;
                const w = Math.min(W * 0.7, H * 0.5 * ar);
                addLayer(imageLayer(m.id, W / 2 - w / 2, H / 2 - w / ar / 2, w, w / ar, { name: m.name.slice(0, 24) }));
              }}
              onBackground={(m) => update((d) => void (d.background.mediaId = m.id))}
            />
          )}

          {tab === "background" && <BackgroundTools bg={design.background} images={imagesInLibrary} set={(fn, key) => update((d) => fn(d.background), key)} />}

          {tab === "brand" && (
            <div className="space-y-3">
              <p className="text-[11px] leading-relaxed text-muted">Fill these once. Templates use them, and changing one here also updates it in this design.</p>
              {(
                [
                  ["business", "Business name"],
                  ["tagline", "Tagline / slogan"],
                  ["phone", "Phone"],
                  ["whatsapp", "WhatsApp"],
                  ["address", "Address"],
                  ["website", "Website / social"],
                ] as [keyof Brand, string][]
              ).map(([k, label]) => (
                <label key={k} className="block">
                  <span className="label">{label}</span>
                  <BrandInput value={(brand[k] as string) || ""} onCommit={(v) => setBrandField(k, v)} />
                </label>
              ))}
              <div>
                <span className="label">Logo</span>
                <div className="grid grid-cols-4 gap-1.5">
                  {imagesInLibrary.map((m) => (
                    <button
                      key={m.id}
                      onClick={() => setBrandField("logoId", brand.logoId === m.id ? null : m.id)}
                      className={clsx("checker aspect-square overflow-hidden rounded border-2", brand.logoId === m.id ? "border-accent" : "border-transparent")}
                      title={m.name}
                    >
                      {m.thumbnail && <img src={m.thumbnail} alt="" className="h-full w-full object-contain" />}
                    </button>
                  ))}
                </div>
                <p className="mt-1 text-[11px] text-muted">Upload your logo in the Photos tab, then pick it here.</p>
              </div>
            </div>
          )}
    </>
  );
  const canvasArea = (
        <div ref={wrapRef} className="relative min-w-0 flex-1 touch-none overflow-hidden" onPointerDown={() => setSel(null)}>
          <div className="absolute" style={{ left: (box.w - cw) / 2, top: (box.h - ch) / 2, width: cw, height: ch }}>
            <canvas
              ref={canvasRef}
              className="checker block shadow-2xl"
              style={{ width: cw, height: ch, touchAction: "none" }}
              onPointerDown={(e) => {
                e.stopPropagation();
                onCanvasDown(e);
              }}
              onDoubleClick={(e) => {
                const p = toDesign(e);
                const hit = [...design.layers].reverse().find((l) => !l.hidden && hitLayer(l, p.x, p.y));
                if (hit?.type === "text") {
                  setFocusText((n) => n + 1);
                  if (compact) setSheet("props");
                }
              }}
            />
            {guides.v && <div className="pointer-events-none absolute top-0 h-full w-px bg-pink-500" style={{ left: cw / 2 }} />}
            {guides.h && <div className="pointer-events-none absolute left-0 h-px w-full bg-pink-500" style={{ top: ch / 2 }} />}
            {selected && selBox && (
              <div
                className="pointer-events-none absolute border-2 border-accent"
                style={{
                  left: selBox.x * scale,
                  top: selBox.y * scale,
                  width: selBox.w * scale,
                  height: selBox.h * scale,
                  transform: `rotate(${selected.rotation}deg)`,
                }}
              >
                {!selected.locked && (
                  <>
                    {(["nw", "ne", "sw", "se"] as Handle[]).map((h) => {
                      const o = coarse ? -13 : -7; // bigger handles on touch screens
                      return (
                        <div
                          key={h}
                          onPointerDown={(e) => startDrag(e, h, selected)}
                          className={clsx("pointer-events-auto absolute touch-none rounded-full border-2 border-accent bg-white", coarse ? "h-6 w-6" : "h-3 w-3")}
                          style={{ left: h.includes("w") ? o : undefined, right: h.includes("e") ? o : undefined, top: h.includes("n") ? o : undefined, bottom: h.includes("s") ? o : undefined, cursor: `${h}-resize` }}
                        />
                      );
                    })}
                    <div
                      onPointerDown={(e) => startDrag(e, "e", selected)}
                      className={clsx("pointer-events-auto absolute top-1/2 -translate-y-1/2 cursor-ew-resize touch-none rounded border-2 border-accent bg-white", coarse ? "-right-[12px] h-10 w-6" : "-right-[6px] h-6 w-2.5")}
                    />
                    {selected.type !== "text" && (
                      <div
                        onPointerDown={(e) => startDrag(e, "s", selected)}
                        className={clsx("pointer-events-auto absolute left-1/2 -translate-x-1/2 cursor-ns-resize touch-none rounded border-2 border-accent bg-white", coarse ? "-bottom-[12px] h-6 w-10" : "-bottom-[6px] h-2.5 w-6")}
                      />
                    )}
                    <div
                      onPointerDown={(e) => startDrag(e, "rot", selected)}
                      className={clsx("pointer-events-auto absolute left-1/2 -translate-x-1/2 cursor-grab touch-none rounded-full border-2 border-accent bg-white", coarse ? "-top-12 h-7 w-7" : "-top-8 h-4 w-4")}
                      title="Rotate"
                    />
                  </>
                )}
              </div>
            )}
          </div>
          <div className={clsx("pointer-events-none absolute left-1/2 -translate-x-1/2 text-[11px] text-muted", compact ? "top-1 whitespace-nowrap" : "bottom-2")}>
            {compact ? (
              <>
                {design.width}×{design.height} · drag to move · corners resize
              </>
            ) : (
              <>
                {design.width}×{design.height} · {Math.round(scale * 100)}% · drag to move · corners resize · top dot rotates · double-click text to edit
              </>
            )}
          </div>
        </div>
  );
  const propsContent = (
    <>
          {selected ? (
            <LayerProps key={selected.id} layer={selected} update={updateSel} focusText={focusText} images={imagesInLibrary} duplicate={duplicate} remove={remove} move={(d) => move(selected.id, d)} />
          ) : (
            <Section title="Design">
              <div className="space-y-3">
                <Select label="Size" value={`${design.width}x${design.height}`} options={SIZES.some((s) => s.value === `${design.width}x${design.height}`) ? SIZES : [...SIZES, { value: `${design.width}x${design.height}`, label: `${design.width}×${design.height}` }]} onChange={resize} />
                <p className="text-[11px] leading-relaxed text-muted">Click a layer on the canvas to edit it. Arrow keys nudge it (Shift = 10px), Delete removes it, Ctrl+D duplicates it.</p>
              </div>
            </Section>
          )}
          <Section title={`Layers (${design.layers.length})`}>
            <div className="space-y-1">
              {[...design.layers].reverse().map((l) => (
                <div
                  key={l.id}
                  onClick={() => setSel(l.id)}
                  className={clsx("flex cursor-pointer items-center rounded px-2 text-xs", coarse ? "gap-0.5 py-1 [&>button]:p-2" : "gap-1 py-1", l.id === sel ? "bg-accent/25 text-white" : "text-gray-300 hover:bg-panel2")}
                >
                  <span className="w-12 shrink-0 text-[10px] uppercase text-muted">{l.type}</span>
                  <span className={clsx("flex-1 truncate", l.hidden && "opacity-40")}>{l.type === "text" ? l.text.split("\n")[0] || "(empty)" : l.name}</span>
                  <button className="text-muted hover:text-white" title="Move up" onClick={(e) => (e.stopPropagation(), move(l.id, 1))}>
                    <ChevronUp size={13} />
                  </button>
                  <button className="text-muted hover:text-white" title="Move down" onClick={(e) => (e.stopPropagation(), move(l.id, -1))}>
                    <ChevronDown size={13} />
                  </button>
                  <button className="text-muted hover:text-white" title={l.hidden ? "Show" : "Hide"} onClick={(e) => (e.stopPropagation(), update((d) => void (d.layers.find((x) => x.id === l.id)!.hidden = !l.hidden)))}>
                    {l.hidden ? <EyeOff size={13} /> : <Eye size={13} />}
                  </button>
                  <button className="text-muted hover:text-white" title={l.locked ? "Unlock" : "Lock"} onClick={(e) => (e.stopPropagation(), update((d) => void (d.layers.find((x) => x.id === l.id)!.locked = !l.locked)))}>
                    {l.locked ? <Lock size={13} /> : <Unlock size={13} />}
                  </button>
                </div>
              ))}
              {!design.layers.length && <p className="text-xs text-muted">No layers yet. Pick a template or add text.</p>}
            </div>
          </Section>
    </>
  );

  // ======================================================================= phones & small tablets
  if (compact) {
    const tabLabel = TABS.find((t) => t.id === tab)?.label;
    const openTab = (id: Tab) => {
      if (sheet === "tools" && tab === id) return setSheet(null);
      setTab(id);
      setSheet("tools");
    };
    return (
      <div className="pt-safe fixed inset-0 z-50 flex flex-col bg-[#0b0b10] text-sm" onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
        <header className="flex h-14 shrink-0 items-center gap-0.5 border-b border-line bg-panel px-1">
          <button className="btn-icon h-10 w-10 shrink-0" title="Close" aria-label="Close" onClick={tryClose}>
            <X size={20} />
          </button>
          <input
            className="min-w-0 flex-1 truncate rounded bg-transparent px-1.5 py-1 font-semibold outline-none focus:bg-panel2"
            aria-label="Design name"
            value={design.name}
            onChange={(e) => update((d) => void (d.name = e.target.value), "name")}
          />
          {busy && <Loader2 size={16} className="shrink-0 animate-spin text-muted" aria-label={busy} />}
          <button className="btn-icon h-10 w-10 shrink-0" title="Undo" aria-label="Undo" onClick={undo} disabled={!past.current.length}>
            <Undo2 size={19} />
          </button>
          <button className="btn-icon h-10 w-10 shrink-0" title="Redo" aria-label="Redo" onClick={redo} disabled={!future.current.length}>
            <Redo2 size={19} />
          </button>
          <button className="btn-primary ml-1 h-10 shrink-0 px-4" onClick={() => setSheet("done")} disabled={!!busy}>
            <Check size={16} /> Done
          </button>
        </header>

        <div className="relative flex min-h-0 flex-1">
          {canvasArea}
          {/* quick access to the selected layer's settings */}
          <button
            className="btn-primary absolute bottom-3 left-1/2 z-10 h-11 -translate-x-1/2 rounded-full px-5 text-base shadow-xl shadow-black/50"
            style={{ visibility: selected ? "visible" : "hidden" }}
            onClick={() => setSheet("props")}
          >
            <SlidersHorizontal size={17} /> {selected?.type === "text" ? "Edit text" : "Edit layer"}
          </button>
        </div>

        <nav className="pb-safe shrink-0 border-t border-line bg-panel">
          <div className="no-scrollbar flex h-16 overflow-x-auto px-1">
            {[...TABS, { id: "layers" as const, label: "Layers", icon: Layers }].map((t) => {
              const active = t.id === "layers" ? sheet === "props" : sheet === "tools" && tab === t.id;
              return (
                <button
                  key={t.id}
                  onClick={() => (t.id === "layers" ? setSheet(sheet === "props" ? null : "props") : openTab(t.id))}
                  className={clsx(
                    "flex min-w-[68px] flex-1 shrink-0 flex-col items-center justify-center gap-1 rounded-lg px-1 text-[11px]",
                    active ? "bg-accent/20 text-white" : "text-muted active:bg-panel2",
                  )}
                >
                  <t.icon size={22} className={active ? "text-accent" : ""} />
                  {t.label}
                </button>
              );
            })}
          </div>
        </nav>

        <BottomSheet open={sheet === "tools"} onClose={() => setSheet(null)} title={tabLabel} height="62dvh" bottom="calc(65px + env(safe-area-inset-bottom))">
          <div className="p-3">{toolContent}</div>
        </BottomSheet>
        <BottomSheet open={sheet === "props"} onClose={() => setSheet(null)} title={selected ? (selected.type === "text" ? "Edit text" : "Edit layer") : "Design & layers"} height="62dvh" bottom="calc(65px + env(safe-area-inset-bottom))">
          <div className="flex flex-col">{propsContent}</div>
        </BottomSheet>
        <BottomSheet open={sheet === "done"} onClose={() => setSheet(null)} title="Save & use this design" height="auto">
          <div className="space-y-4 p-4">
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <label className="block">
                  <span className="label">Show for</span>
                  <select className="field" value={placeDur} onChange={(e) => setPlaceDur(+e.target.value)}>
                    {[2, 3, 4, 5, 6, 8].map((s) => (
                      <option key={s} value={s}>
                        {s} seconds
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  <span className="label">How</span>
                  <select className="field" value={placeMode} onChange={(e) => setPlaceMode(e.target.value as "insert" | "overlay")}>
                    <option value="insert">Insert</option>
                    <option value="overlay">Overlay</option>
                  </select>
                </label>
              </div>
              <p className="text-xs leading-relaxed text-muted">Insert = the video moves later. Overlay = covers the video while the audio keeps playing.</p>
              <button className="btn-primary w-full py-3 text-base" onClick={() => (setSheet(null), saveAndPlace("intro"))} disabled={!!busy}>
                <Play size={17} /> Add as intro (start of video)
              </button>
              <button className="btn-primary w-full py-3 text-base" onClick={() => (setSheet(null), saveAndPlace("outro"))} disabled={!!busy}>
                <Flag size={17} /> Add as end screen
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2 border-t border-line pt-4">
              <button className="btn-ghost py-3" onClick={() => (setSheet(null), saveOnly())} disabled={!!busy}>
                <Save size={16} /> {session.replaces ? "Save changes" : "Save to library"}
              </button>
              <button className="btn-ghost py-3" onClick={() => (setSheet(null), download())} disabled={!!busy}>
                <Download size={16} /> Download PNG
              </button>
            </div>
          </div>
        </BottomSheet>
      </div>
    );
  }

  // ======================================================================= desktop
  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-[#0b0b10] text-sm" onPointerMove={onMove} onPointerUp={onUp}>
      {/* top bar */}
      <header className="flex h-12 shrink-0 items-center gap-2 border-b border-line bg-panel px-3">
        <span className="hidden rounded bg-accent/20 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-accent xl:inline">
          {session.purpose === "intro" ? "Splash screen" : session.purpose === "outro" ? "End screen" : "Poster"}
        </span>
        <input className="w-48 rounded bg-transparent px-2 py-1 font-semibold outline-none hover:bg-panel2 focus:bg-panel2 xl:w-64" value={design.name} onChange={(e) => update((d) => void (d.name = e.target.value), "name")} />
        <button className="btn-icon" title="Undo (Ctrl+Z)" onClick={undo} disabled={!past.current.length}>
          <Undo2 size={16} />
        </button>
        <button className="btn-icon" title="Redo (Ctrl+Y)" onClick={redo} disabled={!future.current.length}>
          <Redo2 size={16} />
        </button>
        <div className="flex-1" />
        {busy && (
          <span className="flex items-center gap-1 text-xs text-muted">
            <Loader2 size={14} className="animate-spin" /> {busy}
          </span>
        )}
        <button className="btn-ghost" onClick={download} disabled={!!busy}>
          <Download size={15} /> PNG
        </button>
        <button className="btn-ghost" onClick={saveOnly} disabled={!!busy}>
          <Save size={15} /> {session.replaces ? "Save changes" : "Save to library"}
        </button>
        <div className="flex items-center gap-1 rounded-md border border-line bg-panel2 px-1.5 py-1">
          <select className="bg-transparent text-xs outline-none" value={placeDur} onChange={(e) => setPlaceDur(+e.target.value)} title="How long it shows">
            {[2, 3, 4, 5, 6, 8].map((s) => (
              <option key={s} value={s}>
                {s}s
              </option>
            ))}
          </select>
          <select className="bg-transparent text-xs outline-none" value={placeMode} onChange={(e) => setPlaceMode(e.target.value as "insert" | "overlay")} title="Insert = video moves later. Overlay = covers the video while audio keeps playing">
            <option value="insert">insert</option>
            <option value="overlay">overlay</option>
          </select>
          <button className="btn-primary px-2 py-1 text-xs" onClick={() => saveAndPlace("intro")} disabled={!!busy}>
            <Play size={13} /> Add as intro
          </button>
          <button className="btn-primary px-2 py-1 text-xs" onClick={() => saveAndPlace("outro")} disabled={!!busy}>
            <Flag size={13} /> Add as end screen
          </button>
        </div>
        <button className="btn-icon" title="Close" onClick={tryClose}>
          <X size={18} />
        </button>
      </header>

      <div className="flex min-h-0 flex-1">
        {/* tool tabs */}
        <nav className="flex w-[68px] shrink-0 flex-col items-center gap-1 border-r border-line bg-panel py-2">
          {TABS.map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={clsx("flex w-14 flex-col items-center gap-1 rounded-lg py-2 text-[10px]", tab === t.id ? "bg-accent/20 text-white" : "text-muted hover:bg-panel2 hover:text-white")}
            >
              <t.icon size={18} className={tab === t.id ? "text-accent" : ""} />
              {t.label}
            </button>
          ))}
        </nav>

        {/* tool panel */}
        <aside className="w-[290px] shrink-0 overflow-y-auto border-r border-line bg-panel p-3">
          {toolContent}
        </aside>

        {/* canvas */}
        {canvasArea}

        {/* properties + layers */}
        <aside className="flex w-[300px] shrink-0 flex-col overflow-y-auto border-l border-line bg-panel">
          {propsContent}
        </aside>
      </div>
    </div>
  );
}

/** Text input that commits on blur / Enter (so brand replacement runs once, not per keystroke). */
function BrandInput({ value, onCommit }: { value: string; onCommit: (v: string) => void }) {
  const [v, setV] = useState(value);
  useEffect(() => setV(value), [value]);
  return <input className="field" value={v} onChange={(e) => setV(e.target.value)} onBlur={() => v !== value && onCommit(v)} onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()} />;
}

function ShapePreview({ shape }: { shape: ShapeKind }) {
  const p: Record<ShapeKind, React.ReactNode> = {
    rect: <rect x="3" y="5" width="18" height="14" rx="2" />,
    ellipse: <circle cx="12" cy="12" r="8" />,
    triangle: <path d="M12 4l9 16H3z" />,
    star: <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01z" />,
    hexagon: <path d="M2 12l5-8.66h10L22 12l-5 8.66H7z" />,
    line: <rect x="2" y="11" width="20" height="2" />,
    ribbon: <path d="M2 8h20l-3 4 3 4H2l3-4z" />,
    arch: <path d="M5 21V11a7 7 0 0 1 14 0v10z" />,
  };
  return (
    <svg viewBox="0 0 24 24" className="h-7 w-7 text-accent" fill="currentColor">
      {p[shape]}
    </svg>
  );
}

function TextTools({ design, brand, add }: { design: Design; brand: Brand; add: (l: Layer) => void }) {
  const W = design.width,
    H = design.height;
  const u = Math.min(W, H) / 1080;
  const col = W * 0.8;
  const presets: { label: string; make: () => TextLayer; preview: React.CSSProperties }[] = [
    { label: "Add a heading", make: () => textLayer(brand.business || "Your Heading", W * 0.1, H * 0.4, col, { font: "anton", size: 120 * u, uppercase: true, lineHeight: 1.1 }), preview: { fontSize: 22, fontWeight: 800 } },
    { label: "Add a subheading", make: () => textLayer("Subheading text", W * 0.1, H * 0.5, col, { font: "montserrat", size: 64 * u }), preview: { fontSize: 16, fontWeight: 700 } },
    { label: "Add body text", make: () => textLayer("Write something here", W * 0.1, H * 0.55, col, { font: "inter", weight: 400, size: 44 * u }), preview: { fontSize: 13 } },
    { label: "اردو سرخی", make: () => textLayer("اپنی سرخی یہاں لکھیں", W * 0.1, H * 0.4, col, { font: "nastaliq", size: 90 * u, lineHeight: 2 }), preview: { fontSize: 18 } },
    {
      label: "Phone in a box",
      make: () => textLayer(brand.phone || "0300 1234567", W * 0.2, H * 0.7, W * 0.6, { font: "montserrat", weight: 900, size: 72 * u, color: "#111827", bg: { color: "#facc15", padX: 36 * u, padY: 18 * u, radius: 20 * u } }),
      preview: { fontSize: 14, fontWeight: 800, background: "#facc15", color: "#111827", padding: "2px 8px", borderRadius: 4 },
    },
    {
      label: "Outlined title",
      make: () => textLayer("BIG SALE", W * 0.1, H * 0.35, col, { font: "anton", size: 160 * u, color: "#ffffff", stroke: { color: "#dc2626", width: 8 * u }, shadow: { color: "rgba(0,0,0,0.5)", blur: 20, x: 0, y: 6 } }),
      preview: { fontSize: 20, fontWeight: 900, color: "#fff", WebkitTextStroke: "1px #dc2626" },
    },
    {
      label: "Gold gradient title",
      make: () => textLayer("Grand Opening", W * 0.1, H * 0.35, col, { font: "cinzel", size: 110 * u, color: "#fde68a", color2: "#b45309", shadow: { color: "rgba(0,0,0,0.6)", blur: 24, x: 0, y: 6 } }),
      preview: { fontSize: 18, fontWeight: 700, color: "#fbbf24" },
    },
    {
      label: "Script / signature",
      make: () => textLayer("Thank you", W * 0.1, H * 0.45, col, { font: "greatvibes", weight: 400, size: 140 * u, lineHeight: 1.4 }),
      preview: { fontSize: 20, fontStyle: "italic" },
    },
  ];
  return (
    <div className="space-y-2">
      {presets.map((p) => (
        <button key={p.label} className="card block w-full px-3 py-3 text-left text-gray-100 hover:border-accent" onClick={() => add(p.make())}>
          <span style={p.preview}>{p.label}</span>
        </button>
      ))}
    </div>
  );
}

function PhotoTools({ images, onAdd, onBackground }: { images: import("@/lib/types").MediaItem[]; onAdd: (m: import("@/lib/types").MediaItem) => void; onBackground: (m: import("@/lib/types").MediaItem) => void }) {
  const { uploads, upload } = useUploader();
  const fileRef = useRef<HTMLInputElement>(null);
  return (
    <div className="space-y-3">
      <button className="btn-primary w-full py-2" onClick={() => fileRef.current?.click()}>
        <Upload size={15} /> Upload photo / logo
      </button>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={async (e) => {
          const files = e.target.files;
          if (!files?.length) return;
          const added = await upload(files);
          added.forEach((m) => useEditor.getState().upsertMedia(m));
          e.target.value = "";
        }}
      />
      {uploads.map((u) => (
        <div key={u.name} className="text-xs text-muted">
          {u.error ? <span className="text-red-400">{u.name}: {u.error}</span> : `Uploading ${u.name}… ${Math.round(u.progress * 100)}%`}
        </div>
      ))}
      <div className="grid grid-cols-2 gap-2">
        {images.map((m) => (
          <div key={m.id} className="group relative overflow-hidden rounded-lg border border-line">
            <button className="checker block aspect-square w-full" onClick={() => onAdd(m)} title="Add to design">
              {m.thumbnail && <img src={m.thumbnail} alt="" className="h-full w-full object-cover" />}
            </button>
            <button className="absolute inset-x-1 bottom-1 hidden rounded bg-black/70 py-0.5 text-[10px] text-white group-hover:block" onClick={() => onBackground(m)}>
              Use as background
            </button>
          </div>
        ))}
      </div>
      {!images.length && <p className="text-xs text-muted">No images yet. Upload your logo or product photos.</p>}
    </div>
  );
}

function BackgroundTools({ bg, images, set }: { bg: DesignBackground; images: import("@/lib/types").MediaItem[]; set: (fn: (b: Draft<DesignBackground>) => void, key?: string) => void }) {
  const presets: [string, string | null, boolean?][] = [
    ["#0f1b3d", "#020617"],
    ["#7c3aed", "#db2777"],
    ["#15803d", "#022c16", true],
    ["#ef4444", "#7f1d1d"],
    ["#fde047", "#f59e0b"],
    ["#06b6d4", "#1e3a8a"],
    ["#fafafa", "#e5e7eb"],
    ["#111111", null],
  ];
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-4 gap-2">
        {presets.map(([a, b, radial], i) => (
          <button
            key={i}
            className="aspect-square rounded-lg border border-line hover:border-accent"
            style={{ background: b ? (radial ? `radial-gradient(${a},${b})` : `linear-gradient(160deg,${a},${b})`) : a }}
            onClick={() =>
              set((x) => {
                x.color = a;
                x.color2 = b;
                x.radial = !!radial;
                x.angle = 160;
              }, "bg-preset")
            }
          />
        ))}
      </div>
      <ColorField label="Colour" value={bg.color} onChange={(v) => set((x) => void (x.color = v), "bg-color")} />
      <Toggle label="Gradient" checked={!!bg.color2} onChange={(v) => set((x) => void (x.color2 = v ? "#000000" : null), "bg-grad")} />
      {bg.color2 && (
        <>
          <ColorField label="Second colour" value={bg.color2} onChange={(v) => set((x) => void (x.color2 = v), "bg-color2")} />
          <Toggle label="Radial (glow from centre)" checked={!!bg.radial} onChange={(v) => set((x) => void (x.radial = v), "bg-radial")} />
          {!bg.radial && <Slider label="Angle" min={0} max={360} value={bg.angle} onChange={(v) => set((x) => void (x.angle = v), "bg-angle")} format={(v) => `${v}°`} />}
        </>
      )}
      <div>
        <span className="label">Background photo</span>
        <div className="grid grid-cols-4 gap-1.5">
          {images.map((m) => (
            <button key={m.id} onClick={() => set((x) => void (x.mediaId = x.mediaId === m.id ? null : m.id), "bg-photo")} className={clsx("aspect-square overflow-hidden rounded border-2", bg.mediaId === m.id ? "border-accent" : "border-transparent")}>
              {m.thumbnail && <img src={m.thumbnail} alt="" className="h-full w-full object-cover" />}
            </button>
          ))}
        </div>
        {!images.length && <p className="text-[11px] text-muted">Upload photos in the Photos tab.</p>}
      </div>
      {bg.mediaId && (
        <>
          <Slider label="Blur" min={0} max={40} value={bg.blur} onChange={(v) => set((x) => void (x.blur = v), "bg-blur")} format={(v) => `${v}px`} />
          <Slider label="Darken" min={0} max={0.9} step={0.05} value={bg.dim} onChange={(v) => set((x) => void (x.dim = v), "bg-dim")} format={(v) => `${Math.round(v * 100)}%`} />
          <button className="btn-ghost w-full" onClick={() => set((x) => void (x.mediaId = null), "bg-photo")}>
            Remove photo
          </button>
        </>
      )}
      <Select label="Pattern" value={bg.pattern} options={PATTERNS} onChange={(v) => set((x) => void (x.pattern = v), "bg-pattern")} />
      {bg.pattern !== "none" && (
        <>
          <ColorField label="Pattern colour" value={bg.patternColor} onChange={(v) => set((x) => void (x.patternColor = v), "bg-pcolor")} />
          <Slider label="Pattern strength" min={0} max={0.5} step={0.01} value={bg.patternOpacity} onChange={(v) => set((x) => void (x.patternOpacity = v), "bg-pop")} format={(v) => `${Math.round(v * 100)}%`} />
        </>
      )}
      <Slider label="Vignette (dark edges)" min={0} max={1} step={0.05} value={bg.vignette} onChange={(v) => set((x) => void (x.vignette = v), "bg-vig")} format={(v) => `${Math.round(v * 100)}%`} />
    </div>
  );
}

function LayerProps({
  layer: l,
  update,
  focusText,
  images,
  duplicate,
  remove,
  move,
}: {
  layer: Layer;
  update: (fn: (l: Draft<Layer>) => void, key?: string) => void;
  focusText: number;
  images: import("@/lib/types").MediaItem[];
  duplicate: () => void;
  remove: () => void;
  move: (d: 1 | -1 | "top" | "bottom") => void;
}) {
  const taRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (focusText && taRef.current) {
      taRef.current.focus();
      taRef.current.select();
    }
  }, [focusText]);
  const u = <K extends keyof Layer>(k: K, v: Layer[K], key = String(k)) => update((x) => void ((x as Layer)[k] = v), key);
  const fontOpts = useMemo(() => FONT_OPTIONS.map((f) => ({ value: f.key, label: f.label })), []);
  return (
    <>
      <Section title={l.type === "text" ? "Text" : l.type === "image" ? "Image" : l.type === "icon" ? "Icon" : "Shape"}>
        <div className="space-y-3">
          <div className="flex gap-1">
            <button className="btn-ghost flex-1 px-1 text-xs" onClick={() => move("top")}>
              To front
            </button>
            <button className="btn-ghost flex-1 px-1 text-xs" onClick={() => move("bottom")}>
              To back
            </button>
            <button className="btn-icon" title="Duplicate (Ctrl+D)" onClick={duplicate}>
              <Copy size={15} />
            </button>
            <button className="btn-icon hover:text-red-400" title="Delete" onClick={remove}>
              <Trash2 size={15} />
            </button>
          </div>

          {l.type === "text" && (
            <>
              <textarea ref={taRef} className="field min-h-[80px] resize-y" dir="auto" value={l.text} onChange={(e) => update((x) => void ((x as TextLayer).text = e.target.value), "text")} />
              <Select label="Font" value={l.font} options={fontOpts} onChange={(v) => update((x) => void ((x as TextLayer).font = v), "font")} />
              <div className="grid grid-cols-2 gap-2">
                <NumberField label="Size" value={Math.round(l.size)} min={6} onChange={(v) => update((x) => void ((x as TextLayer).size = v), "size")} />
                <Select
                  label="Weight"
                  value={String(l.weight) as "400" | "700" | "900"}
                  options={[
                    { value: "400", label: "Regular" },
                    { value: "700", label: "Bold" },
                    { value: "900", label: "Black" },
                  ]}
                  onChange={(v) => update((x) => void ((x as TextLayer).weight = +v as 400 | 700 | 900), "weight")}
                />
              </div>
              <div className="flex items-center gap-1">
                {(["left", "center", "right"] as const).map((a) => (
                  <button key={a} className={clsx("btn-icon", l.align === a && "bg-accent/30 text-white")} onClick={() => update((x) => void ((x as TextLayer).align = a), "align")}>
                    {a === "left" ? <AlignLeft size={15} /> : a === "center" ? <AlignCenter size={15} /> : <AlignRight size={15} />}
                  </button>
                ))}
                <button className={clsx("btn-icon font-serif italic", l.italic && "bg-accent/30 text-white")} onClick={() => update((x) => void ((x as TextLayer).italic = !l.italic), "italic")}>
                  I
                </button>
                <button className={clsx("btn-icon text-xs font-bold", l.uppercase && "bg-accent/30 text-white")} onClick={() => update((x) => void ((x as TextLayer).uppercase = !l.uppercase), "upper")} title="UPPERCASE">
                  AA
                </button>
              </div>
              <ColorField label="Colour" value={l.color} onChange={(v) => update((x) => void ((x as TextLayer).color = v), "color")} />
              <Toggle label="Gradient fill" checked={!!l.color2} onChange={(v) => update((x) => void ((x as TextLayer).color2 = v ? "#f59e0b" : null), "grad")} />
              {l.color2 && <ColorField label="Gradient bottom colour" value={l.color2} onChange={(v) => update((x) => void ((x as TextLayer).color2 = v), "color2")} />}
              <Slider label="Line spacing" min={0.7} max={2.5} step={0.05} value={l.lineHeight} onChange={(v) => update((x) => void ((x as TextLayer).lineHeight = v), "lh")} />
              <Slider label="Letter spacing" min={-5} max={40} step={0.5} value={l.letterSpacing} onChange={(v) => update((x) => void ((x as TextLayer).letterSpacing = v), "ls")} />
              <Toggle label="Outline" checked={!!l.stroke} onChange={(v) => update((x) => void ((x as TextLayer).stroke = v ? { color: "#000000", width: Math.max(2, l.size / 20) } : null), "stroke")} />
              {l.stroke && (
                <>
                  <ColorField label="Outline colour" value={l.stroke.color} onChange={(v) => update((x) => void ((x as TextLayer).stroke!.color = v), "stroke-c")} />
                  <Slider label="Outline width" min={0} max={Math.max(20, l.size / 4)} step={0.5} value={l.stroke.width} onChange={(v) => update((x) => void ((x as TextLayer).stroke!.width = v), "stroke-w")} />
                </>
              )}
              <Toggle label="Background box" checked={!!l.bg} onChange={(v) => update((x) => void ((x as TextLayer).bg = v ? { color: "#000000aa", padX: l.size * 0.4, padY: l.size * 0.2, radius: l.size * 0.2 } : null), "bgbox")} />
              {l.bg && (
                <>
                  <ColorField label="Box colour" value={l.bg.color} onChange={(v) => update((x) => void ((x as TextLayer).bg!.color = v), "bg-c")} />
                  <Slider label="Box padding" min={0} max={l.size * 1.5} value={l.bg.padX} onChange={(v) => update((x) => void (((x as TextLayer).bg!.padX = v), ((x as TextLayer).bg!.padY = v / 2)), "bg-p")} />
                  <Slider label="Box corner radius" min={0} max={l.size} value={l.bg.radius} onChange={(v) => update((x) => void ((x as TextLayer).bg!.radius = v), "bg-r")} />
                </>
              )}
            </>
          )}

          {l.type === "shape" && (
            <>
              <ColorField label="Fill" value={l.fill} onChange={(v) => update((x) => void ((x as typeof l).fill = v), "fill")} />
              <Toggle label="Gradient" checked={!!l.fill2} onChange={(v) => update((x) => void ((x as typeof l).fill2 = v ? "#000000" : null), "fill2t")} />
              {l.fill2 && (
                <>
                  <ColorField label="Second colour" value={l.fill2} onChange={(v) => update((x) => void ((x as typeof l).fill2 = v), "fill2")} />
                  <Slider label="Gradient angle" min={0} max={360} value={l.angle} onChange={(v) => update((x) => void ((x as typeof l).angle = v), "angle")} format={(v) => `${v}°`} />
                </>
              )}
              {l.shape === "rect" && <Slider label="Corner radius" min={0} max={Math.min(l.w, l.h) / 2} value={l.radius} onChange={(v) => update((x) => void ((x as typeof l).radius = v), "radius")} />}
              <Toggle label="Border" checked={!!l.stroke} onChange={(v) => update((x) => void ((x as typeof l).stroke = v ? { color: "#ffffff", width: 6 } : null), "stroke")} />
              {l.stroke && (
                <>
                  <ColorField label="Border colour" value={l.stroke.color} onChange={(v) => update((x) => void ((x as typeof l).stroke!.color = v), "stroke-c")} />
                  <Slider label="Border width" min={0} max={60} value={l.stroke.width} onChange={(v) => update((x) => void ((x as typeof l).stroke!.width = v), "stroke-w")} />
                </>
              )}
            </>
          )}

          {l.type === "icon" && (
            <>
              <Select label="Icon" value={l.icon} options={(Object.keys(ICONS) as IconName[]).map((k) => ({ value: k, label: ICONS[k].label }))} onChange={(v) => update((x) => void ((x as typeof l).icon = v), "icon")} />
              <ColorField label="Colour" value={l.color} onChange={(v) => update((x) => void ((x as typeof l).color = v), "color")} />
              <Slider label="Line thickness" min={0.5} max={4} step={0.1} value={l.strokeWidth} onChange={(v) => update((x) => void ((x as typeof l).strokeWidth = v), "sw")} />
              <ColorField label="Circle behind (optional)" value={l.bg || ""} allowNone onChange={(v) => update((x) => void ((x as typeof l).bg = v || null), "ibg")} />
            </>
          )}

          {l.type === "image" && (
            <>
              <div>
                <span className="label">Replace image</span>
                <div className="grid grid-cols-5 gap-1">
                  {images.map((m) => (
                    <button key={m.id} onClick={() => update((x) => void ((x as typeof l).mediaId = m.id), "img")} className={clsx("aspect-square overflow-hidden rounded border-2", l.mediaId === m.id ? "border-accent" : "border-transparent")}>
                      {m.thumbnail && <img src={m.thumbnail} alt="" className="h-full w-full object-cover" />}
                    </button>
                  ))}
                </div>
              </div>
              <Select
                label="Fit"
                value={l.fit}
                options={[
                  { value: "cover", label: "Fill the frame (crop)" },
                  { value: "contain", label: "Show whole image" },
                ]}
                onChange={(v) => update((x) => void ((x as typeof l).fit = v), "fit")}
              />
              <Toggle label="Circle crop" checked={l.mask === "circle"} onChange={(v) => update((x) => void ((x as typeof l).mask = v ? "circle" : "none"), "mask")} />
              {l.mask !== "circle" && <Slider label="Corner radius" min={0} max={Math.min(l.w, l.h) / 2} value={l.radius} onChange={(v) => update((x) => void ((x as typeof l).radius = v), "radius")} />}
              <Toggle label="Mirror" checked={!!l.flip} onChange={(v) => update((x) => void ((x as typeof l).flip = v), "flip")} />
              <Toggle label="Border" checked={!!l.border} onChange={(v) => update((x) => void ((x as typeof l).border = v ? { color: "#ffffff", width: 8 } : null), "border")} />
              {l.border && (
                <>
                  <ColorField label="Border colour" value={l.border.color} onChange={(v) => update((x) => void ((x as typeof l).border!.color = v), "border-c")} />
                  <Slider label="Border width" min={0} max={60} value={l.border.width} onChange={(v) => update((x) => void ((x as typeof l).border!.width = v), "border-w")} />
                </>
              )}
            </>
          )}
        </div>
      </Section>

      <Section title="Position & effects">
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <NumberField label="X" value={Math.round(l.x)} onChange={(v) => u("x", v)} />
            <NumberField label="Y" value={Math.round(l.y)} onChange={(v) => u("y", v)} />
            <NumberField label="Width" value={Math.round(l.w)} min={4} onChange={(v) => u("w", v)} />
            {l.type !== "text" && <NumberField label="Height" value={Math.round(l.h)} min={1} onChange={(v) => u("h", v)} />}
          </div>
          <Slider label="Rotation" min={-180} max={180} value={l.rotation} onChange={(v) => u("rotation", v)} format={(v) => `${Math.round(v)}°`} />
          <Slider label="Opacity" min={0} max={1} step={0.01} value={l.opacity} onChange={(v) => u("opacity", v)} format={(v) => `${Math.round(v * 100)}%`} />
          <Toggle label="Shadow" checked={!!l.shadow} onChange={(v) => u("shadow", v ? { color: "rgba(0,0,0,0.6)", blur: 24, x: 0, y: 8 } : null)} />
          {l.shadow && (
            <>
              <ColorField label="Shadow colour" value={l.shadow.color} onChange={(v) => update((x) => void (x.shadow!.color = v), "sh-c")} />
              <Slider label="Shadow blur" min={0} max={100} value={l.shadow.blur} onChange={(v) => update((x) => void (x.shadow!.blur = v), "sh-b")} />
              <Slider label="Shadow distance" min={-40} max={60} value={l.shadow.y} onChange={(v) => update((x) => void (x.shadow!.y = v), "sh-y")} />
            </>
          )}
        </div>
      </Section>
    </>
  );
}
