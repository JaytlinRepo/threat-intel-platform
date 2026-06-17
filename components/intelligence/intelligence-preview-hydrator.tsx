"use client";

import { useEffect } from "react";
import { useStore } from "@/lib/store";
import { isIntelligenceSurfaceEmpty } from "@/lib/intelligence-preview";

/** Loads sample intel when the tenant has no threat groups or indicators yet. */
export function IntelligencePreviewHydrator() {
  const threatGroups = useStore((s) => s.threatGroups);
  const indicators = useStore((s) => s.indicators);
  const seedIntelligencePreview = useStore((s) => s.seedIntelligencePreview);

  useEffect(() => {
    if (!isIntelligenceSurfaceEmpty({ threatGroups, indicators })) return;
    seedIntelligencePreview();
  }, [threatGroups, indicators, seedIntelligencePreview]);

  return null;
}
