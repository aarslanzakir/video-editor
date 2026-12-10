"use client";
// High-level editing actions shared by the UI panels and the AI assistant.
import type { CaptionMode, Clip, EffectType, MediaItem, Project, ThreeType, TransitionType } from "./types";
import { useEditor, ensureTrack, addClipAuto, isFree } from "./store";
import { defaultTextAnim, defaultTextStyle, makeClip, makeTrack, projectDuration, uid, ASPECTS } from "./defaults";
import { applyTemplate, templateById } from "./templates";
import {
  type CaptionLanguage,
  clipAudio,
  normalizeWords,
  timelineAudio,
  transcribe,
  wordsToCaptionClips,
  scriptToWords,
  type TimedWord,
  pickWhisperModel,
  alignScriptToWords,
} from "./captions";
import { isMostlyLatin } from "./captions/romanUrdu";

const st = () => useEditor.getState();

export async function uploadFile(file: File, onProgress?: (p: number) => void): Promise<MediaItem> {
  const item: MediaItem = await new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/media");
    xhr.setRequestHeader("x-file-name", encodeURIComponent(file.name));
    if (file.type) xhr.setRequestHeader("content-type", file.type);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress?.(e.loaded / e.total);
    xhr.onload = () => {
      try {
        const j = JSON.parse(xhr.responseText);
        if (xhr.status >= 300) reject(new Error(j.error || "Upload failed"));
        else resolve(j);
      } catch {
        reject(new Error("Upload failed"));
      }
    };
    xhr.onerror = () => reject(new Error("Network error during upload"));
    xhr.send(file);
  });
  return probeAndSave(item);
}

/** Read duration/dimensions/thumbnail in the browser and store them server-side. */
export async function probeAndSave(item: MediaItem): Promise<MediaItem> {
  const url = `/api/media/${item.id}`;
  const meta: Partial<MediaItem> = {};
  const thumb = (src: CanvasImageSource, w: number, h: number) => {
    const c = document.createElement("canvas");
    const s = 160 / Math.max(w, h);
    c.width = Math.max(1, Math.round(w * s));
    c.height = Math.max(1, Math.round(h * s));
    c.getContext("2d")!.drawImage(src, 0, 0, c.width, c.height);
    return c.toDataURL("image/jpeg", 0.7);
  };
  try {
    if (item.kind === "image") {
      const img = new Image();
      img.src = url;
      await img.decode();
      meta.width = img.naturalWidth;
      meta.height = img.naturalHeight;
      meta.thumbnail = thumb(img, img.naturalWidth, img.naturalHeight);
      meta.hasAudio = false;
    } else if (item.kind === "video") {
      const v = document.createElement("video");
      v.preload = "auto";
      v.muted = true;
      v.src = url;
      await new Promise<void>((res, rej) => {
        v.onloadeddata = () => res();
        v.onerror = () => rej(new Error("This video format can't be decoded by your browser (try MP4/H.264)."));
      });
      meta.duration = v.duration;
      meta.width = v.videoWidth;
      meta.height = v.videoHeight;
      await new Promise<void>((res) => {
        v.onseeked = () => res();
        v.currentTime = Math.min(1, v.duration / 3);
      });
      meta.thumbnail = thumb(v, v.videoWidth, v.videoHeight);
      // Browsers don't reliably expose "has audio" before playback. Assuming yes is safe:
      // the mixer skips files whose audio track can't be decoded.
      const anyV = v as any;
      meta.hasAudio = typeof anyV.mozHasAudio === "boolean" ? anyV.mozHasAudio : true;
      v.removeAttribute("src");
      v.load();
    } else {
      const a = new Audio(url);
      await new Promise<void>((res, rej) => {
        a.onloadedmetadata = () => res();
        a.onerror = () => rej(new Error("Audio format not supported"));
      });
      meta.duration = a.duration;
      meta.hasAudio = true;
    }
  } catch (e) {
    st().notify(String((e as Error).message), "error");
  }
  const r = await fetch(url, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(meta) });
  const saved: MediaItem = r.ok ? await r.json() : { ...item, ...meta };
  st().upsertMedia(saved);
  return saved;
}

export function setAspect(id: string) {
  const a = ASPECTS.find((x) => x.id === id);
  if (!a) return;
  st().mutate((d) => {
    d.width = a.width;
    d.height = a.height;
  });
}

