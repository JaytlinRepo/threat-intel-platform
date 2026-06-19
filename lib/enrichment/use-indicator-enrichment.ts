"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  enrichIndicatorAction,
  EnrichmentRefreshCooldownError,
} from "@/lib/enrichment/actions";
import { applicableEnrichmentKinds } from "@/lib/enrichment/orchestrator";
import {
  canManualRefreshNow,
  nextManualRefreshAt,
} from "@/lib/enrichment/refresh-cooldown";
import type { EnrichmentResult } from "@/lib/enrichment/types";
import { useStore } from "@/lib/store";
import type { Indicator } from "@/lib/types";
import { can } from "@/lib/rbac";

/**
 * On indicator open: enrich from shared cache (auto). Manual refresh is limited
 * to once per day and bypasses cache for live vendor APIs.
 */
export function useIndicatorEnrichment(indicator: Indicator | undefined) {
  const user = useStore((s) => s.users.find((u) => u.id === s.currentUserId)!);
  const applyIndicatorEnrichment = useStore((s) => s.applyIndicatorEnrichment);

  const [loading, setLoading] = useState(false);
  const [lastResult, setLastResult] = useState<EnrichmentResult | null>(null);
  const [lastAttached, setLastAttached] = useState<number | null>(null);
  const [refreshError, setRefreshError] = useState<string | null>(null);
  const [autoLoadError, setAutoLoadError] = useState<string | null>(null);
  const inFlight = useRef<string | null>(null);

  const kinds = indicator ? applicableEnrichmentKinds(indicator.type) : [];
  const canEnrich =
    can(user.role, "evidence.add") || can(user.role, "indicator.submit");
  const manualRefreshAvailable = indicator
    ? canManualRefreshNow(indicator.lastManualEnrichmentAt)
    : false;
  const nextRefreshAt = indicator
    ? nextManualRefreshAt(indicator.lastManualEnrichmentAt)
    : null;

  const runEnrichment = useCallback(
    async (target: Indicator, mode: "auto" | "manual") => {
      if (!canEnrich || kinds.length === 0) return;
      if (mode === "manual" && !canManualRefreshNow(target.lastManualEnrichmentAt)) {
        return;
      }
      const flightKey = `${target.id}:${mode}`;
      if (inFlight.current === flightKey) return;
      inFlight.current = flightKey;
      setLoading(true);
      if (mode === "manual") setRefreshError(null);
      if (mode === "auto") setAutoLoadError(null);
      try {
        const result = await enrichIndicatorAction({
          role: user.role,
          indicatorId: target.id,
          indicatorType: target.type,
          indicatorValue: target.value,
          mode,
          lastManualEnrichmentAt: target.lastManualEnrichmentAt,
        });
        setLastResult(result);
        const { evidenceCreated } = applyIndicatorEnrichment(target.id, result, {
          manual: mode === "manual",
          lastManualEnrichmentAt: result.lastManualEnrichmentAt,
        });
        setLastAttached(evidenceCreated);
      } catch (err) {
        if (mode === "manual" && err instanceof EnrichmentRefreshCooldownError) {
          setRefreshError(
            `Manual refresh is limited to once per day. Available again ${err.nextAvailableAt.toLocaleString()}.`
          );
        } else if (mode === "manual") {
          setRefreshError(err instanceof Error ? err.message : String(err));
        } else {
          setAutoLoadError(err instanceof Error ? err.message : String(err));
        }
      } finally {
        if (inFlight.current === flightKey) inFlight.current = null;
        setLoading(false);
      }
    },
    [applyIndicatorEnrichment, canEnrich, kinds.length, user.role]
  );

  useEffect(() => {
    if (!indicator || !canEnrich || kinds.length === 0) return;
    void runEnrichment(indicator, "auto");
  }, [indicator?.id, indicator?.type, indicator?.value, canEnrich, kinds.length, runEnrichment]);

  const refresh = useCallback(() => {
    if (!indicator || !manualRefreshAvailable) return;
    inFlight.current = null;
    void runEnrichment(indicator, "manual");
  }, [indicator, manualRefreshAvailable, runEnrichment]);

  return {
    kinds,
    loading,
    lastResult,
    lastAttached,
    canRefresh: canEnrich && manualRefreshAvailable,
    manualRefreshAvailable,
    nextRefreshAt,
    refreshError,
    autoLoadError,
    refresh,
  };
}

export type IndicatorEnrichmentState = ReturnType<typeof useIndicatorEnrichment>;
