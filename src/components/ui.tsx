"use client";
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { ChevronDown, X } from "lucide-react";
import clsx from "clsx";

export function Section({ title, children, defaultOpen = true, right }: { title: string; children: ReactNode; defaultOpen?: boolean; right?: ReactNode }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="border-b border-line">
      <button className="flex w-full items-center justify-between px-3 py-2.5 text-left text-xs font-semibold uppercase tracking-wider text-gray-300 hover:text-white" onClick={() => setOpen(!open)}>
        <span>{title}</span>
        <span className="flex items-center gap-2">
          {right}
          <ChevronDown size={14} className={clsx("transition", !open && "-rotate-90")} />
        </span>
      </button>
      {open && <div className="space-y-3 px-3 pb-3">{children}</div>}
    </div>
  );
}

export function Slider({
  label,
  value,
  min,
  max,
  step = 1,
  onChange,
  onStart,
  format,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (v: number) => void;
  onStart?: () => void;
  format?: (v: number) => string;
}) {
  return (
    <label className="block">
      <div className="mb-1 flex justify-between text-[11px] text-muted">
        <span>{label}</span>
        <span className="tabular-nums text-gray-300">{format ? format(value) : Math.round(value * 100) / 100}</span>
      </div>
      <input
        type="range"
        className="w-full"
        min={min}
        max={max}
        step={step}
        value={value}
        onPointerDown={onStart}
        onKeyDown={onStart}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        onDoubleClick={() => {
          onStart?.();
          onChange(min < 0 ? 0 : min);
        }}
      />
    </label>
  );
}

export function NumberField({ label, value, onChange, step = 1, min, max, suffix }: { label: string; value: number; onChange: (v: number) => void; step?: number; min?: number; max?: number; suffix?: string }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      <div className="relative">
        <input
          type="number"
          className="field pr-6"
          value={Number.isFinite(value) ? Math.round(value * 1000) / 1000 : 0}
          step={step}
          min={min}
          max={max}
          onChange={(e) => {
            const v = parseFloat(e.target.value);
            if (Number.isFinite(v)) onChange(v);
          }}
        />
        {suffix && <span className="pointer-events-none absolute right-2 top-1.5 text-xs text-muted">{suffix}</span>}
      </div>
    </label>
  );
}

export function Select<T extends string>({ label, value, options, onChange }: { label?: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <label className="block">
      {label && <span className="label">{label}</span>}
      <select className="field" value={value} onChange={(e) => onChange(e.target.value as T)}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

export function ColorField({ label, value, onChange, allowNone }: { label: string; value: string; onChange: (v: string) => void; allowNone?: boolean }) {
  const isHex = /^#[0-9a-f]{6}$/i.test(value);
  return (
    <label className="block">
      <span className="label">{label}</span>
      <div className="flex items-center gap-2">
        <input type="color" className="h-8 w-10 cursor-pointer" value={isHex ? value : "#000000"} onChange={(e) => onChange(e.target.value)} />
        <input className="field font-mono text-xs" value={value} placeholder={allowNone ? "none" : ""} onChange={(e) => onChange(e.target.value)} />
        {allowNone && value && (
          <button className="text-xs text-muted hover:text-white" onClick={(e) => (e.preventDefault(), onChange(""))}>
            ✕
          </button>
        )}
      </div>
    </label>
  );
}

export function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-2 text-sm">
      <span className="text-gray-300">{label}</span>
      <button
        type="button"
        onClick={() => onChange(!checked)}
        className={clsx("relative h-5 w-9 rounded-full transition", checked ? "bg-accent" : "bg-line")}
      >
        <span className={clsx("absolute top-0.5 h-4 w-4 rounded-full bg-white transition", checked ? "left-[18px]" : "left-0.5")} />
      </button>
    </label>
  );
}

export function PanelHeader({ title, sub }: { title: string; sub?: string }) {
  return (
    <div className="border-b border-line px-4 py-3">
      <h2 className="text-sm font-semibold">{title}</h2>
      {sub && <p className="mt-0.5 text-xs text-muted">{sub}</p>}
    </div>
  );
}

