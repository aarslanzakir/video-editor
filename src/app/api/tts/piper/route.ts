import { NextResponse } from "next/server";
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { nanoid } from "nanoid";
import { piperBinary, piperVoicesDir, saveGeneratedMedia, wavDuration } from "@/lib/server/storage";
import { DATA_DIR } from "@/lib/server/db";
import { characterById } from "@/lib/voices";
import { romanToUrdu, isMostlyLatin } from "@/lib/captions/romanUrdu";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Newer Piper voices (e.g. the Urdu ones) list multi-character phonemes like "aɪ" in their
 * phoneme map, which the Piper 2023 engine rejects. Drop those entries in a cached copy of the
 * config: the engine then spells them with their single-character phonemes, which the voice knows.
 */
function compatConfig(model: string): string | null {
  const cfgPath = model + ".json";
  const cfg = JSON.parse(fs.readFileSync(cfgPath, "utf8"));
  const map: Record<string, number[]> = cfg.phoneme_id_map || {};
  const multi = Object.keys(map).filter((k) => [...k].length > 1);
  if (!multi.length) return null;
  const dir = path.join(DATA_DIR, "piper-compat");
  const out = path.join(dir, path.basename(cfgPath));
  if (fs.existsSync(out) && fs.statSync(out).mtimeMs >= fs.statSync(cfgPath).mtimeMs) return out;
  fs.mkdirSync(dir, { recursive: true });
  for (const k of multi) delete map[k];
  fs.writeFileSync(out, JSON.stringify(cfg));
  return out;
}

/** Locate the PCM data of a 16-bit mono WAV. */
function pcm(buf: Buffer) {
  let off = 12;
  while (off + 8 <= buf.length) {
    const id = buf.toString("ascii", off, off + 4);
    const size = buf.readUInt32LE(off + 4);
    if (id === "data") return { start: off + 8, length: Math.min(size, buf.length - off - 8) };
    off += 8 + size + (size & 1);
  }
  return { start: 44, length: buf.length - 44 };
}

/** Pitch shift by resampling (pitch × p, duration ÷ p) and normalise the peak level for ads. */
function postProcess(buf: Buffer, pitch: number): Buffer {
  const { start, length } = pcm(buf);
  const n = length >> 1;
  const src = new Float32Array(n);
  for (let i = 0; i < n; i++) src[i] = buf.readInt16LE(start + i * 2) / 32768;
  let out = src;
  if (Math.abs(pitch - 1) > 0.005) {
    const m = Math.floor(n / pitch);
    out = new Float32Array(m);
    for (let i = 0; i < m; i++) {
      const x = i * pitch,
        j = Math.floor(x),
        f = x - j;
      out[i] = src[j] * (1 - f) + (src[j + 1] ?? 0) * f;
    }
  }
  let peak = 0;
  for (const v of out) peak = Math.max(peak, Math.abs(v));
  const gain = peak > 0.01 ? Math.min(4, 0.89 / peak) : 1; // ≈ -1 dBFS
  const res = Buffer.alloc(start + out.length * 2);
  buf.copy(res, 0, 0, start);
  for (let i = 0; i < out.length; i++) res.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(out[i] * gain * 32767))), start + i * 2);
  res.writeUInt32LE(res.length - 8, 4);
  res.writeUInt32LE(out.length * 2, start - 4);
  return res;
}

/** Free, offline neural TTS using Piper (https://github.com/rhasspy/piper). */
export async function POST(req: Request) {
  const body = await req.json();
  const { sentenceSilence = 0.3, preview = false } = body;
  let text = String(body.text || "");
  if (!text.trim()) return NextResponse.json({ error: "Script is empty" }, { status: 400 });
  const bin = piperBinary();
  if (!bin) return NextResponse.json({ error: "Piper is not installed. Run scripts/setup-piper.ps1 (Windows) or scripts/setup-piper.sh." }, { status: 503 });

  const ch = body.character ? characterById(String(body.character)) : undefined;
  const voice = ch?.voice || String(body.voice || "");
  const pitch = ch?.pitch ?? 1;
  const speed = Math.max(0.5, Math.min(2, (Number(body.speed) || 1) * (ch?.speed ?? 1)));
  const noise = ch?.expressiveness ?? 0.667;
  const model = path.join(piperVoicesDir(), `${voice.replace(/[^\w.-]/g, "")}.onnx`);
  if (!fs.existsSync(model)) return NextResponse.json({ error: `Voice not found: ${voice}. Run the Piper setup script to download the Urdu voices.` }, { status: 404 });

  // Urdu voices read Urdu script: convert Roman Urdu, and read phone numbers digit by digit
  const urdu = voice.startsWith("ur_");
  if (urdu) {
    if (isMostlyLatin(text)) text = romanToUrdu(text);
    text = text.replace(/\d{4,}/g, (d) => d.split("").join(" "));
  }

  const out = path.join(os.tmpdir(), `piper-${nanoid(8)}.wav`);
  // generate at duration × pitch so the speed is right after the pitch-shift resampling
  const lengthScale = ((1 / speed) * pitch).toFixed(3);
  const args = ["--model", model, "--output_file", out, "--length_scale", lengthScale, "--noise_scale", String(noise), "--sentence_silence", String(sentenceSilence)];
  try {
    const cfg = compatConfig(model);
    if (cfg) args.push("--config", cfg);
  } catch {}
  const err: string[] = [];
  const code = await new Promise<number>((resolve) => {
    const p = spawn(bin, args, { cwd: path.dirname(bin) });
    p.stderr.on("data", (d) => err.push(String(d)));
    p.on("error", (e) => {
      err.push(String(e));
      resolve(-1);
    });
    p.on("close", (c) => resolve(c ?? -1));
    p.stdin.write(text.replace(/\r/g, "").replace(/\n+/g, "\n"));
    p.stdin.end();
  });
  if (code !== 0 || !fs.existsSync(out)) {
    return NextResponse.json({ error: "Piper failed: " + (err.join("").slice(-500) || `exit code ${code}`) }, { status: 500 });
  }
  const buf = postProcess(fs.readFileSync(out), pitch);
  fs.rmSync(out, { force: true });
  if (preview) return new Response(new Uint8Array(buf), { headers: { "content-type": "audio/wav", "cache-control": "no-store" } });
  const label = ch ? `${ch.name} – ` : "Voiceover – ";
  const media = saveGeneratedMedia(buf, `${label}${String(body.text).slice(0, 28)}.wav`, "wav", "audio/wav", { duration: wavDuration(buf) });
  return NextResponse.json({ media, spokenText: text });
}
