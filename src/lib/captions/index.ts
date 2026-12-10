"use client";
import type { CaptionWord, Clip, MediaItem, Project } from "../types";
import { makeClip } from "../defaults";
import { MediaPool } from "../engine/mediaPool";
import { mixdown } from "../engine/audio";
import { projectDuration } from "../defaults";
import { transliterateWord, loadUserDict, isUrduScript, NUMBER_WORDS } from "./romanUrdu";

export const WHISPER_MODELS = [
  { id: "onnx-community/whisper-base_timestamped", label: "Whisper Base (≈150 MB) – fast" },
  { id: "onnx-community/whisper-small_timestamped", label: "Whisper Small (≈500 MB) – best for Urdu" },
  { id: "onnx-community/whisper-tiny_timestamped", label: "Whisper Tiny (≈80 MB) – fastest, English" },
];

/** Best model for a language, preferring ones already downloaded to ./models. */
/** Hosted without a server disk (Vercel): Whisper runs in the browser, so prefer the lighter models. */
const BROWSER_ONLY = process.env.NEXT_PUBLIC_BROWSER_STORAGE === "1";

export async function pickWhisperModel(lang: CaptionLanguage): Promise<string> {
  if (BROWSER_ONLY) return "onnx-community/whisper-base_timestamped";
  const pref = lang === "english" ? ["base", "small", "tiny"] : ["small", "base", "tiny"];
  const ids = pref.map((p) => `onnx-community/whisper-${p}_timestamped`);
  try {
    const local: string[] = (await (await fetch("/api/tts/status")).json()).whisper?.local || [];
    const hit = ids.find((id) => local.includes(id));
    if (hit) return hit;
  } catch {}
  return ids[0];
}

export type CaptionLanguage = "roman-urdu" | "urdu" | "english" | "auto";

export interface TimedWord {
  text: string;
  orig?: string;
  start: number;
  end: number;
}

let worker: Worker | null = null;

const GPU_KEY = "whisper-use-gpu";
/** Whether captions run on WebGPU (opt-in; CPU is faster on most laptops with integrated graphics). */
export const whisperUsesGPU = () => typeof localStorage !== "undefined" && localStorage.getItem(GPU_KEY) === "1";
export const setWhisperGPU = (on: boolean) => localStorage.setItem(GPU_KEY, on ? "1" : "0");
export const webgpuAvailable = () => typeof navigator !== "undefined" && "gpu" in navigator;
let reqId = 0;

function getWorker() {
  if (!worker) worker = new Worker(new URL("./whisper.worker.ts", import.meta.url), { type: "module" });
  return worker;
}

type WhisperMsg =
  | { type: "status"; msg: string; stage?: string; progress?: number }
  | { type: "partial"; done: number; total: number }
  | { type: "result"; chunks: TimedWord[] }
  | { type: "error"; error: string };

/** Turns Whisper status messages into a ticking "message · 42s" label with a progress estimate. */
function progressTracker(onStatus: (msg: string, progress?: number) => void) {
  const t0 = Date.now();
  let msg = "Starting Whisper…";
  let prog: number | undefined;
  let stage = "";
  let partStart = Date.now();
  let partLen = 0; // seconds the previous part took, used to estimate progress inside a part
  let parts = 1;
  let done = 0;
  const emit = () => {
    const secs = Math.round((Date.now() - t0) / 1000);
    let p = prog;
    if (stage === "transcribe") {
      const guess = partLen > 0 ? partLen : 30;
      const inside = Math.min(0.95, (Date.now() - partStart) / 1000 / guess);
      p = (done + inside) / parts;
    }
    onStatus(`${msg} · ${secs}s`, p);
  };
  const timer = setInterval(emit, 1000);
  return {
    handle(m: WhisperMsg) {
      if (m.type === "status") {
        if (m.stage === "transcribe" && stage !== "transcribe") partStart = Date.now();
        msg = m.msg;
        stage = m.stage || "";
        prog = m.progress;
        emit();
      } else if (m.type === "partial") {
        partLen = (Date.now() - partStart) / 1000;
        partStart = Date.now();
        done = m.done;
        parts = m.total;
      }
    },
    stop: () => clearInterval(timer),
  };
}

class ServerUnavailable extends Error {}
class WhisperOOM extends Error {}

