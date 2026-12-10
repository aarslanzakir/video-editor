"use client";
import { useEffect, useState } from "react";
import { Plus, Loader2, Film, Image as ImageIcon, Check, ExternalLink } from "lucide-react";
import { useEditor, addMediaClip } from "@/lib/store";
import { importStock, loadStock, stockUrl, type StockEntry } from "@/lib/stock";

/** Thumbnail tile for a stock photo or video (videos play silently on hover / tap). */
export function StockThumb({ s, className = "" }: { s: StockEntry; className?: string }) {
  return s.kind === "video" ? (
    <video
      src={`${stockUrl(s)}#t=2`}
      muted
      playsInline
      loop
      preload="metadata"
      className={`h-full w-full object-cover ${className}`}
      onMouseEnter={(e) => void e.currentTarget.play().catch(() => {})}
      onMouseLeave={(e) => e.currentTarget.pause()}
    />
  ) : (
    <img src={stockUrl(s)} alt={s.name} loading="lazy" className={`h-full w-full object-cover ${className}`} draggable={false} />
  );
}

export default function StockSection() {
  const [items, setItems] = useState<StockEntry[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [kind, setKind] = useState<"all" | "video" | "image">("all");
  const media = useEditor((s) => s.media);

  useEffect(() => {
    void loadStock().then(setItems);
  }, []);

  async function add(s: StockEntry) {
    setBusy(s.file);
    try {
      const m = await importStock(s);
      addMediaClip(m, useEditor.getState().time);
      useEditor.getState().notify(s.attributionRequired ? `Added. Credit needed: ${s.credit}` : "Added to timeline", "ok");
    } catch (e) {
      useEditor.getState().notify((e as Error).message, "error");
    } finally {
      setBusy(null);
    }
  }

  if (!items) return <div className="flex justify-center p-8"><Loader2 className="animate-spin text-muted" /></div>;
  if (items.length === 0)
    return (
      <div className="m-3 rounded-lg border border-line bg-panel2 p-4 text-xs leading-relaxed text-muted">
        No stock downloaded yet. Run <code className="rounded bg-black/40 px-1 text-white">npm run stock</code> once in the project folder (needs internet) to fetch free printing-press photos and videos from Wikimedia Commons.
      </div>
    );

  const shown = items.filter((s) => kind === "all" || s.kind === kind);
  const imported = new Set(media.map((m) => m.name));
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex gap-1 px-3 pb-2">
        {(["all", "video", "image"] as const).map((f) => (
          <button key={f} onClick={() => setKind(f)} className={`rounded-full px-3 py-1.5 text-xs ${kind === f ? "bg-accent text-white" : "bg-panel2 text-muted hover:text-white"}`}>
            {f === "all" ? "All" : f === "video" ? "Videos" : "Photos"}
          </button>
        ))}
      </div>
      <div className="grid min-h-0 flex-1 auto-rows-max grid-cols-2 content-start gap-2 overflow-y-auto px-3 pb-3">
        {shown.map((s) => (
          <div key={s.file} className="overflow-hidden rounded-md border border-line bg-panel2">
            <button className="relative block aspect-[4/5] w-full bg-black" onClick={() => void add(s)} disabled={!!busy} title="Add to timeline at playhead">
              <StockThumb s={s} />
              <span className="absolute left-1 top-1 flex items-center gap-1 rounded bg-black/70 px-1.5 py-0.5 text-[10px]">
                {s.kind === "video" ? <Film size={10} /> : <ImageIcon size={10} />}
                {s.kind === "video" ? "Video" : "Photo"}
              </span>
              <span className="absolute bottom-1 right-1 flex h-8 w-8 items-center justify-center rounded-full bg-accent text-white shadow">
                {busy === s.file ? <Loader2 size={15} className="animate-spin" /> : imported.has(s.name + "." + s.file.split(".").pop()) ? <Check size={15} /> : <Plus size={16} />}
              </span>
            </button>
            <div className="space-y-0.5 px-1.5 py-1 text-[10px] leading-tight">
              <div className="truncate text-white" title={s.name}>{s.name}</div>
              <a href={s.source} target="_blank" rel="noreferrer" className="flex items-center gap-1 truncate text-muted hover:text-white" title={s.credit}>
                <span className={s.attributionRequired ? "text-amber-400" : "text-emerald-400"}>{s.license}</span>
                <span className="truncate">· {s.author}</span>
                <ExternalLink size={9} className="shrink-0" />
              </a>
            </div>
          </div>
        ))}
      </div>
      <p className="border-t border-line px-3 py-2 text-[10px] leading-snug text-muted">
        Free from Wikimedia Commons. <span className="text-emerald-400">CC0 / Public domain</span>: use freely. <span className="text-amber-400">CC BY</span>: put the credit line in your post description (Export shows it for you).
      </p>
    </div>
  );
}