export function Progress({ value, label }: { value: number; label?: string }) {
  return (
    <div>
      {label && <div className="mb-1 text-xs text-muted">{label}</div>}
      <div className="h-2 overflow-hidden rounded-full bg-line">
        <div className="h-full rounded-full bg-gradient-to-r from-accent to-accent2 transition-all" style={{ width: `${Math.max(0, Math.min(100, value * 100))}%` }} />
      </div>
    </div>
  );
}

export const fmtTime = (s: number, frac = true) => {
  s = Math.max(0, s);
  const m = Math.floor(s / 60);
  const sec = s - m * 60;
  return `${m}:${frac ? sec.toFixed(1).padStart(4, "0") : String(Math.floor(sec)).padStart(2, "0")}`;
};

// ---------------------------------------------------------------------------
// Responsive helpers
// ---------------------------------------------------------------------------

/** Live result of a CSS media query (false during SSR). */
export function useMediaQuery(query: string) {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia(query);
      m.addEventListener("change", cb);
      return () => m.removeEventListener("change", cb);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}
/** Phone layout: below Tailwind's `md` breakpoint. */
export const useIsMobile = () => useMediaQuery("(max-width: 767px)");
/** Touch screen as the primary pointer (phones, tablets). */
export const useCoarsePointer = () => useMediaQuery("(pointer: coarse)");

/**
 * Mobile bottom sheet. Stays mounted once opened (so panels keep their state, e.g. a running
 * transcription) and slides in from the bottom. Close with the X, the backdrop or by dragging the handle down.
 */
export function BottomSheet({
  open,
  onClose,
  title,
  children,
  height = "75dvh",
  right,
  z = 40,
  bottom,
  autoHeight,
}: {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  children: ReactNode;
  height?: string;
  right?: ReactNode;
  z?: number;
  /** CSS length kept free at the bottom (e.g. a bottom nav that stays tappable while the sheet is open) */
  bottom?: string;
  /** let content that uses h-full grow to its natural height, so the whole sheet scrolls */
  autoHeight?: boolean;
}) {
  const [dy, setDy] = useState(0);
  const [dragging, setDragging] = useState(false);
  const start = useRef<number | null>(null);
  const [mounted, setMounted] = useState(open);
  useEffect(() => {
    if (open) setMounted(true);
    else setDy(0);
  }, [open]);
  if (!mounted) return null;
  const onDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest("button")) return;
    start.current = e.clientY;
    setDragging(true);
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onMove = (e: React.PointerEvent) => {
    if (start.current === null) return;
    setDy(Math.max(0, e.clientY - start.current));
  };
  const onUp = () => {
    if (start.current === null) return;
    start.current = null;
    setDragging(false);
    if (dy > 90) onClose();
    setDy(0);
  };
  return (
    <div className="pointer-events-none fixed inset-x-0 top-0" style={{ zIndex: z, bottom: bottom || 0 }} aria-hidden={!open}>
      <div className={clsx("absolute inset-0 bg-black/50 transition-opacity duration-200", open ? "pointer-events-auto opacity-100" : "opacity-0")} onClick={onClose} />
      <div
        role="dialog"
        className={clsx(
          "pointer-events-auto absolute inset-x-0 bottom-0 flex flex-col rounded-t-2xl border-t border-line bg-panel shadow-2xl",
          !dragging && "transition-[transform,visibility] duration-200",
          !open && "invisible",
        )}
        style={{ height, maxHeight: `calc(100dvh - 40px - ${bottom || "0px"})`, transform: open ? `translateY(${dy}px)` : "translateY(110%)" }}
      >
        <div className="shrink-0 cursor-grab touch-none select-none" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
          <div className="mx-auto mt-2 h-1.5 w-10 rounded-full bg-white/25" />
          <div className="flex min-h-12 items-center gap-2 border-b border-line py-1 pl-4 pr-2">
            <div className="min-w-0 flex-1 truncate text-base font-semibold">{title}</div>
            {right}
            <button className="btn-icon h-10 w-10" onClick={onClose} aria-label="Close">
              <X size={20} />
            </button>
          </div>
        </div>
        <div className={clsx("min-h-0 flex-1 overflow-y-auto overscroll-contain", !bottom && "pb-[env(safe-area-inset-bottom)]")}>
          {autoHeight ? <div>{children}</div> : children}
        </div>
      </div>
    </div>
  );
}
