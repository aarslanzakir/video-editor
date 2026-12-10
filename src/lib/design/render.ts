"use client";
// Canvas renderer for designs. Used live by the Design studio and for the final PNG.
import { fontFamily } from "../fontRegistry";
import type { Design, IconName, Layer, ShapeLayer, TextLayer } from "./types";

// 24×24 stroke icons (in the style of Lucide, ISC licence)
export const ICONS: Record<IconName, { label: string; d: string[]; fill?: boolean }> = {
  phone: {
    label: "Phone",
    d: ["M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"],
  },
  whatsapp: {
    label: "WhatsApp / chat",
    d: ["M3 21l1.65-3.8a9 9 0 1 1 3.4 2.9L3 21", "M9 10a.5.5 0 0 0 1 0V9a.5.5 0 0 0-1 0v1a5 5 0 0 0 5 5h1a.5.5 0 0 0 0-1h-1a.5.5 0 0 0 0 1"],
  },
  pin: { label: "Location", d: ["M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z", "M15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z"] },
  mail: { label: "Email", d: ["M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z", "M22 6l-10 7L2 6"] },
  globe: {
    label: "Website",
    d: ["M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0z", "M2 12h20", "M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"],
  },
  clock: { label: "Timing", d: ["M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0z", "M12 6v6l4 2"] },
  star: { label: "Star", d: ["M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"], fill: true },
  heart: {
    label: "Heart",
    d: ["M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"],
    fill: true,
  },
  check: { label: "Tick", d: ["M22 11.08V12a10 10 0 1 1-5.93-9.14", "M22 4 12 14.01l-3-3"] },
  bag: { label: "Shop", d: ["M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z", "M3 6h18", "M16 10a4 4 0 0 1-8 0"] },
  printer: { label: "Printer", d: ["M6 9V2h12v7", "M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2", "M6 14h12v8H6z"] },
  arrow: { label: "Arrow", d: ["M5 12h14", "M12 5l7 7-7 7"] },
  moon: { label: "Crescent", d: ["M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"], fill: true },
  gift: { label: "Gift", d: ["M20 12v10H4V12", "M2 7h20v5H2z", "M12 22V7", "M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7z", "M12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7z"] },
  camera: { label: "Camera", d: ["M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z", "M15 13a3 3 0 1 1-6 0 3 3 0 0 1 6 0z"] },
  home: { label: "Home", d: ["M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z", "M9 22V12h6v10"] },
};

const PATHS = new Map<string, Path2D>();
const path2d = (d: string) => {
  let p = PATHS.get(d);
  if (!p) PATHS.set(d, (p = new Path2D(d)));
  return p;
};

export type ImageMap = Map<string, HTMLImageElement>;

const isRTL = (s: string) => /[֐-ࣿ]/.test(s);

function textFont(l: TextLayer) {
  return `${l.italic ? "italic " : ""}${l.weight} ${l.size}px ${fontFamily(l.font)}`;
}

function wrap(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const out: string[] = [];
  for (const para of text.split("\n")) {
    const words = para.split(/\s+/).filter(Boolean);
    if (!words.length) {
      out.push("");
      continue;
    }
    let line = words[0];
    for (let i = 1; i < words.length; i++) {
      const t = line + " " + words[i];
      if (ctx.measureText(t).width > maxW) {
        out.push(line);
        line = words[i];
      } else line = t;
    }
    out.push(line);
  }
  return out;
}

/** Lines and measured height of a text layer. */
export function layoutText(ctx: CanvasRenderingContext2D, l: TextLayer) {
  ctx.save();
  ctx.font = textFont(l);
  (ctx as any).letterSpacing = `${l.letterSpacing}px`;
  const lines = wrap(ctx, l.uppercase ? l.text.toUpperCase() : l.text, Math.max(10, l.w));
  const widths = lines.map((s) => ctx.measureText(s).width);
  ctx.restore();
  const lineH = l.size * l.lineHeight;
  return { lines, widths, lineH, h: Math.max(lineH, lines.length * lineH) };
}

