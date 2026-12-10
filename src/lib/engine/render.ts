import type { Clip, Project, TransitionType, Track } from "../types";
import { MediaPool } from "./mediaPool";
import { cssFilter, hasOverlays, paintOverlays } from "./filters";
import { drawCaption, drawTextClip, ease } from "./text";
import { drawEffect, rand } from "./effects";
import { renderThree } from "./three";

export interface RenderTarget {
  ctx: CanvasRenderingContext2D;
  scale: number; // output px per design px
  pool: MediaPool;
  layers: LayerCache;
}

/** Reusable offscreen canvases for per-clip compositing. */
export class LayerCache {
  private list: HTMLCanvasElement[] = [];
  constructor(public w: number, public h: number) {}
  get(i: number): CanvasRenderingContext2D {
    let c = this.list[i];
    if (!c) {
      c = document.createElement("canvas");
      this.list[i] = c;
    }
    if (c.width !== this.w || c.height !== this.h) {
      c.width = this.w;
      c.height = this.h;
    }
    const ctx = c.getContext("2d", { willReadFrequently: false })!;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
    ctx.filter = "none";
    ctx.clearRect(0, 0, this.w, this.h);
    return ctx;
  }
  resize(w: number, h: number) {
    this.w = w;
    this.h = h;
  }
}

const VISUAL = new Set(["video", "image", "text", "caption", "effect", "three"]);

export function activeClipsAt(p: Project, t: number, track: Track): Clip[] {
  return p.clips.filter((c) => c.trackId === track.id && t >= c.start && t < c.start + c.duration);
}

/** Source time (seconds in media file) for a media clip at timeline time t. */
export function sourceTime(c: Clip, t: number) {
  return c.in + (t - c.start) * c.speed;
}

/** For a clip with a transition, find the clip it transitions from (directly before it on the same track). */
export function transitionPartner(p: Project, c: Clip): Clip | undefined {
  if (c.transitionIn.type === "none") return undefined;
  let best: Clip | undefined;
  for (const o of p.clips) {
    if (o.trackId !== c.trackId || o.id === c.id) continue;
    const end = o.start + o.duration;
    if (Math.abs(end - c.start) < 0.1 && (!best || o.start > best.start)) best = o;
  }
  return best;
}

/**
 * Everything (clip, source time) whose video frame is needed at time t.
 * Used by export to seek all needed <video> elements before drawing.
 */
export function videoNeedsAt(p: Project, t: number): { clip: Clip; key: string; time: number }[] {
  const out: { clip: Clip; key: string; time: number }[] = [];
  for (const track of p.tracks) {
    if (track.kind !== "video" || track.hidden) continue;
    for (const c of activeClipsAt(p, t, track)) {
      if (c.type === "video" && c.mediaId) out.push({ clip: c, key: c.id, time: sourceTime(c, t) });
      const prev = transitionPartner(p, c);
      if (prev && prev.type === "video" && prev.mediaId && t - c.start < c.transitionIn.duration)
        out.push({ clip: prev, key: prev.id, time: sourceTime(prev, t) });
    }
  }
  return out;
}

function mediaSource(clip: Clip, rt: RenderTarget): { el: CanvasImageSource; w: number; h: number } | null {
  if (!clip.mediaId) return null;
  if (clip.type === "image") {
    const img = rt.pool.image(clip.mediaId);
    return img ? { el: img, w: img.naturalWidth, h: img.naturalHeight } : null;
  }
  if (clip.type === "video") {
    const v = rt.pool.videos.get(clip.id) || rt.pool.video(clip.id, clip.mediaId);
    if (v.readyState < 2 || !v.videoWidth) return null;
    return { el: v, w: v.videoWidth, h: v.videoHeight };
  }
  return null;
}

/** Ken-burns style motion: returns extra scale and offset (design px) for a local progress. */
function motionAt(c: Clip, lt: number, W: number, H: number) {
  const m = c.motion;
  const p = c.duration > 0 ? Math.max(0, Math.min(1, lt / c.duration)) : 0;
  const k = m.intensity;
  const e = ease.inOutCubic(p);
  let s = 1,
    x = 0,
    y = 0,
    r = 0;
  switch (m.type) {
    case "zoom-in":
      s = 1 + 0.35 * k * e;
      break;
    case "zoom-out":
      s = 1 + 0.35 * k * (1 - e);
      break;
    case "pan-left":
      s = 1 + 0.25 * k;
      x = (0.5 - e) * W * 0.2 * k;
      break;
    case "pan-right":
      s = 1 + 0.25 * k;
      x = (e - 0.5) * W * 0.2 * k;
      break;
    case "pan-up":
      s = 1 + 0.25 * k;
      y = (0.5 - e) * H * 0.15 * k;
      break;
    case "pan-down":
      s = 1 + 0.25 * k;
      y = (e - 0.5) * H * 0.15 * k;
      break;
    case "rotate-zoom":
      s = 1.1 + 0.3 * k * e;
      r = (e - 0.5) * 6 * k;
      break;
    case "parallax":
      s = 1.15 + 0.1 * k * e;
      x = (e - 0.5) * W * 0.12 * k;
      break;
  }
  return { s, x, y, r };
}