/** Whisper on the local Node server (native, 64-bit): fast and independent of browser memory. */
async function transcribeOnServer(audio: Float32Array, model: string, whisperLang: string | null, onStatus: (msg: string, progress?: number) => void): Promise<TimedWord[]> {
  const q = new URLSearchParams({ model });
  if (whisperLang) q.set("language", whisperLang);
  let res: Response;
  try {
    res = await fetch(`/api/transcribe?${q}`, { method: "POST", headers: { "content-type": "application/octet-stream" }, body: audio.slice().buffer });
  } catch (e) {
    throw new ServerUnavailable(String(e));
  }
  if (!res.ok || !res.body) throw new ServerUnavailable(`HTTP ${res.status}`);
  const tracker = progressTracker(onStatus);
  try {
    const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
    let buf = "";
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += value;
      let nl: number;
      while ((nl = buf.indexOf("\n")) >= 0) {
        const line = buf.slice(0, nl).trim();
        buf = buf.slice(nl + 1);
        if (!line) continue;
        const m = JSON.parse(line) as WhisperMsg;
        if (m.type === "result") return m.chunks;
        if (m.type === "error") throw new Error(m.error);
        tracker.handle(m);
      }
    }
    throw new ServerUnavailable("connection closed before the result");
  } finally {
    tracker.stop();
  }
}

/** Whisper inside the browser (Web Worker, WASM/WebGPU): used when the server can't run it. */
function transcribeInBrowser(audio: Float32Array, model: string, whisperLang: string | null, onStatus: (msg: string, progress?: number) => void): Promise<TimedWord[]> {
  const w = getWorker();
  const id = ++reqId;
  return new Promise((resolve, reject) => {
    const tracker = progressTracker(onStatus);
    const finish = () => {
      tracker.stop();
      w.removeEventListener("message", onMsg);
    };
    const onMsg = (e: MessageEvent) => {
      const m = e.data;
      if (m.type === "status") tracker.handle(m);
      else if (m.id === id && m.type === "partial") tracker.handle(m);
      else if (m.id === id && m.type === "result") {
        finish();
        resolve(m.chunks);
      } else if (m.id === id && m.type === "error") {
        finish();
        if (/alloc|memory|OOM/i.test(m.error)) {
          // free the worker memory so the next attempt starts clean
          w.terminate();
          worker = null;
          reject(
            new WhisperOOM(
              BROWSER_ONLY
                ? "Your browser ran out of memory for captions (common in 32-bit Chrome). Try 64-bit Chrome/Edge or a phone, or use the self-hosted version which makes captions on the computer."
                : "Your browser ran out of memory for Whisper (common in 32-bit Chrome). Make sure the Reels Studio server is running so captions are made there, or use 64-bit Chrome/Edge.",
            ),
          );
        } else reject(new Error(m.error));
      }
    };
    w.addEventListener("message", onMsg);
    w.onerror = (ev) => {
      finish();
      worker = null;
      reject(new Error(ev.message || "Whisper worker crashed (out of memory?) – try a shorter clip."));
    };
    w.postMessage({ id, audio, model, language: whisperLang, task: "transcribe", gpu: whisperUsesGPU() }, [audio.buffer]);
  });
}

/** Speech → timed words. Runs on the local server; falls back to the browser if the server can't. */
export async function transcribe(
  audio: Float32Array,
  model: string,
  language: CaptionLanguage,
  onStatus: (msg: string, progress?: number) => void,
): Promise<TimedWord[]> {
  const whisperLang = language === "english" ? "english" : language === "auto" ? null : "urdu";
  if (!whisperUsesGPU() && !BROWSER_ONLY) {
    try {
      return await transcribeOnServer(audio, model, whisperLang, onStatus);
    } catch (e) {
      if (!(e instanceof ServerUnavailable)) throw e;
      console.warn("Server Whisper unavailable, using the browser:", e.message);
    }
  }
  try {
    return await transcribeInBrowser(audio, model, whisperLang, onStatus);
  } catch (e) {
    // low-memory browsers (32-bit Chrome): retry once with the smallest model
    const tiny = "onnx-community/whisper-tiny_timestamped";
    if (!(e instanceof WhisperOOM) || model === tiny) throw e;
    onStatus("Not enough memory – retrying with the small Tiny model…");
    return transcribeInBrowser(audio, tiny, whisperLang, onStatus);
  }
}

/** Resample any AudioBuffer to 16 kHz mono (Whisper input format). */
export async function to16kMono(buf: AudioBuffer): Promise<Float32Array> {
  const len = Math.ceil(buf.duration * 16000);
  const ctx = new OfflineAudioContext(1, Math.max(1, len), 16000);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.connect(ctx.destination);
  src.start();
  const out = await ctx.startRendering();
  return out.getChannelData(0).slice();
}

