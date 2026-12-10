"use client";
import { useRef, useState } from "react";
import clsx from "clsx";
import { Upload, Plus, Trash2, Film, Image as ImageIcon, Music, Loader2, X, ListVideo, Mic } from "lucide-react";
import { useEditor, addMediaClip } from "@/lib/store";
import { uploadFile, placeVoiceover } from "@/lib/actions";
import type { MediaItem } from "@/lib/types";
import { PanelHeader, fmtTime } from "../../ui";
import StockSection from "./StockSection";
import { BROWSER_STORAGE } from "@/components/StorageGate";

const ACCEPT = "video/mp4,video/quicktime,video/webm,.mov,.mp4,.webm,.m4v,image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp,audio/*,.mp3,.wav,.m4a,.aac,.ogg";

export function useUploader() {
  const [uploads, setUploads] = useState<{ name: string; progress: number; error?: string }[]>([]);
  const upload = async (files: FileList | File[]) => {
    const list = Array.from(files);
    setUploads((u) => [...u, ...list.map((f) => ({ name: f.name, progress: 0 }))]);
    const results: MediaItem[] = [];
    // upload 2 at a time
    let idx = 0;
    const worker = async () => {
      while (idx < list.length) {
        const f = list[idx++];
        try {
          const m = await uploadFile(f, (p) => setUploads((u) => u.map((x) => (x.name === f.name ? { ...x, progress: p } : x))));
          results.push(m);
          setUploads((u) => u.filter((x) => x.name !== f.name));
        } catch (e) {
          setUploads((u) => u.map((x) => (x.name === f.name ? { ...x, error: (e as Error).message } : x)));
        }
      }
    };
    await Promise.all([worker(), worker()]);
    if (results.length) useEditor.getState().notify(`Uploaded ${results.length} file${results.length > 1 ? "s" : ""}`, "ok");
    return results;
  };
  return { uploads, upload, clearErrors: () => setUploads((u) => u.filter((x) => !x.error)) };
}

