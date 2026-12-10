"use client";
import type { Draft } from "immer";
import clsx from "clsx";
import { FlipHorizontal, RotateCcw, Trash2 } from "lucide-react";
import { useEditor, updateClip, deleteClips } from "@/lib/store";
import type { Clip, MotionType, TextAnimIn, TextAnimLoop, TextAnimOut, TextVariant, TransitionType, CaptionStyle, TextStyle } from "@/lib/types";
import { FILTER_PRESETS } from "@/lib/engine/filters";
import { EFFECTS } from "@/lib/engine/effects";
import { THREE_PRESETS } from "@/lib/engine/three";
import { FONT_OPTIONS } from "@/lib/fontRegistry";
import { defaultAdjust } from "@/lib/defaults";
import { redistributeWords } from "@/lib/captions";
import { learnWord } from "@/lib/captions/romanUrdu";
import { Section, Slider, Select, ColorField, Toggle, NumberField } from "../ui";
import { TRANSITIONS } from "./panels/TransitionsPanel";

const MOTIONS: { value: MotionType; label: string }[] = [
  { value: "none", label: "None" },
  { value: "zoom-in", label: "Zoom in (Ken Burns)" },
  { value: "zoom-out", label: "Zoom out" },
  { value: "pan-left", label: "Pan left" },
  { value: "pan-right", label: "Pan right" },
  { value: "pan-up", label: "Pan up" },
  { value: "pan-down", label: "Pan down" },
  { value: "rotate-zoom", label: "Rotate + zoom" },
  { value: "parallax", label: "Parallax (2.5D)" },
];
const ANIM_IN: TextAnimIn[] = ["none", "fade", "pop", "slide-up", "slide-down", "slide-left", "typewriter", "letters", "blur-in", "bounce", "zoom-out"];
const ANIM_OUT: TextAnimOut[] = ["none", "fade", "slide-up", "slide-down", "pop", "blur-out", "zoom-in"];
const ANIM_LOOP: TextAnimLoop[] = ["none", "float", "pulse", "glow", "shake", "wave"];
const VARIANTS: { value: TextVariant; label: string }[] = [
  { value: "plain", label: "Plain" },
  { value: "title-card", label: "Title card" },
  { value: "lower-third", label: "Lower third" },
  { value: "badge", label: "Badge / pill" },
  { value: "news-ticker", label: "News ticker" },
];
const BLENDS = ["normal", "screen", "multiply", "overlay", "soft-light", "lighten", "darken", "color-dodge", "difference"];

const opt = <T extends string>(arr: readonly T[]) => arr.map((v) => ({ value: v, label: v }));

