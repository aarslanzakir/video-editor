import type { Clip, MediaItem, Project } from "../types";
import { MediaPool } from "./mediaPool";

export const EXPORT_SAMPLE_RATE = 48000;

/** Clips that contribute sound. */
export function audibleClips(p: Project, media: Map<string, MediaItem>): Clip[] {
  return p.clips.filter((c) => {
    if (!c.mediaId || c.muted) return false;
    const tr = p.tracks.find((t) => t.id === c.trackId);
    if (!tr || tr.muted) return false;
    if (c.type === "audio") return true;
    if (c.type === "video") {
      const m = media.get(c.mediaId);
      return m ? m.hasAudio : true;
    }
    return false;
  });
}

function roleOf(p: Project, c: Clip) {
  return p.tracks.find((t) => t.id === c.trackId)?.role || (c.type === "video" ? "original" : "music");
}

/** Intervals where a voiceover is speaking (used for auto-ducking). */
export function voiceIntervals(p: Project): [number, number][] {
  return p.clips
    .filter((c) => c.type === "audio" && !c.muted && roleOf(p, c) === "voiceover" && !p.tracks.find((t) => t.id === c.trackId)?.muted)
    .map((c) => [c.start, c.start + c.duration] as [number, number])
    .sort((a, b) => a[0] - b[0]);
}

const DUCK_RAMP = 0.35;
function voiceAmount(iv: [number, number][], t: number) {
  let best = 0;
  for (const [s, e] of iv) {
    if (t >= s && t <= e) return 1;
    const d = t < s ? s - t : t - e;
    if (d < DUCK_RAMP) best = Math.max(best, 1 - d / DUCK_RAMP);
  }
  return best;
}

/** Linear gain for clip at timeline time t (includes fades, volume, ducking, master). */
export function clipGain(p: Project, c: Clip, t: number, iv?: [number, number][]): number {
  const lt = t - c.start;
  let g = c.volume * p.masterVolume;
  if (c.fadeIn > 0 && lt < c.fadeIn) g *= Math.max(0, lt / c.fadeIn);
  if (c.fadeOut > 0 && lt > c.duration - c.fadeOut) g *= Math.max(0, (c.duration - lt) / c.fadeOut);
  if (p.duckMusic) {
    const role = roleOf(p, c);
    if (role === "music" || role === "original") {
      const amt = voiceAmount(iv || voiceIntervals(p), t);
      // original video sound is ducked less aggressively than music
      const level = role === "music" ? p.duckLevel : Math.min(1, p.duckLevel * 2);
      g *= 1 - amt * (1 - level);
    }
  }
  return Math.max(0, g);
}

/** Mix every audible clip into a stereo AudioBuffer (offline, faster than realtime). */
export async function mixdown(
  p: Project,
  media: Map<string, MediaItem>,
  pool: MediaPool,
  duration: number,
  onProgress?: (msg: string) => void,
): Promise<AudioBuffer | null> {
  const clips = audibleClips(p, media);
  if (!clips.length) return null;
  const sr = EXPORT_SAMPLE_RATE;
  const ctx = new OfflineAudioContext(2, Math.max(1, Math.ceil(duration * sr)), sr);
  const iv = voiceIntervals(p);
  let any = false;
  for (let i = 0; i < clips.length; i++) {
    const c = clips[i];
    onProgress?.(`Decoding audio ${i + 1}/${clips.length}`);
    const buf = await pool.audioBuffer(c.mediaId!, ctx);
    if (!buf) continue;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = c.speed;
    const gain = ctx.createGain();
    const steps = Math.max(2, Math.ceil(c.duration * 60));
    const curve = new Float32Array(steps);
    for (let k = 0; k < steps; k++) curve[k] = clipGain(p, c, c.start + (k / (steps - 1)) * c.duration, iv);
    gain.gain.setValueAtTime(curve[0], c.start);
    gain.gain.setValueCurveAtTime(curve, c.start, Math.max(0.01, c.duration));
    src.connect(gain).connect(ctx.destination);
    const start = Math.max(0, c.start);
    if (start >= duration) continue;
    src.start(start, Math.max(0, c.in), Math.max(0.01, Math.min(c.duration, duration - start) * c.speed));
    any = true;
  }
  if (!any) return null;
  onProgress?.("Mixing audio");
  return ctx.startRendering();
}

