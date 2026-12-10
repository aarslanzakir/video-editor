import "server-only";
import fs from "node:fs";
import path from "node:path";
import { nanoid } from "nanoid";
import { db, MEDIA_DIR, rowToMedia, type MediaRow } from "./db";

/** Store generated audio (TTS) directly in the media library. */
export function saveGeneratedMedia(
  data: Buffer,
  name: string,
  ext: string,
  mime: string,
  meta: Record<string, unknown> = {},
) {
  const id = nanoid(12);
  const file = `${id}.${ext}`;
  fs.writeFileSync(path.join(MEDIA_DIR, file), data);
  db()
    .prepare("INSERT INTO media (id, name, kind, mime, size, file, meta, created_at) VALUES (?, ?, 'audio', ?, ?, ?, ?, ?)")
    .run(id, name, mime, data.length, file, JSON.stringify({ hasAudio: true, ...meta }), Date.now());
  return rowToMedia(db().prepare("SELECT * FROM media WHERE id = ?").get(id) as unknown as MediaRow);
}

/** Duration of a 16-bit PCM WAV buffer. */
export function wavDuration(buf: Buffer): number {
  try {
    const byteRate = buf.readUInt32LE(28);
    let off = 12;
    while (off < buf.length - 8) {
      const id = buf.toString("ascii", off, off + 4);
      const size = buf.readUInt32LE(off + 4);
      if (id === "data") return size / byteRate;
      off += 8 + size;
    }
  } catch {}
  return 0;
}

export const PIPER_DIR = path.resolve("./bin/piper");
export function piperBinary(): string | null {
  const candidates = [
    process.env.PIPER_PATH,
    path.join(PIPER_DIR, process.platform === "win32" ? "piper.exe" : "piper"),
  ].filter(Boolean) as string[];
  return candidates.find((c) => fs.existsSync(c)) || null;
}
export function piperVoicesDir() {
  return path.resolve(process.env.PIPER_VOICES_DIR || "./bin/voices");
}
export function piperVoices(): { id: string; name: string; lang: string }[] {
  const dir = piperVoicesDir();
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    // a voice needs both <name>.onnx and <name>.onnx.json (the json also marks a finished download)
    .filter((f) => f.endsWith(".onnx") && fs.existsSync(path.join(dir, f + ".json")))
    .map((f) => {
      const id = f.replace(/\.onnx$/, "");
      let lang = id.split("-")[0];
      try {
        const cfg = JSON.parse(fs.readFileSync(path.join(dir, f + ".json"), "utf8"));
        lang = cfg?.language?.code || lang;
      } catch {}
      return { id, name: id.replace(/_/g, " ").replace(/-/g, " · "), lang };
    });
}
