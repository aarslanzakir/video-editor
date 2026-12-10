"use client";
import { useEffect, useRef, useState } from "react";
import clsx from "clsx";
import { Mic, Square, Loader2, Upload, Wand2, Cpu, Cloud, Play, Pause, User, UserRound, Check } from "lucide-react";
import type { VoiceCharacter } from "@/lib/voices";
import { useEditor } from "@/lib/store";
import { generateVoiceover, placeVoiceover, uploadFile, generateCaptions } from "@/lib/actions";
import { pickWhisperModel, type CaptionLanguage } from "@/lib/captions";
import type { MediaItem } from "@/lib/types";
import { PanelHeader, Slider, Select, Toggle, Progress } from "../../ui";
import { BROWSER_STORAGE } from "@/components/StorageGate";

type Tab = "piper" | "elevenlabs" | "record" | "upload";
interface Status {
  piper: { available: boolean; voices: { id: string; name: string; lang: string }[]; characters: VoiceCharacter[] };
  elevenlabs: { configured: boolean };
  ollama: { available: boolean };
}
interface ElVoice {
  id: string;
  name: string;
  category: string;
  labels: Record<string, string>;
  preview?: string;
}

export default function VoiceoverPanel() {
  const [tab, setTab] = useState<Tab>("upload");
  const [autoCap, setAutoCap] = useState(true);
  const [capLang, setCapLang] = useState<CaptionLanguage>("roman-urdu");
  const [capStatus, setCapStatus] = useState("");
  const [capProg, setCapProg] = useState<number | undefined>();

  /** Run local Whisper on just this voiceover clip and add synced captions. */
  async function captionClip(clipId: string) {
    if (!autoCap) return;
    try {
      const n = await generateCaptions({
        language: capLang,
        model: await pickWhisperModel(capLang),
        source: clipId,
        maxWords: 4,
        mode: "karaoke",
        replace: false,
        onStatus: (m, p) => {
          setCapStatus(m);
          setCapProg(p);
        },
      });
      setCapStatus(`Captions ready – ${n} words. Edit any word in the Captions panel.`);
      useEditor.getState().notify("Voiceover captioned", "ok");
    } catch (e) {
      setCapStatus("");
      useEditor.getState().notify("Captions: " + (e as Error).message, "error");
    } finally {
      setCapProg(undefined);
    }
  }
  const [status, setStatus] = useState<Status | null>(null);
  const [script, setScript] = useState("Kya aap ko apne office ya dukaan ke liye sign board chahiye? Aaj hi rabta karein.");
  const [speed, setSpeed] = useState(1);
  const [atZero, setAtZero] = useState(false);
  const [captions, setCaptions] = useState(true);
  const [busy, setBusy] = useState(false);
  const [last, setLast] = useState<MediaItem | null>(null);
  // piper
  const [pVoice, setPVoice] = useState("");
  const [character, setCharacter] = useState<string | null>(null);
  const [playing, setPlaying] = useState<string | null>(null);
  const [voStatus, setVoStatus] = useState("");
  const [voProg, setVoProg] = useState<number | undefined>();
  const audioRef = useRef<HTMLAudioElement | null>(null);

  /** Hear a character read the first sentence of the script (not saved to the library). */
  async function preview(c: VoiceCharacter) {
    audioRef.current?.pause();
    if (playing === c.id) return setPlaying(null);
    setPlaying(c.id);
    try {
      const first = (script.match(/^[^.?!؟۔\n]{4,140}[.?!؟۔]?/)?.[0] || "Assalam o Alaikum! Pak Printing Press mein khush aamdeed.").trim();
      const r = await fetch("/api/tts/piper", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: first, character: c.id, speed, preview: true }) });
      if (!r.ok) throw new Error((await r.json()).error);
      const a = new Audio(URL.createObjectURL(await r.blob()));
      audioRef.current = a;
      a.onended = () => setPlaying(null);
      await a.play();
    } catch (e) {
      setPlaying(null);
      useEditor.getState().notify((e as Error).message, "error");
    }
  }
  // elevenlabs
  const [voices, setVoices] = useState<ElVoice[] | null>(null);
  const [eVoice, setEVoice] = useState("");
  const [eModel, setEModel] = useState("eleven_multilingual_v2");
  const [stability, setStability] = useState(0.5);
  const [similarity, setSimilarity] = useState(0.75);
  const [styleX, setStyleX] = useState(0);
  const [lang, setLang] = useState("");
  const [elError, setElError] = useState("");

  useEffect(() => {
    fetch("/api/tts/status")
      .then((r) => r.json())
      .then((s: Status) => {
        setStatus(s);
        if (s.piper.voices[0]) setPVoice(s.piper.voices.find((v) => !v.lang.startsWith("ur"))?.id || s.piper.voices[0].id);
        if (s.piper.characters?.[0]) setCharacter(s.piper.characters[0].id);
      });
  }, []);
  useEffect(() => {
    if (tab !== "elevenlabs" || voices || !status?.elevenlabs.configured) return;
    fetch("/api/elevenlabs/voices")
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok) throw new Error(j.error);
        setVoices(j);
        if (j[0]) setEVoice(j[0].id);
      })
      .catch((e) => setElError(String(e.message)));
  }, [tab, voices, status]);

  async function generate(provider: "piper" | "elevenlabs") {
    setBusy(true);
    try {
      const urduChar = provider === "piper" && character ? character : undefined;
      setVoStatus(provider === "piper" ? "Generating voice…" : "Generating with ElevenLabs…");
      const m = await generateVoiceover({
        provider,
        script,
        voice: provider === "piper" ? pVoice : eVoice,
        character: urduChar,
        speed,
        at: atZero ? 0 : useEditor.getState().time,
        // generated Urdu speech is timed exactly by Whisper; other voices spread the script
        captions: captions ? (urduChar ? "whisper" : true) : false,
        captionLanguage: "roman-urdu",
        onStatus: (msg, p) => {
          setVoStatus("Captions: " + msg);
          setVoProg(p);
        },
        modelId: eModel,
        stability,
        similarity,
        style: styleX,
        languageCode: lang || undefined,
      });
      setLast(m);
      useEditor.getState().notify(`Voiceover added (${m.duration.toFixed(1)}s)${captions ? " with synced captions" : ""}`, "ok");
    } catch (e) {
      useEditor.getState().notify((e as Error).message, "error");
    } finally {
      setBusy(false);
      setVoStatus("");
      setVoProg(undefined);
    }
  }

  const ScriptBox = (
    <>
      <label className="block">
        <span className="label">Script</span>
        <textarea dir="auto" className="field min-h-[110px]" value={script} onChange={(e) => setScript(e.target.value)} />
        <span className="text-[10px] text-muted">{script.trim().split(/\s+/).filter(Boolean).length} words · ≈{Math.round(script.trim().split(/\s+/).length / 2.5 / speed)}s</span>
      </label>
      <Slider label="Speaking speed" min={0.7} max={1.3} step={0.05} value={speed} format={(v) => v.toFixed(2) + "x"} onChange={setSpeed} />
      <Toggle label="Place at start of video (else at playhead)" checked={atZero} onChange={setAtZero} />
      <Toggle label="Create synced captions" checked={captions} onChange={setCaptions} />
    </>
  );

  return (
    <div>
      <PanelHeader title="Voiceover" sub="Free local AI voices, optional ElevenLabs, or your own recording" />
      <div className="grid grid-cols-4 gap-1 p-2">
        {(
          [
            ["upload", "Upload", Upload],
            ["record", "Record", Mic],
            ["piper", "AI Voice", Cpu],
            ["elevenlabs", "ElevenLabs", Cloud],
          ] as const
        ).map(([id, l, Icon]) => (
          <button key={id} onClick={() => setTab(id)} className={clsx("flex flex-col items-center gap-1 rounded-md py-2 text-[10px]", tab === id ? "bg-accent/20 text-white" : "text-muted hover:bg-panel2")}>
            <Icon size={15} />
            {l}
          </button>
        ))}
      </div>

      <div className="space-y-3 p-3">
        {tab === "piper" &&
          (!status ? (
            <Loader2 className="animate-spin text-muted" />
          ) : (!status.piper.available || !status.piper.voices.length) && BROWSER_STORAGE ? (
            <SetupBox title="Urdu AI voices run on the self-hosted version">
              <p>The free Piper voices need a computer that runs the studio (see the README – it runs on any Windows, Mac or Linux PC). On this website, use the Record or Upload tab to add your own voice; captions are still made automatically.</p>
            </SetupBox>
          ) : !status.piper.available || !status.piper.voices.length ? (
            <SetupBox title="Piper (free, offline neural TTS) is not installed">
              <p>Run once in the project folder:</p>
              <code className="block rounded bg-black/40 p-2 text-[11px]">powershell -ExecutionPolicy Bypass -File scripts/setup-piper.ps1</code>
              <p>
                (macOS/Linux: <code>bash scripts/setup-piper.sh</code>). This downloads the Piper engine and a few voices into <code>./bin</code>. Then reopen this tab.
              </p>
            </SetupBox>
          ) : (
            <>
              {status.piper.characters?.length ? (
                <div>
                  <span className="label">Urdu voices – tap ▶ to hear, tap a card to choose</span>
                  <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 md:grid-cols-1">
                    {status.piper.characters.map((c) => (
                      <div
                        key={c.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => setCharacter(c.id)}
                        onKeyDown={(e) => e.key === "Enter" && setCharacter(c.id)}
                        className={clsx("flex cursor-pointer items-center gap-2 rounded-lg border p-2", character === c.id ? "border-accent bg-accent/15" : "border-line bg-panel2 hover:border-accent/60")}
                      >
                        <div className={clsx("flex h-9 w-9 shrink-0 items-center justify-center rounded-full", c.gender === "female" ? "bg-pink-500/25 text-pink-300" : "bg-sky-500/25 text-sky-300")}>
                          {c.gender === "female" ? <UserRound size={18} /> : <User size={18} />}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1 text-sm font-semibold text-white">
                            {c.name} {character === c.id && <Check size={14} className="text-accent" />}
                          </div>
                          <div className="truncate text-[11px] text-muted">{c.description}</div>
                        </div>
                        <button
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent text-white"
                          title="Hear this voice"
                          onClick={(e) => {
                            e.stopPropagation();
                            void preview(c);
                          }}
                        >
                          {playing === c.id ? <Pause size={15} /> : <Play size={15} />}
                        </button>
                      </div>
                    ))}
                  </div>
                  <button className={clsx("mt-1.5 w-full rounded-md border px-2 py-1.5 text-left text-xs", character === null ? "border-accent text-white" : "border-line text-muted")} onClick={() => setCharacter(null)}>
                    English voices instead
                  </button>
                </div>
              ) : (
                <p className="rounded-md border border-amber-500/40 bg-amber-500/10 p-2 text-[11px] text-amber-200">Urdu voices aren't installed yet. Run the Piper setup script again to download them.</p>
              )}
              {character === null && <Select label="English voice" value={pVoice} options={status.piper.voices.filter((v) => !v.lang.startsWith("ur")).map((v) => ({ value: v.id, label: `${v.name} (${v.lang})` }))} onChange={setPVoice} />}
              {ScriptBox}
              <button className="btn-primary w-full py-3 text-base" disabled={busy || !script.trim()} onClick={() => void generate("piper")}>
                {busy ? <Loader2 size={16} className="animate-spin" /> : <Wand2 size={16} />} Make voiceover
              </button>
              {voStatus && <Progress value={voProg ?? 0.5} label={voStatus} />}
              <p className="text-[11px] leading-relaxed text-muted">
                Free and offline. Write in <b>Roman Urdu</b> (Kya aap ko…) or <b>Urdu script</b>: both work. Punjabi written in Shahmukhi (Urdu script) is also read, with an Urdu accent. Phone numbers are read digit by digit.
              </p>
            </>
          ))}

        {tab === "elevenlabs" &&
          (!status ? (
            <Loader2 className="animate-spin text-muted" />
          ) : !status.elevenlabs.configured ? (
            <SetupBox title="ElevenLabs is optional and not configured">
              <p>
                Create <code>.env.local</code> in the project folder with:
              </p>
              <code className="block rounded bg-black/40 p-2 text-[11px]">ELEVENLABS_API_KEY=your_key_here</code>
              <p>Restart the server. The key stays on the server and is never sent to the browser.</p>
            </SetupBox>
          ) : (
            <>
              {elError && <p className="text-xs text-red-400">{elError}</p>}
              <Select
                label="Voice"
                value={eVoice}
                options={(voices || []).map((v) => ({ value: v.id, label: `${v.name}${v.labels.accent ? ` · ${v.labels.accent}` : ""}${v.labels.gender ? ` · ${v.labels.gender}` : ""}` }))}
                onChange={setEVoice}
              />
              {voices?.find((v) => v.id === eVoice)?.preview && (
                <button className="btn-ghost w-full text-xs" onClick={() => void new Audio(voices!.find((v) => v.id === eVoice)!.preview).play()}>
                  <Play size={12} /> Hear voice sample
                </button>
              )}
              <Select
                label="Model"
                value={eModel}
                options={[
                  { value: "eleven_multilingual_v2", label: "Multilingual v2 (best quality)" },
                  { value: "eleven_v3", label: "Eleven v3 (most expressive, Urdu)" },
                  { value: "eleven_turbo_v2_5", label: "Turbo v2.5 (fast)" },
                  { value: "eleven_flash_v2_5", label: "Flash v2.5 (fastest, cheapest)" },
                ]}
                onChange={setEModel}
              />
              <Select
                label="Language hint (optional)"
                value={lang}
                options={[
                  { value: "", label: "Auto" },
                  { value: "ur", label: "Urdu" },
                  { value: "hi", label: "Hindi (good for Roman Urdu)" },
                  { value: "en", label: "English" },
                  { value: "ar", label: "Arabic" },
                ]}
                onChange={setLang}
              />
              {ScriptBox}
              <Slider label="Stability" min={0} max={1} step={0.05} value={stability} onChange={setStability} />
              <Slider label="Similarity" min={0} max={1} step={0.05} value={similarity} onChange={setSimilarity} />
              <Slider label="Style exaggeration" min={0} max={1} step={0.05} value={styleX} onChange={setStyleX} />
              <button className="btn-primary w-full py-2.5" disabled={busy || !script.trim() || !eVoice} onClick={() => void generate("elevenlabs")}>
                {busy ? <Loader2 size={16} className="animate-spin" /> : <Wand2 size={16} />} Generate with ElevenLabs
              </button>
              <p className="text-[11px] text-muted">Captions use ElevenLabs’ exact character timestamps, so they are perfectly in sync.</p>
            </>
          ))}

        {(tab === "upload" || tab === "record") && (
          <div className="space-y-2 rounded-lg border border-line p-2">
            <Toggle label="Auto-create captions (Whisper, offline)" checked={autoCap} onChange={setAutoCap} />
            {autoCap && (
              <Select
                value={capLang}
                options={[
                  { value: "roman-urdu", label: "Roman Urdu captions" },
                  { value: "urdu", label: "Urdu script captions (اردو)" },
                  { value: "english", label: "English captions" },
                ]}
                onChange={setCapLang}
              />
            )}
          </div>
        )}
        {capStatus && <Progress value={capProg ?? (capStatus.startsWith("Captions ready") ? 1 : 0.5)} label={capStatus} />}

        {tab === "record" && <Recorder onDone={setLast} onPlaced={(id) => void captionClip(id)} />}

        {tab === "upload" && (
          <label className="btn-ghost w-full cursor-pointer py-6">
            <Upload size={16} /> Upload a voice recording
            <input
              type="file"
              accept="audio/*,.mp3,.wav,.m4a,.ogg,.webm"
              className="hidden"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                setBusy(true);
                try {
                  const m = await uploadFile(f);
                  const clipId = placeVoiceover(m, useEditor.getState().time);
                  setLast(m);
                  useEditor.getState().notify("Voiceover added at the playhead", "ok");
                  e.target.value = "";
                  await captionClip(clipId);
                } catch (err) {
                  useEditor.getState().notify((err as Error).message, "error");
                } finally {
                  setBusy(false);
                }
              }}
            />
          </label>
        )}

        {last && (
          <div className="card p-2">
            <p className="mb-1 truncate text-xs text-muted">Last voiceover: {last.name}</p>
            <audio src={`/api/media/${last.id}`} controls className="h-8 w-full" />
          </div>
        )}
      </div>
    </div>
  );
}

