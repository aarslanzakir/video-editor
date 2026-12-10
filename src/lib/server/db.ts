import "server-only";
import path from "node:path";
import fs from "node:fs";
// Node ≥ 22.5 ships a built-in SQLite driver – no native build step needed.
import { DatabaseSync } from "node:sqlite";

export const DATA_DIR = path.resolve(process.env.DATA_DIR || "./data");
export const MEDIA_DIR = path.join(DATA_DIR, "media");
try {
  fs.mkdirSync(MEDIA_DIR, { recursive: true });
} catch {
  // read-only filesystem (e.g. Vercel): projects and media are stored in the browser instead
}

const g = globalThis as unknown as { __db?: DatabaseSync };

export function db(): DatabaseSync {
  if (!g.__db) {
    const d = new DatabaseSync(path.join(DATA_DIR, "studio.sqlite"));
    d.exec(`
      PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS projects (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        width INTEGER NOT NULL,
        height INTEGER NOT NULL,
        data TEXT NOT NULL,
        thumbnail TEXT,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS media (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        kind TEXT NOT NULL,
        mime TEXT NOT NULL,
        size INTEGER NOT NULL,
        file TEXT NOT NULL,
        meta TEXT NOT NULL DEFAULT '{}',
        created_at INTEGER NOT NULL
      );
    `);
    g.__db = d;
  }
  return g.__db;
}

export interface MediaRow {
  id: string;
  name: string;
  kind: string;
  mime: string;
  size: number;
  file: string;
  meta: string;
  created_at: number;
}

export function rowToMedia(r: MediaRow) {
  const meta = JSON.parse(r.meta || "{}");
  return {
    id: r.id,
    name: r.name,
    kind: r.kind,
    mime: r.mime,
    size: r.size,
    duration: meta.duration || 0,
    width: meta.width || 0,
    height: meta.height || 0,
    hasAudio: meta.hasAudio ?? r.kind !== "image",
    thumbnail: meta.thumbnail,
    design: meta.design,
    credit: meta.credit,
    createdAt: r.created_at,
  };
}
