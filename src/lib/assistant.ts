"use client";
import type { CaptionMode, EffectType, MediaItem, ThreeType, TransitionType } from "./types";
import { TEMPLATES } from "./templates";
import { FILTER_PRESETS } from "./engine/filters";
import { useEditor } from "./store";
import { projectDuration } from "./defaults";
import {
  addBackgroundMusic,
  addEffect,
  addText,
  addThree,
  applyFilterAll,
  applyTemplateById,
  applyTransitionAll,
  generateCaptions,
  generateVoiceover,
  setAspect,
} from "./actions";
import { pickWhisperModel } from "./captions";

export type AssistantAction =
  | { type: "template"; id: string; fields?: Record<string, string>; count?: number }
  | { type: "aspect"; id: "9:16" | "16:9" | "1:1" | "4:5" }
  | { type: "captions"; language: "roman-urdu" | "urdu" | "english"; mode?: CaptionMode }
  | { type: "transitions"; transition: TransitionType | "mix" }
  | { type: "filter"; preset: string }
  | { type: "effect"; effect: EffectType }
  | { type: "intro3d"; text: string; preset?: ThreeType }
  | { type: "text"; text: string }
  | { type: "voiceover"; script: string; provider?: "piper" | "elevenlabs" }
  | { type: "music" }
  | { type: "export" };

/** JSON schema description shared with the optional local LLM. */
export const ACTION_SCHEMA_DOC = `
Return JSON: {"reply": string, "actions": Action[]}. Action is one of:
{"type":"template","id":one of [${TEMPLATES.map((t) => `"${t.id}"`).join(",")}],"fields":{...optional text fields e.g. "name","title","names","brand","product","price"},"count":optional number of photos}
{"type":"aspect","id":"9:16"|"16:9"|"1:1"|"4:5"}
{"type":"captions","language":"roman-urdu"|"urdu"|"english","mode":optional "karaoke"|"word-by-word"|"phrase"|"bounce"|"highlight-box"}
{"type":"transitions","transition":"mix"|"fade"|"slide-left"|"zoom-in"|"blur"|"spin"|"flip-3d"|"cube-3d"|"glitch"|"circle"|"flash"}
{"type":"filter","preset":one of [${FILTER_PRESETS.map((f) => `"${f.id}"`).join(",")}]}
{"type":"effect","effect":"particles-sparkle"|"particles-hearts"|"particles-confetti"|"particles-snow"|"particles-bokeh"|"light-leak"|"light-rays"|"film-grain"|"letterbox"|"islamic-pattern"}
{"type":"intro3d","text":string,"preset":optional "3d-title"|"3d-title-flyin"|"3d-title-orbit"}
{"type":"text","text":string}
{"type":"voiceover","script":string,"provider":optional "piper"|"elevenlabs"}
{"type":"music"}  (adds the user's uploaded music as background, auto-ducked)
{"type":"export"}
Only use actions the user asked for (templates imply aspect 9:16 unless stated). Keep reply short.`;

