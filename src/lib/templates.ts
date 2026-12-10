import type { Draft } from "immer";
import type { Clip, EffectType, MediaItem, MotionType, Project, TextAnimIn, TextStyle, ThreeType, TransitionType } from "./types";
import { defaultTextAnim, defaultTextStyle, makeClip, makeTrack } from "./defaults";
import { ensureTrack } from "./store";

export interface TemplateField {
  key: string;
  label: string;
  default: string;
  multiline?: boolean;
}

export interface TemplateDef {
  id: string;
  name: string;
  category: string;
  desc: string;
  colors: [string, string];
  minMedia: number;
  slide: number; // seconds per photo
  transitions: TransitionType[];
  motions: MotionType[];
  filter: string;
  fields: TemplateField[];
  intro?: { three?: ThreeType; variant?: Clip["variant"]; textKey: string; subKey?: string; duration: number; style: Partial<TextStyle>; anim?: TextAnimIn; color?: string; color2?: string };
  outro?: { textKey: string; duration: number; style: Partial<TextStyle>; three?: ThreeType };
  overlays: { effect: EffectType; color?: string; intensity?: number }[];
  perSlideTextKey?: string; // field with one line per slide
  perSlideVariant?: Clip["variant"];
  bgBlur?: boolean;
  musicTip: string;
  /** Free stock photos/videos (parts of file names in ./stock) that suit this template. */
  stock?: string[];
}

