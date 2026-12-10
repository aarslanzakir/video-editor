import type { CaptionStyle, Clip, TextStyle } from "../types";
import { fontFamily } from "../fontRegistry";

export const ease = {
  outCubic: (x: number) => 1 - Math.pow(1 - x, 3),
  inOutCubic: (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2),
  outBack: (x: number) => {
    const c1 = 1.70158,
      c3 = c1 + 1;
    return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
  },
  outBounce: (x: number) => {
    const n1 = 7.5625,
      d1 = 2.75;
    if (x < 1 / d1) return n1 * x * x;
    if (x < 2 / d1) return n1 * (x -= 1.5 / d1) * x + 0.75;
    if (x < 2.5 / d1) return n1 * (x -= 2.25 / d1) * x + 0.9375;
    return n1 * (x -= 2.625 / d1) * x + 0.984375;
  },
};
const clamp01 = (x: number) => Math.max(0, Math.min(1, x));

export function fontString(s: TextStyle, size = s.size) {
  return `${s.italic ? "italic " : ""}${s.weight} ${size}px ${fontFamily(s.font)}`;
}

const isRtlText = (t: string) => /[؀-ۿݐ-ݿ]/.test(t);

/** Word-wrap text into lines that fit maxW. Respects explicit newlines. */
export function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const out: string[] = [];
  for (const para of text.split("\n")) {
    const words = para.split(/\s+/).filter(Boolean);
    if (!words.length) {
      out.push("");
      continue;
    }
    let line = words[0];
    for (let i = 1; i < words.length; i++) {
      const test = line + " " + words[i];
      if (ctx.measureText(test).width > maxW) {
        out.push(line);
        line = words[i];
      } else line = test;
    }
    out.push(line);
  }
  return out;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, Math.min(r, h / 2, w / 2));
}

/** Paint one run of text honoring stroke / glow / gradient. */
function paintText(ctx: CanvasRenderingContext2D, s: TextStyle, str: string, x: number, y: number, lineH: number) {
  if (s.glow > 0) {
    ctx.save();
    ctx.shadowColor = s.color;
    ctx.shadowBlur = 30 * s.glow + 10;
    ctx.fillStyle = s.color;
    ctx.globalAlpha *= 0.9;
    ctx.fillText(str, x, y);
    ctx.shadowBlur = 60 * s.glow;
    ctx.fillText(str, x, y);
    ctx.restore();
  }
  if (s.strokeWidth > 0) {
    ctx.save();
    ctx.lineJoin = "round";
    ctx.miterLimit = 2;
    ctx.strokeStyle = s.strokeColor;
    ctx.lineWidth = s.strokeWidth;
    ctx.shadowColor = s.shadowColor;
    ctx.shadowBlur = s.shadowBlur;
    ctx.strokeText(str, x, y);
    ctx.restore();
  }
  ctx.save();
  if (!s.strokeWidth) {
    ctx.shadowColor = s.shadowColor;
    ctx.shadowBlur = s.shadowBlur;
    ctx.shadowOffsetY = s.shadowBlur ? 3 : 0;
  }
  if (s.gradient) {
    const g = ctx.createLinearGradient(0, y - lineH * 0.8, 0, y + lineH * 0.2);
    g.addColorStop(0, s.color);
    g.addColorStop(1, s.gradient);
    ctx.fillStyle = g;
  } else ctx.fillStyle = s.color;
  ctx.fillText(str, x, y);
  ctx.restore();
}

/**
 * Draw an animated text clip. Coordinates are design space (project w×h).
 */
