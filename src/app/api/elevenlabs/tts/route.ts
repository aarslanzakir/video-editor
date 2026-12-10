import { NextResponse } from "next/server";
import { saveGeneratedMedia } from "@/lib/server/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Server-side proxy: the API key never reaches the browser.
 * Uses the /with-timestamps endpoint so we also get character alignment,
 * which the client turns into perfectly synced word captions.
 */
export async function POST(req: Request) {
  const key = process.env.ELEVENLABS_API_KEY;
  if (!key) return NextResponse.json({ error: "ELEVENLABS_API_KEY is not set on the server" }, { status: 503 });
  const { text, voiceId, modelId = "eleven_multilingual_v2", stability = 0.5, similarity = 0.75, style = 0, speed = 1, languageCode } = await req.json();
  if (!text?.trim() || !voiceId) return NextResponse.json({ error: "Script and voice are required" }, { status: 400 });

  const body: Record<string, unknown> = {
    text,
    model_id: modelId,
    voice_settings: { stability, similarity_boost: similarity, style, use_speaker_boost: true, speed },
  };
  if (languageCode) body.language_code = languageCode;
  const r = await fetch(
    `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}/with-timestamps?output_format=mp3_44100_128`,
    { method: "POST", headers: { "xi-api-key": key, "content-type": "application/json" }, body: JSON.stringify(body) },
  );
  if (!r.ok) {
    const t = await r.text();
    return NextResponse.json({ error: `ElevenLabs error ${r.status}: ${t.slice(0, 300)}` }, { status: r.status });
  }
  const j = await r.json();
  const audio = Buffer.from(j.audio_base64, "base64");
  const al = j.alignment || j.normalized_alignment;
  // characters -> words
  const words: { text: string; start: number; end: number }[] = [];
  if (al?.characters) {
    let cur = "",
      s = 0,
      e = 0;
    al.characters.forEach((ch: string, i: number) => {
      if (/\s/.test(ch)) {
        if (cur) words.push({ text: cur, start: s, end: e });
        cur = "";
      } else {
        if (!cur) s = al.character_start_times_seconds[i];
        cur += ch;
        e = al.character_end_times_seconds[i];
      }
    });
    if (cur) words.push({ text: cur, start: s, end: e });
  }
  const duration = words.length ? words[words.length - 1].end + 0.2 : 0;
  // browser-storage deployments (Vercel): hand the audio back; the service worker stores it
  if (req.headers.get("x-browser-storage") === "1")
    return NextResponse.json({ audioBase64: j.audio_base64, name: `ElevenLabs – ${String(text).slice(0, 28)}.mp3`, mime: "audio/mpeg", duration, words });
  const media = saveGeneratedMedia(audio, `ElevenLabs – ${String(text).slice(0, 28)}.mp3`, "mp3", "audio/mpeg", duration ? { duration } : {});
  return NextResponse.json({ media, words });
}
