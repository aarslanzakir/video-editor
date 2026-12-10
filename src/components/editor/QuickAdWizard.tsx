"use client";
// "Make an ad in 1 minute": a step-by-step wizard that builds a finished reel from the user's
// business details, photos (or free printing-press stock), a voice and an end screen.
import { useEffect, useRef, useState } from "react";
import clsx from "clsx";
import { X, ArrowLeft, ArrowRight, Check, Loader2, Mic, Square, Upload, Printer, Sparkles, Volume2, Wand2, Play } from "lucide-react";
import { useEditor } from "@/lib/store";
import type { MediaItem } from "@/lib/types";
import { TEMPLATES, applyTemplate, type TemplateDef } from "@/lib/templates";
import { probeAndSave, uploadFile, placeVoiceover, generateCaptions } from "@/lib/actions";
import { pickWhisperModel } from "@/lib/captions";
import { projectDuration } from "@/lib/defaults";
import { DESIGN_TEMPLATES, loadBrand, saveBrand, type Brand } from "@/lib/design/templates";
import { saveDesign, placeDesign } from "@/lib/design/actions";
import { importStock, loadStock, stockUrl, type StockEntry } from "@/lib/stock";
import type { VoiceCharacter } from "@/lib/voices";
import { VideoTemplateThumb } from "./VideoTemplateThumb";
import { BROWSER_STORAGE } from "@/components/StorageGate";

type VoiceMode = "ai" | "record" | "none";
const STEPS = ["Business", "Photos", "Style", "Voice", "Finish"] as const;

const defaultScript = (b: Brand) =>
  `Assalam o alaikum! Kya aap ko flex, visiting cards ya shadi cards chahiye? ${b.business} mein har qisam ki printing, behtareen quality aur munasib qeemat par. Abhi call karein: ${b.phone}.`;

