# Reels Studio: free, self-hosted AI video & reels editor

Make TikTok videos, Instagram Reels, YouTube Shorts and WhatsApp Status videos from your own photos, videos, music and voice. It has automatic **Roman Urdu / Urdu / English captions**, **3D titles**, templates and **Full HD MP4 export**.

There is **no subscription, no watermark and no paid API required**. Everything runs on your own computer or server.

---

## Quick start (Windows, macOS, Linux)

**Requirements:** Node.js **22.5 or newer** (it uses Node's built-in SQLite; tested on Node 24) and **Chrome or Microsoft Edge** (desktop) for editing and export.

```bash
npm install
npm run build
npm start            # http://localhost:3000
```

For development with hot reload, use `npm run dev`.

> Don't run `npm run dev` and `npm start` from the same folder at the same time. Both use the `.next` folder.

### Optional: free offline AI voices (Piper)

```powershell
# Windows (from the project folder)
powershell -ExecutionPolicy Bypass -File scripts/setup-piper.ps1
```

```bash
# macOS / Linux
bash scripts/setup-piper.sh
```

This downloads the Piper engine and 4 English voices into `./bin` (about 250 MB). To add more voices, put `<voice>.onnx` and `<voice>.onnx.json` files from <https://huggingface.co/rhasspy/piper-voices> into `bin/voices`.

### Optional: free printing-press photos & videos

```bash
npm run stock   # once, needs internet; saves to ./stock with stock/credits.json
```

### Optional: ElevenLabs (paid or free-tier cloud voices)

Create a file called `.env.local` containing:

```
ELEVENLABS_API_KEY=your_key
```

Then restart the server. The key is only read by the server's API routes (`/api/elevenlabs/*`); the browser never sees it.

### Optional: local LLM for the AI assistant (Ollama, free)

Install <https://ollama.com>, run `ollama pull llama3.2`, and keep Ollama running. The assistant uses it automatically for free-form requests. Without Ollama, a built-in command engine understands English and Roman Urdu requests offline.

---

## Features

| Area | What you get |
|---|---|
| **Quick ad wizard** | “Make an ad in 1 minute” on the home page (or the ✨ button in the editor). Five steps: business name and phone, photos (yours or the free printing stock), style, voice (Urdu AI voice, your own recording, or none), end screen. It builds the full reel with captions, and the name and phone are reused next time |
| **Phones & tablets** | Works in a phone browser: the preview and timeline stack, tools sit in a bottom bar and open as sheets, clips are dragged and trimmed by touch, the timeline zooms by pinch, and a clip under the playhead can be moved, pinched and rotated in the preview. Tablets get a drawer for clip settings |
| **Free printing stock** | `npm run stock` downloads printing-press photos and videos from Wikimedia Commons (public domain, CC0 and CC BY only). They appear under Media → *Printing stock*. CC BY items need a credit, and Export lists the credit lines for the stock in your video, ready to paste |
| **Media** | Drag-and-drop upload (MP4, MOV, WebM, JPG, PNG, WebP, MP3, WAV, M4A). Uploads stream straight to disk, so large files are fine. Thumbnails, preview, add to timeline at the playhead or by dragging |
| **Timeline** | Multiple tracks: video/image, text/3D, effects, captions, music, voiceover, SFX. Drag, move between tracks, trim both edges, split (S), duplicate, snapping, zoom, mute/hide/lock tracks, audio waveforms |
| **Clip editing** | Position, scale, rotate, flip, opacity, crop, fit/fill, background-blur fill, speed (0.25×–4×), volume, fade in/out, Ken Burns zoom/pan, 2.5D parallax, 15 filter looks plus brightness, contrast, saturation, temperature, tint, hue, vignette, grain and blur, blend modes |
| **Transitions** | 18 types: crossfade, dip to black/white, slides, zooms, wipes, circle, blur, spin, 3D flip, 3D cube, glitch, flash |
| **Text** | Presets in Modern, Business & Printing, Urdu & Punjabi and Classic groups. Each preview is drawn by the video renderer. 12 fonts (including Noto Nastaliq Urdu and Amiri). Outline, glow, gradient, shadow, background box. In/out/loop animations (typewriter, letters, bounce, float, wave and more). Lower thirds, title cards, badges, news ticker |
| **Captions** | Local **Whisper** with word timestamps. It runs on the local server (native ONNX Runtime, all CPU cores), and in the browser only as a fallback. Roman Urdu transliteration that learns from your corrections. Karaoke, word-by-word, highlight-box and bounce styles. Edit text and per-word timing. SRT export. Captions are burned into the video |
| **3D** | Three.js / WebGL: extruded 3D titles (swing, fly-in, orbit), spinning logo coin, photo cube, 3D photo carousel, 3D photo tilt, warp starfield, floating shapes |
| **Motion graphics** | Sparkles, bokeh, hearts, confetti, snow, star dust, light leaks, god rays, Islamic geometric pattern, animated gradient backgrounds, film grain, old film, letterbox, glitch, flash |
| **Templates** | Previews are real rendered frames. Printing Press Promo, Print Offer Flash and Print Shop Story can fill themselves with the free printing photos. Also Cinematic, Islamic status, Birthday, Wedding, Family memories, Travel, Business promo, Product ad, Motivational, News, Photo slideshow, Luxury |
| **Design studio** | Built-in image editor for **splash screens, end screens and posters**. Layers for text (all fonts including Urdu Nastaliq, outline, gradient, background box), photos and logos (circle crop, border), shapes, icons (phone, WhatsApp, location…), and backgrounds (gradient, photo with blur, patterns, vignette). Drag, resize, rotate with snapping, layers panel, undo/redo. 13 templates, including 3 over printing-press photos, are pre-filled from your **brand details**. One click adds the design to the start or end of your video (insert, or overlay while the audio keeps playing). Designs stay editable, and editing one updates the timeline. Download as PNG |
| **Voiceover** | **Urdu voice characters**: 9 voices made from the two MIT-licensed Piper Urdu voices with different pitch and pace (Ad Announcer, Bhari Awaz, Buzurg, Jawan, Khushgawar, Narm Awaz…), each with a ▶ preview. Write the script in Roman Urdu or Urdu; Punjabi in Shahmukhi is read with an Urdu accent. Captions use Whisper's timing with your script's exact words. Piper (free, offline), ElevenLabs (optional, with exact caption timing), mic recording, or upload. Placed on a voiceover track at the playhead |
| **Audio** | Multiple tracks, background music that loops to cover the video, **auto-ducking** of music under voiceover, fades, master volume |
| **AI assistant** | “Create a cinematic birthday reel using these 10 pictures”, “Add Roman Urdu captions and professional transitions”, “Create a 3D intro with my name "Ali"”… It runs real edit actions on your timeline |
| **Export** | MP4 · **H.264 + AAC** · 30 or 60 fps · adjustable bitrate · TikTok/Reels/Shorts/Status 1080×1920, Landscape 1920×1080, Square 1080×1080, **WhatsApp compressed 720p**. Preview before download, cancel and retry, SRT download, no watermark |
| **Projects** | SQLite storage, auto-save, local crash-recovery backup, undo/redo (150 steps), keyboard shortcuts |

### Keyboard shortcuts

| Key | Action |
|---|---|
| Space | Play / pause |
| S or Ctrl+B | Split at the playhead |
| Delete | Delete the selection |
| Ctrl+D | Duplicate |
| Ctrl+Z / Ctrl+Shift+Z (Ctrl+Y) | Undo / redo |
| Ctrl+S | Save now |
| ← / → | Step one frame (hold Shift for 1 s) |
| + / - | Timeline zoom |
| Home / End | Jump to start / end |

In the preview, drag to move a clip, Shift+drag to scale and Alt+drag to rotate. Double-click for fullscreen.

---

## How it works (architecture)

```
Browser (Chrome/Edge)                              Node server (Next.js)
─────────────────────────────────────────          ─────────────────────────────
React UI + zustand/immer store (undo/redo)         /api/projects   → SQLite (node:sqlite)
Canvas 2D compositor  ─┐                           /api/media      → streamed uploads to ./data/media
Three.js WebGL layer  ─┼─ renderFrame(t) ─┬─ live preview            + HTTP Range for video seeking
2D effects/text/caps  ─┘                  └─ exporter               /api/tts/piper  → spawns local Piper
                                              WebCodecs H.264+AAC    /api/elevenlabs → server-side key
                                              → mp4-muxer → .mp4     /api/assistant  → local Ollama (optional)
Whisper (transformers.js: server-side onnxruntime-node via /api/transcribe; browser Web Worker fallback)
OfflineAudioContext mixdown (fades, ducking, speed)
```

* **One renderer for preview and export**, so what you see is what you export. Export renders every frame deterministically at full resolution, seeks videos frame-accurately, and encodes with the browser's hardware H.264 encoder.
* Audio is mixed with `OfflineAudioContext` using the same gain function as the preview (volume, fades, ducking), then AAC-encoded.
* Data lives in `./data` (`studio.sqlite` plus `media/`). Back up that folder to keep your projects.

### Offline use

After the first run, everything works offline:

* Fonts are bundled at build time.
* Whisper models are cached by the browser after the first download. For a fully air-gapped setup, run `npm run models` (stores Whisper Base + Small in `./models`; the ONNX runtime is served from `node_modules`, so no CDN is needed).
* Piper is local.

### About Roman Urdu captions

Whisper writes Urdu speech in Urdu script. The studio transliterates it to Roman Urdu using a built-in dictionary of common words plus phonetic rules. Urdu script leaves out most short vowels, so some words need a manual fix. When you correct a word in a caption, the correction is remembered for future transcriptions. Use **Whisper Small** for the best Urdu accuracy. You can also choose **Urdu script** captions, which are shown right-to-left in Noto Nastaliq.

### Deploy on Vercel

Import the GitHub repo in Vercel and deploy. No settings or keys are needed. Vercel has no lasting disk and can't run native programs, so the hosted version works differently from your own computer:

| | Self-hosted (`npm start`) | Vercel |
|---|---|---|
| Projects & media | `./data` on the server | In each visitor's own browser (IndexedDB, via `public/sw.js`). Private to that device, and kept until the browser's site data is cleared |
| Captions (Whisper) | On the server (fast, any browser) | In the browser (Whisper Base, falling back to Tiny on low memory). The model downloads once (about 1–3 min) |
| Urdu AI voices (Piper) | ✓ | ✗: record or upload your own voice instead (or set `ELEVENLABS_API_KEY` in Vercel for ElevenLabs) |
| Printing stock | `./stock` | Loaded straight from Wikimedia (`src/lib/stock-manifest.json`) |
| Editing, templates, Design studio, Quick ad, export | ✓ | ✓ (all in the browser) |

To try the hosted behaviour locally: `BROWSER_STORAGE=1 npm run build && npm start`.

### Running on your own server

```bash
DATA_DIR=/var/lib/reels-studio npm start -- -p 8080
```

Put it behind HTTPS (for example Caddy or nginx). The browser needs a secure context (HTTPS or localhost) for WebCodecs, WebGPU and the microphone.

### Troubleshooting

* **Export button says WebCodecs isn't available.** Use desktop Chrome or Edge, version 94 or newer.
* **Audio exported as Opus instead of AAC.** Some Linux Chromium builds lack an AAC encoder. Use Chrome or Edge on Windows or macOS.
* **A MOV file won't play.** Browsers can only decode MOV files that contain H.264 or HEVC video (HEVC needs OS support). Convert ProRes files to MP4 first.
* **Captions say "out of memory" / "Array buffer allocation failed".** Captions are made on the server, so this happens only if the in-browser fallback is used, typically in **32-bit Chrome** (installed in `C:\Program Files (x86)\Google\Chrome`), which cannot hold the Whisper model. Make sure `npm start` is running, and keep **Captions → Use GPU** off. Installing 64-bit Chrome also helps exports.
* **Caption speed.** About 40 s for a 40 s voiceover with Whisper Small on a modern CPU. The model stays loaded for 5 minutes after use, then is unloaded to free about 1 GB of RAM.