/** Encode an AudioBuffer to WAV (used for voiceover uploads and SRT-less exports). */
export function audioBufferToWav(buf: AudioBuffer): Blob {
  const ch = buf.numberOfChannels,
    len = buf.length,
    sr = buf.sampleRate;
  const data = new DataView(new ArrayBuffer(44 + len * ch * 2));
  const w = (o: number, s: string) => [...s].forEach((c, i) => data.setUint8(o + i, c.charCodeAt(0)));
  w(0, "RIFF");
  data.setUint32(4, 36 + len * ch * 2, true);
  w(8, "WAVE");
  w(12, "fmt ");
  data.setUint32(16, 16, true);
  data.setUint16(20, 1, true);
  data.setUint16(22, ch, true);
  data.setUint32(24, sr, true);
  data.setUint32(28, sr * ch * 2, true);
  data.setUint16(32, ch * 2, true);
  data.setUint16(34, 16, true);
  w(36, "data");
  data.setUint32(40, len * ch * 2, true);
  const chans = Array.from({ length: ch }, (_, i) => buf.getChannelData(i));
  let o = 44;
  for (let i = 0; i < len; i++)
    for (let c = 0; c < ch; c++) {
      const s = Math.max(-1, Math.min(1, chans[c][i]));
      data.setInt16(o, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      o += 2;
    }
  return new Blob([data.buffer], { type: "audio/wav" });
}

// ---------------------------------------------------------------------------
// Realtime preview playback sync
// ---------------------------------------------------------------------------

export class PlaybackSync {
  ctx: AudioContext | null = null;
  private audioEls = new Map<string, HTMLAudioElement>();
  private gains = new WeakMap<HTMLMediaElement, GainNode>();

  constructor(private pool: MediaPool) {}

  private route(el: HTMLMediaElement): GainNode | null {
    if (!this.ctx) return null;
    let g = this.gains.get(el);
    if (!g) {
      try {
        const src = this.ctx.createMediaElementSource(el);
        g = this.ctx.createGain();
        src.connect(g).connect(this.ctx.destination);
        this.gains.set(el, g);
      } catch {
        return null;
      }
    }
    return g;
  }

  unlock() {
    if (!this.ctx) this.ctx = new AudioContext();
    if (this.ctx.state === "suspended") void this.ctx.resume();
  }

  private audioEl(c: Clip): HTMLAudioElement {
    let a = this.audioEls.get(c.id);
    if (!a || a.dataset.media !== c.mediaId) {
      a?.pause();
      a = new Audio(`/api/media/${c.mediaId}`);
      a.dataset.media = c.mediaId!;
      a.preload = "auto";
      a.crossOrigin = "anonymous";
      this.audioEls.set(c.id, a);
    }
    return a;
  }

  /**
   * Bring all <video>/<audio> elements in line with time t.
   * When paused we seek video elements so the preview shows the exact frame.
   */
  sync(p: Project, t: number, playing: boolean, media: Map<string, MediaItem>) {
    const iv = voiceIntervals(p);
    const live = new Set<string>();
    for (const c of p.clips) {
      if (!c.mediaId || (c.type !== "video" && c.type !== "audio")) continue;
      const track = p.tracks.find((x) => x.id === c.trackId);
      if (!track) continue;
      live.add(c.id);
      const el: HTMLMediaElement = c.type === "video" ? this.pool.video(c.id, c.mediaId) : this.audioEl(c);
      const active = t >= c.start && t < c.start + c.duration;
      // transition partner may need to keep showing past its end; keep it within 1s window
      const near = t >= c.start - 1 && t < c.start + c.duration + 1;
      const desired = c.in + (t - c.start) * c.speed;
      const audible = !c.muted && !track.muted && (c.type === "audio" || media.get(c.mediaId)?.hasAudio !== false);
      if (playing && active) {
        const g = this.route(el);
        const vol = audible ? clipGain(p, c, t, iv) : 0;
        if (g) {
          g.gain.value = vol;
          el.muted = false;
        } else {
          el.muted = vol === 0;
          el.volume = Math.min(1, vol);
        }
        if (Math.abs(el.playbackRate - c.speed) > 0.001) el.playbackRate = c.speed;
        if (el.paused) {
          el.currentTime = Math.max(0, desired);
          void el.play().catch(() => {});
        } else if (Math.abs(el.currentTime - desired) > 0.25) {
          el.currentTime = Math.max(0, desired);
        }
      } else {
        if (!el.paused) el.pause();
        if (c.type === "video" && near) {
          const target = Math.max(0, Math.min(desired, c.in + c.duration * c.speed - 0.04));
          if (Math.abs(el.currentTime - target) > 0.02 && !(el as HTMLVideoElement).seeking) el.currentTime = target;
        }
      }
    }
    for (const [id, a] of this.audioEls) {
      if (!live.has(id)) {
        a.pause();
        this.audioEls.delete(id);
      }
    }
  }

  pauseAll() {
    for (const a of this.audioEls.values()) a.pause();
    for (const v of this.pool.videos.values()) v.pause();
  }

  dispose() {
    this.pauseAll();
    this.audioEls.clear();
    void this.ctx?.close();
  }
}
