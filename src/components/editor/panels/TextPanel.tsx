"use client";
import { useEffect, useRef, useState } from "react";
import clsx from "clsx";
import { addText } from "@/lib/actions";
import { defaultTextAnim, defaultTextStyle, makeClip } from "@/lib/defaults";
import type { Clip, TextStyle } from "@/lib/types";
import { ensureFontsLoaded } from "@/lib/fontRegistry";
import { drawTextClip } from "@/lib/engine/text";
import { PanelHeader } from "../../ui";

type Preset = { label: string; text: string; style: Partial<TextStyle>; clip?: Partial<Clip>; bg?: string };
const anim = defaultTextAnim;
const at = (x: number, y: number) => ({ transform: { x, y, scale: 1, rotation: 0, opacity: 1, flipX: false } });

const GROUPS: { name: string; presets: Preset[] }[] = [
  {
    name: "Modern",
    presets: [
      { label: "Gradient Pop", text: "Big News!", style: { font: "poppins", size: 130, weight: 900, color: "#ffffff", gradient: "#c084fc", shadowBlur: 24 }, clip: { textAnim: anim({ in: "pop", loop: "pulse" }) } },
      { label: "Sticker Pill", text: "NEW ARRIVAL", style: { font: "montserrat", size: 70, weight: 900, color: "#111827", background: "#facc15", bgPadding: 34, bgRadius: 80, shadowBlur: 0 }, clip: { textAnim: anim({ in: "bounce" }) } },
      { label: "Glass Label", text: "Premium Quality", style: { font: "inter", size: 64, weight: 600, color: "#ffffff", background: "rgba(255,255,255,0.18)", bgPadding: 30, bgRadius: 28, shadowBlur: 0 }, clip: { textAnim: anim({ in: "blur-in" }) } },
      { label: "Kinetic Bold", text: "MAKE IT\nHAPPEN", style: { font: "anton", size: 160, color: "#ffffff", uppercase: true, lineHeight: 1, shadowBlur: 30 }, clip: { textAnim: anim({ in: "letters" }) } },
      { label: "Outline Hook", text: "Ruko zara!", style: { font: "anton", size: 150, color: "#FFD60A", strokeColor: "#000000", strokeWidth: 16 }, clip: { textAnim: anim({ in: "bounce", loop: "shake" }) } },
      { label: "Neon", text: "OPEN NOW", style: { font: "bebas", size: 170, color: "#7df9ff", glow: 0.9, shadowBlur: 0 }, clip: { textAnim: anim({ in: "blur-in", loop: "glow" }) } },
      { label: "Minimal Caps", text: "less is more", style: { font: "montserrat", size: 60, weight: 400, color: "#ffffff", letterSpacing: 18, uppercase: true, shadowBlur: 10 }, clip: { textAnim: anim({ in: "fade" }) } },
      { label: "Soft Script", text: "Thank you", style: { font: "greatvibes", size: 170, weight: 400, color: "#ffffff", gradient: "#fbcfe8" }, clip: { textAnim: anim({ in: "blur-in", loop: "float" }) } },
    ],
  },
  {
    name: "Business & Printing",
    presets: [
      { label: "Question Hook", text: "Printing ka kaam?", style: { font: "anton", size: 130, color: "#ffffff", strokeColor: "#000000", strokeWidth: 10, uppercase: true }, clip: { textAnim: anim({ in: "pop", loop: "pulse" }) } },
      { label: "Call Now", text: "📞 0300-1234567", style: { font: "montserrat", size: 72, weight: 900, color: "#ffffff", background: "#2563eb", bgPadding: 34, bgRadius: 80, shadowBlur: 0 }, clip: { textAnim: anim({ in: "slide-up", loop: "pulse" }) } },
      { label: "WhatsApp CTA", text: "WhatsApp karein", style: { font: "montserrat", size: 72, weight: 900, color: "#ffffff", background: "#16a34a", bgPadding: 34, bgRadius: 80, shadowBlur: 0 }, clip: { textAnim: anim({ in: "bounce", loop: "pulse" }) } },
      { label: "Price Badge", text: "Sirf Rs. 999", style: { font: "oswald", size: 76 }, clip: { variant: "badge", accentColor: "#ef4444" } },
      { label: "Services List", text: "✔ Flex printing\n✔ Visiting cards\n✔ Shadi cards", style: { font: "poppins", size: 64, weight: 700, align: "left", lineHeight: 1.4, background: "rgba(0,0,0,0.55)", bgPadding: 36, bgRadius: 24, shadowBlur: 0 }, clip: { textAnim: anim({ in: "slide-left" }) } },
      { label: "Lower third", text: "Your Printing Press\nFlex · Cards · Stickers", style: { font: "montserrat", size: 54, align: "left", maxWidth: 0.7 }, clip: { variant: "lower-third", accentColor: "#facc15", ...at(-120, 600), textAnim: anim({ in: "slide-left" }) } },
      { label: "Offer Ticker", text: "Special offer: 1000 visiting cards sirf Rs. 1,499 — aaj hi order karein", style: { font: "oswald", size: 54, shadowBlur: 0 }, clip: { variant: "news-ticker", accentColor: "#dc2626", ...at(0, 800), textAnim: anim({ in: "none", out: "none" }) } },
      { label: "Address Card", text: "📍 Main Bazaar, Your City", style: { font: "poppins", size: 56, weight: 600, color: "#111827", background: "#ffffff", bgPadding: 30, bgRadius: 20, shadowBlur: 0 }, clip: { textAnim: anim({ in: "slide-up" }) } },
    ],
  },
  {
    name: "Urdu & Punjabi",
    presets: [
      { label: "Urdu Headline", text: "آج ہی آرڈر کریں", style: { font: "nastaliq", size: 110, weight: 700, color: "#facc15", lineHeight: 1.9, background: "rgba(0,0,0,0.6)", bgPadding: 30, bgRadius: 24 }, clip: { textAnim: anim({ in: "fade" }) } },
      { label: "Urdu (Nastaliq)", text: "خوش آمدید", style: { font: "nastaliq", size: 110, weight: 700, lineHeight: 1.9 } },
      { label: "Punjabi (Shahmukhi)", text: "جی آیاں نوں", style: { font: "nastaliq", size: 110, weight: 700, color: "#ffffff", gradient: "#fde68a", lineHeight: 1.9 }, clip: { textAnim: anim({ in: "blur-in" }) } },
      { label: "Arabic (Amiri)", text: "ٱلْحَمْدُ لِلَّٰهِ", style: { font: "amiri", size: 120, color: "#f8e7a1", gradient: "#d4af37", glow: 0.4 } },
    ],
  },
  {
    name: "Classic",
    presets: [
      { label: "Big Heading", text: "Your Title", style: { font: "anton", size: 140, uppercase: true } },
      { label: "Subheading", text: "Subtitle goes here", style: { font: "poppins", size: 64, weight: 600 }, clip: { textAnim: anim({ in: "slide-up" }) } },
      { label: "Body text", text: "Write something meaningful", style: { font: "inter", size: 52, weight: 500 }, clip: { textAnim: anim({ in: "fade" }) } },
      { label: "Gold Luxury", text: "LUXURY", style: { font: "cinzel", size: 120, color: "#fff3c4", gradient: "#b8860b", letterSpacing: 10 }, clip: { textAnim: anim({ in: "letters" }) } },
      { label: "Typewriter", text: "Once upon a time…", style: { font: "playfair", size: 70, italic: true }, clip: { textAnim: anim({ in: "typewriter", inDuration: 1.8 }) } },
      { label: "Title card", text: "Chapter One", style: { font: "playfair", size: 96, background: "rgba(0,0,0,0.5)" }, clip: { variant: "title-card", accentColor: "#f5c76b" } },
      { label: "Wavy letters", text: "Party Time", style: { font: "poppins", size: 110, color: "#ff4d9d" }, clip: { textAnim: anim({ in: "letters", loop: "wave" }) } },
    ],
  },
];

