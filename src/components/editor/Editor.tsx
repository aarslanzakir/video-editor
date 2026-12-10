"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import clsx from "clsx";
import {
  ArrowLeft,
  Undo2,
  Redo2,
  Download,
  Image as ImageIcon,
  LayoutTemplate,
  Music,
  Type,
  Captions,
  Shuffle,
  Sparkles,
  Box,
  Mic,
  Bot,
  Cloud,
  CloudOff,
  Loader2,
  Check,
  Palette,
  Settings2,
  SlidersHorizontal,
  ChevronLeft,
  Scissors,
  Copy,
  Trash2,
  X,
} from "lucide-react";
import { useEditor, type PanelId, deleteClips, splitAt, duplicateClips } from "@/lib/store";
import type { MediaItem, Project } from "@/lib/types";
import { ASPECTS, projectDuration } from "@/lib/defaults";
import { setAspect } from "@/lib/actions";
import { ensureFontsLoaded } from "@/lib/fontRegistry";
import Preview from "./Preview";
import Timeline from "./Timeline";
import Inspector from "./Inspector";
import MediaPanel from "./panels/MediaPanel";
import TemplatesPanel from "./panels/TemplatesPanel";
import AudioPanel from "./panels/AudioPanel";
import TextPanel from "./panels/TextPanel";
import CaptionsPanel from "./panels/CaptionsPanel";
import TransitionsPanel from "./panels/TransitionsPanel";
import EffectsPanel from "./panels/EffectsPanel";
import ThreePanel from "./panels/ThreePanel";
import VoiceoverPanel from "./panels/VoiceoverPanel";
import AssistantPanel from "./panels/AssistantPanel";
import ExportPanel from "./panels/ExportPanel";
import DesignPanel from "./panels/DesignPanel";
import QuickAdWizard from "./QuickAdWizard";
import DesignEditor from "../design/DesignEditor";
import { BottomSheet, useIsMobile, useMediaQuery } from "../ui";

const NAV: { id: PanelId; label: string; icon: typeof ImageIcon }[] = [
  { id: "media", label: "Media", icon: ImageIcon },
  { id: "templates", label: "Templates", icon: LayoutTemplate },
  { id: "design", label: "Design", icon: Palette },
  { id: "audio", label: "Audio", icon: Music },
  { id: "text", label: "Text", icon: Type },
  { id: "captions", label: "Captions", icon: Captions },
  { id: "transitions", label: "Transitions", icon: Shuffle },
  { id: "effects", label: "Effects", icon: Sparkles },
  { id: "three", label: "3D", icon: Box },
  { id: "voiceover", label: "Voiceover", icon: Mic },
  { id: "assistant", label: "AI Assist", icon: Bot },
  { id: "export", label: "Export", icon: Download },
];

const PANELS: Record<PanelId, () => React.ReactElement> = {
  media: MediaPanel,
  templates: TemplatesPanel,
  audio: AudioPanel,
  text: TextPanel,
  captions: CaptionsPanel,
  transitions: TransitionsPanel,
  effects: EffectsPanel,
  three: ThreePanel,
  voiceover: VoiceoverPanel,
  assistant: AssistantPanel,
  export: ExportPanel,
  design: DesignPanel,
};

/** phone bottom bar height (h-16 + border), kept clear by the bottom sheets so the bar stays usable */
const NAV_H = "calc(65px + env(safe-area-inset-bottom))";

const backupKey = (id: string) => `reels-backup-${id}`;

