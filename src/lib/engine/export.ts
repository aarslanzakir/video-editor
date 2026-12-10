import { Muxer, ArrayBufferTarget } from "mp4-muxer";
import type { ExportPreset, MediaItem, Project } from "../types";
import { MediaPool, seekVideo } from "./mediaPool";
import { LayerCache, renderFrame, videoNeedsAt } from "./render";
import { mixdown, EXPORT_SAMPLE_RATE } from "./audio";
import { projectDuration } from "../defaults";
import { ensureFontsLoaded } from "../fontRegistry";

export interface ExportOptions {
  preset: ExportPreset;
  fps: 30 | 60;
  bitrate: number;
  range?: [number, number];
  onProgress: (p: { phase: string; progress: number; eta?: number }) => void;
  signal: AbortSignal;
}

export interface ExportResult {
  blob: Blob;
  width: number;
  height: number;
  duration: number;
  audioCodec: "aac" | "opus" | null;
}

export function webCodecsSupported() {
  return typeof window !== "undefined" && "VideoEncoder" in window && "AudioEncoder" in window;
}

// H.264 High → Main → Baseline, at a level that fits the resolution / fps.
async function pickVideoConfig(w: number, h: number, fps: number, bitrate: number): Promise<VideoEncoderConfig> {
  const candidates = ["avc1.640034", "avc1.64002A", "avc1.640028", "avc1.4D402A", "avc1.4D4028", "avc1.42E02A", "avc1.42E01F"];
  for (const codec of candidates) {
    for (const hardwareAcceleration of ["prefer-hardware", "no-preference", "prefer-software"] as const) {
      const cfg: VideoEncoderConfig = {
        codec,
        width: w,
        height: h,
        bitrate,
        framerate: fps,
        hardwareAcceleration,
        avc: { format: "avc" },
        latencyMode: "quality",
        bitrateMode: "variable",
      };
      try {
        const r = await VideoEncoder.isConfigSupported(cfg);
        if (r.supported) return r.config || cfg;
      } catch {
        /* try next */
      }
    }
  }
  throw new Error("This browser cannot encode H.264 video. Use Chrome or Edge (desktop) for MP4 export.");
}

async function pickAudioConfig(bitrate: number): Promise<{ cfg: AudioEncoderConfig; codec: "aac" | "opus" } | null> {
  const aac: AudioEncoderConfig = { codec: "mp4a.40.2", sampleRate: EXPORT_SAMPLE_RATE, numberOfChannels: 2, bitrate };
  try {
    if ((await AudioEncoder.isConfigSupported(aac)).supported) return { cfg: aac, codec: "aac" };
  } catch {}
  const opus: AudioEncoderConfig = { codec: "opus", sampleRate: EXPORT_SAMPLE_RATE, numberOfChannels: 2, bitrate };
  try {
    if ((await AudioEncoder.isConfigSupported(opus)).supported) return { cfg: opus, codec: "opus" };
  } catch {}
  return null;
}

