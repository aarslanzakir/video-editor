"use client";
import { Music, Plus, Repeat, Upload, Mic } from "lucide-react";
import { useEditor, addMediaClip, ensureTrack } from "@/lib/store";
import { addBackgroundMusic, placeVoiceover } from "@/lib/actions";
import { makeClip } from "@/lib/defaults";
import { PanelHeader, Section, Slider, Toggle, fmtTime } from "../../ui";
import { useUploader } from "./MediaPanel";

export default function AudioPanel() {
  const media = useEditor((s) => s.media);
  const p = useEditor((s) => s.project)!;
  const audio = media.filter((m) => m.kind === "audio");
  const { upload, uploads } = useUploader();
  const st = useEditor.getState;

  return (
    <div>
      <PanelHeader title="Music & sound" sub="Use your own royalty-free music and sound effects" />
      <div className="p-3">
        <label className="btn-ghost w-full cursor-pointer py-2">
          <Upload size={15} /> Upload music / SFX
          <input type="file" multiple accept="audio/*,.mp3,.wav,.m4a,.aac,.ogg" className="hidden" onChange={(e) => e.target.files && void upload(e.target.files)} />
        </label>
        {uploads.length > 0 && <p className="mt-1 text-xs text-muted">Uploading {uploads.length}…</p>}
      </div>
      <div className="space-y-2 px-3 pb-3">
        {audio.length === 0 && <p className="py-4 text-center text-xs text-muted">No audio files yet.</p>}
        {audio.map((m) => (
          <div key={m.id} className="card p-2">
            <div className="flex items-center gap-2 text-sm">
              <Music size={14} className="shrink-0 text-emerald-400" />
              <span className="flex-1 truncate">{m.name}</span>
              <span className="text-xs text-muted">{fmtTime(m.duration, false)}</span>
            </div>
            <audio src={`/api/media/${m.id}`} controls preload="none" className="mt-2 h-8 w-full" />
            <div className="mt-2 grid grid-cols-3 gap-1.5">
              <button className="btn-ghost py-1 text-xs" title="Place on the voiceover track at the playhead" onClick={() => placeVoiceover(m, st().time)}>
                <Mic size={12} /> Voiceover
              </button>
              <button className="btn-ghost py-1 text-xs" title="Covers the whole video, loops if needed, fades in/out" onClick={() => addBackgroundMusic(m)}>
                <Repeat size={12} /> Background
              </button>
              <button
                className="btn-ghost py-1 text-xs"
                onClick={() => {
                  st().mutate((d) => {
                    const tid = ensureTrack(d, "audio", "sfx", "Sound FX");
                    d.clips.push(makeClip("audio", tid, { mediaId: m.id, name: m.name, start: st().time, duration: m.duration || 3 }));
                  });
                }}
              >
                <Plus size={12} /> SFX
              </button>
            </div>
          </div>
        ))}
      </div>
      <Section title="Mix">
        <Toggle label="Auto-reduce music during voiceover" checked={p.duckMusic} onChange={(v) => st().mutate((d) => void (d.duckMusic = v))} />
        <Slider label="Music level under voice" min={0} max={1} step={0.01} value={p.duckLevel} format={(v) => Math.round(v * 100) + "%"} onStart={() => st().checkpoint()} onChange={(v) => st().mutate((d) => void (d.duckLevel = v), false)} />
        <Slider label="Master volume" min={0} max={2} step={0.01} value={p.masterVolume} format={(v) => Math.round(v * 100) + "%"} onStart={() => st().checkpoint()} onChange={(v) => st().mutate((d) => void (d.masterVolume = v), false)} />
        <p className="text-[11px] text-muted">Select an audio clip on the timeline to set its volume, fades and speed in the right panel. Drag audio from the Media panel onto any audio track.</p>
      </Section>
    </div>
  );
}
