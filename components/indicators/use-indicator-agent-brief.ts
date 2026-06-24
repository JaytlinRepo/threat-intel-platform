"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  getIndicatorBriefAzureStatusAction,
  getPersistedIndicatorBriefAction,
  runIndicatorBriefGenerationAction,
} from "@/lib/indicator-brief-actions";
import type { GenerateIndicatorBriefResponse } from "@/lib/indicator-brief-generate";
import { isBriefGenerationAborted } from "@/lib/indicator-brief-abort";
import { buildDeterministicAgentBrief } from "@/lib/indicator-brief-deterministic";
import {
  getStoredIndicatorBrief,
  indicatorBriefStorageKey,
  setStoredIndicatorBrief,
} from "@/lib/indicator-brief-cache";
import {
  buildThinkingBeatSequence,
  computeThinkingRevealDelay,
  nextHoldingLine,
} from "@/lib/indicator-brief-thinking-trace";
import type { IndicatorIntelProfile } from "@/lib/indicator-intel-profile";
import type {
  IndicatorAgentBrief,
  IndicatorBriefSource,
} from "@/lib/indicator-brief-types";
import type { IndicatorBriefToolContext } from "@/lib/indicator-brief-types";
import type { IndicatorSuggestedStep } from "@/lib/indicator-suggested-actions";
import { isPersistenceEnabledClient } from "@/lib/persistence/config";

const BEAT_INTERVAL_MS = 2800;
const HOLDING_AFTER_BEATS_MS = 3200;

const CACHE_PROBE_BEATS = [
  "Checking whether we already wrote a brief for this indicator this week…",
  "Reviewing what we know from platform context and outside sources…",
  "If nothing is cached, I'll synthesize a fresh write-up in a moment.",
];

function appendBeat(text: string, beat: string): string {
  if (!text) return beat.trim();
  const normalized = beat.replace(/\s+/g, " ").trim();
  if (!normalized || text.includes(normalized)) return text;
  const trimmed = text.trimEnd();
  return `${trimmed} ${normalized}`;
}

function applyCacheEntry(
  hit: ReturnType<typeof getStoredIndicatorBrief>,
  setters: {
    setBrief: (b: IndicatorAgentBrief | null) => void;
    setSuggestedSteps: (s: IndicatorSuggestedStep[]) => void;
    setSource: (s: IndicatorBriefSource) => void;
    setStepsSource: (s: IndicatorBriefSource) => void;
    setSynthesisLoading: (v: boolean) => void;
    setThinkingActive: (v: boolean) => void;
    setShowThinking: (v: boolean) => void;
    setThinkingTarget: (v: string) => void;
  }
): boolean {
  if (!hit) return false;
  setters.setBrief(hit.brief);
  setters.setSuggestedSteps(hit.suggestedSteps);
  setters.setSource(hit.source);
  setters.setStepsSource(hit.stepsSource);
  setters.setSynthesisLoading(false);
  setters.setThinkingActive(false);
  setters.setShowThinking(false);
  setters.setThinkingTarget("");
  return true;
}

function waitMs(ms: number): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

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
        setThinkingTarget((prev) => appendBeat(prev, beat));
        timeout = window.setTimeout(tick, BEAT_INTERVAL_MS);
        return;
      }

      beatsDoneRef.current = true;
      const holding = nextHoldingLine(lastHoldingRef.current);
      lastHoldingRef.current = holding;
      setThinkingTarget((prev) => appendBeat(prev, holding));
      timeout = window.setTimeout(tick, HOLDING_AFTER_BEATS_MS);
    };

    timeout = window.setTimeout(tick, BEAT_INTERVAL_MS);

    return () => window.clearTimeout(timeout);
  }, [thinkingActive]);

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

    const generation = ++generationRef.current;
    const isStale = () => generation !== generationRef.current;

    const cached = getStoredIndicatorBrief(tenantId, indicatorId);
    if (applyCacheEntry(cached, cacheSetters)) {
      thinkingStartedAtRef.current = null;
      return;
    }

    let cancelled = false;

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

    const applyFreshBrief = async (result: GenerateIndicatorBriefResponse) => {
      await ensureMinThinkingVisible();
      if (cancelled || isStale()) return;

      if (result.thinkingTrace) {
        setThinkingTarget((prev) => appendBeat(prev, result.thinkingTrace));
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
      if (cancelled || isStale()) return;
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

      void runIndicatorBriefGenerationAction(ctx, deterministicStepsRef.current)
        .then((result) => {
          if (cancelled || isStale()) return;
          void applyFreshBrief(result);
        })
        .catch((error) => {
          if (cancelled || isStale() || isBriefGenerationAborted(error)) {
            return;
          }
          void applyDeterministicFallback();
        });
    };

    beginThinking(CACHE_PROBE_BEATS);

    void (async () => {
      if (isPersistenceEnabledClient()) {
        try {
          const serverCached = await getPersistedIndicatorBriefAction(indicatorId);
          if (cancelled || isStale()) return;
          if (serverCached) {
            setStoredIndicatorBrief(tenantId, indicatorId, serverCached);
            applyCacheEntry(serverCached, cacheSetters);
            thinkingStartedAtRef.current = null;
            return;
          }
        } catch {
          // Fall through to synthesis when cache lookup is unavailable.
        }
      }

      if (waitForExternal && externalLoading) {
        runVendorWait();
        return;
      }

      runSynthesis();
    })();

    return () => {
      cancelled = true;
    };
  }, [tenantId, indicatorId, storageKey, externalLoading, waitForExternal, intelProfile, cacheSetters]);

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
