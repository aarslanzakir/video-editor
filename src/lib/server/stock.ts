import fs from "node:fs";
import path from "node:path";

/** Free printing-press photos/videos fetched by `npm run stock` (see scripts/download-stock.mjs). */
export const STOCK_DIR = path.resolve(process.env.STOCK_DIR || "./stock");

export interface StockItem {
  file: string;
  title: string;
  kind: "image" | "video";
  tags: string;
  description: string;
  author: string;
  license: string;
  licenseUrl: string;
  source: string;
  attributionRequired: boolean;
}

export function listStock(): StockItem[] {
  try {
    const all = JSON.parse(fs.readFileSync(path.join(STOCK_DIR, "credits.json"), "utf8")) as StockItem[];
    return all.filter((s) => fs.existsSync(path.join(STOCK_DIR, s.file)));
  } catch {
    return [];
  }
}

/** Resolve a stock file name safely (only names listed in credits.json). */
export function stockItem(name: string): StockItem | undefined {
  return listStock().find((s) => s.file === name);
}

export const stockLabel = (s: StockItem) =>
  s.title.replace(/^File:/, "").replace(/\.[a-z0-9]+$/i, "").replace(/\s*\(\d+\)$/, "");

export const stockCredit = (s: StockItem) => `${stockLabel(s)} — ${s.author || "unknown"}, ${s.license} (Wikimedia Commons)`;