/** Draw a media clip's content (cover/contain + crop + transform + motion) on ctx in design coords. */
function drawMedia(ctx: CanvasRenderingContext2D, c: Clip, lt: number, W: number, H: number, rt: RenderTarget) {
  const src = mediaSource(c, rt);
  if (!src) return false;
  const cr = c.crop;
  const sx = src.w * cr.left,
    sy = src.h * cr.top;
  const sw = Math.max(1, src.w * (1 - cr.left - cr.right)),
    sh = Math.max(1, src.h * (1 - cr.top - cr.bottom));
  const cover = Math.max(W / sw, H / sh);
  const contain = Math.min(W / sw, H / sh);
  const mo = motionAt(c, lt, W, H);
  const tr = c.transform;

  if (c.bgBlur && c.fit === "contain") {
    ctx.save();
    const prev = ctx.filter;
    ctx.filter = `blur(${40 * rt.scale}px) brightness(0.7) ${prev !== "none" ? prev : ""}`;
    const bw = sw * cover * 1.15,
      bh = sh * cover * 1.15;
    ctx.drawImage(src.el, sx, sy, sw, sh, (W - bw) / 2, (H - bh) / 2, bw, bh);
    ctx.restore();
  }

  const base = c.fit === "cover" ? cover : contain;
  const dw = sw * base,
    dh = sh * base;
  ctx.save();
  ctx.translate(W / 2 + tr.x + mo.x, H / 2 + tr.y + mo.y);
  ctx.rotate(((tr.rotation + mo.r) * Math.PI) / 180);
  ctx.scale(tr.scale * mo.s * (tr.flipX ? -1 : 1), tr.scale * mo.s);
  if (c.motion.type === "parallax") {
    // parallax: blurred, slower background + sharp foreground drifting the other way
    ctx.save();
    ctx.filter = `blur(${12 * rt.scale}px)`;
    ctx.globalAlpha = 0.9;
    ctx.drawImage(src.el, sx, sy, sw, sh, -dw * 0.6 - mo.x * 0.6, -dh * 0.6, dw * 1.2, dh * 1.2);
    ctx.restore();
    ctx.drawImage(src.el, sx, sy, sw, sh, -dw / 2 * 0.86 + mo.x * -0.5, -dh / 2 * 0.86, dw * 0.86, dh * 0.86);
  } else {
    ctx.drawImage(src.el, sx, sy, sw, sh, -dw / 2, -dh / 2, dw, dh);
  }
  ctx.restore();
  return true;
}

/** Visual fade multiplier from clip fadeIn/fadeOut (used for media/text opacity). */
function fadeMul(c: Clip, lt: number) {
  let a = 1;
  if (c.fadeIn > 0) a = Math.min(a, lt / c.fadeIn);
  if (c.fadeOut > 0) a = Math.min(a, (c.duration - lt) / c.fadeOut);
  return Math.max(0, Math.min(1, a));
}

/** Render a single clip into a fresh layer and return the layer canvas. */
function renderClipLayer(p: Project, c: Clip, t: number, rt: RenderTarget, layerIdx: number, track: Track): HTMLCanvasElement | null {
  const W = p.width,
    H = p.height;
  const lt = t - c.start;
  const l = rt.layers.get(layerIdx);
  l.setTransform(rt.scale, 0, 0, rt.scale, 0, 0);
  switch (c.type) {
    case "video":
    case "image": {
      l.filter = cssFilter(c.adjust, rt.scale);
      const ok = drawMedia(l, c, lt, W, H, rt);
      l.filter = "none";
      if (!ok) return null;
      if (hasOverlays(c.adjust)) paintOverlays(l, c.adjust, W, H, t);
      break;
    }
    case "text":
      drawTextClip(l, c, lt, W, H);
      break;
    case "caption":
      if (track.captionStyle) drawCaption(l, c, lt, track.captionStyle, W, H);
      break;
    case "effect":
      drawEffect(l, c, lt, W, H);
      break;
    case "three": {
      const cv = renderThree(c, lt, W, H, Math.round(W * rt.scale), Math.round(H * rt.scale), rt.pool);
      if (cv) {
        l.setTransform(1, 0, 0, 1, 0, 0);
        l.drawImage(cv, 0, 0);
      }
      break;
    }
  }
  return l.canvas;
}

