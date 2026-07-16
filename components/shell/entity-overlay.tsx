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
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ArrowUpRight, X } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  ENTITY_OVERLAY_LABEL,
  entityHref,
  type EntityKind,
} from "@/lib/entity-overlay-paths";
import {
  applyIndicatorOverlayToSearchParams,
  indicatorIdFromSearchParams,
  indicatorTabFromSearchParams,
  usesLegacyIndicatorSelectedParam,
} from "@/lib/entity-overlay-url";
import type { IndicatorTab } from "@/lib/indicator-detail-tabs";
import { IndicatorDetailPanel } from "@/components/workbench/indicator-detail-panel";
import { ThreatGroupDetailPanel } from "@/components/intelligence/threat-group-detail-panel";
import { VulnerabilityDetailPanel } from "@/components/intelligence/vulnerability-detail-panel";
import { ClusterDetailPanel } from "@/components/intelligence/cluster-detail-panel";
import { agentRailAwareBackdropStyle } from "@/lib/agent/rail-layout";

interface EntityTarget {
  kind: EntityKind;
  id: string;
}

interface EntityOverlayContextValue {
  open: (kind: EntityKind, id: string) => void;
  openIndicator: (id: string, options?: { tab?: IndicatorTab }) => void;
  openThreatGroup: (id: string) => void;
  openCluster: (id: string) => void;
  close: () => void;
  closeAll: () => void;
  target: EntityTarget | null;
  stack: EntityTarget[];
  stackDepth: number;
}

const EntityOverlayContext = createContext<EntityOverlayContextValue | null>(null);

export function EntityOverlayProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const searchKey = searchParams.toString();
  const [stack, setStack] = useState<EntityTarget[]>([]);
  const target = stack[stack.length - 1] ?? null;
  const stackRef = useRef(stack);
  stackRef.current = stack;
  const pendingUrlIndicatorRef = useRef<string | null>(null);
  const pendingIndicatorTabRef = useRef<IndicatorTab | null>(null);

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

  const openIndicator = useCallback(
    (id: string, options?: { tab?: IndicatorTab }) => {
      const tab = options?.tab;
      if (tab) pendingIndicatorTabRef.current = tab;

      const top = stackRef.current[stackRef.current.length - 1];
      const alreadyOpen = top?.kind === "indicator" && top.id === id;

      if (!alreadyOpen) {
        open("indicator", id);
      } else if (tab) {
        const urlId = indicatorIdFromSearchParams(searchParams, pathname);
        const urlTab = indicatorTabFromSearchParams(searchParams);
        if (urlId !== id || urlTab !== tab) {
          const next = applyIndicatorOverlayToSearchParams(
            new URLSearchParams(searchParams.toString()),
            id,
            pathname,
            { tab }
          );
          const qs = next.toString();
          router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
        }
        pendingIndicatorTabRef.current = null;
      }
    },
    [open, router, pathname, searchKey, searchParams]
  );
  const openThreatGroup = useCallback((id: string) => open("threat_group", id), [open]);
  const openCluster = useCallback((id: string) => open("cluster", id), [open]);

  // Restore overlay from URL on load / refresh (and legacy ?selected= back links).
  useEffect(() => {
    const urlId = indicatorIdFromSearchParams(searchParams, pathname);
    if (!urlId) {
      pendingUrlIndicatorRef.current = null;
      return;
    }

    const current = stackRef.current;
    const top = current[current.length - 1];
    if (top?.kind === "indicator" && top.id === urlId) {
      pendingUrlIndicatorRef.current = null;
      return;
    }

    const rootIndicator = current.find((t) => t.kind === "indicator");
    if (rootIndicator?.id === urlId && current.length > 1) {
      pendingUrlIndicatorRef.current = null;
      return;
    }

    pendingUrlIndicatorRef.current = urlId;

    if (current.length === 0) {
      openIndicator(urlId);
      return;
    }

    setStack([{ kind: "indicator", id: urlId }]);
  }, [searchKey, pathname, openIndicator, searchParams]);

  // Keep indicator id in the URL while the overlay is open so refresh stays in context.
  useEffect(() => {
    const top = stack[stack.length - 1];
    const stackId = top?.kind === "indicator" ? top.id : null;
    const urlId = indicatorIdFromSearchParams(searchParams, pathname);
    const legacySelected = usesLegacyIndicatorSelectedParam(searchParams, pathname);

    if (stackId === urlId && !legacySelected) {
      pendingUrlIndicatorRef.current = null;
      return;
    }

    if (!stackId && urlId && pendingUrlIndicatorRef.current === urlId) {
      return;
    }

    pendingUrlIndicatorRef.current = null;

    const urlTab =
      !pendingIndicatorTabRef.current && stackId === urlId
        ? indicatorTabFromSearchParams(searchParams)
        : null;

    const next = applyIndicatorOverlayToSearchParams(
      new URLSearchParams(searchKey),
      stackId,
      pathname,
      { tab: pendingIndicatorTabRef.current ?? urlTab }
    );
    pendingIndicatorTabRef.current = null;
    const qs = next.toString();
    const href = qs ? `${pathname}?${qs}` : pathname;
    const current = searchKey ? `${pathname}?${searchKey}` : pathname;
    if (href === current) return;
    router.replace(href, { scroll: false });
  }, [stack, pathname, searchKey, searchParams, router]);

  const value = useMemo(
    () => ({
      open,
      openIndicator,
      openThreatGroup,
      openCluster,
      close,
      closeAll,
      target,
      stack,
      stackDepth: stack.length,
    }),
    [open, openIndicator, openThreatGroup, openCluster, close, closeAll, target, stack]
  );

  return (
    <EntityOverlayContext.Provider value={value}>
      {children}
      <EntityQuickLook stack={stack} onClose={close} onCloseAll={closeAll} />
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
}: {
  stack: EntityTarget[];
  onClose: () => void;
  onCloseAll: () => void;
}) {
  const router = useRouter();
  const target = stack[stack.length - 1] ?? null;
  const parent = stack.length > 1 ? stack[stack.length - 2] : null;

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
          "flex w-full flex-col overflow-hidden rounded-xl border border-foreground/10 bg-card shadow-2xl",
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
            <IndicatorDetailPanel id={target.id} variant="overlay" />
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
