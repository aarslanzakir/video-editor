/// <reference lib="webworker" />
// Runs OpenAI Whisper locally in the browser (ONNX via transformers.js).
// Models are read from ./models (run `npm run models`) or downloaded once from
// Hugging Face and cached by the browser.
import { pipeline, env } from "@huggingface/transformers";

env.allowLocalModels = true;
env.localModelPath = "/models/";
env.allowRemoteModels = true;
// Restore Content-Length for local model files (Next.js strips it; the /models route sends x-file-size).
// Without it transformers.js re-allocates the whole buffer per chunk and runs out of memory.
const baseFetch = env.fetch;
env.fetch = (async (input: any, init?: any) => {
  const res: Response = await baseFetch(input, init);
  const size = res.headers.get("x-file-size");
  if (!size || res.headers.get("content-length")) return res;
  const headers = new Headers(res.headers);
  headers.set("content-length", size);
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
}) as typeof env.fetch;
if (env.backends?.onnx?.wasm) {
  env.backends.onnx.wasm.wasmPaths = "/ort/"; // served locally, see src/app/ort/[file]/route.ts
  const cores = (self as any).navigator?.hardwareConcurrency || 2;
  // Too many threads can exhaust memory on small machines; leave a couple of cores for the UI.
  env.backends.onnx.wasm.numThreads = (self as any).crossOriginIsolated ? Math.max(1, Math.min(8, cores - 2)) : 1;
}

type Req = { id: number; audio: Float32Array; model: string; language: string | null; task: "transcribe" | "translate"; gpu?: boolean };

const post = (m: unknown) => (self as any).postMessage(m);
const SR = 16000;

let asr: any = null;
let loaded = "";
let device: "webgpu" | "wasm" = "wasm";
let wantGPU = false;

async function create(model: string, dev: "webgpu" | "wasm") {
  const files = new Map<string, number>();
  let preparing = false;
  const progress = (p: any) => {
    if (p.status !== "progress" || preparing) return;
    files.set(p.file, p.progress ?? 0);
    const avg = [...files.values()].reduce((a, b) => a + b, 0) / files.size;
    if (avg >= 99.9) {
      preparing = true;
      post({ type: "status", msg: `Preparing model on ${dev === "webgpu" ? "GPU" : "CPU"} (≈30–60 s, once per session)…`, stage: "prepare" });
    } else post({ type: "status", msg: `Loading model files… ${avg.toFixed(0)}%`, progress: avg / 100, stage: "load" });
  };
  post({ type: "status", msg: `Loading Whisper (${dev === "webgpu" ? "GPU" : "CPU"})…`, stage: "load" });
  return pipeline(
    "automatic-speech-recognition",
    model,
    dev === "webgpu"
      ? { device: "webgpu", dtype: { encoder_model: "fp32", decoder_model_merged: "q4" } as any, progress_callback: progress }
      : { device: "wasm", dtype: "q8" as any, progress_callback: progress },
  );
}

async function load(model: string, gpu: boolean) {
  if (asr && loaded === model && wantGPU === gpu) return asr;
  wantGPU = gpu;
  asr = null;
  // WebGPU is opt-in: on many integrated GPUs the fp32 encoder is slower than multi-threaded CPU
  // and compiling the shaders freezes the first run for close to a minute.
  if (gpu && (self as any).navigator?.gpu) {
    try {
      const adapter = await (self as any).navigator.gpu.requestAdapter();
      if (adapter) {
        asr = await create(model, "webgpu");
        device = "webgpu";
      }
    } catch {
      asr = null;
    }
  }
  if (!asr) {
    asr = await create(model, "wasm");
    device = "wasm";
  }
  loaded = model;
  return asr;
}

/** Split audio into ≤28 s pieces, cutting at the quietest moment so words aren't split. */
function segments(audio: Float32Array): [number, number][] {
  const out: [number, number][] = [];
  const max = 28 * SR,
    min = 18 * SR,
    win = Math.floor(0.1 * SR);
  let s = 0;
  while (audio.length - s > max) {
    let best = s + max,
      bestE = Infinity;
    for (let i = s + min; i + win <= s + max; i += win / 2) {
      let e = 0;
      for (let j = i; j < i + win; j++) e += audio[j] * audio[j];
      if (e < bestE) {
        bestE = e;
        best = i + win / 2;
      }
    }
    out.push([s, best]);
    s = best;
  }
  out.push([s, audio.length]);
  return out;
}

self.onmessage = async (e: MessageEvent<Req>) => {
  const { id, audio, model, language, task, gpu = false } = e.data;
  try {
    let p = await load(model, gpu);
    const opts: Record<string, unknown> = { return_timestamps: "word", task };
    if (language) opts.language = language;
    const segs = segments(audio);
    const chunks: { text: string; start: number; end: number }[] = [];
    const texts: string[] = [];
    for (let k = 0; k < segs.length; k++) {
      const [a, b] = segs[k];
      const where = device === "webgpu" ? "GPU" : "CPU";
      post({
        type: "status",
        stage: "transcribe",
        msg: `Transcribing on ${where}… part ${k + 1} of ${segs.length}`,
        progress: k / segs.length,
      });
      const piece = audio.subarray(a, b);
      let out: any;
      try {
        out = await p(piece, opts);
      } catch (err) {
        if (device !== "webgpu") throw err;
        // Some GPUs fail on the cross-attention outputs used for word timing; retry on CPU.
        asr = null;
        loaded = "";
        p = asr = await create(model, "wasm");
        device = "wasm";
        loaded = model;
        out = await p(piece, opts);
      }
      const off = a / SR;
      texts.push(String(out.text || ""));
      for (const c of out.chunks || []) {
        const st = c.timestamp?.[0] ?? 0;
        const en = c.timestamp?.[1] ?? st;
        chunks.push({ text: String(c.text), start: off + st, end: off + en });
      }
      post({ type: "partial", id, done: k + 1, total: segs.length });
    }
    post({ type: "result", id, text: texts.join(" "), chunks });
  } catch (err: any) {
    post({ type: "error", id, error: String(err?.message || err) });
  }
};
