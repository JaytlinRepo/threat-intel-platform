"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import dynamic from "next/dynamic";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ArrowUpRight, X } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  ENTITY_OVERLAY_LABEL,
  entityHref,
  type EntityKind,
} from "@/lib/entity-overlay-paths";
import {
  indicatorIdFromSearchParams,
  overlayIndicatorHref,
  stripIndicatorOverlayParams,
} from "@/lib/entity-overlay-url";
import type { IndicatorTab } from "@/lib/indicator-detail-tabs";
import { AddToAnalystButton } from "@/components/analyst/add-to-analyst-button";
import { agentRailAwareBackdropStyle } from "@/lib/agent/rail-layout";
import { useStore } from "@/lib/store";

// Each of these panels is a self-contained detail surface only mounted once an
// entity overlay is opened — load them on demand instead of in the initial
// bundle every page pays for via EntityOverlayProvider.
const IndicatorDetailPanel = dynamic(
  () => import("@/components/workbench/indicator-detail-panel").then((mod) => mod.IndicatorDetailPanel),
  { ssr: false }
);
const ThreatGroupDetailPanel = dynamic(
  () => import("@/components/intelligence/threat-group-detail-panel").then((mod) => mod.ThreatGroupDetailPanel),
  { ssr: false }
);
const VulnerabilityDetailPanel = dynamic(
  () => import("@/components/intelligence/vulnerability-detail-panel").then((mod) => mod.VulnerabilityDetailPanel),
  { ssr: false }
);
const ClusterDetailPanel = dynamic(
  () => import("@/components/intelligence/cluster-detail-panel").then((mod) => mod.ClusterDetailPanel),
  { ssr: false }
);

interface EntityTarget {
  kind: EntityKind;
  id: string;
  /** For indicators: the tab to open on, and what the address bar mirrors. */
  tab?: IndicatorTab;
}

interface EntityOverlayContextValue {
  open: (kind: EntityKind, id: string) => void;
  openIndicator: (id: string, options?: { tab?: IndicatorTab }) => void;
  openThreatGroup: (id: string) => void;
  openCluster: (id: string) => void;
  /** Switch the open indicator's tab (updates the address bar). */
  setIndicatorTab: (tab: IndicatorTab) => void;
  close: () => void;
  closeAll: () => void;
  target: EntityTarget | null;
  stack: EntityTarget[];
  stackDepth: number;
}

const EntityOverlayContext = createContext<EntityOverlayContextValue | null>(null);

