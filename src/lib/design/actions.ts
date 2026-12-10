"use client";
import type { MediaItem, Project } from "../types";
import { useEditor, isFree } from "../store";
import { makeClip, makeTrack, projectDuration } from "../defaults";
import { uploadFile } from "../actions";
import { ensureFontsLoaded } from "../fontRegistry";
import { designMediaIds, loadImages, renderDesign, type ImageMap } from "./render";
import type { Design, DesignPurpose } from "./types";
import { findStock, importStock } from "../stock";

/**
 * Replace "stock:<name>" photo references (used by the printing-press templates) with real
 * media ids, copying the stock files into the media library. Missing stock is dropped.
 */
export async function resolveStockRefs(d: Design): Promise<Design> {
  const ids = designMediaIds(d).filter((id) => id.startsWith("stock:"));
  if (!ids.length) return d;
  const map = new Map<string, string | null>();
  for (const ref of ids) {
    const s = await findStock(ref);
    map.set(ref, s ? (await importStock(s).catch(() => null))?.id ?? null : null);
  }
  const bgId = d.background.mediaId;
  return {
    ...d,
    background: { ...d.background, mediaId: bgId && map.has(bgId) ? map.get(bgId)! : bgId },
    layers: d.layers.flatMap((l) => (l.type === "image" && map.has(l.mediaId) ? (map.get(l.mediaId) ? [{ ...l, mediaId: map.get(l.mediaId)! }] : []) : [l])),
  };
}

/** Render a design at full resolution to a PNG blob. */
export async function designToBlob(d: Design, images: ImageMap = new Map()): Promise<Blob> {
  await ensureFontsLoaded();
  await loadImages(designMediaIds(d), images);
  const c = document.createElement("canvas");
  c.width = d.width;
  c.height = d.height;
  renderDesign(c.getContext("2d")!, d, images, 1);
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("Could not render the design"))), "image/png"));
}

const safeName = (s: string) => (s.replace(/[\\/:*?"<>|]+/g, " ").trim() || "design").slice(0, 60);

/**
 * Save a design to the media library (PNG + editable layers).
 * When `replaces` is given (editing an existing design), clips using the old image are switched
 * to the new one and the old image is removed if no other project uses it.
 */
export async function saveDesign(d: Design, replaces?: string | null, images?: ImageMap): Promise<MediaItem> {
  d = await resolveStockRefs(d);
  const blob = await designToBlob(d, images);
  const file = new File([blob], `${safeName(d.name)}.png`, { type: "image/png" });
  const up = await uploadFile(file);
  const res = await fetch(`/api/media/${up.id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ design: d }) });
  const item: MediaItem = res.ok ? await res.json() : { ...up, design: d };
  const st = useEditor.getState();
  st.upsertMedia(item);
  if (replaces) {
    const used = st.project?.clips.some((c) => c.mediaId === replaces);
    if (used)
      st.mutate((p) => {
        for (const c of p.clips) if (c.mediaId === replaces) c.mediaId = item.id;
      });
    fetch(`/api/media/${replaces}?ifUnused=1&except=${st.project?.id || ""}`, { method: "DELETE" })
      .then((r) => r.json())
      .then((j) => {
        if (!j.kept) useEditor.getState().removeMedia(replaces);
      })
      .catch(() => {});
  }
  return item;
}

export interface PlaceOptions {
  duration: number;
  /** insert = push the rest of the video later (intro) / append after it (end screen);
   *  overlay = cover the first / last seconds of the video while the audio keeps playing */
  mode: "insert" | "overlay";
}

/** Put a saved design on the timeline as the intro (start) or end screen. */
export function placeDesign(media: MediaItem, purpose: Exclude<DesignPurpose, "poster">, opt: PlaceOptions): string {
  const st = useEditor.getState();
  let id = "";
  st.mutate((p) => {
    const videoTracks = p.tracks.filter((t) => t.kind === "video");
    const main = videoTracks[videoTracks.length - 1] ?? (p.tracks.push(makeTrack("video", "Video 1")), p.tracks[p.tracks.length - 1]);
    const dur = Math.max(0.5, opt.duration);
    const total = projectDuration(p as Project);
    let trackId = main.id;
    let start = 0;
    if (opt.mode === "insert") {
      if (purpose === "intro") {
        for (const c of p.clips) c.start += dur;
        start = 0;
      } else start = total;
    } else {
      start = purpose === "intro" ? 0 : Math.max(0, total - dur);
      // topmost video track that's free, else a new one above the others
      const free = videoTracks.find((t) => isFree(p as Project, t.id, start, dur));
      if (free && free.id !== main.id) trackId = free.id;
      else {
        const nt = makeTrack("video", purpose === "intro" ? "Intro" : "End screen");
        const idx = p.tracks.findIndex((t) => t.kind === "video");
        p.tracks.splice(Math.max(0, idx), 0, nt);
        trackId = nt.id;
      }
    }
    if (opt.mode === "insert" && !isFree(p as Project, trackId, start, dur)) {
      const nt = makeTrack("video", purpose === "intro" ? "Intro" : "End screen");
      p.tracks.splice(p.tracks.findIndex((t) => t.id === main.id), 0, nt);
      trackId = nt.id;
    }
    const c = makeClip("image", trackId, {
      mediaId: media.id,
      name: media.name,
      start,
      duration: dur,
      fit: "cover",
      fadeIn: purpose === "intro" ? 0 : 0.4,
      fadeOut: purpose === "intro" && opt.mode === "overlay" ? 0.5 : 0,
    });
    c.motion = { type: "zoom-in", intensity: 0.15 };
    if (purpose === "outro" && opt.mode === "insert") c.transitionIn = { type: "fade", duration: 0.6 };
    p.clips.push(c);
    id = c.id;
    // smooth hand-over from the splash to the first shot on the main track
    if (purpose === "intro" && opt.mode === "insert") {
      const next = p.clips.filter((x) => x.trackId === trackId && x.id !== c.id && Math.abs(x.start - dur) < 0.05)[0];
      if (next && next.transitionIn.type === "none") next.transitionIn = { type: "fade", duration: 0.5 };
    }
  });
  st.select([id]);
  st.setTime(purpose === "intro" ? 0 : Math.max(0, projectDuration(useEditor.getState().project!) - opt.duration));
  return id;
}
