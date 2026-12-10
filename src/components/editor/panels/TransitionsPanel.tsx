"use client";
import { useState } from "react";
import clsx from "clsx";
import { useEditor, updateClip } from "@/lib/store";
import { applyTransitionAll } from "@/lib/actions";
import type { TransitionType } from "@/lib/types";
import { PanelHeader, Slider } from "../../ui";

export const TRANSITIONS: { id: TransitionType; label: string; icon: string }[] = [
  { id: "none", label: "None (cut)", icon: "▮▮" },
  { id: "fade", label: "Crossfade", icon: "◐" },
  { id: "fade-black", label: "Dip to black", icon: "■" },
  { id: "fade-white", label: "Dip to white", icon: "□" },
  { id: "slide-left", label: "Slide left", icon: "⇠" },
  { id: "slide-right", label: "Slide right", icon: "⇢" },
  { id: "slide-up", label: "Slide up", icon: "⇡" },
  { id: "slide-down", label: "Slide down", icon: "⇣" },
  { id: "zoom-in", label: "Zoom in", icon: "⊕" },
  { id: "zoom-out", label: "Zoom out", icon: "⊖" },
  { id: "wipe-left", label: "Wipe left", icon: "◧" },
  { id: "wipe-right", label: "Wipe right", icon: "◨" },
  { id: "circle", label: "Circle reveal", icon: "◯" },
  { id: "blur", label: "Blur dissolve", icon: "≋" },
  { id: "spin", label: "Spin", icon: "↻" },
  { id: "flip-3d", label: "3D flip", icon: "⟲" },
  { id: "cube-3d", label: "3D cube", icon: "⬚" },
  { id: "glitch", label: "Glitch", icon: "▚" },
  { id: "flash", label: "Flash", icon: "✦" },
];

export default function TransitionsPanel() {
  const project = useEditor((s) => s.project)!;
  const selected = useEditor((s) => s.selected);
  const [dur, setDur] = useState(0.6);
  const targets = project.clips.filter((c) => selected.includes(c.id) && (c.type === "video" || c.type === "image" || c.type === "text" || c.type === "three"));
  const current = targets[0]?.transitionIn.type;

  const apply = (t: TransitionType) => {
    if (!targets.length) {
      applyTransitionAll(t, dur);
      useEditor.getState().notify(`Applied “${t}” between all clips`, "ok");
      return;
    }
    useEditor.getState().mutate((d) => {
      for (const c of d.clips) if (selected.includes(c.id)) c.transitionIn = { type: t, duration: Math.min(dur, c.duration) };
    });
  };

  return (
    <div>
      <PanelHeader title="Transitions" sub={targets.length ? `Applies to the start of ${targets.length} selected clip(s)` : "Nothing selected: applies between all clips on video tracks"} />
      <div className="p-3">
        <Slider label="Duration" min={0.1} max={2} step={0.05} value={dur} format={(v) => v.toFixed(2) + "s"} onChange={setDur} />
      </div>
      <div className="grid grid-cols-3 gap-2 px-3 pb-3">
        {TRANSITIONS.map((t) => (
          <button
            key={t.id}
            onClick={() => apply(t.id)}
            className={clsx("card flex flex-col items-center gap-1 py-3 transition hover:border-accent", current === t.id && "border-accent bg-accent/15")}
          >
            <span className="text-xl">{t.icon}</span>
            <span className="text-[10px] text-muted">{t.label}</span>
          </button>
        ))}
      </div>
      <p className="px-3 pb-4 text-[11px] text-muted">
        Transitions blend from the previous clip on the same track. Place clips back-to-back (snapping helps) for seamless transitions.
      </p>
    </div>
  );
}

export { updateClip };