const TEMPLATE_WORDS: [RegExp, string][] = [
  [/birthday|saalgirah|salgirah|b'?day/i, "birthday"],
  [/wedding|shadi|shaadi|nikah|barat|baraat|walima|mehndi|mehendi/i, "wedding"],
  [/islamic|jumm?a|eid|ramadan|ramzan|religious|naat|quran|dua|mubarak/i, "islamic"],
  [/travel|trip|tour|safar|vacation|holiday/i, "travel"],
  [/product|advert|\bad\b|sale|offer|discount/i, "product"],
  [/business|company|brand|promo|corporate|shop|store/i, "business"],
  [/motivat|quote|inspir|success/i, "motivational"],
  [/\bnews\b|breaking|khabar/i, "news"],
  [/family|memories|memory|yaadein|parents/i, "family"],
  [/luxury|gold|premium|elegant/i, "luxury"],
  [/slideshow|slide show/i, "slideshow"],
  [/cinematic|movie|film/i, "cinematic"],
  [/emotional|beautiful|aesthetic|sad|heart ?touching/i, "cinematic"],
];

function quoted(s: string): string[] {
  return [...s.matchAll(/["“”']([^"“”']{2,})["“”']/g)].map((m) => m[1].trim());
}

/** Rule-based understanding – works fully offline, no AI service required. */
export function parseLocally(input: string): AssistantAction[] {
  const s = input.trim();
  const low = s.toLowerCase();
  const actions: AssistantAction[] = [];
  const q = quoted(s);
  const nameM = /(?:name(?:d)?|naam)\s*(?:is|:|=)?\s*["“]?([\p{L}][\p{L}&.\- ]{0,30}?)["”]?(?=$|[,.!]|\s+(?:and|with|aur|using|plus)\b)/iu.exec(s);
  const forM = /\bfor\s+([A-Z][\p{L}]+(?:\s+[A-Z][\p{L}]+)?)/u.exec(s);
  const name = nameM?.[1]?.trim() || q[0] || forM?.[1];
  const countM = /(\d+)\s*(?:pictures|photos|pics|images|tasveer|clips|videos)/i.exec(s);

  if (/whatsapp|status|tiktok|reel|shorts|story|vertical|9:16/.test(low)) actions.push({ type: "aspect", id: "9:16" });
  else if (/landscape|youtube video|16:9|horizontal/.test(low)) actions.push({ type: "aspect", id: "16:9" });
  else if (/square|1:1|instagram post/.test(low)) actions.push({ type: "aspect", id: "1:1" });

  const wantsCreate = /(create|make|bana|banao|generate|build|design)\b/.test(low) || /reel|status|video|slideshow/.test(low);
  if (wantsCreate) {
    const hit = TEMPLATE_WORDS.find(([re]) => re.test(low));
    if (hit) {
      const fields: Record<string, string> = {};
      if (name) {
        const key = { birthday: "name", wedding: "names", business: "brand", product: "product", travel: "title" }[hit[1]] || "title";
        fields[key] = name;
      }
      actions.push({ type: "template", id: hit[1], fields, count: countM ? parseInt(countM[1], 10) : undefined });
    }
  }

  if (/caption|subtitle|subtitles|captions/.test(low)) {
    const language = /roman/.test(low) ? "roman-urdu" : /urdu/.test(low) ? "urdu" : /english/.test(low) ? "english" : "roman-urdu";
    const mode: CaptionMode | undefined = /word[- ]by[- ]word/.test(low) ? "word-by-word" : /karaoke|highlight/.test(low) ? "karaoke" : undefined;
    actions.push({ type: "captions", language, mode });
  }

  if (/transition/.test(low)) {
    const t: TransitionType | "mix" = /3d|cube/.test(low)
      ? "cube-3d"
      : /glitch/.test(low)
        ? "glitch"
        : /zoom/.test(low)
          ? "zoom-in"
          : /slide/.test(low)
            ? "slide-left"
            : /spin/.test(low)
              ? "spin"
              : /fade|smooth/.test(low)
                ? "fade"
                : "mix";
    actions.push({ type: "transitions", transition: t });
  }

  if (/\b3d\b|intro/.test(low) && /intro|title|heading|name/.test(low)) {
    const text = name || q[0] || "My Story";
    actions.push({ type: "intro3d", text, preset: /fly/.test(low) ? "3d-title-flyin" : /rotat|orbit|spin/.test(low) ? "3d-title-orbit" : "3d-title" });
  }

  if (/voice ?over|narrat|awaz|aawaz/.test(low)) {
    const script = /(?:saying|say|script|bolo|text)\s*:?\s*["“]?(.+?)["”]?$/i.exec(s)?.[1] || q.find((x) => x !== name) || q[0] || "";
    actions.push({ type: "voiceover", script, provider: /eleven/.test(low) ? "elevenlabs" : undefined });
  }

  if (/music|song|gaana|gana|audio track|background sound/.test(low)) actions.push({ type: "music" });

  const filterHit =
    /black (and|&) white|b&w|bw\b/.test(low)
      ? "bw"
      : /vintage|retro|old/.test(low)
        ? "vintage"
        : /warm|golden hour/.test(low)
          ? "golden"
          : /cool|blue/.test(low)
            ? "cool"
            : /vivid|colorful|colourful/.test(low)
              ? "vivid"
              : /cinematic (look|grade|color|colour)|color grade|colour grade/.test(low)
                ? "cinematic"
                : null;
  if (filterHit) actions.push({ type: "filter", preset: filterHit });

  const fx: [RegExp, EffectType][] = [
    [/sparkle|glitter|chamak/, "particles-sparkle"],
    [/confetti/, "particles-confetti"],
    [/heart/, "particles-hearts"],
    [/snow/, "particles-snow"],
    [/light leak/, "light-leak"],
    [/light ray|god ray|noor/, "light-rays"],
    [/bokeh/, "particles-bokeh"],
    [/grain/, "film-grain"],
  ];
  for (const [re, e] of fx) if (re.test(low)) actions.push({ type: "effect", effect: e });

  if (/\bexport|download|render\b/.test(low)) actions.push({ type: "export" });
  if (!actions.length && q.length) actions.push({ type: "text", text: q[0] });
  return actions;
}

/** Ask a local Ollama model (free) to plan actions. Returns null if unavailable. */
export async function planWithOllama(input: string): Promise<{ reply: string; actions: AssistantAction[] } | null> {
  try {
    const st = useEditor.getState();
    const media = st.media;
    const ctx = {
      photos: media.filter((m) => m.kind === "image").length,
      videos: media.filter((m) => m.kind === "video").length,
      audio: media.filter((m) => m.kind === "audio").map((m) => m.name),
      projectSeconds: st.project ? projectDuration(st.project) : 0,
    };
    const r = await fetch("/api/assistant", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ prompt: input, context: ctx, schema: ACTION_SCHEMA_DOC }),
    });
    if (!r.ok) return null;
    const j = await r.json();
    if (!Array.isArray(j.actions)) return null;
    return { reply: String(j.reply || ""), actions: j.actions.filter((a: any) => a && typeof a.type === "string") };
  } catch {
    return null;
  }
}