export default function Inspector() {
  const project = useEditor((s) => s.project)!;
  const selected = useEditor((s) => s.selected);
  const media = useEditor((s) => s.media);
  const clip = selected.length === 1 ? project.clips.find((c) => c.id === selected[0]) : undefined;
  const st = useEditor.getState;

  if (!clip) return <ProjectSettings multi={selected.length} />;

  const set = (fn: (c: Draft<Clip>) => void, history = true) => updateClip(clip.id, fn, history);
  const begin = () => st().checkpoint();
  const live = (fn: (c: Draft<Clip>) => void) => set(fn, false);
  const m = clip.mediaId ? media.find((x) => x.id === clip.mediaId) : undefined;
  const isMedia = clip.type === "video" || clip.type === "image";
  const track = project.tracks.find((t) => t.id === clip.trackId);

  return (
    <div className="text-sm">
      <div className="flex items-center gap-2 border-b border-line px-3 py-2.5">
        <span className="rounded bg-accent/20 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-accent">{clip.type}</span>
        <input className="min-w-0 flex-1 bg-transparent font-medium outline-none" value={clip.name} onChange={(e) => set((c) => void (c.name = e.target.value), false)} />
        <button className="btn-icon h-7 w-7" title="Delete clip" onClick={() => deleteClips([clip.id])}>
          <Trash2 size={14} />
        </button>
      </div>

      <Section title="Timing">
        <div className="grid grid-cols-2 gap-2">
          <NumberField label="Start" suffix="s" step={0.1} min={0} value={clip.start} onChange={(v) => set((c) => void (c.start = Math.max(0, v)))} />
          <NumberField
            label="Duration"
            suffix="s"
            step={0.1}
            min={0.1}
            value={clip.duration}
            onChange={(v) =>
              set((c) => {
                let d = Math.max(0.1, v);
                if (m && (c.type === "video" || c.type === "audio") && m.duration) d = Math.min(d, (m.duration - c.in) / c.speed);
                c.duration = d;
              })
            }
          />
        </div>
        {(clip.type === "video" || clip.type === "audio") && (
          <>
            <Slider
              label="Speed"
              min={0.25}
              max={4}
              step={0.05}
              value={clip.speed}
              format={(v) => v.toFixed(2) + "x"}
              onStart={begin}
              onChange={(v) =>
                live((c) => {
                  // keep the same source range: duration scales inversely with speed
                  const src = c.duration * c.speed;
                  c.speed = v;
                  c.duration = Math.max(0.1, src / v);
                })
              }
            />
            <div className="flex flex-wrap gap-1">
              {[0.5, 1, 1.5, 2, 3].map((s) => (
                <button
                  key={s}
                  className={clsx("btn-ghost px-2 py-0.5 text-xs", clip.speed === s && "ring-1 ring-accent")}
                  onClick={() =>
                    set((c) => {
                      const src = c.duration * c.speed;
                      c.speed = s;
                      c.duration = Math.max(0.1, src / s);
                    })
                  }
                >
                  {s}x
                </button>
              ))}
            </div>
          </>
        )}
        <div className="grid grid-cols-2 gap-2">
          <Slider label="Fade in" min={0} max={Math.min(5, clip.duration / 2)} step={0.05} value={clip.fadeIn} format={(v) => v.toFixed(2) + "s"} onStart={begin} onChange={(v) => live((c) => void (c.fadeIn = v))} />
          <Slider label="Fade out" min={0} max={Math.min(5, clip.duration / 2)} step={0.05} value={clip.fadeOut} format={(v) => v.toFixed(2) + "s"} onStart={begin} onChange={(v) => live((c) => void (c.fadeOut = v))} />
        </div>
      </Section>

      {(clip.type === "video" || clip.type === "audio") && (
        <Section title="Audio">
          <Slider label="Volume" min={0} max={2} step={0.01} value={clip.volume} format={(v) => Math.round(v * 100) + "%"} onStart={begin} onChange={(v) => live((c) => void (c.volume = v))} />
          <Toggle label="Mute this clip" checked={!!clip.muted} onChange={(v) => set((c) => void (c.muted = v))} />
          {track?.kind === "audio" && (
            <Select
              label="Track role"
              value={track.role || "music"}
              options={[
                { value: "music", label: "Music (ducks under voice)" },
                { value: "voiceover", label: "Voiceover (triggers ducking)" },
                { value: "sfx", label: "Sound effect" },
              ]}
              onChange={(v) =>
                st().mutate((d) => {
                  const t = d.tracks.find((x) => x.id === track.id);
                  if (t) t.role = v;
                })
              }
            />
          )}
        </Section>
      )}

      {(isMedia || clip.type === "text" || clip.type === "three" || clip.type === "caption") && (
        <Section title="Transform">
          <div className="grid grid-cols-2 gap-2">
            <NumberField label="X" step={1} value={clip.transform.x} onChange={(v) => set((c) => void (c.transform.x = v))} />
            <NumberField label="Y" step={1} value={clip.transform.y} onChange={(v) => set((c) => void (c.transform.y = v))} />
          </div>
          <Slider label="Scale" min={0.05} max={4} step={0.01} value={clip.transform.scale} format={(v) => Math.round(v * 100) + "%"} onStart={begin} onChange={(v) => live((c) => void (c.transform.scale = v))} />
          <Slider label="Rotation" min={-180} max={180} value={clip.transform.rotation} format={(v) => v + "°"} onStart={begin} onChange={(v) => live((c) => void (c.transform.rotation = v))} />
          <Slider label="Opacity" min={0} max={1} step={0.01} value={clip.transform.opacity} format={(v) => Math.round(v * 100) + "%"} onStart={begin} onChange={(v) => live((c) => void (c.transform.opacity = v))} />
          <div className="flex gap-2">
            <button className="btn-ghost flex-1 text-xs" onClick={() => set((c) => void (c.transform.flipX = !c.transform.flipX))}>
              <FlipHorizontal size={13} /> Flip
            </button>
            <button className="btn-ghost flex-1 text-xs" onClick={() => set((c) => void (c.transform = { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1, flipX: false }))}>
              <RotateCcw size={13} /> Reset
            </button>
          </div>
          <p className="text-[11px] text-muted">Tip: drag on the preview to move · Shift+drag to scale · Alt+drag to rotate.</p>
        </Section>
      )}

      {isMedia && (
        <>
          <Section title="Fit & Crop">
            <Select label="Fit" value={clip.fit} options={[{ value: "cover", label: "Fill frame (crop)" }, { value: "contain", label: "Fit inside (letterbox)" }]} onChange={(v) => set((c) => void (c.fit = v))} />
            <Toggle label="Background blur fill" checked={clip.bgBlur} onChange={(v) => set((c) => void ((c.bgBlur = v), v && (c.fit = "contain")))} />
            {(["left", "right", "top", "bottom"] as const).map((k) => (
              <Slider key={k} label={`Crop ${k}`} min={0} max={0.45} step={0.005} value={clip.crop[k]} format={(v) => Math.round(v * 100) + "%"} onStart={begin} onChange={(v) => live((c) => void (c.crop[k] = v))} />
            ))}
          </Section>
          <Section title="Motion (zoom & pan)">
            <Select label="Effect" value={clip.motion.type} options={MOTIONS} onChange={(v) => set((c) => void (c.motion.type = v))} />
            {clip.motion.type !== "none" && <Slider label="Intensity" min={0} max={1} step={0.01} value={clip.motion.intensity} onStart={begin} onChange={(v) => live((c) => void (c.motion.intensity = v))} />}
          </Section>
          <Section title="Filters & Color">
            <div className="grid grid-cols-3 gap-1.5">
              {FILTER_PRESETS.map((f) => (
                <button
                  key={f.id}
                  className={clsx("rounded border px-1 py-1.5 text-[10px]", clip.adjust.preset === f.id ? "border-accent bg-accent/20" : "border-line bg-panel2 hover:border-muted")}
                  onClick={() => set((c) => void (c.adjust.preset = f.id))}
                >
                  {f.label}
                </button>
              ))}
            </div>
            {(
              [
                ["brightness", "Brightness", -100, 100],
                ["contrast", "Contrast", -100, 100],
                ["saturation", "Saturation", -100, 100],
                ["temperature", "Temperature", -100, 100],
                ["tint", "Tint", -100, 100],
                ["hue", "Hue", -180, 180],
                ["vignette", "Vignette", 0, 100],
                ["grain", "Grain", 0, 100],
                ["blur", "Blur", 0, 40],
              ] as const
            ).map(([k, l, mn, mx]) => (
              <Slider key={k} label={l} min={mn} max={mx} value={clip.adjust[k]} onStart={begin} onChange={(v) => live((c) => void ((c.adjust as any)[k] = v))} />
            ))}
            <button className="btn-ghost w-full text-xs" onClick={() => set((c) => void (c.adjust = defaultAdjust()))}>
              <RotateCcw size={13} /> Reset color
            </button>
          </Section>
        </>
      )}

      {(isMedia || clip.type === "text" || clip.type === "three") && (
        <Section title="Transition in" defaultOpen={clip.transitionIn.type !== "none"}>
          <Select label="Type" value={clip.transitionIn.type} options={TRANSITIONS.map((t) => ({ value: t.id, label: t.label }))} onChange={(v) => set((c) => void (c.transitionIn.type = v as TransitionType))} />
          <Slider label="Duration" min={0.1} max={Math.max(0.2, Math.min(3, clip.duration))} step={0.05} value={clip.transitionIn.duration} format={(v) => v.toFixed(2) + "s"} onStart={begin} onChange={(v) => live((c) => void (c.transitionIn.duration = v))} />
          <p className="text-[11px] text-muted">Blends from the clip directly before this one on the same track.</p>
        </Section>
      )}

      {(clip.type === "text" || clip.type === "three") && clip.textStyle && (
        <>
          <Section title="Text">
            <textarea dir="auto" className="field min-h-[70px]" value={clip.text} onChange={(e) => set((c) => void ((c.text = e.target.value), (c.name = e.target.value.slice(0, 24))), false)} />
            {clip.type === "text" && <Select label="Style" value={clip.variant || "plain"} options={VARIANTS} onChange={(v) => set((c) => void (c.variant = v))} />}
            {(clip.variant && clip.variant !== "plain") && <ColorField label="Accent color" value={clip.accentColor || "#7C3AED"} onChange={(v) => set((c) => void (c.accentColor = v), false)} />}
          </Section>
          <TextStyleEditor style={clip.textStyle} begin={begin} onChange={(fn, h) => set((c) => fn(c.textStyle!), h)} />
        </>
      )}

      {clip.type === "text" && clip.textAnim && (
        <Section title="Animation">
          <div className="grid grid-cols-2 gap-2">
            <Select label="In" value={clip.textAnim.in} options={opt(ANIM_IN)} onChange={(v) => set((c) => void (c.textAnim!.in = v))} />
            <Select label="Out" value={clip.textAnim.out} options={opt(ANIM_OUT)} onChange={(v) => set((c) => void (c.textAnim!.out = v))} />
          </div>
          <Select label="Loop" value={clip.textAnim.loop} options={opt(ANIM_LOOP)} onChange={(v) => set((c) => void (c.textAnim!.loop = v))} />
          <div className="grid grid-cols-2 gap-2">
            <Slider label="In time" min={0.1} max={3} step={0.05} value={clip.textAnim.inDuration} onStart={begin} onChange={(v) => live((c) => void (c.textAnim!.inDuration = v))} />
            <Slider label="Out time" min={0.1} max={3} step={0.05} value={clip.textAnim.outDuration} onStart={begin} onChange={(v) => live((c) => void (c.textAnim!.outDuration = v))} />
          </div>
        </Section>
      )}

      {clip.type === "three" && (
        <Section title="3D settings">
          <Select label="Preset" value={clip.three!} options={THREE_PRESETS.map((p) => ({ value: p.id, label: p.label }))} onChange={(v) => set((c) => void (c.three = v))} />
          <div className="grid grid-cols-2 gap-2">
            <ColorField label="Color" value={clip.threeColor || "#d4af37"} onChange={(v) => set((c) => void (c.threeColor = v), false)} />
            <ColorField label="Depth / 2nd" value={clip.threeColor2 || "#3b1d00"} onChange={(v) => set((c) => void (c.threeColor2 = v), false)} />
          </div>
          {THREE_PRESETS.find((p) => p.id === clip.three)?.needsImages && (
            <div>
              <span className="label">Images (click to toggle)</span>
              <div className="grid grid-cols-4 gap-1">
                {media
                  .filter((x) => x.kind === "image")
                  .map((x) => {
                    const on = clip.threeMediaIds?.includes(x.id);
                    return (
                      <button
                        key={x.id}
                        className={clsx("aspect-square overflow-hidden rounded border-2", on ? "border-accent" : "border-transparent opacity-60")}
                        onClick={() =>
                          set((c) => {
                            const ids = c.threeMediaIds || [];
                            c.threeMediaIds = on ? ids.filter((i) => i !== x.id) : [...ids, x.id];
                          })
                        }
                      >
                        {x.thumbnail && <img src={x.thumbnail} alt="" className="h-full w-full object-cover" />}
                      </button>
                    );
                  })}
              </div>
            </div>
          )}
        </Section>
      )}

      {clip.type === "effect" && (
        <Section title="Effect">
          <Select label="Type" value={clip.effect!} options={EFFECTS.map((e) => ({ value: e.id, label: e.label }))} onChange={(v) => set((c) => void (c.effect = v))} />
          <ColorField label="Color" value={clip.effectColor || "#ffffff"} onChange={(v) => set((c) => void (c.effectColor = v), false)} />
          <Slider label="Intensity" min={0} max={1} step={0.01} value={clip.effectIntensity ?? 0.6} onStart={begin} onChange={(v) => live((c) => void (c.effectIntensity = v))} />
          <Slider label="Opacity" min={0} max={1} step={0.01} value={clip.transform.opacity} onStart={begin} onChange={(v) => live((c) => void (c.transform.opacity = v))} />
        </Section>
      )}

      {(isMedia || clip.type === "effect" || clip.type === "text") && (
        <Section title="Blend mode" defaultOpen={false}>
          <Select value={clip.blend} options={BLENDS.map((b) => ({ value: b as any, label: b }))} onChange={(v) => set((c) => void (c.blend = v))} />
        </Section>
      )}

      {clip.type === "caption" && <CaptionEditor clip={clip} />}
    </div>
  );
}