export const TEMPLATES: TemplateDef[] = [
  {
    id: "print-promo",
    name: "Printing Press Promo",
    category: "Printing",
    desc: "Bold 3D name, your services one by one over press footage, call-to-action ending.",
    colors: ["#111827", "#facc15"],
    minMedia: 3,
    slide: 2.5,
    transitions: ["slide-left", "zoom-in", "wipe-right", "flash"],
    motions: ["zoom-in", "pan-left", "zoom-out", "pan-right"],
    filter: "vivid",
    fields: [
      { key: "brand", label: "Business name", default: "Your Printing Press" },
      { key: "lines", label: "Services (one per photo)", default: "Flex & Panaflex Printing\nVisiting Cards & Letterheads\nShadi Cards\nStickers & Sign Boards", multiline: true },
      { key: "cta", label: "Call to action", default: "Abhi call karein: 0300-1234567" },
    ],
    intro: { three: "3d-title-flyin", textKey: "brand", duration: 3, style: { font: "anton", size: 130, color: "#ffffff", gradient: "#facc15" }, color: "#facc15", color2: "#713f12" },
    outro: { textKey: "cta", duration: 3, style: { font: "montserrat", size: 72, color: "#111827", background: "#facc15" } },
    overlays: [{ effect: "light-leak", color: "#facc15", intensity: 0.25 }],
    perSlideTextKey: "lines",
    perSlideVariant: "lower-third",
    musicTip: "Upbeat corporate / energetic beat",
    stock: ["Wild-Weasel", "910-ton", "Web-fed-offset", "TEDxUTM", "Miehle"],
  },
  {
    id: "print-offer",
    name: "Print Offer Flash",
    category: "Printing",
    desc: "Fast flash cuts with a price badge – perfect for a discount or new-service offer.",
    colors: ["#db2777", "#111827"],
    minMedia: 2,
    slide: 2,
    transitions: ["flash", "zoom-in", "glitch", "slide-up"],
    motions: ["zoom-in", "rotate-zoom"],
    filter: "vivid",
    fields: [
      { key: "product", label: "Headline", default: "Visiting Cards" },
      { key: "price", label: "Offer / price", default: "1000 cards sirf Rs. 1,499" },
      { key: "cta", label: "Call to action", default: "Order on WhatsApp 0300-1234567" },
    ],
    intro: { three: "3d-title", textKey: "product", duration: 2.5, style: { font: "anton", size: 140, color: "#ffffff", gradient: "#f9a8d4" }, color: "#f9a8d4", color2: "#831843" },
    outro: { textKey: "cta", duration: 3, style: { font: "anton", size: 84, background: "#db2777" } },
    overlays: [{ effect: "flash", color: "#ffffff", intensity: 0.2 }, { effect: "particles-sparkle", color: "#f9a8d4", intensity: 0.3 }],
    perSlideTextKey: "price",
    perSlideVariant: "badge",
    bgBlur: true,
    musicTip: "Energetic beat",
    stock: ["910-ton", "Wild-Weasel", "Albion", "Washing-Silk"],
  },
  {
    id: "print-story",
    name: "Print Shop Story",
    category: "Printing",
    desc: "Warm vintage film look for your shop's story – experience, quality and trust.",
    colors: ["#78350f", "#fde68a"],
    minMedia: 3,
    slide: 3.5,
    transitions: ["fade", "blur", "fade-black"],
    motions: ["zoom-in", "pan-right", "zoom-out"],
    filter: "vintage",
    fields: [
      { key: "title", label: "Title", default: "Hamari Kahani" },
      { key: "lines", label: "Story lines (one per photo)", default: "Saalon ka tajurba\nBehtareen quality\nWaqt par delivery\nAap ka bharosa, hamari pehchan", multiline: true },
      { key: "outro", label: "Ending line", default: "Shukriya – hum se rabta karein" },
    ],
    intro: { variant: "title-card", textKey: "title", duration: 3, style: { font: "playfair", size: 110, color: "#fde68a" }, anim: "blur-in" },
    outro: { textKey: "outro", duration: 3, style: { font: "playfair", size: 70, color: "#fde68a" } },
    overlays: [{ effect: "old-film", intensity: 0.35 }, { effect: "vignette", intensity: 0.6 }],
    perSlideTextKey: "lines",
    musicTip: "Soft piano / emotional instrumental",
    stock: ["Demonstration-of-printing", "Miehle", "Dean-Stone", "Albion", "Washing-Silk"],
  },
  {
    id: "cinematic",
    name: "Cinematic Reel",
    category: "Cinematic",
    desc: "Film look, letterbox bars, slow zooms and a 3D fly-in title.",
    colors: ["#0f172a", "#f59e0b"],
    minMedia: 3,
    slide: 3,
    transitions: ["fade", "zoom-in", "blur", "fade-black"],
    motions: ["zoom-in", "pan-left", "zoom-out", "pan-right"],
    filter: "cinematic",
    fields: [
      { key: "title", label: "Title", default: "A Day To Remember" },
      { key: "outro", label: "Ending line", default: "The End" },
    ],
    intro: { three: "3d-title-flyin", textKey: "title", duration: 3, style: { font: "cinzel", size: 110, color: "#ffffff", gradient: "#f5c76b" }, color: "#f5c76b", color2: "#4a2a00" },
    outro: { textKey: "outro", duration: 2.5, style: { font: "cinzel", size: 90, letterSpacing: 12 } },
    overlays: [{ effect: "letterbox", intensity: 0.8 }, { effect: "light-leak", color: "#ff8a3d", intensity: 0.45 }, { effect: "film-grain", intensity: 0.3 }],
    musicTip: "Epic / emotional instrumental",
  },
  {
    id: "islamic",
    name: "Islamic Status",
    category: "Islamic",
    desc: "Gold geometric patterns, light rays and elegant Arabic/Urdu typography.",
    colors: ["#064e3b", "#d4af37"],
    minMedia: 1,
    slide: 4,
    transitions: ["fade", "blur"],
    motions: ["zoom-in", "zoom-out"],
    filter: "golden",
    fields: [
      { key: "title", label: "Heading", default: "Jumma Mubarak" },
      { key: "arabic", label: "Arabic / Urdu line", default: "بِسْمِ ٱللَّٰهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ" },
      { key: "lines", label: "Message lines (one per photo)", default: "Allah aap ko hamesha khush rakhe\nDuaon mein yaad rakhiye", multiline: true },
    ],
    intro: { variant: "plain", textKey: "arabic", subKey: "title", duration: 4, style: { font: "amiri", size: 92, color: "#f8e7a1", gradient: "#d4af37", glow: 0.5 }, anim: "blur-in" },
    overlays: [{ effect: "islamic-pattern", color: "#d4af37", intensity: 0.4 }, { effect: "light-rays", color: "#fff1c1", intensity: 0.6 }, { effect: "particles-sparkle", color: "#ffd166", intensity: 0.4 }],
    perSlideTextKey: "lines",
    bgBlur: true,
    musicTip: "Nasheed / soft ambient (no music for some audiences)",
  },
  {
    id: "birthday",
    name: "Birthday Celebration",
    category: "Birthday",
    desc: "Confetti, sparkles, bouncy titles and a 3D name reveal.",
    colors: ["#db2777", "#facc15"],
    minMedia: 3,
    slide: 2.5,
    transitions: ["zoom-in", "slide-left", "spin", "circle", "flash"],
    motions: ["zoom-in", "rotate-zoom", "zoom-out"],
    filter: "vivid",
    fields: [
      { key: "name", label: "Name", default: "Ayesha" },
      { key: "title", label: "Title", default: "Happy Birthday" },
      { key: "wish", label: "Closing wish", default: "Saalgirah Mubarak! 🎂" },
    ],
    intro: { three: "3d-title", textKey: "title", subKey: "name", duration: 3, style: { font: "pacifico", size: 120, color: "#fff4b8", gradient: "#ff4d9d" }, color: "#ff4d9d", color2: "#7a0040" },
    outro: { textKey: "wish", duration: 3, style: { font: "pacifico", size: 96, color: "#ffffff", glow: 0.4 } },
    overlays: [{ effect: "particles-confetti", intensity: 0.6 }, { effect: "particles-sparkle", color: "#FFD166", intensity: 0.5 }],
    musicTip: "Upbeat / happy",
  },
  {
    id: "wedding",
    name: "Wedding Film",
    category: "Wedding",
    desc: "Romantic script titles, hearts, bokeh and soft pastel grade.",
    colors: ["#fda4af", "#fef3c7"],
    minMedia: 3,
    slide: 3.5,
    transitions: ["fade", "blur", "zoom-out"],
    motions: ["zoom-in", "pan-up", "zoom-out"],
    filter: "pastel",
    fields: [
      { key: "names", label: "Couple names", default: "Ali & Fatima" },
      { key: "date", label: "Date / subtitle", default: "Shadi Mubarak • 2026" },
      { key: "outro", label: "Ending line", default: "Forever & Always" },
    ],
    intro: { variant: "plain", textKey: "names", subKey: "date", duration: 3.5, style: { font: "greatvibes", size: 140, color: "#fff7ed", glow: 0.25 }, anim: "blur-in" },
    outro: { textKey: "outro", duration: 3, style: { font: "greatvibes", size: 120 } },
    overlays: [{ effect: "particles-bokeh", color: "#ffd6e0", intensity: 0.6 }, { effect: "particles-hearts", color: "#ff8fab", intensity: 0.25 }, { effect: "light-leak", color: "#ffb4a2", intensity: 0.35 }],
    musicTip: "Romantic piano / strings",
  },
  {
    id: "family",
    name: "Family Memories",
    category: "Family",
    desc: "Warm vintage memories with gentle motion and handwritten captions.",
    colors: ["#92400e", "#fde68a"],
    minMedia: 3,
    slide: 3,
    transitions: ["fade", "slide-up", "fade-white"],
    motions: ["zoom-in", "pan-right", "pan-left"],
    filter: "vintage",
    fields: [
      { key: "title", label: "Title", default: "Our Family" },
      { key: "lines", label: "Captions (one per photo)", default: "Yaadein…\nHamesha saath\nPyaar bhara ghar", multiline: true },
      { key: "outro", label: "Ending line", default: "Family is everything ❤" },
    ],
    intro: { variant: "title-card", textKey: "title", duration: 2.5, style: { font: "playfair", size: 110, background: "rgba(0,0,0,0.35)" } },
    outro: { textKey: "outro", duration: 2.5, style: { font: "playfair", size: 84 } },
    overlays: [{ effect: "old-film", color: "#d9b77e", intensity: 0.35 }, { effect: "vignette", intensity: 0.6 }],
    perSlideTextKey: "lines",
    musicTip: "Nostalgic acoustic",
  },
  {
    id: "travel",
    name: "Travel Vlog",
    category: "Travel",
    desc: "Fast slides, dynamic pans, location lower-thirds.",
    colors: ["#0ea5e9", "#22c55e"],
    minMedia: 4,
    slide: 2,
    transitions: ["slide-left", "zoom-in", "wipe-left", "slide-up", "glitch"],
    motions: ["pan-left", "pan-right", "zoom-in", "parallax"],
    filter: "teal-orange",
    fields: [
      { key: "title", label: "Destination", default: "Hunza Valley" },
      { key: "lines", label: "Places (one per photo)", default: "Attabad Lake\nPassu Cones\nBaltit Fort\nKhunjerab Pass", multiline: true },
      { key: "outro", label: "Ending line", default: "Phir milenge! ✈" },
    ],
    intro: { three: "3d-title-orbit", textKey: "title", duration: 2.5, style: { font: "bebas", size: 170, color: "#ffffff", gradient: "#7dd3fc" }, color: "#7dd3fc", color2: "#0c4a6e" },
    outro: { textKey: "outro", duration: 2, style: { font: "bebas", size: 130 } },
    overlays: [{ effect: "light-leak", color: "#ffb703", intensity: 0.3 }],
    perSlideTextKey: "lines",
    perSlideVariant: "lower-third",
    musicTip: "Upbeat travel / lofi",
  },
  {
    id: "business",
    name: "Business Promo",
    category: "Business",
    desc: "Clean corporate titles, spinning 3D logo and call to action.",
    colors: ["#1d4ed8", "#e2e8f0"],
    minMedia: 2,
    slide: 3,
    transitions: ["slide-left", "wipe-right", "cube-3d"],
    motions: ["zoom-in", "pan-left"],
    filter: "cool",
    fields: [
      { key: "brand", label: "Business name", default: "ByteCraft Studio" },
      { key: "lines", label: "Selling points (one per photo)", default: "Professional Service\nAffordable Prices\nFast Delivery", multiline: true },
      { key: "cta", label: "Call to action", default: "Call now: 0300-1234567" },
    ],
    intro: { three: "3d-title", textKey: "brand", duration: 3, style: { font: "montserrat", size: 100, color: "#ffffff", gradient: "#93c5fd" }, color: "#93c5fd", color2: "#1e3a8a" },
    outro: { textKey: "cta", duration: 3, style: { font: "montserrat", size: 76, background: "#1d4ed8" } },
    overlays: [{ effect: "particles-bokeh", color: "#93c5fd", intensity: 0.3 }],
    perSlideTextKey: "lines",
    perSlideVariant: "lower-third",
    musicTip: "Corporate upbeat",
  },
  {
    id: "product",
    name: "Product Ad",
    category: "Product",
    desc: "Punchy product showcase with price badge and flash cuts.",
    colors: ["#f97316", "#111827"],
    minMedia: 2,
    slide: 2,
    transitions: ["flash", "zoom-in", "glitch", "spin"],
    motions: ["zoom-in", "rotate-zoom"],
    filter: "vivid",
    fields: [
      { key: "product", label: "Product name", default: "Premium Watch" },
      { key: "price", label: "Price / offer", default: "Sirf Rs. 2,999" },
      { key: "cta", label: "Call to action", default: "Order Now – Free Delivery" },
    ],
    intro: { three: "3d-title-flyin", textKey: "product", duration: 2.5, style: { font: "anton", size: 140, color: "#ffffff", gradient: "#fdba74" }, color: "#fdba74", color2: "#7c2d12" },
    outro: { textKey: "cta", duration: 3, style: { font: "anton", size: 90, background: "#f97316" } },
    overlays: [{ effect: "flash", color: "#ffffff", intensity: 0.25 }],
    perSlideTextKey: "price",
    perSlideVariant: "badge",
    bgBlur: true,
    musicTip: "Energetic beat",
  },
  {
    id: "motivational",
    name: "Motivational Quote",
    category: "Motivational",
    desc: "Dark dramatic grade with powerful typewriter quotes.",
    colors: ["#111827", "#ef4444"],
    minMedia: 1,
    slide: 4,
    transitions: ["fade-black", "zoom-out"],
    motions: ["zoom-in", "zoom-out"],
    filter: "dramatic",
    fields: [{ key: "lines", label: "Quotes (one per photo)", default: "Kamyabi mehnat se milti hai\nKabhi haar mat mano\nApne khwab poore karo", multiline: true }],
    overlays: [{ effect: "film-grain", intensity: 0.4 }, { effect: "vignette", intensity: 0.8 }],
    perSlideTextKey: "lines",
    musicTip: "Inspirational / cinematic",
  },
  {
    id: "news",
    name: "News Style",
    category: "News",
    desc: "Breaking-news lower thirds and a scrolling ticker.",
    colors: ["#b91c1c", "#1e293b"],
    minMedia: 1,
    slide: 4,
    transitions: ["wipe-left", "slide-left"],
    motions: ["zoom-in"],
    filter: "none",
    fields: [
      { key: "headline", label: "Headline", default: "BREAKING NEWS" },
      { key: "lines", label: "Lower third per clip", default: "Shehar mein naya mela shuru\nHazaron log shareek", multiline: true },
      { key: "ticker", label: "Ticker text", default: "Taaza tareen khabrein • Mausam saaf rahega • Sports update" },
    ],
    intro: { variant: "badge", textKey: "headline", duration: 2, style: { font: "oswald", size: 90 }, anim: "slide-left" },
    overlays: [],
    perSlideTextKey: "lines",
    perSlideVariant: "lower-third",
    musicTip: "News bed",
  },
  {
    id: "slideshow",
    name: "Photo Slideshow",
    category: "Slideshow",
    desc: "Classic Ken-Burns slideshow with smooth crossfades.",
    colors: ["#334155", "#cbd5e1"],
    minMedia: 2,
    slide: 3,
    transitions: ["fade"],
    motions: ["zoom-in", "pan-left", "zoom-out", "pan-right", "pan-up"],
    filter: "none",
    fields: [{ key: "title", label: "Title (optional)", default: "" }],
    intro: { variant: "plain", textKey: "title", duration: 2.5, style: { font: "poppins", size: 100 } },
    overlays: [],
    bgBlur: true,
    musicTip: "Any soft background music",
  },
  {
    id: "luxury",
    name: "Luxury Cinematic",
    category: "Luxury",
    desc: "Gold & black, spinning 3D logo, sparkles and slow motion.",
    colors: ["#000000", "#d4af37"],
    minMedia: 2,
    slide: 3.5,
    transitions: ["blur", "fade-black", "zoom-out"],
    motions: ["zoom-in", "pan-right", "parallax"],
    filter: "luxury",
    fields: [
      { key: "title", label: "Title", default: "LUXURY LIVING" },
      { key: "tagline", label: "Tagline", default: "Elegance in every detail" },
    ],
    intro: { three: "3d-title", textKey: "title", subKey: "tagline", duration: 3.5, style: { font: "cinzel", size: 110, color: "#fff3c4", gradient: "#b8860b", letterSpacing: 8 }, color: "#d4af37", color2: "#3b2a00" },
    outro: { textKey: "tagline", duration: 3, style: { font: "cinzel", size: 72, color: "#f5d77a", letterSpacing: 6 } },
    overlays: [{ effect: "particles-sparkle", color: "#d4af37", intensity: 0.5 }, { effect: "letterbox", intensity: 0.7 }, { effect: "vignette", intensity: 0.6 }],
    musicTip: "Elegant deep house / orchestral",
  },
];

