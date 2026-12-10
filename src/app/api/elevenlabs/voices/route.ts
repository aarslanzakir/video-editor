import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const key = process.env.ELEVENLABS_API_KEY;
  if (!key) return NextResponse.json({ error: "ELEVENLABS_API_KEY is not set on the server" }, { status: 503 });
  const r = await fetch("https://api.elevenlabs.io/v1/voices", { headers: { "xi-api-key": key } });
  if (!r.ok) return NextResponse.json({ error: `ElevenLabs error ${r.status}` }, { status: r.status });
  const j = await r.json();
  return NextResponse.json(
    (j.voices || []).map((v: any) => ({
      id: v.voice_id,
      name: v.name,
      category: v.category,
      labels: v.labels || {},
      preview: v.preview_url,
    })),
  );
}