export function drawTextClip(ctx: CanvasRenderingContext2D, clip: Clip, lt: number, W: number, H: number) {
  const s = clip.textStyle!;
  const anim = clip.textAnim!;
  const raw = clip.text || "";
  const text = s.uppercase ? raw.toUpperCase() : raw;
  const dur = clip.duration;
  const pin = anim.in === "none" ? 1 : clamp01(lt / Math.max(0.01, anim.inDuration));
  const pout = anim.out === "none" ? 0 : clamp01((lt - (dur - anim.outDuration)) / Math.max(0.01, anim.outDuration));

  ctx.save();
  ctx.font = fontString(s);
  if ("letterSpacing" in ctx) (ctx as any).letterSpacing = `${s.letterSpacing}px`;
  ctx.textBaseline = "alphabetic";
  const maxW = W * s.maxWidth;
  const lines = wrapLines(ctx, text, maxW);
  const lineH = s.size * s.lineHeight;
  const widths = lines.map((l) => ctx.measureText(l).width);
  const blockW = Math.max(1, ...widths);
  const blockH = lines.length * lineH;

  const tr = clip.transform;
  let cx = W / 2 + tr.x;
  let cy = H / 2 + tr.y;
  let alpha = tr.opacity;
  let scale = tr.scale;
  let dx = 0,
    dy = 0,
    blur = 0,
    rot = tr.rotation;

  // ---- in animation
  const ei = ease.outCubic(pin);
  switch (anim.in) {
    case "fade":
      alpha *= pin;
      break;
    case "slide-up":
      alpha *= pin;
      dy += (1 - ei) * 160;
      break;
    case "slide-down":
      alpha *= pin;
      dy -= (1 - ei) * 160;
      break;
    case "slide-left":
      alpha *= pin;
      dx += (1 - ei) * 300;
      break;
    case "pop":
      alpha *= clamp01(pin * 3);
      scale *= 0.3 + 0.7 * ease.outBack(pin);
      break;
    case "zoom-out":
      alpha *= pin;
      scale *= 1 + (1 - ei) * 1.5;
      break;
    case "blur-in":
      alpha *= pin;
      blur += (1 - pin) * 24;
      break;
    case "bounce":
      alpha *= clamp01(pin * 4);
      dy -= (1 - ease.outBounce(pin)) * 300;
      break;
  }
  // ---- out animation
  const eo = ease.inOutCubic(pout);
  switch (anim.out) {
    case "fade":
      alpha *= 1 - pout;
      break;
    case "slide-up":
      alpha *= 1 - pout;
      dy -= eo * 160;
      break;
    case "slide-down":
      alpha *= 1 - pout;
      dy += eo * 160;
      break;
    case "pop":
      scale *= 1 - eo * 0.9;
      alpha *= 1 - pout;
      break;
    case "zoom-in":
      scale *= 1 + eo * 1.2;
      alpha *= 1 - pout;
      break;
    case "blur-out":
      blur += pout * 24;
      alpha *= 1 - pout;
      break;
  }
  // ---- loop
  let glowBoost = 0;
  switch (anim.loop) {
    case "float":
      dy += Math.sin(lt * 2) * 14;
      rot += Math.sin(lt * 1.3) * 1.5;
      break;
    case "pulse":
      scale *= 1 + Math.sin(lt * 5) * 0.04;
      break;
    case "glow":
      glowBoost = 0.5 + 0.5 * Math.sin(lt * 4);
      break;
    case "shake":
      dx += Math.sin(lt * 47) * 4;
      dy += Math.cos(lt * 39) * 4;
      break;
  }
  if (alpha <= 0.001) {
    ctx.restore();
    return;
  }

  const style: TextStyle = glowBoost ? { ...s, glow: Math.min(1, s.glow + glowBoost * 0.7) } : s;
  ctx.globalAlpha = alpha;
  if (blur > 0.3) ctx.filter = `blur(${blur}px)`;
  ctx.translate(cx + dx, cy + dy);
  ctx.rotate((rot * Math.PI) / 180);
  ctx.scale(scale * (tr.flipX ? -1 : 1), scale);

  const variant = clip.variant || "plain";
  const accent = clip.accentColor || "#7C3AED";
  const rtl = isRtlText(text);
  ctx.direction = rtl ? "rtl" : "ltr";

  // Typewriter / letters: how many characters are visible
  let visibleChars = Infinity;
  if (anim.in === "typewriter") visibleChars = Math.floor(text.length * pin);

  const top = -blockH / 2;
  const alignX = (w: number) => (s.align === "left" ? -blockW / 2 : s.align === "right" ? blockW / 2 - w : -w / 2);

  // ---- variant backgrounds
  if (variant === "lower-third") {
    const pad = s.bgPadding;
    const barW = (blockW + pad * 2) * ei;
    ctx.fillStyle = accent;
    ctx.fillRect(-blockW / 2 - pad - 14, top - pad, 10, blockH + pad * 2);
    ctx.fillStyle = s.background || "rgba(0,0,0,0.65)";
    ctx.fillRect(-blockW / 2 - pad, top - pad, barW, blockH + pad * 2);
    ctx.save();
    ctx.beginPath();
    ctx.rect(-blockW / 2 - pad, top - pad, barW, blockH + pad * 2);
    ctx.clip();
  } else if (variant === "title-card" || (variant === "plain" && s.background)) {
    const pad = s.bgPadding;
    ctx.fillStyle = s.background || "rgba(0,0,0,0.55)";
    roundRect(ctx, -blockW / 2 - pad, top - pad * 0.7, blockW + pad * 2, blockH + pad * 1.4, s.bgRadius);
    ctx.fill();
    if (variant === "title-card") {
      ctx.strokeStyle = accent;
      ctx.lineWidth = 4;
      ctx.stroke();
    }
  } else if (variant === "badge") {
    const pad = s.bgPadding;
    ctx.fillStyle = accent;
    roundRect(ctx, -blockW / 2 - pad * 1.4, top - pad * 0.6, blockW + pad * 2.8, blockH + pad * 1.2, 999);
    ctx.fill();
  } else if (variant === "news-ticker") {
    // full-width bar; the text scrolls
    ctx.restore();
    drawTicker(ctx, clip, lt, W, H);
    return;
  }

  // ---- text lines
  let shown = 0;
  lines.forEach((line, i) => {
    const w = widths[i];
    const baseline = top + (i + 0.8) * lineH;
    let x = alignX(w);
    if (rtl) x += w; // rtl draws from the right edge
    ctx.textAlign = rtl ? "right" : "left";
    if (anim.in === "letters" || anim.loop === "wave") {
      // per-character animation
      const chars = Array.from(line);
      let cxp = rtl ? x - w : x;
      const n = Math.max(1, text.length);
      ctx.textAlign = "left";
      chars.forEach((ch, k) => {
        const idx = shown + k;
        const cw = ctx.measureText(ch).width + s.letterSpacing;
        let a = 1,
          oy = 0;
        if (anim.in === "letters") {
          const st = (idx / n) * 0.6;
          const lp = clamp01((pin - st) / 0.4);
          a = lp;
          oy = (1 - ease.outBack(lp)) * 60;
        }
        if (anim.loop === "wave") oy += Math.sin(lt * 5 + idx * 0.5) * 12;
        if (a > 0) {
          ctx.save();
          ctx.globalAlpha *= a;
          paintText(ctx, style, ch, cxp, baseline + oy, lineH);
          ctx.restore();
        }
        cxp += cw;
      });
    } else {
      let str = line;
      if (visibleChars !== Infinity) {
        const remain = Math.max(0, visibleChars - shown);
        str = line.slice(0, remain);
      }
      if (str) paintText(ctx, style, str, x, baseline, lineH);
    }
    shown += line.length + 1;
  });
  if (variant === "lower-third") ctx.restore();
  ctx.restore();
}

