import "server-only";
import path from "node:path";

// Whisper speech-to-text on the local Node server (native ONNX Runtime, 64-bit, all CPU cores).
// Much faster and far more memory-robust than running it inside the browser tab
// (32-bit browsers can't allocate the model). Free and offline: models come from ./models.

const SR = 16000;
const IDLE_UNLOAD_MS = 5 * 60_000; // free ~1 GB of RAM when captions haven't been used for a while

type Status = { type: "status"; msg: string; stage: string; progress?: number };
export type WhisperChunk = { text: string; start: number; end: number };

type State = { asr: any; model: string; loading: Promise<any> | null; idle: NodeJS.Timeout | null; queue: Promise<unknown> };
const g = globalThis as any;
const st: State = (g.__whisper ??= { asr: null, model: "", loading: null, idle: null, queue: Promise.resolve() });

async function getPipeline(model: string, onStatus: (s: Status) => void) {
  if (st.asr && st.model === model) return st.asr;
  if (st.asr) {
    await st.asr.dispose?.().catch(() => {});
    st.asr = null;
  }
  const { pipeline, env } = await import("@huggingface/transformers");
  env.localModelPath = path.resolve(process.env.MODELS_DIR || "./models") + path.sep;
  env.allowLocalModels = true;
  env.allowRemoteModels = true; // falls back to a one-time download from Hugging Face if not in ./models
  onStatus({ type: "status", msg: "Loading Whisper model…", stage: "load" });
  const files = new Map<string, number>();
  st.asr = await pipeline("automatic-speech-recognition", model, {
    device: "cpu",
    dtype: "q8" as any,
    progress_callback: (p: any) => {
      if (p.status !== "progress") return;
      files.set(p.file, p.progress ?? 0);
      const avg = [...files.values()].reduce((a, b) => a + b, 0) / files.size;
      onStatus({ type: "status", msg: `Loading Whisper model… ${avg.toFixed(0)}%`, stage: "load", progress: avg / 100 });
    },
  });
  st.model = model;
  return st.asr;
}

/** Split audio into ≤28 s pieces at the quietest point so words aren't cut in half. */
export function segments(audio: Float32Array): [number, number][] {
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

export function transcribeOnServer(
  audio: Float32Array,
  model: string,
  language: string | null,
  onStatus: (s: Status | { type: "partial"; done: number; total: number }) => void,
): Promise<WhisperChunk[]> {
  // one job at a time: two Whisper runs in parallel would just double the memory
  const job = st.queue.then(async () => {
    if (st.idle) clearTimeout(st.idle);
    try {
      const asr = await getPipeline(model, onStatus);
      const opts: Record<string, unknown> = { return_timestamps: "word", task: "transcribe" };
      if (language) opts.language = language;
      const segs = segments(audio);
      const chunks: WhisperChunk[] = [];
      for (let k = 0; k < segs.length; k++) {
        const [a, b] = segs[k];
        onStatus({ type: "status", stage: "transcribe", msg: `Transcribing… part ${k + 1} of ${segs.length}`, progress: k / segs.length });
        const out = await asr(audio.slice(a, b), opts);
        const off = a / SR;
        for (const c of out.chunks || []) {
          const s0 = c.timestamp?.[0] ?? 0;
          chunks.push({ text: String(c.text), start: off + s0, end: off + (c.timestamp?.[1] ?? s0) });
        }
        onStatus({ type: "partial", done: k + 1, total: segs.length });
      }
      return chunks;
    } finally {
      st.idle = setTimeout(() => {
        st.asr?.dispose?.().catch(() => {});
        st.asr = null;
        st.model = "";
      }, IDLE_UNLOAD_MS);
    }
  });
  st.queue = job.catch(() => {});
  return job;
}