export const templateById = (id: string) => TEMPLATES.find((t) => t.id === id);

/**
 * Replace the project's content with a template filled with the user's media and text.
 */
export function applyTemplate(d: Draft<Project>, tpl: TemplateDef, media: MediaItem[], fields: Record<string, string>) {
  const visual = media.filter((m) => m.kind !== "audio");
  const audio = media.find((m) => m.kind === "audio");
  if (!visual.length) throw new Error("Select at least one photo or video for this template.");
  const f = (k?: string) => (k ? (fields[k] ?? tpl.fields.find((x) => x.key === k)?.default ?? "") : "");

  // fresh track layout (keep the user's existing tracks list shape)
  d.clips = [];
  const vid = ensureTrack(d, "video");
  const txt = ensureTrack(d, "text");
  const fx = ensureTrack(d, "effect");
  const music = ensureTrack(d, "audio", "music", "Music");

  let t = 0;
  const textStyle = (over: Partial<TextStyle>) => defaultTextStyle({ shadowBlur: 18, ...over });

  // ---- intro
  if (tpl.intro && f(tpl.intro.textKey).trim()) {
    const it = tpl.intro;
    const introBg = makeClip("image", vid, { mediaId: visual[0].id, start: 0, duration: it.duration, name: "Intro bg", motion: { type: "zoom-in", intensity: 0.6 } });
    if (visual[0].kind === "video") {
      introBg.type = "video";
      introBg.duration = Math.min(it.duration, visual[0].duration || it.duration);
    }
    introBg.adjust.preset = tpl.filter;
    introBg.adjust.blur = 6;
    introBg.adjust.brightness = -30;
    introBg.fit = "cover";
    d.clips.push(introBg);
    if (it.three) {
      d.clips.push(
        makeClip("three", txt, {
          three: it.three,
          start: 0.2,
          duration: it.duration - 0.2,
          name: "3D Title",
          text: f(it.textKey),
          textStyle: textStyle(it.style),
          threeColor: it.color,
          threeColor2: it.color2,
        }),
      );
    } else {
      d.clips.push(
        makeClip("text", txt, {
          start: 0.2,
          duration: it.duration - 0.2,
          name: "Intro title",
          text: f(it.textKey),
          textStyle: textStyle(it.style),
          textAnim: defaultTextAnim({ in: it.anim || "pop", loop: "float", inDuration: 0.9 }),
          variant: it.variant,
          accentColor: tpl.colors[1],
          transform: { x: 0, y: it.subKey ? -80 : 0, scale: 1, rotation: 0, opacity: 1, flipX: false },
        }),
      );
    }
    if (it.subKey && f(it.subKey).trim()) {
      const sub = makeClip("text", ensureSecondText(d), {
        start: 0.9,
        duration: it.duration - 0.9,
        name: "Subtitle",
        text: f(it.subKey),
        textStyle: textStyle({ font: "poppins", size: 56, weight: 600, color: "#ffffff", letterSpacing: 2 }),
        textAnim: defaultTextAnim({ in: "slide-up", inDuration: 0.7 }),
        transform: { x: 0, y: it.three ? 260 : 120, scale: 1, rotation: 0, opacity: 1, flipX: false },
      });
      d.clips.push(sub);
    }
    t = it.duration;
  }

  // ---- slides
  const lines = tpl.perSlideTextKey ? f(tpl.perSlideTextKey).split("\n").map((s) => s.trim()).filter(Boolean) : [];
  visual.forEach((m, i) => {
    const isVideo = m.kind === "video";
    const dur = isVideo ? Math.max(1, Math.min(m.duration || tpl.slide, tpl.slide * 2.5)) : tpl.slide;
    const tr = tpl.transitions[i % tpl.transitions.length];
    const c = makeClip(isVideo ? "video" : "image", vid, {
      mediaId: m.id,
      name: m.name,
      start: t,
      duration: dur,
      fit: tpl.bgBlur && m.width && m.height && Math.abs(m.width / m.height - d.width / d.height) > 0.25 ? "contain" : "cover",
      bgBlur: !!tpl.bgBlur,
      motion: { type: isVideo ? "none" : tpl.motions[i % tpl.motions.length], intensity: 0.5 },
      transitionIn: { type: t > 0 ? tr : "fade", duration: t > 0 ? 0.6 : 0.4 },
    });
    c.adjust.preset = tpl.filter;
    d.clips.push(c);
    const line = tpl.perSlideTextKey === "price" ? f("price") : lines.length ? lines[i % lines.length] : "";
    if (line && (tpl.perSlideTextKey !== "price" || i % 2 === 1)) {
      const variant = tpl.perSlideVariant || "plain";
      d.clips.push(
        makeClip("text", txt, {
          start: t + 0.4,
          duration: dur - 0.5,
          name: "Slide text",
          text: line,
          variant,
          accentColor: tpl.colors[1] === "#e2e8f0" ? tpl.colors[0] : tpl.colors[1],
          textStyle: textStyle({
            font: tpl.intro?.style.font || "poppins",
            size: variant === "lower-third" ? 58 : variant === "badge" ? 70 : 76,
            align: variant === "lower-third" ? "left" : "center",
            color: "#ffffff",
            background: variant === "lower-third" ? "rgba(0,0,0,0.6)" : "",
            maxWidth: variant === "lower-third" ? 0.7 : 0.84,
          }),
          textAnim: defaultTextAnim({ in: tpl.id === "motivational" ? "typewriter" : variant === "lower-third" ? "slide-left" : "slide-up", inDuration: tpl.id === "motivational" ? 1.4 : 0.6 }),
          transform: {
            x: variant === "lower-third" ? -d.width * 0.08 : 0,
            y: variant === "lower-third" ? d.height * 0.28 : variant === "badge" ? d.height * 0.3 : tpl.id === "motivational" ? 0 : d.height * 0.3,
            scale: 1,
            rotation: 0,
            opacity: 1,
            flipX: false,
          },
        }),
      );
    }
    t += dur;
  });

  // ---- outro
  if (tpl.outro && f(tpl.outro.textKey).trim()) {
    const o = tpl.outro;
    const last = visual[visual.length - 1];
    const bg = makeClip(last.kind === "video" ? "video" : "image", vid, {
      mediaId: last.id,
      start: t,
      duration: o.duration,
      name: "Outro bg",
      motion: { type: "zoom-out", intensity: 0.5 },
      transitionIn: { type: "fade", duration: 0.6 },
      fadeOut: 0.8,
    });
    bg.adjust.preset = tpl.filter;
    bg.adjust.blur = 8;
    bg.adjust.brightness = -35;
    d.clips.push(bg);
    d.clips.push(
      makeClip("text", txt, {
        start: t + 0.3,
        duration: o.duration - 0.3,
        name: "Outro",
        text: f(o.textKey),
        textStyle: textStyle(o.style),
        textAnim: defaultTextAnim({ in: "zoom-out", inDuration: 0.8, loop: "pulse" }),
        variant: o.style.background ? "title-card" : "plain",
        accentColor: tpl.colors[1],
      }),
    );
    t += o.duration;
  }

  // news ticker spans everything
  if (tpl.id === "news" && f("ticker")) {
    d.clips.push(
      makeClip("text", ensureSecondText(d), {
        start: 0,
        duration: t,
        name: "Ticker",
        text: f("ticker"),
        variant: "news-ticker",
        accentColor: "#dc2626",
        textStyle: textStyle({ font: "oswald", size: 54, shadowBlur: 0 }),
        textAnim: defaultTextAnim({ in: "none", out: "none" }),
        transform: { x: 0, y: d.height * 0.42, scale: 1, rotation: 0, opacity: 1, flipX: false },
      }),
    );
  }

  // ---- overlays across the whole video
  tpl.overlays.forEach((o, i) => {
    const track = i === 0 ? fx : ensureExtraEffectTrack(d, i);
    d.clips.push(
      makeClip("effect", track, {
        effect: o.effect,
        effectColor: o.color,
        effectIntensity: o.intensity ?? 0.6,
        start: 0,
        duration: t,
        name: o.effect,
        fadeIn: 0.5,
        fadeOut: 0.5,
      }),
    );
  });

  // ---- music
  if (audio) {
    d.clips.push(
      makeClip("audio", music, {
        mediaId: audio.id,
        name: audio.name,
        start: 0,
        duration: Math.min(t, audio.duration || t),
        volume: 0.8,
        fadeIn: 1,
        fadeOut: 2,
      }),
    );
  }
  d.name = `${tpl.name} – ${new Date().toLocaleDateString()}`;
}

function ensureSecondText(d: Draft<Project>): string {
  const texts = d.tracks.filter((t) => t.kind === "text");
  if (texts.length >= 2) return texts[0].id;
  const nt = makeTrack("text", "Text 2");
  const idx = d.tracks.findIndex((t) => t.kind === "text");
  d.tracks.splice(Math.max(0, idx), 0, nt);
  return nt.id;
}

function ensureExtraEffectTrack(d: Draft<Project>, n: number): string {
  const fxs = d.tracks.filter((t) => t.kind === "effect");
  if (fxs.length > n) return fxs[fxs.length - 1 - n].id;
  const nt = makeTrack("effect", `Effects ${n + 1}`);
  const idx = d.tracks.findIndex((t) => t.kind === "effect");
  d.tracks.splice(Math.max(0, idx), 0, nt);
  return nt.id;
}
