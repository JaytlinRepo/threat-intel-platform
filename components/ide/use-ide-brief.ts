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
import { isEphemeralLookupSessionId } from "@/lib/ide/bulk-lookup";
import type { LookupSessionWithVerdict } from "@/lib/ide/lookup-repository";
import type { IndicatorAgentBrief, IndicatorBriefSource } from "@/lib/indicator-brief-types";

/** Opening status lines for IDE lookup brief synthesis — sourced, third-person. */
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

function readAzureSessionBrief(
  session: LookupSessionWithVerdict | null
): GenerateIndicatorBriefResponse | null {
  const sessionBrief = session?.brief ?? null;
  if (!sessionBrief || sessionBrief.source !== "azure") return null;
  return sessionBrief;
}

/**
 * IDE lookup brief — calls `/api/lookup/brief` immediately (no blocking server-action
 * probe). The API is cache-aware and returns persisted Azure briefs in one round trip.
 *
 * Regression contract: tests/ide-brief-guardrails.test.ts
 */
export function useIdeBrief(session: LookupSessionWithVerdict | null) {
  const sessionId = session?.id ?? null;
  const sessionRef = useRef(session);
  sessionRef.current = session;

  const [brief, setBrief] = useState<IndicatorAgentBrief | null>(
    () => readAzureSessionBrief(session)?.brief ?? null
  );
  const [source, setSource] = useState<IndicatorBriefSource>(
    () => readAzureSessionBrief(session)?.source ?? "deterministic"
  );
  const [synthesisLoading, setSynthesisLoading] = useState(
    () => Boolean(session) && !readAzureSessionBrief(session)
  );
  const [thinkingTarget, setThinkingTarget] = useState("");
  const [thinkingLines, setThinkingLines] = useState<string[]>([]);
  const [thinkingActive, setThinkingActive] = useState(false);
  const [thinkingDurationMs, setThinkingDurationMs] = useState(0);
  const [showThinking, setShowThinking] = useState(false);

  const beatsRef = useRef<string[]>([]);
  const beatIndexRef = useRef(0);
  const beatsDoneRef = useRef(false);
  const lastHoldingRef = useRef("");
  const thinkingStartedAtRef = useRef<number | null>(null);
  const generationRef = useRef(0);
  const revealedSourceRef = useRef<IndicatorBriefSource | null>(
    readAzureSessionBrief(session)?.source ?? null
  );

  useEffect(() => {
    if (!thinkingActive) return;
    let timeout: number | undefined;

    const tick = () => {
      const beats = beatsRef.current;
      const nextIdx = beatIndexRef.current + 1;
      if (!beatsDoneRef.current && nextIdx < beats.length) {
        beatIndexRef.current = nextIdx;
        setThinkingTarget((prev) => appendBriefBeat(prev, beats[nextIdx]!));
        setThinkingLines((prev) => [...prev, beats[nextIdx]!]);
        timeout = window.setTimeout(tick, BRIEF_BEAT_INTERVAL_MS);
        return;
      }
      beatsDoneRef.current = true;
      const holding = nextHoldingLine(lastHoldingRef.current);
      lastHoldingRef.current = holding;
      setThinkingTarget((prev) => appendBriefBeat(prev, holding));
      setThinkingLines((prev) => [...prev, holding]);
      timeout = window.setTimeout(tick, BRIEF_HOLDING_AFTER_BEATS_MS);
    };

    timeout = window.setTimeout(tick, BRIEF_BEAT_INTERVAL_MS);
    return () => window.clearTimeout(timeout);
  }, [thinkingActive]);

  useEffect(() => {
    const cached = readAzureSessionBrief(session);
    if (!cached || brief) return;
    revealedSourceRef.current = cached.source;
    setBrief(cached.brief);
    setSource(cached.source);
    setSynthesisLoading(false);
    setThinkingActive(false);
    setShowThinking(false);
    setThinkingTarget("");
  }, [session?.brief, brief]);

  useEffect(() => {
    if (!sessionId) {
      setBrief(null);
      setSource("deterministic");
      setSynthesisLoading(false);
      setThinkingActive(false);
      setShowThinking(false);
      setThinkingTarget("");
      setThinkingDurationMs(0);
      revealedSourceRef.current = null;
      return;
    }

    const cachedOnMount = readAzureSessionBrief(sessionRef.current);
    if (cachedOnMount) {
      revealedSourceRef.current = cachedOnMount.source;
      setBrief(cachedOnMount.brief);
      setSource(cachedOnMount.source);
      setSynthesisLoading(false);
      setThinkingActive(false);
      setShowThinking(false);
      setThinkingTarget("");
      return;
    }

    const lookupSession = sessionRef.current;
    if (!lookupSession?.intelProfile) {
      setBrief(null);
      setSynthesisLoading(false);
      setThinkingActive(false);
      setShowThinking(false);
      setThinkingTarget("");
      return;
    }

    if (isEphemeralLookupSessionId(sessionId)) {
      setBrief(buildDeterministicAgentBrief(lookupSession.intelProfile));
      setSource("deterministic");
      setSynthesisLoading(false);
      setThinkingActive(false);
      setShowThinking(false);
      setThinkingTarget("");
      return;
    }

    const generation = ++generationRef.current;
    const isStale = () => generation !== generationRef.current;
    let cancelled = false;

    const finishThinking = () => {
      setThinkingActive(false);
      setSynthesisLoading(false);
      setShowThinking(false);
    };

    const beginThinking = () => {
      if (cancelled || isStale()) return;
      const beats = buildLookupThinkingBeats(lookupSession);
      beatsRef.current = beats;
      beatIndexRef.current = 0;
      beatsDoneRef.current = false;
      lastHoldingRef.current = "";
      thinkingStartedAtRef.current = Date.now();
      setBrief(null);
      setThinkingTarget(beats[0] ?? "Vendor claims loaded — assembling assessment.");
      setThinkingLines([beats[0] ?? "Vendor claims loaded — assembling assessment."]);
      setThinkingDurationMs(0);
      setSynthesisLoading(true);
      setThinkingActive(true);
      setShowThinking(true);
    };

    const revealBrief = (result: {
      brief: IndicatorAgentBrief;
      source: IndicatorBriefSource;
      thinkingTrace?: string;
    }) => {
      if (cancelled || isStale()) return;
      if (revealedSourceRef.current === "azure" && result.source === "deterministic") return;

      const started = thinkingStartedAtRef.current ?? Date.now();
      if (result.thinkingTrace) {
        setThinkingTarget((prev) => appendBriefBeat(prev, result.thinkingTrace!));
      }
      setThinkingDurationMs(Date.now() - started);
      revealedSourceRef.current = result.source;
      setBrief(result.brief);
      setSource(result.source);
      finishThinking();
    };

    const revealFromServer = async (result: {
      brief: IndicatorAgentBrief;
      source: IndicatorBriefSource;
      thinkingTrace?: string;
    }) => {
      if (cancelled || isStale()) return;
      const started = thinkingStartedAtRef.current ?? Date.now();
      const delay = computeThinkingRevealDelay(Date.now() - started, 0);
      if (delay > 0) await waitMs(delay);
      if (cancelled || isStale()) return;
      revealBrief(result);
    };

    const intelProfile = lookupSession.intelProfile;
    beginThinking();

    const buildInterimResponse = (): GenerateIndicatorBriefResponse => ({
      brief: buildDeterministicAgentBrief(intelProfile),
      suggestedSteps: [],
      thinkingTrace: "",
      source: "deterministic",
      stepsSource: "deterministic",
      configured: true,
    });

    scheduleBriefSynthesisWithSoftTimeout({
      generationPromise: requestLookupBriefGeneration(sessionId),
      interimFallback: buildInterimResponse,
      isStale: () => cancelled || isStale(),
      // Atomic Assessment: ignore soft-timeout interim reveals so InstantAssessment /
      // deterministic facts never flash under thinking and then swap when Azure lands.
      // Soft timeout still keeps awaiting the server; we only paint on final result or error.
      reveal: (result, meta) => {
        if (meta.interim) return;
        return revealFromServer({
          brief: result.brief,
          source: result.source,
          thinkingTrace: result.thinkingTrace,
        });
      },
      onGenerationError: () => {
        if (cancelled || isStale()) return;
        revealBrief({
          brief: buildDeterministicAgentBrief(intelProfile),
          source: "deterministic",
        });
      },
    });

    return () => {
      cancelled = true;
    };
  }, [sessionId]);

  const showThinkingBlock =
    Boolean(thinkingTarget) && (showThinking || (synthesisLoading && !brief));

  return {
    brief,
    source,
    synthesisLoading,
    thinkingTarget,
    thinkingLines,
    thinkingActive,
    thinkingDurationMs,
    showThinkingBlock,
  };
}