export default function Editor({ id }: { id: string }) {
  const router = useRouter();
  const project = useEditor((s) => s.project);
  const panel = useEditor((s) => s.panel);
  const designing = useEditor((s) => !!s.designing);
  const saveState = useEditor((s) => s.saveState);
  const past = useEditor((s) => s.past.length);
  const future = useEditor((s) => s.future.length);
  const toast = useEditor((s) => s.toast);
  const [error, setError] = useState<string | null>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // ---- load project + media library
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [pr, mr] = await Promise.all([fetch(`/api/projects/${id}`), fetch("/api/media")]);
        if (!pr.ok) throw new Error("Project not found");
        let p: Project = await pr.json();
        const media: MediaItem[] = await mr.json();
        // crash recovery: prefer a newer local backup
        try {
          const b = localStorage.getItem(backupKey(id));
          if (b) {
            const bp: Project = JSON.parse(b);
            if (bp.updatedAt > p.updatedAt + 1000) {
              p = bp;
              setTimeout(() => useEditor.getState().notify("Recovered unsaved changes from your last session", "ok"), 300);
            }
          }
        } catch {}
        if (cancelled) return;
        useEditor.getState().setMedia(media);
        useEditor.getState().setProject(p);
        const tpl = new URLSearchParams(window.location.search).get("template");
        if (tpl) {
          useEditor.setState({ templateRequest: tpl, panel: "templates" });
          window.history.replaceState(null, "", `/editor/${id}`);
        }
        await ensureFontsLoaded();
      } catch (e) {
        setError((e as Error).message);
      }
    })();
    return () => {
      cancelled = true;
      useEditor.setState({ project: null, playing: false });
    };
  }, [id]);

  // ---- auto-save (debounced) + local backup
  useEffect(() => {
    return useEditor.subscribe((s, prev) => {
      if (!s.project || s.project === prev.project || s.saveState !== "dirty") return;
      try {
        localStorage.setItem(backupKey(s.project.id), JSON.stringify(s.project));
      } catch {}
      if (saveTimer.current) clearTimeout(saveTimer.current);
      saveTimer.current = setTimeout(() => void save(), 1200);
    });
  }, []);

  async function save() {
    const st = useEditor.getState();
    const p = st.project;
    if (!p) return;
    st.setSaveState("saving");
    try {
      const c = (window as any).__previewCanvas as HTMLCanvasElement | undefined;
      let thumbnail: string | undefined;
      if (c && c.width) {
        const t = document.createElement("canvas");
        const s = 240 / Math.max(c.width, c.height);
        t.width = Math.round(c.width * s);
        t.height = Math.round(c.height * s);
        t.getContext("2d")!.drawImage(c, 0, 0, t.width, t.height);
        thumbnail = t.toDataURL("image/jpeg", 0.7);
      }
      const r = await fetch(`/api/projects/${p.id}`, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ...p, thumbnail }),
      });
      if (!r.ok) throw new Error();
      if (useEditor.getState().project === p) {
        useEditor.getState().setSaveState("saved");
        localStorage.removeItem(backupKey(p.id));
      }
    } catch {
      useEditor.getState().setSaveState("error");
    }
  }

  // ---- warn before leaving with unsaved changes
  useEffect(() => {
    const h = (e: BeforeUnloadEvent) => {
      const s = useEditor.getState();
      if (s.saveState !== "saved" || s.exporting) e.preventDefault();
    };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, []);

  // ---- keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || (e.target as HTMLElement)?.isContentEditable) return;
      const st = useEditor.getState();
      if (!st.project) return;
      const mod = e.ctrlKey || e.metaKey;
      const fps = st.project.fps || 30;
      if (e.code === "Space") {
        e.preventDefault();
        st.setPlaying(!st.playing);
      } else if (mod && e.key.toLowerCase() === "z") {
        e.preventDefault();
        e.shiftKey ? st.redo() : st.undo();
      } else if (mod && e.key.toLowerCase() === "y") {
        e.preventDefault();
        st.redo();
      } else if (mod && e.key.toLowerCase() === "s") {
        e.preventDefault();
        void save();
      } else if (mod && e.key.toLowerCase() === "d") {
        e.preventDefault();
        duplicateClips(st.selected);
      } else if (mod && e.key.toLowerCase() === "a") {
        e.preventDefault();
        st.select(st.project.clips.map((c) => c.id));
      } else if (e.key === "Delete" || e.key === "Backspace") {
        deleteClips(st.selected);
      } else if (e.key.toLowerCase() === "s" || (mod && e.key.toLowerCase() === "b")) {
        e.preventDefault();
        splitAt(st.time, st.selected);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        st.setTime(st.time - (e.shiftKey ? 1 : 1 / fps));
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        st.setTime(st.time + (e.shiftKey ? 1 : 1 / fps));
      } else if (e.key === "Home") st.setTime(0);
      else if (e.key === "End") st.setTime(projectDuration(st.project));
      else if (e.key === "=" || e.key === "+") st.setZoom(st.pxPerSec * 1.25);
      else if (e.key === "-") st.setZoom(st.pxPerSec / 1.25);
      else if (e.key === "Escape") st.select([]);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // ---- toast auto hide
  const [visibleToast, setVisibleToast] = useState<typeof toast>(null);
  useEffect(() => {
    if (!toast) return;
    setVisibleToast(toast);
    const t = setTimeout(() => setVisibleToast(null), toast.kind === "error" ? 6000 : 3500);
    return () => clearTimeout(t);
  }, [toast]);

  // ---- responsive layout state
  const isMobile = useIsMobile();
  const isDesktop = useMediaQuery("(min-width: 1280px)");
  const selected = useEditor((s) => s.selected);
  /** phone: which bottom sheet is open */
  const [sheet, setSheet] = useState<"panel" | "inspector" | null>(null);
  /** tablet: right inspector drawer */
  const [inspOpen, setInspOpen] = useState(false);
  /** "Make an ad in 1 minute" wizard (opened from the home page with ?quick=1 or the Quick ad button) */
  const [quick, setQuick] = useState(false);
  const loaded = !!project;
  useEffect(() => {
    if (!loaded || !new URLSearchParams(window.location.search).has("quick")) return;
    setQuick(true);
    window.history.replaceState(null, "", window.location.pathname);
  }, [loaded]);
  const wizard = quick && <QuickAdWizard onClose={() => setQuick(false)} />;
  const isMobileRef = useRef(isMobile);
  isMobileRef.current = isMobile;
  // a panel requested from elsewhere (Export button, template link, AI assistant…) opens its sheet on phones
  useEffect(
    () =>
      useEditor.subscribe((s, prev) => {
        if (s.panel !== prev.panel && isMobileRef.current) setSheet("panel");
      }),
    [],
  );
  useEffect(() => {
    if (!isMobile) setSheet(null);
  }, [isMobile]);

  if (error)
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3">
        <p>{error}</p>
        <button className="btn-ghost" onClick={() => router.push("/")}>
          Back to projects
        </button>
      </div>
    );
  if (!project)
    return (
      <div className="flex h-full items-center justify-center text-muted">
        <Loader2 className="mr-2 animate-spin" /> Loading studio…
      </div>
    );

  const Panel = PANELS[panel];
  const aspectId = ASPECTS.find((a) => a.width === project.width && a.height === project.height)?.id || "custom";

  const saveStatus = (
    <span className="flex items-center gap-1 text-xs text-muted">
      {saveState === "saved" && (
        <>
          <Check size={13} /> <span className={clsx(isMobile && "sr-only")}>Saved</span>
        </>
      )}
      {saveState === "saving" && (
        <>
          <Loader2 size={13} className="animate-spin" /> <span className={clsx(isMobile && "sr-only")}>Saving…</span>
        </>
      )}
      {saveState === "dirty" && (
        <>
          <Cloud size={13} /> <span className={clsx(isMobile && "sr-only")}>Unsaved</span>
        </>
      )}
      {saveState === "error" && (
        <button className="flex items-center gap-1 text-red-400" onClick={() => void save()}>
          <CloudOff size={13} /> {isMobile ? "Retry" : "Save failed – retry"}
        </button>
      )}
    </span>
  );
  const aspectSelect = (cls = "field w-auto") => (
    <select className={cls} value={aspectId} onChange={(e) => setAspect(e.target.value)} title="Canvas aspect ratio">
      {ASPECTS.map((a) => (
        <option key={a.id} value={a.id}>
          {a.label}
        </option>
      ))}
      {aspectId === "custom" && <option value="custom">Custom</option>}
    </select>
  );
  const toastEl = visibleToast && (
    <div
      key={visibleToast.id}
      className={clsx(
        "fixed left-1/2 z-[60] -translate-x-1/2 rounded-lg px-4 py-2 text-sm shadow-xl",
        isMobile ? "bottom-[calc(84px+env(safe-area-inset-bottom))] w-max max-w-[calc(100vw-24px)] text-center" : "bottom-6",
        visibleToast.kind === "error" ? "bg-red-600" : visibleToast.kind === "ok" ? "bg-emerald-600" : "bg-panel2 ring-1 ring-line",
      )}
    >
      {visibleToast.msg}
    </div>
  );

  // ======================================================================= phone
  if (isMobile) {
    const navLabel = NAV.find((n) => n.id === panel)?.label;
    const selClip = selected.length === 1 ? project.clips.find((c) => c.id === selected[0]) : undefined;
    const openPanel = (id: PanelId) => {
      if (sheet === "panel" && panel === id) return setSheet(null);
      useEditor.getState().setPanel(id);
      setSheet("panel");
    };
    const st = useEditor.getState;
    return (
      <div className="pt-safe flex h-full flex-col">
        {designing && <DesignEditor />}
        {wizard}
        <header className="flex h-14 shrink-0 items-center gap-0.5 border-b border-line bg-panel px-1">
          <button className="btn-icon h-10 w-10 shrink-0" title="Projects" aria-label="Back to projects" onClick={() => router.push("/")}>
            <ArrowLeft size={20} />
          </button>
          <div className="flex min-w-0 flex-1 items-center gap-1">
            <input
              className="min-w-0 flex-1 truncate rounded bg-transparent px-1.5 py-1 font-semibold outline-none focus:bg-panel2"
              value={project.name}
              aria-label="Project name"
              onChange={(e) => useEditor.getState().mutate((d) => void (d.name = e.target.value), false)}
            />
            {saveStatus}
          </div>
          <button className="btn-icon h-10 w-10 shrink-0" title="Undo" aria-label="Undo" disabled={!past} onClick={() => st().undo()}>
            <Undo2 size={19} />
          </button>
          <button className="btn-icon h-10 w-10 shrink-0" title="Redo" aria-label="Redo" disabled={!future} onClick={() => st().redo()}>
            <Redo2 size={19} />
          </button>
          <button className="btn-icon h-10 w-10 shrink-0 text-amber-300" title="Quick ad wizard" aria-label="Quick ad wizard" onClick={() => setQuick(true)}>
            <Sparkles size={19} />
          </button>
          <button className="btn-icon h-10 w-10 shrink-0" title="Project settings" aria-label="Project settings" onClick={() => (st().select([]), setSheet("inspector"))}>
            <Settings2 size={19} />
          </button>
          <button className="btn-primary ml-1 h-10 shrink-0 px-3" onClick={() => openPanel("export")}>
            <Download size={16} /> Export
          </button>
        </header>

        <div className="min-h-0 flex-1">
          <Preview />
        </div>
        <div className="h-[clamp(190px,32dvh,300px)] shrink-0 border-t border-line bg-panel">
          <Timeline />
        </div>

        {/* bottom bar: tools, or clip actions while clips are selected */}
        <nav className="pb-safe shrink-0 border-t border-line bg-panel">
          {selected.length ? (
            <div className="flex h-16 items-stretch gap-1 px-1.5 py-1.5">
              <button className="flex w-14 shrink-0 flex-col items-center justify-center gap-0.5 rounded-lg text-[11px] text-muted active:bg-panel2" onClick={() => (st().select([]), sheet === "inspector" && setSheet(null))}>
                <ChevronLeft size={22} /> Done
              </button>
              <button className="btn-primary min-w-0 flex-1 text-base" onClick={() => setSheet(sheet === "inspector" ? null : "inspector")}>
                <SlidersHorizontal size={18} />
                <span className="truncate">{selClip ? `Edit ${CLIP_NOUN[selClip.type] || "clip"}` : `${selected.length} selected`}</span>
              </button>
              {(
                [
                  ["Split", Scissors, () => splitAt(st().time, st().selected)],
                  ["Copy", Copy, () => duplicateClips(st().selected)],
                  ["Delete", Trash2, () => deleteClips(st().selected)],
                ] as const
              ).map(([label, Icon, fn]) => (
                <button key={label} className="flex w-14 shrink-0 flex-col items-center justify-center gap-0.5 rounded-lg text-[11px] text-gray-300 active:bg-panel2" onClick={fn}>
                  <Icon size={20} className={label === "Delete" ? "text-red-400" : ""} /> {label}
                </button>
              ))}
            </div>
          ) : (
            <div className="no-scrollbar flex h-16 overflow-x-auto px-1">
              {NAV.map((n) => {
                const active = sheet === "panel" && panel === n.id;
                return (
                  <button
                    key={n.id}
                    onClick={() => openPanel(n.id)}
                    className={clsx(
                      "flex min-w-[68px] shrink-0 flex-col items-center justify-center gap-1 rounded-lg px-1 text-[11px]",
                      active ? "bg-accent/20 text-white" : "text-muted active:bg-panel2",
                    )}
                  >
                    <n.icon size={22} className={active ? "text-accent" : ""} />
                    {n.label}
                  </button>
                );
              })}
            </div>
          )}
        </nav>

        <BottomSheet open={sheet === "panel"} onClose={() => setSheet(null)} title={navLabel} bottom={NAV_H} autoHeight={panel !== "assistant"}>
          <Panel />
        </BottomSheet>
        <BottomSheet
          open={sheet === "inspector"}
          onClose={() => setSheet(null)}
          bottom={NAV_H}
          title={selClip ? `Edit ${CLIP_NOUN[selClip.type] || "clip"}` : selected.length > 1 ? "Selected clips" : "Project settings"}
        >
          {!selected.length && (
            <div className="border-b border-line px-3 py-3">
              <span className="label">Canvas size</span>
              {aspectSelect("field")}
            </div>
          )}
          <Inspector />
        </BottomSheet>
        {toastEl}
      </div>
    );
  }

  // ======================================================================= tablet / desktop
  return (
    <div className="flex h-full flex-col">
      {designing && <DesignEditor />}
      {wizard}
      {/* top bar */}
      <header className="flex h-12 shrink-0 items-center gap-2 border-b border-line bg-panel px-3">
        <button className="btn-icon" title="Projects" onClick={() => router.push("/")}>
          <ArrowLeft size={18} />
        </button>
        <input
          className="w-44 rounded bg-transparent px-2 py-1 text-sm font-semibold outline-none hover:bg-panel2 focus:bg-panel2 lg:w-64"
          value={project.name}
          onChange={(e) => useEditor.getState().mutate((d) => void (d.name = e.target.value), false)}
        />
        {saveStatus}
        <div className="mx-2 h-5 w-px bg-line" />
        <button className="btn-icon" title="Undo (Ctrl+Z)" disabled={!past} onClick={() => useEditor.getState().undo()}>
          <Undo2 size={17} />
        </button>
        <button className="btn-icon" title="Redo (Ctrl+Shift+Z)" disabled={!future} onClick={() => useEditor.getState().redo()}>
          <Redo2 size={17} />
        </button>
        <div className="flex-1" />
        {aspectSelect(isDesktop ? "field w-auto" : "field w-auto max-w-[190px]")}
        {!isDesktop && (
          <button className={clsx("btn-ghost shrink-0 whitespace-nowrap", inspOpen && "ring-1 ring-accent")} title="Show / hide clip settings" onClick={() => setInspOpen(!inspOpen)}>
            <SlidersHorizontal size={15} /> {selected.length ? "Edit clip" : "Settings"}
          </button>
        )}
        <button className="btn-ghost shrink-0 whitespace-nowrap text-amber-200" title="Make an ad step by step" onClick={() => setQuick(true)}>
          <Sparkles size={15} /> Quick ad
        </button>
        <button className="btn-primary" onClick={() => useEditor.getState().setPanel("export")}>
          <Download size={15} /> Export
        </button>
      </header>

      <div className="flex min-h-0 flex-1">
        {/* left nav */}
        <nav className="flex w-[68px] shrink-0 flex-col items-center gap-1 overflow-y-auto border-r border-line bg-panel py-2">
          {NAV.map((n) => (
            <button
              key={n.id}
              onClick={() => useEditor.getState().setPanel(n.id)}
              className={clsx(
                "flex w-14 flex-col items-center gap-1 rounded-lg py-2 text-[10px] transition",
                panel === n.id ? "bg-accent/20 text-white" : "text-muted hover:bg-panel2 hover:text-white",
              )}
            >
              <n.icon size={19} className={panel === n.id ? "text-accent" : ""} />
              {n.label}
            </button>
          ))}
        </nav>
        {/* left panel */}
        <aside className="w-[280px] shrink-0 overflow-y-auto border-r border-line bg-panel xl:w-[320px]">
          <Panel />
        </aside>
        {/* center + timeline */}
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="relative flex min-h-0 flex-1">
            <div className="min-w-0 flex-1">
              <Preview />
            </div>
            {isDesktop ? (
              <aside className="w-[300px] shrink-0 overflow-y-auto border-l border-line bg-panel">
                <Inspector />
              </aside>
            ) : (
              inspOpen && (
                <aside className="absolute inset-y-0 right-0 z-30 flex w-[300px] flex-col border-l border-line bg-panel shadow-2xl shadow-black/60">
                  <div className="flex h-9 shrink-0 items-center justify-between border-b border-line pl-3 pr-1 text-xs font-semibold uppercase tracking-wider text-muted">
                    Settings
                    <button className="btn-icon" title="Hide" onClick={() => setInspOpen(false)}>
                      <X size={16} />
                    </button>
                  </div>
                  <div className="min-h-0 flex-1 overflow-y-auto">
                    <Inspector />
                  </div>
                </aside>
              )
            )}
          </div>
          <div className="h-[290px] shrink-0 border-t border-line bg-panel">
            <Timeline />
          </div>
        </div>
      </div>

      {toastEl}
    </div>
  );
}

const CLIP_NOUN: Record<string, string> = {
  video: "video",
  image: "photo",
  audio: "audio",
  text: "text",
  three: "3D text",
  effect: "effect",
  caption: "captions",
};
