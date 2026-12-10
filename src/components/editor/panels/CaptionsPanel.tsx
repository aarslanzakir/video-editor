"use client";
import { useMemo, useState } from "react";
import clsx from "clsx";
import { Wand2, Loader2, FileText, Languages, Trash2 } from "lucide-react";
import type { Draft } from "immer";
import { useEditor, ensureTrack } from "@/lib/store";
import type { CaptionMode, CaptionStyle } from "@/lib/types";
import { WHISPER_MODELS, toSRT, type CaptionLanguage, redistributeWords, whisperUsesGPU, setWhisperGPU, webgpuAvailable } from "@/lib/captions";
import { transliterate, isUrduScript } from "@/lib/captions/romanUrdu";
import { generateCaptions, insertCaptionWords } from "@/lib/actions";
import { scriptToWords } from "@/lib/captions";
import { PanelHeader, Section, Select, Slider, ColorField, Progress, Toggle, fmtTime } from "../../ui";
import { TextStyleEditor } from "../Inspector";

const MODES: { value: CaptionMode; label: string }[] = [
  { value: "karaoke", label: "Karaoke (highlight spoken word)" },
  { value: "word-by-word", label: "Word by word (one at a time)" },
  { value: "highlight-box", label: "Highlight box" },
  { value: "bounce", label: "Bounce" },
  { value: "phrase", label: "Phrase (plain)" },
];

