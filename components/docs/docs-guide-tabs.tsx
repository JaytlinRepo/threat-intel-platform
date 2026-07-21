"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const DOC_GUIDES = [
  {
    href: "/docs",
    label: "Lookup guide",
    match: (path: string) => path === "/docs" || path === "/docs/",
  },
  {
    href: "/docs/releases",
    label: "Releases",
    match: (path: string) => path.startsWith("/docs/releases"),
  },
  {
    href: "/news?from=docs",
    label: "News",
    match: (path: string) => path === "/news" || path.startsWith("/news/"),
  },
  {
    href: "/docs/skills",
    label: "Skills",
    match: (path: string) => path.startsWith("/docs/skills"),
  },
  {
    href: "/docs/mcp",
    label: "Remote MCP",
    match: (path: string) => path.startsWith("/docs/mcp"),
  },
  {
    href: "/docs/api",
    label: "API v1",
    match: (path: string) => path.startsWith("/docs/api"),
  },
] as const;

type IndicatorBox = { left: number; width: number };

const PILL_BG = "#0B1018";
const PILL_LABEL = "#F3F4F4";

function activeGuideIndex(pathname: string): number {
  const matched = DOC_GUIDES.findIndex((guide) => guide.match(pathname));
  return matched >= 0 ? matched : 0;
}

/**
 * Frosted liquid-glass guide strip with a sliding navy selection pill.
 * Kept mounted via app/docs/layout.tsx so the slide is visible.
 */
export function DocsGuideTabs() {
  const pathname = usePathname() || "/docs";
  const trackRef = useRef<HTMLElement>(null);
  const tabRefs = useRef<Array<HTMLAnchorElement | null>>([]);
  const [indicator, setIndicator] = useState<IndicatorBox>({ left: 0, width: 0 });
  const [ready, setReady] = useState(false);
  const [pendingIndex, setPendingIndex] = useState<number | null>(null);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  const routeIndex = activeGuideIndex(pathname);
  const visualIndex = pendingIndex ?? routeIndex;

  const measure = useCallback((index: number): IndicatorBox | null => {
    const track = trackRef.current;
    const tab = tabRefs.current[index];
    if (!track || !tab) return null;
    return {
      left: tab.offsetLeft,
      width: tab.offsetWidth,
    };
  }, []);

  const syncToIndex = useCallback(
    (index: number) => {
      const next = measure(index);
      if (!next || next.width <= 0) return;
      setIndicator(next);
    },
    [measure]
  );

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const syncMotion = () => setPrefersReducedMotion(media.matches);
    syncMotion();
    media.addEventListener("change", syncMotion);
    return () => media.removeEventListener("change", syncMotion);
  }, []);

  useEffect(() => {
    setPendingIndex(null);
  }, [pathname]);

  useLayoutEffect(() => {
    syncToIndex(visualIndex);
    const frame = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(frame);
  }, [syncToIndex, visualIndex]);

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    const onResize = () => syncToIndex(visualIndex);
    const observer = new ResizeObserver(onResize);
    observer.observe(track);
    window.addEventListener("resize", onResize);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", onResize);
    };
  }, [syncToIndex, visualIndex]);

  return (
    <nav
      ref={trackRef}
      aria-label="Documentation guides"
      className={cn(
        "relative isolate inline-flex max-w-full flex-nowrap items-center overflow-x-auto rounded-full p-[3px]",
        "border border-foreground/15",
        "bg-white/55 dark:bg-white/[0.08]",
        "shadow-[inset_0_1px_0_rgba(255,255,255,0.7),0_8px_28px_-18px_rgba(0,0,0,0.35)]",
        "backdrop-blur-xl backdrop-saturate-150"
      )}
    >
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0 rounded-full bg-gradient-to-b from-white/50 via-transparent to-black/[0.04] dark:from-white/15 dark:to-black/25"
      />

      <span
        aria-hidden
        className={cn(
          "pointer-events-none absolute top-[3px] bottom-[3px] left-0 z-0 rounded-full",
          "shadow-[inset_0_1px_0_rgba(255,255,255,0.2),0_6px_16px_-8px_rgba(0,0,0,0.55)]",
          "ring-1 ring-black/25",
          ready && !prefersReducedMotion
            ? "transition-[transform,width] duration-500 ease-[cubic-bezier(0.32,0.72,0,1)]"
            : "transition-none"
        )}
        style={{
          backgroundColor: PILL_BG,
          width: Math.max(indicator.width, 0),
          transform: `translate3d(${indicator.left}px, 0, 0)`,
          opacity: indicator.width > 0 ? 1 : 0,
        }}
      >
        <span className="absolute inset-x-3 top-px h-px rounded-full bg-gradient-to-r from-transparent via-white/40 to-transparent" />
        <span className="absolute inset-0 rounded-full bg-[radial-gradient(120%_90%_at_50%_-30%,rgba(255,255,255,0.18),transparent_55%)]" />
      </span>

      {DOC_GUIDES.map((guide, index) => {
        const active = index === visualIndex;
        return (
          <Link
            key={guide.href}
            href={guide.href}
            ref={(node) => {
              tabRefs.current[index] = node;
            }}
            onClick={() => {
              setPendingIndex(index);
              setReady(true);
              syncToIndex(index);
            }}
            className={cn(
              "relative z-10 shrink-0 whitespace-nowrap rounded-full px-3.5 py-1.5 text-[13px] font-medium transition-colors duration-300",
              active ? "hover:brightness-110" : "hover:opacity-100"
            )}
            style={{ color: active ? PILL_LABEL : undefined }}
            aria-current={active ? "page" : undefined}
          >
            <span
              className={cn(!active && "text-foreground/80")}
              style={active ? { color: PILL_LABEL } : undefined}
            >
              {guide.label}
            </span>
          </Link>
        );
      })}
    </nav>
  );
}
