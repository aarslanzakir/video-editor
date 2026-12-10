import { NextResponse } from "next/server";
import { db } from "@/lib/server/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const rows = db()
    .prepare("SELECT id, name, width, height, thumbnail, updated_at FROM projects ORDER BY updated_at DESC")
    .all() as { id: string; name: string; width: number; height: number; thumbnail: string | null; updated_at: number }[];
  return NextResponse.json(
    rows.map((r) => ({ id: r.id, name: r.name, width: r.width, height: r.height, thumbnail: r.thumbnail || undefined, updatedAt: r.updated_at })),
  );
}

export async function POST(req: Request) {
  const p = await req.json();
  if (!p?.id || !p?.name) return NextResponse.json({ error: "Invalid project" }, { status: 400 });
  const now = Date.now();
  db()
    .prepare("INSERT INTO projects (id, name, width, height, data, thumbnail, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
    .run(p.id, p.name, p.width, p.height, JSON.stringify(p), p.thumbnail ?? null, now, now);
  return NextResponse.json({ ok: true, id: p.id });
}
