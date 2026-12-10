// Client-safe font registry. The actual families are injected by the root layout
// (which imports next/font) into window.__FONTS so engine code never imports next/font.

export const FONT_OPTIONS: { key: string; label: string; urdu?: boolean }[] = [
  { key: "poppins", label: "Poppins" },
  { key: "inter", label: "Inter" },
  { key: "montserrat", label: "Montserrat" },
  { key: "bebas", label: "Bebas Neue" },
  { key: "anton", label: "Anton" },
  { key: "oswald", label: "Oswald" },
  { key: "playfair", label: "Playfair Display" },
  { key: "cinzel", label: "Cinzel" },
  { key: "greatvibes", label: "Great Vibes" },
  { key: "pacifico", label: "Pacifico" },
  { key: "nastaliq", label: "Noto Nastaliq Urdu", urdu: true },
  { key: "amiri", label: "Amiri (Arabic)", urdu: true },
];

declare global {
  interface Window {
    __FONTS?: Record<string, string>;
  }
}

export function fontFamily(key: string): string {
  if (typeof window !== "undefined" && window.__FONTS?.[key]) return window.__FONTS[key];
  return "system-ui, sans-serif";
}

let fontsReady: Promise<void> | null = null;
export function ensureFontsLoaded(): Promise<void> {
  if (typeof document === "undefined") return Promise.resolve();
  if (!fontsReady) {
    const fams = Object.values(window.__FONTS || {});
    fontsReady = Promise.all(
      fams.flatMap((f) => [
        document.fonts.load(`400 40px ${f}`, "Abc اردو"),
        document.fonts.load(`700 40px ${f}`, "Abc اردو"),
      ]),
    )
      .then(() => undefined)
      .catch(() => undefined);
  }
  return fontsReady;
}
