// Caches decoded media for rendering. Preview and export each get their own pool so
// export seeking never disturbs the preview's playing <video> elements.

/** "stock:<file>" = free stock file not yet in the library (template previews); "data:" = inline image. */
export const mediaUrl = (id: string) =>
  id.startsWith("stock:") ? `/api/stock/file/${encodeURIComponent(id.slice(6))}` : id.startsWith("data:") ? id : `/api/media/${id}`;

export class MediaPool {
  images = new Map<string, HTMLImageElement>();
  videos = new Map<string, HTMLVideoElement>(); // keyed by clip id (one element per clip)
  audioBuffers = new Map<string, Promise<AudioBuffer | null>>();
  onUpdate?: () => void;

  image(mediaId: string): HTMLImageElement | null {
    let img = this.images.get(mediaId);
    if (!img) {
      img = new Image();
      img.decoding = "async";
      img.src = mediaUrl(mediaId);
      img.onload = () => this.onUpdate?.();
      this.images.set(mediaId, img);
    }
    return img.complete && img.naturalWidth ? img : null;
  }

  async loadImage(mediaId: string): Promise<HTMLImageElement> {
    const img = this.images.get(mediaId) || new Image();
    if (!this.images.has(mediaId)) {
      img.src = mediaUrl(mediaId);
      this.images.set(mediaId, img);
    }
    if (!(img.complete && img.naturalWidth)) {
      await new Promise<void>((res, rej) => {
        img.onload = () => res();
        img.onerror = () => rej(new Error("Image failed to load"));
      });
    }
    try {
      await img.decode();
    } catch {
      /* already decoded */
    }
    return img;
  }

  video(key: string, mediaId: string): HTMLVideoElement {
    let v = this.videos.get(key);
    if (!v || v.dataset.media !== mediaId) {
      v?.pause();
      v = document.createElement("video");
      v.dataset.media = mediaId;
      v.preload = "auto";
      v.playsInline = true;
      v.crossOrigin = "anonymous";
      v.src = mediaUrl(mediaId);
      v.addEventListener("seeked", () => this.onUpdate?.());
      v.addEventListener("loadeddata", () => this.onUpdate?.());
      this.videos.set(key, v);
    }
    return v;
  }

  async loadVideo(key: string, mediaId: string): Promise<HTMLVideoElement> {
    const v = this.video(key, mediaId);
    if (v.readyState < 2) {
      await new Promise<void>((res, rej) => {
        const ok = () => {
          cleanup();
          res();
        };
        const bad = () => {
          cleanup();
          rej(new Error("Video failed to load: " + mediaId));
        };
        const cleanup = () => {
          v.removeEventListener("loadeddata", ok);
          v.removeEventListener("error", bad);
        };
        v.addEventListener("loadeddata", ok);
        v.addEventListener("error", bad);
      });
    }
    return v;
  }

  /** Decode a media file's audio track. Resolves null when the file has no audio. */
  audioBuffer(mediaId: string, ctx: BaseAudioContext): Promise<AudioBuffer | null> {
    let p = this.audioBuffers.get(mediaId);
    if (!p) {
      p = fetch(mediaUrl(mediaId))
        .then((r) => r.arrayBuffer())
        .then((ab) => ctx.decodeAudioData(ab))
        .catch(() => null);
      this.audioBuffers.set(mediaId, p);
    }
    return p;
  }

  /** Free elements that are no longer referenced by any clip. */
  prune(liveClipIds: Set<string>) {
    for (const [k, v] of this.videos) {
      if (!liveClipIds.has(k)) {
        v.pause();
        v.removeAttribute("src");
        v.load();
        this.videos.delete(k);
      }
    }
  }

  dispose() {
    for (const v of this.videos.values()) {
      v.pause();
      v.removeAttribute("src");
      v.load();
    }
    this.videos.clear();
    this.images.clear();
    this.audioBuffers.clear();
  }
}

/** Seek a video element precisely and wait until the frame is ready. */
export function seekVideo(v: HTMLVideoElement, t: number, timeoutMs = 4000): Promise<void> {
  const target = Math.max(0, Math.min(t, (v.duration || t + 1) - 0.001));
  if (Math.abs(v.currentTime - target) < 0.001 && v.readyState >= 2) return Promise.resolve();
  return new Promise((res) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      v.removeEventListener("seeked", finish);
      clearTimeout(timer);
      res();
    };
    const timer = setTimeout(finish, timeoutMs);
    v.addEventListener("seeked", finish);
    v.currentTime = target;
  });
}
