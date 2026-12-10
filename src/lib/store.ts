"use client";
import { create } from "zustand";
import { produce, type Draft } from "immer";
import type { Clip, MediaItem, Project, Track } from "./types";
import { makeClip, makeTrack, projectDuration, TRACK_ACCEPTS, uid } from "./defaults";

const HISTORY_LIMIT = 150;

export type PanelId =
  | "media"
  | "templates"
  | "audio"
  | "text"
  | "captions"
  | "transitions"
  | "effects"
  | "three"
  | "voiceover"
  | "assistant"
  | "design"
  | "export";

/** The Design studio session currently open (full-screen image editor). */
export interface DesignSession {
  design: import("./design/types").Design;
  purpose: import("./design/types").DesignPurpose;
  /** media id of the saved design being edited (replaced on save) */
  replaces: string | null;
}

interface EditorState {
  project: Project | null;
  past: Project[];
  future: Project[];
  selected: string[];
  time: number;
  playing: boolean;
  pxPerSec: number;
  media: MediaItem[];
  panel: PanelId;
  saveState: "saved" | "dirty" | "saving" | "error";
  toast: { msg: string; kind: "info" | "error" | "ok"; id: number } | null;
  templateRequest: string | null;
  exporting: boolean;
  designing: DesignSession | null;
  openDesigner: (s: DesignSession | null) => void;

  setProject: (p: Project) => void;
  /** Apply a change, recording an undo step (unless history=false, used during drags). */
  mutate: (recipe: (d: Draft<Project>) => void, history?: boolean) => void;
  /** Push the current state onto the undo stack (call once at the start of a drag). */
  checkpoint: () => void;
  undo: () => void;
  redo: () => void;
  select: (ids: string[]) => void;
  setTime: (t: number) => void;
  setPlaying: (p: boolean) => void;
  setZoom: (z: number) => void;
  setMedia: (m: MediaItem[]) => void;
  upsertMedia: (m: MediaItem) => void;
  removeMedia: (id: string) => void;
  setPanel: (p: PanelId) => void;
  setSaveState: (s: EditorState["saveState"]) => void;
  notify: (msg: string, kind?: "info" | "error" | "ok") => void;
}

export const useEditor = create<EditorState>((set, get) => ({
  project: null,
  past: [],
  future: [],
  selected: [],
  time: 0,
  playing: false,
  pxPerSec: 60,
  media: [],
  panel: "media",
  saveState: "saved",
  toast: null,
  templateRequest: null,
  designing: null,
  openDesigner: (s) => set({ designing: s }),
  exporting: false,

  setProject: (p) => set({ project: p, past: [], future: [], selected: [], time: 0, saveState: "saved" }),
  mutate: (recipe, history = true) => {
    const cur = get().project;
    if (!cur) return;
    const next = produce(cur, (d) => {
      recipe(d);
      d.updatedAt = Date.now();
    });
    if (next === cur) return;
    if (history) {
      const past = [...get().past, cur];
      if (past.length > HISTORY_LIMIT) past.shift();
      set({ project: next, past, future: [], saveState: "dirty" });
    } else {
      set({ project: next, saveState: "dirty" });
    }
  },
  checkpoint: () => {
    const cur = get().project;
    if (!cur) return;
    const past = [...get().past, cur];
    if (past.length > HISTORY_LIMIT) past.shift();
    set({ past, future: [] });
  },
  undo: () => {
    const { past, project, future } = get();
    if (!past.length || !project) return;
    const prev = past[past.length - 1];
    set({ project: prev, past: past.slice(0, -1), future: [project, ...future], saveState: "dirty" });
  },
  redo: () => {
    const { past, project, future } = get();
    if (!future.length || !project) return;
    set({ project: future[0], past: [...past, project], future: future.slice(1), saveState: "dirty" });
  },
  select: (ids) => set({ selected: ids }),
  setTime: (t) => {
    const p = get().project;
    const max = p ? Math.max(projectDuration(p), 0) : 0;
    set({ time: Math.max(0, Math.min(t, max || 0)) });
  },
  setPlaying: (playing) => set({ playing }),
  setZoom: (z) => set({ pxPerSec: Math.max(8, Math.min(400, z)) }),
  setMedia: (media) => set({ media }),
  upsertMedia: (m) =>
    set({ media: get().media.some((x) => x.id === m.id) ? get().media.map((x) => (x.id === m.id ? m : x)) : [m, ...get().media] }),
  removeMedia: (id) => set({ media: get().media.filter((m) => m.id !== id) }),
  setPanel: (panel) => set({ panel }),
  setSaveState: (saveState) => set({ saveState }),
  notify: (msg, kind = "info") => set({ toast: { msg, kind, id: Date.now() } }),
}));

