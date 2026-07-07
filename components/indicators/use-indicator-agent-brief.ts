"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  getIndicatorBriefAzureStatusAction,
  getPersistedIndicatorBriefAction,
} from "@/lib/indicator-brief-actions";
import { requestIndicatorBriefGeneration } from "@/lib/indicator-brief-client";
import { isBriefGenerationAborted } from "@/lib/indicator-brief-abort";
import { buildDeterministicAgentBrief } from "@/lib/indicator-brief-deterministic";
import {
  getStoredIndicatorBrief,
  indicatorBriefStorageKey,
  setStoredIndicatorBrief,
} from "@/lib/indicator-brief-cache";
import {
  appendBriefBeat,
  applyBriefCacheEntry,
  BRIEF_BEAT_INTERVAL_MS,
  BRIEF_CACHE_PROBE_BEATS,
  BRIEF_HOLDING_AFTER_BEATS_MS,
  INDICATOR_BRIEF_VENDOR_WAIT_MAX_MS,
  scheduleBriefSynthesisWithSoftTimeout,
  waitMs,
} from "@/components/indicators/indicator-brief-hook-helpers";
import {
  buildThinkingBeatSequence,
  computeThinkingRevealDelay,
  nextHoldingLine,
} from "@/lib/indicator-brief-thinking-trace";
import type { IndicatorIntelProfile } from "@/lib/indicator-intel-profile";
import type {
  IndicatorAgentBrief,
  IndicatorBriefSource,
  IndicatorBriefToolContext,
} from "@/lib/indicator-brief-types";
import type { IndicatorSuggestedStep } from "@/lib/indicator-suggested-actions";
import { isPersistenceEnabledClient } from "@/lib/persistence/config";
import { shouldReuseCachedBrief } from "@/lib/indicator-brief-cache-policy";

