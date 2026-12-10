import type { Clip, EffectType } from "../types";

// Deterministic pseudo-random so a frame renders identically in preview and export.
export function rand(seed: number) {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

export const EFFECTS: { id: EffectType; label: string; color: string; desc: string }[] = [
  { id: "particles-sparkle", label: "Golden Sparkles", color: "#FFD166", desc: "Twinkling glitter particles" },
  { id: "particles-bokeh", label: "Bokeh Lights", color: "#FFC6FF", desc: "Soft out-of-focus light orbs" },
  { id: "particles-hearts", label: "Floating Hearts", color: "#FF4D6D", desc: "Romantic rising hearts" },
  { id: "particles-confetti", label: "Confetti", color: "#ffffff", desc: "Party confetti burst" },
  { id: "particles-snow", label: "Snowfall", color: "#ffffff", desc: "Gentle falling snow" },
  { id: "particles-stars", label: "Star Dust", color: "#ffffff", desc: "Drifting starfield" },
  { id: "light-leak", label: "Light Leaks", color: "#ff7b00", desc: "Cinematic film light leaks" },
  { id: "light-rays", label: "God Rays", color: "#fff1c1", desc: "Heavenly light beams from above" },
  { id: "islamic-pattern", label: "Islamic Geometry", color: "#d4af37", desc: "Rotating gold geometric star pattern" },
  { id: "animated-gradient", label: "Animated Background", color: "#7C3AED", desc: "Flowing gradient background" },
  { id: "film-grain", label: "Film Grain", color: "#ffffff", desc: "Analog film texture" },
  { id: "old-film", label: "Old Film", color: "#d9b77e", desc: "Scratches, flicker and sepia" },
  { id: "vignette", label: "Vignette", color: "#000000", desc: "Dark cinematic edges" },
  { id: "letterbox", label: "Cinema Bars", color: "#000000", desc: "Widescreen letterbox bars" },
  { id: "glitch", label: "Glitch", color: "#00ffff", desc: "Digital RGB glitch" },
  { id: "flash", label: "Flash Pulse", color: "#ffffff", desc: "Beat flash" },
  { id: "color-overlay", label: "Color Wash", color: "#7C3AED", desc: "Tinted colour overlay" },
];

function heart(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  ctx.beginPath();
  ctx.moveTo(x, y + s * 0.3);
  ctx.bezierCurveTo(x, y, x - s * 0.5, y, x - s * 0.5, y + s * 0.3);
  ctx.bezierCurveTo(x - s * 0.5, y + s * 0.6, x, y + s * 0.8, x, y + s);
  ctx.bezierCurveTo(x, y + s * 0.8, x + s * 0.5, y + s * 0.6, x + s * 0.5, y + s * 0.3);
  ctx.bezierCurveTo(x + s * 0.5, y, x, y, x, y + s * 0.3);
  ctx.fill();
}

function star4(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.quadraticCurveTo(x, y, x, y + r);
  ctx.quadraticCurveTo(x, y, x - r, y);
  ctx.quadraticCurveTo(x, y, x, y - r);
  ctx.fill();
}

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace("#", "");
  const n = parseInt(h.length === 3 ? h.split("").map((c) => c + c).join("") : h.slice(0, 6), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
const rgba = (hex: string, a: number) => {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r},${g},${b},${a})`;
};

/** Draw an effect clip for local time lt. Design-space coordinates. */
export function drawEffect(ctx: CanvasRenderingContext2D, clip: Clip, lt: number, W: number, H: number, frameSeed = 0) {
  const type = clip.effect!;
  const color = clip.effectColor || EFFECTS.find((e) => e.id === clip.effect)?.color || "#ffffff";
  const k = clip.effectIntensity ?? 0.7;
  // clip fade in/out is applied by the compositor
  ctx.save();
  ctx.globalAlpha = clip.transform.opacity;

  switch (type) {
    case "particles-sparkle": {
      ctx.globalCompositeOperation = "lighter";
      const n = Math.round(30 + k * 90);
      for (let i = 0; i < n; i++) {
        const x = rand(i) * W;
        const y = ((rand(i + 99) * H - lt * (20 + rand(i + 5) * 60)) % H + H) % H;
        const tw = 0.5 + 0.5 * Math.sin(lt * (3 + rand(i + 7) * 5) + i);
        const r = (4 + rand(i + 3) * 14) * tw;
        ctx.fillStyle = rgba(color, 0.9 * tw);
        ctx.shadowColor = color;
        ctx.shadowBlur = 20;
        star4(ctx, x, y, r);
      }
      break;
    }
    case "particles-bokeh": {
      ctx.globalCompositeOperation = "screen";
      const n = Math.round(10 + k * 30);
      for (let i = 0; i < n; i++) {
        const r = 30 + rand(i + 1) * 110;
        const x = rand(i) * W + Math.sin(lt * 0.3 + i) * 60;
        const y = rand(i + 50) * H + Math.cos(lt * 0.25 + i * 2) * 80;
        const a = 0.08 + 0.18 * (0.5 + 0.5 * Math.sin(lt + i));
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, rgba(color, a * 1.6));
        g.addColorStop(0.7, rgba(color, a));
        g.addColorStop(1, rgba(color, 0));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case "particles-hearts": {
      const n = Math.round(8 + k * 30);
      for (let i = 0; i < n; i++) {
        const speed = 80 + rand(i + 3) * 160;
        const s = 24 + rand(i + 1) * 50;
        const y = H + s - ((lt * speed + rand(i + 9) * (H + 200)) % (H + 200));
        const x = rand(i) * W + Math.sin(lt * 2 + i) * 30;
        ctx.fillStyle = rgba(color, 0.55 + 0.4 * rand(i + 4));
        heart(ctx, x, y, s);
      }
      break;
    }
    case "particles-confetti": {
      const cols = ["#FF595E", "#FFCA3A", "#8AC926", "#1982C4", "#6A4C93", "#ffffff"];
      const n = Math.round(60 + k * 160);
      for (let i = 0; i < n; i++) {
        const speed = 150 + rand(i + 3) * 250;
        const y = ((lt * speed + rand(i + 9) * H * 1.5) % (H + 100)) - 50;
        const x = rand(i) * W + Math.sin(lt * 3 + i) * 40;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(lt * (2 + rand(i) * 6) + i);
        ctx.scale(1, Math.abs(Math.sin(lt * 4 + i)));
        ctx.fillStyle = cols[i % cols.length];
        ctx.fillRect(-8, -14, 16, 28);
        ctx.restore();
      }
      break;
    }
    case "particles-snow": {
      const n = Math.round(60 + k * 200);
      ctx.fillStyle = rgba(color, 0.9);
      for (let i = 0; i < n; i++) {
        const sz = 2 + rand(i + 2) * 7;
        const y = ((lt * (40 + sz * 15) + rand(i + 9) * H) % (H + 20)) - 10;
        const x = rand(i) * W + Math.sin(lt + i) * 25;
        ctx.beginPath();
        ctx.arc(x, y, sz, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case "particles-stars": {
      ctx.globalCompositeOperation = "lighter";
      const n = Math.round(100 + k * 250);
      for (let i = 0; i < n; i++) {
        const x = ((rand(i) * W + lt * (10 + rand(i + 1) * 40)) % W + W) % W;
        const y = rand(i + 77) * H;
        const tw = 0.4 + 0.6 * Math.abs(Math.sin(lt * 2 + i));
        ctx.fillStyle = rgba(color, tw);
        ctx.fillRect(x, y, 2 + rand(i + 3) * 3, 2 + rand(i + 3) * 3);
      }
      break;
    }
    case "light-leak": {
      ctx.globalCompositeOperation = "screen";
      const blobs = [
        { c: color, ox: 0.1, oy: 0.2, s: 0.9 },
        { c: "#ff2d55", ox: 0.9, oy: 0.7, s: 0.7 },
        { c: "#ffd166", ox: 0.5, oy: 0.05, s: 0.6 },
      ];
      blobs.forEach((b, i) => {
        const x = W * (b.ox + 0.25 * Math.sin(lt * 0.5 + i * 2));
        const y = H * (b.oy + 0.2 * Math.cos(lt * 0.4 + i));
        const r = Math.max(W, H) * b.s * (0.8 + 0.2 * Math.sin(lt + i));
        const a = k * (0.35 + 0.25 * Math.sin(lt * 0.9 + i * 1.7));
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, rgba(b.c, Math.max(0, a)));
        g.addColorStop(1, rgba(b.c, 0));
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, H);
      });
      break;
    }
    case "light-rays": {
      ctx.globalCompositeOperation = "screen";
      const ox = W * 0.5 + Math.sin(lt * 0.3) * W * 0.1;
      const oy = -H * 0.1;
      for (let i = 0; i < 9; i++) {
        const ang = Math.PI / 2 + (i - 4) * 0.12 + Math.sin(lt * 0.4 + i) * 0.03;
        const len = H * 1.3;
        const wdt = 0.03 + rand(i) * 0.05;
        const a = k * (0.12 + 0.1 * Math.sin(lt * 1.2 + i * 1.3));
        const g = ctx.createLinearGradient(ox, oy, ox + Math.cos(ang) * len, oy + Math.sin(ang) * len);
        g.addColorStop(0, rgba(color, Math.max(0, a * 2)));
        g.addColorStop(1, rgba(color, 0));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(ox, oy);
        ctx.lineTo(ox + Math.cos(ang - wdt) * len, oy + Math.sin(ang - wdt) * len);
        ctx.lineTo(ox + Math.cos(ang + wdt) * len, oy + Math.sin(ang + wdt) * len);
        ctx.closePath();
        ctx.fill();
      }
      break;
    }
    case "islamic-pattern": {
      // 8-point star tessellation (rub el hizb motif), slowly rotating, gold lines
      ctx.strokeStyle = rgba(color, 0.35 + 0.4 * k);
      ctx.lineWidth = 3;
      ctx.shadowColor = color;
      ctx.shadowBlur = 12;
      const cell = 220;
      const rot = lt * 0.15;
      for (let gx = -1; gx <= Math.ceil(W / cell) + 1; gx++) {
        for (let gy = -1; gy <= Math.ceil(H / cell) + 1; gy++) {
          const cx = gx * cell + ((gy % 2) * cell) / 2;
          const cy = gy * cell * 0.9;
          const r = cell * 0.42;
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(rot * (gy % 2 ? 1 : -1));
          for (const off of [0, Math.PI / 4]) {
            ctx.beginPath();
            for (let j = 0; j < 4; j++) {
              const a = off + (j * Math.PI) / 2;
              const px = Math.cos(a) * r,
                py = Math.sin(a) * r;
              if (j === 0) ctx.moveTo(px, py);
              else ctx.lineTo(px, py);
            }
            ctx.closePath();
            ctx.stroke();
          }
          ctx.beginPath();
          ctx.arc(0, 0, r * 0.35, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
      }
      break;
    }
    case "animated-gradient": {
      const a = lt * 0.4;
      const g = ctx.createLinearGradient(
        W / 2 + Math.cos(a) * W,
        H / 2 + Math.sin(a) * H,
        W / 2 - Math.cos(a) * W,
        H / 2 - Math.sin(a) * H,
      );
      g.addColorStop(0, color);
      g.addColorStop(0.5, clip.threeColor2 || "#0ea5e9");
      g.addColorStop(1, "#111827");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      ctx.globalCompositeOperation = "screen";
      for (let i = 0; i < 5; i++) {
        const x = W * (0.5 + 0.4 * Math.sin(lt * 0.3 + i * 1.3));
        const y = H * (0.5 + 0.4 * Math.cos(lt * 0.27 + i * 2.1));
        const r = W * 0.6;
        const rg = ctx.createRadialGradient(x, y, 0, x, y, r);
        rg.addColorStop(0, `rgba(255,255,255,${0.08 * k})`);
        rg.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = rg;
        ctx.fillRect(0, 0, W, H);
      }
      break;
    }
    case "film-grain": {
      ctx.globalCompositeOperation = "overlay";
      ctx.globalAlpha *= 0.3 * k + 0.05;
      const f = Math.floor(lt * 24) + frameSeed;
      for (let i = 0; i < 2500; i++) {
        const v = rand(i + f * 3000) > 0.5 ? 255 : 0;
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(rand(i * 2 + f) * W, rand(i * 3 + f + 1) * H, 3, 3);
      }
      break;
    }
    case "old-film": {
      const f = Math.floor(lt * 18);
      ctx.globalCompositeOperation = "multiply";
      ctx.fillStyle = rgba(color, 0.35 * k);
      ctx.fillRect(0, 0, W, H);
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = 0.12 * k * (0.5 + rand(f));
      ctx.fillStyle = "#000";
      ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = 0.5 * k;
      ctx.strokeStyle = "rgba(255,255,255,0.6)";
      ctx.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        if (rand(f * 7 + i) > 0.5) continue;
        const x = rand(f * 13 + i) * W;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x + (rand(f + i) - 0.5) * 30, H);
        ctx.stroke();
      }
      for (let i = 0; i < 6; i++) {
        ctx.fillStyle = "rgba(0,0,0,0.5)";
        ctx.beginPath();
        ctx.arc(rand(f * 5 + i) * W, rand(f * 11 + i) * H, rand(f + i * 3) * 4 + 1, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case "vignette": {
      const r = Math.hypot(W, H) / 2;
      const g = ctx.createRadialGradient(W / 2, H / 2, r * (0.6 - 0.35 * k), W / 2, H / 2, r);
      g.addColorStop(0, "rgba(0,0,0,0)");
      g.addColorStop(1, rgba(color, 0.95));
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      break;
    }
    case "letterbox": {
      const bar = (H - (W / 2.39)) / 2;
      const b = Math.max(H * 0.06, Math.min(bar, H * 0.18)) * k * 1.3;
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, W, b);
      ctx.fillRect(0, H - b, W, b);
      break;
    }
    case "glitch": {
      const f = Math.floor(lt * 12);
      if (rand(f) < 0.35 * k + 0.1) {
        ctx.globalCompositeOperation = "screen";
        for (let i = 0; i < 8; i++) {
          const y = rand(f * 9 + i) * H;
          const h = 10 + rand(f * 3 + i) * 80;
          ctx.fillStyle = i % 2 ? "rgba(0,255,255,0.35)" : "rgba(255,0,128,0.35)";
          ctx.fillRect((rand(f + i) - 0.5) * 60, y, W, h);
        }
      }
      break;
    }
    case "flash": {
      const beat = (lt % 1) / 1;
      ctx.fillStyle = rgba(color, Math.max(0, 1 - beat * 4) * 0.8 * k);
      ctx.fillRect(0, 0, W, H);
      break;
    }
    case "color-overlay": {
      ctx.globalCompositeOperation = "soft-light";
      ctx.fillStyle = rgba(color, 0.6 * k);
      ctx.fillRect(0, 0, W, H);
      break;
    }
  }
  ctx.restore();
}