function drawTicker(ctx: CanvasRenderingContext2D, clip: Clip, lt: number, W: number, H: number) {
  const s = clip.textStyle!;
  const accent = clip.accentColor || "#dc2626";
  const barH = s.size * 1.6;
  const y = H / 2 + clip.transform.y - barH / 2;
  ctx.save();
  ctx.globalAlpha = clip.transform.opacity;
  ctx.fillStyle = s.background || "rgba(10,10,20,0.85)";
  ctx.fillRect(0, y, W, barH);
  ctx.fillStyle = accent;
  const labelW = s.size * 4.2;
  ctx.fillRect(0, y, labelW, barH);
  ctx.font = fontString(s, s.size * 0.7);
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#fff";
  ctx.textAlign = "center";
  ctx.fillText("LIVE", labelW / 2, y + barH / 2);
  ctx.beginPath();
  ctx.rect(labelW, y, W - labelW, barH);
  ctx.clip();
  ctx.font = fontString(s);
  ctx.textAlign = "left";
  const txt = (s.uppercase ? (clip.text || "").toUpperCase() : clip.text || "") + "   •   ";
  const tw = ctx.measureText(txt).width;
  const speed = 220;
  let x = W - ((lt * speed) % (tw + W));
  ctx.fillStyle = s.color;
  for (let k = 0; k < 3; k++) ctx.fillText(txt, x + k * tw, y + barH / 2);
  ctx.restore();
}

// ---------------------------------------------------------------------------
// Captions
// ---------------------------------------------------------------------------

