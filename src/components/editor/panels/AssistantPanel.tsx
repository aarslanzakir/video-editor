"use client";
import { useEffect, useRef, useState } from "react";
import { Bot, Send, Loader2, Cpu, Sparkles } from "lucide-react";
import { parseLocally, planWithOllama, runActions, describe, type AssistantAction } from "@/lib/assistant";
import { PanelHeader, Toggle } from "../../ui";

interface Msg {
  role: "user" | "bot";
  text: string;
  actions?: AssistantAction[];
  log?: string[];
}

const EXAMPLES = [
  "Create a cinematic birthday reel using these 10 pictures, name is Ayesha",
  "Make a beautiful WhatsApp status with emotional background music",
  "Add Roman Urdu captions and professional transitions",
  'Create a 3D animated intro with my name "Ali Raza"',
  'Add ElevenLabs voiceover saying "Assalam o Alaikum dosto, aaj hum aapko ek khoobsurat jagah dikhane ja rahe hain"',
  "Make a Jumma Mubarak islamic status with light rays",
];

export default function AssistantPanel() {
  const [msgs, setMsgs] = useState<Msg[]>([
    {
      role: "bot",
      text: "Hi! Tell me what to make in English, Urdu or Roman Urdu. I can pick templates, add captions, transitions, 3D intros, voiceovers, music, filters and effects. Upload your photos/music in the Media panel first.",
    },
  ]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [useLLM, setUseLLM] = useState(false);
  const [ollama, setOllama] = useState<{ available: boolean; model: string } | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetch("/api/tts/status")
      .then((r) => r.json())
      .then((s) => {
        setOllama(s.ollama);
        setUseLLM(!!s.ollama?.available);
      });
  }, []);
  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [msgs]);

  async function send(text: string) {
    if (!text.trim() || busy) return;
    setInput("");
    setBusy(true);
    setMsgs((m) => [...m, { role: "user", text }]);
    let plan: { reply: string; actions: AssistantAction[] } | null = null;
    if (useLLM) plan = await planWithOllama(text);
    if (!plan || !plan.actions.length) {
      const actions = parseLocally(text);
      plan = {
        reply: actions.length ? (plan?.reply || "Here’s what I’ll do:") : "I couldn’t map that to an edit. Try mentioning a template (birthday, wedding, travel…), captions, transitions, 3D intro, voiceover, music or a filter.",
        actions,
      };
    }
    const idx = msgs.length + 1;
    setMsgs((m) => [...m, { role: "bot", text: plan!.reply || "Working on it:", actions: plan!.actions, log: [] }]);
    if (plan.actions.length) {
      await runActions(plan.actions, (line) => setMsgs((m) => m.map((x, i) => (i === idx ? { ...x, log: [...(x.log || []), line] } : x))), {});
    }
    setBusy(false);
  }

  return (
    <div className="flex h-full flex-col">
      <PanelHeader title="AI editing assistant" sub="Describe the video you want – it edits the timeline for you" />
      <div className="flex items-center gap-2 border-b border-line px-3 py-2 text-xs">
        <Cpu size={13} className="text-muted" />
        {ollama?.available ? (
          <div className="flex-1">
            <Toggle label={`Use local LLM (Ollama · ${ollama.model})`} checked={useLLM} onChange={setUseLLM} />
          </div>
        ) : (
          <span className="text-muted">Built-in command engine (offline). Optional: install Ollama for free-form chat.</span>
        )}
      </div>
      <div className="flex-1 space-y-3 overflow-y-auto p-3">
        {msgs.map((m, i) => (
          <div key={i} className={m.role === "user" ? "ml-6 rounded-lg bg-accent/25 p-2 text-sm" : "mr-2 rounded-lg bg-panel2 p-2 text-sm"}>
            {m.role === "bot" && <Bot size={13} className="mb-1 text-accent" />}
            <p dir="auto">{m.text}</p>
            {m.actions && m.actions.length > 0 && (
              <ul className="mt-2 space-y-0.5 text-xs text-muted">
                {m.actions.map((a, k) => (
                  <li key={k}>• {describe(a)}</li>
                ))}
              </ul>
            )}
            {m.log && m.log.length > 0 && (
              <div className="mt-2 space-y-0.5 border-t border-line pt-2 text-xs">
                {m.log.map((l, k) => (
                  <p key={k} className={l.startsWith("✖") ? "text-red-400" : l.startsWith("✔") ? "text-emerald-400" : "text-muted"}>
                    {l}
                  </p>
                ))}
              </div>
            )}
          </div>
        ))}
        {busy && (
          <p className="flex items-center gap-2 text-xs text-muted">
            <Loader2 size={13} className="animate-spin" /> Working…
          </p>
        )}
        <div ref={endRef} />
      </div>
      <div className="border-t border-line p-2">
        <div className="mb-2 flex flex-wrap gap-1">
          {EXAMPLES.slice(0, 4).map((e) => (
            <button key={e} className="rounded-full bg-panel2 px-2 py-1 text-left text-[10px] text-muted hover:text-white" onClick={() => setInput(e)}>
              <Sparkles size={9} className="mr-1 inline" />
              {e.length > 46 ? e.slice(0, 46) + "…" : e}
            </button>
          ))}
        </div>
        <div className="flex gap-2">
          <textarea
            dir="auto"
            className="field min-h-[60px] flex-1 resize-none"
            placeholder="e.g. Shadi ki video banao Ali & Fatima ke naam se, Roman Urdu captions ke saath"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void send(input);
              }
            }}
          />
          <button className="btn-primary self-end" disabled={busy || !input.trim()} onClick={() => void send(input)}>
            <Send size={15} />
          </button>
        </div>
      </div>
    </div>
  );
}