export default function CaptionsPanel() {
  const project = useEditor((s) => s.project)!;
  const [language, setLanguage] = useState<CaptionLanguage>("roman-urdu");
  const [model, setModel] = useState(WHISPER_MODELS[1].id);
  const [source, setSource] = useState("timeline");
  const [maxWords, setMaxWords] = useState(4);
  const [gpu, setGpu] = useState(() => whisperUsesGPU());
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [prog, setProg] = useState<number | undefined>();
  const [script, setScript] = useState("");
  const st = useEditor.getState;

  const capTrack = project.tracks.find((t) => t.kind === "caption");
  const style = capTrack?.captionStyle;
  const captions = useMemo(() => project.clips.filter((c) => c.type === "caption").sort((a, b) => a.start - b.start), [project.clips]);
  const audioClips = project.clips.filter((c) => c.type === "audio" || c.type === "video");

  async function run() {
    setBusy(true);
    setStatus("Starting…");
    try {
      const n = await generateCaptions({
        language,
        model,
        source,
        maxWords,
        replace: source === "timeline",
        onStatus: (m, p) => {
          setStatus(m);
          setProg(p);
        },
      });
      st().notify(`Captions created (${n} words)`, "ok");
    } catch (e) {
      setStatus("");
      st().notify((e as Error).message, "error");
    } finally {
      setBusy(false);
      setProg(undefined);
    }
  }

  const setStyle = (fn: (s: Draft<CaptionStyle>) => void, history = true) =>
    st().mutate((d) => {
      const tid = ensureTrack(d, "caption");
      const t = d.tracks.find((x) => x.id === tid)!;
      if (t.captionStyle) fn(t.captionStyle);
    }, history);

  function downloadSRT() {
    const blob = new Blob([toSRT(project)], { type: "text/plain" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${project.name.replace(/[^\w-]+/g, "_")}.srt`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  function romanizeAll() {
    st().mutate((d) => {
      for (const c of d.clips) {
        if (c.type !== "caption" || !c.words) continue;
        for (const w of c.words) if (isUrduScript(w.text)) {
          w.orig = w.text;
          w.text = transliterate(w.text);
        }
        c.text = c.words.map((w) => w.text).join(" ");
        c.name = c.text;
      }
      const t = d.tracks.find((x) => x.kind === "caption");
      if (t?.captionStyle) {
        t.captionStyle.rtl = false;
        if (t.captionStyle.text.font === "nastaliq") t.captionStyle.text.font = "montserrat";
      }
    });
  }

  function scriptCaptions() {
    const sel = project.clips.find((c) => st().selected.includes(c.id) && (c.type === "audio" || c.type === "video"));
    const start = sel ? sel.start : st().time;
    const dur = sel ? sel.duration : Math.max(2, script.split(/\s+/).length * 0.4);
    insertCaptionWords(scriptToWords(script, start, dur), maxWords, false);
    st().notify("Script placed as captions – fine-tune timing by selecting a caption", "ok");
  }

  return (
    <div>
      <PanelHeader title="Auto captions" sub="Whisper speech-to-text runs locally in your browser – free & private" />
      <div className="space-y-3 p-3">
        <Select
          label="Caption language"
          value={language}
          options={[
            { value: "roman-urdu", label: "Roman Urdu (Assalam o Alaikum…)" },
            { value: "urdu", label: "Urdu script (اردو)" },
            { value: "english", label: "English" },
            { value: "auto", label: "Auto-detect (keep original script)" },
          ]}
          onChange={setLanguage}
        />
        <Select label="Whisper model" value={model} options={WHISPER_MODELS.map((m) => ({ value: m.id, label: m.label }))} onChange={setModel} />
        {webgpuAvailable() && (
          <div>
            <Toggle
              label="Use GPU (WebGPU)"
              checked={gpu}
              onChange={(v) => {
                setGpu(v);
                setWhisperGPU(v);
              }}
            />
            <p className="mt-1 text-[11px] text-muted">Off = multi-threaded CPU, usually faster on laptops. Try GPU if you have a dedicated graphics card.</p>
          </div>
        )}
        <Select
          label="Audio source"
          value={source}
          options={[{ value: "timeline", label: "Whole timeline (all audio)" }, ...audioClips.map((c) => ({ value: c.id, label: `${c.type === "audio" ? "🎤" : "🎬"} ${c.name} @ ${fmtTime(c.start)}` }))]}
          onChange={setSource}
        />
        <Slider label="Words per caption" min={1} max={10} value={maxWords} onChange={setMaxWords} />
        <button className="btn-primary w-full py-2.5" disabled={busy} onClick={() => void run()}>
          {busy ? <Loader2 size={16} className="animate-spin" /> : <Wand2 size={16} />} {busy ? "Working…" : "Generate captions"}
        </button>
        {(busy || status) && <Progress value={prog ?? (busy ? 0.5 : 1)} label={status} />}
        <p className="text-[11px] leading-relaxed text-muted">
          First run downloads the model once (cached afterwards, works offline). Roman Urdu: Whisper transcribes Urdu, then a built-in transliterator converts it to
          Roman Urdu. Corrections you make are learned for next time.
        </p>
      </div>

      {style && (
        <>
          <Section title="Caption style">
            <Select label="Animation" value={style.mode} options={MODES} onChange={(v) => setStyle((s) => void (s.mode = v))} />
            <div className="grid grid-cols-2 gap-2">
              <ColorField label="Highlight" value={style.highlightColor} onChange={(v) => setStyle((s) => void (s.highlightColor = v), false)} />
              <ColorField label="Box color" value={style.highlightBg} onChange={(v) => setStyle((s) => void (s.highlightBg = v), false)} />
            </div>
            <Slider label="Vertical position" min={0.1} max={0.95} step={0.01} value={style.position} format={(v) => Math.round(v * 100) + "%"} onStart={() => st().checkpoint()} onChange={(v) => setStyle((s) => void (s.position = v), false)} />
            <div className="grid grid-cols-3 gap-1">
              {[
                ["Top", 0.2],
                ["Middle", 0.5],
                ["Bottom", 0.72],
              ].map(([l, v]) => (
                <button key={l} className={clsx("btn-ghost py-1 text-xs", Math.abs(style.position - (v as number)) < 0.01 && "ring-1 ring-accent")} onClick={() => setStyle((s) => void (s.position = v as number))}>
                  {l}
                </button>
              ))}
            </div>
            <label className="flex items-center gap-2 text-xs">
              <input type="checkbox" checked={style.rtl} onChange={(e) => setStyle((s) => void (s.rtl = e.target.checked))} /> Right-to-left (Urdu script)
            </label>
          </Section>
          <TextStyleEditor style={style.text} begin={() => st().checkpoint()} onChange={(fn, h) => setStyle((s) => fn(s.text), h)} />
        </>
      )}

      <Section title={`Captions (${captions.length})`} right={captions.length ? <span className="text-[10px] normal-case text-muted">click to jump</span> : undefined}>
        <div className="flex flex-wrap gap-1.5">
          <button className="btn-ghost py-1 text-xs" disabled={!captions.length} onClick={downloadSRT}>
            <FileText size={12} /> Export .srt
          </button>
          <button className="btn-ghost py-1 text-xs" disabled={!captions.some((c) => isUrduScript(c.text || ""))} onClick={romanizeAll}>
            <Languages size={12} /> Urdu → Roman
          </button>
          <button
            className="btn-ghost py-1 text-xs"
            disabled={!captions.length}
            onClick={() => confirm("Remove all captions?") && st().mutate((d) => void (d.clips = d.clips.filter((c) => c.type !== "caption")))}
          >
            <Trash2 size={12} /> Clear
          </button>
        </div>
        <div className="max-h-80 space-y-1 overflow-y-auto">
          {captions.map((c) => (
            <div key={c.id} className={clsx("rounded border p-1.5", st().selected.includes(c.id) ? "border-accent" : "border-line")}>
              <button
                className="mb-1 font-mono text-[10px] text-muted hover:text-white"
                onClick={() => {
                  st().setTime(c.start + 0.01);
                  st().select([c.id]);
                }}
              >
                {fmtTime(c.start)} → {fmtTime(c.start + c.duration)}
              </button>
              <input
                dir="auto"
                className="field py-1 text-xs"
                defaultValue={c.text}
                key={c.id + c.text}
                onBlur={(e) => {
                  const v = e.target.value.trim();
                  if (v === c.text) return;
                  st().mutate((d) => {
                    const x = d.clips.find((k) => k.id === c.id)!;
                    const parts = v.split(/\s+/);
                    x.words = x.words && x.words.length === parts.length ? x.words.map((w, i) => ({ ...w, text: parts[i] })) : redistributeWords(v, x.duration);
                    x.text = v;
                    x.name = v;
                  });
                }}
              />
            </div>
          ))}
        </div>
      </Section>

      <Section title="Captions from a script" defaultOpen={false}>
        <textarea dir="auto" className="field min-h-[80px]" placeholder="Paste your script… (spread across the selected audio clip, or from the playhead)" value={script} onChange={(e) => setScript(e.target.value)} />
        <button className="btn-ghost w-full text-xs" disabled={!script.trim()} onClick={scriptCaptions}>
          Place script as captions
        </button>
      </Section>
    </div>
  );
}
