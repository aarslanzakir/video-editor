"use client";
import { useEffect, useState } from "react";
import { produce } from "immer";
import type { MediaItem } from "@/lib/types";
import { applyTemplate, type TemplateDef } from "@/lib/templates";
import { newProject } from "@/lib/defaults";
import { MediaPool } from "@/lib/engine/mediaPool";
import { LayerCache, renderFrame } from "@/lib/engine/render";
import { ensureFontsLoaded } from "@/lib/fontRegistry";
import { loadStock } from "@/lib/stock";

const cache = new Map<string, string>();
const pool = new MediaPool();
let queue: Promise<unknown> = Promise.resolve();

/** Abstract backdrop in the template's colours, for templates without matching stock photos. */
function backdrop(c1: string, c2: string, i: number): string {
  const c = document.createElement("canvas");
  c.width = 540;
  c.height = 960;
  const g = c.getContext("2d")!;
  const lg = g.createLinearGradient(0, 0, i % 2 ? 540 : 0, 960);
  lg.addColorStop(0, c1);
  lg.addColorStop(1, c2);
  g.fillStyle = lg;
  g.fillRect(0, 0, 540, 960);
  g.globalAlpha = 0.18;
  g.fillStyle = "#ffffff";
  for (let k = 0; k < 7; k++) {
    g.beginPath();
    g.arc(((k * 173 + i * 97) % 540) + 0.5, ((k * 311 + i * 53) % 960) + 0.5, 30 + ((k * 37) % 120), 0, Math.PI * 2);
    g.fill();
  }
  return c.toDataURL("image/jpeg", 0.8);
}

async function sampleMedia(t: TemplateDef): Promise<MediaItem[]> {
  const fake = (id: string, w: number, h: number): MediaItem => ({ id, name: "sample", kind: "image", mime: "image/jpeg", size: 0, duration: 0, width: w, height: h, hasAudio: false, createdAt: 0 });
  if (t.stock?.length) {
    const stock = (await loadStock()).filter((s) => s.kind === "image");
    const picked = t.stock.map((part) => stock.find((s) => s.file.toLowerCase().includes(part.toLowerCase()))).filter(Boolean);
    if (picked.length) return picked.map((s) => fake(`stock:${s!.file}`, 1920, 1280));
  }
  return [0, 1, 2].map((i) => fake(backdrop(t.colors[0], t.colors[1], i), 540, 960));
}

/** A real frame of the template (its title moment), rendered by the video engine. */
export function VideoTemplateThumb({ t, width, height, px = 260 }: { t: TemplateDef; width: number; height: number; px?: number }) {
  const key = `${t.id}|${width}x${height}|${px}`;
  const [url, setUrl] = useState(() => cache.get(key) || "");

  useEffect(() => {
    if (cache.has(key)) return setUrl(cache.get(key)!);
    let live = true;
    queue = queue
      .then(async () => {
        if (!live) return;
        const media = await sampleMedia(t);
        const fields = Object.fromEntries(t.fields.map((f) => [f.key, f.default]));
        const project = produce(newProject("preview", width, height), (d) => applyTemplate(d, t, media, fields));
        await ensureFontsLoaded();
        await Promise.all(media.map((m) => pool.loadImage(m.id).catch(() => null)));
        const scale = px / Math.max(width, height);
        const c = document.createElement("canvas");
        c.width = Math.round(width * scale);
        c.height = Math.round(height * scale);
        const time = t.intro ? t.intro.duration * 0.8 : t.slide * 0.6;
        const ctx = c.getContext("2d")!;
        ctx.fillStyle = project.background || "#000";
        ctx.fillRect(0, 0, c.width, c.height);
        renderFrame(project, time, { ctx, scale, pool, layers: new LayerCache(c.width, c.height) });
        const u = c.toDataURL("image/jpeg", 0.82);
        cache.set(key, u);
        if (live) setUrl(u);
      })
      .catch((e) => console.warn("template thumbnail", t.id, e));
    return () => {
      live = false;
    };
  }, [key, t, width, height, px]);

  return (
    <div className="relative w-full overflow-hidden" style={{ aspectRatio: `${width} / ${height}`, background: `linear-gradient(160deg, ${t.colors[0]}, ${t.colors[1]})` }}>
      {url && <img src={url} alt={t.name} className="absolute inset-0 h-full w-full object-cover" draggable={false} />}
    </div>
  );
}
