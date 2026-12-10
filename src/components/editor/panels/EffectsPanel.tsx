"use client";
import clsx from "clsx";
import { useEditor } from "@/lib/store";
import { EFFECTS } from "@/lib/engine/effects";
import { FILTER_PRESETS } from "@/lib/engine/filters";
import { addEffect, applyFilterAll } from "@/lib/actions";
import { projectDuration } from "@/lib/defaults";
import { PanelHeader, Section } from "../../ui";

export default function EffectsPanel() {
  const p = useEditor((s) => s.project)!;
  const selected = useEditor((s) => s.selected);
  const sel = p.clips.filter((c) => selected.includes(c.id) && (c.type === "video" || c.type === "image"));
  return (
    <div>
      <PanelHeader title="Effects & motion graphics" sub="Overlays are added on an effects track for the whole video" />
      <Section title="Overlay effects">
        <div className="grid grid-cols-2 gap-2">
          {EFFECTS.map((e) => (
            <button
              key={e.id}
              className="card p-2 text-left transition hover:border-accent"
              onClick={() => {
                const dur = projectDuration(p);
                addEffect(e.id, { effectColor: e.color, start: dur ? 0 : useEditor.getState().time, duration: dur || 5 });
              }}
            >
              <div className="mb-1 h-8 rounded" style={{ background: `radial-gradient(circle at 30% 40%, ${e.color}, transparent 60%), #0003` }} />
              <div className="text-xs font-medium">{e.label}</div>
              <div className="text-[10px] leading-tight text-muted">{e.desc}</div>
            </button>
          ))}
        </div>
      </Section>
      <Section title={sel.length ? `Color grade (${sel.length} selected)` : "Color grade (all clips)"}>
        <div className="grid grid-cols-3 gap-1.5">
          {FILTER_PRESETS.map((f) => (
            <button
              key={f.id}
              className={clsx("rounded border px-1 py-2 text-[10px]", "border-line bg-panel2 hover:border-accent")}
              onClick={() => {
                if (!sel.length) return applyFilterAll(f.id);
                useEditor.getState().mutate((d) => {
                  for (const c of d.clips) if (selected.includes(c.id)) c.adjust.preset = f.id;
                });
              }}
            >
              {f.label}
            </button>
          ))}
        </div>
      </Section>
      <p className="p-3 text-[11px] text-muted">Zoom/pan (Ken Burns), parallax, background blur and crop are in the right panel when a photo or video clip is selected.</p>
    </div>
  );
}
