// Core data model for the studio. Everything in a project is plain JSON so it can be
// saved to SQLite, undone/redone and rendered deterministically for export.

export type MediaKind = "video" | "image" | "audio";

export interface MediaItem {
  id: string;
  name: string;
  kind: MediaKind;
  mime: string;
  size: number;
  duration: number; // seconds (0 for images)
  width: number;
  height: number;
  hasAudio: boolean;
  thumbnail?: string; // small data URL
  design?: import("./design/types").Design; // editable layers for images made in the Design studio
  credit?: string; // attribution line for free stock media (CC BY needs it in the video description)
  createdAt: number;
}

export type TrackKind = "video" | "text" | "effect" | "caption" | "audio";
export type AudioRole = "music" | "voiceover" | "sfx" | "original";

export interface Track {
  id: string;
  kind: TrackKind;
  name: string;
  muted: boolean;
  hidden: boolean;
  locked: boolean;
  role?: AudioRole; // audio tracks
  captionStyle?: CaptionStyle; // caption tracks
}

export interface Transform {
  x: number; // offset in px of project space from center
  y: number;
  scale: number;
  rotation: number; // degrees
  opacity: number; // 0..1
  flipX: boolean;
}

export interface Crop {
  left: number; // 0..1 fractions removed from each side
  top: number;
  right: number;
  bottom: number;
}

export interface Adjustments {
  preset: string; // filter preset id
  brightness: number; // -100..100
  contrast: number;
  saturation: number;
  hue: number; // -180..180
  temperature: number; // -100..100
  tint: number;
  vignette: number; // 0..100
  blur: number; // px
  grain: number; // 0..100
  sharpen: number; // 0..100 (approximated)
}

export type MotionType =
  | "none"
  | "zoom-in"
  | "zoom-out"
  | "pan-left"
  | "pan-right"
  | "pan-up"
  | "pan-down"
  | "parallax"
  | "rotate-zoom";

export interface Motion {
  type: MotionType;
  intensity: number; // 0..1
}

export type TransitionType =
  | "none"
  | "fade"
  | "fade-black"
  | "fade-white"
  | "slide-left"
  | "slide-right"
  | "slide-up"
  | "slide-down"
  | "zoom-in"
  | "zoom-out"
  | "wipe-left"
  | "wipe-right"
  | "circle"
  | "blur"
  | "spin"
  | "flip-3d"
  | "cube-3d"
  | "glitch"
  | "flash";

export interface Transition {
  type: TransitionType;
  duration: number;
}

export type TextAnimIn =
  | "none"
  | "fade"
  | "slide-up"
  | "slide-down"
  | "slide-left"
  | "pop"
  | "typewriter"
  | "blur-in"
  | "bounce"
  | "zoom-out"
  | "letters";
export type TextAnimOut = "none" | "fade" | "slide-up" | "slide-down" | "pop" | "blur-out" | "zoom-in";
export type TextAnimLoop = "none" | "float" | "pulse" | "glow" | "shake" | "wave";

export interface TextStyle {
  font: string; // font key, see fonts.ts
  size: number; // px in project space
  weight: number;
  italic: boolean;
  color: string;
  gradient?: string; // second color for vertical gradient
  align: "left" | "center" | "right";
  strokeColor: string;
  strokeWidth: number;
  shadowColor: string;
  shadowBlur: number;
  glow: number; // 0..1 glow strength (uses color)
  background: string; // css color or "" for none
  bgPadding: number;
  bgRadius: number;
  letterSpacing: number;
  lineHeight: number;
  uppercase: boolean;
  maxWidth: number; // fraction of canvas width
}

export interface TextAnimation {
  in: TextAnimIn;
  out: TextAnimOut;
  loop: TextAnimLoop;
  inDuration: number;
  outDuration: number;
}

export type TextVariant = "plain" | "lower-third" | "title-card" | "news-ticker" | "badge";

export type CaptionMode = "karaoke" | "word-by-word" | "phrase" | "bounce" | "highlight-box";

export interface CaptionStyle {
  mode: CaptionMode;
  text: TextStyle;
  highlightColor: string;
  highlightBg: string;
  position: number; // 0..1 vertical position of baseline area
  rtl: boolean;
}

export interface CaptionWord {
  text: string;
  orig?: string; // original Urdu-script word (for learning Roman Urdu corrections)
  start: number; // relative to clip start (seconds)
  end: number;
}

export type EffectType =
  | "particles-sparkle"
  | "particles-snow"
  | "particles-hearts"
  | "particles-confetti"
  | "particles-bokeh"
  | "particles-stars"
  | "light-leak"
  | "light-rays"
  | "film-grain"
  | "vignette"
  | "letterbox"
  | "animated-gradient"
  | "glitch"
  | "flash"
  | "old-film"
  | "islamic-pattern"
  | "color-overlay";

export type ThreeType =
  | "3d-title"
  | "3d-title-flyin"
  | "3d-title-orbit"
  | "rotating-cube"
  | "spinning-logo"
  | "photo-carousel"
  | "starfield-3d"
  | "floating-shapes"
  | "3d-photo-tilt";

export type ClipType = "video" | "image" | "audio" | "text" | "caption" | "effect" | "three";

export interface Clip {
  id: string;
  trackId: string;
  type: ClipType;
  start: number; // timeline seconds
  duration: number; // timeline seconds
  name: string;

  // media-backed clips
  mediaId?: string;
  in: number; // source offset seconds
  speed: number;
  volume: number; // 0..2
  fadeIn: number; // seconds (audio + visual)
  fadeOut: number;
  muted?: boolean;

  // visual
  transform: Transform;
  crop: Crop;
  adjust: Adjustments;
  motion: Motion;
  fit: "cover" | "contain";
  bgBlur: boolean; // blurred fill behind contained media
  transitionIn: Transition;
  blend: GlobalCompositeOperation | "normal";

  // text / 3d
  text?: string;
  textStyle?: TextStyle;
  textAnim?: TextAnimation;
  variant?: TextVariant;
  accentColor?: string;

  // captions
  words?: CaptionWord[];

  // effects
  effect?: EffectType;
  effectColor?: string;
  effectIntensity?: number;

  // 3d
  three?: ThreeType;
  threeMediaIds?: string[];
  threeColor?: string;
  threeColor2?: string;
}

export interface Project {
  id: string;
  name: string;
  width: number;
  height: number;
  fps: number;
  background: string;
  tracks: Track[]; // index 0 = topmost visual layer
  clips: Clip[];
  duckMusic: boolean;
  duckLevel: number; // 0..1 music gain while voice is present
  masterVolume: number;
  createdAt: number;
  updatedAt: number;
  thumbnail?: string;
}

export interface ProjectSummary {
  id: string;
  name: string;
  width: number;
  height: number;
  updatedAt: number;
  thumbnail?: string;
}

export interface ExportPreset {
  id: string;
  label: string;
  width: number;
  height: number;
  fps: number;
  bitrate: number; // bits/s
  audioBitrate: number;
  note: string;
}
