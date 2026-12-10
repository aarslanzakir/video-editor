import fs from "node:fs";
import path from "node:path";
import manifest from "../stock-manifest.json";

/** Free printing-press photos/videos: ./stock (from `npm run stock`), else direct Wikimedia links. */
export const STOCK_DIR = path.resolve(process.env.STOCK_DIR || "./stock");

export interface StockItem {
  file: string;
  title: string;
  kind: "image" | "video";
  tags: string;
  description?: string;
  author: string;
  license: string;
  licenseUrl: string;
  source: string;
  attributionRequired: boolean;
  /** direct Wikimedia link (used when the file isn't in ./stock, e.g. on Vercel) */
  url?: string;
}

export const isLocal = (s: StockItem) => fs.existsSync(path.join(STOCK_DIR, s.file));

export function listStock(): StockItem[] {
  let local: StockItem[] = [];
  try {
    local = (JSON.parse(fs.readFileSync(path.join(STOCK_DIR, "credits.json"), "utf8")) as StockItem[]).filter(isLocal);
  } catch {}
  if (local.length) return local;
  return manifest as StockItem[];
}

/** Resolve a stock file name safely (only names in the list). */
export function stockItem(name: string): StockItem | undefined {
  return listStock().find((s) => s.file === name);
}

export const stockLabel = (s: StockItem) =>
  s.title.replace(/^File:/, "").replace(/\.[a-z0-9]+$/i, "").replace(/\s*\(\d+\)$/, "");

export const stockCredit = (s: StockItem) => `${stockLabel(s)} — ${s.author || "unknown"}, ${s.license} (Wikimedia Commons)`;
