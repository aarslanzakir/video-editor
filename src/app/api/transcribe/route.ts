
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const MODEL_RE = /^onnx-community\/whisper-(tiny|base|small|medium)(_timestamped)?$/;

// POST raw 16 kHz mono Float32 PCM (little-endian). Streams NDJSON: status lines, then {type:"result",chunks}.
export async function POST(req: Request) {
  // Serverless hosts (Vercel) can't run native Whisper: the browser transcribes instead.
  if (process.env.VERCEL) return Response.json({ error: "Server Whisper is only available when self-hosted" }, { status: 503 });
  const { transcribeOnServer } = await import("@/lib/server/whisper");
  const url = new URL(req.url);
  const model = url.searchParams.get("model") || "onnx-community/whisper-small_timestamped";
  const language = url.searchParams.get("language") || null;
  if (!MODEL_RE.test(model)) return Response.json({ error: "Unknown model" }, { status: 400 });
  const buf = await req.arrayBuffer();
  if (!buf.byteLength || buf.byteLength % 4) return Response.json({ error: "Expected Float32 PCM audio" }, { status: 400 });
  const audio = new Float32Array(buf);

  const enc = new TextEncoder();
  const stream = new ReadableStream({
    async start(ctrl) {
      const send = (o: unknown) => {
        try {
          ctrl.enqueue(enc.encode(JSON.stringify(o) + "\n"));
        } catch {}
      };
      try {
        const chunks = await transcribeOnServer(audio, model, language, send);
        send({ type: "result", chunks });
      } catch (e: any) {
        send({ type: "error", error: String(e?.message || e) });
      }
      ctrl.close();
    },
  });
  return new Response(stream, { headers: { "content-type": "application/x-ndjson", "cache-control": "no-store", "x-accel-buffering": "no" } });
}