export function applyTemplateById(id: string, media: MediaItem[], fields: Record<string, string> = {}) {
  const tpl = templateById(id);
  if (!tpl) throw new Error("Unknown template " + id);
  st().mutate((d) => applyTemplate(d, tpl, media, fields));
  st().setTime(0);
  st().notify(`Template “${tpl.name}” created – ${projectDuration(st().project!).toFixed(1)}s`, "ok");
}

export function addText(text: string, opts: Partial<Clip> = {}) {
  const t = st().time;
  const c = makeClip("text", "", {
    name: text.slice(0, 24),
    text,
    start: opts.start ?? t,
    duration: 4,
    textStyle: defaultTextStyle(),
    textAnim: defaultTextAnim(),
    ...opts,
  });
  addClipAuto(c, "text");
  return c.id;
}

export function addThree(three: ThreeType, text = "", opts: Partial<Clip> = {}) {
  const c = makeClip("three", "", {
    name: three,
    three,
    text,
    start: opts.start ?? st().time,
    duration: 4,
    textStyle: defaultTextStyle({ font: "anton", size: 130, color: "#ffffff", gradient: "#f5c76b" }),
    threeColor: "#f5c76b",
    threeColor2: "#4a2a00",
    ...opts,
  });
  addClipAuto(c, "text");
  return c.id;
}

export function addEffect(effect: EffectType, opts: Partial<Clip> = {}) {
  const p = st().project!;
  const c = makeClip("effect", "", {
    name: effect,
    effect,
    start: opts.start ?? 0,
    duration: Math.max(3, projectDuration(p) || 5),
    effectIntensity: 0.6,
    fadeIn: 0.4,
    fadeOut: 0.4,
    ...opts,
  });
  addClipAuto(c, "effect");
  return c.id;
}

export function applyTransitionAll(type: TransitionType, duration = 0.6) {
  st().mutate((d) => {
    for (const tr of d.tracks.filter((t) => t.kind === "video")) {
      const list = d.clips.filter((c) => c.trackId === tr.id).sort((a, b) => a.start - b.start);
      list.forEach((c, i) => {
        if (i === 0) return;
        c.transitionIn = { type, duration: Math.min(duration, c.duration / 2) };
      });
    }
  });
}

export function applyFilterAll(preset: string) {
  st().mutate((d) => {
    for (const c of d.clips) if (c.type === "video" || c.type === "image") c.adjust.preset = preset;
  });
}

/** Place an audio file as background music across the whole project. */
export function addBackgroundMusic(m: MediaItem) {
  const p = st().project!;
  const total = projectDuration(p) || m.duration;
  st().mutate((d) => {
    const tid = ensureTrack(d, "audio", "music", "Music");
    d.clips = d.clips.filter((c) => c.trackId !== tid);
    let t = 0;
    // loop the track if the video is longer than the song
    while (t < total - 0.05) {
      const dur = Math.min(m.duration || total, total - t);
      d.clips.push(makeClip("audio", tid, { mediaId: m.id, name: m.name, start: t, duration: dur, volume: 0.8, fadeIn: t === 0 ? 1 : 0, fadeOut: t + dur >= total - 0.05 ? 2 : 0 }));
      t += dur;
      if (!m.duration) break;
    }
  });
}

/** Insert a voiceover media item on the voiceover track at time `at`. */
export function placeVoiceover(m: MediaItem, at: number): string {
  const id = uid();
  st().mutate((d) => {
    let tid = ensureTrack(d, "audio", "voiceover", "Voiceover");
    const dur = m.duration || 5;
    if (!isFree(d as Project, tid, at, dur)) {
      const nt = makeTrack("audio", "Voiceover 2", "voiceover");
      d.tracks.splice(d.tracks.findIndex((t) => t.id === tid) + 1, 0, nt);
      tid = nt.id;
    }
    d.clips.push({ ...makeClip("audio", tid, { mediaId: m.id, name: m.name, start: at, duration: dur }), id });
  });
  return id;
}

export interface CaptionJob {
  language: CaptionLanguage;
  model: string;
  source: "timeline" | string; // or clip id
  maxWords: number;
  mode?: CaptionMode;
  replace: boolean;
  onStatus: (msg: string, progress?: number) => void;
  /** exact words spoken (AI voice): Whisper only supplies the timing */
  script?: string;
}

