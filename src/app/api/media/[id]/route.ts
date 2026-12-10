import { NextResponse } from "next/server";
import fs from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { db, MEDIA_DIR, rowToMedia, type MediaRow } from "@/lib/server/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

function getRow(id: string) {
  return db().prepare("SELECT * FROM media WHERE id = ?").get(id) as unknown as MediaRow | undefined;
}

/** Serves media with HTTP Range support (required for video seeking). */
export async function GET(req: Request, { params }: Ctx) {
  const { id } = await params;
  const row = getRow(id);
  if (!row) return new NextResponse("Not found", { status: 404 });
  const file = path.join(MEDIA_DIR, row.file);
  if (!fs.existsSync(file)) return new NextResponse("File missing", { status: 404 });
  const size = fs.statSync(file).size;
  const range = req.headers.get("range");
  const base = {
    "content-type": row.mime,
    "accept-ranges": "bytes",
    "cache-control": "private, max-age=31536000, immutable",
    "cross-origin-resource-policy": "same-origin",
  };
  if (range) {
    const m = /bytes=(\d*)-(\d*)/.exec(range);
    let start = m?.[1] ? parseInt(m[1], 10) : 0;
    let end = m?.[2] ? parseInt(m[2], 10) : size - 1;
    if (!m?.[1] && m?.[2]) {
      start = size - parseInt(m[2], 10);
      end = size - 1;
    }
    end = Math.min(end, size - 1); // clients may ask past EOF – clamp per RFC 9110
    if (start >= size || start > end) {
      return new NextResponse(null, { status: 416, headers: { "content-range": `bytes */${size}` } });
    }
    const stream = fs.createReadStream(file, { start, end });
    return new NextResponse(Readable.toWeb(stream) as ReadableStream, {
      status: 206,
      headers: { ...base, "content-range": `bytes ${start}-${end}/${size}`, "content-length": String(end - start + 1) },
    });
  }
  const stream = fs.createReadStream(file);
  return new NextResponse(Readable.toWeb(stream) as ReadableStream, { headers: { ...base, "content-length": String(size) } });
}

/** Update probed metadata (duration, dimensions, thumbnail) or rename. */
export async function PATCH(req: Request, { params }: Ctx) {
  const { id } = await params;
  const row = getRow(id);
  if (!row) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const body = await req.json();
  const meta = { ...JSON.parse(row.meta || "{}") };
  for (const k of ["duration", "width", "height", "hasAudio", "thumbnail", "design"]) if (k in body) meta[k] = body[k];
  db()
    .prepare("UPDATE media SET meta = ?, name = ? WHERE id = ?")
    .run(JSON.stringify(meta), typeof body.name === "string" ? body.name : row.name, id);
  return NextResponse.json(rowToMedia(getRow(id)!));
}

export async function DELETE(req: Request, { params }: Ctx) {
  const { id } = await params;
  const row = getRow(id);
  // ?ifUnused=1&except=<projectId>: only delete when no other saved project uses this media
  // (used when an edited design replaces its previous image)
  const q = new URL(req.url).searchParams;
  if (row && q.get("ifUnused")) {
    const used = db()
      .prepare("SELECT COUNT(*) AS n FROM projects WHERE id != ? AND data LIKE ?")
      .get(q.get("except") || "", `%"${id}"%`) as { n: number };
    if (used.n > 0) return NextResponse.json({ ok: true, kept: true });
  }
  if (row) {
    fs.rmSync(path.join(MEDIA_DIR, row.file), { force: true });
    db().prepare("DELETE FROM media WHERE id = ?").run(id);
  }
  return NextResponse.json({ ok: true });
}
