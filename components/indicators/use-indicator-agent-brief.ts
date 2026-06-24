"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  getIndicatorBriefAzureStatusAction,
} from "@/lib/indicator-brief-actions";
import type { GenerateIndicatorBriefResponse } from "@/lib/indicator-brief-generate";
import { isBriefGenerationAborted } from "@/lib/indicator-brief-abort";
import {
  getCachedIndicatorBrief,
  indicatorBriefCacheKey,
  setCachedIndicatorBrief,
} from "@/lib/indicator-brief-cache";
import {
  buildThinkingBeatSequence,
  nextHoldingLine,
} from "@/lib/indicator-brief-thinking-trace";
import type { IndicatorIntelProfile } from "@/lib/indicator-intel-profile";
import type {
  IndicatorAgentBrief,
  IndicatorBriefSource,
  IndicatorBriefToolContext,
} from "@/lib/indicator-brief-types";
import type { IndicatorSuggestedStep } from "@/lib/indicator-suggested-actions";

const BEAT_INTERVAL_MS = 2800;
const HOLDING_AFTER_BEATS_MS = 3200;

function appendBeat(text: string, beat: string): string {
  if (!text) return beat.trim();
  const normalized = beat.replace(/\s+/g, " ").trim();
  if (!normalized || text.includes(normalized)) return text;
  const trimmed = text.trimEnd();
  return `${trimmed} ${normalized}`;
}

export function useIndicatorAgentBrief(input: {
  toolContext: IndicatorBriefToolContext | null;
  intelProfile: IndicatorIntelProfile | null;
  deterministicSteps: IndicatorSuggestedStep[];
  waitForExternal?: boolean;
}) {
  const { toolContext, intelProfile, deterministicSteps, waitForExternal = false } = input;

  const cacheKey = toolContext ? indicatorBriefCacheKey(toolContext) : "";
  const externalLoading = Boolean(intelProfile?.external.loading);

  const [brief, setBrief] = useState<IndicatorAgentBrief | null>(null);
  const [suggestedSteps, setSuggestedSteps] = useState<IndicatorSuggestedStep[]>([]);
  const [source, setSource] = useState<IndicatorBriefSource>("deterministic");
  const [stepsSource, setStepsSource] = useState<IndicatorBriefSource>("deterministic");
  const [synthesisLoading, setSynthesisLoading] = useState(false);
  const [thinkingTarget, setThinkingTarget] = useState("");
  const [thinkingActive, setThinkingActive] = useState(false);
  const [thinkingDurationMs, setThinkingDurationMs] = useState(0);
  const [showThinking, setShowThinking] = useState(false);

  const inFlightKeyRef = useRef<string>("");
  const abortRef = useRef<AbortController | null>(null);
  const thinkingStartedAtRef = useRef<number | null>(null);
  const azureConfiguredRef = useRef(false);
  const beatsRef = useRef<string[]>([]);
  const beatIndexRef = useRef(0);
  const lastHoldingRef = useRef("");
  const beatsDoneRef = useRef(false);

  useEffect(() => {
    void getIndicatorBriefAzureStatusAction().then((r) => {
      azureConfiguredRef.current = r.configured;
    });
  }, []);

  const vendorBeats = useMemo(() => {
    if (!intelProfile) return [];
    return buildThinkingBeatSequence({ phase: "vendor_wait", profile: intelProfile });
  }, [intelProfile]);

  const synthesisBeats = useMemo(() => {
    if (!toolContext) return [];
    return buildThinkingBeatSequence({
      phase: "synthesis",
      ctx: toolContext,
      azureConfigured: azureConfiguredRef.current,
    });
  }, [toolContext]);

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

    if (waitForExternal && externalLoading) {
      setBrief(null);
      setSynthesisLoading(true);
      setShowThinking(true);
      setThinkingActive(true);
      beatsRef.current = vendorBeats;
      beatIndexRef.current = 0;
      beatsDoneRef.current = false;
      lastHoldingRef.current = "";
      setThinkingTarget(vendorBeats[0] ?? "");
      if (thinkingStartedAtRef.current === null) {
        thinkingStartedAtRef.current = Date.now();
      }
      return;
    }

    if (!toolContext) return;

    const hit = getCachedIndicatorBrief(cacheKey);
    if (hit) {
      setBrief(hit.brief);
      setSuggestedSteps(hit.suggestedSteps);
      setSource(hit.source);
      setStepsSource(hit.stepsSource);
      setSynthesisLoading(false);
      setThinkingActive(false);
      setShowThinking(false);
      setThinkingTarget("");
      thinkingStartedAtRef.current = null;
      return;
    }

    if (inFlightKeyRef.current === cacheKey) return;
    inFlightKeyRef.current = cacheKey;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    let cancelled = false;
    setBrief(null);
    setSuggestedSteps([]);
    setSynthesisLoading(true);
    setShowThinking(true);
    setThinkingActive(true);
    setThinkingDurationMs(0);
    beatsRef.current = synthesisBeats;
    beatIndexRef.current = 0;
    beatsDoneRef.current = false;
    lastHoldingRef.current = "";
    setThinkingTarget(synthesisBeats[0] ?? "");
    thinkingStartedAtRef.current = Date.now();

    void fetch("/api/v1/indicators/brief", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ toolContext, deterministicSteps }),
      signal: controller.signal,
    })
      .then(async (res) => {
        if (cancelled || controller.signal.aborted) return null;
        if (res.status === 499) return null;
        if (!res.ok) throw new Error(`Brief request failed (${res.status})`);
        return (await res.json()) as GenerateIndicatorBriefResponse;
      })
      .then((result) => {
        if (!result || cancelled || controller.signal.aborted) return;

        if (result.thinkingTrace) {
          setThinkingTarget((prev) => appendBeat(prev, result.thinkingTrace));
        }

        setCachedIndicatorBrief(
          cacheKey,
          result.brief,
          result.suggestedSteps,
          result.source,
          result.stepsSource
        );

        const started = thinkingStartedAtRef.current ?? Date.now();
        setThinkingDurationMs(Date.now() - started);
        setThinkingActive(false);
        setSynthesisLoading(false);

        setBrief(result.brief);
        setSuggestedSteps(result.suggestedSteps);
        setSource(result.source);
        setStepsSource(result.stepsSource);
      })
      .catch((error) => {
        if (cancelled || controller.signal.aborted || isBriefGenerationAborted(error)) return;
        setThinkingActive(false);
        setSynthesisLoading(false);
        setShowThinking(false);
      });

    return () => {
      cancelled = true;
      controller.abort();
      abortRef.current = null;
      if (inFlightKeyRef.current === cacheKey) inFlightKeyRef.current = "";
      setThinkingActive(false);
      setSynthesisLoading(false);
    };
  }, [
    cacheKey,
    toolContext,
    intelProfile,
    waitForExternal,
    externalLoading,
    deterministicSteps,
    vendorBeats,
    synthesisBeats,
  ]);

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