export function EntityOverlayProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const searchKey = searchParams.toString();
  const [stack, setStack] = useState<EntityTarget[]>([]);
  const target = stack[stack.length - 1] ?? null;
  const stackRef = useRef(stack);
  stackRef.current = stack;
  // The URL to restore when the indicator overlay closes — i.e. the screen you
  // opened the indicator from. Saved the moment we first swap the address bar to
  // the indicator's own path, cleared once we've navigated back.
  const baseUrlRef = useRef<string | null>(null);

  const close = useCallback(() => {
    setStack((prev) => (prev.length <= 1 ? [] : prev.slice(0, -1)));
  }, []);

  const closeAll = useCallback(() => setStack([]), []);

  const open = useCallback((kind: EntityKind, id: string) => {
    const next: EntityTarget = { kind, id };
    setStack((prev) => {
      const top = prev[prev.length - 1];
      if (top?.kind === kind && top?.id === id) return prev;
      if (prev.length > 0) return [...prev, next];
      return [next];
    });
  }, []);

  // Reflect the open indicator in the address bar as its own canonical path,
  // WITHOUT a Next navigation (the page underneath the overlay stays put). On
  // close, hop back to the saved base URL. Reads window.location directly so it
  // never acts on a stale render.
  const syncIndicatorUrl = useCallback(
    (indicatorId: string | null, tab: IndicatorTab | null) => {
      if (typeof window === "undefined") return;
      const currentHref = window.location.pathname + window.location.search;
      if (indicatorId) {
        // Stay on the current path and only set overlay query params. Writing the
        // indicator's canonical path via replaceState drops workbench filters and
        // desyncs the App Router (usePathname still points at the page underneath).
        if (baseUrlRef.current === null) {
          baseUrlRef.current = stripIndicatorOverlayParams(currentHref);
        }
        const base = baseUrlRef.current;
        const [basePath, baseQuery = ""] = base.split("?");
        const target = overlayIndicatorHref(
          basePath,
          new URLSearchParams(baseQuery),
          indicatorId,
          tab ? { tab } : undefined
        );
        if (currentHref === target) return;
        window.history.replaceState(
          { ...window.history.state, as: target, url: target },
          "",
          target
        );
      } else if (baseUrlRef.current !== null) {
        const base = baseUrlRef.current;
        baseUrlRef.current = null;
        if (base !== currentHref) {
          window.history.replaceState(
            { ...window.history.state, as: base, url: base },
            "",
            base
          );
        }
      }
    },
    []
  );

  const openIndicator = useCallback((id: string, options?: { tab?: IndicatorTab }) => {
    const tab = options?.tab;
    setStack((prev) => {
      const top = prev[prev.length - 1];
      if (top?.kind === "indicator" && top.id === id) {
        // Already open — only re-render if the requested tab differs.
        if (!tab || top.tab === tab) return prev;
        const next = [...prev];
        next[next.length - 1] = { ...top, tab };
        return next;
      }
      const entry: EntityTarget = { kind: "indicator", id, tab };
      return prev.length > 0 ? [...prev, entry] : [entry];
    });
  }, []);
  const openThreatGroup = useCallback((id: string) => open("threat_group", id), [open]);
  const openCluster = useCallback((id: string) => open("cluster", id), [open]);

  // Switch the tab of the currently-open indicator (also mirrors to the URL via
  // the stack-change effect below).
  const setIndicatorTab = useCallback((tab: IndicatorTab) => {
    setStack((prev) => {
      const top = prev[prev.length - 1];
      if (top?.kind !== "indicator" || top.tab === tab) return prev;
      const next = [...prev];
      next[next.length - 1] = { ...top, tab };
      return next;
    });
  }, []);

  // Open the overlay from an inbound/deep-link query param (?indicator=, or the
  // legacy ?selected= on the inventory). Query-only on purpose: a real load of an
  // indicator's canonical PATH renders the full-view page, so we must not also
  // pop an overlay over it.
  useEffect(() => {
    const urlId = indicatorIdFromSearchParams(searchParams, pathname);
    if (!urlId) return;

    const current = stackRef.current;
    const top = current[current.length - 1];
    if (top?.kind === "indicator" && top.id === urlId) return;

    const rootIndicator = current.find((t) => t.kind === "indicator");
    if (rootIndicator?.id === urlId && current.length > 1) return;

    if (current.length === 0) {
      openIndicator(urlId);
      return;
    }

    setStack([{ kind: "indicator", id: urlId }]);
  }, [searchKey, pathname, openIndicator, searchParams]);

  // Mirror the open indicator into the address bar as its canonical path. Runs on
  // stack changes only; syncIndicatorUrl reads window.location itself, so the
  // history write it makes can't feed back into this effect and loop.
  useEffect(() => {
    const top = stack[stack.length - 1];
    const indicatorId = top?.kind === "indicator" ? top.id : null;
    const tab = top?.kind === "indicator" ? top.tab ?? null : null;
    syncIndicatorUrl(indicatorId, tab);
  }, [stack, syncIndicatorUrl]);

  const value = useMemo(
    () => ({
      open,
      openIndicator,
      openThreatGroup,
      openCluster,
      setIndicatorTab,
      close,
      closeAll,
      target,
      stack,
      stackDepth: stack.length,
    }),
    [open, openIndicator, openThreatGroup, openCluster, setIndicatorTab, close, closeAll, target, stack]
  );

  return (
    <EntityOverlayContext.Provider value={value}>
      {children}
      <EntityQuickLook
        stack={stack}
        onClose={close}
        onCloseAll={closeAll}
        onIndicatorTabChange={setIndicatorTab}
      />
    </EntityOverlayContext.Provider>
  );
}

export function useEntityOverlay(): EntityOverlayContextValue {
  const ctx = useContext(EntityOverlayContext);
  if (!ctx) {
    throw new Error("useEntityOverlay must be used within EntityOverlayProvider");
  }
  return ctx;
}

export function EntityLink({
  kind,
  id,
  className,
  children,
  onClick,
  ...props
}: {
  kind: EntityKind;
  id: string;
  className?: string;
  children: ReactNode;
} & Omit<React.ComponentProps<typeof Link>, "href" | "onClick"> & {
    onClick?: (e: React.MouseEvent<HTMLAnchorElement>) => void;
  }) {
  const { open } = useEntityOverlay();
  const href = entityHref(kind, id);

  return (
    <Link
      href={href}
      className={className}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        onClick?.(e);
        open(kind, id);
      }}
      {...props}
    >
      {children}
    </Link>
  );
}

const OVERLAY_PANEL_WIDE = "max-w-[min(96vw,72rem)]";
const OVERLAY_PANEL_TALL = "h-[min(96vh,1080px)]";

