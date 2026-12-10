"use client";
// Ready-made splash (intro) and end-screen designs. Each template is a function of the
// canvas size and the user's brand details, so it fits 9:16, 1:1 and 16:9 and is pre-filled.
import { nanoid } from "nanoid";
import type { Design, DesignBackground, DesignPurpose, IconLayer, ImageLayer, Layer, ShapeLayer, TextLayer } from "./types";

export interface Brand {
  business: string;
  tagline: string;
  phone: string;
  whatsapp: string;
  address: string;
  website: string;
  logoId: string | null; // media id of the logo image
}

export const DEFAULT_BRAND: Brand = {
  business: "Your Business",
  tagline: "Quality you can trust",
  phone: "0300 1234567",
  whatsapp: "",
  address: "Main Bazaar, Your City",
  website: "",
  logoId: null,
};

const BRAND_KEY = "design-brand";
export function loadBrand(): Brand {
  try {
    return { ...DEFAULT_BRAND, ...JSON.parse(localStorage.getItem(BRAND_KEY) || "{}") };
  } catch {
    return { ...DEFAULT_BRAND };
  }
}
export const saveBrand = (b: Brand) => localStorage.setItem(BRAND_KEY, JSON.stringify(b));

// ---------- layer factories ----------
const base = (name: string, x: number, y: number, w: number, h: number) => ({ id: nanoid(8), name, x, y, w, h, rotation: 0, opacity: 1, shadow: null });

export function textLayer(text: string, x: number, y: number, w: number, over: Partial<TextLayer> = {}): TextLayer {
  return {
    ...base(text.split("\n")[0].slice(0, 24) || "Text", x, y, w, 0),
    type: "text",
    text,
    font: "poppins",
    weight: 700,
    italic: false,
    size: 72,
    color: "#ffffff",
    color2: null,
    align: "center",
    lineHeight: 1.2,
    letterSpacing: 0,
    uppercase: false,
    stroke: null,
    bg: null,
    ...over,
  };
}

export function shapeLayer(shape: ShapeLayer["shape"], x: number, y: number, w: number, h: number, over: Partial<ShapeLayer> = {}): ShapeLayer {
  return { ...base(shape[0].toUpperCase() + shape.slice(1), x, y, w, h), type: "shape", shape, fill: "#7c5cff", fill2: null, angle: 90, radius: 0, stroke: null, ...over };
}

export function iconLayer(icon: IconLayer["icon"], x: number, y: number, size: number, over: Partial<IconLayer> = {}): IconLayer {
  return { ...base("Icon " + icon, x, y, size, size), type: "icon", icon, color: "#ffffff", strokeWidth: 2, bg: null, ...over };
}

export function imageLayer(mediaId: string, x: number, y: number, w: number, h: number, over: Partial<ImageLayer> = {}): ImageLayer {
  return { ...base("Image", x, y, w, h), type: "image", mediaId, fit: "cover", radius: 0, mask: "none", border: null, ...over };
}

export function background(over: Partial<DesignBackground> = {}): DesignBackground {
  return { color: "#111827", color2: null, angle: 180, radial: false, mediaId: null, blur: 0, dim: 0, pattern: "none", patternColor: "#ffffff", patternOpacity: 0.08, vignette: 0, ...over };
}

export function blankDesign(width: number, height: number, name = "Untitled design"): Design {
  return { version: 1, name, width, height, background: background(), layers: [] };
}

const shadow = (blur = 24, color = "rgba(0,0,0,0.55)", y = 6) => ({ color, blur, x: 0, y });

// ---------- templates ----------
export interface DesignTemplate {
  id: string;
  name: string;
  purpose: Exclude<DesignPurpose, "poster">;
  swatch: string; // CSS background shown while the live thumbnail renders
  /** Uses a free printing-press stock photo (needs `npm run stock`). */
  photo?: boolean;
  build: (W: number, H: number, b: Brand) => Design;
}

/** Shared helpers working in a 1080-wide unit system. */
function frame(W: number, H: number) {
  const u = Math.min(W, H) / 1080; // 1 unit = 1px at 1080 wide
  const cx = W / 2;
  const col = Math.min(W * 0.86, 980 * u * (W > H ? 1.6 : 1)); // text column width
  return { u, cx, col, left: cx - col / 2 };
}

