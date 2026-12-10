// Downloads Whisper models into ./models so automatic captions work fully offline.
// Usage: node scripts/download-models.mjs [base|small|tiny ...]   (default: base small)
import fs from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";

const ALIASES = { tiny: "onnx-community/whisper-tiny_timestamped", base: "onnx-community/whisper-base_timestamped", small: "onnx-community/whisper-small_timestamped" };
const wanted = (process.argv.slice(2).length ? process.argv.slice(2) : ["base", "small"]).map((a) => ALIASES[a] || a);
// files transformers.js loads: CPU (q8 → *_quantized) and WebGPU (fp32 encoder + q4 decoder)
const NEEDED = /^(?:[^/]+\.json|onnx\/(?:encoder_model(?:_quantized)?|decoder_model_merged(?:_quantized|_q4))\.onnx(?:_data)?)$/;
const root = path.resolve(process.env.MODELS_DIR || "./models");

for (const id of wanted) {
  const info = await (await fetch(`https://huggingface.co/api/models/${id}`)).json();
  const files = (info.siblings || []).map((s) => s.rfilename).filter((f) => NEEDED.test(f));
  if (!files.length) throw new Error(`No files found for ${id}`);
  console.log(`\n${id}: ${files.length} files`);
  for (const f of files) {
    const dest = path.join(root, id, f);
    if (fs.existsSync(dest) && fs.statSync(dest).size > 0) {
      console.log("  ✓", f);
      continue;
    }
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    const res = await fetch(`https://huggingface.co/${id}/resolve/main/${f}`);
    if (!res.ok) throw new Error(`${f}: HTTP ${res.status}`);
    const tmp = dest + ".part";
    await pipeline(Readable.fromWeb(res.body), fs.createWriteStream(tmp));
    fs.renameSync(tmp, dest);
    console.log("  ↓", f, (fs.statSync(dest).size / 1048576).toFixed(1) + " MB");
  }
}
console.log(`\nDone. Models stored in ${root}`);