// ---------------------------------------------------------------------------
// Editing operations (pure helpers operating on an immer draft)
// ---------------------------------------------------------------------------

export function findTrack(p: Project | Draft<Project>, id: string): Track | undefined {
  return p.tracks.find((t) => t.id === id) as Track | undefined;
}

export function clipsOnTrack(p: Project, trackId: string): Clip[] {
  return p.clips.filter((c) => c.trackId === trackId).sort((a, b) => a.start - b.start);
}

/** End of the last clip on a track. */
export function trackEnd(p: Project, trackId: string): number {
  return clipsOnTrack(p, trackId).reduce((m, c) => Math.max(m, c.start + c.duration), 0);
}

/** Find (or create) a track of a given kind/role. */
export function ensureTrack(d: Draft<Project>, kind: Track["kind"], role?: Track["role"], name?: string): string {
  const t = d.tracks.find((t) => t.kind === kind && (kind !== "audio" || !role || t.role === role));
  if (t) return t.id;
  const nt = makeTrack(kind, name, role);
  if (kind === "audio") d.tracks.push(nt);
  else {
    // visual tracks go above the first video track, captions at the very top
    const idx = kind === "caption" ? 0 : d.tracks.findIndex((x) => x.kind === "video");
    d.tracks.splice(idx < 0 ? 0 : idx, 0, nt);
  }
  return nt.id;
}

/** Is [start, start+dur) free on the track (ignoring some clip ids)? */
export function isFree(p: Project, trackId: string, start: number, dur: number, ignore: string[] = []): boolean {
  return !p.clips.some(
    (c) => c.trackId === trackId && !ignore.includes(c.id) && start < c.start + c.duration - 1e-4 && start + dur > c.start + 1e-4,
  );
}

export function addMediaClip(media: MediaItem, at?: number, trackId?: string) {
  const st = useEditor.getState();
  let newId = "";
  st.mutate((d) => {
    const kind = media.kind === "audio" ? "audio" : "video";
    let tid = trackId && d.tracks.find((t) => t.id === trackId && TRACK_ACCEPTS[t.kind].includes(media.kind)) ? trackId : undefined;
    if (!tid) {
      tid = kind === "audio" ? ensureTrack(d, "audio", "music", "Music") : d.tracks.filter((t) => t.kind === "video").pop()?.id;
      if (!tid) tid = ensureTrack(d, "video");
    }
    const dur = media.kind === "image" ? 4 : Math.max(0.5, media.duration || 5);
    const start = at ?? trackEnd(d as Project, tid);
    let finalTrack = tid;
    if (!isFree(d as Project, tid, start, dur)) {
      // create a fresh track so we never overlap clips on one track
      const nt = makeTrack(kind, kind === "audio" ? "Audio" : "Video", kind === "audio" ? "sfx" : undefined);
      const idx = d.tracks.findIndex((t) => t.id === tid);
      d.tracks.splice(kind === "audio" ? idx + 1 : idx, 0, nt);
      finalTrack = nt.id;
    }
    const c = makeClip(media.kind === "audio" ? "audio" : media.kind, finalTrack, {
      mediaId: media.id,
      name: media.name,
      start,
      duration: dur,
      fit: "cover",
    });
    if (media.kind === "image") c.motion = { type: "zoom-in", intensity: 0.35 };
    newId = c.id;
    d.clips.push(c);
  });
  st.select([newId]);
  return newId;
}