function logoOrMonogram(b: Brand, cx: number, cy: number, size: number, ring: string, fill: string, textColor: string): Layer[] {
  if (b.logoId)
    return [imageLayer(b.logoId, cx - size / 2, cy - size / 2, size, size, { name: "Logo", fit: "contain", mask: "circle", border: { color: ring, width: size * 0.03 }, shadow: shadow(30) })];
  const initials = b.business
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();
  return [
    shapeLayer("ellipse", cx - size / 2, cy - size / 2, size, size, { name: "Logo circle", fill, stroke: { color: ring, width: size * 0.03 }, shadow: shadow(30) }),
    textLayer(initials || "AB", cx - size / 2, cy - size * 0.3, size, { name: "Initials", font: "cinzel", size: size * 0.42, color: textColor, lineHeight: 1.4 }),
  ];
}

/**
 * Reference to a downloaded stock photo by part of its file name. Resolved to a real media id
 * (the file is copied into the library) when the template is opened; see resolveStockRefs.
 */
export const stockRef = (match: string) => `stock:${match}`;
export const isStockRef = (id: string | null | undefined): id is string => !!id && id.startsWith("stock:");

const chip = (label: string, x: number, y: number, w: number, u: number, color = "#facc15") =>
  textLayer(label, x, y, w, { name: label, font: "montserrat", weight: 900, size: 34 * u, color: "#111827", bg: { color, padX: 22 * u, padY: 10 * u, radius: 40 * u } });

