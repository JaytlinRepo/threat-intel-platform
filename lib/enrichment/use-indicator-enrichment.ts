"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { enrichIndicatorAction } from "@/lib/enrichment/actions";
import { EnrichmentRefreshCooldownError } from "@/lib/enrichment/refresh-cooldown";
import { applicableEnrichmentKinds } from "@/lib/enrichment/applicable-kinds";
import {
  beginInteractiveEnrichmentPriority,
  endInteractiveEnrichmentPriority,
} from "@/lib/enrichment/client-enrichment-queue";
import {
  canManualRefreshNow,
  nextManualRefreshAt,
} from "@/lib/enrichment/refresh-cooldown";
import {
  enrichmentResultFromStoredEvidence,
  indicatorHasStoredVendorEnrichment,
} from "@/lib/enrichment/stored-vendor-data";
import {
  latestStoredVendorEnrichmentAt,
  shouldSkipAutoEnrichment,
} from "@/lib/enrichment/enrichment-staleness";
import type { EnrichmentResult } from "@/lib/enrichment/types";
import { userFacingError } from "@/lib/user-facing-errors";
import { useStore, useSourcesMap } from "@/lib/store";
import type { Indicator } from "@/lib/types";
import { canEdit } from "@/lib/rbac";

/**
 * On indicator open: enrich when vendor data is missing or older than ~7 days.
 * Fresh enrichment on file is reused without calling vendor APIs.
 */
export function useIndicatorEnrichment(indicator: Indicator | undefined) {
  const user = useStore((s) => s.users.find((u) => u.id === s.currentUserId)!);
  const evidence = useStore((s) => s.evidence);
  const applyIndicatorEnrichment = useStore((s) => s.applyIndicatorEnrichment);
  const sources = useSourcesMap();

  const [loading, setLoading] = useState(false);
  const [fetchedResult, setFetchedResult] = useState<EnrichmentResult | null>(null);
  const [lastAttached, setLastAttached] = useState<number | null>(null);
  const [refreshError, setRefreshError] = useState<string | null>(null);
  const [autoLoadError, setAutoLoadError] = useState<string | null>(null);
  const inFlight = useRef<string | null>(null);
  const indicatorId = indicator?.id;

  const kinds = indicator ? applicableEnrichmentKinds(indicator.type) : [];
  const canEnrich = canEdit(user);
  const manualRefreshAvailable = indicator
    ? canManualRefreshNow(indicator.lastManualEnrichmentAt)
    : false;
  const nextRefreshAt = indicator
    ? nextManualRefreshAt(indicator.lastManualEnrichmentAt)
    : null;

  const hasStoredEnrichment = useMemo(
    () =>
      Boolean(indicator && indicatorHasStoredVendorEnrichment(indicator.id, evidence, sources)),
    [indicator, evidence, sources]
  );

  const skipAutoEnrichment = useMemo(
    () =>
      Boolean(indicator && shouldSkipAutoEnrichment(indicator.id, evidence, undefined, sources)),
    [indicator, evidence, sources]
  );

  const lastEnrichmentAt = useMemo(
    () =>
      indicator ? latestStoredVendorEnrichmentAt(indicator.id, evidence, sources) : undefined,
    [indicator, evidence, sources]
  );

  const storedResult = useMemo(
    () =>
      indicator && hasStoredEnrichment
        ? enrichmentResultFromStoredEvidence(indicator, evidence, sources)
        : null,
    [indicator, hasStoredEnrichment, evidence, sources]
  );

  useEffect(() => {
    setFetchedResult(null);
    setLastAttached(null);
    setLoading(false);
    inFlight.current = null;
  }, [indicatorId]);

  useEffect(() => {
    if (!indicatorId) return;
    beginInteractiveEnrichmentPriority(indicatorId);
    return () => endInteractiveEnrichmentPriority(indicatorId);
  }, [indicatorId]);

  const lastResult = fetchedResult ?? storedResult;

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
          actorId: user.id,
          canRead: user.canRead,
          canEdit: user.canEdit,
          canSubmitIndicators: user.canSubmitIndicators,
          indicatorId: target.id,
          indicatorType: target.type,
          indicatorValue: target.value,
          mode,
          lastManualEnrichmentAt: target.lastManualEnrichmentAt,
        });
        setFetchedResult(result);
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
          setRefreshError(userFacingError(err, "enrichment"));
        } else {
          setAutoLoadError(userFacingError(err, "enrichment"));
        }
      } finally {
        if (inFlight.current === flightKey) inFlight.current = null;
        setLoading(false);
      }
    },
    [applyIndicatorEnrichment, canEnrich, kinds.length, user]
  );

  useEffect(() => {
    if (!indicator || !canEnrich || kinds.length === 0) return;
    if (skipAutoEnrichment) return;
    void runEnrichment(indicator, "auto");
  }, [
    indicator?.id,
    indicator?.type,
    indicator?.value,
    canEnrich,
    kinds.length,
    skipAutoEnrichment,
    runEnrichment,
  ]);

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
    hasStoredEnrichment,
    skipAutoEnrichment,
    lastEnrichmentAt,
    canRefresh: canEnrich && manualRefreshAvailable,
    manualRefreshAvailable,
    nextRefreshAt,
    refreshError,
    autoLoadError,
    refresh,
  };
}

export type IndicatorEnrichmentState = ReturnType<typeof useIndicatorEnrichment>;
