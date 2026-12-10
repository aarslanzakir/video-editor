"use client";
import { memo, useEffect, useMemo, useRef, useState } from "react";
import clsx from "clsx";
import {
  Scissors,
  Trash2,
  Copy,
  ZoomIn,
  ZoomOut,
  Magnet,
  Eye,
  EyeOff,
  Volume2,
  VolumeX,
  Lock,
  Unlock,
  Plus,
  Film,
  Type,
  Sparkles,
  Captions,
  Music,
  Mic,
  AudioLines,
  Maximize2,
  X,
  MoreVertical,
} from "lucide-react";
import { useEditor, splitAt, deleteClips, duplicateClips, isFree, addMediaClip } from "@/lib/store";
import { makeTrack, projectDuration, TRACK_ACCEPTS } from "@/lib/defaults";
import type { Clip, MediaItem, Project, Track, TrackKind } from "@/lib/types";
import { BottomSheet, fmtTime, useCoarsePointer, useIsMobile } from "../ui";

const HEADER_W = 156;
/** narrower track headers on phones */
const HEADER_W_MOBILE = 84;
const RULER_H = 26;
const trackH = (t: Track, big = false) =>
  t.kind === "audio" ? (big ? 48 : 44) : t.kind === "caption" ? (big ? 44 : 36) : t.kind === "video" ? (big ? 58 : 54) : big ? 44 : 38;

const CLIP_COLORS: Record<string, string> = {
  video: "from-sky-700 to-sky-900 border-sky-400",
  image: "from-indigo-700 to-indigo-900 border-indigo-400",
  audio: "from-emerald-700 to-emerald-900 border-emerald-400",
  text: "from-fuchsia-700 to-fuchsia-900 border-fuchsia-400",
  three: "from-amber-600 to-orange-800 border-amber-300",
  effect: "from-rose-700 to-rose-900 border-rose-400",
  caption: "from-yellow-600 to-yellow-800 border-yellow-300",
};

function trackIcon(t: Track) {
  if (t.kind === "video") return Film;
  if (t.kind === "text") return Type;
  if (t.kind === "effect") return Sparkles;
  if (t.kind === "caption") return Captions;
  return t.role === "voiceover" ? Mic : t.role === "sfx" ? AudioLines : Music;
}

// ---------------------------------------------------------------------------
// Waveform peaks cache
// ---------------------------------------------------------------------------
const peaksCache = new Map<string, Promise<Float32Array | null>>();
function getPeaks(mediaId: string): Promise<Float32Array | null> {
  let p = peaksCache.get(mediaId);
  if (!p) {
    p = fetch(`/api/media/${mediaId}`)
      .then((r) => r.arrayBuffer())
      .then((ab) => new OfflineAudioContext(1, 1, 8000).decodeAudioData(ab))
      .then((buf) => {
        const ch = buf.getChannelData(0);
        const perSec = 50;
        const n = Math.ceil(buf.duration * perSec);
        const step = Math.max(1, Math.floor(ch.length / n));
        const out = new Float32Array(n);
        for (let i = 0; i < n; i++) {
          let m = 0;
          for (let k = i * step; k < Math.min(ch.length, (i + 1) * step); k += 4) m = Math.max(m, Math.abs(ch[k]));
          out[i] = m;
        }
        return out;
      })
      .catch(() => null);
    peaksCache.set(mediaId, p);
  }
  return p;
}

