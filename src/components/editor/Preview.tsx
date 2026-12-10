"use client";
import { useEffect, useRef, useState } from "react";
import { Play, Pause, SkipBack, SkipForward, Maximize, Repeat, Grid3x3, ChevronsLeft, ChevronsRight } from "lucide-react";
import clsx from "clsx";
import { useEditor, updateClip } from "@/lib/store";
import { MediaPool } from "@/lib/engine/mediaPool";
import { LayerCache, renderFrame } from "@/lib/engine/render";
import { PlaybackSync } from "@/lib/engine/audio";
import { projectDuration } from "@/lib/defaults";
import { fmtTime, useIsMobile } from "../ui";
import type { Clip } from "@/lib/types";

export const previewPool = typeof window !== "undefined" ? new MediaPool() : (null as unknown as MediaPool);

export default function Preview() {
  const wrapRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dirty = useRef(true);
  const [box, setBox] = useState({ w: 300, h: 500 });
  const [loop, setLoop] = useState(false);
  const [guides, setGuides] = useState(false);
  const loopRef = useRef(loop);
  loopRef.current = loop;

  const project = useEditor((s) => s.project)!;
  const playing = useEditor((s) => s.playing);
  const time = useEditor((s) => s.time);
  const duration = projectDuration(project);
  const narrow = useIsMobile();
  // space around the stage: side padding and the playback bar below it
  const padW = narrow ? 16 : 32,
    padH = narrow ? 68 : 70;

  // fit the stage into the available area
  useEffect(() => {
    const el = wrapRef.current!;
    const ro = new ResizeObserver(() => {
      const r = el.getBoundingClientRect();
      const availW = r.width - padW,
        availH = r.height - padH;
      const s = Math.min(availW / project.width, availH / project.height);
      setBox({ w: Math.max(50, project.width * s), h: Math.max(50, project.height * s) });
      dirty.current = true;
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [project.width, project.height, padW, padH]);

  // fullscreen: fit to the whole screen
  useEffect(() => {
    const onFs = () => {
      const full = !!document.fullscreenElement;
      const availW = full ? window.innerWidth : (wrapRef.current?.clientWidth || 300) - padW;
      const availH = full ? window.innerHeight : (wrapRef.current?.clientHeight || 500) - padH;
      const s = Math.min(availW / project.width, availH / project.height);
      setBox({ w: project.width * s, h: project.height * s });
      dirty.current = true;
    };
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, [project.width, project.height, padW, padH]);

  // render loop
  useEffect(() => {
    const canvas = canvasRef.current!;
    (window as any).__previewCanvas = canvas;
    const ctx = canvas.getContext("2d", { alpha: false })!;
    const layers = new LayerCache(1, 1);
    const sync = new PlaybackSync(previewPool);
    previewPool.onUpdate = () => (dirty.current = true);
    const unsub = useEditor.subscribe((s, prev) => {
      if (s.project !== prev.project || s.time !== prev.time) dirty.current = true;
      if (s.playing && !prev.playing) {
        sync.unlock();
        const p = s.project;
        if (p && s.time >= projectDuration(p) - 0.05) useEditor.setState({ time: 0 });
      }
      if (!s.playing && prev.playing) sync.pauseAll();
    });
    let raf = 0;
    let last = performance.now();
    let mediaMapRef = new Map<string, any>();
    let mediaListRef: unknown = null;
    const frame = (now: number) => {
      const st = useEditor.getState();
      const p = st.project;
      if (p) {
        if (st.media !== mediaListRef) {
          mediaListRef = st.media;
          mediaMapRef = new Map(st.media.map((m) => [m.id, m]));
        }
        let t = st.time;
        if (st.playing && !st.exporting) {
          const dur = projectDuration(p);
          t = t + Math.min(0.1, (now - last) / 1000);
          if (t >= dur) {
            if (loopRef.current && dur > 0) t = 0;
            else {
              t = dur;
              useEditor.setState({ playing: false });
            }
          }
          useEditor.setState({ time: t });
          dirty.current = true;
        }
        if (!st.exporting) sync.sync(p, t, st.playing, mediaMapRef);
        // size canvas to display resolution (capped at project resolution)
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const disp = canvas.getBoundingClientRect();
        const scale = Math.min(1, (disp.width * dpr) / p.width) || 0.3;
        const cw = Math.max(2, Math.round(p.width * scale)),
          ch = Math.max(2, Math.round(p.height * scale));
        if (canvas.width !== cw || canvas.height !== ch) {
          canvas.width = cw;
          canvas.height = ch;
          dirty.current = true;
        }
        if (dirty.current && !st.exporting) {
          dirty.current = false;
          try {
            renderFrame(p, t, { ctx, scale: cw / p.width, pool: previewPool, layers });
          } catch (e) {
            console.error(e);
          }
        }
      }
      last = now;
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    const live = setInterval(() => {
      const p = useEditor.getState().project;
      if (p) previewPool.prune(new Set(p.clips.map((c) => c.id)));
    }, 5000);
    return () => {
      cancelAnimationFrame(raf);
      clearInterval(live);
      unsub();
      sync.dispose();
    };
  }, []);

  // ---- direct manipulation: drag to move, shift+drag to scale, alt+drag to rotate
  const drag = useRef<{ id: string; x: number; y: number; tx: number; ty: number; sc: number; rot: number; mode: "move" | "scale" | "rotate" } | null>(null);
  // touch: active fingers, and a two-finger pinch (scale) / twist (rotate) of the dragged clip
  const fingers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ d0: number; a0: number; sc: number; rot: number } | null>(null);
  const fingerGeom = () => {
    const [a, b] = [...fingers.current.values()];
    return { d: Math.hypot(b.x - a.x, b.y - a.y) || 1, a: Math.atan2(b.y - a.y, b.x - a.x) };
  };
  function pickClip(): Clip | undefined {
    const st = useEditor.getState();
    const p = st.project!;
    const sel = p.clips.find((c) => st.selected.includes(c.id) && c.type !== "audio" && st.time >= c.start && st.time < c.start + c.duration);
    if (sel) return sel;
    // topmost visible clip at the playhead
    for (const tr of p.tracks) {
      if (tr.hidden || tr.locked || tr.kind === "audio") continue;
      const c = p.clips.find((c) => c.trackId === tr.id && st.time >= c.start && st.time < c.start + c.duration);
      if (c) return c;
    }
  }
  const onPointerDown = (e: React.PointerEvent) => {
    if (e.pointerType === "touch") {
      fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (fingers.current.size === 2 && drag.current) {
        const c = useEditor.getState().project!.clips.find((x) => x.id === drag.current!.id);
        if (c) {
          (e.target as HTMLElement).setPointerCapture(e.pointerId);
          const g = fingerGeom();
          pinch.current = { d0: g.d, a0: g.a, sc: c.transform.scale, rot: c.transform.rotation };
        }
        return;
      }
      if (fingers.current.size > 1) return;
    }
    const c = pickClip();
    if (!c) return;
    useEditor.getState().select([c.id]);
    if (c.type === "effect") return;
    useEditor.getState().checkpoint();
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    drag.current = {
      id: c.id,
      x: e.clientX,
      y: e.clientY,
      tx: c.transform.x,
      ty: c.transform.y,
      sc: c.transform.scale,
      rot: c.transform.rotation,
      mode: e.shiftKey ? "scale" : e.altKey ? "rotate" : "move",
    };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    if (e.pointerType === "touch" && fingers.current.has(e.pointerId)) {
      fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const pc = pinch.current;
      if (pc) {
        if (fingers.current.size < 2) return;
        const g = fingerGeom();
        updateClip(
          d.id,
          (c) => {
            c.transform.scale = Math.max(0.05, pc.sc * (g.d / pc.d0));
            c.transform.rotation = Math.round(pc.rot + ((g.a - pc.a0) * 180) / Math.PI);
          },
          false,
        );
        return;
      }
    }
    const k = project.width / box.w;
    const dx = (e.clientX - d.x) * k,
      dy = (e.clientY - d.y) * k;
    updateClip(
      d.id,
      (c) => {
        if (d.mode === "move") {
          let nx = d.tx + dx,
            ny = d.ty + dy;
          if (Math.abs(nx) < 12) nx = 0; // snap to center
          if (Math.abs(ny) < 12) ny = 0;
          c.transform.x = nx;
          c.transform.y = ny;
        } else if (d.mode === "scale") c.transform.scale = Math.max(0.05, d.sc * Math.exp(-dy / 400));
        else c.transform.rotation = Math.round(d.rot + dx / 5);
      },
      false,
    );
  };
  const onPointerUp = (e: React.PointerEvent) => {
    fingers.current.delete(e.pointerId);
    if (pinch.current) {
      // keep the drag alive until every finger is lifted, so the clip does not jump
      if (fingers.current.size === 0) (pinch.current = null), (drag.current = null);
      return;
    }
    drag.current = null;
  };

  const toggleFull = () => {
    const el = stageRef.current;
    if (!el) return;
    if (document.fullscreenElement) void document.exitFullscreen();
    else void el.requestFullscreen?.(); // not available for elements on iPhone Safari
  };

  const st = useEditor.getState;
  return (
    <div ref={wrapRef} className="flex h-full flex-col items-center justify-center bg-bg">
      <div ref={stageRef} className="relative flex flex-1 items-center justify-center bg-bg [&:fullscreen]:bg-black">
        <div className="relative shadow-2xl ring-1 ring-line" style={{ width: box.w, height: box.h }}>
          <canvas
            ref={canvasRef}
            className="h-full w-full cursor-move touch-none bg-black"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            onDoubleClick={toggleFull}
          />
          {guides && (
            <div className="pointer-events-none absolute inset-0">
              <div className="absolute inset-y-0 left-1/3 border-l border-white/20" />
              <div className="absolute inset-y-0 left-2/3 border-l border-white/20" />
              <div className="absolute inset-x-0 top-1/3 border-t border-white/20" />
              <div className="absolute inset-x-0 top-2/3 border-t border-white/20" />
              {project.height > project.width && (
                <>
                  {/* social UI safe zones (top bar, caption/buttons area) */}
                  <div className="absolute inset-x-0 top-0 h-[8%] bg-red-500/15" />
                  <div className="absolute inset-x-0 bottom-0 h-[20%] bg-red-500/15" />
                  <div className="absolute bottom-[20%] right-0 top-[45%] w-[14%] bg-red-500/15" />
                </>
              )}
            </div>
          )}
        </div>
      </div>
      {narrow ? (
        <div className="flex h-14 w-full shrink-0 items-center gap-1 px-2">
          <span className="min-w-0 flex-1 truncate font-mono text-xs tabular-nums text-muted">
            {fmtTime(time)} / {fmtTime(duration)}
          </span>
          <button className="btn-icon h-10 w-10" title="Start" aria-label="Go to start" onClick={() => st().setTime(0)}>
            <SkipBack size={20} />
          </button>
          <button
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white text-black active:scale-95"
            title="Play / Pause"
            aria-label={playing ? "Pause" : "Play"}
            onClick={() => st().setPlaying(!playing)}
          >
            {playing ? <Pause size={22} fill="black" /> : <Play size={22} fill="black" className="ml-0.5" />}
          </button>
          <button className="btn-icon h-10 w-10" title="End" aria-label="Go to end" onClick={() => st().setTime(duration)}>
            <SkipForward size={20} />
          </button>
          <div className="flex min-w-0 flex-1 items-center justify-end">
            <button className={clsx("btn-icon h-10 w-9 min-w-0", loop && "text-accent")} title="Loop playback" aria-label="Loop" onClick={() => setLoop(!loop)}>
              <Repeat size={17} />
            </button>
            <button className={clsx("btn-icon h-10 w-9 min-w-0", guides && "text-accent")} title="Guides & safe zones" aria-label="Guides" onClick={() => setGuides(!guides)}>
              <Grid3x3 size={17} />
            </button>
            <button className="btn-icon h-10 w-9 min-w-0" title="Fullscreen preview" aria-label="Fullscreen" onClick={toggleFull}>
              <Maximize size={17} />
            </button>
          </div>
        </div>
      ) : (
      <div className="flex h-12 w-full shrink-0 items-center justify-center gap-1 px-4">
        <span className="w-28 text-right font-mono text-xs tabular-nums text-muted">
          {fmtTime(time)} / {fmtTime(duration)}
        </span>
        <div className="mx-2 flex items-center gap-1">
          <button className="btn-icon" title="Start (Home)" onClick={() => st().setTime(0)}>
            <SkipBack size={16} />
          </button>
          <button className="btn-icon" title="Previous frame (←)" onClick={() => st().setTime(time - 1 / project.fps)}>
            <ChevronsLeft size={16} />
          </button>
          <button
            className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-black hover:scale-105"
            title="Play / Pause (Space)"
            onClick={() => st().setPlaying(!playing)}
          >
            {playing ? <Pause size={17} fill="black" /> : <Play size={17} fill="black" className="ml-0.5" />}
          </button>
          <button className="btn-icon" title="Next frame (→)" onClick={() => st().setTime(time + 1 / project.fps)}>
            <ChevronsRight size={16} />
          </button>
          <button className="btn-icon" title="End (End)" onClick={() => st().setTime(duration)}>
            <SkipForward size={16} />
          </button>
        </div>
        <div className="flex w-28 items-center gap-1">
          <button className={clsx("btn-icon", loop && "text-accent")} title="Loop playback" onClick={() => setLoop(!loop)}>
            <Repeat size={15} />
          </button>
          <button className={clsx("btn-icon", guides && "text-accent")} title="Guides & social safe zones" onClick={() => setGuides(!guides)}>
            <Grid3x3 size={15} />
          </button>
          <button className="btn-icon" title="Fullscreen preview" onClick={toggleFull}>
            <Maximize size={15} />
          </button>
        </div>
      </div>
      )}
    </div>
  );
}
