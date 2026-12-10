"use client";
import { useState } from "react";
import clsx from "clsx";
import { Box } from "lucide-react";
import { useEditor } from "@/lib/store";
import { THREE_PRESETS } from "@/lib/engine/three";
import { addThree } from "@/lib/actions";
import { defaultTextStyle } from "@/lib/defaults";
import { FONT_OPTIONS } from "@/lib/fontRegistry";
import type { ThreeType } from "@/lib/types";
import { PanelHeader, ColorField } from "../../ui";

export default function ThreePanel() {
  const media = useEditor((s) => s.media);
  const images = media.filter((m) => m.kind === "image");
  const [preset, setPreset] = useState<ThreeType>("3d-title");
  const [text, setText] = useState("Your Name");
  const [font, setFont] = useState("anton");
  const [c1, setC1] = useState("#ffffff");
  const [c2, setC2] = useState("#f5c76b");
  const [depth, setDepth] = useState("#4a2a00");
  const [imgs, setImgs] = useState<string[]>([]);
  const def = THREE_PRESETS.find((p) => p.id === preset)!;

  return (
    <div>
      <PanelHeader title="3D animations" sub="Real-time WebGL (Three.js) – rendered into your export" />
      <div className="grid grid-cols-2 gap-2 p-3">
        {THREE_PRESETS.map((p) => (
          <button key={p.id} onClick={() => setPreset(p.id)} className={clsx("card p-2 text-left transition", preset === p.id ? "border-accent bg-accent/15" : "hover:border-muted")}>
            <Box size={16} className="mb-1 text-amber-400" />
            <div className="text-xs font-medium">{p.label}</div>
            <div className="text-[10px] leading-tight text-muted">{p.desc}</div>
          </button>
        ))}
      </div>
      <div className="space-y-3 px-3 pb-4">
        {def.hasText && (
          <>
            <label className="block">
              <span className="label">Text</span>
              <input className="field" value={text} onChange={(e) => setText(e.target.value)} />
            </label>
            <label className="block">
              <span className="label">Font</span>
              <select className="field" value={font} onChange={(e) => setFont(e.target.value)}>
                {FONT_OPTIONS.map((f) => (
                  <option key={f.key} value={f.key}>
                    {f.label}
                  </option>
                ))}
              </select>
            </label>
            <div className="grid grid-cols-3 gap-2">
              <ColorField label="Top" value={c1} onChange={setC1} />
              <ColorField label="Bottom" value={c2} onChange={setC2} />
              <ColorField label="Depth" value={depth} onChange={setDepth} />
            </div>
          </>
        )}
        {!def.hasText && <ColorField label="Color" value={c2} onChange={setC2} />}
        {def.needsImages && (
          <div>
            <span className="label">Pick images ({imgs.length})</span>
            {images.length === 0 && <p className="text-xs text-muted">Upload images in the Media panel first.</p>}
            <div className="grid grid-cols-4 gap-1">
              {images.map((m) => (
                <button
                  key={m.id}
                  onClick={() => setImgs((s) => (s.includes(m.id) ? s.filter((x) => x !== m.id) : [...s, m.id]))}
                  className={clsx("aspect-square overflow-hidden rounded border-2", imgs.includes(m.id) ? "border-accent" : "border-transparent opacity-60")}
                >
                  {m.thumbnail && <img src={m.thumbnail} alt="" className="h-full w-full object-cover" />}
                </button>
              ))}
            </div>
          </div>
        )}
        <button
          className="btn-primary w-full py-2"
          disabled={def.needsImages && !imgs.length}
          onClick={() =>
            addThree(preset, def.hasText ? text : "", {
              textStyle: defaultTextStyle({ font, size: 130, color: c1, gradient: c2 }),
              threeColor: c2,
              threeColor2: depth,
              threeMediaIds: imgs,
              duration: 4,
            })
          }
        >
          Add 3D animation at playhead
        </button>
      </div>
    </div>
  );
}
