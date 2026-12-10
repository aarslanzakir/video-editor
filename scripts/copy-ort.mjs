// Copies the ONNX Runtime WebAssembly files (used by in-browser Whisper) into public/ort,
// so they are served as static files – locally and on hosts like Vercel. Runs before dev/build.
import fs from "node:fs";
import path from "node:path";

const src = path.resolve("node_modules/onnxruntime-web/dist");
const dest = path.resolve("public/ort");
fs.mkdirSync(dest, { recursive: true });
let n = 0;
for (const f of fs.readdirSync(src)) {
  if (!/^ort-wasm[\w.-]*\.(wasm|mjs)$/.test(f)) continue;
  const to = path.join(dest, f);
  const from = path.join(src, f);
  if (!fs.existsSync(to) || fs.statSync(to).size !== fs.statSync(from).size) fs.copyFileSync(from, to);
  n++;
}
console.log(`ONNX Runtime: ${n} files in public/ort`);
