"use client";

// Full-view route body for an indicator, shared by both canonical shapes:
//   /workbench/indicators/<value>                 (overview)
//   /workbench/<tab>/indicators/<value>           (a specific tab)
// The route param may be the indicator VALUE (canonical) or its id (legacy /
// deep links) — either resolves. On mount we normalize the address bar to the
// canonical value(+tab) form.

import { useEffect } from "react";
import Link from "next/link";
import { useStore } from "@/lib/store";
import { IndicatorDetailPanel } from "@/components/workbench/indicator-detail-panel";
import { canonicalIndicatorHref } from "@/lib/entity-overlay-url";
import type { IndicatorTab } from "@/lib/indicator-detail-tabs";
import { ArrowLeft } from "lucide-react";

export function IndicatorFullView({ param, tab }: { param: string; tab?: IndicatorTab }) {
  const indicators = useStore((s) => s.indicators);
  const indicator = indicators.find((i) => i.value === param || i.id === param);
  const resolvedId = indicator?.id ?? param;
  const value = indicator?.value;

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
      <div className="rounded-xl border border-foreground/[0.08] bg-gradient-to-b from-foreground/[0.03] to-transparent">
        <IndicatorDetailPanel id={resolvedId} initialTab={tab} onTabChange={onTabChange} />
      </div>
    </div>
  );
}
