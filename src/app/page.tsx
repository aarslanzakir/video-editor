"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Clapperboard, Plus, Trash2, Smartphone, Monitor, Square, RectangleVertical, Sparkles, Wand2, ArrowRight } from "lucide-react";
import { ASPECTS, newProject } from "@/lib/defaults";
import type { ProjectSummary } from "@/lib/types";
import { TEMPLATES } from "@/lib/templates";
import { VideoTemplateThumb } from "@/components/editor/VideoTemplateThumb";

const ICONS: Record<string, typeof Smartphone> = { "9:16": Smartphone, "16:9": Monitor, "1:1": Square, "4:5": RectangleVertical };

export default function Home() {
  const router = useRouter();
  const [projects, setProjects] = useState<ProjectSummary[] | null>(null);
  const [busy, setBusy] = useState(false);

  const load = () =>
    fetch("/api/projects")
      .then((r) => r.json())
      .then(setProjects)
      .catch(() => setProjects([]));
  useEffect(() => {
    load();
  }, []);

  async function create(aspect: string, template?: string, quick = false) {
    setBusy(true);
    const a = ASPECTS.find((x) => x.id === aspect)!;
    const p = newProject(quick ? "My Ad" : "Untitled Reel", a.width, a.height);
    await fetch("/api/projects", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(p) });
    router.push(`/editor/${p.id}${quick ? "?quick=1" : template ? `?template=${template}` : ""}`);
  }

  async function remove(id: string) {
    if (!confirm("Delete this project? Media files stay in your library.")) return;
    await fetch(`/api/projects/${id}`, { method: "DELETE" });
    load();
  }

  return (
    <div className="h-full overflow-y-auto">
      <header className="flex items-center gap-3 border-b border-line px-4 py-4 pt-[max(1rem,env(safe-area-inset-top))] md:px-8">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-accent to-accent2">
          <Clapperboard size={20} />
        </div>
        <div>
          <h1 className="text-lg font-bold">Reels Studio</h1>
          <p className="text-xs text-muted">Free · self-hosted · no watermark · runs on your machine</p>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-8 px-4 py-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] md:space-y-10 md:px-8 md:py-8">
        <button
          disabled={busy}
          onClick={() => create("9:16", undefined, true)}
          className="flex w-full items-center gap-4 rounded-2xl bg-gradient-to-br from-accent to-accent2 p-5 text-left shadow-lg transition active:scale-[0.99] md:p-6"
        >
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-white/20">
            <Wand2 size={28} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-lg font-bold md:text-xl">Make an ad in 1 minute</div>
            <div className="text-sm text-white/85">Your name & phone → photos → style → Urdu voice or your own → done. Captions and end screen are added for you.</div>
          </div>
          <ArrowRight className="hidden shrink-0 sm:block" />
        </button>

        <section>
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-muted">New project</h2>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {ASPECTS.map((a) => {
              const Icon = ICONS[a.id];
              return (
                <button
                  key={a.id}
                  disabled={busy}
                  onClick={() => create(a.id)}
                  className="card group flex min-h-[112px] flex-col items-start gap-3 p-4 text-left transition hover:border-accent active:border-accent"
                >
                  <div className="flex w-full items-center justify-between">
                    <Icon className="text-accent" />
                    <Plus size={16} className="text-muted group-hover:text-white" />
                  </div>
                  <div>
                    <div className="font-semibold">{a.id}</div>
                    <div className="text-xs text-muted">{a.label}</div>
                    <div className="mt-1 text-[11px] text-muted">
                      {a.width}×{a.height}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        <section>
          <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-muted">
            <Sparkles size={14} /> Start from a template
          </h2>
          <div className="grid grid-cols-3 gap-2 sm:gap-3 md:grid-cols-4 lg:grid-cols-6">
            {TEMPLATES.map((t) => (
              <button key={t.id} disabled={busy} onClick={() => create("9:16", t.id)} className="card overflow-hidden text-left transition hover:border-accent">
                <VideoTemplateThumb t={t} width={1080} height={1920} px={300} />
                <div className="p-2">
                  <div className="truncate text-xs font-semibold">{t.name}</div>
                  <div className="text-[11px] text-muted">{t.category}</div>
                </div>
              </button>
            ))}
          </div>
        </section>

        <section>
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-muted">Your projects</h2>
          {projects === null ? (
            <p className="text-sm text-muted">Loading…</p>
          ) : projects.length === 0 ? (
            <p className="text-sm text-muted">No projects yet – create one above.</p>
          ) : (
            <div className="grid grid-cols-1 gap-4 min-[480px]:grid-cols-2 md:grid-cols-4 lg:grid-cols-5">
              {projects.map((p) => (
                <div key={p.id} className="card group relative overflow-hidden">
                  <button className="block w-full text-left" onClick={() => router.push(`/editor/${p.id}`)}>
                    <div className="checker flex aspect-video items-center justify-center bg-black">
                      {p.thumbnail ? <img src={p.thumbnail} alt="" className="h-full object-contain" /> : <Clapperboard className="text-muted" />}
                    </div>
                    <div className="p-2">
                      <div className="truncate text-sm font-medium">{p.name}</div>
                      <div className="text-[11px] text-muted">
                        {p.width}×{p.height} · {new Date(p.updatedAt).toLocaleString()}
                      </div>
                    </div>
                  </button>
                  <button onClick={() => remove(p.id)} className="btn-icon absolute right-1 top-1 bg-black/60 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100" title="Delete" aria-label="Delete project">
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
