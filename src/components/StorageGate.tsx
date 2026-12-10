"use client";
import { useEffect, useState, type ReactNode } from "react";
import { Loader2 } from "lucide-react";

/** True on deployments without a lasting server disk (Vercel): projects & media live in this browser. */
export const BROWSER_STORAGE = process.env.NEXT_PUBLIC_BROWSER_STORAGE === "1";

/**
 * On browser-storage deployments, installs public/sw.js (which answers /api/projects, /api/media…
 * from IndexedDB) and waits until it controls the page before the app makes any requests.
 */
export default function StorageGate({ children }: { children: ReactNode }) {
  const [state, setState] = useState<"wait" | "ready" | "error">(BROWSER_STORAGE ? "wait" : "ready");

  useEffect(() => {
    if (!BROWSER_STORAGE) return;
    if (!("serviceWorker" in navigator)) return setState("error");
    let done = false;
    const ready = () => {
      if (done || !navigator.serviceWorker.controller) return;
      done = true;
      setState("ready");
    };
    navigator.serviceWorker.addEventListener("controllerchange", ready);
    navigator.serviceWorker
      .register("/sw.js", { scope: "/" })
      .then(() => navigator.serviceWorker.ready)
      .then((reg) => {
        ready();
        // after a hard reload the page starts uncontrolled: ask the worker to take it over
        if (!done) reg.active?.postMessage("claim");
      })
      .catch(() => setState("error"));
    // keep the user's videos from being evicted when the disk gets full
    void navigator.storage?.persist?.().catch(() => {});
    const t = setTimeout(() => !done && !navigator.serviceWorker.controller && location.reload(), 8000);
    return () => {
      clearTimeout(t);
      navigator.serviceWorker.removeEventListener("controllerchange", ready);
    };
  }, []);

  if (state === "ready") return <>{children}</>;
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center text-sm text-muted">
      {state === "wait" ? (
        <>
          <Loader2 className="animate-spin text-accent" /> Preparing storage in your browser…
        </>
      ) : (
        <p className="max-w-sm">This browser can’t store projects (service workers are blocked, e.g. in a private window). Please open the site in a normal Chrome, Edge, Safari or Firefox window.</p>
      )}
    </div>
  );
}
