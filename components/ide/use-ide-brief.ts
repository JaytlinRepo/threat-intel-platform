"use client";

import { useEffect, useRef, useState } from "react";
import {
  BRIEF_BEAT_INTERVAL_MS,
  BRIEF_HOLDING_AFTER_BEATS_MS,
  scheduleBriefSynthesisWithSoftTimeout,
  appendBriefBeat,
  waitMs,
} from "@/components/indicators/indicator-brief-hook-helpers";
import {
  computeThinkingRevealDelay,
  nextHoldingLine,
} from "@/lib/indicator-brief-thinking-trace";
import { buildDeterministicAgentBrief } from "@/lib/indicator-brief-deterministic";
import type { GenerateIndicatorBriefResponse } from "@/lib/indicator-brief-generate";
import { requestLookupBriefGeneration } from "@/lib/indicator-brief-client";
import type { LookupSessionWithVerdict } from "@/lib/ide/lookup-repository";
import type { IndicatorAgentBrief, IndicatorBriefSource } from "@/lib/indicator-brief-types";
import { shouldReuseCachedBrief } from "@/lib/indicator-brief-cache-policy";
import { getIndicatorBriefAzureStatusAction } from "@/lib/indicator-brief-actions";

/** Opening thinking beats for an IDE lookup, drawn from the derived intel profile. */
function buildLookupThinkingBeats(session: LookupSessionWithVerdict): string[] {
  const profile = session.intelProfile;
  const activity = (session.inferredActivityClass ?? "unknown").replace(/_/g, " ");
  const beats: string[] = [
    `Looking at ${session.normalizedValue} — associated with ${activity}. I'll pull together what the sources say and what it means.`,
  ];

  for (const reason of profile?.assessment.reasoning.slice(0, 2) ?? []) {
    beats.push(reason);
  }

  const sourceNames = (profile?.external.sourceLinks ?? [])
    .map((link) => link.name)
    .slice(0, 2)
    .join(" and ");
  if (sourceNames) {
    beats.push(`Reading what ${sourceNames} reported so I only use real findings.`);
  }

  beats.push("Turning these facts into a short brief and practical next steps.");
  beats.push("Finishing up — the write-up should appear in just a moment.");
  return beats;
}

function resetBriefState(setters: {
  setBrief: (v: IndicatorAgentBrief | null) => void;
  setSource: (v: IndicatorBriefSource) => void;
  setSynthesisLoading: (v: boolean) => void;
  setThinkingActive: (v: boolean) => void;
  setThinkingTarget: (v: string) => void;
  setThinkingDurationMs: (v: number) => void;
}) {
  setters.setBrief(null);
  setters.setSource("deterministic");
  setters.setSynthesisLoading(false);
  setters.setThinkingActive(false);
  setters.setThinkingTarget("");
  setters.setThinkingDurationMs(0);
}

/**
 * Drives the IDE lookup brief the same way the enterprise indicator page does:
 * show an animated thinking trace while the LLM synthesizes, then reveal the
 * AI brief when it completes. Falls back to the deterministic brief only when
 * Azure is unavailable or the synthesis fails.
 *
 * Brief synthesis uses `scheduleBriefSynthesisWithSoftTimeout` — do not race
 * `ideEnsureBriefAction` against the client deadline or late LLM responses
 * are silently dropped.
 */