let measureCtx: CanvasRenderingContext2D | null = null;
/** Layer box with the real height for text layers. */
export function layerBox(l: Layer): { x: number; y: number; w: number; h: number } {
  if (l.type !== "text") return l;
  measureCtx ??= document.createElement("canvas").getContext("2d")!;
  return { x: l.x, y: l.y, w: l.w, h: layoutText(measureCtx, l).h };
}

function applyShadow(ctx: CanvasRenderingContext2D, l: Layer) {
  if (!l.shadow) return;
  ctx.shadowColor = l.shadow.color;
  ctx.shadowBlur = l.shadow.blur;
  ctx.shadowOffsetX = l.shadow.x;
  ctx.shadowOffsetY = l.shadow.y;
}

function gradient(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, c1: string, c2: string, angle: number) {
  const a = (angle * Math.PI) / 180;
  const cx = x + w / 2,
    cy = y + h / 2;
  const r = (Math.abs(w * Math.sin(a)) + Math.abs(h * Math.cos(a))) / 2;
  const g = ctx.createLinearGradient(cx - Math.sin(a) * r, cy - Math.cos(a) * r, cx + Math.sin(a) * r, cy + Math.cos(a) * r);
  g.addColorStop(0, c1);
  g.addColorStop(1, c2);
  return g;
}

function drawCover(ctx: CanvasRenderingContext2D, img: HTMLImageElement, x: number, y: number, w: number, h: number, fit: "cover" | "contain") {
  const iw = img.naturalWidth,
    ih = img.naturalHeight;
  if (!iw || !ih) return;
  const s = fit === "cover" ? Math.max(w / iw, h / ih) : Math.min(w / iw, h / ih);
  const dw = iw * s,
    dh = ih * s;
  ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
}

function shapePath(ctx: CanvasRenderingContext2D, l: ShapeLayer) {
  const { x, y, w, h } = l;
  ctx.beginPath();
  switch (l.shape) {
    case "rect":
      ctx.roundRect(x, y, w, h, Math.min(l.radius, w / 2, h / 2));
      break;
    case "ellipse":
      ctx.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
      break;
    case "triangle":
      ctx.moveTo(x + w / 2, y);
      ctx.lineTo(x + w, y + h);
      ctx.lineTo(x, y + h);
      ctx.closePath();
      break;
    case "star": {
      const cx = x + w / 2,
        cy = y + h / 2;
      for (let i = 0; i < 10; i++) {
        const r = i % 2 ? 0.42 : 1;
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        ctx.lineTo(cx + Math.cos(a) * (w / 2) * r, cy + Math.sin(a) * (h / 2) * r);
      }
      ctx.closePath();
      break;
    }
    case "hexagon": {
      const cx = x + w / 2,
        cy = y + h / 2;
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        ctx.lineTo(cx + (Math.cos(a) * w) / 2, cy + (Math.sin(a) * h) / 2);
      }
      ctx.closePath();
      break;
    }
    case "line":
      ctx.rect(x, y + h / 2 - Math.max(1, h) / 2, w, Math.max(1, h));
      break;
    case "ribbon": {
      const n = Math.min(h * 0.6, w * 0.15);
      ctx.moveTo(x, y);
      ctx.lineTo(x + w, y);
      ctx.lineTo(x + w - n, y + h / 2);
      ctx.lineTo(x + w, y + h);
      ctx.lineTo(x, y + h);
      ctx.lineTo(x + n, y + h / 2);
      ctx.closePath();
      break;
    }
    case "arch":
      ctx.moveTo(x, y + h);
      ctx.lineTo(x, y + w / 2);
      ctx.arc(x + w / 2, y + w / 2, w / 2, Math.PI, 0);
      ctx.lineTo(x + w, y + h);
      ctx.closePath();
      break;
  }
}

