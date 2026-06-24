"use client";

import { useMemo } from "react";
import { computeIndicatorRecommendation } from "@/lib/indicator-recommendation";
import { correlateIndicatorToAssets } from "@/lib/org-context";
import { useStore } from "@/lib/store";
import type { Evidence, Indicator, Source, Verdict } from "@/lib/types";

/** Shared org context + platform recommendation for an indicator. */
export function useIndicatorRecommendation(
  indicator: Indicator,
  verdict: Verdict,
  evidence: Evidence[],
  sources: Record<string, Source>
) {
  const tenantAssets = useStore((s) => s.tenantAssets);

  const orgContext = useMemo(
    () => correlateIndicatorToAssets(indicator, tenantAssets),
    [indicator, tenantAssets]
  );

  const recommendation = useMemo(
    () => computeIndicatorRecommendation(indicator, verdict, evidence, sources, orgContext),
    [indicator, verdict, evidence, sources, orgContext]
  );

  return { orgContext, recommendation };
}