export function drawCaption(ctx: CanvasRenderingContext2D, clip: Clip, lt: number, cs: CaptionStyle, W: number, H: number) {
  const words = clip.words && clip.words.length ? clip.words : [{ text: clip.text || "", start: 0, end: clip.duration }];
  const s = cs.text;
  ctx.save();
  ctx.font = fontString(s);
  ctx.textBaseline = "alphabetic";
  const rtl = cs.rtl || isRtlText(clip.text || "");
  const space = ctx.measureText(" ").width;
  const lineH = s.size * (rtl ? 1.7 : s.lineHeight);
  const maxW = W * s.maxWidth;
  const disp = words.map((w) => (s.uppercase ? w.text.toUpperCase() : w.text));
  let active = words.findIndex((w) => lt >= w.start && lt < w.end);
  if (active < 0) {
    // between words: keep the last spoken word highlighted
    for (let i = words.length - 1; i >= 0; i--) if (lt >= words[i].start) { active = i; break; }
  }

  const cx = W / 2 + clip.transform.x;
  const cy = H * cs.position + clip.transform.y;
  const fadeIn = clamp01(lt / 0.15);
  const fadeOut = clamp01((clip.duration - lt) / 0.15);
  ctx.globalAlpha = Math.min(fadeIn, fadeOut) * clip.transform.opacity;

  if (cs.mode === "word-by-word") {
    if (active < 0) return ctx.restore();
    const w = words[active];
    const p = clamp01((lt - w.start) / 0.18);
    const sc = (0.6 + 0.4 * ease.outBack(p)) * clip.transform.scale;
    ctx.translate(cx, cy);
    ctx.scale(sc, sc);
    ctx.textAlign = "center";
    paintText(ctx, { ...s, color: cs.highlightColor }, disp[active], 0, 0, lineH);
    return ctx.restore();
  }

  // layout words into lines
  const widths = disp.map((d) => ctx.measureText(d).width);
  const lines: number[][] = [];
  let cur: number[] = [];
  let curW = 0;
  disp.forEach((_, i) => {
    const add = (cur.length ? space : 0) + widths[i];
    if (cur.length && curW + add > maxW) {
      lines.push(cur);
      cur = [i];
      curW = widths[i];
    } else {
      cur.push(i);
      curW += add;
    }
  });
  if (cur.length) lines.push(cur);

  ctx.translate(cx, cy);
  ctx.scale(clip.transform.scale, clip.transform.scale);
  const totalH = lines.length * lineH;
  ctx.textAlign = "left";
  lines.forEach((ln, li) => {
    const lw = ln.reduce((a, i, k) => a + widths[i] + (k ? space : 0), 0);
    const y = -totalH / 2 + (li + 0.8) * lineH;
    let x = rtl ? lw / 2 : -lw / 2;
    for (const i of ln) {
      const wx = rtl ? x - widths[i] : x;
      const isActive = i === active;
      const spoken = i <= active;
      let st: TextStyle = s;
      let oy = 0;
      let sc = 1;
      if (cs.mode === "karaoke") {
        st = isActive ? { ...s, color: cs.highlightColor } : s;
        if (isActive) sc = 1.08;
      } else if (cs.mode === "bounce") {
        if (isActive) {
          const p = clamp01((lt - words[i].start) / 0.25);
          oy = -Math.sin(p * Math.PI) * s.size * 0.25;
          st = { ...s, color: cs.highlightColor };
        } else if (!spoken) st = { ...s, color: "rgba(255,255,255,0.7)" };
      } else if (cs.mode === "highlight-box") {
        if (isActive) {
          ctx.save();
          ctx.fillStyle = cs.highlightBg;
          roundRect(ctx, wx - s.size * 0.15, y - s.size * 0.95, widths[i] + s.size * 0.3, s.size * 1.25, s.size * 0.25);
          ctx.fill();
          ctx.restore();
        }
      }
      if (sc !== 1) {
        ctx.save();
        ctx.translate(wx + widths[i] / 2, y - s.size * 0.35);
        ctx.scale(sc, sc);
        paintText(ctx, st, disp[i], -widths[i] / 2, s.size * 0.35, lineH);
        ctx.restore();
      } else paintText(ctx, st, disp[i], wx, y + oy, lineH);
      x += rtl ? -(widths[i] + space) : widths[i] + space;
    }
  });
  ctx.restore();
}