/** Composite a rendered layer onto the main ctx applying a transition progress. */
function compositeTransition(
  ctx: CanvasRenderingContext2D,
  a: HTMLCanvasElement | null,
  b: HTMLCanvasElement,
  type: TransitionType,
  p: number,
  w: number,
  h: number,
  alphaB: number,
  alphaA: number,
) {
  const e = ease.inOutCubic(p);
  const drawA = (fn?: () => void, alpha = 1) => {
    if (!a) return;
    ctx.save();
    ctx.globalAlpha = alpha * alphaA;
    fn?.();
    ctx.drawImage(a, 0, 0);
    ctx.restore();
  };
  const drawB = (fn?: () => void, alpha = 1) => {
    ctx.save();
    ctx.globalAlpha = alpha * alphaB;
    fn?.();
    ctx.drawImage(b, 0, 0);
    ctx.restore();
  };
  switch (type) {
    case "fade":
      drawA();
      drawB(undefined, e);
      break;
    case "fade-black":
    case "fade-white":
      ctx.save();
      ctx.fillStyle = type === "fade-black" ? "#000" : "#fff";
      if (p < 0.5) {
        drawA();
        ctx.globalAlpha = p * 2;
        ctx.fillRect(0, 0, w, h);
      } else {
        drawB();
        ctx.globalAlpha = (1 - p) * 2;
        ctx.fillRect(0, 0, w, h);
      }
      ctx.restore();
      break;
    case "slide-left":
      drawA(() => ctx.translate(-e * w, 0));
      drawB(() => ctx.translate((1 - e) * w, 0));
      break;
    case "slide-right":
      drawA(() => ctx.translate(e * w, 0));
      drawB(() => ctx.translate(-(1 - e) * w, 0));
      break;
    case "slide-up":
      drawA(() => ctx.translate(0, -e * h));
      drawB(() => ctx.translate(0, (1 - e) * h));
      break;
    case "slide-down":
      drawA(() => ctx.translate(0, e * h));
      drawB(() => ctx.translate(0, -(1 - e) * h));
      break;
    case "zoom-in":
      drawA(() => {
        ctx.translate(w / 2, h / 2);
        ctx.scale(1 + e * 0.8, 1 + e * 0.8);
        ctx.translate(-w / 2, -h / 2);
      }, 1 - e);
      drawB(() => {
        ctx.translate(w / 2, h / 2);
        ctx.scale(0.6 + 0.4 * e, 0.6 + 0.4 * e);
        ctx.translate(-w / 2, -h / 2);
      }, e);
      break;
    case "zoom-out":
      drawA(() => {
        ctx.translate(w / 2, h / 2);
        ctx.scale(1 - e * 0.5, 1 - e * 0.5);
        ctx.translate(-w / 2, -h / 2);
      }, 1 - e);
      drawB(() => {
        ctx.translate(w / 2, h / 2);
        ctx.scale(1.6 - 0.6 * e, 1.6 - 0.6 * e);
        ctx.translate(-w / 2, -h / 2);
      }, e);
      break;
    case "wipe-left":
    case "wipe-right":
      drawA();
      drawB(() => {
        ctx.beginPath();
        if (type === "wipe-left") ctx.rect(w * (1 - e), 0, w * e, h);
        else ctx.rect(0, 0, w * e, h);
        ctx.clip();
      });
      break;
    case "circle":
      drawA();
      drawB(() => {
        ctx.beginPath();
        ctx.arc(w / 2, h / 2, (e * Math.hypot(w, h)) / 2, 0, Math.PI * 2);
        ctx.clip();
      });
      break;
    case "blur":
      drawA(() => (ctx.filter = `blur(${e * 40}px)`), 1);
      drawB(() => (ctx.filter = `blur(${(1 - e) * 40}px)`), e);
      break;
    case "spin":
      drawA(undefined, 1 - e * 0.3);
      drawB(() => {
        ctx.translate(w / 2, h / 2);
        ctx.rotate((1 - e) * Math.PI);
        ctx.scale(e, e);
        ctx.translate(-w / 2, -h / 2);
      }, Math.min(1, e * 2));
      break;
    case "flip-3d":
      if (p < 0.5) {
        const s = Math.cos(p * Math.PI);
        ctx.save();
        ctx.fillStyle = "#000";
        ctx.fillRect(0, 0, w, h);
        ctx.restore();
        drawA(() => {
          ctx.translate(w / 2, h / 2);
          ctx.scale(s, 1 - (1 - s) * 0.1);
          ctx.translate(-w / 2, -h / 2);
        });
      } else {
        const s = -Math.cos(p * Math.PI);
        ctx.save();
        ctx.fillStyle = "#000";
        ctx.fillRect(0, 0, w, h);
        ctx.restore();
        drawB(() => {
          ctx.translate(w / 2, h / 2);
          ctx.scale(s, 1 - (1 - s) * 0.1);
          ctx.translate(-w / 2, -h / 2);
        });
      }
      break;
    case "cube-3d": {
      // simulated cube rotation: A squashes to the left edge, B expands from the right
      ctx.save();
      ctx.fillStyle = "#000";
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
      const aw = w * (1 - e);
      drawA(() => {
        ctx.transform((1 - e), -0.08 * e, 0, 1, 0, 0);
        ctx.filter = `brightness(${1 - e * 0.5})`;
      });
      drawB(() => {
        ctx.transform(e, 0.08 * (1 - e), 0, 1, aw, -0.08 * (1 - e) * aw);
        ctx.filter = `brightness(${0.5 + e * 0.5})`;
      });
      break;
    }
    case "glitch": {
      const src = p < 0.5 ? a : b;
      if (src) {
        const f = Math.floor(p * 30);
        ctx.save();
        ctx.drawImage(src, 0, 0);
        for (let i = 0; i < 10; i++) {
          const y = rand(f * 17 + i) * h;
          const hh = 8 + rand(f * 5 + i) * 70;
          const off = (rand(f * 3 + i) - 0.5) * 120 * Math.sin(p * Math.PI);
          ctx.drawImage(src, 0, y, w, hh, off, y, w, hh);
        }
        ctx.globalCompositeOperation = "screen";
        ctx.globalAlpha = 0.5 * Math.sin(p * Math.PI);
        ctx.drawImage(src, 12, 0);
        ctx.restore();
      }
      break;
    }
    case "flash":
      if (p < 0.5) drawA();
      else drawB();
      ctx.save();
      ctx.fillStyle = "#fff";
      ctx.globalAlpha = 1 - Math.abs(p - 0.5) * 2;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
      break;
    default:
      drawB();
  }
}