const PW = 1080,
  PH = 720;
const BG = "linear-gradient(135deg,#1f2937,#111827 60%,#312e81)";
const previews = new Map<string, string>();

/** The preset drawn by the real text renderer (fully animated in, centred). */
function PresetPreview({ p }: { p: Preset }) {
  const [url, setUrl] = useState(() => previews.get(p.label) || "");
  const done = useRef(false);
  useEffect(() => {
    if (previews.has(p.label) || done.current) return;
    done.current = true;
    void ensureFontsLoaded().then(() => {
      const c = document.createElement("canvas");
      const s = 300 / PW;
      c.width = 300;
      c.height = Math.round(PH * s);
      const ctx = c.getContext("2d")!;
      ctx.scale(s, s);
      const clip = makeClip("text", "", { text: p.text, duration: 4, ...p.clip, ...at(0, 0), textStyle: defaultTextStyle(p.style), textAnim: { ...(p.clip?.textAnim || defaultTextAnim()), in: "none", out: "none" } });
      const fit = clip.variant === "news-ticker" ? 1 : Math.min(1, 900 / Math.max(1, measure(ctx, clip)));
      ctx.translate(PW / 2, PH / 2);
      ctx.scale(fit, fit);
      ctx.translate(-PW / 2, -PH / 2);
      drawTextClip(ctx, clip, 2, PW, PH);
      const u = c.toDataURL("image/png");
      previews.set(p.label, u);
      setUrl(u);
    });
  }, [p]);
  return url ? <img src={url} alt="" className="h-full w-full object-contain" draggable={false} /> : null;
}

function measure(ctx: CanvasRenderingContext2D, c: Clip) {
  const s = c.textStyle!;
  ctx.save();
  ctx.font = `${s.italic ? "italic " : ""}${s.weight} ${s.size}px sans-serif`;
  const w = Math.max(...(c.text || "").split("\n").map((l) => ctx.measureText(s.uppercase ? l.toUpperCase() : l).width)) + s.bgPadding * 2;
  ctx.restore();
  return w;
}

export default function TextPanel() {
  const [group, setGroup] = useState(GROUPS[0].name);
  const presets = GROUPS.find((g) => g.name === group)!.presets;
  return (
    <div>
      <PanelHeader title="Text & titles" sub="Tap a style to add it at the playhead, then type your words" />
      <div className="flex gap-1.5 overflow-x-auto px-3 pb-1 pt-3">
        {GROUPS.map((g) => (
          <button key={g.name} onClick={() => setGroup(g.name)} className={clsx("shrink-0 rounded-full px-3 py-1.5 text-xs", group === g.name ? "bg-accent text-white" : "bg-panel2 text-muted hover:text-white")}>
            {g.name}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2 p-3">
        {presets.map((pr) => (
          <button
            key={pr.label}
            onClick={() => addText(pr.text, { textStyle: defaultTextStyle(pr.style), textAnim: pr.clip?.textAnim || defaultTextAnim(), ...pr.clip, name: pr.label })}
            className="card overflow-hidden text-center transition hover:border-accent active:scale-[0.98]"
          >
            <div className="aspect-[3/2] w-full" style={{ background: BG }}>
              <PresetPreview p={pr} />
            </div>
            <div className="truncate px-1 py-1 text-[10px] text-muted">{pr.label}</div>
          </button>
        ))}
      </div>
    </div>
  );
}
