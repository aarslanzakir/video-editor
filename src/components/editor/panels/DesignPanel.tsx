"use client";
import { useMemo, useState } from "react";
import { Play, Flag, Pencil, ImagePlus, Trash2 } from "lucide-react";
import { useEditor } from "@/lib/store";
import type { MediaItem } from "@/lib/types";
import type { DesignPurpose } from "@/lib/design/types";
import { DESIGN_TEMPLATES, blankDesign, loadBrand } from "@/lib/design/templates";
import { placeDesign } from "@/lib/design/actions";
import { PanelHeader, Select } from "../../ui";
import { TemplateThumb } from "@/components/design/TemplateThumb";

/** Open the Design studio at the project's size, optionally starting from a template. */
export function openNewDesign(purpose: DesignPurpose, templateId?: string) {
  const p = useEditor.getState().project!;
  const tpl = templateId ? DESIGN_TEMPLATES.find((t) => t.id === templateId) : undefined;
  const design = tpl ? tpl.build(p.width, p.height, loadBrand()) : blankDesign(p.width, p.height, purpose === "poster" ? "Poster" : "Untitled design");
  useEditor.getState().openDesigner({ design, purpose, replaces: null });
}

export default function DesignPanel() {
  const media = useEditor((s) => s.media);
  const pw = useEditor((s) => s.project?.width || 1080);
  const ph = useEditor((s) => s.project?.height || 1920);
  const brand = useMemo(() => loadBrand(), []);
  const designs = media.filter((m) => m.kind === "image" && m.design);
  const [dur, setDur] = useState("3");
  const [mode, setMode] = useState<"insert" | "overlay">("insert");

  const place = (m: MediaItem, purpose: "intro" | "outro") => {
    placeDesign(m, purpose, { duration: +dur, mode });
    useEditor.getState().notify(purpose === "intro" ? "Splash screen added at the start" : "End screen added at the end", "ok");
  };
  const remove = async (m: MediaItem) => {
    if (useEditor.getState().project?.clips.some((c) => c.mediaId === m.id)) {
      useEditor.getState().notify("This design is used in the timeline – delete those clips first", "error");
      return;
    }
    if (!window.confirm(`Delete "${m.name}"?`)) return;
    await fetch(`/api/media/${m.id}`, { method: "DELETE" });
    useEditor.getState().removeMedia(m.id);
  };

  return (
    <div>
      <PanelHeader title="Design studio" sub="Make splash screens, end screens and posters, then add them to your video" />
      <div className="space-y-4 p-3">
        <div className="grid grid-cols-2 gap-2">
          <button className="btn-primary py-2.5" onClick={() => openNewDesign("intro", "print-hero")}>
            <Play size={15} /> Splash screen
          </button>
          <button className="btn-primary py-2.5" onClick={() => openNewDesign("outro", "contact-card")}>
            <Flag size={15} /> End screen
          </button>
          <button className="btn-ghost col-span-2" onClick={() => openNewDesign("poster")}>
            <ImagePlus size={15} /> Blank poster / image
          </button>
        </div>

        {(["intro", "outro"] as const).map((purpose) => (
          <div key={purpose}>
            <div className="label">{purpose === "intro" ? "Splash templates" : "End-screen templates"}</div>
            <div className="grid grid-cols-3 gap-2">
              {DESIGN_TEMPLATES.filter((t) => t.purpose === purpose).map((t) => (
                <button key={t.id} title={t.name} onClick={() => openNewDesign(purpose, t.id)} className="relative overflow-hidden rounded-lg border border-line text-left transition hover:border-accent active:scale-[0.98]">
                  <TemplateThumb t={t} width={pw} height={ph} brand={brand} />
                  {t.photo && <span className="absolute left-1 top-1 rounded bg-black/70 px-1 text-[9px] text-amber-300">PHOTO</span>}
                  <div className="truncate px-1.5 py-1 text-[10px] text-gray-300">{t.name}</div>
                </button>
              ))}
            </div>
          </div>
        ))}

        <div>
          <div className="label">Your designs</div>
          {designs.length > 0 && (
            <div className="mb-2 grid grid-cols-2 gap-2">
              <Select
                label="Show for"
                value={dur}
                options={["2", "3", "4", "5", "6", "8"].map((s) => ({ value: s, label: `${s} seconds` }))}
                onChange={setDur}
              />
              <Select
                label="Placement"
                value={mode}
                options={[
                  { value: "insert", label: "Insert (video moves later)" },
                  { value: "overlay", label: "Overlay (cover the video)" },
                ]}
                onChange={(v) => setMode(v as "insert" | "overlay")}
              />
            </div>
          )}
          <div className="space-y-2">
            {designs.map((m) => (
              <div key={m.id} className="card flex gap-2 p-2">
                <button className="checker h-20 w-14 shrink-0 overflow-hidden rounded" title="Edit" onClick={() => useEditor.getState().openDesigner({ design: m.design!, purpose: "poster", replaces: m.id })}>
                  {m.thumbnail && <img src={m.thumbnail} alt="" className="h-full w-full object-cover" />}
                </button>
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <div className="truncate text-xs font-medium text-gray-200">{m.name}</div>
                  <div className="flex flex-wrap gap-1">
                    <button className="btn-ghost px-2 py-1 text-[11px]" onClick={() => useEditor.getState().openDesigner({ design: m.design!, purpose: "poster", replaces: m.id })}>
                      <Pencil size={12} /> Edit
                    </button>
                    <button className="btn-ghost px-2 py-1 text-[11px]" onClick={() => place(m, "intro")}>
                      <Play size={12} /> Intro
                    </button>
                    <button className="btn-ghost px-2 py-1 text-[11px]" onClick={() => place(m, "outro")}>
                      <Flag size={12} /> End
                    </button>
                    <button className="btn-icon h-6 w-6 hover:text-red-400" title="Delete" onClick={() => void remove(m)}>
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>
              </div>
            ))}
            {!designs.length && <p className="text-xs text-muted">Designs you save appear here. They are also in Media, ready to drag onto the timeline.</p>}
          </div>
        </div>
      </div>
    </div>
  );
}