const OVERLAY_WIDTH: Record<EntityKind, string> = {
  indicator: OVERLAY_PANEL_WIDE,
  threat_group: OVERLAY_PANEL_WIDE,
  cluster: OVERLAY_PANEL_WIDE,
  vulnerability: OVERLAY_PANEL_WIDE,
};

const OVERLAY_HEIGHT: Record<EntityKind, string> = {
  indicator: OVERLAY_PANEL_TALL,
  threat_group: OVERLAY_PANEL_TALL,
  cluster: OVERLAY_PANEL_TALL,
  vulnerability: OVERLAY_PANEL_TALL,
};

function EntityQuickLook({
  stack,
  onClose,
  onCloseAll,
  onIndicatorTabChange,
}: {
  stack: EntityTarget[];
  onClose: () => void;
  onCloseAll: () => void;
  onIndicatorTabChange: (tab: IndicatorTab) => void;
}) {
  const router = useRouter();
  const target = stack[stack.length - 1] ?? null;
  const parent = stack.length > 1 ? stack[stack.length - 2] : null;
  const indicators = useStore((s) => s.indicators);
  const threatGroups = useStore((s) => s.threatGroups);
  const vulnerabilities = useStore((s) => s.vulnerabilities);

  const addLabel = useMemo(() => {
    if (!target) return "";
    if (target.kind === "indicator") {
      return indicators.find((row) => row.id === target.id)?.value ?? target.id;
    }
    if (target.kind === "threat_group") {
      return (
        threatGroups.find((row) => row.id === target.id)?.canonicalName ?? target.id
      );
    }
    if (target.kind === "vulnerability") {
      return vulnerabilities.find((row) => row.id === target.id)?.cveId ?? target.id;
    }
    return target.id;
  }, [target, indicators, threatGroups, vulnerabilities]);

  useEffect(() => {
    if (!target) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [target, onClose]);

  if (!target || typeof window === "undefined") return null;

  const fullHref = entityHref(target.kind, target.id);
  const showFullViewLink = target.kind !== "indicator";

  function openFullView(e: React.MouseEvent<HTMLAnchorElement>) {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) {
      onCloseAll();
      return;
    }
    e.preventDefault();
    onCloseAll();
    router.push(fullHref);
  }

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={ENTITY_OVERLAY_LABEL[target.kind]}
      className="fixed top-0 bottom-0 left-0 z-[60] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 md:p-8"
      style={agentRailAwareBackdropStyle()}
      onClick={onClose}
    >
      <div
        className={cn(
          "flex w-full flex-col overflow-hidden rounded-xl border border-foreground/[0.08] bg-card shadow-2xl",
          OVERLAY_WIDTH[target.kind],
          OVERLAY_HEIGHT[target.kind]
        )}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-foreground/10 px-4 py-2.5">
          <div className="min-w-0">
            <div className="text-[12px] uppercase tracking-[0.18em] text-foreground/70">
              {ENTITY_OVERLAY_LABEL[target.kind]}
            </div>
            {parent && (
              <div className="mt-0.5 truncate text-[11px] text-foreground/65">
                Back to {ENTITY_OVERLAY_LABEL[parent.kind].toLowerCase()} on close
              </div>
            )}
          </div>
          <div className="flex items-center gap-3">
            <AddToAnalystButton
              entityKind={target.kind}
              entityId={target.id}
              label={addLabel}
              compact
              variant="ghost"
            />
            {showFullViewLink && (
              <Link
                href={fullHref}
                onClick={openFullView}
                className="inline-flex items-center gap-1 text-[13px] text-foreground/85 hover:text-foreground hover:underline underline-offset-2"
              >
                Open full view
                <ArrowUpRight className="h-3 w-3" />
              </Link>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label={parent ? "Back" : "Close"}
              className="rounded-md p-1 text-foreground/65 hover:bg-foreground/[0.06] hover:text-foreground"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          {target.kind === "indicator" && (
            <IndicatorDetailPanel
              id={target.id}
              variant="overlay"
              initialTab={target.tab}
              onTabChange={onIndicatorTabChange}
            />
          )}
          {target.kind === "threat_group" && (
            <div className="h-full overflow-y-auto p-4 md:p-5">
              <ThreatGroupDetailPanel id={target.id} />
            </div>
          )}
          {target.kind === "cluster" && (
            <div className="h-full overflow-y-auto p-4 md:p-5">
              <ClusterDetailPanel id={target.id} />
            </div>
          )}
          {target.kind === "vulnerability" && (
            <div className="h-full overflow-y-auto p-4 md:p-5">
              <VulnerabilityDetailPanel id={target.id} />
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