function drawText(ctx: CanvasRenderingContext2D, l: TextLayer) {
  const { lines, widths, lineH, h } = layoutText(ctx, l);
  ctx.font = textFont(l);
  (ctx as any).letterSpacing = `${l.letterSpacing}px`;
  ctx.textBaseline = "middle";
  const rtl = isRTL(l.text);
  ctx.direction = rtl ? "rtl" : "ltr";
  const ax = l.align === "left" ? l.x : l.align === "right" ? l.x + l.w : l.x + l.w / 2;
  ctx.textAlign = l.align; // absolute alignment, also for right-to-left Urdu text
  if (l.bg) {
    const maxW = Math.max(...widths, 1);
    const bx = l.align === "left" ? l.x : l.align === "right" ? l.x + l.w - maxW : l.x + (l.w - maxW) / 2;
    ctx.save();
    applyShadow(ctx, l);
    ctx.fillStyle = l.bg.color;
    ctx.beginPath();
    ctx.roundRect(bx - l.bg.padX, l.y - l.bg.padY, maxW + l.bg.padX * 2, h + l.bg.padY * 2, l.bg.radius);
    ctx.fill();
    ctx.restore();
  }
  const fill = l.color2 ? gradient(ctx, l.x, l.y, l.w, h, l.color, l.color2, 180) : l.color;
  lines.forEach((line, i) => {
    const y = l.y + i * lineH + lineH / 2;
    if (l.stroke && l.stroke.width > 0) {
      ctx.save();
      if (!l.bg) applyShadow(ctx, l);
      ctx.strokeStyle = l.stroke.color;
      ctx.lineWidth = l.stroke.width * 2;
      ctx.lineJoin = "round";
      ctx.strokeText(line, ax, y);
      ctx.restore();
    }
    ctx.save();
    if (!l.bg && !(l.stroke && l.stroke.width > 0)) applyShadow(ctx, l);
    ctx.fillStyle = fill;
    ctx.fillText(line, ax, y);
    ctx.restore();
  });
}

