import type { Adjustments } from "../types";

export interface FilterPreset {
  id: string;
  label: string;
  css: string; // base css filter
  overlay?: { color: string; mode: GlobalCompositeOperation; alpha: number };
  vignette?: number;
  grain?: number;
}

export const FILTER_PRESETS: FilterPreset[] = [
  { id: "none", label: "Original", css: "" },
  { id: "cinematic", label: "Cinematic", css: "contrast(1.15) saturate(0.85)", overlay: { color: "#0e5e6f", mode: "soft-light", alpha: 0.35 }, vignette: 35 },
  { id: "teal-orange", label: "Teal & Orange", css: "contrast(1.12) saturate(1.15)", overlay: { color: "#ff8a3d", mode: "soft-light", alpha: 0.25 }, vignette: 20 },
  { id: "warm", label: "Warm Glow", css: "saturate(1.1) brightness(1.04)", overlay: { color: "#ffb347", mode: "soft-light", alpha: 0.35 } },
  { id: "cool", label: "Cool Blue", css: "saturate(0.95)", overlay: { color: "#4aa3ff", mode: "soft-light", alpha: 0.3 } },
  { id: "vivid", label: "Vivid", css: "saturate(1.45) contrast(1.08)" },
  { id: "bw", label: "Black & White", css: "grayscale(1) contrast(1.2)" },
  { id: "noir", label: "Noir", css: "grayscale(1) contrast(1.5) brightness(0.9)", vignette: 55 },
  { id: "vintage", label: "Vintage", css: "sepia(0.45) contrast(0.95) saturate(0.9)", overlay: { color: "#e9c46a", mode: "multiply", alpha: 0.12 }, vignette: 40, grain: 25 },
  { id: "fade", label: "Faded Film", css: "contrast(0.85) brightness(1.08) saturate(0.8)", grain: 15 },
  { id: "dramatic", label: "Dramatic", css: "contrast(1.35) saturate(1.1) brightness(0.92)", vignette: 50 },
  { id: "golden", label: "Golden Hour", css: "saturate(1.2) contrast(1.05)", overlay: { color: "#ffa62b", mode: "overlay", alpha: 0.22 }, vignette: 25 },
  { id: "pastel", label: "Pastel Dream", css: "saturate(0.75) brightness(1.1) contrast(0.9)", overlay: { color: "#ffc8dd", mode: "soft-light", alpha: 0.3 } },
  { id: "luxury", label: "Luxury Gold", css: "contrast(1.2) saturate(0.9)", overlay: { color: "#c9a227", mode: "soft-light", alpha: 0.3 }, vignette: 45 },
  { id: "moody", label: "Moody Green", css: "contrast(1.1) saturate(0.75) brightness(0.95)", overlay: { color: "#2d6a4f", mode: "soft-light", alpha: 0.3 }, vignette: 35 },
];

export const presetById = (id: string) => FILTER_PRESETS.find((p) => p.id === id) || FILTER_PRESETS[0];

/** Build the canvas `filter` string for an adjustment set. */
export function cssFilter(a: Adjustments, scale = 1): string {
  const parts: string[] = [];
  const p = presetById(a.preset);
  if (p.css) parts.push(p.css);
  if (a.brightness) parts.push(`brightness(${1 + a.brightness / 100})`);
  if (a.contrast) parts.push(`contrast(${1 + a.contrast / 100})`);
  if (a.saturation) parts.push(`saturate(${1 + a.saturation / 100})`);
  if (a.hue) parts.push(`hue-rotate(${a.hue}deg)`);
  if (a.blur > 0) parts.push(`blur(${a.blur * scale}px)`);
  return parts.join(" ") || "none";
}

export function hasOverlays(a: Adjustments): boolean {
  const p = presetById(a.preset);
  return !!(a.temperature || a.tint || a.vignette || a.grain || p.overlay || p.vignette || p.grain);
}

// Pre-generated noise tile for film grain.
let noiseTile: HTMLCanvasElement | null = null;
const noiseTiles: HTMLCanvasElement[] = [];
function getNoise(frame: number): HTMLCanvasElement {
  if (!noiseTiles.length) {
    for (let k = 0; k < 6; k++) {
      const c = document.createElement("canvas");
      c.width = c.height = 256;
      const g = c.getContext("2d")!;
      const id = g.createImageData(256, 256);
      for (let i = 0; i < id.data.length; i += 4) {
        const v = Math.random() * 255;
        id.data[i] = id.data[i + 1] = id.data[i + 2] = v;
        id.data[i + 3] = 255;
      }
      g.putImageData(id, 0, 0);
      noiseTiles.push(c);
    }
    noiseTile = noiseTiles[0];
  }
  return noiseTiles[frame % noiseTiles.length] || noiseTile!;
}

/**
 * Paint colour overlays (temperature/tint/preset tint, vignette, grain) on a layer,
 * restricted to already-drawn pixels via source-atop. Coordinates in design space.
 */
export function paintOverlays(ctx: CanvasRenderingContext2D, a: Adjustments, w: number, h: number, time: number) {
  const p = presetById(a.preset);
  ctx.save();
  ctx.filter = "none";
  ctx.globalCompositeOperation = "source-atop";
  if (p.overlay) {
    ctx.globalAlpha = p.overlay.alpha;
    ctx.globalCompositeOperation = p.overlay.mode;
    ctx.fillStyle = p.overlay.color;
    ctx.fillRect(0, 0, w, h);
  }
  if (a.temperature) {
    ctx.globalCompositeOperation = "soft-light";
    ctx.globalAlpha = Math.min(1, Math.abs(a.temperature) / 100) * 0.6;
    ctx.fillStyle = a.temperature > 0 ? "#ff9a2e" : "#2e8bff";
    ctx.fillRect(0, 0, w, h);
  }
  if (a.tint) {
    ctx.globalCompositeOperation = "soft-light";
    ctx.globalAlpha = Math.min(1, Math.abs(a.tint) / 100) * 0.5;
    ctx.fillStyle = a.tint > 0 ? "#ff2ec8" : "#2eff7a";
    ctx.fillRect(0, 0, w, h);
  }
  const vig = Math.min(100, a.vignette + (p.vignette || 0));
  if (vig > 0) {
    ctx.globalCompositeOperation = "source-atop";
    ctx.globalAlpha = 1;
    const r = Math.hypot(w, h) / 2;
    const g = ctx.createRadialGradient(w / 2, h / 2, r * 0.35, w / 2, h / 2, r);
    g.addColorStop(0, "rgba(0,0,0,0)");
    g.addColorStop(1, `rgba(0,0,0,${(vig / 100) * 0.9})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }
  const grain = Math.min(100, a.grain + (p.grain || 0));
  if (grain > 0) {
    ctx.globalCompositeOperation = "overlay";
    ctx.globalAlpha = (grain / 100) * 0.35;
    const tile = getNoise(Math.floor(time * 24));
    const pat = ctx.createPattern(tile, "repeat");
    if (pat) {
      ctx.fillStyle = pat;
      ctx.fillRect(0, 0, w, h);
    }
  }
  ctx.restore();
}