/**
 * Render the full composition at time t into rt.ctx (which must be sized
 * project.width*scale × project.height*scale).
 */
export function renderFrame(p: Project, t: number, rt: RenderTarget) {
  const ctx = rt.ctx;
  const ow = Math.round(p.width * rt.scale),
    oh = Math.round(p.height * rt.scale);
  rt.layers.resize(ow, oh);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = "source-over";
  ctx.filter = "none";
  ctx.fillStyle = p.background || "#000";
  ctx.fillRect(0, 0, ow, oh);

  // draw bottom track first
  for (let ti = p.tracks.length - 1; ti >= 0; ti--) {
    const track = p.tracks[ti];
    if (track.hidden || track.kind === "audio") continue;
    for (const c of activeClipsAt(p, t, track)) {
      if (!VISUAL.has(c.type)) continue;
      const lt = t - c.start;
      const b = renderClipLayer(p, c, t, rt, 0, track);
      if (!b) continue;
      const alpha = (c.type === "video" || c.type === "image" ? c.transform.opacity : 1) * fadeMul(c, lt);
      const blend = c.blend && c.blend !== "normal" ? c.blend : "source-over";
      const prev = transitionPartner(p, c);
      const inTrans = c.transitionIn.type !== "none" && lt < c.transitionIn.duration;
      ctx.save();
      ctx.globalCompositeOperation = blend as GlobalCompositeOperation;
      if (inTrans) {
        const prog = lt / Math.max(0.01, c.transitionIn.duration);
        const a = prev ? renderClipLayer(p, prev, t, rt, 1, track) : null;
        const aAlpha = prev ? (prev.type === "video" || prev.type === "image" ? prev.transform.opacity : 1) : 1;
        compositeTransition(ctx, a, b, c.transitionIn.type, prog, ow, oh, alpha, aAlpha);
      } else {
        ctx.globalAlpha = alpha;
        ctx.drawImage(b, 0, 0);
      }
      ctx.restore();
    }
  }
}