export const DESIGN_TEMPLATES: DesignTemplate[] = [
  // ----- printing-press photo templates -----
  {
    id: "print-hero",
    name: "Print Shop Hero",
    purpose: "intro",
    photo: true,
    swatch: "linear-gradient(#1e3a8a,#020617)",
    build: (W, H, b) => {
      const { u, cx, col, left } = frame(W, H);
      return {
        version: 1,
        name: `${b.business} – splash`,
        width: W,
        height: H,
        background: background({ color: "#1e3a8a", color2: "#020617", mediaId: stockRef("Wild-Weasel"), dim: 0.25, vignette: 0.5 }),
        layers: [
          shapeLayer("rect", 0, H * 0.45, W, H * 0.55, { name: "Bottom fade", fill: "rgba(2,6,23,0)", fill2: "rgba(2,6,23,0.95)", angle: 0 }),
          iconLayer("printer", cx - 55 * u, H * 0.5, 110 * u, { color: "#111827", bg: "#facc15", strokeWidth: 2.2 }),
          textLayer(b.business.toUpperCase(), left, H * 0.5 + 150 * u, col, { name: "Business name", font: "anton", weight: 400, size: 150 * u, color: "#ffffff", lineHeight: 1.02, shadow: shadow(30) }),
          textLayer(b.tagline, left, H * 0.5 + 520 * u, col, { name: "Tagline", font: "poppins", weight: 400, size: 44 * u, color: "#facc15" }),
          chip("FLEX · PANAFLEX · VISITING CARDS", cx - col / 2, H * 0.92, col, u, "#ffffff"),
        ],
      };
    },
  },
  {
    id: "press-power",
    name: "Printing Ka Kaam?",
    purpose: "intro",
    photo: true,
    swatch: "linear-gradient(#78350f,#000)",
    build: (W, H, b) => {
      const { u, cx, col, left } = frame(W, H);
      return {
        version: 1,
        name: `${b.business} – splash`,
        width: W,
        height: H,
        background: background({ color: "#292524", color2: "#000000", mediaId: stockRef("Web-fed-offset"), dim: 0.55, vignette: 0.7 }),
        layers: [
          shapeLayer("rect", left, H * 0.3, 14 * u, 420 * u, { name: "Accent bar", fill: "#facc15" }),
          textLayer("Printing\nka kaam?", left + 50 * u, H * 0.3, col - 50 * u, { name: "Headline", font: "anton", weight: 400, size: 170 * u, color: "#ffffff", align: "left", lineHeight: 1.0, uppercase: true, shadow: shadow(30) }),
          textLayer("Hum hain na!", left + 50 * u, H * 0.3 + 360 * u, col - 50 * u, { name: "Hook", font: "pacifico", weight: 400, size: 90 * u, color: "#facc15", align: "left", lineHeight: 1.3 }),
          shapeLayer("rect", cx - col / 2, H * 0.78, col, 170 * u, { name: "Name panel", fill: "#facc15", fill2: "#f59e0b", angle: 90, radius: 28 * u, shadow: shadow(30) }),
          textLayer(b.business, cx - col / 2, H * 0.78 + 42 * u, col, { name: "Business name", font: "montserrat", weight: 900, size: 72 * u, color: "#111827", lineHeight: 1.1 }),
        ],
      };
    },
  },
  {
    id: "print-offer-photo",
    name: "Order Now (Photo)",
    purpose: "outro",
    photo: true,
    swatch: "linear-gradient(#be185d,#111827)",
    build: (W, H, b) => {
      const { u, cx, col, left } = frame(W, H);
      const card = H * 0.36;
      return {
        version: 1,
        name: `${b.business} – end screen`,
        width: W,
        height: H,
        background: background({ color: "#111827", color2: "#000000", mediaId: stockRef("TEDxUTM"), blur: 4, dim: 0.5, vignette: 0.5 }),
        layers: [
          textLayer("Apna order\nabhi dein", left, H * 0.12, col, { name: "Headline", font: "anton", weight: 400, size: 140 * u, color: "#ffffff", lineHeight: 1.05, uppercase: true, shadow: shadow(30) }),
          shapeLayer("rect", left, card, col, 640 * u, { name: "Card", fill: "#ffffff", radius: 40 * u, shadow: shadow(50, "rgba(0,0,0,0.6)", 12) }),
          ...logoOrMonogram(b, cx, card, 170 * u, "#ffffff", "#be185d", "#ffffff"),
          textLayer(b.business, left + 30 * u, card + 110 * u, col - 60 * u, { name: "Business name", font: "montserrat", weight: 900, size: 66 * u, color: "#111827", lineHeight: 1.1 }),
          iconLayer("phone", cx - 45 * u, card + 270 * u, 90 * u, { color: "#ffffff", bg: "#be185d", strokeWidth: 2.2 }),
          textLayer(b.phone, left + 30 * u, card + 380 * u, col - 60 * u, { name: "Phone", font: "montserrat", weight: 900, size: 76 * u, color: "#be185d" }),
          textLayer(b.address, left + 30 * u, card + 500 * u, col - 60 * u, { name: "Address", font: "poppins", weight: 400, size: 38 * u, color: "#4b5563" }),
          shapeLayer("rect", cx - 300 * u, H * 0.85, 600 * u, 120 * u, { name: "Button", fill: "#16a34a", radius: 60 * u, shadow: shadow(30) }),
          iconLayer("whatsapp", cx - 270 * u, H * 0.85 + 22 * u, 76 * u, { color: "#ffffff", strokeWidth: 2.2 }),
          textLayer("WHATSAPP KAREIN", cx - 180 * u, H * 0.85 + 34 * u, 460 * u, { name: "Button text", font: "montserrat", weight: 900, size: 44 * u, color: "#ffffff" }),
        ],
      };
    },
  },
  // ----- splash / intro -----
  {
    id: "bold-business",
    name: "Bold Business",
    purpose: "intro",
    swatch: "linear-gradient(160deg,#0f172a,#000)",
    build: (W, H, b) => {
      const { u, cx, col, left } = frame(W, H);
      const top = H * 0.3;
      return {
        version: 1,
        name: `${b.business} – splash`,
        width: W,
        height: H,
        background: background({ color: "#0f1b3d", color2: "#020617", angle: 160, pattern: "dots", patternColor: "#fbbf24", patternOpacity: 0.07, vignette: 0.5 }),
        layers: [
          ...logoOrMonogram(b, cx, top, 300 * u, "#fbbf24", "#111827", "#fbbf24"),
          shapeLayer("line", cx - 120 * u, top + 210 * u, 240 * u, 6 * u, { name: "Gold line", fill: "#fbbf24" }),
          textLayer(b.business, left, top + 250 * u, col, { name: "Business name", font: "anton", size: 130 * u, color: "#fde68a", color2: "#d97706", uppercase: true, letterSpacing: 2 * u, lineHeight: 1.1, shadow: shadow(30) }),
          textLayer(b.tagline, left, top + 560 * u, col, { name: "Tagline", font: "montserrat", weight: 400, size: 46 * u, color: "#e5e7eb", letterSpacing: 4 * u }),
        ],
      };
    },
  },
  {
    id: "print-cmyk",
    name: "Print & Design (CMYK)",
    purpose: "intro",
    swatch: "linear-gradient(135deg,#06b6d4 0 33%,#ec4899 33% 66%,#facc15 66%)",
    build: (W, H, b) => {
      const { u, cx, col, left } = frame(W, H);
      const bar = 46 * u;
      return {
        version: 1,
        name: `${b.business} – splash`,
        width: W,
        height: H,
        background: background({ color: "#ffffff", color2: "#e5e7eb", angle: 180, pattern: "grid", patternColor: "#0f172a", patternOpacity: 0.04 }),
        layers: [
          shapeLayer("rect", -W * 0.1, H * 0.06, W * 1.2, bar, { name: "Cyan", fill: "#06b6d4", rotation: -8 }),
          shapeLayer("rect", -W * 0.1, H * 0.06 + bar * 1.3, W * 1.2, bar, { name: "Magenta", fill: "#ec4899", rotation: -8 }),
          shapeLayer("rect", -W * 0.1, H * 0.06 + bar * 2.6, W * 1.2, bar, { name: "Yellow", fill: "#facc15", rotation: -8 }),
          iconLayer("printer", cx - 110 * u, H * 0.3, 220 * u, { name: "Printer icon", color: "#0f172a", strokeWidth: 1.6, bg: "#ffffff", shadow: shadow(40, "rgba(0,0,0,0.25)") }),
          textLayer(b.business, left, H * 0.3 + 280 * u, col, { name: "Business name", font: "anton", size: 120 * u, color: "#0f172a", uppercase: true, lineHeight: 1.1 }),
          textLayer(b.tagline, left, H * 0.3 + 560 * u, col, { name: "Tagline", font: "montserrat", size: 44 * u, color: "#ffffff", bg: { color: "#ec4899", padX: 30 * u, padY: 14 * u, radius: 40 * u } }),
          shapeLayer("rect", -W * 0.1, H * 0.86, W * 1.2, bar, { name: "Black bar", fill: "#0f172a", rotation: -8 }),
        ],
      };
    },
  },
  {
    id: "islamic-elegance",
    name: "Islamic Elegance",
    purpose: "intro",
    swatch: "radial-gradient(#166534,#052e16)",
    build: (W, H, b) => {
      const { u, cx, col, left } = frame(W, H);
      return {
        version: 1,
        name: `${b.business} – splash`,
        width: W,
        height: H,
        background: background({ color: "#15803d", color2: "#022c16", radial: true, pattern: "stars", patternColor: "#fcd34d", patternOpacity: 0.12, vignette: 0.45 }),
        layers: [
          iconLayer("moon", cx - 90 * u, H * 0.2, 180 * u, { name: "Crescent", color: "#fcd34d", shadow: shadow(40, "rgba(252,211,77,0.5)", 0) }),
          textLayer("بسم اللہ الرحمن الرحیم", left, H * 0.2 + 230 * u, col, { name: "Bismillah", font: "amiri", size: 80 * u, color: "#fde68a", lineHeight: 1.6 }),
          shapeLayer("line", cx - 200 * u, H * 0.2 + 400 * u, 400 * u, 4 * u, { name: "Divider", fill: "#fcd34d" }),
          textLayer(b.business, left, H * 0.2 + 450 * u, col, { name: "Business name", font: "cinzel", size: 100 * u, color: "#ffffff", lineHeight: 1.15, shadow: shadow(20) }),
          textLayer(b.tagline, left, H * 0.2 + 720 * u, col, { name: "Tagline", font: "playfair", weight: 400, italic: true, size: 46 * u, color: "#fef3c7" }),
        ],
      };
    },
  },
  {
    id: "special-offer",
    name: "Special Offer",
    purpose: "intro",
    swatch: "linear-gradient(160deg,#dc2626,#f97316)",
    build: (W, H, b) => {
      const { u, cx, col, left } = frame(W, H);
      return {
        version: 1,
        name: `${b.business} – offer`,
        width: W,
        height: H,
        background: background({ color: "#ef4444", color2: "#7f1d1d", angle: 160, pattern: "lines", patternColor: "#ffffff", patternOpacity: 0.06, vignette: 0.35 }),
        layers: [
          shapeLayer("ribbon", cx - 380 * u, H * 0.22, 760 * u, 130 * u, { name: "Ribbon", fill: "#facc15", shadow: shadow(20) }),
          textLayer("SPECIAL OFFER", cx - 380 * u, H * 0.22 + 25 * u, 760 * u, { name: "Ribbon text", font: "anton", size: 76 * u, color: "#7f1d1d", lineHeight: 1.05 }),
          textLayer("50% OFF", left, H * 0.22 + 210 * u, col, { name: "Offer", font: "anton", size: 230 * u, color: "#ffffff", lineHeight: 1, stroke: { color: "#7f1d1d", width: 8 * u }, shadow: shadow(30) }),
          textLayer("Sirf is mahine – jaldi karein!", left, H * 0.22 + 470 * u, col, { name: "Details", font: "poppins", size: 52 * u, color: "#fef9c3" }),
          textLayer(b.business, left, H * 0.78, col, { name: "Business name", font: "montserrat", weight: 900, size: 64 * u, color: "#ffffff", uppercase: true, letterSpacing: 3 * u }),
        ],
      };
    },
  },
  {
    id: "minimal-clean",
    name: "Minimal Clean",
    purpose: "intro",
    swatch: "linear-gradient(#fafafa,#e5e7eb)",
    build: (W, H, b) => {
      const { u, cx, col, left } = frame(W, H);
      return {
        version: 1,
        name: `${b.business} – splash`,
        width: W,
        height: H,
        background: background({ color: "#fafafa", color2: "#e5e7eb", angle: 180 }),
        layers: [
          ...logoOrMonogram(b, cx, H * 0.36, 240 * u, "#111827", "#111827", "#ffffff"),
          textLayer(b.business, left, H * 0.36 + 170 * u, col, { name: "Business name", font: "montserrat", weight: 900, size: 96 * u, color: "#111827", lineHeight: 1.1 }),
          shapeLayer("rect", cx - 60 * u, H * 0.36 + 420 * u, 120 * u, 10 * u, { name: "Accent", fill: "#7c3aed", radius: 5 * u }),
          textLayer(b.tagline, left, H * 0.36 + 470 * u, col, { name: "Tagline", font: "inter", weight: 400, size: 44 * u, color: "#4b5563" }),
        ],
      };
    },
  },
  {
    id: "photo-title",
    name: "Photo Title",
    purpose: "intro",
    swatch: "linear-gradient(#334155,#020617)",
    build: (W, H, b) => {
      const { u, col, left } = frame(W, H);
      return {
        version: 1,
        name: `${b.business} – splash`,
        width: W,
        height: H,
        background: background({ color: "#334155", color2: "#020617", angle: 180, blur: 6, dim: 0.45, vignette: 0.6 }),
        layers: [
          textLayer("WELCOME TO", left, H * 0.38, col, { name: "Kicker", font: "montserrat", weight: 700, size: 44 * u, color: "#e2e8f0", letterSpacing: 12 * u }),
          textLayer(b.business, left, H * 0.38 + 80 * u, col, { name: "Business name", font: "bebas", weight: 400, size: 180 * u, color: "#ffffff", lineHeight: 1, shadow: shadow(40) }),
          textLayer(b.tagline, left, H * 0.38 + 420 * u, col, { name: "Tagline", font: "poppins", weight: 400, size: 46 * u, color: "#ffffff", bg: { color: "rgba(124,92,255,0.85)", padX: 28 * u, padY: 12 * u, radius: 12 * u } }),
        ],
      };
    },
  },
  // ----- end screens -----
  {
    id: "logo-poster",
    name: "Logo Poster (Call / WhatsApp)",
    purpose: "outro",
    swatch: "radial-gradient(#3f51d9,#1a237e)",
    build: (W, H, b) => {
      const u = Math.min(W, H) / 1080;
      const BLOCK = 1400; // content height in units, scaled to fit any aspect ratio
      const v = u * Math.min(1, (H * 0.94) / (BLOCK * u));
      const top = (H - BLOCK * v) / 2;
      const cx = W / 2;
      const col = Math.min(W * 0.92, 1000 * v);
      const left = cx - col / 2;
      const logo = 560 * v;
      const ly = top + logo / 2;
      const phone = (b.whatsapp || b.phone).trim();
      const initials = b.business.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "AB";
      const emblem: Layer[] = b.logoId
        ? [imageLayer(b.logoId, cx - logo / 2, ly - logo / 2, logo, logo, { name: "Logo", fit: "contain", mask: "circle", border: { color: "#ffffff", width: 12 * v }, shadow: shadow(40, "rgba(0,0,0,0.45)", 10 * v) })]
        : [
            shapeLayer("ellipse", cx - logo / 2, ly - logo / 2, logo, logo, { name: "Logo ring", fill: "#2e3a9e", stroke: { color: "#ffffff", width: 12 * v }, shadow: shadow(40, "rgba(0,0,0,0.45)", 10 * v) }),
            shapeLayer("ellipse", cx - logo * 0.36, ly - logo * 0.36, logo * 0.72, logo * 0.72, { name: "Logo centre", fill: "#fde047", fill2: "#fff7d6", angle: 0, stroke: { color: "#ffffff", width: 6 * v } }),
            textLayer(initials, cx - logo * 0.36, ly - logo * 0.13, logo * 0.72, { name: "Initials", font: "anton", weight: 400, size: logo * 0.28, color: "#ef1c24", stroke: { color: "#ffffff", width: 8 * v }, lineHeight: 1.2 }),
            iconLayer("star", cx - logo * 0.44, ly - 22 * v, 44 * v, { color: "#ffffff", strokeWidth: 2 }),
            iconLayer("star", cx + logo * 0.44 - 44 * v, ly - 22 * v, 44 * v, { color: "#ffffff", strokeWidth: 2 }),
          ];
      return {
        version: 1,
        name: `${b.business} – end screen`,
        width: W,
        height: H,
        background: background({ color: "#3f51d9", color2: "#16206e", radial: true, pattern: "party", patternColor: "#ffffff", patternOpacity: 0.07 }),
        layers: [
          ...emblem,
          textLayer(b.business.toUpperCase(), left, top + 600 * v, col, { name: "Business name", font: "anton", weight: 400, size: 124 * v, color: "#ffffff", lineHeight: 1.05, stroke: { color: "#141a5e", width: 14 * v }, shadow: shadow(18, "rgba(0,0,0,0.55)", 6 * v) }),
          textLayer(b.tagline.toUpperCase(), left, top + 760 * v, col, { name: "Tagline", font: "montserrat", weight: 900, size: 40 * v, color: "#ffffff", lineHeight: 1.2, shadow: shadow(10, "rgba(0,0,0,0.4)", 3 * v) }),
          { ...textLayer("ABHI ORDER KAREIN YAN TASHREEF LAIYEN", left, top + 866 * v, col, { name: "Order button", font: "anton", weight: 400, size: 56 * v, color: "#ffffff", lineHeight: 1.15, bg: { color: "#f0357a", padX: 34 * v, padY: 16 * v, radius: 22 * v }, stroke: { color: "#a3134d", width: 4 * v }, shadow: shadow(24, "rgba(0,0,0,0.45)", 8 * v) }), rotation: -2 },
          textLayer("CALL / WHATSAPP", left, top + 1010 * v, col, { name: "Call label", font: "montserrat", weight: 900, size: 50 * v, color: "#facc15", lineHeight: 1.2, shadow: shadow(10, "rgba(0,0,0,0.4)", 3 * v) }),
          textLayer(phone, left, top + 1095 * v, col, { name: "Phone", font: "anton", weight: 400, size: 140 * v, color: "#141a5e", lineHeight: 1.1, letterSpacing: 2 * v, bg: { color: "#facc15", padX: 40 * v, padY: 14 * v, radius: 24 * v }, shadow: shadow(24, "rgba(0,0,0,0.45)", 8 * v) }),
          textLayer(b.address, left, top + 1330 * v, col, { name: "Address", font: "poppins", weight: 700, size: 46 * v, color: "#ffffff", lineHeight: 1.2, shadow: shadow(10, "rgba(0,0,0,0.4)", 3 * v) }),
        ],
      };
    },
  },
  {
    id: "contact-card",
    name: "Contact Card",
    purpose: "outro",
    swatch: "linear-gradient(160deg,#111827,#1e3a8a)",
    build: (W, H, b) => {
      const { u, cx, col, left } = frame(W, H);
      const rows: [IconLayer["icon"], string][] = (
        [
          ["phone", b.phone],
          ["whatsapp", b.whatsapp],
          ["pin", b.address],
          ["globe", b.website],
        ] as [IconLayer["icon"], string][]
      ).filter(([, v]) => v.trim());
      const y0 = H * 0.45;
      const rowH = 130 * u;
      return {
        version: 1,
        name: `${b.business} – end screen`,
        width: W,
        height: H,
        background: background({ color: "#111827", color2: "#1e3a8a", angle: 160, pattern: "dots", patternColor: "#60a5fa", patternOpacity: 0.08, vignette: 0.4 }),
        layers: [
          ...logoOrMonogram(b, cx, H * 0.17, 230 * u, "#60a5fa", "#0b1220", "#93c5fd"),
          textLayer(b.business, left, H * 0.17 + 150 * u, col, { name: "Business name", font: "montserrat", weight: 900, size: 84 * u, color: "#ffffff", lineHeight: 1.1 }),
          textLayer(b.tagline, left, H * 0.17 + 290 * u, col, { name: "Tagline", font: "inter", weight: 400, size: 40 * u, color: "#bfdbfe" }),
          ...rows.flatMap(([icon, value], i): Layer[] => [
            shapeLayer("rect", left, y0 + i * rowH, col, rowH - 24 * u, { name: `Row ${i + 1}`, fill: "rgba(255,255,255,0.08)", radius: 24 * u, stroke: { color: "rgba(255,255,255,0.15)", width: 2 * u } }),
            iconLayer(icon, left + 24 * u, y0 + i * rowH + 13 * u, 80 * u, { color: "#ffffff", bg: icon === "whatsapp" ? "#16a34a" : "#2563eb", strokeWidth: 2.2 }),
            textLayer(value, left + 130 * u, y0 + i * rowH + 25 * u, col - 160 * u, { name: icon, font: "poppins", weight: 700, size: 44 * u, color: "#ffffff", align: "left" }),
          ]),
          shapeLayer("rect", cx - 260 * u, H * 0.84, 520 * u, 120 * u, { name: "Button", fill: "#facc15", fill2: "#f59e0b", radius: 60 * u, shadow: shadow(30) }),
          textLayer("ABHI CALL KAREIN", cx - 260 * u, H * 0.84 + 32 * u, 520 * u, { name: "Button text", font: "montserrat", weight: 900, size: 46 * u, color: "#111827" }),
        ],
      };
    },
  },
  {
    id: "call-now",
    name: "Call Now (Bold)",
    purpose: "outro",
    swatch: "linear-gradient(#facc15,#f59e0b)",
    build: (W, H, b) => {
      const { u, cx, col, left } = frame(W, H);
      return {
        version: 1,
        name: `${b.business} – end screen`,
        width: W,
        height: H,
        background: background({ color: "#fde047", color2: "#f59e0b", angle: 180, pattern: "lines", patternColor: "#000000", patternOpacity: 0.05 }),
        layers: [
          textLayer(b.business, left, H * 0.14, col, { name: "Business name", font: "anton", size: 110 * u, color: "#111827", uppercase: true, lineHeight: 1.05 }),
          iconLayer("phone", cx - 120 * u, H * 0.36, 240 * u, { name: "Phone icon", color: "#facc15", bg: "#111827", strokeWidth: 2, shadow: shadow(30) }),
          textLayer("ABHI CALL KAREIN", left, H * 0.36 + 300 * u, col, { name: "Call to action", font: "anton", size: 120 * u, color: "#111827", lineHeight: 1.05 }),
          textLayer(b.phone, left, H * 0.36 + 500 * u, col, { name: "Phone", font: "montserrat", weight: 900, size: 84 * u, color: "#facc15", bg: { color: "#111827", padX: 40 * u, padY: 20 * u, radius: 24 * u } }),
          textLayer(b.address, left, H * 0.86, col, { name: "Address", font: "poppins", weight: 700, size: 40 * u, color: "#111827" }),
        ],
      };
    },
  },
  {
    id: "thanks-follow",
    name: "Thanks & Follow",
    purpose: "outro",
    swatch: "linear-gradient(160deg,#7c3aed,#db2777)",
    build: (W, H, b) => {
      const { u, cx, col, left } = frame(W, H);
      return {
        version: 1,
        name: `${b.business} – end screen`,
        width: W,
        height: H,
        background: background({ color: "#7c3aed", color2: "#db2777", angle: 150, pattern: "waves", patternColor: "#ffffff", patternOpacity: 0.07, vignette: 0.3 }),
        layers: [
          iconLayer("heart", cx - 100 * u, H * 0.25, 200 * u, { name: "Heart", color: "#ffffff", shadow: shadow(40, "rgba(0,0,0,0.3)") }),
          textLayer("Shukriya!", left, H * 0.25 + 250 * u, col, { name: "Thanks", font: "pacifico", weight: 400, size: 150 * u, color: "#ffffff", lineHeight: 1.4, shadow: shadow(30) }),
          textLayer("Follow karein aur share karein", left, H * 0.25 + 520 * u, col, { name: "Follow", font: "poppins", size: 50 * u, color: "#fdf4ff" }),
          textLayer(b.business, left, H * 0.78, col, { name: "Business name", font: "montserrat", weight: 900, size: 60 * u, color: "#ffffff", uppercase: true, letterSpacing: 3 * u, bg: { color: "rgba(0,0,0,0.25)", padX: 30 * u, padY: 14 * u, radius: 50 * u } }),
        ],
      };
    },
  },
  {
    id: "urdu-contact",
    name: "Urdu Contact (اردو)",
    purpose: "outro",
    swatch: "linear-gradient(160deg,#064e3b,#022c22)",
    build: (W, H, b) => {
      const { u, cx, col, left } = frame(W, H);
      return {
        version: 1,
        name: `${b.business} – end screen`,
        width: W,
        height: H,
        background: background({ color: "#065f46", color2: "#022c22", angle: 160, pattern: "stars", patternColor: "#a7f3d0", patternOpacity: 0.08, vignette: 0.4 }),
        layers: [
          ...logoOrMonogram(b, cx, H * 0.18, 220 * u, "#fcd34d", "#022c22", "#fcd34d"),
          textLayer(b.business, left, H * 0.18 + 150 * u, col, { name: "Business name", font: "cinzel", size: 80 * u, color: "#ffffff", lineHeight: 1.15 }),
          textLayer("آج ہی رابطہ کریں", left, H * 0.42, col, { name: "Urdu heading", font: "nastaliq", weight: 700, size: 96 * u, color: "#fcd34d", lineHeight: 2 }),
          iconLayer("phone", cx - 60 * u, H * 0.42 + 270 * u, 120 * u, { color: "#022c22", bg: "#fcd34d", strokeWidth: 2.2 }),
          textLayer(b.phone, left, H * 0.42 + 420 * u, col, { name: "Phone", font: "montserrat", weight: 900, size: 80 * u, color: "#ffffff" }),
          textLayer(b.address, left, H * 0.42 + 560 * u, col, { name: "Address", font: "poppins", weight: 400, size: 42 * u, color: "#d1fae5" }),
        ],
      };
    },
  },
];
