"use client";
import { useEffect, useState } from "react";
import type { DesignTemplate, Brand } from "@/lib/design/templates";
import { designMediaIds, loadImages, renderDesign, type ImageMap } from "@/lib/design/render";
import { ensureFontsLoaded } from "@/lib/fontRegistry";

const cache = new Map<string, string>();
const images: ImageMap = new Map();
// Render one thumbnail at a time so a grid of them doesn't stall the page.
let queue: Promise<unknown> = Promise.resolve();

/** A real preview of a design template, drawn with the same renderer as the studio. */
export function TemplateThumb({ t, width, height, brand, px = 240, className = "" }: { t: DesignTemplate; width: number; height: number; brand: Brand; px?: number; className?: string }) {
  const key = `${t.id}|${width}x${height}|${px}|${JSON.stringify(brand)}`;
  const [url, setUrl] = useState(() => cache.get(key) || "");

  useEffect(() => {
    if (cache.has(key)) return setUrl(cache.get(key)!);
    let live = true;
    queue = queue.then(async () => {
      if (!live) return;
      const d = t.build(width, height, brand);
      await ensureFontsLoaded();
      await loadImages(designMediaIds(d), images);
      const scale = px / Math.max(width, height);
      const c = document.createElement("canvas");
      c.width = Math.round(width * scale);
      c.height = Math.round(height * scale);
      renderDesign(c.getContext("2d")!, d, images, scale);
      const u = c.toDataURL("image/jpeg", 0.82);
      cache.set(key, u);
      if (live) setUrl(u);
    }).catch(() => {});
    return () => {
      live = false;
    };
  }, [key, t, width, height, brand, px]);

  return (
    <div className={`relative w-full overflow-hidden bg-black ${className}`} style={{ aspectRatio: `${width} / ${height}`, background: url ? undefined : t.swatch }}>
      {url && <img src={url} alt={t.name} className="absolute inset-0 h-full w-full object-cover" draggable={false} />}
    </div>
  );
}
