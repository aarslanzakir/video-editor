import { NextResponse } from "next/server";
import { db } from "@/lib/server/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_: Request, { params }: Ctx) {
  const { id } = await params;
  const row = db().prepare("SELECT data FROM projects WHERE id = ?").get(id) as { data: string } | undefined;
  if (!row) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return new NextResponse(row.data, { headers: { "content-type": "application/json" } });
}

export async function PUT(req: Request, { params }: Ctx) {
  const { id } = await params;
  const p = await req.json();
  if (p?.id !== id) return NextResponse.json({ error: "Id mismatch" }, { status: 400 });
  const now = Date.now();
  const thumb = p.thumbnail ?? null;
  db()
    .prepare(
      `INSERT INTO projects (id, name, width, height, data, thumbnail, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET name=excluded.name, width=excluded.width, height=excluded.height,
         data=excluded.data, thumbnail=COALESCE(excluded.thumbnail, projects.thumbnail), updated_at=excluded.updated_at`,
    )
    .run(id, p.name, p.width, p.height, JSON.stringify(p), thumb, p.createdAt || now, now);
  return NextResponse.json({ ok: true, updatedAt: now });
}

export async function DELETE(_: Request, { params }: Ctx) {
  const { id } = await params;
  db().prepare("DELETE FROM projects WHERE id = ?").run(id);
  return NextResponse.json({ ok: true });
}