export function addClipAuto(clip: Omit<Clip, "trackId">, kind: Track["kind"], role?: Track["role"]) {
  const st = useEditor.getState();
  st.mutate((d) => {
    let tid = ensureTrack(d, kind, role);
    if (!isFree(d as Project, tid, clip.start, clip.duration)) {
      const alt = d.tracks.find((t) => t.kind === kind && (!role || t.role === role) && isFree(d as Project, t.id, clip.start, clip.duration));
      if (alt) tid = alt.id;
      else {
        const nt = makeTrack(kind, undefined, role);
        const idx = d.tracks.findIndex((t) => t.id === tid);
        d.tracks.splice(idx, 0, nt);
        tid = nt.id;
      }
    }
    d.clips.push({ ...clip, trackId: tid } as Clip);
  });
  st.select([clip.id]);
}

export function updateClip(id: string, recipe: (c: Draft<Clip>) => void, history = true) {
  useEditor.getState().mutate((d) => {
    const c = d.clips.find((c) => c.id === id);
    if (c) recipe(c);
  }, history);
}

export function deleteClips(ids: string[]) {
  if (!ids.length) return;
  useEditor.getState().mutate((d) => {
    d.clips = d.clips.filter((c) => !ids.includes(c.id));
  });
  useEditor.getState().select([]);
}

/** Split selected clips (or all clips under the playhead on unlocked tracks) at time t. */
export function splitAt(t: number, ids?: string[]) {
  const st = useEditor.getState();
  const p = st.project;
  if (!p) return;
  const targets = p.clips.filter(
    (c) =>
      (ids && ids.length ? ids.includes(c.id) : true) &&
      t > c.start + 0.05 &&
      t < c.start + c.duration - 0.05 &&
      !findTrack(p, c.trackId)?.locked,
  );
  if (!targets.length) return st.notify("Move the playhead over a clip to split it");
  const newIds: string[] = [];
  st.mutate((d) => {
    for (const tc of targets) {
      const c = d.clips.find((x) => x.id === tc.id)!;
      const local = t - c.start;
      const right: Clip = JSON.parse(JSON.stringify(c));
      right.id = uid();
      right.start = t;
      right.duration = c.duration - local;
      right.in = c.in + local * c.speed;
      right.transitionIn = { type: "none", duration: c.transitionIn.duration };
      right.fadeIn = 0;
      if (c.words) {
        c.words = c.words.filter((w) => w.start < local);
        right.words = tc.words!.filter((w) => w.end > local).map((w) => ({ ...w, start: Math.max(0, w.start - local), end: w.end - local }));
        right.text = right.words.map((w) => w.text).join(" ");
        c.text = c.words.map((w) => w.text).join(" ");
      }
      c.duration = local;
      c.fadeOut = 0;
      d.clips.push(right);
      newIds.push(right.id);
    }
  });
  st.select(newIds);
}

export function duplicateClips(ids: string[]) {
  const st = useEditor.getState();
  const p = st.project;
  if (!p || !ids.length) return;
  const newIds: string[] = [];
  st.mutate((d) => {
    for (const id of ids) {
      const c = p.clips.find((x) => x.id === id);
      if (!c) continue;
      const copy: Clip = JSON.parse(JSON.stringify(c));
      copy.id = uid();
      copy.start = c.start + c.duration;
      if (!isFree(d as Project, c.trackId, copy.start, copy.duration)) copy.start = trackEnd(d as Project, c.trackId);
      d.clips.push(copy);
      newIds.push(copy.id);
    }
  });
  st.select(newIds);
}

/** Remove the gap left of each clip on its track ("ripple" close gaps). */
export function closeGaps(trackId: string) {
  useEditor.getState().mutate((d) => {
    const list = d.clips.filter((c) => c.trackId === trackId).sort((a, b) => a.start - b.start);
    let t = 0;
    for (const c of list) {
      c.start = t;
      t += c.duration;
    }
  });
}
