"use client";
import { useEffect, useMemo, useState } from "react";
import clsx from "clsx";
import { ArrowLeft, Wand2, Music, Check, Upload, Printer, Loader2 } from "lucide-react";
import { useEditor } from "@/lib/store";
import { TEMPLATES, type TemplateDef } from "@/lib/templates";
import { applyTemplateById } from "@/lib/actions";
import { PanelHeader } from "../../ui";
import { useUploader } from "./MediaPanel";
import { VideoTemplateThumb } from "../VideoTemplateThumb";
import { findStock, importStock } from "@/lib/stock";
import { loadBrand } from "@/lib/design/templates";

export default function TemplatesPanel() {
  const req = useEditor((s) => s.templateRequest);
  const [tpl, setTpl] = useState<TemplateDef | null>(null);
  useEffect(() => {
    if (req) {
      setTpl(TEMPLATES.find((t) => t.id === req) || null);
      useEditor.setState({ templateRequest: null });
    }
  }, [req]);
  const cats = useMemo(() => [...new Set(TEMPLATES.map((t) => t.category))], []);
  const [cat, setCat] = useState("All");
  const pw = useEditor((s) => s.project?.width || 1080);
  const ph = useEditor((s) => s.project?.height || 1920);
  const shown = TEMPLATES.filter((t) => cat === "All" || t.category === cat);

  if (tpl) return <TemplateForm tpl={tpl} onBack={() => setTpl(null)} />;
  return (
    <div>
      <PanelHeader title="Templates" sub="Pick a style, add your photos, get a finished reel" />
      <div className="flex gap-1.5 overflow-x-auto px-3 pt-3 pb-1">
        {["All", ...cats].map((c) => (
          <button key={c} onClick={() => setCat(c)} className={clsx("shrink-0 rounded-full px-3 py-1.5 text-xs", cat === c ? "bg-accent text-white" : "bg-panel2 text-muted hover:text-white")}>
            {c}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2 p-3">
        {shown.map((t) => (
          <button key={t.id} onClick={() => setTpl(t)} className="overflow-hidden rounded-lg border border-line text-left transition hover:border-accent active:scale-[0.98]">
            <div className="relative">
              <VideoTemplateThumb t={t} width={pw} height={ph} />
              {t.stock && <span className="absolute left-1.5 top-1.5 flex items-center gap-1 rounded bg-black/70 px-1.5 py-0.5 text-[9px] text-amber-300"><Printer size={9} /> PRINTING</span>}
            </div>
            <div className="bg-panel2 p-2">
              <div className="text-xs font-semibold leading-tight text-white">{t.name}</div>
              <div className="mt-0.5 text-[10px] leading-snug text-muted">{t.desc}</div>
            </div>
          </button>
        ))}
      </div>
      <p className="px-3 pb-4 text-[11px] text-muted">{cats.length} categories · every template is fully editable on the timeline afterwards.</p>
    </div>
  );
}

function TemplateForm({ tpl, onBack }: { tpl: TemplateDef; onBack: () => void }) {
  const media = useEditor((s) => s.media);
  const [fields, setFields] = useState<Record<string, string>>(() => {
    // pre-fill business name and phone from the brand saved in the Design studio
    const b = loadBrand();
    const isDefault = b.business === "Your Business";
    return Object.fromEntries(
      tpl.fields.map((f) => {
        if (!isDefault && f.key === "brand") return [f.key, b.business];
        if (!isDefault && f.key === "cta" && b.phone) return [f.key, f.default.replace(/0300[- ]?1234567/, b.phone)];
        return [f.key, f.default];
      }),
    );
  });
  const [stockBusy, setStockBusy] = useState(false);
  async function addStockPhotos() {
    setStockBusy(true);
    try {
      const ids: string[] = [];
      for (const part of tpl.stock || []) {
        const s = await findStock(part);
        if (s) ids.push((await importStock(s)).id);
      }
      if (!ids.length) useEditor.getState().notify("No stock downloaded yet – run “npm run stock” once (see Media → Printing stock)", "error");
      setPicked((p) => [...p, ...ids.filter((id) => !p.includes(id))]);
    } catch (e) {
      useEditor.getState().notify((e as Error).message, "error");
    } finally {
      setStockBusy(false);
    }
  }
  const [picked, setPicked] = useState<string[]>([]);
  const [music, setMusic] = useState<string>("");
  const { upload, uploads } = useUploader();
  const visual = media.filter((m) => m.kind !== "audio");
  const audio = media.filter((m) => m.kind === "audio");

  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  function generate() {
    const list = picked.map((id) => media.find((m) => m.id === id)!).filter(Boolean);
    const mus = audio.find((a) => a.id === music);
    const hasClips = (useEditor.getState().project?.clips.length || 0) > 0;
    if (hasClips && !confirm("This replaces the current timeline (you can undo with Ctrl+Z). Continue?")) return;
    try {
      applyTemplateById(tpl.id, mus ? [...list, mus] : list, fields);
    } catch (e) {
      useEditor.getState().notify((e as Error).message, "error");
    }
  }

  return (
    <div>
      <div className="flex items-center gap-2 border-b border-line px-3 py-3">
        <button className="btn-icon h-7 w-7" onClick={onBack}>
          <ArrowLeft size={16} />
        </button>
        <div>
          <h2 className="text-sm font-semibold">{tpl.name}</h2>
          <p className="text-[11px] text-muted">{tpl.desc}</p>
        </div>
      </div>
      <div className="space-y-4 p-3">
        {tpl.fields.map((f) => (
          <label key={f.key} className="block">
            <span className="label">{f.label}</span>
            {f.multiline ? (
              <textarea dir="auto" className="field min-h-[80px]" value={fields[f.key]} onChange={(e) => setFields({ ...fields, [f.key]: e.target.value })} />
            ) : (
              <input dir="auto" className="field" value={fields[f.key]} onChange={(e) => setFields({ ...fields, [f.key]: e.target.value })} />
            )}
          </label>
        ))}

        <div>
          <div className="mb-1 flex items-center justify-between">
            <span className="label !mb-0">
              Your photos / videos ({picked.length} selected{tpl.minMedia > 1 ? `, ${tpl.minMedia}+ recommended` : ""})
            </span>
            <div className="flex gap-2 text-[11px]">
              <button className="text-accent hover:underline" onClick={() => setPicked([...visual].reverse().map((m) => m.id))}>
                All
              </button>
              <button className="text-muted hover:underline" onClick={() => setPicked([])}>
                None
              </button>
            </div>
          </div>
          <div className="grid grid-cols-4 gap-1.5">
            {[...visual].reverse().map((m) => {
              const idx = picked.indexOf(m.id);
              return (
                <button key={m.id} onClick={() => toggle(m.id)} className={clsx("relative aspect-square overflow-hidden rounded border-2", idx >= 0 ? "border-accent" : "border-transparent opacity-70 hover:opacity-100")}>
                  {m.thumbnail && <img src={m.thumbnail} alt="" className="h-full w-full object-cover" />}
                  {idx >= 0 && <span className="absolute left-0.5 top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-accent text-[9px] font-bold">{idx + 1}</span>}
                </button>
              );
            })}
            <label className="flex aspect-square cursor-pointer flex-col items-center justify-center rounded border-2 border-dashed border-line text-[10px] text-muted hover:border-accent">
              <Upload size={14} />
              Upload
              <input
                type="file"
                multiple
                accept="image/*,video/*"
                className="hidden"
                onChange={async (e) => {
                  if (!e.target.files) return;
                  const res = await upload(e.target.files);
                  setPicked((p) => [...p, ...res.map((r) => r.id)]);
                }}
              />
            </label>
          </div>
          {uploads.length > 0 && <p className="mt-1 text-[11px] text-muted">Uploading {uploads.length} file(s)…</p>}
          {tpl.stock && (
            <button className="btn-ghost mt-2 w-full" disabled={stockBusy} onClick={() => void addStockPhotos()}>
              {stockBusy ? <Loader2 size={14} className="animate-spin" /> : <Printer size={14} />} Use free printing-press photos
            </button>
          )}
          <p className="mt-1 text-[11px] text-muted">Click in the order you want them to appear.</p>
        </div>

        <label className="block">
          <span className="label flex items-center gap-1">
            <Music size={11} /> Background music (optional) – tip: {tpl.musicTip}
          </span>
          <select className="field" value={music} onChange={(e) => setMusic(e.target.value)}>
            <option value="">No music</option>
            {audio.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </label>

        <button className="btn-primary w-full py-2.5" disabled={!picked.length} onClick={generate}>
          <Wand2 size={16} /> Generate video
        </button>
        {!visual.length && <p className="text-center text-xs text-muted">Upload photos or videos to get started.</p>}
        <div className="rounded-md bg-panel2 p-2 text-[11px] text-muted">
          <Check size={11} className="mr-1 inline text-emerald-400" />
          Includes: {tpl.intro ? (tpl.intro.three ? "3D title intro, " : "animated title, ") : ""}
          {tpl.transitions.join(" / ")} transitions, “{tpl.filter}” grade{tpl.overlays.length ? `, ${tpl.overlays.map((o) => o.effect.replace("particles-", "")).join(", ")}` : ""}.
        </div>
      </div>
    </div>
  );
}