export default function QuickAdWizard({ onClose }: { onClose: () => void }) {
  const project = useEditor((s) => s.project)!;
  const [step, setStep] = useState(0);
  const [brand, setBrand] = useState<Brand>(() => loadBrand());
  // photos
  const [stock, setStock] = useState<StockEntry[]>([]);
  const [pickedStock, setPickedStock] = useState<string[]>([]);
  const [own, setOwn] = useState<MediaItem[]>([]);
  const [uploading, setUploading] = useState(0);
  // style
  const [tplId, setTplId] = useState("print-promo");
  const tpl = TEMPLATES.find((t) => t.id === tplId)!;
  const [lines, setLines] = useState("");
  // voice
  const [voiceMode, setVoiceMode] = useState<VoiceMode>("ai");
  const [characters, setCharacters] = useState<VoiceCharacter[]>([]);
  const [character, setCharacter] = useState("announcer");
  const [script, setScript] = useState("");
  const [recording, setRecording] = useState<MediaItem | null>(null);
  const [captions, setCaptions] = useState(true);
  const [endScreen, setEndScreen] = useState(true);
  // run
  const [log, setLog] = useState<{ msg: string; done: boolean }[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [finished, setFinished] = useState(false);
  const running = log.length > 0 && !finished && !error;

  useEffect(() => {
    void loadStock().then((s) => {
      const imgs = s.filter((x) => x.kind === "image");
      setStock(s);
      // start with the photos that suit the default style, best first
      const parts = TEMPLATES.find((t) => t.id === "print-promo")?.stock || [];
      const best = parts.map((part) => imgs.find((x) => x.file.toLowerCase().includes(part.toLowerCase()))).filter((x): x is StockEntry => !!x);
      setPickedStock((best.length ? best : imgs.slice(0, 5)).map((x) => x.file));
    });
    fetch("/api/tts/status")
      .then((r) => r.json())
      .then((s) => {
        const ch: VoiceCharacter[] = s.piper?.available ? s.piper.characters || [] : [];
        setCharacters(ch);
        if (!ch.length) setVoiceMode("record");
        else if (!ch.some((c) => c.id === "announcer")) setCharacter(ch[0].id);
      })
      .catch(() => setVoiceMode("record"));
  }, []);
  useEffect(() => {
    setLines(tpl.fields.find((f) => f.key === "lines" || f.key === "price")?.default || "");
  }, [tpl]);

  const [logoBusy, setLogoBusy] = useState(false);
  const logoUrl = brand.logoId ? `/api/media/${brand.logoId}` : "";
  async function addLogo(f: File) {
    setLogoBusy(true);
    try {
      const m = await uploadFile(f);
      useEditor.getState().upsertMedia(m);
      setBrand((br) => ({ ...br, logoId: m.id }));
    } catch (e) {
      useEditor.getState().notify((e as Error).message, "error");
    } finally {
      setLogoBusy(false);
    }
  }
  const photoCount = pickedStock.length + own.length;
  const canNext = [!!(brand.business.trim() && brand.phone.trim()), photoCount > 0, true, true, true][step];

  async function addOwn(files: FileList) {
    setUploading((n) => n + files.length);
    for (const f of Array.from(files)) {
      try {
        const m = await uploadFile(f);
        useEditor.getState().upsertMedia(m);
        setOwn((o) => [...o, m]);
      } catch (e) {
        useEditor.getState().notify((e as Error).message, "error");
      } finally {
        setUploading((n) => n - 1);
      }
    }
  }

  async function make() {
    setError(null);
    setFinished(false);
    const steps: { msg: string; done: boolean }[] = [];
    const say = (msg: string) => {
      if (steps.length) steps[steps.length - 1].done = true;
      steps.push({ msg, done: false });
      setLog([...steps]);
    };
    try {
      saveBrand(brand);
      const st = useEditor.getState();
      if (st.project!.clips.length && !confirm("This replaces what is on the timeline now (you can undo with Ctrl+Z). Continue?")) return;

      say("Preparing your photos…");
      const visual: MediaItem[] = [];
      for (const file of pickedStock) {
        const s = stock.find((x) => x.file === file);
        if (s) visual.push(await importStock(s));
      }
      visual.push(...own);

      let voice: MediaItem | null = null;
      const text = (script || defaultScript(brand)).trim();
      if (voiceMode === "ai" && text) {
        say("Speaking your script (Urdu AI voice)…");
        const r = await fetch("/api/tts/piper", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text, character, speed: 1 }) });
        const j = await r.json();
        if (!r.ok) throw new Error(j.error || "Voice generation failed");
        voice = j.media.duration ? j.media : await probeAndSave(j.media);
        useEditor.getState().upsertMedia(voice!);
      } else if (voiceMode === "record" && recording) voice = recording;

      say("Building the video…");
      const fields: Record<string, string> = Object.fromEntries(tpl.fields.map((f) => [f.key, f.default]));
      for (const f of tpl.fields) {
        if (f.key === "brand") fields.brand = brand.business;
        if (f.key === "cta") fields.cta = `Abhi call karein: ${brand.phone}`;
        if (f.key === "lines" || f.key === "price") fields[f.key] = lines;
      }
      // stretch the photos so the video is at least as long as the voice
      const fixed = (tpl.intro?.duration || 0) + (tpl.outro?.duration || 0);
      const slide = voice ? Math.min(8, Math.max(tpl.slide, (voice.duration - fixed + 0.5) / Math.max(1, visual.length))) : tpl.slide;
      const def: TemplateDef = { ...tpl, slide };
      useEditor.getState().mutate((d) => applyTemplate(d, def, visual, fields));

      if (endScreen) {
        say("Making your contact end screen…");
        const p = useEditor.getState().project!;
        const card = DESIGN_TEMPLATES.find((t) => t.id === "logo-poster")!;
        const m = await saveDesign(card.build(p.width, p.height, brand));
        placeDesign(m, "outro", { duration: 4, mode: "insert" });
      }

      if (voice) {
        const clipId = placeVoiceover(voice, 0);
        if (captions) {
          say("Writing captions from the voice (Roman Urdu)…");
          await generateCaptions({
            language: "roman-urdu",
            model: await pickWhisperModel("roman-urdu"),
            source: clipId,
            maxWords: 4,
            mode: "karaoke",
            replace: true,
            script: voiceMode === "ai" ? text : undefined,
            onStatus: (msg) => {
              steps[steps.length - 1].msg = `Captions: ${msg}`;
              setLog([...steps]);
            },
          });
        }
      }
      if (steps.length) steps[steps.length - 1].done = true;
      setLog([...steps]);
      useEditor.getState().setTime(0);
      useEditor.getState().select([]);
      setFinished(true);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  const input = "field text-base";
  return (
    <div className="fixed inset-0 z-50 flex items-stretch justify-center bg-black/70 sm:items-center sm:p-4">
      <div className="flex max-h-full w-full flex-col bg-panel sm:max-h-[92vh] sm:max-w-xl sm:rounded-2xl sm:border sm:border-line">
        {/* header */}
        <div className="flex items-center gap-2 border-b border-line px-4 py-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
          <Sparkles size={18} className="text-accent" />
          <div className="flex-1">
            <div className="text-sm font-semibold">Make an ad in 1 minute</div>
            <div className="text-[11px] text-muted">
              Step {step + 1} of {STEPS.length} · {STEPS[step]}
            </div>
          </div>
          <button className="btn-icon h-10 w-10" onClick={onClose} disabled={running} title="Close">
            <X size={18} />
          </button>
        </div>
        <div className="flex gap-1 px-4 pt-3">
          {STEPS.map((s, i) => (
            <div key={s} className={clsx("h-1.5 flex-1 rounded-full", i <= step ? "bg-accent" : "bg-line")} />
          ))}
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
          {step === 0 && (
            <>
              <h3 className="text-lg font-semibold">Your business</h3>
              <p className="text-sm text-muted">Used for the title, the end screen and the voice script. Saved for next time.</p>
              <div className="flex items-center gap-3 rounded-lg bg-panel2 p-3">
                <div className="checker h-16 w-16 shrink-0 overflow-hidden rounded-full">
                  {logoUrl && <img src={logoUrl} alt="Logo" className="h-full w-full object-contain" />}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium">Logo (optional)</div>
                  <div className="text-xs text-muted">Shown big on the end screen</div>
                </div>
                <label className="btn-ghost cursor-pointer">
                  {logoBusy ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />} {brand.logoId ? "Change" : "Add logo"}
                  <input type="file" accept="image/*" className="hidden" onChange={(e) => e.target.files?.[0] && void addLogo(e.target.files[0])} />
                </label>
              </div>
              {(
                [
                  ["business", "Business name", "Pak Printing Press"],
                  ["phone", "Phone number", "0300 1234567"],
                  ["whatsapp", "WhatsApp (optional)", "0300 1234567"],
                  ["address", "Address", "Main Bazaar, City"],
                  ["tagline", "Tagline", "Har qisam ki printing"],
                ] as [keyof Brand, string, string][]
              ).map(([k, label, ph]) => (
                <label key={k} className="block">
                  <span className="label">{label}</span>
                  <input className={input} placeholder={ph} value={(brand[k] as string) || ""} onChange={(e) => setBrand({ ...brand, [k]: e.target.value })} inputMode={k === "phone" || k === "whatsapp" ? "tel" : undefined} />
                </label>
              ))}
            </>
          )}

          {step === 1 && (
            <>
              <h3 className="text-lg font-semibold">Pictures for your ad</h3>
              <p className="text-sm text-muted">Tap to choose. Add your own shop photos or videos for the best result.</p>
              <label className="btn-primary w-full cursor-pointer justify-center py-3">
                {uploading ? <Loader2 size={16} className="animate-spin" /> : <Upload size={16} />} Add my photos / videos
                <input type="file" multiple accept="image/*,video/*" className="hidden" onChange={(e) => e.target.files && void addOwn(e.target.files)} />
              </label>
              {own.length > 0 && (
                <div className="grid grid-cols-4 gap-1.5">
                  {own.map((m) => (
                    <button key={m.id} className="relative aspect-square overflow-hidden rounded border-2 border-accent" onClick={() => setOwn((o) => o.filter((x) => x.id !== m.id))} title="Remove">
                      {m.thumbnail && <img src={m.thumbnail} alt="" className="h-full w-full object-cover" />}
                      <Check size={14} className="absolute right-1 top-1 rounded-full bg-accent p-0.5" />
                    </button>
                  ))}
                </div>
              )}
              {stock.length > 0 && (
                <>
                  <div className="label flex items-center gap-1">
                    <Printer size={12} /> Free printing-press photos
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {stock
                      .filter((s) => s.kind === "image")
                      .map((s) => {
                        const on = pickedStock.includes(s.file);
                        return (
                          <button
                            key={s.file}
                            onClick={() => setPickedStock((p) => (on ? p.filter((x) => x !== s.file) : [...p, s.file]))}
                            className={clsx("relative aspect-[4/5] overflow-hidden rounded border-2", on ? "border-accent" : "border-transparent opacity-60")}
                          >
                            <img src={stockUrl(s)} alt={s.name} loading="lazy" className="h-full w-full object-cover" />
                            {on && <Check size={16} className="absolute right-1 top-1 rounded-full bg-accent p-0.5" />}
                          </button>
                        );
                      })}
                  </div>
                </>
              )}
              <p className="text-xs text-muted">{photoCount} selected</p>
            </>
          )}

          {step === 2 && (
            <>
              <h3 className="text-lg font-semibold">Choose a style</h3>
              <div className="grid grid-cols-3 gap-2">
                {TEMPLATES.filter((t) => t.category === "Printing" || ["business", "product", "news"].includes(t.id)).map((t) => (
                  <button key={t.id} onClick={() => setTplId(t.id)} className={clsx("overflow-hidden rounded-lg border-2 text-left", tplId === t.id ? "border-accent" : "border-line")}>
                    <VideoTemplateThumb t={t} width={project.width} height={project.height} px={220} />
                    <div className="truncate px-1.5 py-1 text-[11px]">{t.name}</div>
                  </button>
                ))}
              </div>
              {tpl.fields.some((f) => f.key === "lines" || f.key === "price") && (
                <label className="block">
                  <span className="label">{tpl.fields.find((f) => f.key === "lines" || f.key === "price")!.label}</span>
                  <textarea dir="auto" className="field min-h-[96px] text-base" value={lines} onChange={(e) => setLines(e.target.value)} />
                </label>
              )}
            </>
          )}

          {step === 3 && (
            <>
              <h3 className="text-lg font-semibold">Voice</h3>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    ["ai", "AI Urdu voice", Volume2],
                    ["record", "My own voice", Mic],
                    ["none", "No voice", X],
                  ] as [VoiceMode, string, typeof Mic][]
                ).map(([k, label, Icon]) => (
                  <button
                    key={k}
                    disabled={k === "ai" && !characters.length}
                    onClick={() => setVoiceMode(k)}
                    className={clsx("flex flex-col items-center gap-1 rounded-lg border-2 p-3 text-xs disabled:opacity-40", voiceMode === k ? "border-accent bg-accent/10" : "border-line")}
                  >
                    <Icon size={20} />
                    {label}
                  </button>
                ))}
              </div>
              {!characters.length && (
                <p className="text-xs text-muted">
                  {BROWSER_STORAGE
                    ? "The free Urdu AI voices run on the self-hosted version (on your own computer). Here you can record your own voice or upload a recording."
                    : "AI voices need Piper installed (npm run setup:piper). You can still record your own voice."}
                </p>
              )}
              {voiceMode === "ai" && (
                <>
                  <div className="grid grid-cols-2 gap-2">
                    {characters.map((c) => (
                      <VoiceCard key={c.id} c={c} active={character === c.id} onPick={() => setCharacter(c.id)} />
                    ))}
                  </div>
                  <label className="block">
                    <span className="label">What should the voice say? (Roman Urdu or Urdu)</span>
                    <textarea dir="auto" className="field min-h-[120px] text-base" value={script || defaultScript(brand)} onChange={(e) => setScript(e.target.value)} />
                  </label>
                </>
              )}
              {voiceMode === "record" && <WizardRecorder value={recording} onChange={setRecording} />}
              {voiceMode !== "none" && (
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" className="h-5 w-5" checked={captions} onChange={(e) => setCaptions(e.target.checked)} /> Add Roman Urdu captions from the voice
                </label>
              )}
            </>
          )}

          {step === 4 && (
            <>
              <h3 className="text-lg font-semibold">Finish</h3>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" className="h-5 w-5" checked={endScreen} onChange={(e) => setEndScreen(e.target.checked)} /> Add an end screen with my phone & address
              </label>
              <ul className="space-y-1 rounded-lg bg-panel2 p-3 text-sm text-muted">
                <li>• {photoCount} photos/videos · style “{tpl.name}”</li>
                <li>• {voiceMode === "ai" ? `AI voice: ${characters.find((c) => c.id === character)?.name}` : voiceMode === "record" ? (recording ? "Your recorded voice" : "No recording yet – the ad will have music only") : "No voice"}{voiceMode !== "none" && captions ? " + captions" : ""}</li>
                <li>• {endScreen ? "Contact end screen" : "No end screen"}</li>
              </ul>
              {log.length > 0 && (
                <ul className="space-y-1.5 text-sm">
                  {log.map((l, i) => (
                    <li key={i} className="flex items-center gap-2">
                      {l.done ? <Check size={15} className="text-emerald-400" /> : error ? <X size={15} className="text-red-400" /> : <Loader2 size={15} className="animate-spin text-accent" />}
                      {l.msg}
                    </li>
                  ))}
                </ul>
              )}
              {error && <p className="rounded bg-red-500/15 p-2 text-sm text-red-200">{error}</p>}
              {finished && (
                <div className="rounded-lg bg-emerald-500/15 p-3 text-sm text-emerald-100">
                  Your ad is ready ({projectDuration(useEditor.getState().project!).toFixed(0)} s). Press play to watch it, change anything on the timeline, then tap <b>Export</b>.
                </div>
              )}
            </>
          )}
        </div>

        {/* footer */}
        <div className="flex gap-2 border-t border-line p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          {step > 0 && !finished && (
            <button className="btn-ghost h-12 px-4" disabled={running} onClick={() => setStep(step - 1)}>
              <ArrowLeft size={16} /> Back
            </button>
          )}
          <div className="flex-1" />
          {step < STEPS.length - 1 ? (
            <button className="btn-primary h-12 px-6 text-base" disabled={!canNext} onClick={() => setStep(step + 1)}>
              Next <ArrowRight size={16} />
            </button>
          ) : finished ? (
            <>
              <button className="btn-ghost h-12 px-4" onClick={onClose}>
                Edit on timeline
              </button>
              <button
                className="btn-primary h-12 px-6 text-base"
                onClick={() => {
                  onClose();
                  useEditor.getState().setPanel("export");
                }}
              >
                Export video
              </button>
            </>
          ) : (
            <button className="btn-primary h-12 px-6 text-base" disabled={running} onClick={() => void make()}>
              {running ? <Loader2 size={16} className="animate-spin" /> : <Wand2 size={16} />} {error ? "Try again" : "Make my video"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function VoiceCard({ c, active, onPick }: { c: VoiceCharacter; active: boolean; onPick: () => void }) {
  const [busy, setBusy] = useState(false);
  async function preview(e: React.MouseEvent) {
    e.stopPropagation();
    setBusy(true);
    try {
      const r = await fetch("/api/tts/piper", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: "Assalam o alaikum! Behtareen printing, munasib qeemat.", character: c.id, preview: true }) });
      if (!r.ok) throw new Error("Preview failed");
      const url = URL.createObjectURL(await r.blob());
      const a = new Audio(url);
      a.onended = () => URL.revokeObjectURL(url);
      await a.play();
    } catch (err) {
      useEditor.getState().notify((err as Error).message, "error");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div role="button" tabIndex={0} onClick={onPick} className={clsx("flex items-center gap-2 rounded-lg border-2 p-2 text-left", active ? "border-accent bg-accent/10" : "border-line")}>
      <button className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-panel2" onClick={preview} title="Listen">
        {busy ? <Loader2 size={14} className="animate-spin" /> : <Play size={14} />}
      </button>
      <div className="min-w-0">
        <div className="truncate text-xs font-semibold">{c.name}</div>
        <div className="truncate text-[10px] text-muted">{c.description}</div>
      </div>
    </div>
  );
}

function WizardRecorder({ value, onChange }: { value: MediaItem | null; onChange: (m: MediaItem | null) => void }) {
  const [rec, setRec] = useState<MediaRecorder | null>(null);
  const [secs, setSecs] = useState(0);
  const [saving, setSaving] = useState(false);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  async function start() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      const mime = MediaRecorder.isTypeSupported("audio/webm;codecs=opus") ? "audio/webm;codecs=opus" : "";
      const r = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
      const chunks: Blob[] = [];
      r.ondataavailable = (e) => chunks.push(e.data);
      r.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        setSaving(true);
        try {
          const blob = new Blob(chunks, { type: r.mimeType || "audio/webm" });
          const m = await uploadFile(new File([blob], `Voice ${new Date().toLocaleTimeString().replace(/:/g, "-")}.webm`, { type: blob.type }));
          useEditor.getState().upsertMedia(m);
          onChange(m);
        } finally {
          setSaving(false);
        }
      };
      r.start(250);
      setRec(r);
      setSecs(0);
      timer.current = setInterval(() => setSecs((s) => s + 1), 1000);
    } catch {
      useEditor.getState().notify("Microphone permission denied", "error");
    }
  }
  function stop() {
    rec?.stop();
    setRec(null);
    if (timer.current) clearInterval(timer.current);
  }
  async function pick(files: FileList | null) {
    if (!files?.[0]) return;
    setSaving(true);
    try {
      const m = await uploadFile(files[0]);
      useEditor.getState().upsertMedia(m);
      onChange(m);
    } finally {
      setSaving(false);
    }
  }
  return (
    <div className="space-y-3 rounded-lg bg-panel2 p-4 text-center">
      <button onClick={rec ? stop : () => void start()} className={clsx("mx-auto flex h-20 w-20 items-center justify-center rounded-full", rec ? "animate-pulse bg-red-600" : "bg-accent")}>
        {rec ? <Square size={26} fill="white" /> : <Mic size={30} />}
      </button>
      <p className="text-sm">{rec ? `Recording… ${secs}s – tap to stop` : saving ? "Saving…" : value ? `Recorded ✓ (${value.duration.toFixed(0)} s) – tap to record again` : "Tap to record your voice"}</p>
      {value && !rec && <audio src={`/api/media/${value.id}`} controls className="mx-auto w-full" />}
      <label className="inline-flex cursor-pointer items-center gap-1 text-xs text-accent">
        <Upload size={12} /> or choose an audio file
        <input type="file" accept="audio/*,video/*" className="hidden" onChange={(e) => void pick(e.target.files)} />
      </label>
    </div>
  );
}
