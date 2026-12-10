"use client";
// Client helpers for the free printing-press stock library (downloaded by `npm run stock`).
import type { MediaItem } from "./types";
import { useEditor } from "./store";
import { probeAndSave } from "./actions";

export interface StockEntry {
  file: string;
  name: string;
  kind: "image" | "video";
  tags: string;
  license: string;
  licenseUrl: string;
  author: string;
  source: string;
  attributionRequired: boolean;
  credit: string;
}

let cache: Promise<StockEntry[]> | null = null;
export function loadStock(): Promise<StockEntry[]> {
  cache ??= fetch("/api/stock")
    .then((r) => (r.ok ? r.json() : []))
    .catch(() => []);
  return cache;
}

export const stockUrl = (s: StockEntry) => `/api/stock/file/${encodeURIComponent(s.file)}`;

/** Find a stock file by part of its name (templates refer to photos as "stock:<part>"). */
export async function findStock(ref: string): Promise<StockEntry | undefined> {
  const part = ref.replace(/^stock:/, "").toLowerCase();
  return (await loadStock()).find((s) => s.file.toLowerCase().includes(part));
}

/** Copy a stock file into the media library (once) and return it, probed. */
export async function importStock(s: StockEntry): Promise<MediaItem> {
  const r = await fetch("/api/stock/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ file: s.file }) });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error || "Import failed");
  let m: MediaItem = j;
  if (!m.thumbnail || (m.kind === "video" && !m.duration)) m = await probeAndSave(m);
  useEditor.getState().upsertMedia(m);
  return m;
}
