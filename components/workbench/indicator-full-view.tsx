"use client";

// Full-view route body for an indicator, shared by both canonical shapes:
//   /workbench/indicators/<value>                 (overview)
//   /workbench/<tab>/indicators/<value>           (a specific tab)
// The route param may be the indicator VALUE (canonical) or its id (legacy /
// deep links) — either resolves. On mount we normalize the address bar to the
// canonical value(+tab) form.

import { useEffect, useMemo } from "react";
import Link from "next/link";
import { useStore } from "@/lib/store";
import { IndicatorDetailPanel } from "@/components/workbench/indicator-detail-panel";
import { canonicalIndicatorHref } from "@/lib/entity-overlay-url";
import type { IndicatorTab } from "@/lib/indicator-detail-tabs";
import { ArrowLeft } from "lucide-react";

function decodeRouteParam(param: string): string {
  try {
    return decodeURIComponent(param);
  } catch {
    return param;
  }
}

function resolveIndicator(
  indicators: { id: string; value: string }[],
  rawParam: string
) {
  const decoded = decodeRouteParam(rawParam).trim();
  const lower = decoded.toLowerCase();
  return (
    indicators.find((i) => i.id === decoded || i.id === rawParam) ??
    indicators.find((i) => i.value === decoded || i.value.toLowerCase() === lower) ??
    null
  );
}

export function IndicatorFullView({ param, tab }: { param: string; tab?: IndicatorTab }) {
  const indicators = useStore((s) => s.indicators);
  const persistenceHydration = useStore((s) => s.persistenceHydration);
  const indicator = useMemo(
    () => resolveIndicator(indicators, param),
    [indicators, param]
  );
  const resolvedId = indicator?.id ?? param;
  const value = indicator?.value;
  const stillLoading =
    !indicator &&
    (persistenceHydration === "idle" || persistenceHydration === "loading");

  // Normalize the URL to the clean value(+tab) form — upgrades an id link
  // (/workbench/indicators/ind_007) or an encoded value to the canonical path.
  useEffect(() => {
    if (!value || typeof window === "undefined") return;
    const target = canonicalIndicatorHref(value, tab ?? null);
    const current = window.location.pathname + window.location.search;
    if (current !== target) window.history.replaceState(window.history.state, "", target);
  }, [value, tab]);

  const onTabChange = (next: IndicatorTab) => {
    if (typeof window === "undefined" || !value) return;
    window.history.replaceState(window.history.state, "", canonicalIndicatorHref(value, next));
  };

  return (
    <div className="space-y-4">
      <Link
        href="/workbench/indicators"
        className="inline-flex items-center gap-1 text-[15px] text-foreground/70 hover:text-foreground"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to inventory
      </Link>
      <div className="rounded-xl border border-foreground/[0.08] bg-card">
        {stillLoading ? (
          <div className="p-6 text-[15px] text-foreground/70">Loading indicator…</div>
        ) : (
          <IndicatorDetailPanel id={resolvedId} initialTab={tab} onTabChange={onTabChange} />
        )}
      </div>
    </div>
  );
}