export function TextStyleEditor({ style: s, onChange, begin }: { style: TextStyle; onChange: (fn: (s: Draft<TextStyle>) => void, history?: boolean) => void; begin: () => void }) {
  const live = (fn: (s: Draft<TextStyle>) => void) => onChange(fn, false);
  return (
    <Section title="Font & style">
      <Select label="Font" value={s.font} options={FONT_OPTIONS.map((f) => ({ value: f.key, label: f.label }))} onChange={(v) => onChange((x) => void (x.font = v))} />
      <div className="grid grid-cols-2 gap-2">
        <NumberField label="Size" value={s.size} min={8} max={600} onChange={(v) => onChange((x) => void (x.size = v))} />
        <Select
          label="Weight"
          value={String(s.weight)}
          options={["300", "400", "500", "600", "700", "800", "900"].map((w) => ({ value: w, label: w }))}
          onChange={(v) => onChange((x) => void (x.weight = parseInt(v)))}
        />
      </div>
      <div className="grid grid-cols-3 gap-1">
        {(["left", "center", "right"] as const).map((a) => (
          <button key={a} className={clsx("btn-ghost py-1 text-xs", s.align === a && "ring-1 ring-accent")} onClick={() => onChange((x) => void (x.align = a))}>
            {a}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <ColorField label="Color" value={s.color} onChange={(v) => live((x) => void (x.color = v))} />
        <ColorField label="Gradient to" value={s.gradient || ""} allowNone onChange={(v) => live((x) => void (x.gradient = v || undefined))} />
      </div>
      <div className="grid grid-cols-2 gap-2">
        <ColorField label="Outline" value={s.strokeColor} onChange={(v) => live((x) => void (x.strokeColor = v))} />
        <Slider label="Outline width" min={0} max={30} value={s.strokeWidth} onStart={begin} onChange={(v) => live((x) => void (x.strokeWidth = v))} />
      </div>
      <Slider label="Glow" min={0} max={1} step={0.01} value={s.glow} onStart={begin} onChange={(v) => live((x) => void (x.glow = v))} />
      <Slider label="Shadow" min={0} max={60} value={s.shadowBlur} onStart={begin} onChange={(v) => live((x) => void (x.shadowBlur = v))} />
      <ColorField label="Background box" value={s.background} allowNone onChange={(v) => live((x) => void (x.background = v))} />
      <Slider label="Letter spacing" min={-5} max={40} value={s.letterSpacing} onStart={begin} onChange={(v) => live((x) => void (x.letterSpacing = v))} />
      <Slider label="Max width" min={0.2} max={1} step={0.01} value={s.maxWidth} format={(v) => Math.round(v * 100) + "%"} onStart={begin} onChange={(v) => live((x) => void (x.maxWidth = v))} />
      <div className="grid grid-cols-2 gap-2">
        <Toggle label="UPPERCASE" checked={s.uppercase} onChange={(v) => onChange((x) => void (x.uppercase = v))} />
        <Toggle label="Italic" checked={s.italic} onChange={(v) => onChange((x) => void (x.italic = v))} />
      </div>
    </Section>
  );
}

function CaptionEditor({ clip }: { clip: Clip }) {
  const set = (fn: (c: Draft<Clip>) => void, h = true) => updateClip(clip.id, fn, h);
  return (
    <>
      <Section title="Caption text">
        <textarea
          dir="auto"
          className="field min-h-[60px]"
          defaultValue={clip.text}
          key={clip.id + clip.text}
          onBlur={(e) => {
            const v = e.target.value.trim();
            if (v === clip.text) return;
            const oldWords = clip.words || [];
            const newParts = v.split(/\s+/);
            // learn 1:1 word corrections for future Roman Urdu transcriptions
            if (oldWords.length === newParts.length) oldWords.forEach((w, i) => w.text !== newParts[i] && learnWord(w.orig || "", newParts[i]));
            set((c) => {
              c.text = v;
              c.name = v;
              c.words =
                oldWords.length === newParts.length
                  ? oldWords.map((w, i) => ({ ...w, text: newParts[i] }))
                  : redistributeWords(v, c.duration);
            });
          }}
        />
        <p className="text-[11px] text-muted">Edit and click outside to apply. If the word count changes, timing is redistributed.</p>
      </Section>
      <Section title="Word timing">
        <div className="space-y-1">
          {(clip.words || []).map((w, i) => (
            <div key={i} className="flex items-center gap-1">
              <input
                dir="auto"
                className="field flex-1 py-1 text-xs"
                value={w.text}
                onChange={(e) =>
                  set((c) => {
                    c.words![i].text = e.target.value;
                    c.text = c.words!.map((x) => x.text).join(" ");
                  }, false)
                }
              />
              <input
                type="number"
                step={0.05}
                className="field w-16 py-1 text-xs"
                value={Math.round(w.start * 100) / 100}
                onChange={(e) => set((c) => void (c.words![i].start = Math.max(0, parseFloat(e.target.value) || 0)))}
              />
              <input
                type="number"
                step={0.05}
                className="field w-16 py-1 text-xs"
                value={Math.round(w.end * 100) / 100}
                onChange={(e) => set((c) => void (c.words![i].end = Math.max(0, parseFloat(e.target.value) || 0)))}
              />
            </div>
          ))}
        </div>
        <p className="text-[11px] text-muted">Times are relative to the caption start (seconds).</p>
      </Section>
    </>
  );
}

function ProjectSettings({ multi }: { multi: number }) {
  const p = useEditor((s) => s.project)!;
  const st = useEditor.getState;
  const begin = () => st().checkpoint();
  return (
    <div className="text-sm">
      <div className="border-b border-line px-3 py-2.5 font-medium">{multi > 1 ? `${multi} clips selected` : "Project settings"}</div>
      {multi > 1 && (
        <div className="p-3">
          <button className="btn-ghost w-full" onClick={() => deleteClips(st().selected)}>
            <Trash2 size={14} /> Delete selected
          </button>
        </div>
      )}
      <Section title="Canvas">
        <p className="text-xs text-muted">
          {p.width} × {p.height} px
        </p>
        <ColorField label="Background" value={p.background} onChange={(v) => st().mutate((d) => void (d.background = v), false)} />
        <Select label="Frame rate" value={String(p.fps)} options={[{ value: "30", label: "30 fps" }, { value: "60", label: "60 fps" }, { value: "25", label: "25 fps" }, { value: "24", label: "24 fps" }]} onChange={(v) => st().mutate((d) => void (d.fps = parseInt(v)))} />
      </Section>
      <Section title="Audio mix">
        <Slider label="Master volume" min={0} max={2} step={0.01} value={p.masterVolume} format={(v) => Math.round(v * 100) + "%"} onStart={begin} onChange={(v) => st().mutate((d) => void (d.masterVolume = v), false)} />
        <Toggle label="Auto-duck music under voiceover" checked={p.duckMusic} onChange={(v) => st().mutate((d) => void (d.duckMusic = v))} />
        {p.duckMusic && <Slider label="Music level during voice" min={0} max={1} step={0.01} value={p.duckLevel} format={(v) => Math.round(v * 100) + "%"} onStart={begin} onChange={(v) => st().mutate((d) => void (d.duckLevel = v), false)} />}
      </Section>
      <div className="space-y-1 p-3 text-[11px] text-muted">
        <p className="font-semibold text-gray-400">Keyboard shortcuts</p>
        <p>Space play/pause · S split · Del delete · Ctrl+D duplicate</p>
        <p>Ctrl+Z undo · Ctrl+Shift+Z redo · Ctrl+S save</p>
        <p>←/→ frame step (Shift = 1s) · +/- zoom · Home/End</p>
      </div>
    </div>
  );
}

export type { CaptionStyle };
