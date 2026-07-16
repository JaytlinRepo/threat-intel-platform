"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { ChartInsightPayload, ChartInsightSource } from "@/lib/dashboard-chart-insight-types";
import { deterministicChartInsight } from "@/lib/dashboard-chart-insight-deterministic";
import { cn } from "@/lib/utils";

const clientCache = new Map<string, { insight: string; source: ChartInsightSource }>();

function cacheKey(payload: ChartInsightPayload): string {
  return JSON.stringify(payload);
}

export function ChartInsightStrip({
  payload,
  className,
}: {
  payload: ChartInsightPayload;
  className?: string;
}) {
  const key = useMemo(() => cacheKey(payload), [payload]);
  const fallback = useMemo(() => deterministicChartInsight(payload), [payload]);
  const [insight, setInsight] = useState(fallback);
  const [source, setSource] = useState<ChartInsightSource>("deterministic");
  const [loading, setLoading] = useState(true);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const cached = clientCache.get(key);
    if (cached) {
      setInsight(cached.insight);
      setSource(cached.source);
      setLoading(false);
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setLoading(true);

    fetch("/api/v1/dashboards/chart-insight", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ payload }),
      signal: controller.signal,
    })
      .then(async (res) => {
        if (!res.ok) throw new Error("insight failed");
        return res.json() as Promise<{
          insight: string;
          source: ChartInsightSource;
        }>;
      })
      .then((data) => {
        if (controller.signal.aborted) return;
        setInsight(data.insight);
        setSource(data.source);
        clientCache.set(key, { insight: data.insight, source: data.source });
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setInsight(fallback);
        setSource("deterministic");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [key, payload, fallback]);

  return (
    <div
      className={cn(
        "mt-3 border-t border-foreground/10 pt-3",
        className
      )}
    >
      <div className="min-w-0">
        <div className="text-[11px] uppercase tracking-[0.12em] text-foreground/65">
          {loading ? "Analyzing chart…" : source === "azure" ? "AI insight" : "Insight"}
        </div>
        <p
          className={cn(
            "mt-1 text-[13px] leading-relaxed text-foreground/85",
            loading && "text-foreground/55"
          )}
        >
          {loading ? "Reading the pattern in this window…" : insight}
        </p>
      </div>
    </div>
  );
}