export async function generateCaptions(job: CaptionJob): Promise<number> {
  const p = st().project!;
  const media = st().media;
  job.onStatus("Extracting audio…");
  let audio: Float32Array | null = null;
  let offset = 0,
    speed = 1;
  if (job.source === "timeline") audio = await timelineAudio(p, media);
  else {
    const c = p.clips.find((x) => x.id === job.source);
    if (!c) throw new Error("Clip not found");
    const r = await clipAudio(c);
    if (r) {
      audio = r.audio;
      offset = r.offset;
      speed = c.speed;
    }
  }
  if (!audio || audio.length < 1600) throw new Error("No audible speech found. Add a video with sound or a voiceover first.");
  const chunks = await transcribe(audio, job.model, job.language, job.onStatus);
  let words = normalizeWords(chunks, job.language, offset, speed);
  if (job.script && words.length && isMostlyLatin(job.script)) words = alignScriptToWords(job.script, words);
  if (!words.length) throw new Error("Whisper did not detect any speech.");
  insertCaptionWords(words, job.maxWords, job.replace, job.language, job.mode);
  job.onStatus(`Created captions from ${words.length} words`);
  return words.length;
}

export function insertCaptionWords(words: TimedWord[], maxWords: number, replace: boolean, language?: CaptionLanguage, mode?: CaptionMode) {
  st().mutate((d) => {
    const tid = ensureTrack(d, "caption");
    const tr = d.tracks.find((t) => t.id === tid)!;
    if (language === "urdu" && tr.captionStyle) {
      tr.captionStyle.rtl = true;
      tr.captionStyle.text.font = "nastaliq";
      tr.captionStyle.text.uppercase = false;
    } else if (language && tr.captionStyle && tr.captionStyle.text.font === "nastaliq") {
      tr.captionStyle.rtl = false;
      tr.captionStyle.text.font = "montserrat";
    }
    if (mode && tr.captionStyle) tr.captionStyle.mode = mode;
    if (replace) d.clips = d.clips.filter((c) => c.trackId !== tid);
    const span: [number, number] = [words[0].start, words[words.length - 1].end];
    d.clips = d.clips.filter((c) => !(c.trackId === tid && c.start < span[1] && c.start + c.duration > span[0]));
    d.clips.push(...wordsToCaptionClips(words, tid, maxWords));
  });
}

// ---------------------------------------------------------------------------
// Voiceover
// ---------------------------------------------------------------------------
export interface VoiceJob {
  provider: "piper" | "elevenlabs";
  script: string;
  voice: string;
  speed: number;
  at: number;
  /** true = spread the script over the clip; "whisper" = time each word from the audio (exact) */
  captions: boolean | "whisper";
  /** Urdu voice character (see src/lib/voices.ts) – used instead of voice for Piper */
  character?: string;
  captionLanguage?: CaptionLanguage;
  onStatus?: (msg: string, progress?: number) => void;
  modelId?: string;
  stability?: number;
  similarity?: number;
  style?: number;
  languageCode?: string;
}

export async function generateVoiceover(job: VoiceJob): Promise<MediaItem> {
  const url = job.provider === "piper" ? "/api/tts/piper" : "/api/elevenlabs/tts";
  const body =
    job.provider === "piper"
      ? { text: job.script, voice: job.voice, character: job.character, speed: job.speed }
      : {
          text: job.script,
          voiceId: job.voice,
          speed: job.speed,
          modelId: job.modelId,
          stability: job.stability,
          similarity: job.similarity,
          style: job.style,
          languageCode: job.languageCode,
        };
  const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error || "Voice generation failed");
  let m: MediaItem = j.media;
  if (!m.duration) m = await probeAndSave(m);
  else st().upsertMedia(m);
  const clipId = placeVoiceover(m, job.at);
  if (job.captions === "whisper") {
    await generateCaptions({
      language: job.captionLanguage || "roman-urdu",
      model: await pickWhisperModel(job.captionLanguage || "roman-urdu"),
      source: clipId,
      maxWords: 4,
      mode: "karaoke",
      replace: false,
      script: job.script,
      onStatus: job.onStatus || (() => {}),
    });
  } else if (job.captions) {
    const words: TimedWord[] =
      j.words && j.words.length
        ? j.words.map((w: TimedWord) => ({ text: w.text, start: w.start + job.at, end: w.end + job.at }))
        : scriptToWords(job.script, job.at + 0.1, Math.max(0.5, m.duration - 0.2));
    insertCaptionWords(words, 4, false);
  }
  return m;
}