export default function MediaPanel() {
  const media = useEditor((s) => s.media);
  const [filter, setFilter] = useState<"all" | "video" | "image" | "audio">("all");
  const [drag, setDrag] = useState(false);
  const [preview, setPreview] = useState<MediaItem | null>(null);
  const [tab, setTab] = useState<"mine" | "stock">("mine");
  const input = useRef<HTMLInputElement>(null);
  const { uploads, upload, clearErrors } = useUploader();
  const shown = media.filter((m) => filter === "all" || m.kind === filter);

  async function remove(m: MediaItem) {
    const used = useEditor.getState().project?.clips.some((c) => c.mediaId === m.id || c.threeMediaIds?.includes(m.id));
    if (!confirm(used ? `“${m.name}” is used in this project. Delete it anyway (clips using it will be removed)?` : `Delete “${m.name}”?`)) return;
    await fetch(`/api/media/${m.id}`, { method: "DELETE" });
    useEditor.getState().removeMedia(m.id);
    if (used) useEditor.getState().mutate((d) => void (d.clips = d.clips.filter((c) => c.mediaId !== m.id)));
  }

  function addAllAsSlideshow() {
    const vis = [...shown].filter((m) => m.kind !== "audio").reverse();
    for (const m of vis) addMediaClip(m);
  }

  return (
    <div className="flex h-full flex-col">
      <PanelHeader title="Media library" sub={BROWSER_STORAGE ? "Saved privately in this browser on this device" : "Photos, videos & audio stay on your machine"} />
      <div className="flex gap-1 px-3 pt-3">
        <button onClick={() => setTab("mine")} className={clsx("flex-1 rounded-md py-2 text-xs font-medium", tab === "mine" ? "bg-accent text-white" : "bg-panel2 text-muted hover:text-white")}>
          My media
        </button>
        <button onClick={() => setTab("stock")} className={clsx("flex-1 rounded-md py-2 text-xs font-medium", tab === "stock" ? "bg-accent text-white" : "bg-panel2 text-muted hover:text-white")}>
          Printing stock (free)
        </button>
      </div>
      {tab === "stock" ? (
        <StockSection />
      ) : (
      <>
      <div className="p-3">
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDrag(true);
          }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDrag(false);
            if (e.dataTransfer.files.length) void upload(e.dataTransfer.files);
          }}
          onClick={() => input.current?.click()}
          className={clsx(
            "flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed px-3 py-6 text-center transition",
            drag ? "border-accent bg-accent/10" : "border-line hover:border-muted",
          )}
        >
          <Upload className="text-accent" />
          <div className="text-sm font-medium">Drop files or click to upload</div>
          <div className="text-[11px] text-muted">MP4 · MOV · WebM · JPG · PNG · WebP · MP3 · WAV</div>
          <input ref={input} type="file" multiple accept={ACCEPT} className="hidden" onChange={(e) => e.target.files && void upload(e.target.files).then(() => (e.target.value = ""))} />
        </div>
        {uploads.length > 0 && (
          <div className="mt-2 space-y-1.5">
            {uploads.map((u) => (
              <div key={u.name} className="text-xs">
                <div className="flex justify-between">
                  <span className="truncate">{u.name}</span>
                  {u.error ? (
                    <button className="text-red-400" onClick={clearErrors}>
                      {u.error} ✕
                    </button>
                  ) : (
                    <span className="text-muted">{Math.round(u.progress * 100)}%</span>
                  )}
                </div>
                {!u.error && (
                  <div className="mt-0.5 h-1 rounded bg-line">
                    <div className="h-full rounded bg-accent" style={{ width: `${u.progress * 100}%` }} />
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="flex gap-1 px-3">
        {(["all", "video", "image", "audio"] as const).map((f) => (
          <button key={f} onClick={() => setFilter(f)} className={clsx("rounded-full px-2.5 py-1 text-xs capitalize", filter === f ? "bg-accent text-white" : "bg-panel2 text-muted hover:text-white")}>
            {f}
          </button>
        ))}
        <div className="flex-1" />
        {shown.some((m) => m.kind !== "audio") && (
          <button className="btn-icon h-7 w-7" title="Add all visible to timeline in order" onClick={addAllAsSlideshow}>
            <ListVideo size={15} />
          </button>
        )}
      </div>

      <div className="grid min-h-0 flex-1 auto-rows-max grid-cols-2 content-start gap-2 overflow-y-auto p-3">
        {shown.length === 0 && <p className="col-span-2 py-8 text-center text-xs text-muted">No media yet.</p>}
        {shown.map((m) => (
          <div
            key={m.id}
            draggable
            onDragStart={(e) => {
              e.dataTransfer.setData("application/x-media-id", m.id);
              e.dataTransfer.effectAllowed = "copy";
            }}
            className="group relative overflow-hidden rounded-md border border-line bg-panel2"
          >
            <button className="block w-full" onClick={() => setPreview(m)}>
              <div className="flex aspect-video items-center justify-center bg-black">
                {m.thumbnail ? (
                  <img src={m.thumbnail} alt="" className="h-full w-full object-cover" draggable={false} />
                ) : m.kind === "audio" ? (
                  <Music className="text-emerald-400" />
                ) : (
                  <Loader2 className="animate-spin text-muted" size={16} />
                )}
              </div>
            </button>
            <div className="flex items-center gap-1 px-1.5 py-1 text-[10px]">
              {m.kind === "video" ? <Film size={11} /> : m.kind === "image" ? <ImageIcon size={11} /> : <Music size={11} />}
              <span className="flex-1 truncate" title={m.credit}>{m.name}</span>
              {m.duration > 0 && <span className="text-muted">{fmtTime(m.duration, false)}</span>}
            </div>
            <div className="absolute right-1 top-1 flex gap-1 opacity-0 transition group-hover:opacity-100 [@media(hover:none)]:opacity-100">
              {m.kind === "audio" && (
                <button
                  className="flex h-6 w-6 items-center justify-center rounded bg-emerald-600 text-white"
                  title="Add as voiceover at playhead (music ducks under it)"
                  onClick={() => {
                    placeVoiceover(m, useEditor.getState().time);
                    useEditor.getState().notify("Added as voiceover – open Captions to transcribe it", "ok");
                  }}
                >
                  <Mic size={12} />
                </button>
              )}
              <button className="flex h-6 w-6 items-center justify-center rounded bg-accent text-white" title={m.kind === "audio" ? "Add as music at playhead" : "Add at playhead"} onClick={() => addMediaClip(m, useEditor.getState().time)}>
                <Plus size={13} />
              </button>
              <button className="flex h-6 w-6 items-center justify-center rounded bg-black/70 hover:bg-red-600" title="Delete" onClick={() => void remove(m)}>
                <Trash2 size={12} />
              </button>
            </div>
          </div>
        ))}
      </div>
      </>
      )}

      {preview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-8" onClick={() => setPreview(null)}>
          <div className="relative max-h-full max-w-3xl" onClick={(e) => e.stopPropagation()}>
            <button className="absolute -right-3 -top-3 z-10 rounded-full bg-panel2 p-1" onClick={() => setPreview(null)}>
              <X size={16} />
            </button>
            {preview.kind === "image" && <img src={`/api/media/${preview.id}`} alt="" className="max-h-[80vh] rounded-lg" />}
            {preview.kind === "video" && <video src={`/api/media/${preview.id}`} controls autoPlay className="max-h-[80vh] rounded-lg" />}
            {preview.kind === "audio" && (
              <div className="card w-96 p-4">
                <p className="mb-3 text-sm">{preview.name}</p>
                <audio src={`/api/media/${preview.id}`} controls autoPlay className="w-full" />
              </div>
            )}
            <div className="mt-3 flex items-center justify-between text-xs text-muted">
              <span>
                {preview.name} · {preview.width ? `${preview.width}×${preview.height} · ` : ""}
                {(preview.size / 1048576).toFixed(1)} MB
              </span>
              <button
                className="btn-primary"
                onClick={() => {
                  addMediaClip(preview, useEditor.getState().time);
                  setPreview(null);
                }}
              >
                <Plus size={14} /> Add to timeline
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
