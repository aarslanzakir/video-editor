// Reels Studio – browser storage for serverless hosting (Vercel).
// Serverless functions have no lasting disk, so on those deployments this service worker answers
// the storage API (/api/projects, /api/media, stock import, ElevenLabs audio) from IndexedDB in
// the user's own browser. The app code is unchanged: it makes the same requests as when self-hosted.
// Registered only when NEXT_PUBLIC_BROWSER_STORAGE=1 (see src/components/StorageGate.tsx).

const DB_NAME = "reels-studio";
const STOCK_CACHE = "reels-stock-v1";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("message", (e) => {
  if (e.data === "claim") e.waitUntil(self.clients.claim());
});

// ---------------------------------------------------------------- IndexedDB
let dbp = null;
function db() {
  dbp ??= new Promise((res, rej) => {
    const r = indexedDB.open(DB_NAME, 1);
    r.onupgradeneeded = () => {
      const d = r.result;
      d.createObjectStore("projects", { keyPath: "id" });
      d.createObjectStore("media", { keyPath: "id" });
      d.createObjectStore("files"); // media id -> Blob
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  return dbp;
}
const req = (r) => new Promise((res, rej) => ((r.onsuccess = () => res(r.result)), (r.onerror = () => rej(r.error))));
async function tx(store, mode, fn) {
  const d = await db();
  const t = d.transaction(store, mode);
  const out = await fn(t.objectStore(store));
  await new Promise((res, rej) => ((t.oncomplete = res), (t.onerror = () => rej(t.error)), (t.onabort = () => rej(t.error))));
  return out;
}
const get = (store, key) => tx(store, "readonly", (s) => req(s.get(key)));
const all = (store) => tx(store, "readonly", (s) => req(s.getAll()));
const put = (store, val, key) => tx(store, "readwrite", (s) => req(key === undefined ? s.put(val) : s.put(val, key)));
const del = (store, key) => tx(store, "readwrite", (s) => req(s.delete(key)));

// ---------------------------------------------------------------- helpers
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json" } });
const ALPHA = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz_-";
const nanoid = (n = 12) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => ALPHA[b & 63]).join("");

const EXT_KIND = {
  mp4: ["video", "video/mp4"], m4v: ["video", "video/mp4"], mov: ["video", "video/quicktime"], webm: ["video", "video/webm"], mkv: ["video", "video/x-matroska"],
  jpg: ["image", "image/jpeg"], jpeg: ["image", "image/jpeg"], png: ["image", "image/png"], webp: ["image", "image/webp"], gif: ["image", "image/gif"],
  mp3: ["audio", "audio/mpeg"], wav: ["audio", "audio/wav"], m4a: ["audio", "audio/mp4"], aac: ["audio", "audio/aac"], ogg: ["audio", "audio/ogg"], opus: ["audio", "audio/ogg"], flac: ["audio", "audio/flac"],
};

function toMedia(r) {
  const m = r.meta || {};
  return {
    id: r.id, name: r.name, kind: r.kind, mime: r.mime, size: r.size,
    duration: m.duration || 0, width: m.width || 0, height: m.height || 0,
    hasAudio: m.hasAudio ?? r.kind !== "image", thumbnail: m.thumbnail, design: m.design, credit: m.credit,
    createdAt: r.created_at,
  };
}

async function saveMedia(blob, name, kind, mime, meta = {}) {
  const id = nanoid();
  const rec = { id, name, kind, mime, size: blob.size, meta, created_at: Date.now() };
  await put("files", blob, id);
  await put("media", rec);
  return rec;
}

/** Serve a Blob with HTTP Range support (video seeking needs 206 responses). */
function blobResponse(blob, type, request) {
  const size = blob.size;
  const base = { "content-type": type, "accept-ranges": "bytes", "cache-control": "no-store" };
  const range = request.headers.get("range");
  const m = range && /bytes=(\d*)-(\d*)/.exec(range);
  if (!m) return new Response(blob, { headers: { ...base, "content-length": String(size) } });
  let start = m[1] ? parseInt(m[1], 10) : 0;
  let end = m[2] ? parseInt(m[2], 10) : size - 1;
  if (!m[1] && m[2]) { start = size - parseInt(m[2], 10); end = size - 1; }
  end = Math.min(end, size - 1);
  if (start >= size || start > end) return new Response(null, { status: 416, headers: { "content-range": `bytes */${size}` } });
  return new Response(blob.slice(start, end + 1), {
    status: 206,
    headers: { ...base, "content-range": `bytes ${start}-${end}/${size}`, "content-length": String(end - start + 1) },
  });
}

// ---------------------------------------------------------------- stock (direct from Wikimedia)
let stockList = null;
async function stockEntry(file) {
  stockList ??= fetch("/api/stock").then((r) => r.json()).catch(() => ((stockList = null), []));
  return (await stockList).find((s) => s.file === file);
}
async function stockBlob(s) {
  const cache = await caches.open(STOCK_CACHE);
  let r = await cache.match(s.url);
  if (!r) {
    const net = await fetch(s.url, { mode: "cors" });
    if (!net.ok) throw new Error("Could not download this stock file from Wikimedia");
    await cache.put(s.url, net.clone());
    r = net;
  }
  return r.blob();
}
const stockMime = (s) => (s.file.endsWith(".webm") ? "video/webm" : s.file.endsWith(".png") ? "image/png" : "image/jpeg");

// ---------------------------------------------------------------- API
async function handle(request, url) {
  const p = url.pathname;
  const method = request.method;
  let m;

  // projects
  if (p === "/api/projects") {
    if (method === "GET") {
      const rows = await all("projects");
      rows.sort((a, b) => b.updated_at - a.updated_at);
      return json(rows.map((r) => ({ id: r.id, name: r.name, width: r.width, height: r.height, thumbnail: r.thumbnail || undefined, updatedAt: r.updated_at })));
    }
    if (method === "POST") {
      const pr = await request.json();
      if (!pr?.id || !pr?.name) return json({ error: "Invalid project" }, 400);
      const now = Date.now();
      await put("projects", { id: pr.id, name: pr.name, width: pr.width, height: pr.height, data: JSON.stringify(pr), thumbnail: pr.thumbnail ?? null, created_at: now, updated_at: now });
      return json({ ok: true, id: pr.id });
    }
  }
  if ((m = /^\/api\/projects\/([^/]+)$/.exec(p))) {
    const id = decodeURIComponent(m[1]);
    if (method === "GET") {
      const row = await get("projects", id);
      return row ? new Response(row.data, { headers: { "content-type": "application/json" } }) : json({ error: "Not found" }, 404);
    }
    if (method === "PUT") {
      const pr = await request.json();
      if (pr?.id !== id) return json({ error: "Id mismatch" }, 400);
      const old = await get("projects", id);
      const now = Date.now();
      await put("projects", {
        id, name: pr.name, width: pr.width, height: pr.height, data: JSON.stringify(pr),
        thumbnail: pr.thumbnail ?? old?.thumbnail ?? null, created_at: old?.created_at || pr.createdAt || now, updated_at: now,
      });
      return json({ ok: true, updatedAt: now });
    }
    if (method === "DELETE") {
      await del("projects", id);
      return json({ ok: true });
    }
  }

  // media
  if (p === "/api/media") {
    if (method === "GET") {
      const rows = await all("media");
      rows.sort((a, b) => b.created_at - a.created_at);
      return json(rows.map(toMedia));
    }
    if (method === "POST") {
      const name = decodeURIComponent(request.headers.get("x-file-name") || "upload");
      const ext = (name.split(".").pop() || "").toLowerCase();
      const known = EXT_KIND[ext];
      let mime = request.headers.get("content-type") || known?.[1] || "application/octet-stream";
      const kind = known?.[0] || (mime.startsWith("video/") ? "video" : mime.startsWith("image/") ? "image" : mime.startsWith("audio/") ? "audio" : null);
      if (!kind) return json({ error: `Unsupported file type: ${name}` }, 415);
      if (known && (!mime || mime === "application/octet-stream")) mime = known[1];
      const blob = await request.blob();
      if (!blob.size) return json({ error: "Empty body" }, 400);
      return json(toMedia(await saveMedia(new Blob([blob], { type: mime }), name, kind, mime)));
    }
  }
  if ((m = /^\/api\/media\/([^/]+)$/.exec(p))) {
    const id = decodeURIComponent(m[1]);
    const row = await get("media", id);
    if (method === "GET") {
      const blob = row && (await get("files", id));
      if (!blob) return new Response("Not found", { status: 404 });
      return blobResponse(blob, row.mime, request);
    }
    if (method === "PATCH") {
      if (!row) return json({ error: "Not found" }, 404);
      const body = await request.json();
      for (const k of ["duration", "width", "height", "hasAudio", "thumbnail", "design"]) if (k in body) row.meta[k] = body[k];
      if (typeof body.name === "string") row.name = body.name;
      await put("media", row);
      return json(toMedia(row));
    }
    if (method === "DELETE") {
      if (row && url.searchParams.get("ifUnused")) {
        const except = url.searchParams.get("except") || "";
        const used = (await all("projects")).some((pr) => pr.id !== except && pr.data.includes(`"${id}"`));
        if (used) return json({ ok: true, kept: true });
      }
      await del("files", id);
      await del("media", id);
      return json({ ok: true });
    }
  }

  // free printing stock: straight from Wikimedia (cached), imported into the browser library
  if ((m = /^\/api\/stock\/file\/([^/]+)$/.exec(p)) && method === "GET") {
    const s = await stockEntry(decodeURIComponent(m[1]));
    if (!s?.url) return fetch(request); // self-hosted file
    return blobResponse(await stockBlob(s), stockMime(s), request);
  }
  if (p === "/api/stock/import" && method === "POST") {
    const { file } = await request.clone().json().catch(() => ({}));
    const s = file && (await stockEntry(file));
    if (!s) return json({ error: "Unknown stock file" }, 404);
    if (!s.url) return fetch(request);
    const existing = (await all("media")).find((r) => r.meta?.stock === s.file);
    if (existing) return json(toMedia(existing));
    const blob = await stockBlob(s);
    const ext = s.file.split(".").pop();
    const mime = stockMime(s);
    return json(toMedia(await saveMedia(new Blob([blob], { type: mime }), `${s.name}.${ext}`, s.kind, mime, { stock: s.file, credit: s.credit, hasAudio: false })));
  }

  // ElevenLabs (optional, key stays on the server): the server returns the audio, we store it here
  if (p === "/api/elevenlabs/tts" && method === "POST") {
    const headers = new Headers(request.headers);
    headers.set("x-browser-storage", "1");
    const r = await fetch(new Request(request, { headers }));
    const j = await r.json();
    if (!r.ok) return json(j, r.status);
    const bytes = Uint8Array.from(atob(j.audioBase64), (c) => c.charCodeAt(0));
    const rec = await saveMedia(new Blob([bytes], { type: j.mime }), j.name, "audio", j.mime, j.duration ? { duration: j.duration } : {});
    return json({ media: toMedia(rec), words: j.words });
  }
  return null;
}

const HANDLED = /^\/api\/(projects|media|stock\/file|stock\/import|elevenlabs\/tts)(\/|$)/;

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin || !HANDLED.test(url.pathname)) return;
  event.respondWith(
    (async () => {
      try {
        return (await handle(event.request, url)) || fetch(event.request);
      } catch (e) {
        return json({ error: String((e && e.message) || e) }, 500);
      }
    })(),
  );
});