export async function exportProject(project: Project, media: MediaItem[], opts: ExportOptions): Promise<ExportResult> {
  if (!webCodecsSupported()) throw new Error("WebCodecs is not available. Please use a recent Chrome or Edge browser.");
  const { preset, fps, signal } = opts;
  const [r0, r1] = opts.range || [0, projectDuration(project)];
  const duration = Math.max(0.1, r1 - r0);
  // even dimensions are required by H.264
  const width = preset.width - (preset.width % 2);
  const height = Math.round((width * project.height) / project.width / 2) * 2;
  const scale = width / project.width;
  const mediaMap = new Map(media.map((m) => [m.id, m]));
  const pool = new MediaPool();
  const check = () => {
    if (signal.aborted) throw new DOMException("Export cancelled", "AbortError");
  };

  try {
    opts.onProgress({ phase: "Preparing media", progress: 0 });
    await ensureFontsLoaded();
    // Preload every image and video used in the composition.
    for (const c of project.clips) {
      check();
      if (c.type === "image" && c.mediaId) await pool.loadImage(c.mediaId);
      if (c.type === "video" && c.mediaId) await pool.loadVideo(c.id, c.mediaId);
      for (const id of c.threeMediaIds || []) if (mediaMap.get(id)?.kind === "image") await pool.loadImage(id);
    }

    // ---- audio
    let audioBuf: AudioBuffer | null = null;
    const audioCfg = await pickAudioConfig(preset.audioBitrate);
    if (audioCfg) {
      const shifted = r0 > 0 ? { ...project, clips: project.clips.map((c) => ({ ...c, start: c.start - r0 })) } : project;
      audioBuf = await mixdown(shifted, mediaMap, pool, duration, (m) => opts.onProgress({ phase: m, progress: 0.02 }));
    }
    check();

    // ---- encoders + muxer
    const vcfg = await pickVideoConfig(width, height, fps, opts.bitrate);
    const target = new ArrayBufferTarget();
    const muxer = new Muxer({
      target,
      video: { codec: "avc", width, height, frameRate: fps },
      audio: audioBuf && audioCfg ? { codec: audioCfg.codec, sampleRate: EXPORT_SAMPLE_RATE, numberOfChannels: 2 } : undefined,
      fastStart: "in-memory",
      firstTimestampBehavior: "offset",
    });
    let encodeError: Error | null = null;
    const venc = new VideoEncoder({
      output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
      error: (e) => (encodeError = e as Error),
    });
    venc.configure(vcfg);

    // ---- audio encode (fast, do it first)
    if (audioBuf && audioCfg) {
      opts.onProgress({ phase: "Encoding audio", progress: 0.03 });
      const aenc = new AudioEncoder({
        output: (chunk, meta) => muxer.addAudioChunk(chunk, meta),
        error: (e) => (encodeError = e as Error),
      });
      aenc.configure(audioCfg.cfg);
      const L = audioBuf.getChannelData(0);
      const R = audioBuf.numberOfChannels > 1 ? audioBuf.getChannelData(1) : L;
      const block = 4096;
      for (let i = 0; i < audioBuf.length; i += block) {
        const n = Math.min(block, audioBuf.length - i);
        const data = new Float32Array(n * 2);
        data.set(L.subarray(i, i + n), 0);
        data.set(R.subarray(i, i + n), n);
        const ad = new AudioData({
          format: "f32-planar",
          sampleRate: EXPORT_SAMPLE_RATE,
          numberOfFrames: n,
          numberOfChannels: 2,
          timestamp: Math.round((i / EXPORT_SAMPLE_RATE) * 1e6),
          data,
        });
        aenc.encode(ad);
        ad.close();
      }
      await aenc.flush();
      aenc.close();
    }

    // ---- video frames
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d", { alpha: false })!;
    ctx.imageSmoothingQuality = "high";
    const layers = new LayerCache(width, height);
    const rt = { ctx, scale, pool, layers };
    const total = Math.ceil(duration * fps);
    const t0 = performance.now();
    for (let i = 0; i < total; i++) {
      check();
      if (encodeError) throw encodeError;
      const t = r0 + i / fps;
      // seek every video element needed for this frame
      const needs = videoNeedsAt(project, t);
      await Promise.all(
        needs.map(async (n) => {
          const v = pool.video(n.key, n.clip.mediaId!);
          if (v.readyState < 1) await pool.loadVideo(n.key, n.clip.mediaId!);
          await seekVideo(v, n.time);
        }),
      );
      renderFrame(project, t, rt);
      const frame = new VideoFrame(canvas, { timestamp: Math.round((i * 1e6) / fps), duration: Math.round(1e6 / fps) });
      venc.encode(frame, { keyFrame: i % (fps * 2) === 0 });
      frame.close();
      while (venc.encodeQueueSize > 8) await new Promise((r) => setTimeout(r, 1));
      if (i % 5 === 0) {
        const el = (performance.now() - t0) / 1000;
        const prog = (i + 1) / total;
        opts.onProgress({ phase: `Rendering frame ${i + 1} / ${total}`, progress: 0.05 + prog * 0.93, eta: (el / prog) * (1 - prog) });
        await new Promise((r) => setTimeout(r, 0)); // keep UI responsive
      }
    }
    opts.onProgress({ phase: "Finalizing MP4", progress: 0.99 });
    await venc.flush();
    venc.close();
    if (encodeError) throw encodeError;
    muxer.finalize();
    const blob = new Blob([target.buffer], { type: "video/mp4" });
    opts.onProgress({ phase: "Done", progress: 1 });
    return { blob, width, height, duration, audioCodec: audioBuf ? audioCfg!.codec : null };
  } finally {
    pool.dispose();
  }
}