export function useIdeBrief(session: LookupSessionWithVerdict | null) {
  const sessionId = session?.id ?? null;
  const sessionBrief = session?.brief ?? null;
  const sessionRef = useRef(session);
  sessionRef.current = session;

  const [brief, setBrief] = useState<IndicatorAgentBrief | null>(null);
  const [source, setSource] = useState<IndicatorBriefSource>("deterministic");
  const [synthesisLoading, setSynthesisLoading] = useState(false);
  const [thinkingTarget, setThinkingTarget] = useState("");
  const [thinkingActive, setThinkingActive] = useState(false);
  const [thinkingDurationMs, setThinkingDurationMs] = useState(0);
  const [showThinking, setShowThinking] = useState(false);

  const beatsRef = useRef<string[]>([]);
  const beatIndexRef = useRef(0);
  const beatsDoneRef = useRef(false);
  const lastHoldingRef = useRef("");
  const thinkingStartedAtRef = useRef<number | null>(null);
  const generationRef = useRef(0);
  const synthesisStartedRef = useRef(false);
  const activeSessionRef = useRef<string | null>(null);

  const resetSetters = {
    setBrief,
    setSource,
    setSynthesisLoading,
    setThinkingActive,
    setThinkingTarget,
    setThinkingDurationMs,
  };

  // Stream additional beats (then rotating holding lines) while thinking runs.
  useEffect(() => {
    if (!thinkingActive) return;
    let timeout: number | undefined;

    const tick = () => {
      const beats = beatsRef.current;
      const nextIdx = beatIndexRef.current + 1;
      if (!beatsDoneRef.current && nextIdx < beats.length) {
        beatIndexRef.current = nextIdx;
        setThinkingTarget((prev) => appendBriefBeat(prev, beats[nextIdx]!));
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

  useEffect(() => {
    if (!sessionId) {
      resetBriefState(resetSetters);
      setShowThinking(false);
      activeSessionRef.current = null;
      synthesisStartedRef.current = false;
      return;
    }

    const currentSession = sessionRef.current;
    if (!currentSession) return;

    if (activeSessionRef.current !== sessionId) {
      activeSessionRef.current = sessionId;
      synthesisStartedRef.current = false;
      generationRef.current += 1;
    }

    const generation = ++generationRef.current;
    const isStale = () => generation !== generationRef.current;

    void (async () => {
      const { configured } = await getIndicatorBriefAzureStatusAction();
      if (isStale()) return;

      if (
        sessionBrief &&
        shouldReuseCachedBrief(sessionBrief.source, sessionBrief.stepsSource, configured)
      ) {
        setBrief(sessionBrief.brief);
        setSource(sessionBrief.source);
        setSynthesisLoading(false);
        setThinkingActive(false);
        setShowThinking(false);
        setThinkingTarget("");
        synthesisStartedRef.current = true;
        return;
      }

      const intelProfile = currentSession.intelProfile;
      if (!intelProfile) {
        resetBriefState(resetSetters);
        setShowThinking(false);
        return;
      }

      if (synthesisStartedRef.current) return;
      synthesisStartedRef.current = true;

      const beats = buildLookupThinkingBeats(currentSession);
      beatsRef.current = beats;
      beatIndexRef.current = 0;
      beatsDoneRef.current = false;
      lastHoldingRef.current = "";
      thinkingStartedAtRef.current = Date.now();
      setBrief(null);
      setThinkingTarget(beats[0] ?? "Reviewing this indicator and preparing a summary for you.");
      setThinkingDurationMs(0);
      setSynthesisLoading(true);
      setThinkingActive(true);
      setShowThinking(true);

      const revealBrief = (result: {
        brief: IndicatorAgentBrief;
        source: IndicatorBriefSource;
        thinkingTrace?: string;
      }) => {
        if (isStale()) return;

        const started = thinkingStartedAtRef.current ?? Date.now();
        if (result.thinkingTrace) {
          setThinkingTarget((prev) => appendBriefBeat(prev, result.thinkingTrace!));
        }
        setThinkingDurationMs(Date.now() - started);
        setThinkingActive(false);
        setSynthesisLoading(false);
        setShowThinking(false);
        setBrief(result.brief);
        setSource(result.source);
      };

      const revealFromServer = async (result: {
        brief: IndicatorAgentBrief;
        source: IndicatorBriefSource;
        thinkingTrace?: string;
      }) => {
        if (isStale()) return;
        const started = thinkingStartedAtRef.current ?? Date.now();
        const delay = computeThinkingRevealDelay(Date.now() - started);
        if (delay > 0) await waitMs(delay);
        if (isStale()) return;
        revealBrief(result);
      };

      const buildInterimResponse = (): GenerateIndicatorBriefResponse => ({
        brief: buildDeterministicAgentBrief(intelProfile),
        suggestedSteps: [],
        thinkingTrace: "",
        source: "deterministic",
        stepsSource: "deterministic",
        configured,
      });

      scheduleBriefSynthesisWithSoftTimeout({
        generationPromise: requestLookupBriefGeneration(sessionId),
        interimFallback: buildInterimResponse,
        isStale,
        reveal: (result) =>
          revealFromServer({
            brief: result.brief,
            source: result.source,
            thinkingTrace: result.thinkingTrace,
          }),
      });
    })();

    return () => {
      generationRef.current += 1;
      synthesisStartedRef.current = false;
    };
  }, [sessionId, sessionBrief]);

  const showThinkingBlock =
    Boolean(thinkingTarget) && (showThinking || (synthesisLoading && !brief));

  return {
    brief,
    source,
    synthesisLoading,
    thinkingTarget,
    thinkingActive,
    thinkingDurationMs,
    showThinkingBlock,
  };
}