function SetupBox({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-100">
      <p className="font-semibold">{title}</p>
      {children}
    </div>
  );
}

function Recorder({ onDone, onPlaced }: { onDone: (m: MediaItem) => void; onPlaced: (clipId: string) => void }) {
  const [rec, setRec] = useState<MediaRecorder | null>(null);
  const [blob, setBlob] = useState<Blob | null>(null);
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
      r.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        setBlob(new Blob(chunks, { type: r.mimeType || "audio/webm" }));
      };
      r.start(250);
      setRec(r);
      setBlob(null);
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
  async function save() {
    if (!blob) return;
    setSaving(true);
    try {
      const f = new File([blob], `Recording ${new Date().toLocaleTimeString().replace(/:/g, "-")}.webm`, { type: blob.type });
      const m = await uploadFile(f);
      const clipId = placeVoiceover(m, useEditor.getState().time);
      onDone(m);
      setBlob(null);
      useEditor.getState().notify("Recording added at the playhead", "ok");
      onPlaced(clipId);
    } finally {
      setSaving(false);
    }
  }
  return (
    <div className="space-y-3 text-center">
      <button
        onClick={rec ? stop : () => void start()}
        className={clsx("mx-auto flex h-20 w-20 items-center justify-center rounded-full transition", rec ? "animate-pulse bg-red-600" : "bg-accent hover:scale-105")}
      >
        {rec ? <Square size={26} fill="white" /> : <Mic size={30} />}
      </button>
      <p className="text-sm">{rec ? `Recording… ${secs}s` : blob ? "Recorded – preview below" : "Tap to record your voice"}</p>
      {blob && (
        <>
          <audio src={URL.createObjectURL(blob)} controls className="h-8 w-full" />
          <button className="btn-primary w-full" disabled={saving} onClick={() => void save()}>
            {saving ? <Loader2 size={14} className="animate-spin" /> : null} Add to timeline at playhead
          </button>
        </>
      )}
    </div>
  );
}