const Waveform = memo(function Waveform({ clip, width, height }: { clip: Clip; width: number; height: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [peaks, setPeaks] = useState<Float32Array | null>(null);
  useEffect(() => {
    let ok = true;
    if (clip.mediaId) getPeaks(clip.mediaId).then((p) => ok && setPeaks(p));
    return () => {
      ok = false;
    };
  }, [clip.mediaId]);
  useEffect(() => {
    const c = ref.current;
    if (!c || !peaks) return;
    const w = Math.min(4000, Math.max(1, Math.round(width)));
    c.width = w;
    c.height = height;
    const g = c.getContext("2d")!;
    g.clearRect(0, 0, w, height);
    g.fillStyle = "rgba(255,255,255,0.55)";
    for (let x = 0; x < w; x++) {
      const t = clip.in + (x / w) * clip.duration * clip.speed;
      const v = peaks[Math.floor(t * 50)] || 0;
      const h = Math.max(1, v * height * 0.9 * Math.min(1.5, clip.volume));
      g.fillRect(x, (height - h) / 2, 1, h);
    }
  }, [peaks, width, height, clip.in, clip.duration, clip.speed, clip.volume]);
  return <canvas ref={ref} className="pointer-events-none absolute inset-0 h-full w-full" />;
});

// ---------------------------------------------------------------------------

function Playhead({ pps, height, hw }: { pps: number; height: number; hw: number }) {
  const time = useEditor((s) => s.time);
  return (
    <div className="pointer-events-none absolute top-0 z-30" style={{ left: hw + time * pps, height }}>
      <div className="absolute -left-[6px] top-0 h-3 w-3 rotate-45 bg-red-500" />
      <div className="absolute left-0 top-0 h-full w-px bg-red-500" />
    </div>
  );
}

type DragState =
  | { kind: "move"; ids: string[]; startX: number; startY: number; orig: Map<string, { start: number; trackId: string }>; primary: string; moved: boolean }
  | { kind: "trim-l" | "trim-r"; id: string; startX: number; orig: Clip }
  | { kind: "scrub" }
  /** touch on a clip that is not selected yet: a tap selects it, a swipe scrolls the timeline */
  | { kind: "tap"; id: string; startX: number; startY: number };

export default function Timeline() {
  const project = useEditor((s) => s.project)!;
  const selected = useEditor((s) => s.selected);
  const pps = useEditor((s) => s.pxPerSec);
  const media = useEditor((s) => s.media);
  const mediaMap = useMemo(() => new Map(media.map((m) => [m.id, m])), [media]);
  const [snap, setSnap] = useState(true);
  const [snapLine, setSnapLine] = useState<number | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [trackMenu, setTrackMenu] = useState<string | null>(null);
  const narrow = useIsMobile();
  const coarse = useCoarsePointer();
  const HW = narrow ? HEADER_W_MOBILE : HEADER_W;
  const hwRef = useRef(HW);
  hwRef.current = HW;
  const scrollRef = useRef<HTMLDivElement>(null);
  const drag = useRef<DragState | null>(null);
  const st = useEditor.getState;

  const duration = projectDuration(project);
  const contentW = Math.max((duration + 20) * pps, 1200);
  const rows = useMemo(() => {
    let y = RULER_H;
    return project.tracks.map((t) => {
      const h = trackH(t, coarse);
      const r = { track: t, y, h };
      y += h;
      return r;
    });
  }, [project.tracks, coarse]);
  const totalH = rows.length ? rows[rows.length - 1].y + rows[rows.length - 1].h : RULER_H;

  // keep the playhead visible while playing
  useEffect(() => {
    return useEditor.subscribe((s) => {
      if (!s.playing || !scrollRef.current) return;
      const el = scrollRef.current;
      const hw = hwRef.current;
      const x = hw + s.time * s.pxPerSec;
      if (x > el.scrollLeft + el.clientWidth - 60 || x < el.scrollLeft + hw) el.scrollLeft = x - hw - 40;
    });
  }, []);

  // two-finger pinch zooms the timeline around the fingers (touch screens)
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    let pinch: { d0: number; pps0: number; anchor: number } | null = null;
    const info = (e: TouchEvent) => {
      const [a, b] = [e.touches[0], e.touches[1]];
      return { d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), mx: (a.clientX + b.clientX) / 2 };
    };
    const onStart = (e: TouchEvent) => {
      if (e.touches.length !== 2) return;
      drag.current = null;
      const { d, mx } = info(e);
      const r = el.getBoundingClientRect();
      const pps0 = useEditor.getState().pxPerSec;
      pinch = { d0: d || 1, pps0, anchor: Math.max(0, (mx - r.left + el.scrollLeft - hwRef.current) / pps0) };
    };
    const onTouchMove = (e: TouchEvent) => {
      if (!pinch || e.touches.length !== 2) return;
      e.preventDefault();
      const { d, mx } = info(e);
      const st = useEditor.getState();
      st.setZoom(pinch.pps0 * (d / pinch.d0));
      const anchor = pinch.anchor;
      requestAnimationFrame(() => {
        const r = el.getBoundingClientRect();
        el.scrollLeft = hwRef.current + anchor * useEditor.getState().pxPerSec - (mx - r.left);
      });
    };
    const onEnd = (e: TouchEvent) => {
      if (e.touches.length < 2) pinch = null;
    };
    el.addEventListener("touchstart", onStart, { passive: true });
    el.addEventListener("touchmove", onTouchMove, { passive: false });
    el.addEventListener("touchend", onEnd);
    el.addEventListener("touchcancel", onEnd);
    return () => {
      el.removeEventListener("touchstart", onStart);
      el.removeEventListener("touchmove", onTouchMove);
      el.removeEventListener("touchend", onEnd);
      el.removeEventListener("touchcancel", onEnd);
    };
  }, []);

  const timeAt = (clientX: number) => {
    const el = scrollRef.current!;
    const r = el.getBoundingClientRect();
    return Math.max(0, (clientX - r.left + el.scrollLeft - HW) / pps);
  };
  const trackAt = (clientY: number): Track | undefined => {
    const el = scrollRef.current!;
    const y = clientY - el.getBoundingClientRect().top + el.scrollTop;
    return rows.find((r) => y >= r.y && y < r.y + r.h)?.track;
  };

  const snapPoints = (exclude: string[]) => {
    const pts = [0, st().time];
    for (const c of project.clips) if (!exclude.includes(c.id)) pts.push(c.start, c.start + c.duration);
    return pts;
  };
  const doSnap = (t: number, pts: number[]) => {
    if (!snap) return { t, line: null as number | null };
    const th = 8 / pps;
    let best: number | null = null;
    for (const p of pts) if (Math.abs(p - t) < th && (best === null || Math.abs(p - t) < Math.abs(best - t))) best = p;
    return best === null ? { t, line: null } : { t: best, line: best };
  };

  // ---- pointer handling
  const onClipDown = (e: React.PointerEvent, c: Clip, part: "body" | "l" | "r") => {
    e.stopPropagation();
    if (e.button !== 0) return;
    const tr = project.tracks.find((t) => t.id === c.trackId);
    if (tr?.locked) return;
    let ids = selected;
    if (e.shiftKey || e.ctrlKey || e.metaKey) {
      ids = selected.includes(c.id) ? selected.filter((x) => x !== c.id) : [...selected, c.id];
      st().select(ids);
      return;
    }
    if (e.pointerType === "touch" && !selected.includes(c.id)) {
      // decide on pointer-up: a tap selects, a swipe is left to the browser to scroll
      drag.current = { kind: "tap", id: c.id, startX: e.clientX, startY: e.clientY };
      return;
    }
    if (!selected.includes(c.id)) {
      ids = [c.id];
      st().select(ids);
    }
    st().checkpoint();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    if (part === "body") {
      const orig = new Map(project.clips.filter((x) => ids.includes(x.id)).map((x) => [x.id, { start: x.start, trackId: x.trackId }]));
      drag.current = { kind: "move", ids, startX: e.clientX, startY: e.clientY, orig, primary: c.id, moved: false };
    } else drag.current = { kind: part === "l" ? "trim-l" : "trim-r", id: c.id, startX: e.clientX, orig: JSON.parse(JSON.stringify(c)) };
  };

  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const p = st().project!;
    if (d.kind === "scrub") {
      st().setTime(timeAt(e.clientX));
      return;
    }
    if (d.kind === "tap") {
      if (Math.abs(e.clientX - d.startX) > 10 || Math.abs(e.clientY - d.startY) > 10) drag.current = null;
      return;
    }
    if (d.kind === "move") {
      const dt = (e.clientX - d.startX) / pps;
      if (!d.moved && Math.abs(e.clientX - d.startX) < 3 && Math.abs(e.clientY - d.startY) < 3) return;
      d.moved = true;
      const prim = p.clips.find((c) => c.id === d.primary)!;
      const o = d.orig.get(d.primary)!;
      // snapping on primary clip edges
      const pts = snapPoints(d.ids);
      let ns = Math.max(0, o.start + dt);
      const s1 = doSnap(ns, pts);
      const s2 = doSnap(ns + prim.duration, pts);
      let line: number | null = null;
      if (s1.line !== null) {
        ns = s1.t;
        line = s1.line;
      } else if (s2.line !== null) {
        ns = s2.t - prim.duration;
        line = s2.line;
      }
      const delta = ns - o.start;
      // vertical track change (single clip only)
      let targetTrack = o.trackId;
      if (d.ids.length === 1) {
        const tt = trackAt(e.clientY);
        if (tt && !tt.locked && TRACK_ACCEPTS[tt.kind].includes(prim.type)) targetTrack = tt.id;
      }
      // validate: no overlaps
      const ok = d.ids.every((id) => {
        const c = p.clips.find((x) => x.id === id)!;
        const oo = d.orig.get(id)!;
        const s = Math.max(0, oo.start + delta);
        return isFree(p, d.ids.length === 1 ? targetTrack : c.trackId, s, c.duration, d.ids);
      });
      if (!ok) return;
      setSnapLine(line);
      st().mutate((dr) => {
        for (const id of d.ids) {
          const c = dr.clips.find((x) => x.id === id)!;
          c.start = Math.max(0, d.orig.get(id)!.start + delta);
          if (d.ids.length === 1) c.trackId = targetTrack;
        }
      }, false);
      return;
    }
    // trimming
    const o = d.orig;
    const m = o.mediaId ? mediaMap.get(o.mediaId) : undefined;
    const srcMax = m && (o.type === "video" || o.type === "audio") ? m.duration : Infinity;
    let dt = (e.clientX - d.startX) / pps;
    const pts = snapPoints([o.id]);
    let line: number | null = null;
    if (d.kind === "trim-l") {
      const s = doSnap(o.start + dt, pts);
      if (s.line !== null) {
        dt = s.t - o.start;
        line = s.line;
      }
      dt = Math.max(dt, -o.start, srcMax === Infinity ? -Infinity : -o.in / o.speed);
      dt = Math.min(dt, o.duration - 0.1);
      // collision with previous clip on the track
      const prevEnd = p.clips.filter((c) => c.trackId === o.trackId && c.id !== o.id && c.start + c.duration <= o.start + 1e-3).reduce((a, c) => Math.max(a, c.start + c.duration), 0);
      dt = Math.max(dt, prevEnd - o.start);
      st().mutate((dr) => {
        const c = dr.clips.find((x) => x.id === o.id)!;
        c.start = o.start + dt;
        c.duration = o.duration - dt;
        if (o.type === "video" || o.type === "audio") c.in = o.in + dt * o.speed;
        if (o.words) {
          c.words = o.words.map((w) => ({ ...w, start: w.start - dt, end: w.end - dt })).filter((w) => w.end > 0);
        }
      }, false);
    } else {
      const s = doSnap(o.start + o.duration + dt, pts);
      if (s.line !== null) {
        dt = s.t - o.start - o.duration;
        line = s.line;
      }
      let nd = Math.max(0.1, o.duration + dt);
      if (srcMax !== Infinity) nd = Math.min(nd, (srcMax - o.in) / o.speed);
      const nextStart = p.clips.filter((c) => c.trackId === o.trackId && c.id !== o.id && c.start >= o.start + o.duration - 1e-3).reduce((a, c) => Math.min(a, c.start), Infinity);
      nd = Math.min(nd, nextStart - o.start);
      st().mutate((dr) => {
        const c = dr.clips.find((x) => x.id === o.id)!;
        c.duration = nd;
      }, false);
    }
    setSnapLine(line);
  };

  const onUp = () => {
    const d = drag.current;
    drag.current = null;
    setSnapLine(null);
    if (d && d.kind === "tap") {
      st().select([d.id]);
      return;
    }
    if (d && d.kind === "move" && !d.moved) {
      // a click without movement shouldn't leave an empty undo step
      const s = st();
      if (s.past.length && s.past[s.past.length - 1] === s.project) useEditor.setState({ past: s.past.slice(0, -1) });
    }
  };

  /** browser took over the gesture (e.g. a touch scroll): end without treating it as a tap */
  const onCancel = () => {
    if (drag.current?.kind === "tap") drag.current = null;
    onUp();
  };

  const onRulerDown = (e: React.PointerEvent) => {
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    drag.current = { kind: "scrub" };
    st().setTime(timeAt(e.clientX));
  };

  // ---- drop from media library
  const onDrop = (e: React.DragEvent) => {
    const id = e.dataTransfer.getData("application/x-media-id");
    if (!id) return;
    e.preventDefault();
    const m = mediaMap.get(id);
    if (!m) return;
    const tr = trackAt(e.clientY);
    addMediaClip(m, Math.max(0, timeAt(e.clientX)), tr?.id);
  };

  const updateTrack = (id: string, fn: (t: Track) => void) =>
    st().mutate((d) => {
      const t = d.tracks.find((x) => x.id === id);
      if (t) fn(t as Track);
    });

  const addTrack = (kind: TrackKind, role?: Track["role"]) => {
    st().mutate((d) => {
      const name = kind === "audio" ? (role === "voiceover" ? "Voiceover" : role === "sfx" ? "Sound FX" : "Music") : undefined;
      const t = makeTrack(kind, name, role);
      if (kind === "audio") d.tracks.push(t);
      else {
        const idx = d.tracks.findIndex((x) => x.kind === kind);
        d.tracks.splice(idx < 0 ? d.tracks.findIndex((x) => x.kind === "audio") : idx, 0, t);
      }
    });
    setAddOpen(false);
  };

  // ruler ticks
  const tickStep = pps > 150 ? 0.5 : pps > 60 ? 1 : pps > 25 ? 2 : pps > 12 ? 5 : 10;
  const ticks: number[] = [];
  for (let t = 0; t * pps < contentW; t += tickStep) ticks.push(t);

  const fitZoom = () => {
    const el = scrollRef.current;
    if (!el || !duration) return;
    st().setZoom((el.clientWidth - HW - 40) / duration);
  };

  const menuTrack = trackMenu ? project.tracks.find((t) => t.id === trackMenu) : undefined;
  const menuRow = "flex w-full items-center gap-3 rounded-lg px-3 py-3 text-left text-base hover:bg-panel2 active:bg-panel2";

  return (
    <div className="flex h-full flex-col">
      {/* toolbar */}
      <div className={clsx("flex shrink-0 items-center gap-1 border-b border-line px-2", narrow ? "h-11 px-1" : "h-9")}>
        <button className="btn-icon" title="Split at playhead (S)" onClick={() => splitAt(st().time, selected)}>
          <Scissors size={narrow ? 18 : 15} />
        </button>
        {!narrow && (
          <>
            <button className="btn-icon" title="Duplicate (Ctrl+D)" disabled={!selected.length} onClick={() => duplicateClips(selected)}>
              <Copy size={15} />
            </button>
            <button className="btn-icon" title="Delete (Del)" disabled={!selected.length} onClick={() => deleteClips(selected)}>
              <Trash2 size={15} />
            </button>
          </>
        )}
        <div className="mx-1 h-5 w-px bg-line" />
        <button className={clsx("btn-icon", snap && "text-accent")} title="Snapping" onClick={() => setSnap(!snap)}>
          <Magnet size={narrow ? 18 : 15} />
        </button>
        <div className="relative">
          <button className={clsx("btn-ghost px-2 text-xs", narrow ? "h-9" : "h-7")} onClick={() => setAddOpen(!addOpen)}>
            <Plus size={13} /> Track
          </button>
          {addOpen && (
            <div className={clsx("absolute left-0 z-50 rounded-md border border-line bg-panel2 p-1 shadow-xl", narrow ? "top-full mt-1 w-52" : "bottom-full mb-1 w-44")}>
              {(
                [
                  ["video", "Video / Image"],
                  ["text", "Text / 3D"],
                  ["effect", "Effects"],
                  ["caption", "Captions"],
                  ["audio:music", "Music"],
                  ["audio:voiceover", "Voiceover"],
                  ["audio:sfx", "Sound FX"],
                ] as const
              ).map(([k, l]) => (
                <button
                  key={k}
                  className={clsx("block w-full rounded px-2 text-left text-sm hover:bg-line", narrow ? "py-2.5 text-base" : "py-1")}
                  onClick={() => {
                    const [kind, role] = k.split(":");
                    addTrack(kind as TrackKind, role as Track["role"]);
                  }}
                >
                  {l}
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="flex-1" />
        {!narrow && <span className="mr-2 hidden whitespace-nowrap text-xs text-muted lg:inline">{selected.length ? `${selected.length} selected` : "Drag media here · S split · Del delete"}</span>}
        <button className="btn-icon" title="Zoom out (-)" onClick={() => st().setZoom(pps / 1.3)}>
          <ZoomOut size={narrow ? 18 : 15} />
        </button>
        {!narrow && <input type="range" min={8} max={400} value={pps} onChange={(e) => st().setZoom(+e.target.value)} className="w-28" />}
        <button className="btn-icon" title="Zoom in (+)" onClick={() => st().setZoom(pps * 1.3)}>
          <ZoomIn size={narrow ? 18 : 15} />
        </button>
        <button className="btn-icon" title="Fit timeline" onClick={fitZoom}>
          <Maximize2 size={narrow ? 17 : 14} />
        </button>
      </div>

      {/* tracks */}
      <div
        ref={scrollRef}
        className="relative min-h-0 flex-1 overflow-auto overscroll-contain"
        style={{ touchAction: "pan-x pan-y" }}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onCancel}
        onDragOver={(e) => e.preventDefault()}
        onDrop={onDrop}
        onPointerDown={(e) => {
          if (e.target === e.currentTarget) st().select([]);
        }}
      >
        <div className="relative" style={{ width: HW + contentW, height: totalH + 20 }}>
          {/* ruler */}
          <div className="sticky top-0 z-20 flex h-[26px]" style={{ width: HW + contentW }}>
            <div className="sticky left-0 z-30 flex shrink-0 items-center border-b border-r border-line bg-panel px-2 text-[11px] text-muted" style={{ width: HW }}>
              {fmtTime(duration)}
              {!narrow && " total"}
            </div>
            <div className="relative flex-1 cursor-pointer touch-none border-b border-line bg-panel" onPointerDown={onRulerDown} onPointerMove={onMove} onPointerUp={onUp}>
              {ticks.map((t) => (
                <div key={t} className="absolute top-0 h-full" style={{ left: t * pps }}>
                  <div className={clsx("w-px bg-line", Math.round(t / tickStep) % 2 === 0 ? "h-3" : "h-2")} />
                  {Math.round(t / tickStep) % 2 === 0 && <span className="absolute left-1 top-2.5 text-[10px] text-muted">{fmtTime(t, false)}</span>}
                </div>
              ))}
            </div>
          </div>

          {rows.map(({ track, y, h }) => {
            const Icon = trackIcon(track);
            const clips = project.clips.filter((c) => c.trackId === track.id);
            return (
              <div key={track.id} className="absolute left-0 flex border-b border-line/60" style={{ top: y, height: h, width: HW + contentW }}>
                {narrow ? (
                  <button
                    className="sticky left-0 z-10 flex shrink-0 items-center gap-1 border-r border-line bg-panel pl-1.5 pr-0.5 text-left active:bg-panel2"
                    style={{ width: HW }}
                    onClick={() => setTrackMenu(track.id)}
                    title="Track options"
                  >
                    <Icon size={14} className={clsx("shrink-0", track.hidden || track.muted ? "text-red-400" : "text-muted")} />
                    <span className="min-w-0 flex-1 truncate text-xs">{track.name}</span>
                    {track.locked ? <Lock size={12} className="shrink-0 text-amber-400" /> : <MoreVertical size={14} className="shrink-0 text-muted" />}
                  </button>
                ) : (
                  <div className="sticky left-0 z-10 flex shrink-0 items-center gap-1 border-r border-line bg-panel px-2" style={{ width: HW }}>
                    <Icon size={13} className="shrink-0 text-muted" />
                    <input
                      className="min-w-0 flex-1 truncate bg-transparent text-xs outline-none"
                      value={track.name}
                      onChange={(e) => updateTrack(track.id, (t) => void (t.name = e.target.value))}
                    />
                    {track.kind === "audio" ? (
                      <button className="text-muted hover:text-white" title="Mute" onClick={() => updateTrack(track.id, (t) => void (t.muted = !t.muted))}>
                        {track.muted ? <VolumeX size={13} className="text-red-400" /> : <Volume2 size={13} />}
                      </button>
                    ) : (
                      <button className="text-muted hover:text-white" title="Hide" onClick={() => updateTrack(track.id, (t) => void (t.hidden = !t.hidden))}>
                        {track.hidden ? <EyeOff size={13} className="text-red-400" /> : <Eye size={13} />}
                      </button>
                    )}
                    {track.kind === "video" && (
                      <button className="text-muted hover:text-white" title="Mute video sound" onClick={() => updateTrack(track.id, (t) => void (t.muted = !t.muted))}>
                        {track.muted ? <VolumeX size={13} className="text-red-400" /> : <Volume2 size={13} />}
                      </button>
                    )}
                    <button className="text-muted hover:text-white" title="Lock" onClick={() => updateTrack(track.id, (t) => void (t.locked = !t.locked))}>
                      {track.locked ? <Lock size={12} className="text-amber-400" /> : <Unlock size={12} />}
                    </button>
                    {!clips.length && (
                      <button
                        className="text-muted hover:text-red-400"
                        title="Remove empty track"
                        onClick={() => st().mutate((d) => void (d.tracks = d.tracks.filter((t) => t.id !== track.id)))}
                      >
                        <X size={12} />
                      </button>
                    )}
                  </div>
                )}
                <div className={clsx("relative flex-1", track.locked && "opacity-60", track.hidden && "opacity-40")}>
                  {clips.map((c) => (
                    <ClipBox
                      key={c.id}
                      clip={c}
                      pps={pps}
                      h={h}
                      selected={selected.includes(c.id)}
                      touch={coarse}
                      media={c.mediaId ? mediaMap.get(c.mediaId) : undefined}
                      onDown={onClipDown}
                    />
                  ))}
                </div>
              </div>
            );
          })}

          {snapLine !== null && <div className="pointer-events-none absolute top-0 z-20 w-px bg-yellow-300" style={{ left: HW + snapLine * pps, height: totalH }} />}
          <Playhead pps={pps} height={totalH} hw={HW} />
        </div>
      </div>

      {/* phone: track options */}
      {narrow && (
        <BottomSheet open={!!menuTrack} onClose={() => setTrackMenu(null)} title={menuTrack ? `Track: ${menuTrack.name}` : ""} height="auto">
          {menuTrack && (
            <div className="space-y-1 p-3">
              <label className="block px-1 pb-2">
                <span className="label">Track name</span>
                <input className="field" value={menuTrack.name} onChange={(e) => updateTrack(menuTrack.id, (t) => void (t.name = e.target.value))} />
              </label>
              {menuTrack.kind === "audio" ? (
                <button className={menuRow} onClick={() => updateTrack(menuTrack.id, (t) => void (t.muted = !t.muted))}>
                  {menuTrack.muted ? <VolumeX size={20} className="text-red-400" /> : <Volume2 size={20} />}
                  {menuTrack.muted ? "Unmute track" : "Mute track"}
                </button>
              ) : (
                <button className={menuRow} onClick={() => updateTrack(menuTrack.id, (t) => void (t.hidden = !t.hidden))}>
                  {menuTrack.hidden ? <EyeOff size={20} className="text-red-400" /> : <Eye size={20} />}
                  {menuTrack.hidden ? "Show track" : "Hide track"}
                </button>
              )}
              {menuTrack.kind === "video" && (
                <button className={menuRow} onClick={() => updateTrack(menuTrack.id, (t) => void (t.muted = !t.muted))}>
                  {menuTrack.muted ? <VolumeX size={20} className="text-red-400" /> : <Volume2 size={20} />}
                  {menuTrack.muted ? "Turn video sound on" : "Mute video sound"}
                </button>
              )}
              <button className={menuRow} onClick={() => updateTrack(menuTrack.id, (t) => void (t.locked = !t.locked))}>
                {menuTrack.locked ? <Lock size={20} className="text-amber-400" /> : <Unlock size={20} />}
                {menuTrack.locked ? "Unlock track" : "Lock track"}
              </button>
              {!project.clips.some((c) => c.trackId === menuTrack.id) && (
                <button
                  className={clsx(menuRow, "text-red-400")}
                  onClick={() => {
                    st().mutate((d) => void (d.tracks = d.tracks.filter((t) => t.id !== menuTrack.id)));
                    setTrackMenu(null);
                  }}
                >
                  <X size={20} /> Remove empty track
                </button>
              )}
            </div>
          )}
        </BottomSheet>
      )}
    </div>
  );
}

const ClipBox = memo(function ClipBox({
  clip: c,
  pps,
  h,
  selected,
  touch,
  media,
  onDown,
}: {
  clip: Clip;
  pps: number;
  h: number;
  selected: boolean;
  /** touch screen: big trim handles outside the clip, shown only once it is selected */
  touch: boolean;
  media?: MediaItem;
  onDown: (e: React.PointerEvent, c: Clip, part: "body" | "l" | "r") => void;
}) {
  const w = Math.max(4, c.duration * pps);
  const label =
    c.type === "text" || c.type === "caption" ? c.text : c.type === "three" ? `3D · ${c.text || c.three}` : c.type === "effect" ? `✦ ${c.name}` : c.name;
  const left = c.start * pps;
  return (
    <>
      <div
        className={clsx(
          "absolute top-[3px] cursor-grab overflow-hidden rounded-md border bg-gradient-to-b text-[11px] active:cursor-grabbing",
          CLIP_COLORS[c.type],
          selected ? "z-10 border-2 border-white shadow-lg shadow-black/50" : "border-opacity-40",
        )}
        // touch: an unselected clip lets a swipe scroll the timeline; a selected one is dragged
        style={{ left, width: w, height: h - 6, touchAction: touch && !selected ? "pan-x pan-y" : "none" }}
        onPointerDown={(e) => onDown(e, c, "body")}
        title={`${label} · ${c.duration.toFixed(2)}s`}
      >
        {(c.type === "video" || c.type === "image") && media?.thumbnail && (
          <div
            className="pointer-events-none absolute inset-0 opacity-50"
            style={{ backgroundImage: `url(${media.thumbnail})`, backgroundSize: "auto 100%", backgroundRepeat: "repeat-x" }}
          />
        )}
        {c.type === "audio" && <Waveform clip={c} width={w} height={h - 6} />}
        {c.transitionIn.type !== "none" && (
          <div
            className="pointer-events-none absolute inset-y-0 left-0 bg-gradient-to-r from-white/40 to-transparent"
            style={{ width: Math.min(w, c.transitionIn.duration * pps) }}
          />
        )}
        {(c.fadeIn > 0 || c.fadeOut > 0) && (
          <svg className="pointer-events-none absolute inset-0 h-full w-full" preserveAspectRatio="none" viewBox={`0 0 ${w} 10`}>
            <polyline
              points={`0,10 ${c.fadeIn * pps},0 ${w - c.fadeOut * pps},0 ${w},10`}
              fill="none"
              stroke="rgba(255,255,255,0.6)"
              strokeWidth="0.5"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
        )}
        <div className="pointer-events-none relative truncate px-2 pt-0.5 font-medium text-white drop-shadow" dir="auto">
          {c.speed !== 1 && <span className="mr-1 rounded bg-black/40 px-1">{c.speed}x</span>}
          {label}
        </div>
        {!touch && (
          <>
            <div className="absolute inset-y-0 left-0 w-2 cursor-ew-resize hover:bg-white/40" onPointerDown={(e) => onDown(e, c, "l")} />
            <div className="absolute inset-y-0 right-0 w-2 cursor-ew-resize hover:bg-white/40" onPointerDown={(e) => onDown(e, c, "r")} />
          </>
        )}
      </div>
      {touch && selected && (
        <>
          {/* 28px touch targets that sit mostly outside the clip so the body stays draggable */}
          <div
            className="absolute top-[3px] z-20 flex touch-none items-center justify-end"
            style={{ left: left - 22, width: 28, height: h - 6 }}
            onPointerDown={(e) => onDown(e, c, "l")}
          >
            <div className="mr-[3px] h-[70%] w-[7px] rounded-full bg-white shadow shadow-black/60" />
          </div>
          <div
            className="absolute top-[3px] z-20 flex touch-none items-center justify-start"
            style={{ left: left + w - 6, width: 28, height: h - 6 }}
            onPointerDown={(e) => onDown(e, c, "r")}
          >
            <div className="ml-[3px] h-[70%] w-[7px] rounded-full bg-white shadow shadow-black/60" />
          </div>
        </>
      )}
    </>
  );
});