const MIX: TransitionType[] = ["fade", "zoom-in", "slide-left", "blur", "circle", "cube-3d", "flash"];

/** Execute a plan step by step; returns a human-readable log. */
export async function runActions(actions: AssistantAction[], log: (line: string) => void, opts: { piperVoice?: string; elevenVoice?: string }) {
  const st = useEditor.getState;
  const media = () => st().media;
  // run template first, captions/voiceover last
  const order = ["aspect", "template", "music", "intro3d", "text", "filter", "transitions", "effect", "voiceover", "captions", "export"];
  const sorted = [...actions].sort((a, b) => order.indexOf(a.type) - order.indexOf(b.type));
  for (const a of sorted) {
    try {
      switch (a.type) {
        case "aspect":
          setAspect(a.id);
          log(`✔ Canvas set to ${a.id}`);
          break;
        case "template": {
          let visual = media().filter((m) => m.kind !== "audio");
          const sel = st().selected;
          if (!visual.length) throw new Error("Upload some photos or videos first (Media panel).");
          visual = [...visual].reverse(); // upload order
          if (a.count) visual = visual.slice(0, a.count);
          const music = media().find((m) => m.kind === "audio");
          applyTemplateById(a.id, music ? [...visual, music] : visual, a.fields || {});
          log(`✔ Built “${TEMPLATES.find((t) => t.id === a.id)?.name}” with ${visual.length} media${music ? " + music" : ""}${sel.length ? "" : ""}`);
          break;
        }
        case "music": {
          const m = media().find((x) => x.kind === "audio" && !/voiceover|elevenlabs/i.test(x.name));
          if (!m) throw new Error("Upload a music file (MP3/WAV) in the Media panel first.");
          addBackgroundMusic(m);
          log(`✔ Added “${m.name}” as background music (auto-ducks under voice)`);
          break;
        }
        case "intro3d": {
          const p = st().project!;
          const existing = p.clips.find((c) => c.type === "three" && c.start < 0.5 && c.three?.startsWith("3d-title"));
          if (existing) {
            // a template already has a 3D intro – retitle it instead of stacking another
            st().mutate((d) => {
              const c = d.clips.find((x) => x.id === existing.id)!;
              c.text = a.text;
              if (a.preset) c.three = a.preset;
            });
            log(`✔ 3D intro now reads “${a.text}”`);
            break;
          }
          st().mutate((d) => {
            // make room for a 3 s intro by shifting everything right
            if (projectDuration(p) > 0) for (const c of d.clips) c.start += 3.2;
          });
          addThree(a.preset || "3d-title", a.text, { start: 0, duration: 3.2 });
          addEffect("particles-sparkle", { start: 0, duration: 3.2 });
          log(`✔ Added 3D intro “${a.text}”`);
          break;
        }
        case "text":
          addText(a.text);
          log(`✔ Added text “${a.text}”`);
          break;
        case "filter":
          applyFilterAll(a.preset);
          log(`✔ Applied “${FILTER_PRESETS.find((f) => f.id === a.preset)?.label || a.preset}” grade to all clips`);
          break;
        case "transitions":
          if (a.transition === "mix") {
            st().mutate((d) => {
              let k = 0;
              for (const tr of d.tracks.filter((t) => t.kind === "video")) {
                d.clips
                  .filter((c) => c.trackId === tr.id)
                  .sort((x, y) => x.start - y.start)
                  .forEach((c, i) => {
                    if (i > 0) c.transitionIn = { type: MIX[k++ % MIX.length], duration: Math.min(0.6, c.duration / 2) };
                  });
              }
            });
          } else applyTransitionAll(a.transition);
          log(`✔ Added ${a.transition === "mix" ? "professional mixed" : a.transition} transitions`);
          break;
        case "effect":
          addEffect(a.effect);
          log(`✔ Added ${a.effect.replace("particles-", "")} effect`);
          break;
        case "voiceover": {
          if (!a.script) throw new Error('Tell me what to say, e.g. voiceover "Assalam o Alaikum dosto…"');
          const status = await fetch("/api/tts/status").then((r) => r.json());
          const useEleven = (a.provider === "elevenlabs" || !status.piper.available) && status.elevenlabs.configured;
          if (!useEleven && !status.piper.available)
            throw new Error("No TTS engine installed. Run scripts/setup-piper.ps1 (free) or set ELEVENLABS_API_KEY.");
          let voice = useEleven ? opts.elevenVoice : opts.piperVoice || status.piper.voices[0]?.id;
          if (useEleven && !voice) {
            const vs = await fetch("/api/elevenlabs/voices").then((r) => r.json());
            voice = vs[0]?.id;
          }
          if (!voice) throw new Error("No voice available.");
          log(`… Generating voiceover with ${useEleven ? "ElevenLabs" : "Piper (local)"}`);
          const m = await generateVoiceover({ provider: useEleven ? "elevenlabs" : "piper", script: a.script, voice, speed: 1, at: 0, captions: false, modelId: "eleven_multilingual_v2" });
          log(`✔ Voiceover added (${m.duration.toFixed(1)}s) and synced at 0:00`);
          break;
        }
        case "captions": {
          log(`… Transcribing with Whisper (local) – ${a.language}`);
          const n = await generateCaptions({
            language: a.language,
            model: await pickWhisperModel(a.language),
            source: "timeline",
            maxWords: 4,
            mode: a.mode || "karaoke",
            replace: true,
            onStatus: () => {},
          });
          log(`✔ ${n} words captioned (${a.language})`);
          break;
        }
        case "export":
          st().setPanel("export");
          log("✔ Opened Export – pick a preset and press Export");
          break;
      }
    } catch (e) {
      log(`✖ ${a.type}: ${(e as Error).message}`);
    }
  }
}

export function describe(a: AssistantAction): string {
  switch (a.type) {
    case "template":
      return `Template: ${a.id}${a.fields && Object.keys(a.fields).length ? " (" + Object.values(a.fields).join(", ") + ")" : ""}${a.count ? ` · ${a.count} photos` : ""}`;
    case "aspect":
      return `Canvas ${a.id}`;
    case "captions":
      return `Captions: ${a.language}`;
    case "transitions":
      return `Transitions: ${a.transition}`;
    case "filter":
      return `Color grade: ${a.preset}`;
    case "effect":
      return `Effect: ${a.effect}`;
    case "intro3d":
      return `3D intro: “${a.text}”`;
    case "text":
      return `Text: “${a.text}”`;
    case "voiceover":
      return `Voiceover${a.provider ? ` (${a.provider})` : ""}: “${a.script.slice(0, 40)}”`;
    case "music":
      return "Background music";
    case "export":
      return "Open export";
  }
}

export type { MediaItem };
