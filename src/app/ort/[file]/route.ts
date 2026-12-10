import fs from "node:fs";
import path from "node:path";

export const runtime = "nodejs";

// Serves the ONNX Runtime WebAssembly files from node_modules so Whisper
// doesn't fetch them from a CDN (keeps captions working offline).
const DIR = path.resolve("node_modules/onnxruntime-web/dist");

export async function GET(_: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  if (!/^ort-wasm[\w.-]*\.(wasm|mjs)$/.test(file)) return new Response("Not found", { status: 404 });
  const full = path.join(DIR, file);
  if (!fs.existsSync(full)) return new Response("Not found", { status: 404 });
  return new Response(fs.readFileSync(full), {
    headers: {
      "content-type": file.endsWith(".wasm") ? "application/wasm" : "text/javascript",
      "cache-control": "public, max-age=31536000, immutable",
    },
  });
}
