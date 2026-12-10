"use client";
import { useEffect, useRef, useState } from "react";
import clsx from "clsx";
import { Download, Loader2, X, RotateCcw, AlertTriangle, CheckCircle2, FileText } from "lucide-react";
import { useEditor } from "@/lib/store";
import { EXPORT_PRESETS, projectDuration } from "@/lib/defaults";
import { exportProject, webCodecsSupported, type ExportResult } from "@/lib/engine/export";
import { toSRT } from "@/lib/captions";
import { setAspect } from "@/lib/actions";
import { PanelHeader, Progress, Select, Slider, fmtTime } from "../../ui";

const aspectId = (w: number, h: number) => (Math.abs(w / h - 9 / 16) < 0.01 ? "9:16" : Math.abs(w / h - 16 / 9) < 0.01 ? "16:9" : Math.abs(w / h - 1) < 0.01 ? "1:1" : Math.abs(w / h - 0.8) < 0.01 ? "4:5" : "custom");

export default function ExportPanel() {
  const project = useEditor((s) => s.project)!;
  const media = useEditor((s) => s.media);
  const [presetId, setPresetId] = useState(() => (project.width > project.height ? "landscape" : project.width === project.height ? "square" : "tiktok"));
  const preset = EXPORT_PRESETS.find((p) => p.id === presetId)!;
  const [fps, setFps] = useState<30 | 60>(30);
  const [mbps, setMbps] = useState(preset.bitrate / 1e6);
  const [phase, setPhase] = useState("");
  const [prog, setProg] = useState(0);
  const [eta, setEta] = useState<number | undefined>();
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<(ExportResult & { url: string }) | null>(null);
  const abort = useRef<AbortController | null>(null);
  const busy = !!abort.current && !result && !error;
  const [, force] = useState(0);
  const duration = projectDuration(project);
  const mismatch = aspectId(preset.width, preset.height) !== aspectId(project.width, project.height);
  const credits = [...new Set(project.clips.map((c) => media.find((m) => m.id === c.mediaId)?.credit).filter(Boolean) as string[])];
  const estMB = ((mbps * 1e6 + preset.audioBitrate) * duration) / 8 / 1048576;

  useEffect(() => {
    setMbps((preset.bitrate / 1e6) * (fps === 60 ? 1.5 : 1));
  }, [presetId, fps, preset.bitrate]);
  useEffect(
    () => () => {
      if (result) URL.revokeObjectURL(result.url);
    },
    [result],
  );

  async function run() {
    if (result) URL.revokeObjectURL(result.url);
    setResult(null);
    setError(null);
    setProg(0);
    const ac = new AbortController();
    abort.current = ac;
    force((x) => x + 1);
    useEditor.setState({ exporting: true, playing: false });
    try {
      // save first so a crash during export never loses work
      const r = await exportProject(project, media, {
        preset,
        fps,
        bitrate: Math.round(mbps * 1e6),
        signal: ac.signal,
        onProgress: (p) => {
          setPhase(p.phase);
          setProg(p.progress);
          setEta(p.eta);
        },
      });
      setResult({ ...r, url: URL.createObjectURL(r.blob) });
    } catch (e) {
      const msg = (e as Error).name === "AbortError" ? "Export cancelled" : (e as Error).message || String(e);
      setError(msg);
    } finally {
      abort.current = null;
      useEditor.setState({ exporting: false });
      force((x) => x + 1);
    }
  }

  function download() {
    if (!result) return;
    const a = document.createElement("a");
    a.href = result.url;
    a.download = `${project.name.replace(/[^\w\- ]+/g, "").trim() || "video"}_${preset.id}_${result.width}x${result.height}.mp4`;
    a.click();
  }

  if (!webCodecsSupported())
    return (
      <div>
        <PanelHeader title="Export" />
        <p className="m-3 rounded bg-red-500/15 p-3 text-sm text-red-200">Your browser doesn’t support WebCodecs video encoding. Please open the studio in Chrome or Microsoft Edge (desktop) to export MP4.</p>
      </div>
    );

  return (
    <div>
      <PanelHeader title="Export video" sub="MP4 · H.264 + AAC · no watermark · rendered on your computer" />
      <div className="space-y-3 p-3">
        {credits.length > 0 && (
          <div className="rounded-md border border-amber-500/30 bg-amber-500/10 p-2.5 text-[11px] leading-snug">
            <div className="mb-1 font-medium text-amber-200">Stock credits – paste into your post description</div>
            <pre className="whitespace-pre-wrap font-sans text-muted">{"Photos/videos: " + credits.join("; ")}</pre>
            <button
              className="mt-1.5 rounded bg-panel2 px-2 py-1 text-[11px] hover:bg-line"
              onClick={() => void navigator.clipboard?.writeText("Photos/videos: " + credits.join("; ")).then(() => useEditor.getState().notify("Credits copied", "ok"))}
            >
              Copy credits
            </button>
          </div>
        )}
        <div className="space-y-1.5">
          {EXPORT_PRESETS.map((p) => (
            <button
              key={p.id}
              disabled={busy}
              onClick={() => setPresetId(p.id)}
              className={clsx("flex w-full items-center justify-between rounded-md border px-3 py-2 text-left", presetId === p.id ? "border-accent bg-accent/15" : "border-line bg-panel2 hover:border-muted")}
            >
              <span className="text-sm font-medium">{p.label}</span>
              <span className="text-[10px] text-muted">{p.note}</span>
            </button>
          ))}
        </div>

        {mismatch && (
          <div className="rounded-md bg-amber-500/15 p-2 text-xs text-amber-100">
            <AlertTriangle size={13} className="mr-1 inline" />
            Your canvas is {project.width}×{project.height}. This preset is {aspectId(preset.width, preset.height)}.
            <button className="ml-1 font-semibold underline" onClick={() => setAspect(aspectId(preset.width, preset.height))}>
              Switch canvas to {aspectId(preset.width, preset.height)}
            </button>{" "}
            or export keeps your canvas shape at {preset.width}px wide.
          </div>
        )}

        <div className="grid grid-cols-2 gap-2">
          <Select label="Frame rate" value={String(fps) as "30" | "60"} options={[{ value: "30", label: "30 fps" }, { value: "60", label: "60 fps (smoother)" }]} onChange={(v) => setFps(parseInt(v) as 30 | 60)} />
          <div className="text-xs text-muted">
            <span className="label">Estimate</span>
            {fmtTime(duration)} · ~{estMB.toFixed(1)} MB
          </div>
        </div>
        <Slider label="Video bitrate (quality)" min={1} max={40} step={0.5} value={mbps} format={(v) => `${v} Mbps`} onChange={setMbps} />
        {presetId === "status-small" && <p className="text-[11px] text-muted">Optimised so WhatsApp sends it without heavy re-compression (keep statuses under 60 s / 16 MB).</p>}

        {!busy ? (
          <button className="btn-primary w-full py-3" disabled={!duration} onClick={() => void run()}>
            <Download size={16} /> Export {preset.label}
          </button>
        ) : (
          <div className="space-y-2">
            <Progress value={prog} label={`${phase}${eta !== undefined ? ` · ~${Math.ceil(eta)}s left` : ""}`} />
            <button className="btn-ghost w-full" onClick={() => abort.current?.abort()}>
              <X size={14} /> Cancel
            </button>
            <p className="text-[11px] text-muted">Keep this tab open. Rendering runs on your machine at full quality.</p>
          </div>
        )}

        {error && (
          <div className="space-y-2 rounded-md bg-red-500/15 p-2 text-xs text-red-200">
            <p>
              <AlertTriangle size={13} className="mr-1 inline" />
              {error}
            </p>
            <button className="btn-ghost text-xs" onClick={() => void run()}>
              <RotateCcw size={12} /> Retry export
            </button>
          </div>
        )}

        {result && (
          <div className="space-y-2">
            <p className="flex items-center gap-1 text-xs text-emerald-400">
              <CheckCircle2 size={13} /> Ready · {result.width}×{result.height} · {(result.blob.size / 1048576).toFixed(1)} MB · audio {result.audioCodec?.toUpperCase() || "none"}
            </p>
            <video src={result.url} controls className="max-h-80 w-full rounded-md bg-black" />
            <button className="btn-primary w-full py-2.5" onClick={download}>
              <Download size={16} /> Download MP4
            </button>
            {result.audioCodec === "opus" && <p className="text-[11px] text-amber-300">AAC encoding isn’t available in this browser, so audio was encoded as Opus. Use Chrome/Edge on Windows or macOS for AAC.</p>}
          </div>
        )}

        {project.clips.some((c) => c.type === "caption") && (
          <button
            className="btn-ghost w-full text-xs"
            onClick={() => {
              const a = document.createElement("a");
              a.href = URL.createObjectURL(new Blob([toSRT(project)], { type: "text/plain" }));
              a.download = "captions.srt";
              a.click();
            }}
          >
            <FileText size={13} /> Also download captions (.srt)
          </button>
        )}
        {busy && <Loader2 className="mx-auto animate-spin text-muted" size={14} />}
      </div>
    </div>
  );
}
