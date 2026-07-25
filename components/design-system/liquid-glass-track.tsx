"use client";

/**
 * Universal liquid-glass selection track — frosted shell + sliding navy pill.
 * Use for view switchers, detail section tabs, and segmented filters.
 * Do not use for open session/document tabs (see session-tab-strip).
 */

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type Ref,
} from "react";
import { cn } from "@/lib/utils";

export const LIQUID_GLASS_PILL_BG = "#0B1018";
export const LIQUID_GLASS_PILL_LABEL = "#F3F4F4";

export const LIQUID_GLASS_TRACK_CLASS = cn(
  "relative isolate inline-flex max-w-full flex-nowrap items-center overflow-x-auto rounded-full p-1.5",
  "border border-foreground/15",
  "bg-white/55 dark:bg-white/[0.08]",
  "shadow-[inset_0_1px_0_rgba(255,255,255,0.7),0_8px_28px_-18px_rgba(0,0,0,0.35)]",
  "backdrop-blur-xl backdrop-saturate-150"
);

export const LIQUID_GLASS_ITEM_CLASS =
  "relative z-10 shrink-0 whitespace-nowrap rounded-full px-3.5 py-1.5 text-[13px] font-medium transition-colors duration-300";

export const LIQUID_GLASS_ITEM_COMPACT_CLASS =
  "relative z-10 shrink-0 whitespace-nowrap rounded-full px-2.5 py-1 text-[12px] font-medium transition-colors duration-300";

type IndicatorBox = { left: number; width: number };

export function useLiquidGlassPill(activeIndex: number) {
  const trackRef = useRef<HTMLElement | null>(null);
  const itemRefs = useRef<Array<HTMLElement | null>>([]);
  const [indicator, setIndicator] = useState<IndicatorBox>({ left: 0, width: 0 });
  const [ready, setReady] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  const measure = useCallback((index: number): IndicatorBox | null => {
    const track = trackRef.current;
    const item = itemRefs.current[index];
    if (!track || !item) return null;
    return { left: item.offsetLeft, width: item.offsetWidth };
  }, []);

  const syncToIndex = useCallback(
    (index: number) => {
      const next = measure(index);
      if (!next || next.width <= 0) return;
      setIndicator(next);
    },
    [measure]
  );

  const setItemRef = useCallback((index: number, node: HTMLElement | null) => {
    itemRefs.current[index] = node;
  }, []);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const syncMotion = () => setPrefersReducedMotion(media.matches);
    syncMotion();
    media.addEventListener("change", syncMotion);
    return () => media.removeEventListener("change", syncMotion);
  }, []);

  useLayoutEffect(() => {
    syncToIndex(activeIndex);
    const frame = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(frame);
  }, [activeIndex, syncToIndex]);

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    const onResize = () => syncToIndex(activeIndex);
    const observer = new ResizeObserver(onResize);
    observer.observe(track);
    window.addEventListener("resize", onResize);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", onResize);
    };
  }, [activeIndex, syncToIndex]);

  return {
    trackRef,
    setItemRef,
    syncToIndex,
    setReady,
    indicator,
    ready,
    prefersReducedMotion,
  };
}

export function LiquidGlassTrack({
  trackRef,
  indicator,
  ready,
  prefersReducedMotion,
  "aria-label": ariaLabel,
  role,
  className,
  children,
  as: As = "div",
}: {
  trackRef: Ref<HTMLElement | null>;
  indicator: { left: number; width: number };
  ready: boolean;
  prefersReducedMotion: boolean;
  "aria-label": string;
  role?: string;
  className?: string;
  children: ReactNode;
  as?: "div" | "nav";
}) {
  return (
    <As
      ref={trackRef as never}
      aria-label={ariaLabel}
      role={role}
      className={cn(LIQUID_GLASS_TRACK_CLASS, className)}
    >
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0 rounded-full bg-gradient-to-b from-white/50 via-transparent to-black/[0.04] dark:from-white/15 dark:to-black/25"
      />
      <span
        aria-hidden
        className={cn(
          "pointer-events-none absolute inset-y-1.5 left-0 z-0 rounded-full",
          "shadow-[inset_0_1px_0_rgba(255,255,255,0.2),0_6px_16px_-8px_rgba(0,0,0,0.55)]",
          "ring-1 ring-black/25",
          ready && !prefersReducedMotion
            ? "transition-[transform,width] duration-500 ease-[cubic-bezier(0.32,0.72,0,1)]"
            : "transition-none"
        )}
        style={{
          backgroundColor: LIQUID_GLASS_PILL_BG,
          width: Math.max(indicator.width, 0),
          transform: `translate3d(${indicator.left}px, 0, 0)`,
          opacity: indicator.width > 0 ? 1 : 0,
        }}
      >
        <span className="absolute inset-x-3 top-px h-px rounded-full bg-gradient-to-r from-transparent via-white/40 to-transparent" />
        <span className="absolute inset-0 rounded-full bg-[radial-gradient(120%_90%_at_50%_-30%,rgba(255,255,255,0.18),transparent_55%)]" />
      </span>
      {children}
    </As>
  );
}

export function liquidGlassItemLabelClass(active: boolean): string {
  return active ? "hover:brightness-110" : "text-foreground/80 hover:opacity-100";
}