export function useIndicatorAgentBrief(input: {
  tenantId: string;
  toolContext: IndicatorBriefToolContext | null;
  intelProfile: IndicatorIntelProfile | null;
  deterministicSteps: IndicatorSuggestedStep[];
  waitForExternal?: boolean;
}) {
  const { tenantId, toolContext, intelProfile, deterministicSteps, waitForExternal = false } = input;

  const indicatorId = toolContext?.indicator.id ?? "";
  const storageKey = indicatorId ? indicatorBriefStorageKey(tenantId, indicatorId) : "";

  const externalLoading = Boolean(intelProfile?.external.loading);

  const intelProfileRef = useRef(intelProfile);
  const toolContextRef = useRef(toolContext);
  const deterministicStepsRef = useRef(deterministicSteps);
  intelProfileRef.current = intelProfile;
  toolContextRef.current = toolContext;
  deterministicStepsRef.current = deterministicSteps;

  const [brief, setBrief] = useState<IndicatorAgentBrief | null>(null);
  const [suggestedSteps, setSuggestedSteps] = useState<IndicatorSuggestedStep[]>([]);
  const [source, setSource] = useState<IndicatorBriefSource>("deterministic");
  const [stepsSource, setStepsSource] = useState<IndicatorBriefSource>("deterministic");
  const [synthesisLoading, setSynthesisLoading] = useState(false);
  const [thinkingTarget, setThinkingTarget] = useState("");
  const [thinkingActive, setThinkingActive] = useState(false);
  const [thinkingDurationMs, setThinkingDurationMs] = useState(0);
  const [showThinking, setShowThinking] = useState(false);

  const generationRef = useRef(0);
  const synthesisStartedRef = useRef(false);
  const activeBriefIndicatorRef = useRef<string | null>(null);
  const thinkingStartedAtRef = useRef<number | null>(null);
  const azureConfiguredRef = useRef(false);
  const beatsRef = useRef<string[]>([]);
  const beatIndexRef = useRef(0);
  const lastHoldingRef = useRef("");
  const beatsDoneRef = useRef(false);

  const cacheSetters = useMemo(
    () => ({
      setBrief,
      setSuggestedSteps,
      setSource,
      setStepsSource,
      setSynthesisLoading,
      setThinkingActive,
      setShowThinking,
      setThinkingTarget,
    }),
    []
  );

  useEffect(() => {
    void getIndicatorBriefAzureStatusAction().then((r) => {
      azureConfiguredRef.current = r.configured;
    });
  }, []);

  useEffect(() => {
    if (!thinkingActive) return;

    let timeout: number | undefined;

    const tick = () => {
      const beats = beatsRef.current;
      const nextIdx = beatIndexRef.current + 1;

      if (!beatsDoneRef.current && nextIdx < beats.length) {
        beatIndexRef.current = nextIdx;
        const beat = beats[nextIdx]!;
        setThinkingTarget((prev) => appendBriefBeat(prev, beat));
        timeout = window.setTimeout(tick, BRIEF_BEAT_INTERVAL_MS);
        return;
      }

      beatsDoneRef.current = true;
      const holding = nextHoldingLine(lastHoldingRef.current);
      lastHoldingRef.current = holding;
      setThinkingTarget((prev) => appendBriefBeat(prev, holding));
      timeout = window.setTimeout(tick, BRIEF_HOLDING_AFTER_BEATS_MS);
    };

    timeout = window.setTimeout(tick, BRIEF_BEAT_INTERVAL_MS);

    return () => window.clearTimeout(timeout);
  }, [thinkingActive]);

  const profileReady = Boolean(intelProfile);

  useEffect(() => {
    if (!intelProfile) {
      setBrief(null);
      setSuggestedSteps([]);
      setSynthesisLoading(false);
      setThinkingActive(false);
      setShowThinking(false);
      setThinkingTarget("");
      beatsRef.current = [];
      beatIndexRef.current = 0;
      beatsDoneRef.current = false;
      return;
    }

    if (!indicatorId) return;

    const briefKey = `${tenantId}:${indicatorId}`;
    if (activeBriefIndicatorRef.current !== briefKey) {
      activeBriefIndicatorRef.current = briefKey;
      synthesisStartedRef.current = false;
    }

    const generation = ++generationRef.current;
    const isStale = () => generation !== generationRef.current;

    let cancelled = false;
    let vendorWaitTimer: number | undefined;

    const beginThinking = (beats: string[], firstBeat?: string) => {
      if (cancelled || isStale()) return;
      setBrief(null);
      setSynthesisLoading(true);
      setShowThinking(true);
      setThinkingActive(true);
      beatsRef.current = beats;
      beatIndexRef.current = 0;
      beatsDoneRef.current = false;
      lastHoldingRef.current = "";
      setThinkingTarget(firstBeat ?? beats[0] ?? "Reviewing this indicator and preparing a summary for you.");
      if (thinkingStartedAtRef.current === null) {
        thinkingStartedAtRef.current = Date.now();
      }
    };

    const ensureMinThinkingVisible = async () => {
      const started = thinkingStartedAtRef.current ?? Date.now();
      const delay = computeThinkingRevealDelay(Date.now() - started);
      if (delay > 0) await waitMs(delay);
    };

    const applyFreshBrief = async (result: Awaited<ReturnType<typeof requestIndicatorBriefGeneration>>) => {
      await ensureMinThinkingVisible();
      if (cancelled || isStale()) return;

      if (result.thinkingTrace) {
        setThinkingTarget((prev) => appendBriefBeat(prev, result.thinkingTrace));
      }

      setStoredIndicatorBrief(tenantId, indicatorId, {
        brief: result.brief,
        suggestedSteps: result.suggestedSteps,
        source: result.source,
        stepsSource: result.stepsSource,
      });

      const started = thinkingStartedAtRef.current ?? Date.now();
      setThinkingDurationMs(Date.now() - started);
      setThinkingActive(false);
      setSynthesisLoading(false);

      setBrief(result.brief);
      setSuggestedSteps(result.suggestedSteps);
      setSource(result.source);
      setStepsSource(result.stepsSource);
    };

    const runVendorWait = () => {
      if (cancelled || isStale()) return;
      const profile = intelProfileRef.current;
      if (!profile) return;
      const vendorBeats = buildThinkingBeatSequence({ phase: "vendor_wait", profile });
      beginThinking(
        vendorBeats,
        vendorBeats[0] ?? "Pulling vendor intelligence before writing the brief…"
      );
    };

    const applyDeterministicFallback = async () => {
      const profile = intelProfileRef.current;
      if (!profile || cancelled || isStale()) return;
      await ensureMinThinkingVisible();
      if (cancelled || isStale()) return;
      const fallback = buildDeterministicAgentBrief(profile);
      const started = thinkingStartedAtRef.current ?? Date.now();
      setThinkingDurationMs(Date.now() - started);
      setBrief(fallback);
      setSuggestedSteps(deterministicStepsRef.current);
      setSource("deterministic");
      setStepsSource("deterministic");
      setThinkingActive(false);
      setSynthesisLoading(false);
      setShowThinking(true);
    };

    const runSynthesis = () => {
      if (cancelled || isStale() || synthesisStartedRef.current) return;
      synthesisStartedRef.current = true;
      const ctx = toolContextRef.current;
      if (!ctx) return;

      const synthesisBeats = buildThinkingBeatSequence({
        phase: "synthesis",
        ctx,
        azureConfigured: azureConfiguredRef.current,
      });

      beginThinking(
        synthesisBeats,
        synthesisBeats[0] ?? "Reviewing this indicator and preparing a summary for you."
      );
      setThinkingDurationMs(0);

      const profile = intelProfileRef.current;
      if (!profile) return;

      const buildInterimResponse = () => ({
        brief: buildDeterministicAgentBrief(profile),
        suggestedSteps: deterministicStepsRef.current,
        thinkingTrace: "",
        source: "deterministic" as const,
        stepsSource: "deterministic" as const,
        configured: azureConfiguredRef.current,
      });

      scheduleBriefSynthesisWithSoftTimeout({
        generationPromise: requestIndicatorBriefGeneration(
          ctx,
          deterministicStepsRef.current
        ),
        interimFallback: buildInterimResponse,
        isStale: () => cancelled || isStale(),
        reveal: async (result, { interim }) => {
          if (interim && result.source === "deterministic") {
            await applyDeterministicFallback();
            return;
          }
          await applyFreshBrief(result);
        },
        onGenerationError: async (error) => {
          if (cancelled || isStale() || isBriefGenerationAborted(error)) return;
          await applyDeterministicFallback();
        },
      });
    };

    const runSynthesisOnce = () => {
      if (vendorWaitTimer !== undefined) {
        window.clearTimeout(vendorWaitTimer);
        vendorWaitTimer = undefined;
      }
      runSynthesis();
    };

    if (synthesisStartedRef.current) {
      return;
    }

    beginThinking(BRIEF_CACHE_PROBE_BEATS);

    void (async () => {
      const { configured: azureConfigured } = await getIndicatorBriefAzureStatusAction();
      if (cancelled || isStale()) return;
      azureConfiguredRef.current = azureConfigured;

      const localCached = getStoredIndicatorBrief(tenantId, indicatorId);
      if (
        localCached &&
        shouldReuseCachedBrief(localCached.source, localCached.stepsSource, azureConfigured) &&
        applyBriefCacheEntry(localCached, cacheSetters)
      ) {
        thinkingStartedAtRef.current = null;
        return;
      }

      if (isPersistenceEnabledClient()) {
        try {
          const serverCached = await getPersistedIndicatorBriefAction(indicatorId);
          if (cancelled || isStale()) return;
          if (serverCached) {
            setStoredIndicatorBrief(tenantId, indicatorId, serverCached);
            applyBriefCacheEntry(serverCached, cacheSetters);
            thinkingStartedAtRef.current = null;
            return;
          }
        } catch {
          // Fall through to synthesis when cache lookup is unavailable.
        }
      }

      if (waitForExternal && externalLoading) {
        runVendorWait();
        vendorWaitTimer = window.setTimeout(() => {
          if (!cancelled && !isStale()) runSynthesisOnce();
        }, INDICATOR_BRIEF_VENDOR_WAIT_MAX_MS);
        return;
      }

      runSynthesisOnce();
    })();

    return () => {
      cancelled = true;
      if (vendorWaitTimer !== undefined) window.clearTimeout(vendorWaitTimer);
    };
  }, [tenantId, indicatorId, externalLoading, waitForExternal, profileReady, cacheSetters]);

  return {
    brief,
    suggestedSteps,
    source,
    stepsSource,
    synthesisLoading,
    thinkingTarget,
    thinkingActive,
    thinkingDurationMs,
    showThinking,
    loading: synthesisLoading,
    configured: source === "azure" || stepsSource === "azure",
  };
}