/** Audio of the whole timeline (so word times are already timeline times). */
export async function timelineAudio(p: Project, media: MediaItem[]): Promise<Float32Array | null> {
  const pool = new MediaPool();
  const noDuck = { ...p, duckMusic: false, masterVolume: 1 };
  const buf = await mixdown(noDuck, new Map(media.map((m) => [m.id, m])), pool, projectDuration(p));
  if (!buf) return null;
  return to16kMono(buf);
}

/** Audio of a single clip, with the timeline offset to add to word times. */
export async function clipAudio(c: Clip): Promise<{ audio: Float32Array; offset: number } | null> {
  const ab = await fetch(`/api/media/${c.mediaId}`).then((r) => r.arrayBuffer());
  const ctx = new OfflineAudioContext(1, 1, 16000);
  let buf: AudioBuffer;
  try {
    buf = await ctx.decodeAudioData(ab);
  } catch {
    return null;
  }
  const full = await to16kMono(buf);
  const a = Math.floor(c.in * 16000);
  const b = Math.min(full.length, Math.floor((c.in + c.duration * c.speed) * 16000));
  return { audio: full.slice(a, b), offset: c.start };
}

/** Clean whisper output: merge sub-word pieces, drop junk, optionally transliterate. */
export function normalizeWords(chunks: TimedWord[], lang: CaptionLanguage, offset = 0, speed = 1): TimedWord[] {
  const out: TimedWord[] = [];
  for (const c of chunks) {
    const raw = c.text;
    const text = raw.trim();
    if (!text || /^\[.*\]$|^\(.*\)$/.test(text)) continue; // [Music], (applause)
    const st = offset + c.start / speed,
      en = offset + Math.max(c.end, c.start + 0.05) / speed;
    // tokens without a leading space continue the previous word
    if (out.length && !/^\s/.test(raw) && !/^[؀-ۿ]/.test(text)) {
      out[out.length - 1].text += text;
      out[out.length - 1].end = en;
    } else out.push({ text, start: st, end: en });
  }
  // punctuation-only tokens ("،", "۔", "?") belong to the word before them
  for (let i = out.length - 1; i > 0; i--)
    if (/^[s،۔؟!?.,؛:"'()-]+$/.test(out[i].text)) {
      out[i - 1].text += out[i].text.trim();
      out[i - 1].end = Math.max(out[i - 1].end, out[i].end);
      out.splice(i, 1);
    }
  if (out.length && /^[s،۔؟!?.,؛:"'()-]+$/.test(out[0].text)) out.shift();
  if (lang === "roman-urdu") {
    // phone numbers read digit by digit ("sifar teen sifar saat…") → 0 3 0 7…
    const isNum = (t: string) => /^[0-9۰-۹]+[۔،]?$/.test(t) || t.replace(/[۔،]/g, "") in NUMBER_WORDS;
    for (let i = 0; i < out.length; ) {
      let j = i;
      while (j < out.length && isNum(out[j].text)) j++;
      const run = j - i;
      if (run >= 3 || (run >= 1 && out.slice(i, j).some((w) => /[0-9۰-۹]/.test(w.text)))) {
        for (let k = i; k < j; k++) {
          const bare = out[k].text.replace(/[۔،]/g, "");
          const digits = NUMBER_WORDS[bare] ?? bare.replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)));
          out[k].orig = out[k].text;
          out[k].text = digits + (out[k].text.endsWith("۔") ? "." : out[k].text.endsWith("،") ? "," : "");
        }
      }
      i = Math.max(j, i + 1);
    }
    const userDict = loadUserDict();
    for (const w of out)
      if (isUrduScript(w.text)) {
        w.orig = w.text;
        w.text = transliterateWord(w.text, userDict);
      }
    // town names like فاروق آباد often come out as two words: glue "abad" to the name (Farooqabad)
    for (let i = out.length - 1; i > 0; i--)
      if (/^آ?باد[۔،؟]?$/.test(out[i].orig || "") && /[a-z]$/i.test(out[i - 1].text) && out[i].start - out[i - 1].end < 0.4) {
        const prev = out[i - 1];
        prev.text = prev.text.charAt(0).toUpperCase() + prev.text.slice(1) + out[i].text.replace(/^a?a?bad/i, "abad");
        prev.orig = (prev.orig || "") + " " + out[i].orig;
        prev.end = out[i].end;
        out.splice(i, 1);
      }
    // Sentence case: capitalise the first word and the word after . ? !
    for (let i = 0; i < out.length; i++)
      if (i === 0 || /[.?!]$/.test(out[i - 1].text)) out[i].text = out[i].text.replace(/^[a-z]/, (c) => c.toUpperCase());
  }
  // ensure monotonic, non-overlapping
  for (let i = 1; i < out.length; i++) if (out[i].start < out[i - 1].end) out[i - 1].end = Math.max(out[i - 1].start + 0.05, out[i].start);
  return out;
}

