import { NextResponse } from "next/server";
import fs from "node:fs";
import path from "node:path";
import { piperBinary, piperVoices } from "@/lib/server/storage";
import { URDU_CHARACTERS } from "@/lib/voices";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Reports which optional engines are installed/configured (never returns secrets). */
export async function GET() {
  let ollama = false;
  try {
    const r = await fetch(`${process.env.OLLAMA_URL || "http://127.0.0.1:11434"}/api/tags`, { signal: AbortSignal.timeout(800) });
    ollama = r.ok;
  } catch {}
  // Whisper models downloaded with `npm run models` (fully offline captions)
  const mdir = path.resolve(process.env.MODELS_DIR || "./models", "onnx-community");
  const whisperLocal = fs.existsSync(mdir)
    ? fs.readdirSync(mdir).filter((d) => fs.existsSync(path.join(mdir, d, "onnx", "encoder_model_quantized.onnx")) && fs.existsSync(path.join(mdir, d, "onnx", "decoder_model_merged_quantized.onnx")) && fs.existsSync(path.join(mdir, d, "tokenizer.json"))).map((d) => "onnx-community/" + d)
    : [];
  return NextResponse.json({
    whisper: { local: whisperLocal },
    piper: (() => {
      const voices = piperVoices();
      // Urdu voice characters whose model is installed
      const characters = URDU_CHARACTERS.filter((c) => voices.some((v) => v.id === c.voice));
      return { available: !!piperBinary(), voices, characters };
    })(),
    elevenlabs: { configured: !!process.env.ELEVENLABS_API_KEY },
    ollama: { available: ollama, model: process.env.OLLAMA_MODEL || "llama3.2" },
  });
}
