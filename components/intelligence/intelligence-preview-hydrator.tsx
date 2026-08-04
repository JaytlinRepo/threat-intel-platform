"use client";

import { useEffect } from "react";
import { useStore } from "@/lib/store";
import { isIntelligenceSurfaceEmpty } from "@/lib/intelligence-preview";
import { isPersistenceEnabledClient } from "@/lib/persistence/config";

/**
 * Loads sample intel when the tenant has no threat groups or indicators yet.
 * Persistence mode never auto-seeds — empty DB slices stay empty so the UI
 * matches MCP / Postgres for the signed-in tenant (decisions §48).
 */
export function IntelligencePreviewHydrator() {
  const threatGroups = useStore((s) => s.threatGroups);
  const indicators = useStore((s) => s.indicators);
  const seedIntelligencePreview = useStore((s) => s.seedIntelligencePreview);

  useEffect(() => {
    if (isPersistenceEnabledClient()) return;
    if (!isIntelligenceSurfaceEmpty({ threatGroups, indicators })) return;
    seedIntelligencePreview();
  }, [threatGroups, indicators, seedIntelligencePreview]);

  return null;
}
