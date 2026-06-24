"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { generateIndicatorBriefAction } from "@/lib/indicator-brief-actions";
import { buildDeterministicAgentBrief } from "@/lib/indicator-brief-deterministic";
import {
  getCachedIndicatorBrief,
  indicatorBriefCacheKey,
  setCachedIndicatorBrief,
} from "@/lib/indicator-brief-cache";
import type { IndicatorIntelProfile } from "@/lib/indicator-intel-profile";
import type {
  IndicatorAgentBrief,
  IndicatorBriefSource,
  IndicatorBriefToolContext,
} from "@/lib/indicator-brief-types";

export function useIndicatorAgentBrief(input: {
  toolContext: IndicatorBriefToolContext | null;
  intelProfile: IndicatorIntelProfile | null;
  waitForExternal?: boolean;
}) {
  const { toolContext, intelProfile, waitForExternal = false } = input;

  const deterministic = useMemo(
    () => (intelProfile ? buildDeterministicAgentBrief(intelProfile) : null),
    [intelProfile]
  );

  const cacheKey = toolContext ? indicatorBriefCacheKey(toolContext) : "";

  const [brief, setBrief] = useState<IndicatorAgentBrief | null>(deterministic);
  const [source, setSource] = useState<IndicatorBriefSource>("deterministic");
  const [loading, setLoading] = useState(false);
  const inFlightKeyRef = useRef<string>("");

  useEffect(() => {
    if (!toolContext || !intelProfile) {
      setBrief(deterministic);
      setSource("deterministic");
      return;
    }
    if (waitForExternal && intelProfile.external.loading) return;

    const hit = getCachedIndicatorBrief(cacheKey);
    if (hit) {
      setBrief(hit.brief);
      setSource(hit.source);
      return;
    }

    setBrief(deterministic);
    setSource("deterministic");

    if (inFlightKeyRef.current === cacheKey) return;
    inFlightKeyRef.current = cacheKey;

    let cancelled = false;
    setLoading(true);

    void generateIndicatorBriefAction(toolContext)
      .then((result) => {
        if (cancelled) return;
        setCachedIndicatorBrief(cacheKey, result.brief, result.source);
        setBrief(result.brief);
        setSource(result.source);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
      if (inFlightKeyRef.current === cacheKey) inFlightKeyRef.current = "";
    };
  }, [cacheKey, toolContext, intelProfile, waitForExternal, deterministic]);

  return { brief, source, loading, configured: source === "azure" };
}
