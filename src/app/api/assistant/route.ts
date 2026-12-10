import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Optional: free local LLM planning through Ollama (https://ollama.com).
 * If Ollama isn't running, returns 503 and the client uses its built-in parser.
 */
export async function POST(req: Request) {
  const { prompt, context, schema } = await req.json();
  const base = process.env.OLLAMA_URL || "http://127.0.0.1:11434";
  const model = process.env.OLLAMA_MODEL || "llama3.2";
  const system = `You are the editing assistant inside a video/reels editor. Convert the user's request (English, Urdu or Roman Urdu) into editor actions.
Library context: ${JSON.stringify(context)}
${schema}`;
  try {
    const r = await fetch(`${base}/api/chat`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        model,
        stream: false,
        format: "json",
        options: { temperature: 0.1 },
        messages: [
          { role: "system", content: system },
          { role: "user", content: String(prompt).slice(0, 4000) },
        ],
      }),
      signal: AbortSignal.timeout(90_000),
    });
    if (!r.ok) return NextResponse.json({ error: `Ollama error ${r.status}` }, { status: 502 });
    const j = await r.json();
    const parsed = JSON.parse(j.message?.content || "{}");
    return NextResponse.json({ reply: parsed.reply || "", actions: Array.isArray(parsed.actions) ? parsed.actions : [] });
  } catch (e) {
    return NextResponse.json({ error: "Ollama not reachable" }, { status: 503 });
  }
}
