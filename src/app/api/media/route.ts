import { NextResponse } from "next/server";
import fs from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { nanoid } from "nanoid";
import { db, MEDIA_DIR, rowToMedia, type MediaRow } from "@/lib/server/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const EXT_KIND: Record<string, ["video" | "image" | "audio", string]> = {
  mp4: ["video", "video/mp4"],
  m4v: ["video", "video/mp4"],
  mov: ["video", "video/quicktime"],
  webm: ["video", "video/webm"],
  mkv: ["video", "video/x-matroska"],
  jpg: ["image", "image/jpeg"],
  jpeg: ["image", "image/jpeg"],
  png: ["image", "image/png"],
  webp: ["image", "image/webp"],
  gif: ["image", "image/gif"],
  mp3: ["audio", "audio/mpeg"],
  wav: ["audio", "audio/wav"],
  m4a: ["audio", "audio/mp4"],
  aac: ["audio", "audio/aac"],
  ogg: ["audio", "audio/ogg"],
  opus: ["audio", "audio/ogg"],
  flac: ["audio", "audio/flac"],
};

export async function GET() {
  const rows = db().prepare("SELECT * FROM media ORDER BY created_at DESC").all() as unknown as MediaRow[];
  return NextResponse.json(rows.map(rowToMedia));
}

/**
 * Streaming upload: the raw file is the request body, metadata in headers.
 * Streams straight to disk so multi-GB files never sit in memory.
 */
export async function POST(req: Request) {
  const name = decodeURIComponent(req.headers.get("x-file-name") || "upload");
  const ext = (name.split(".").pop() || "").toLowerCase();
  const known = EXT_KIND[ext];
  let mime = req.headers.get("content-type") || known?.[1] || "application/octet-stream";
  let kind = known?.[0] || (mime.startsWith("video/") ? "video" : mime.startsWith("image/") ? "image" : mime.startsWith("audio/") ? "audio" : null);
  if (!kind) return NextResponse.json({ error: `Unsupported file type: ${name}` }, { status: 415 });
  if (known && (mime === "application/octet-stream" || !mime)) mime = known[1];
  if (!req.body) return NextResponse.json({ error: "Empty body" }, { status: 400 });

  const id = nanoid(12);
  const file = `${id}.${ext || "bin"}`;
  const dest = path.join(MEDIA_DIR, file);
  try {
    await pipeline(Readable.fromWeb(req.body as any), fs.createWriteStream(dest));
  } catch (e) {
    fs.rmSync(dest, { force: true });
    return NextResponse.json({ error: "Upload interrupted" }, { status: 500 });
  }
  const size = fs.statSync(dest).size;
  const now = Date.now();
  db()
    .prepare("INSERT INTO media (id, name, kind, mime, size, file, meta, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
    .run(id, name, kind, mime, size, file, "{}", now);
  const row = db().prepare("SELECT * FROM media WHERE id = ?").get(id) as unknown as MediaRow;
  return NextResponse.json(rowToMedia(row));
}
