import { nanoid } from "nanoid";
import type {
  Adjustments,
  CaptionStyle,
  Clip,
  ClipType,
  ExportPreset,
  Project,
  TextAnimation,
  TextStyle,
  Track,
  TrackKind,
  AudioRole,
} from "./types";

export const uid = () => nanoid(10);

export const ASPECTS = [
  { id: "9:16", label: "9:16 Reels / TikTok / Shorts / Status", width: 1080, height: 1920 },
  { id: "16:9", label: "16:9 Landscape", width: 1920, height: 1080 },
  { id: "1:1", label: "1:1 Square", width: 1080, height: 1080 },
  { id: "4:5", label: "4:5 Portrait post", width: 1080, height: 1350 },
];

export const EXPORT_PRESETS: ExportPreset[] = [
  { id: "tiktok", label: "TikTok", width: 1080, height: 1920, fps: 30, bitrate: 12_000_000, audioBitrate: 192_000, note: "1080×1920 · 9:16" },
  { id: "reels", label: "Instagram Reels", width: 1080, height: 1920, fps: 30, bitrate: 12_000_000, audioBitrate: 192_000, note: "1080×1920 · 9:16" },
  { id: "shorts", label: "YouTube Shorts", width: 1080, height: 1920, fps: 30, bitrate: 14_000_000, audioBitrate: 192_000, note: "1080×1920 · 9:16" },
  { id: "status", label: "WhatsApp Status (HD)", width: 1080, height: 1920, fps: 30, bitrate: 8_000_000, audioBitrate: 128_000, note: "1080×1920 · 9:16" },
  { id: "status-small", label: "WhatsApp Compressed", width: 720, height: 1280, fps: 30, bitrate: 2_500_000, audioBitrate: 96_000, note: "720×1280 · small file, sends without re-compression" },
  { id: "landscape", label: "Landscape Full HD", width: 1920, height: 1080, fps: 30, bitrate: 14_000_000, audioBitrate: 192_000, note: "1920×1080 · 16:9" },
  { id: "square", label: "Square", width: 1080, height: 1080, fps: 30, bitrate: 10_000_000, audioBitrate: 192_000, note: "1080×1080 · 1:1" },
];

export const defaultAdjust = (): Adjustments => ({
  preset: "none",
  brightness: 0,
  contrast: 0,
  saturation: 0,
  hue: 0,
  temperature: 0,
  tint: 0,
  vignette: 0,
  blur: 0,
  grain: 0,
  sharpen: 0,
});

export const defaultTextStyle = (over: Partial<TextStyle> = {}): TextStyle => ({
  font: "poppins",
  size: 96,
  weight: 800,
  italic: false,
  color: "#ffffff",
  align: "center",
  strokeColor: "#000000",
  strokeWidth: 0,
  shadowColor: "rgba(0,0,0,0.6)",
  shadowBlur: 12,
  glow: 0,
  background: "",
  bgPadding: 24,
  bgRadius: 18,
  letterSpacing: 0,
  lineHeight: 1.15,
  uppercase: false,
  maxWidth: 0.86,
  ...over,
});

export const defaultTextAnim = (over: Partial<TextAnimation> = {}): TextAnimation => ({
  in: "pop",
  out: "fade",
  loop: "none",
  inDuration: 0.6,
  outDuration: 0.4,
  ...over,
});

export const defaultCaptionStyle = (): CaptionStyle => ({
  mode: "karaoke",
  text: defaultTextStyle({
    font: "montserrat",
    size: 72,
    weight: 800,
    strokeColor: "#000000",
    strokeWidth: 10,
    shadowBlur: 8,
    uppercase: false,
    maxWidth: 0.84,
  }),
  highlightColor: "#FFD60A",
  highlightBg: "#7C3AED",
  position: 0.72,
  rtl: false,
});

export function makeTrack(kind: TrackKind, name?: string, role?: AudioRole): Track {
  return {
    id: uid(),
    kind,
    name:
      name ||
      ({ video: "Video", text: "Text", effect: "Effects", caption: "Captions", audio: "Audio" } as const)[kind],
    muted: false,
    hidden: false,
    locked: false,
    role: kind === "audio" ? role || "music" : undefined,
    captionStyle: kind === "caption" ? defaultCaptionStyle() : undefined,
  };
}

export function makeClip(type: ClipType, trackId: string, over: Partial<Clip> = {}): Clip {
  return {
    id: uid(),
    trackId,
    type,
    start: 0,
    duration: 5,
    name: type,
    in: 0,
    speed: 1,
    volume: 1,
    fadeIn: 0,
    fadeOut: 0,
    transform: { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1, flipX: false },
    crop: { left: 0, top: 0, right: 0, bottom: 0 },
    adjust: defaultAdjust(),
    motion: { type: "none", intensity: 0.5 },
    fit: "cover",
    bgBlur: false,
    transitionIn: { type: "none", duration: 0.6 },
    blend: "normal",
    ...over,
  };
}

export function newProject(name = "Untitled Reel", width = 1080, height = 1920): Project {
  const now = Date.now();
  return {
    id: uid(),
    name,
    width,
    height,
    fps: 30,
    background: "#000000",
    tracks: [
      makeTrack("caption"),
      makeTrack("effect"),
      makeTrack("text"),
      makeTrack("video", "Video 2"),
      makeTrack("video", "Video 1"),
      makeTrack("audio", "Voiceover", "voiceover"),
      makeTrack("audio", "Music", "music"),
      makeTrack("audio", "Sound FX", "sfx"),
    ],
    clips: [],
    duckMusic: true,
    duckLevel: 0.25,
    masterVolume: 1,
    createdAt: now,
    updatedAt: now,
  };
}

export function projectDuration(p: Project): number {
  let d = 0;
  for (const c of p.clips) d = Math.max(d, c.start + c.duration);
  return d;
}

/** Which clip types each track kind accepts. */
export const TRACK_ACCEPTS: Record<TrackKind, ClipType[]> = {
  video: ["video", "image"],
  text: ["text", "three"],
  effect: ["effect"],
  caption: ["caption"],
  audio: ["audio"],
};