function drawLayer(ctx: CanvasRenderingContext2D, l: Layer, images: ImageMap) {
  if (l.hidden) return;
  const b = layerBox(l);
  ctx.save();
  ctx.globalAlpha = l.opacity;
  if (l.rotation) {
    const cx = b.x + b.w / 2,
      cy = b.y + b.h / 2;
    ctx.translate(cx, cy);
    ctx.rotate((l.rotation * Math.PI) / 180);
    ctx.translate(-cx, -cy);
  }
  switch (l.type) {
    case "text":
      drawText(ctx, l);
      break;
    case "shape": {
      shapePath(ctx, l);
      ctx.save();
      applyShadow(ctx, l);
      ctx.fillStyle = l.fill2 ? gradient(ctx, l.x, l.y, l.w, l.h, l.fill, l.fill2, l.angle) : l.fill;
      ctx.fill();
      ctx.restore();
      if (l.stroke && l.stroke.width > 0) {
        ctx.strokeStyle = l.stroke.color;
        ctx.lineWidth = l.stroke.width;
        ctx.stroke();
      }
      break;
    }
    case "image": {
      const img = images.get(l.mediaId);
      const clip = () => {
        ctx.beginPath();
        if (l.mask === "circle") ctx.ellipse(l.x + l.w / 2, l.y + l.h / 2, l.w / 2, l.h / 2, 0, 0, Math.PI * 2);
        else ctx.roundRect(l.x, l.y, l.w, l.h, Math.min(l.radius, l.w / 2, l.h / 2));
      };
      if (l.shadow) {
        ctx.save();
        applyShadow(ctx, l);
        clip();
        ctx.fillStyle = l.fit === "contain" ? "rgba(0,0,0,0.01)" : "#000";
        ctx.fill();
        ctx.restore();
      }
      ctx.save();
      clip();
      ctx.clip();
      if (img) {
        if (l.flip) {
          ctx.translate(l.x * 2 + l.w, 0);
          ctx.scale(-1, 1);
        }
        drawCover(ctx, img, l.x, l.y, l.w, l.h, l.fit);
      } else {
        ctx.fillStyle = "rgba(255,255,255,0.08)";
        ctx.fillRect(l.x, l.y, l.w, l.h);
      }
      ctx.restore();
      if (l.border && l.border.width > 0) {
        clip();
        ctx.strokeStyle = l.border.color;
        ctx.lineWidth = l.border.width;
        ctx.stroke();
      }
      break;
    }
    case "icon": {
      const ic = ICONS[l.icon];
      if (l.bg) {
        ctx.save();
        applyShadow(ctx, l);
        ctx.fillStyle = l.bg;
        ctx.beginPath();
        ctx.ellipse(l.x + l.w / 2, l.y + l.h / 2, l.w / 2, l.h / 2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      const inset = l.bg ? 0.22 : 0;
      const s = (Math.min(l.w, l.h) * (1 - inset * 2)) / 24;
      ctx.save();
      ctx.translate(l.x + l.w / 2 - 12 * s, l.y + l.h / 2 - 12 * s);
      ctx.scale(s, s);
      if (!l.bg) applyShadow(ctx, l);
      ctx.strokeStyle = l.color;
      ctx.fillStyle = l.color;
      ctx.lineWidth = l.strokeWidth;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      for (const d of ic.d) {
        if (ic.fill) ctx.fill(path2d(d));
        else ctx.stroke(path2d(d));
      }
      ctx.restore();
      break;
    }
  }
  ctx.restore();
}

function drawPattern(ctx: CanvasRenderingContext2D, d: Design) {
  const bg = d.background;
  if (bg.pattern === "none" || bg.patternOpacity <= 0) return;
  const { width: W, height: H } = d;
  const s = Math.max(W, H) / 24;
  ctx.save();
  ctx.globalAlpha = bg.patternOpacity;
  ctx.strokeStyle = ctx.fillStyle = bg.patternColor;
  ctx.lineWidth = Math.max(1, s / 18);
  ctx.beginPath();
  if (bg.pattern === "dots") {
    for (let y = s / 2; y < H; y += s) for (let x = s / 2; x < W; x += s) ctx.moveTo(x + s / 10, y), ctx.arc(x, y, s / 10, 0, Math.PI * 2);
    ctx.fill();
  } else if (bg.pattern === "lines") {
    for (let x = -H; x < W; x += s / 1.5) ctx.moveTo(x, 0), ctx.lineTo(x + H, H);
    ctx.stroke();
  } else if (bg.pattern === "grid") {
    for (let x = 0; x < W; x += s) ctx.moveTo(x, 0), ctx.lineTo(x, H);
    for (let y = 0; y < H; y += s) ctx.moveTo(0, y), ctx.lineTo(W, y);
    ctx.stroke();
  } else if (bg.pattern === "stars") {
    // eight-point stars (geometric Islamic-style tiling)
    const r = s * 0.9;
    for (let y = 0; y < H + r; y += r * 2)
      for (let x = 0; x < W + r; x += r * 2) {
        ctx.rect(x - r * 0.5, y - r * 0.5, r, r);
        ctx.moveTo(x, y - r * 0.71);
        ctx.lineTo(x + r * 0.71, y);
        ctx.lineTo(x, y + r * 0.71);
        ctx.lineTo(x - r * 0.71, y);
        ctx.closePath();
      }
    ctx.stroke();
  } else if (bg.pattern === "rays" || bg.pattern === "party" || bg.pattern === "confetti") {
    ctx.closePath();
    if (bg.pattern !== "confetti") {
      // sunburst: alternating wedges from a point in the upper middle
      const cx = W / 2,
        cy = H * 0.36,
        R = Math.hypot(W, H),
        n = 28;
      ctx.beginPath();
      for (let i = 0; i < n; i += 2) {
        const a0 = (i / n) * Math.PI * 2,
          a1 = ((i + 1) / n) * Math.PI * 2;
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + Math.cos(a0) * R, cy + Math.sin(a0) * R);
        ctx.lineTo(cx + Math.cos(a1) * R, cy + Math.sin(a1) * R);
        ctx.closePath();
      }
      ctx.fill();
    }
    if (bg.pattern !== "rays") {
      // confetti: small bright pieces, mostly around the edges so text stays clear (same layout every render)
      let seed = 7;
      const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
      const colors = ["#f97316", "#ec4899", "#22d3ee", "#facc15", "#ffffff", "#ef4444", "#38bdf8"];
      const count = Math.round((W * H) / 26000);
      ctx.globalAlpha = 0.9;
      for (let i = 0; i < count; i++) {
        const x = rnd() * W,
          y = rnd() * H,
          central = Math.abs(x - W / 2) < W * 0.3 && y > H * 0.08 && y < H * 0.92;
        const keep = rnd();
        const w = s * (0.16 + rnd() * 0.14),
          h = w * (0.5 + rnd() * 0.5),
          rot = rnd() * Math.PI;
        const col = colors[Math.floor(rnd() * colors.length)];
        if (central && keep < 1) continue;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(rot);
        ctx.fillStyle = col;
        ctx.fillRect(-w / 2, -h / 2, w, h);
        ctx.restore();
      }
    }
    ctx.restore();
    return;
  } else if (bg.pattern === "waves") {
    for (let y = 0; y < H + s; y += s / 1.5) {
      ctx.moveTo(0, y);
      for (let x = 0; x <= W; x += s / 4) ctx.lineTo(x, y + Math.sin((x / s) * Math.PI) * s * 0.18);
    }
    ctx.stroke();
  }
  ctx.restore();
}

/** Draw the whole design. `scale` maps design pixels to canvas pixels. */
export function renderDesign(ctx: CanvasRenderingContext2D, d: Design, images: ImageMap, scale = 1) {
  const { width: W, height: H } = d;
  const bg = d.background;
  ctx.save();
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.clearRect(0, 0, W, H);
  if (bg.color2) {
    if (bg.radial) {
      const g = ctx.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.hypot(W, H) / 2);
      g.addColorStop(0, bg.color);
      g.addColorStop(1, bg.color2);
      ctx.fillStyle = g;
    } else ctx.fillStyle = gradient(ctx, 0, 0, W, H, bg.color, bg.color2, bg.angle);
  } else ctx.fillStyle = bg.color;
  ctx.fillRect(0, 0, W, H);
  const photo = bg.mediaId ? images.get(bg.mediaId) : undefined;
  if (photo) {
    ctx.save();
    if (bg.blur > 0) {
      ctx.filter = `blur(${bg.blur}px)`;
      const o = bg.blur * 2; // overscan so blurred edges don't fade to transparent
      drawCover(ctx, photo, -o, -o, W + o * 2, H + o * 2, "cover");
    } else drawCover(ctx, photo, 0, 0, W, H, "cover");
    ctx.restore();
    if (bg.dim > 0) {
      ctx.fillStyle = `rgba(0,0,0,${bg.dim})`;
      ctx.fillRect(0, 0, W, H);
    }
  }
  drawPattern(ctx, d);
  if (bg.vignette > 0) {
    const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.hypot(W, H) / 2);
    g.addColorStop(0, "rgba(0,0,0,0)");
    g.addColorStop(1, `rgba(0,0,0,${bg.vignette})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }
  for (const l of d.layers) drawLayer(ctx, l, images);
  ctx.restore();
}

/** Media ids a design needs loaded. */
export function designMediaIds(d: Design): string[] {
  const ids = new Set<string>();
  if (d.background.mediaId) ids.add(d.background.mediaId);
  for (const l of d.layers) if (l.type === "image") ids.add(l.mediaId);
  return [...ids];
}

export function loadImages(ids: string[], into: ImageMap): Promise<void> {
  return Promise.all(
    ids
      .filter((id) => !into.has(id))
      .map(
        (id) =>
          new Promise<void>(async (res) => {
            const img = new Image();
            img.onload = () => {
              into.set(id, img);
              res();
            };
            img.onerror = () => res();
            if (id.startsWith("stock:")) {
              // template photo from the free stock library, not yet copied into the media library
              const { findStock, stockUrl } = await import("../stock");
              const s = await findStock(id);
              if (!s || s.kind !== "image") return res();
              img.src = stockUrl(s);
            } else img.src = `/api/media/${id}`;
          }),
      ),
  ).then(() => undefined);
}

/** Point (design px) → is it inside layer l (respecting rotation)? */
export function hitLayer(l: Layer, px: number, py: number): boolean {
  const b = layerBox(l);
  const cx = b.x + b.w / 2,
    cy = b.y + b.h / 2;
  const a = (-l.rotation * Math.PI) / 180;
  const dx = px - cx,
    dy = py - cy;
  const lx = dx * Math.cos(a) - dy * Math.sin(a),
    ly = dx * Math.sin(a) + dy * Math.cos(a);
  const pad = 6;
  return Math.abs(lx) <= b.w / 2 + pad && Math.abs(ly) <= b.h / 2 + pad;
}