/** Group words into caption phrases (clips). */
export function wordsToCaptionClips(words: TimedWord[], trackId: string, maxWords = 4, maxGap = 0.7): Clip[] {
  const clips: Clip[] = [];
  let group: TimedWord[] = [];
  const flush = () => {
    if (!group.length) return;
    const start = group[0].start;
    const end = Math.max(group[group.length - 1].end, start + 0.4);
    const rel: CaptionWord[] = group.map((w) => ({ text: w.text, orig: w.orig, start: w.start - start, end: w.end - start }));
    clips.push(
      makeClip("caption", trackId, {
        start,
        duration: end - start,
        name: group.map((w) => w.text).join(" "),
        text: group.map((w) => w.text).join(" "),
        words: rel,
      }),
    );
    group = [];
  };
  for (const w of words) {
    const prev = group[group.length - 1];
    const sentenceEnd = prev && /[.!?۔؟]$/.test(prev.text);
    if (group.length >= maxWords || (prev && w.start - prev.end > maxGap) || sentenceEnd) flush();
    group.push(w);
  }
  flush();
  // no overlaps between consecutive caption clips
  for (let i = 0; i < clips.length - 1; i++) {
    const a = clips[i],
      b = clips[i + 1];
    if (a.start + a.duration > b.start) a.duration = Math.max(0.2, b.start - a.start);
  }
  return clips;
}

/** Spread words evenly across a caption clip (after manual text edits). */
export function redistributeWords(text: string, duration: number): CaptionWord[] {
  const parts = text.split(/\s+/).filter(Boolean);
  const totalChars = parts.reduce((a, p) => a + p.length + 1, 0) || 1;
  let t = 0;
  return parts.map((p) => {
    const d = (duration * (p.length + 1)) / totalChars;
    const w = { text: p, start: t, end: t + d };
    t += d;
    return w;
  });
}

/** Build captions from a known script + audio length (no ASR needed). */
/**
 * When the exact script is known (AI voice), keep Whisper's timing but show the script's words:
 * each script word is placed at the same relative position (by characters) in Whisper's word timeline.
 * Fixes mis-heard words, names and phone numbers in captions of synthetic voices.
 */
export function alignScriptToWords(script: string, heard: TimedWord[]): TimedWord[] {
  const tokens = script.replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
  if (!tokens.length || !heard.length) return heard;
  const hl = heard.map((w) => Math.max(1, w.text.length));
  const hTotal = hl.reduce((a, b) => a + b, 0);
  const timeAt = (x: number) => {
    let acc = 0;
    for (let k = 0; k < heard.length; k++) {
      const f = hl[k] / hTotal;
      if (x <= acc + f || k === heard.length - 1) {
        const r = Math.min(1, Math.max(0, (x - acc) / f));
        return heard[k].start + r * (heard[k].end - heard[k].start);
      }
      acc += f;
    }
    return heard[heard.length - 1].end;
  };
  const sl = tokens.map((t) => Math.max(1, t.length));
  const sTotal = sl.reduce((a, b) => a + b, 0);
  let acc = 0;
  return tokens.map((text, i) => {
    const start = timeAt(acc / sTotal);
    acc += sl[i];
    return { text, start, end: Math.max(start + 0.05, timeAt(acc / sTotal)) };
  });
}

export function scriptToWords(script: string, start: number, duration: number): TimedWord[] {
  return redistributeWords(script.replace(/\s+/g, " ").trim(), duration).map((w) => ({ ...w, start: w.start + start, end: w.end + start }));
}

const srtTime = (s: number) => {
  const ms = Math.max(0, Math.round(s * 1000));
  const h = Math.floor(ms / 3600000),
    m = Math.floor((ms % 3600000) / 60000),
    sec = Math.floor((ms % 60000) / 1000),
    r = ms % 1000;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")},${String(r).padStart(3, "0")}`;
};

export function toSRT(p: Project): string {
  const caps = p.clips.filter((c) => c.type === "caption").sort((a, b) => a.start - b.start);
  return caps.map((c, i) => `${i + 1}\n${srtTime(c.start)} --> ${srtTime(c.start + c.duration)}\n${c.text}\n`).join("\n");
}
